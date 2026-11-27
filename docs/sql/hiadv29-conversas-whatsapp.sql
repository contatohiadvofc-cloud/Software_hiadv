-- HiAdv 29 (27/11/2026): Conversas no padrão WhatsApp/ConversApp (auditoria C).
-- 1) Arquivar conversa só para mim (não volta sozinha quando chega mensagem) e chat_lista devolvendo arquivada_em.
-- 2) Ficha do contato: etiquetas com cor, notas internas, histórico, arquivar e bloquear (só números externos).
-- 3) Anexos perigosos (.exe, .bat, .js, .apk...) bloqueados também no banco, nas conversas e nas comunidades.
-- Pode rodar mais de uma vez. Rodar primeiro no projeto de teste. Depende de hiadv8, hiadv10, hiadv16 e hiadv23.
-- Tudo isolado por escritório (meu_escritorio()); funções security definer com search_path fixo; só "authenticated" executa.

-- ===== 1) Arquivar conversa =====
alter table public.chat_membros add column if not exists arquivada_em timestamptz;

create or replace function public.chat_arquivar(p_conversa uuid, p_arquivar boolean)
returns json language plpgsql security definer set search_path = public as $$
declare eu text := lower(auth.jwt() ->> 'email');
begin
  if not public.is_equipe() or not public.chat_participo(p_conversa)
     or not exists (select 1 from public.chat_conversas where id = p_conversa and escritorio_id = public.meu_escritorio()) then
    return json_build_object('ok', false, 'erro', 'Conversa não encontrada.');
  end if;
  -- a conversa da equipe toda não tem linha em chat_membros: cria só com a preferência
  insert into public.chat_membros (conversa_id, email) values (p_conversa, eu) on conflict do nothing;
  update public.chat_membros set arquivada_em = case when p_arquivar then coalesce(arquivada_em, now()) else null end
   where conversa_id = p_conversa and email = eu;
  return json_build_object('ok', true);
end $$;

-- mesma chat_lista do hiadv23, agora com arquivada_em (o app separa as arquivadas)
create or replace function public.chat_lista()
returns json language plpgsql security definer set search_path = public as $$
declare eu text := lower(auth.jwt() ->> 'email'); esc uuid := public.meu_escritorio(); r json; nome_esc text;
begin
  if not public.is_equipe() or esc is null then raise exception 'Acesso negado.'; end if;
  if not exists (select 1 from public.chat_conversas where tipo = 'equipe' and escritorio_id = esc) then
    select nome into nome_esc from public.escritorios where id = esc;
    insert into public.chat_conversas (tipo, titulo, chave, escritorio_id) values ('equipe', 'Equipe ' || coalesce(nome_esc, ''), 'equipe:' || esc, esc)
    on conflict (chave) do nothing;
  end if;
  select coalesce(json_agg(x order by (x.fixada_em is null), x.fixada_em desc, x.ultima_em desc), '[]'::json) into r from (
    select c.id, c.tipo, c.titulo, c.ultima_em, c.icone, c.cor,
      (select json_agg(m.email) from public.chat_membros m where m.conversa_id = c.id and (c.tipo <> 'equipe')) as membros,
      (select json_build_object('autor', u.autor, 'texto', u.texto, 'anexo', u.anexo, 'criado_em', u.criado_em)
         from public.chat_mensagens u where u.conversa_id = c.id and u.apagado_em is null order by u.criado_em desc limit 1) as ultima,
      (select count(*) from public.chat_mensagens u where u.conversa_id = c.id and u.autor <> eu and u.apagado_em is null
         and u.criado_em > coalesce((select lido_em from public.chat_membros m where m.conversa_id = c.id and m.email = eu), '-infinity'::timestamptz)) as nao_lidas,
      me.fixada_em, (case when me.silenciada_ate is null or me.silenciada_ate <= now() then null else me.silenciada_ate::text end) as silenciada_ate,
      me.arquivada_em
    from public.chat_conversas c
    left join public.chat_membros me on me.conversa_id = c.id and me.email = eu
    where c.escritorio_id = esc
      and (c.tipo = 'equipe' or me.email is not null)
      and (me.oculta_em is null or c.ultima_em > me.oculta_em)
  ) x;
  return r;
end $$;

-- ===== 2) Ficha do contato =====
alter table public.chat_contatos add column if not exists etiquetas jsonb not null default '[]'::jsonb;
alter table public.chat_contatos add column if not exists arquivado_em timestamptz;
alter table public.chat_contatos add column if not exists arquivado_por text;
alter table public.chat_contatos add column if not exists bloqueado_em timestamptz;
alter table public.chat_contatos add column if not exists bloqueado_por text;

create table if not exists public.chat_contato_notas (
  id          uuid primary key default gen_random_uuid(),
  contato_id  uuid not null references public.chat_contatos(id) on delete cascade,
  escritorio_id uuid not null,
  autor       text not null,
  texto       text not null check (length(btrim(texto)) between 1 and 1000),
  criado_em   timestamptz not null default now(),
  apagado_em  timestamptz
);
create index if not exists chat_contato_notas_contato on public.chat_contato_notas (contato_id, criado_em desc);
alter table public.chat_contato_notas enable row level security;
revoke all on public.chat_contato_notas from anon, authenticated;

create table if not exists public.chat_contato_eventos (
  id          bigint generated always as identity primary key,
  contato_id  uuid not null references public.chat_contatos(id) on delete cascade,
  escritorio_id uuid not null,
  quem        text,
  oque        text not null,
  quando      timestamptz not null default now()
);
create index if not exists chat_contato_eventos_contato on public.chat_contato_eventos (contato_id, quando desc);
alter table public.chat_contato_eventos enable row level security;
revoke all on public.chat_contato_eventos from anon, authenticated;

-- id do contato no meu escritório; para pessoa da equipe sem cadastro (p_email), cria com o nome dela
create or replace function public.contato_resolver(p_id uuid, p_email text)
returns uuid language plpgsql security definer set search_path = public as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); cid uuid; v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
begin
  if not public.is_equipe() or esc is null then return null; end if;
  if p_id is not null then
    select id into cid from public.chat_contatos where id = p_id and escritorio_id = esc;
    return cid;
  end if;
  if v_email is null or not exists (select 1 from public.equipe e where e.email = v_email and e.escritorio_id = esc) then return null; end if;
  select id into cid from public.chat_contatos where escritorio_id = esc and tipo = 'equipe' and email = v_email;
  if cid is null then
    insert into public.chat_contatos (escritorio_id, tipo, email, nome, criado_por)
    values (esc, 'equipe', v_email, left(coalesce(nullif(btrim(public.chat_nome(v_email)), ''), split_part(v_email, '@', 1)), 60), eu)
    on conflict (escritorio_id, email) where tipo = 'equipe' do update set email = excluded.email
    returning id into cid;
  end if;
  return cid;
end $$;

create or replace function public.contato_evento(p_contato uuid, p_oque text)
returns void language sql security definer set search_path = public as $$
  insert into public.chat_contato_eventos (contato_id, escritorio_id, quem, oque)
  select p_contato, public.meu_escritorio(), lower(auth.jwt() ->> 'email'), p_oque;
$$;

create or replace function public.contato_etiquetas(p_id uuid, p_email text, p_etiquetas jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare cid uuid := public.contato_resolver(p_id, p_email); e jsonb; limpas jsonb := '[]'::jsonb; nomes text[] := '{}'; n text; c text;
begin
  if cid is null then return json_build_object('ok', false, 'erro', 'Contato não encontrado.'); end if;
  if jsonb_typeof(coalesce(p_etiquetas, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_etiquetas, '[]'::jsonb)) > 8 then
    return json_build_object('ok', false, 'erro', 'Use até 8 etiquetas por contato.'); end if;
  for e in select * from jsonb_array_elements(coalesce(p_etiquetas, '[]'::jsonb)) loop
    n := btrim(coalesce(e ->> 'nome', '')); c := coalesce(e ->> 'cor', '');
    if length(n) < 1 or length(n) > 24 then return json_build_object('ok', false, 'erro', 'Cada etiqueta precisa ter de 1 a 24 caracteres.'); end if;
    if c !~ '^#[0-9a-fA-F]{6}$' then return json_build_object('ok', false, 'erro', 'Escolha uma cor para a etiqueta.'); end if;
    if lower(n) = any(nomes) then return json_build_object('ok', false, 'erro', 'Há etiqueta repetida.'); end if;
    nomes := nomes || lower(n);
    limpas := limpas || jsonb_build_object('nome', n, 'cor', c);
  end loop;
  update public.chat_contatos set etiquetas = limpas where id = cid;
  perform public.contato_evento(cid, 'mudou as etiquetas');
  return json_build_object('ok', true, 'id', cid);
end $$;

create or replace function public.contato_notas(p_id uuid, p_email text)
returns json language plpgsql security definer set search_path = public as $$
declare esc uuid := public.meu_escritorio(); cid uuid; v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
begin
  if not public.is_equipe() or esc is null then return json_build_object('ok', false, 'erro', 'Sem acesso aos contatos.'); end if;
  -- só lê: não cria cadastro
  if p_id is not null then select id into cid from public.chat_contatos where id = p_id and escritorio_id = esc;
  else select id into cid from public.chat_contatos where escritorio_id = esc and tipo = 'equipe' and email = v_email; end if;
  if cid is null then return json_build_object('ok', true, 'notas', '[]'::json, 'historico', '[]'::json); end if;
  return json_build_object('ok', true,
    'notas', coalesce((select json_agg(json_build_object('id', n.id, 'texto', n.texto, 'autor', n.autor, 'criado_em', n.criado_em) order by n.criado_em desc)
       from public.chat_contato_notas n where n.contato_id = cid and n.apagado_em is null), '[]'::json),
    'historico', coalesce((select json_agg(json_build_object('quando', x.quando, 'quem', x.quem, 'oque', x.oque) order by x.quando desc) from (
        select ev.quando, ev.quem, ev.oque from public.chat_contato_eventos ev where ev.contato_id = cid
        union all select c.criado_em, c.criado_por, 'cadastrou o contato' from public.chat_contatos c where c.id = cid
        order by 1 desc limit 100) x), '[]'::json));
end $$;

create or replace function public.contato_nota_salvar(p_id uuid, p_email text, p_texto text)
returns json language plpgsql security definer set search_path = public as $$
declare cid uuid := public.contato_resolver(p_id, p_email); t text := btrim(coalesce(p_texto, '')); nid uuid;
begin
  if cid is null then return json_build_object('ok', false, 'erro', 'Contato não encontrado.'); end if;
  if length(t) < 1 then return json_build_object('ok', false, 'erro', 'Escreva a nota.'); end if;
  if length(t) > 1000 then return json_build_object('ok', false, 'erro', 'A nota pode ter até 1000 caracteres.'); end if;
  insert into public.chat_contato_notas (contato_id, escritorio_id, autor, texto) values (cid, public.meu_escritorio(), lower(auth.jwt() ->> 'email'), t) returning id into nid;
  perform public.contato_evento(cid, 'escreveu uma nota interna');
  return json_build_object('ok', true, 'id', nid);
end $$;

-- apagar nota: só quem escreveu; exclusão lógica (fica no histórico)
create or replace function public.contato_nota_apagar(p_nota uuid)
returns json language plpgsql security definer set search_path = public as $$
declare n public.chat_contato_notas;
begin
  select * into n from public.chat_contato_notas where id = p_nota and escritorio_id = public.meu_escritorio() and apagado_em is null;
  if n.id is null or not public.is_equipe() then return json_build_object('ok', false, 'erro', 'Nota não encontrada.'); end if;
  if n.autor <> lower(auth.jwt() ->> 'email') then return json_build_object('ok', false, 'erro', 'Só quem escreveu apaga a nota.'); end if;
  update public.chat_contato_notas set apagado_em = now() where id = p_nota;
  perform public.contato_evento(n.contato_id, 'apagou uma nota interna');
  return json_build_object('ok', true);
end $$;

create or replace function public.contato_arquivar(p_id uuid, p_arquivar boolean)
returns json language plpgsql security definer set search_path = public as $$
declare eu text := lower(auth.jwt() ->> 'email');
begin
  if not public.is_equipe() then return json_build_object('ok', false, 'erro', 'Sem acesso aos contatos.'); end if;
  update public.chat_contatos set arquivado_em = case when p_arquivar then coalesce(arquivado_em, now()) else null end, arquivado_por = case when p_arquivar then eu else null end
   where id = p_id and escritorio_id = public.meu_escritorio() and tipo = 'externo';
  if not found then return json_build_object('ok', false, 'erro', 'Só números externos podem ser arquivados.'); end if;
  perform public.contato_evento(p_id, case when p_arquivar then 'arquivou o contato' else 'desarquivou o contato' end);
  return json_build_object('ok', true);
end $$;

-- bloquear: o número fica marcado e o app esconde Ligar/WhatsApp; desbloquear exige nova ação. Fica no log de auditoria.
create or replace function public.contato_bloquear(p_id uuid, p_bloquear boolean)
returns json language plpgsql security definer set search_path = public as $$
declare eu text := lower(auth.jwt() ->> 'email');
begin
  if not public.is_equipe() then return json_build_object('ok', false, 'erro', 'Sem acesso aos contatos.'); end if;
  update public.chat_contatos set bloqueado_em = case when p_bloquear then coalesce(bloqueado_em, now()) else null end, bloqueado_por = case when p_bloquear then eu else null end
   where id = p_id and escritorio_id = public.meu_escritorio() and tipo = 'externo';
  if not found then return json_build_object('ok', false, 'erro', 'Só números externos podem ser bloqueados.'); end if;
  perform public.contato_evento(p_id, case when p_bloquear then 'bloqueou o contato' else 'desbloqueou o contato' end);
  perform public.auditar('contato', case when p_bloquear then 'contato bloqueado' else 'contato desbloqueado' end, p_id::text);
  return json_build_object('ok', true);
end $$;

-- contato_lista do hiadv23 + etiquetas, arquivado e bloqueado
create or replace function public.contato_lista()
returns json language sql stable security definer set search_path = public as $$
  select case when public.is_equipe() then coalesce((select json_agg(json_build_object('id', c.id, 'tipo', c.tipo, 'email', c.email, 'telefone', c.telefone, 'email_contato', c.email_contato,
    'nome', c.nome, 'obs', c.obs, 'editado_por', coalesce(c.editado_por, c.criado_por), 'editado_em', coalesce(c.editado_em, c.criado_em),
    'etiquetas', c.etiquetas, 'arquivado_em', c.arquivado_em, 'bloqueado_em', c.bloqueado_em) order by c.tipo, lower(c.nome))
    from public.chat_contatos c where c.escritorio_id = public.meu_escritorio()), '[]'::json) else '[]'::json end;
$$;

-- ===== 3) Anexos perigosos =====
create or replace function public.anexo_perigoso(p_anexo jsonb)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(lower(regexp_replace(btrim(coalesce(p_anexo ->> 'nome', '')), '[\s.]+$', '')) ~
    '\.(exe|bat|cmd|com|msi|scr|pif|cpl|js|jse|vbs|vbe|wsf|wsh|ps1|psm1|hta|jar|apk|app|dmg|sh|reg|lnk|dll|iso)$', false);
$$;

create or replace function public.anexo_bloquear_perigoso()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.anexo is not null and public.anexo_perigoso(new.anexo) then
    raise exception 'Programas e scripts (.exe, .bat, .js, .apk...) não podem ser enviados.';
  end if;
  return new;
end $$;

drop trigger if exists chat_mensagens_anexo_seguro on public.chat_mensagens;
create trigger chat_mensagens_anexo_seguro before insert or update of anexo on public.chat_mensagens
  for each row execute function public.anexo_bloquear_perigoso();
drop trigger if exists comunidade_mensagens_anexo_seguro on public.comunidade_mensagens;
create trigger comunidade_mensagens_anexo_seguro before insert or update of anexo on public.comunidade_mensagens
  for each row execute function public.anexo_bloquear_perigoso();

-- ===== permissões =====
revoke all on function public.chat_arquivar(uuid, boolean), public.chat_lista(), public.contato_resolver(uuid, text), public.contato_evento(uuid, text),
  public.contato_etiquetas(uuid, text, jsonb), public.contato_notas(uuid, text), public.contato_nota_salvar(uuid, text, text), public.contato_nota_apagar(uuid),
  public.contato_arquivar(uuid, boolean), public.contato_bloquear(uuid, boolean), public.contato_lista(), public.anexo_perigoso(jsonb), public.anexo_bloquear_perigoso() from public, anon;
grant execute on function public.chat_arquivar(uuid, boolean), public.chat_lista(), public.contato_etiquetas(uuid, text, jsonb), public.contato_notas(uuid, text),
  public.contato_nota_salvar(uuid, text, text), public.contato_nota_apagar(uuid), public.contato_arquivar(uuid, boolean), public.contato_bloquear(uuid, boolean),
  public.contato_lista() to authenticated;
-- contato_resolver e contato_evento são internas (só chamadas pelas funções acima)
revoke all on function public.contato_resolver(uuid, text), public.contato_evento(uuid, text) from authenticated;
-- a verificação do anexo roda dentro do gatilho com o usuário de quem envia: precisa poder executá-la
grant execute on function public.anexo_perigoso(jsonb) to authenticated;
