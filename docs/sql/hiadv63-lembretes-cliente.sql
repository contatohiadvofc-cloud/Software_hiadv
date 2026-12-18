-- HiAdv 63 (18/12/2026): lembretes de perícia e audiência ao cliente (7 dias antes, 1 dia antes e no dia).
--
-- 1) Meu Processo: o lembrete aparece sozinho no app do cliente, calculado a partir dos compromissos que o
--    mp_inicio já mostra. Não precisa de nada deste arquivo.
-- 2) WhatsApp (opcional): só com o modelo de mensagem APROVADO pela Meta, só se o ADM ligar
--    (com confirmação e registro na auditoria) e só para o cliente que aceitou no Meu Processo.
--    Dois caminhos ("provedor"):
--    - 'meta': direto pela Cloud API, com a credencial do conector WhatsApp do escritório (conector_credencial_servidor).
--    - 'conversapp': pela API do Conversapp (WTS Chat, api.wts.chat), para o escritório que já atende pelo Conversapp.
--      O lembrete sai pelo mesmo número e aparece na conversa de lá. A chave fica no cofre (Vault), só o final volta.
--    O envio é da função "lembretes" (supabase/functions/lembretes), chamada pelo agendador. Ela NÃO mexe na
--    função "conectores".
--
-- O texto que vai à Meta NÃO tem CID, laudo, número do processo nem CPF: só o primeiro nome, o tipo
-- (perícia/audiência), dia, hora, local e o nome do escritório.
--
-- Rodar primeiro no TESTE (lanhi-teste). Produção só com autorização dos gestores.
-- Depende de: hiadv18 (Meu Processo), hiadv31 (conectores e cofre), hiadv29/38 (conector whatsapp).

-- ---------------------------------------------------------------- tabelas

-- Escolha do escritório. Sem linha = WhatsApp desligado.
create table if not exists public.escritorio_lembretes (
  escritorio_id uuid primary key references public.escritorios(id) on delete cascade,
  whatsapp      boolean not null default false,
  modelo        text not null default 'lembrete_compromisso' check (modelo ~ '^[a-z0-9_]+$' and length(modelo) <= 512),
  idioma        text not null default 'pt_BR' check (idioma ~ '^[a-z]{2}(_[A-Z]{2})?$'),
  alterado_por  text,
  alterado_em   timestamptz
);
alter table public.escritorio_lembretes add column if not exists provedor text not null default 'meta';
alter table public.escritorio_lembretes add column if not exists conversapp_canal text;      -- número do WhatsApp no Conversapp ou o id do canal
alter table public.escritorio_lembretes add column if not exists conversapp_segredo_id uuid; -- vault.secrets.id da chave da API
alter table public.escritorio_lembretes add column if not exists conversapp_final text;      -- 4 últimos caracteres, para conferência
do $$ begin
  alter table public.escritorio_lembretes add constraint escritorio_lembretes_provedor check (provedor in ('meta', 'conversapp'));
exception when duplicate_object then null; end $$;
alter table public.escritorio_lembretes enable row level security;
revoke all on public.escritorio_lembretes from public, anon, authenticated;

-- Aceite do próprio cliente, dado no Meu Processo. Sem linha ou whatsapp = false: nada vai pelo WhatsApp.
create table if not exists public.cliente_lembrete_aceite (
  cliente_id    uuid primary key references public.clientes(id) on delete cascade,
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  whatsapp      boolean not null default false,
  em            timestamptz not null default now(),
  origem        text not null default 'meu_processo' check (origem in ('meu_processo'))
);
alter table public.cliente_lembrete_aceite enable row level security;
revoke all on public.cliente_lembrete_aceite from public, anon, authenticated;

-- Registro de cada lembrete pelo WhatsApp. A chave única impede mandar o mesmo lembrete duas vezes.
-- A data entra na chave: remarcou, o cliente recebe os lembretes da data nova.
create table if not exists public.cliente_lembretes (
  id            uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  cliente_id    uuid not null references public.clientes(id) on delete cascade,
  origem        text not null check (origem in ('pericia', 'audiencia')),
  ref           uuid not null,
  data_hora     timestamptz not null,
  marco         text not null check (marco in ('7d', '1d', '0d')),
  canal         text not null default 'whatsapp' check (canal in ('whatsapp')),
  status        text not null check (status in ('enviado', 'falhou')),
  wa_id         text,
  erro          text,
  em            timestamptz not null default now(),
  unique (origem, ref, data_hora, marco, canal)
);
create index if not exists cliente_lembretes_escritorio on public.cliente_lembretes (escritorio_id, em desc);
alter table public.cliente_lembretes enable row level security;
revoke all on public.cliente_lembretes from public, anon, authenticated;

-- ---------------------------------------------------------------- regra do marco (uma só, usada em tudo)

-- Quantos dias de calendário (horário de Brasília) faltam: 7 → '7d', 1 → '1d', 0 → '0d'; o resto não lembra.
create or replace function public.lembrete_marco(p_data_hora timestamptz, p_agora timestamptz default now())
returns text language sql immutable set search_path = public as $$
  select case ((p_data_hora at time zone 'America/Sao_Paulo')::date - (p_agora at time zone 'America/Sao_Paulo')::date)
    when 7 then '7d' when 1 then '1d' when 0 then case when p_data_hora > p_agora then '0d' end end $$;

-- O escritório consegue mandar pelo WhatsApp? (ligou e o provedor escolhido está pronto)
create or replace function public.lembretes_whatsapp_pronto(p_escritorio uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.escritorio_lembretes e where e.escritorio_id = p_escritorio and e.whatsapp and (
    (e.provedor = 'meta' and exists (select 1 from public.escritorio_conectores c where c.escritorio_id = e.escritorio_id and c.conector = 'whatsapp' and c.ativo))
    or (e.provedor = 'conversapp' and e.conversapp_segredo_id is not null and e.conversapp_canal is not null))) $$;

-- ---------------------------------------------------------------- lado do escritório (ADM)

create or replace function public.lembretes_config()
returns json language plpgsql stable security definer set search_path = public as $$
declare esc uuid := public.meu_escritorio(); l public.escritorio_lembretes;
begin
  if not public.is_equipe() or esc is null then raise exception 'Somente a equipe.'; end if;
  select * into l from public.escritorio_lembretes where escritorio_id = esc;
  return json_build_object(
    'whatsapp', coalesce(l.whatsapp, false),
    'modelo', coalesce(l.modelo, 'lembrete_compromisso'),
    'idioma', coalesce(l.idioma, 'pt_BR'),
    'alteradoPor', l.alterado_por, 'alteradoEm', l.alterado_em,
    'provedor', coalesce(l.provedor, 'meta'), 'conversappCanal', l.conversapp_canal, 'conversappFinal', l.conversapp_final,
    'whatsappConectado', exists (select 1 from public.escritorio_conectores c where c.escritorio_id = esc and c.conector = 'whatsapp' and c.ativo),
    'clientesAceitaram', (select count(*) from public.cliente_lembrete_aceite a where a.escritorio_id = esc and a.whatsapp),
    'enviados30d', (select count(*) from public.cliente_lembretes x where x.escritorio_id = esc and x.status = 'enviado' and x.em > now() - interval '30 days'),
    'falhas30d', (select count(*) from public.cliente_lembretes x where x.escritorio_id = esc and x.status = 'falhou' and x.em > now() - interval '30 days'));
end $$;

-- Ligar o WhatsApp é mensagem ao cliente: exige ADM, confirmação explícita (p_confirmo) e fica na auditoria.
drop function if exists public.lembretes_config_salvar(boolean, text, text, boolean);
create or replace function public.lembretes_config_salvar(p_whatsapp boolean, p_modelo text, p_idioma text, p_confirmo boolean default false,
  p_provedor text default 'meta', p_canal text default null)
returns json language plpgsql security definer set search_path = public as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email');
  mo text := lower(btrim(coalesce(p_modelo, ''))); idi text := btrim(coalesce(p_idioma, 'pt_BR'));
  pv text := coalesce(nullif(btrim(p_provedor), ''), 'meta'); ca text := nullif(btrim(coalesce(p_canal, '')), ''); liga boolean := coalesce(p_whatsapp, false);
begin
  if not public.hiadv31_sou_adm() or esc is null then return json_build_object('ok', false, 'erro', 'Só o Gestor do escritório muda os lembretes.'); end if;
  if mo !~ '^[a-z0-9_]+$' or length(mo) > 512 then return json_build_object('ok', false, 'erro', 'Use o nome do modelo exatamente como está na Meta (letras minúsculas, números e _).'); end if;
  if idi !~ '^[a-z]{2}(_[A-Z]{2})?$' then return json_build_object('ok', false, 'erro', 'Idioma inválido. Use pt_BR.'); end if;
  if pv not in ('meta', 'conversapp') then return json_build_object('ok', false, 'erro', 'Escolha por onde enviar.'); end if;
  if ca is not null and ca !~ '^[A-Za-z0-9+() -]{8,64}$' then return json_build_object('ok', false, 'erro', 'Informe o número do WhatsApp do escritório no Conversapp, como (49) 3555-6767.'); end if;
  if liga and not coalesce(p_confirmo, false) then return json_build_object('ok', false, 'erro', 'Confirme que o modelo já foi aprovado pela Meta.'); end if;
  if liga and pv = 'meta' and not exists (select 1 from public.escritorio_conectores c where c.escritorio_id = esc and c.conector = 'whatsapp' and c.ativo) then
    return json_build_object('ok', false, 'erro', 'Ligue o WhatsApp do escritório em Integrações antes.');
  end if;
  if liga and pv = 'conversapp' and (ca is null or not exists (select 1 from public.escritorio_lembretes e where e.escritorio_id = esc and e.conversapp_segredo_id is not null)) then
    return json_build_object('ok', false, 'erro', 'Salve a chave da API e o canal do Conversapp antes.');
  end if;
  insert into public.escritorio_lembretes (escritorio_id, whatsapp, modelo, idioma, provedor, conversapp_canal, alterado_por, alterado_em)
  values (esc, liga, mo, idi, pv, ca, eu, now())
  on conflict (escritorio_id) do update set whatsapp = excluded.whatsapp, modelo = excluded.modelo, idioma = excluded.idioma,
    provedor = excluded.provedor, conversapp_canal = coalesce(excluded.conversapp_canal, public.escritorio_lembretes.conversapp_canal), alterado_por = eu, alterado_em = now();
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (eu, 'cliente', case when liga then 'ligou' else 'desligou' end || ' os lembretes de perícia e audiência pelo WhatsApp',
          'modelo ' || mo || ' (' || idi || ') via ' || pv, esc);
  return json_build_object('ok', true);
end $$;

-- Chave da API do Conversapp: vai para o cofre; só os 4 últimos caracteres ficam visíveis. Vazio apaga.
create or replace function public.lembretes_conversapp_chave(p_chave text)
returns json language plpgsql security definer set search_path = public, vault as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); k text := btrim(coalesce(p_chave, '')); v_seg uuid;
begin
  if not public.hiadv31_sou_adm() or esc is null then return json_build_object('ok', false, 'erro', 'Só o Gestor do escritório muda os lembretes.'); end if;
  if k <> '' and (length(k) < 16 or length(k) > 4000 or k ~ '\s') then return json_build_object('ok', false, 'erro', 'Cole a chave da API inteira, sem espaços.'); end if;
  insert into public.escritorio_lembretes (escritorio_id) values (esc) on conflict (escritorio_id) do nothing;
  select conversapp_segredo_id into v_seg from public.escritorio_lembretes where escritorio_id = esc;
  if k = '' then
    if v_seg is not null then delete from vault.secrets where id = v_seg; end if;
    update public.escritorio_lembretes set conversapp_segredo_id = null, conversapp_final = null, whatsapp = case when provedor = 'conversapp' then false else whatsapp end,
      alterado_por = eu, alterado_em = now() where escritorio_id = esc;
  else
    if v_seg is null then v_seg := vault.create_secret(k, 'hiadv63_conversapp_' || esc::text, 'Conversapp (lembretes ao cliente)');
    else perform vault.update_secret(v_seg, k); end if;
    update public.escritorio_lembretes set conversapp_segredo_id = v_seg, conversapp_final = right(k, 4), alterado_por = eu, alterado_em = now() where escritorio_id = esc;
  end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'conector', case when k = '' then 'apagou' else 'salvou' end || ' a chave do Conversapp', 'lembretes ao cliente', esc);
  return json_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- lado do cliente (Meu Processo, pelo link pessoal)

create or replace function public.mp_lembretes(p_token text)
returns json language plpgsql stable security definer set search_path = public as $$
declare l public.portal_links := public.mp_cliente(p_token);
begin
  if l.id is null then return json_build_object('ok', false); end if;
  return json_build_object('ok', true,
    'disponivel', public.lembretes_whatsapp_pronto(l.escritorio_id),
    'temTelefone', exists (select 1 from public.clientes c where c.id = l.cliente_id and length(regexp_replace(coalesce(c.telefone, ''), '\D', '', 'g')) between 10 and 13),
    'whatsapp', coalesce((select a.whatsapp from public.cliente_lembrete_aceite a where a.cliente_id = l.cliente_id), false));
end $$;

create or replace function public.mp_lembretes_aceitar(p_token text, p_whatsapp boolean)
returns json language plpgsql security definer set search_path = public as $$
declare l public.portal_links := public.mp_cliente(p_token);
begin
  if l.id is null then return json_build_object('ok', false, 'erro', 'Este link não está mais valendo.'); end if;
  if not public.limitar('mp_lembrete:' || l.cliente_id, 20, interval '1 hour') then return json_build_object('ok', false, 'erro', 'Muitas mudanças seguidas. Aguarde um pouco.'); end if;
  insert into public.cliente_lembrete_aceite (cliente_id, escritorio_id, whatsapp, em) values (l.cliente_id, l.escritorio_id, coalesce(p_whatsapp, false), now())
  on conflict (cliente_id) do update set whatsapp = excluded.whatsapp, em = now();
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values ('cliente (Meu Processo)', 'cliente', case when p_whatsapp then 'aceitou' else 'recusou' end || ' lembretes pelo WhatsApp', l.cliente_id::text, l.escritorio_id);
  return json_build_object('ok', true, 'whatsapp', coalesce(p_whatsapp, false));
end $$;

-- ---------------------------------------------------------------- lado do servidor (função "lembretes", service_role)

-- O que mandar agora: escritório ligou, WhatsApp conectado e ativo, cliente aceitou e tem telefone, marco do dia
-- e ainda não registrado. Só entre 8h e 20h de Brasília (o agendador roda de hora em hora).
drop function if exists public.lembretes_whatsapp_pendentes(timestamptz);
create or replace function public.lembretes_whatsapp_pendentes(p_agora timestamptz default now())
returns table (escritorio_id uuid, cliente_id uuid, origem text, ref uuid, data_hora timestamptz, marco text,
               telefone text, nome text, tipo text, quando text, dia text, hora text, local text, escritorio text, modelo text, idioma text,
               provedor text, canal text)
language sql stable security definer set search_path = public as $$
  with compromissos as (
    select 'pericia'::text origem, p.id ref, p.escritorio_id, p.cliente_id, p.data_hora, p.local from public.pericias p
     where p.cliente_id is not null and p.data_hora > p_agora and p.data_hora < p_agora + interval '8 days'
    union all
    select 'audiencia', a.id, a.escritorio_id, a.cliente_id, a.data_hora, a.local from public.audiencias a
     where a.cliente_id is not null and a.data_hora > p_agora and a.data_hora < p_agora + interval '8 days'
  )
  select x.escritorio_id, x.cliente_id, x.origem, x.ref, x.data_hora, m.marco,
         regexp_replace(c.telefone, '\D', '', 'g'),
         split_part(btrim(c.nome), ' ', 1),
         case x.origem when 'pericia' then 'perícia' else 'audiência' end,
         case m.marco when '7d' then 'daqui a 7 dias' when '1d' then 'amanhã' else 'hoje' end,
         to_char(x.data_hora at time zone 'America/Sao_Paulo', 'DD/MM/YYYY'),
         to_char(x.data_hora at time zone 'America/Sao_Paulo', 'HH24:MI'),
         coalesce(nullif(left(btrim(x.local), 200), ''), 'confirme com o escritório'),
         left(e.nome, 120), cfg.modelo, cfg.idioma, cfg.provedor, cfg.conversapp_canal
    from compromissos x
    cross join lateral (select public.lembrete_marco(x.data_hora, p_agora) marco) m
    join public.escritorio_lembretes cfg on cfg.escritorio_id = x.escritorio_id and public.lembretes_whatsapp_pronto(x.escritorio_id)
    join public.cliente_lembrete_aceite ac on ac.cliente_id = x.cliente_id and ac.whatsapp
    join public.clientes c on c.id = x.cliente_id and c.escritorio_id = x.escritorio_id
    join public.escritorios e on e.id = x.escritorio_id
   where m.marco is not null
     and extract(hour from p_agora at time zone 'America/Sao_Paulo') between 8 and 19
     and length(regexp_replace(coalesce(c.telefone, ''), '\D', '', 'g')) between 10 and 13
     and not exists (select 1 from public.cliente_lembretes r where r.origem = x.origem and r.ref = x.ref and r.data_hora = x.data_hora and r.marco = m.marco and r.canal = 'whatsapp')
   order by x.data_hora
   limit 500 $$;

-- Chave do Conversapp do escritório, só para a função "lembretes" (service_role).
create or replace function public.lembretes_conversapp_credencial(p_escritorio uuid)
returns json language sql stable security definer set search_path = public, vault as $$
  select json_build_object('canal', e.conversapp_canal, 'chave', (select d.decrypted_secret from vault.decrypted_secrets d where d.id = e.conversapp_segredo_id))
    from public.escritorio_lembretes e where e.escritorio_id = p_escritorio and e.provedor = 'conversapp' $$;

-- Registra o resultado. Falhou não tenta de novo sozinho (evita mensagem repetida); aparece em Configurações.
create or replace function public.lembrete_registrar(p_escritorio uuid, p_cliente uuid, p_origem text, p_ref uuid, p_data_hora timestamptz, p_marco text, p_ok boolean, p_wa_id text, p_erro text)
returns void language sql security definer set search_path = public as $$
  insert into public.cliente_lembretes (escritorio_id, cliente_id, origem, ref, data_hora, marco, status, wa_id, erro)
  values (p_escritorio, p_cliente, p_origem, p_ref, p_data_hora, p_marco, case when p_ok then 'enviado' else 'falhou' end, left(p_wa_id, 200), left(p_erro, 300))
  on conflict (origem, ref, data_hora, marco, canal) do nothing $$;

-- ---------------------------------------------------------------- permissões

do $$ begin
  revoke all on function public.lembretes_whatsapp_pendentes(timestamptz), public.lembrete_registrar(uuid, uuid, text, uuid, timestamptz, text, boolean, text, text),
    public.lembretes_conversapp_credencial(uuid), public.lembretes_whatsapp_pronto(uuid) from public, anon, authenticated;
  grant execute on function public.lembretes_whatsapp_pendentes(timestamptz), public.lembrete_registrar(uuid, uuid, text, uuid, timestamptz, text, boolean, text, text),
    public.lembretes_conversapp_credencial(uuid) to service_role;
  revoke all on function public.lembretes_config(), public.lembretes_config_salvar(boolean, text, text, boolean, text, text), public.lembretes_conversapp_chave(text) from public, anon;
  grant execute on function public.lembretes_config(), public.lembretes_config_salvar(boolean, text, text, boolean, text, text), public.lembretes_conversapp_chave(text) to authenticated;
  revoke all on function public.mp_lembretes(text), public.mp_lembretes_aceitar(text, boolean) from public;
  grant execute on function public.mp_lembretes(text), public.mp_lembretes_aceitar(text, boolean) to anon, authenticated;
end $$;

-- ---------------------------------------------------------------- agendador (rodar depois de publicar a função "lembretes")
-- De hora em hora, no minuto 5. Usa o mesmo segredo do agendador dos conectores (HIADV_AGENDA_SEGREDO), nunca o service_role.
-- Troque <PROJETO> e <SEGREDO> antes de rodar:
--
-- select cron.schedule('hiadv-lembretes-cliente', '5 * * * *', $c$
--   select net.http_post(url := 'https://<PROJETO>.supabase.co/functions/v1/lembretes',
--     headers := jsonb_build_object('Content-Type', 'application/json', 'x-hiadv-agenda', '<SEGREDO>'),
--     body := '{"agendado":true}'::jsonb) $c$);

-- ---------------------------------------------------------------- conferência (rodar no TESTE depois de aplicar: tudo true)
create or replace function public.hiadv63_conferir() returns table (item text, ok boolean) language sql stable set search_path = public as $$
  select 'marco 7 dias', public.lembrete_marco('2026-12-25 14:00-03', '2026-12-18 09:00-03') = '7d'
  union all select 'marco amanhã', public.lembrete_marco('2026-12-19 08:00-03', '2026-12-18 21:00-03') = '1d'
  union all select 'marco hoje (antes do horário)', public.lembrete_marco('2026-12-18 14:00-03', '2026-12-18 09:00-03') = '0d'
  union all select 'hoje, já passou: não lembra', public.lembrete_marco('2026-12-18 08:00-03', '2026-12-18 09:00-03') is null
  union all select '3 dias: não lembra', public.lembrete_marco('2026-12-21 14:00-03', '2026-12-18 09:00-03') is null
  union all select 'pendentes só service_role', not has_function_privilege('authenticated', 'public.lembretes_whatsapp_pendentes(timestamptz)', 'execute')
  union all select 'registrar só service_role', not has_function_privilege('anon', 'public.lembrete_registrar(uuid,uuid,text,uuid,timestamptz,text,boolean,text,text)', 'execute')
  union all select 'chave do Conversapp só service_role', not has_function_privilege('authenticated', 'public.lembretes_conversapp_credencial(uuid)', 'execute')
  union all select 'tabelas fechadas', not has_table_privilege('authenticated', 'public.cliente_lembretes', 'select') and not has_table_privilege('anon', 'public.cliente_lembrete_aceite', 'select') $$;
-- select * from public.hiadv63_conferir();
