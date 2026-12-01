-- HiAdv 35 (01/12/2026): leitura do INSS pela extensão do Chrome.
-- A extensão lê a tela do Meu INSS / INSS Digital que a própria pessoa da equipe abriu (sem senha, sem login automático)
-- e manda requerimentos, situações e comentários para cá. Cada envio usa a chave da extensão de quem leu.
-- Nada de CPF completo nem senha: só protocolo, serviço, situação e os textos que aparecem na tela.
-- Rodar primeiro no projeto de TESTE.

create extension if not exists pgcrypto;

create table if not exists public.inss_chaves (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null,
  usuario text not null,
  hash text not null unique,
  criado_em timestamptz not null default now(),
  ultimo_uso timestamptz,
  revogado_em timestamptz
);
alter table public.inss_chaves enable row level security;
create index if not exists inss_chaves_usuario on public.inss_chaves (escritorio_id, usuario) where revogado_em is null;

create table if not exists public.inss_requerimentos (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null,
  caso_id uuid references public.casos(id) on delete set null,
  protocolo text not null check (protocolo ~ '^[0-9]{6,20}$'),
  servico text,
  situacao text,
  atualizado_em timestamptz not null default now(),
  criado_em timestamptz not null default now(),
  unique (escritorio_id, protocolo)
);
alter table public.inss_requerimentos enable row level security;
create index if not exists inss_req_caso on public.inss_requerimentos (caso_id);

create table if not exists public.inss_eventos (
  id uuid primary key default gen_random_uuid(),
  requerimento_id uuid not null references public.inss_requerimentos(id) on delete cascade,
  escritorio_id uuid not null,
  tipo text not null check (tipo in ('situacao', 'comentario', 'exigencia', 'decisao', 'agendamento')),
  quando date,
  texto text not null check (length(texto) between 1 and 4000),
  assinatura text not null,
  capturado_por text not null,
  capturado_em timestamptz not null default now(),
  unique (requerimento_id, assinatura)
);
alter table public.inss_eventos enable row level security;
create index if not exists inss_ev_req on public.inss_eventos (requerimento_id, quando desc nulls last, capturado_em desc);

-- Gera a chave da extensão de quem está logado (a anterior deixa de valer). Devolve o texto puro uma vez só.
create or replace function public.hiadv_inss_chave_gerar()
returns text language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare esc uuid := public.meu_escritorio(); quem text := auth.jwt() ->> 'email'; t text;
begin
  if not public.is_equipe() or quem is null then raise exception 'Sem acesso.'; end if;
  update public.inss_chaves set revogado_em = now() where escritorio_id = esc and usuario = quem and revogado_em is null;
  t := encode(gen_random_bytes(32), 'hex');
  insert into public.inss_chaves (escritorio_id, usuario, hash) values (esc, quem, encode(digest(t, 'sha256'), 'hex'));
  return t;
end $$;

create or replace function public.hiadv_inss_chave_revogar()
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  update public.inss_chaves set revogado_em = now() where escritorio_id = public.meu_escritorio() and usuario = auth.jwt() ->> 'email' and revogado_em is null;
end $$;

create or replace function public.hiadv_inss_chave_situacao()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce((select jsonb_build_object('ativa', true, 'criada', criado_em, 'ultimo_uso', ultimo_uso)
    from public.inss_chaves where escritorio_id = public.meu_escritorio() and usuario = auth.jwt() ->> 'email' and revogado_em is null
    order by criado_em desc limit 1), jsonb_build_object('ativa', false))
  where public.is_equipe();
$$;

-- Recebe o que a extensão leu. Chamada sem login (a extensão não tem sessão): vale a chave.
-- p_dados: { requerimentos: [ { protocolo, servico?, situacao?, eventos: [ { tipo, quando?, texto } ] } ] }
create or replace function public.hiadv_inss_receber(p_chave text, p_dados jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare ch record; r jsonb; e jsonb; v_req uuid; v_caso uuid; v_prot text; n_req int := 0; n_novos int := 0; n_vinc int := 0; n_sem int := 0; v_ins int;
begin
  if p_chave is null or p_chave !~ '^[0-9a-f]{64}$' then raise exception 'Chave da extensão inválida.'; end if;
  select * into ch from public.inss_chaves where hash = encode(digest(p_chave, 'sha256'), 'hex') and revogado_em is null;
  if not found then raise exception 'Chave da extensão inválida ou desativada. Gere uma nova no HiAdv.'; end if;
  if jsonb_typeof(p_dados -> 'requerimentos') is distinct from 'array' or jsonb_array_length(p_dados -> 'requerimentos') > 200 then raise exception 'Leitura inválida.'; end if;
  update public.inss_chaves set ultimo_uso = now() where id = ch.id;
  for r in select * from jsonb_array_elements(p_dados -> 'requerimentos') loop
    v_prot := regexp_replace(coalesce(r ->> 'protocolo', ''), '\D', '', 'g');
    if v_prot !~ '^[0-9]{6,20}$' then continue; end if;
    if jsonb_typeof(r -> 'eventos') = 'array' and jsonb_array_length(r -> 'eventos') > 300 then raise exception 'Leitura inválida.'; end if;
    select id into v_caso from public.casos where escritorio_id = ch.escritorio_id and arquivado_em is null
      and (regexp_replace(coalesce(protocolo_adm, ''), '\D', '', 'g') = v_prot or regexp_replace(coalesce(nb, ''), '\D', '', 'g') = v_prot)
      order by atualizado_em desc limit 1;
    insert into public.inss_requerimentos (escritorio_id, caso_id, protocolo, servico, situacao)
      values (ch.escritorio_id, v_caso, v_prot, left(r ->> 'servico', 200), left(r ->> 'situacao', 120))
      on conflict (escritorio_id, protocolo) do update set
        servico = coalesce(excluded.servico, inss_requerimentos.servico),
        situacao = coalesce(excluded.situacao, inss_requerimentos.situacao),
        caso_id = coalesce(inss_requerimentos.caso_id, excluded.caso_id),
        atualizado_em = now()
      returning id, caso_id into v_req, v_caso;
    n_req := n_req + 1;
    if v_caso is null then n_sem := n_sem + 1; else n_vinc := n_vinc + 1; end if;
    if nullif(r ->> 'situacao', '') is not null then
      insert into public.inss_eventos (requerimento_id, escritorio_id, tipo, quando, texto, assinatura, capturado_por)
        values (v_req, ch.escritorio_id, 'situacao', current_date, left(r ->> 'situacao', 120), md5('situacao|' || (r ->> 'situacao')), ch.usuario)
        on conflict do nothing;
      get diagnostics v_ins = row_count; n_novos := n_novos + v_ins;
    end if;
    for e in select * from jsonb_array_elements(coalesce(r -> 'eventos', '[]'::jsonb)) loop
      if coalesce(e ->> 'tipo', '') not in ('comentario', 'exigencia', 'decisao', 'agendamento') or length(coalesce(trim(e ->> 'texto'), '')) = 0 then continue; end if;
      insert into public.inss_eventos (requerimento_id, escritorio_id, tipo, quando, texto, assinatura, capturado_por)
        values (v_req, ch.escritorio_id, e ->> 'tipo',
          case when (e ->> 'quando') ~ '^\d{4}-\d{2}-\d{2}$' then (e ->> 'quando')::date end,
          left(trim(e ->> 'texto'), 4000),
          md5((e ->> 'tipo') || '|' || coalesce(e ->> 'quando', '') || '|' || left(trim(e ->> 'texto'), 4000)), ch.usuario)
        on conflict do nothing;
      get diagnostics v_ins = row_count; n_novos := n_novos + v_ins;
    end loop;
  end loop;
  return jsonb_build_object('requerimentos', n_req, 'novos', n_novos, 'vinculados', n_vinc, 'sem_caso', n_sem);
end $$;

-- Linha do tempo do INSS de um caso (para a ficha).
create or replace function public.hiadv_inss_linha(p_caso uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object('protocolo', q.protocolo, 'servico', q.servico, 'situacao', q.situacao, 'atualizado', q.atualizado_em,
    'eventos', (select coalesce(jsonb_agg(jsonb_build_object('tipo', ev.tipo, 'quando', ev.quando, 'texto', ev.texto, 'capturado', ev.capturado_em, 'por', ev.capturado_por)
      order by ev.quando desc nulls last, ev.capturado_em desc), '[]'::jsonb) from public.inss_eventos ev where ev.requerimento_id = q.id))
    order by q.atualizado_em desc), '[]'::jsonb)
  from public.inss_requerimentos q
  where q.caso_id = p_caso and q.escritorio_id = public.meu_escritorio() and public.is_equipe();
$$;

revoke all on function public.hiadv_inss_receber(text, jsonb) from public;
grant execute on function public.hiadv_inss_receber(text, jsonb) to anon, authenticated;
revoke all on function public.hiadv_inss_chave_gerar(), public.hiadv_inss_chave_revogar(), public.hiadv_inss_chave_situacao(), public.hiadv_inss_linha(uuid) from public, anon;
grant execute on function public.hiadv_inss_chave_gerar(), public.hiadv_inss_chave_revogar(), public.hiadv_inss_chave_situacao(), public.hiadv_inss_linha(uuid) to authenticated;
