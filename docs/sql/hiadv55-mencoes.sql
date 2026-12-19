-- HiAdv 55 (18/12/2026): menções com @usuario em tarefas, casos e conversas, entregues na Caixa de entrada.
-- 1) Nome de usuário da equipe (equipe.usuario): gerado do nome, sem acento e sem espaço, único no escritório; cada um muda o seu.
-- 2) Tabela mencoes (RLS por escritório e por destinatário). Só se grava pela RPC mencao_registrar.
-- 3) RPCs: mencao_registrar, mencoes_minhas, mencao_lida, mencoes_lidas_todas, meu_usuario_salvar.
-- Pode rodar mais de uma vez. Rodar primeiro no projeto de teste.

begin;

-- ---------------------------------------------------------------- 1) Nome de usuário
alter table public.equipe add column if not exists usuario text;

-- "Daniele Lanhi" -> "danielelanhi". Sem extensão unaccent: translate cobre os acentos do português.
create or replace function public.hiadv_usuario_base(p_nome text, p_email text)
returns text language sql immutable set search_path to 'public' as $$
  select coalesce(nullif(left(regexp_replace(lower(translate(coalesce(nullif(btrim(p_nome), ''), split_part(coalesce(p_email, ''), '@', 1)),
           'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ', 'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')), '[^a-z0-9]', '', 'g'), 24), ''), 'pessoa')
$$;

-- Primeiro livre no escritório: danielelanhi, danielelanhi2, danielelanhi3...
create or replace function public.hiadv_usuario_livre(p_escritorio uuid, p_base text, p_email text)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare cand text := p_base; n int := 1;
begin
  while exists (select 1 from public.equipe e where e.escritorio_id is not distinct from p_escritorio and e.usuario = cand and lower(e.email) <> lower(p_email)) loop
    n := n + 1; cand := left(p_base, 24) || n;
  end loop;
  return cand;
end $$;

create or replace function public.hiadv_equipe_usuario_padrao()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.usuario is null or btrim(new.usuario) = '' then
    new.usuario := public.hiadv_usuario_livre(new.escritorio_id, public.hiadv_usuario_base(new.nome, new.email), new.email);
  end if;
  return new;
end $$;
drop trigger if exists equipe_usuario_padrao on public.equipe;
create trigger equipe_usuario_padrao before insert or update of nome, escritorio_id, usuario on public.equipe
  for each row execute function public.hiadv_equipe_usuario_padrao();

-- Quem já está na equipe ganha o seu (um por vez, para o "livre" enxergar os anteriores).
do $$
declare r record;
begin
  for r in select ctid, nome, email, escritorio_id from public.equipe where usuario is null order by nome, email loop
    update public.equipe set usuario = public.hiadv_usuario_livre(r.escritorio_id, public.hiadv_usuario_base(r.nome, r.email), r.email) where ctid = r.ctid;
  end loop;
end $$;
create unique index if not exists equipe_usuario_unico on public.equipe (escritorio_id, usuario) where usuario is not null;
-- a equipe lê a tabela por colunas liberadas: libera a nova (só leitura; a troca é pela meu_usuario_salvar)
grant select (usuario) on public.equipe to authenticated;

create or replace function public.meu_usuario_salvar(p_usuario text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare eu text := lower(auth.jwt() ->> 'email'); u text := lower(btrim(coalesce(p_usuario, ''))); esc uuid := public.meu_escritorio();
begin
  if not public.is_equipe() then return json_build_object('ok', false, 'erro', 'Somente a equipe.'); end if;
  u := ltrim(u, '@');
  if u !~ '^[a-z0-9][a-z0-9._]{2,29}$' or u ~ '[._]$' then
    return json_build_object('ok', false, 'erro', 'Use de 3 a 30 letras sem acento, números, ponto ou _. Sem espaço.');
  end if;
  if exists (select 1 from public.equipe e where e.escritorio_id = esc and e.usuario = u and lower(e.email) <> eu) then
    return json_build_object('ok', false, 'erro', 'Esse nome de usuário já é de outra pessoa do escritório.');
  end if;
  update public.equipe set usuario = u where lower(email) = eu and escritorio_id = esc;
  return json_build_object('ok', true, 'usuario', u);
end $$;
grant execute on function public.meu_usuario_salvar(text) to authenticated;

-- ---------------------------------------------------------------- 2) Menções
create table if not exists public.mencoes (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  para_email text not null,
  de_email text not null,
  origem text not null check (origem in ('tarefa', 'caso', 'conversa')),
  origem_id text not null,
  titulo text not null default '' check (length(titulo) <= 160),
  trecho text not null default '' check (length(trecho) <= 300),
  criado_em timestamptz not null default now(),
  lida_em timestamptz
);
create index if not exists mencoes_para_idx on public.mencoes (escritorio_id, para_email, criado_em desc);
alter table public.mencoes enable row level security;
drop policy if exists mencoes_ler on public.mencoes;
create policy mencoes_ler on public.mencoes for select to authenticated
  using (escritorio_id = public.meu_escritorio() and para_email = lower(auth.jwt() ->> 'email'));
-- sem política de insert/update/delete: só as funções abaixo gravam.

-- Nomes citados no texto: "@danielelanhi" (o ponto final da frase não entra).
create or replace function public.hiadv_usuarios_citados(p_texto text)
returns text[] language sql immutable set search_path to 'public' as $$
  select coalesce(array_agg(distinct rtrim(m[2], '._')), '{}')
    from regexp_matches(lower(coalesce(p_texto, '')), '(^|[^a-z0-9_.@])@([a-z0-9][a-z0-9._]{1,29})', 'g') m
$$;

-- Trecho em volta da primeira menção, até 280 caracteres.
create or replace function public.hiadv_trecho_mencao(p_texto text, p_usuario text)
returns text language sql immutable set search_path to 'public' as $$
  with t as (select regexp_replace(coalesce(p_texto, ''), '\s+', ' ', 'g') as s),
       p as (select s, greatest(position(('@' || p_usuario) in lower(s)) - 120, 1) as ini from t)
  select case when ini > 1 then '…' else '' end || substr(s, ini, 280) || case when length(s) > ini + 279 then '…' else '' end from p
$$;

-- Registra as menções novas de um texto salvo. p_antes = texto de antes (quem já estava citado não é avisado de novo).
create or replace function public.mencao_registrar(p_origem text, p_origem_id text, p_titulo text, p_texto text, p_antes text default null)
returns json language plpgsql security definer set search_path to 'public' as $$
declare
  eu text := lower(auth.jwt() ->> 'email'); esc uuid := public.meu_escritorio();
  novos text[]; r record; n int := 0;
begin
  if not public.is_equipe() or esc is null then return json_build_object('ok', false, 'erro', 'Somente a equipe.'); end if;
  if p_origem not in ('tarefa', 'caso', 'conversa') or coalesce(p_origem_id, '') = '' then return json_build_object('ok', false, 'erro', 'Origem inválida.'); end if;
  -- quem escreve precisa enxergar o lugar onde escreveu
  if p_origem = 'tarefa' and not (public.hiadv_pode('tarefas', 'ver') and exists (select 1 from public.tarefas t where t.id::text = p_origem_id and t.escritorio_id = esc)) then
    return json_build_object('ok', false, 'erro', 'Tarefa não encontrada.');
  elsif p_origem = 'caso' and not (public.hiadv_pode('casos', 'ver') and exists (select 1 from public.casos k where k.id::text = p_origem_id and k.escritorio_id = esc)) then
    return json_build_object('ok', false, 'erro', 'Caso não encontrado.');
  elsif p_origem = 'conversa' and not public.chat_participo(p_origem_id::uuid) then
    return json_build_object('ok', false, 'erro', 'Conversa não encontrada.');
  end if;

  select array(select unnest(public.hiadv_usuarios_citados(p_texto)) except select unnest(public.hiadv_usuarios_citados(p_antes))) into novos;
  for r in
    select lower(e.email) as email, e.usuario from public.equipe e
     where e.escritorio_id = esc and e.usuario = any (novos) and coalesce(e.ativo, true) and lower(e.email) <> eu
       and (p_origem <> 'conversa' or exists (
             select 1 from public.chat_conversas c where c.id = p_origem_id::uuid
                and (c.tipo = 'equipe' or exists (select 1 from public.chat_membros m where m.conversa_id = c.id and lower(m.email) = lower(e.email)))))
  loop
    -- a mesma pessoa no mesmo lugar ainda sem ler: atualiza em vez de empilhar
    update public.mencoes set trecho = public.hiadv_trecho_mencao(p_texto, r.usuario), de_email = eu, criado_em = now(), titulo = left(coalesce(p_titulo, ''), 160)
     where escritorio_id = esc and para_email = r.email and origem = p_origem and origem_id = p_origem_id and lida_em is null;
    if not found then
      insert into public.mencoes (escritorio_id, para_email, de_email, origem, origem_id, titulo, trecho)
      values (esc, r.email, eu, p_origem, p_origem_id, left(coalesce(p_titulo, ''), 160), public.hiadv_trecho_mencao(p_texto, r.usuario));
    end if;
    n := n + 1;
  end loop;
  return json_build_object('ok', true, 'avisados', n);
end $$;
grant execute on function public.mencao_registrar(text, text, text, text, text) to authenticated;

-- Minhas menções. O trecho só aparece para quem pode ver o lugar (senão: "mencionou você numa tarefa").
create or replace function public.mencoes_minhas(p_limite int default 60)
returns json language sql stable security definer set search_path to 'public' as $$
  select coalesce(json_agg(json_build_object(
      'id', x.id, 'origem', x.origem, 'origem_id', x.origem_id, 'de', x.de_email,
      'de_nome', coalesce((select e.nome from public.equipe e where lower(e.email) = x.de_email and e.escritorio_id = x.escritorio_id limit 1), x.de_email),
      'titulo', case when x.pode then x.titulo else '' end, 'trecho', case when x.pode then x.trecho else '' end,
      'criado_em', x.criado_em, 'lida_em', x.lida_em) order by x.criado_em desc), '[]'::json)
  from (
    select m.*, case m.origem when 'tarefa' then public.hiadv_pode('tarefas', 'ver')
                              when 'caso' then public.hiadv_pode('casos', 'ver')
                              else public.chat_participo(m.origem_id::uuid) end as pode
      from public.mencoes m
     where m.escritorio_id = public.meu_escritorio() and m.para_email = lower(auth.jwt() ->> 'email') and public.is_equipe()
       and (m.lida_em is null or m.criado_em > now() - interval '30 days')
     order by m.criado_em desc limit least(greatest(coalesce(p_limite, 60), 1), 200)
  ) x
$$;
grant execute on function public.mencoes_minhas(int) to authenticated;

create or replace function public.mencao_lida(p_id uuid)
returns json language sql security definer set search_path to 'public' as $$
  with u as (update public.mencoes set lida_em = coalesce(lida_em, now())
              where id = p_id and escritorio_id = public.meu_escritorio() and para_email = lower(auth.jwt() ->> 'email') returning 1)
  select json_build_object('ok', exists (select 1 from u))
$$;
grant execute on function public.mencao_lida(uuid) to authenticated;

create or replace function public.mencoes_lidas_todas()
returns json language sql security definer set search_path to 'public' as $$
  with u as (update public.mencoes set lida_em = now()
              where escritorio_id = public.meu_escritorio() and para_email = lower(auth.jwt() ->> 'email') and lida_em is null returning 1)
  select json_build_object('ok', true, 'marcadas', (select count(*) from u))
$$;
grant execute on function public.mencoes_lidas_todas() to authenticated;

commit;
