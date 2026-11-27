-- HiAdv 23 (27/11/2026): conversas e grupos 100% editáveis, como no WhatsApp.
-- 1) Preferências por pessoa em cada conversa: fixar, silenciar e tirar da minha lista.
-- 2) Ícone (emoji) e cor do grupo, com aviso de sistema na conversa.
-- 3) Contatos: telefone e e-mail também para pessoas da equipe; e-mail para números externos.
-- Pode rodar mais de uma vez. Rodar primeiro no projeto de teste. Depende de hiadv8, hiadv10 e hiadv16.

-- ===== 1) Preferências pessoais =====
alter table public.chat_membros add column if not exists fixada_em timestamptz;
alter table public.chat_membros add column if not exists silenciada_ate timestamptz;   -- 'infinity' = para sempre
alter table public.chat_membros add column if not exists oculta_em timestamptz;         -- "apagar conversa" da minha lista

-- p_fixar: true/false (null = não mexe). p_silenciar: 'nao' | '8h' | '1sem' | 'sempre' (null = não mexe).
-- p_ocultar: true tira da minha lista (volta sozinha quando chegar mensagem nova); false desfaz.
-- A conversa da equipe toda não tem linha em chat_membros: a linha é criada aqui, só com as preferências.
create or replace function public.chat_preferencia(p_conversa uuid, p_fixar boolean, p_silenciar text, p_ocultar boolean default null)
returns json language plpgsql security definer set search_path = public as $$
declare eu text := lower(auth.jwt() ->> 'email'); ate timestamptz; tipo_c text;
begin
  if not public.chat_participo(p_conversa) then return json_build_object('ok', false, 'erro', 'Conversa não encontrada.'); end if;
  select tipo into tipo_c from public.chat_conversas where id = p_conversa;
  if p_silenciar is not null and p_silenciar not in ('nao', '8h', '1sem', 'sempre') then return json_build_object('ok', false, 'erro', 'Opção de silêncio inválida.'); end if;
  if p_ocultar and tipo_c = 'equipe' then return json_build_object('ok', false, 'erro', 'A conversa da equipe toda não pode ser apagada.'); end if;
  insert into public.chat_membros (conversa_id, email) values (p_conversa, eu) on conflict do nothing;
  ate := case p_silenciar when '8h' then now() + interval '8 hours' when '1sem' then now() + interval '7 days' when 'sempre' then 'infinity'::timestamptz else null end;
  update public.chat_membros set
    fixada_em = case when p_fixar is null then fixada_em when p_fixar then coalesce(fixada_em, now()) else null end,
    silenciada_ate = case when p_silenciar is null then silenciada_ate else ate end,
    oculta_em = case when p_ocultar is null then oculta_em when p_ocultar then now() else null end
   where conversa_id = p_conversa and email = eu;
  return json_build_object('ok', true);
end $$;

-- ===== 2) Ícone e cor do grupo =====
alter table public.chat_conversas add column if not exists icone text;
alter table public.chat_conversas add column if not exists cor text;

create or replace function public.chat_grupo_icone(p_conversa uuid, p_icone text, p_cor text)
returns json language plpgsql security definer set search_path = public as $$
declare eu text := lower(auth.jwt() ->> 'email'); c public.chat_conversas; ic text := nullif(btrim(coalesce(p_icone, '')), ''); co text := nullif(btrim(coalesce(p_cor, '')), '');
begin
  select * into c from public.chat_conversas where id = p_conversa and tipo = 'grupo' and escritorio_id = public.meu_escritorio();
  if c.id is null or not public.chat_participo(p_conversa) then return json_build_object('ok', false, 'erro', 'Grupo não encontrado.'); end if;
  if c.so_admins_editam and not public.chat_admin_grupo(p_conversa) then return json_build_object('ok', false, 'erro', 'Só administradores podem editar os dados do grupo.'); end if;
  if ic is not null and char_length(ic) > 8 then return json_build_object('ok', false, 'erro', 'Ícone inválido.'); end if;
  if co is not null and co !~ '^#[0-9a-fA-F]{6}$' then return json_build_object('ok', false, 'erro', 'Cor inválida.'); end if;
  update public.chat_conversas set icone = ic, cor = co where id = p_conversa;
  if ic is distinct from c.icone or co is distinct from c.cor then perform public.chat_aviso(p_conversa, public.chat_nome(eu) || ' mudou o ícone do grupo'); end if;
  return json_build_object('ok', true);
end $$;

-- chat_grupo_info passa a devolver ícone e cor
create or replace function public.chat_grupo_info(p_conversa uuid)
returns json language plpgsql stable security definer set search_path = public as $$
declare eu text := lower(auth.jwt() ->> 'email'); r json;
begin
  if not public.chat_participo(p_conversa) then raise exception 'Conversa não encontrada.'; end if;
  select json_build_object('id', c.id, 'titulo', c.titulo, 'descricao', c.descricao, 'criadoPor', c.criado_por, 'criadoEm', c.criado_em,
    'icone', c.icone, 'cor', c.cor,
    'soAdminsEnviam', c.so_admins_enviam, 'soAdminsEditam', c.so_admins_editam, 'euAdmin', public.chat_admin_grupo(c.id),
    'membros', coalesce((select json_agg(json_build_object('email', m.email, 'admin', m.admin, 'entrouEm', m.entrou_em) order by m.admin desc, m.entrou_em) from public.chat_membros m where m.conversa_id = c.id), '[]'))
    into r from public.chat_conversas c where c.id = p_conversa and c.tipo = 'grupo';
  if r is null then raise exception 'Grupo não encontrado.'; end if;
  return r;
end $$;

-- chat_lista: devolve fixada, silenciada, ícone/cor e esconde o que a pessoa apagou da própria lista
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
      me.fixada_em, (case when me.silenciada_ate is null or me.silenciada_ate <= now() then null else me.silenciada_ate::text end) as silenciada_ate
    from public.chat_conversas c
    left join public.chat_membros me on me.conversa_id = c.id and me.email = eu
    where c.escritorio_id = esc
      and (c.tipo = 'equipe' or me.email is not null)
      and (me.oculta_em is null or c.ultima_em > me.oculta_em)
  ) x;
  return r;
end $$;

-- ===== 3) Contatos: telefone e e-mail =====
alter table public.chat_contatos add column if not exists email_contato text check (email_contato is null or (length(email_contato) <= 120 and email_contato ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'));
-- pessoa da equipe também pode ter telefone no contato (a restrição antiga exigia telefone vazio)
alter table public.chat_contatos drop constraint if exists chat_contatos_check;
alter table public.chat_contatos add constraint chat_contatos_check check (
  (tipo = 'equipe' and email is not null and (telefone is null or telefone ~ '^\+[1-9][0-9]{9,14}$'))
  or (tipo = 'externo' and telefone ~ '^\+[1-9][0-9]{9,14}$'));

create or replace function public.contato_lista()
returns json language sql stable security definer set search_path = public as $$
  select case when public.is_equipe() then coalesce((select json_agg(json_build_object('id', c.id, 'tipo', c.tipo, 'email', c.email, 'telefone', c.telefone, 'email_contato', c.email_contato,
    'nome', c.nome, 'obs', c.obs, 'editado_por', coalesce(c.editado_por, c.criado_por), 'editado_em', coalesce(c.editado_em, c.criado_em)) order by c.tipo, lower(c.nome))
    from public.chat_contatos c where c.escritorio_id = public.meu_escritorio()), '[]'::json) else '[]'::json end;
$$;

create or replace function public.contato_salvar(p jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare eu text := lower(auth.jwt() ->> 'email'); esc uuid := public.meu_escritorio(); cid uuid := nullif(p ->> 'id', '')::uuid;
        v_tipo text := coalesce(p ->> 'tipo', 'externo'); v_nome text := btrim(coalesce(p ->> 'nome', ''));
        v_email text := nullif(lower(btrim(p ->> 'email')), ''); v_tel text := nullif(regexp_replace(coalesce(p ->> 'telefone', ''), '[^0-9+]', '', 'g'), '');
        v_mail text := nullif(lower(btrim(coalesce(p ->> 'emailContato', ''))), ''); v_obs text := nullif(btrim(coalesce(p ->> 'obs', '')), '');
begin
  if not public.is_equipe() or esc is null then return json_build_object('ok', false, 'erro', 'Sem acesso aos contatos.'); end if;
  if length(v_nome) < 1 or length(v_nome) > 60 then return json_build_object('ok', false, 'erro', 'O nome precisa ter de 1 a 60 caracteres.'); end if;
  if length(coalesce(v_obs, '')) > 200 then return json_build_object('ok', false, 'erro', 'A observação pode ter até 200 caracteres.'); end if;
  if v_mail is not null and (length(v_mail) > 120 or v_mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then return json_build_object('ok', false, 'erro', 'Confira o e-mail.'); end if;
  if v_tel is not null and left(v_tel, 1) <> '+' then v_tel := '+55' || ltrim(v_tel, '0'); end if;
  if v_tipo = 'equipe' then
    if not exists (select 1 from public.equipe e where e.email = v_email and e.escritorio_id = esc) then return json_build_object('ok', false, 'erro', 'Essa pessoa não é da equipe do escritório.'); end if;
    if v_tel is not null and v_tel !~ '^\+[1-9][0-9]{9,14}$' then return json_build_object('ok', false, 'erro', 'Confira o número: DDD e telefone, como (49) 99999-0000.'); end if;
    insert into public.chat_contatos (escritorio_id, tipo, email, telefone, email_contato, nome, obs, criado_por) values (esc, 'equipe', v_email, v_tel, v_mail, v_nome, v_obs, eu)
    on conflict (escritorio_id, email) where tipo = 'equipe' do update set nome = excluded.nome, obs = excluded.obs, telefone = excluded.telefone, email_contato = excluded.email_contato, editado_por = eu, editado_em = now()
    returning id into cid;
  else
    if v_tel is null or v_tel !~ '^\+[1-9][0-9]{9,14}$' then return json_build_object('ok', false, 'erro', 'Confira o número: DDD e telefone, como (49) 99999-0000.'); end if;
    if cid is null then
      insert into public.chat_contatos (escritorio_id, tipo, telefone, email_contato, nome, obs, criado_por) values (esc, 'externo', v_tel, v_mail, v_nome, v_obs, eu)
      on conflict (escritorio_id, telefone) where tipo = 'externo' do update set nome = excluded.nome, obs = excluded.obs, email_contato = excluded.email_contato, editado_por = eu, editado_em = now()
      returning id into cid;
    else
      update public.chat_contatos set telefone = v_tel, email_contato = v_mail, nome = v_nome, obs = v_obs, editado_por = eu, editado_em = now()
       where id = cid and escritorio_id = esc and tipo = 'externo';
      if not found then return json_build_object('ok', false, 'erro', 'Contato não encontrado.'); end if;
    end if;
  end if;
  perform public.auditar('contato', 'contato salvo: ' || v_nome, cid::text);
  return json_build_object('ok', true, 'id', cid);
exception when unique_violation then return json_build_object('ok', false, 'erro', 'Esse número já está nos contatos.');
end $$;

revoke all on function public.chat_preferencia(uuid, boolean, text, boolean), public.chat_grupo_icone(uuid, text, text), public.chat_grupo_info(uuid), public.chat_lista(),
  public.contato_lista(), public.contato_salvar(jsonb) from public, anon;
grant execute on function public.chat_preferencia(uuid, boolean, text, boolean), public.chat_grupo_icone(uuid, text, text), public.chat_grupo_info(uuid), public.chat_lista(),
  public.contato_lista(), public.contato_salvar(jsonb) to authenticated;
