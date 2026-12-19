-- HiAdv 52 (18/12/2026): envio dos compromissos ao Google Agenda, pela conta Google de cada pessoa.
-- APLICAR SÓ NO PROJETO DE TESTE. Produção só com autorização dos gestores.
--
-- Como funciona:
--   1. A pessoa toca em "Conectar Google Agenda"; a função `google-agenda` abre o consentimento do Google
--      com o escopo calendar.app.created (o HiAdv só cria e mexe na agenda "HiAdv"; não lê os outros eventos).
--   2. O Google devolve o código; a função troca pelo refresh token, cria a agenda "HiAdv" e guarda o token no Vault.
--   3. Gatilhos em perícias, audiências e tarefas põem o que mudou numa fila; a função envia a cada minuto.
--   4. Só ida: o que for mexido no Google não volta para o HiAdv.
-- Minimização (LGPD): o evento leva tipo, iniciais do cliente, data/hora, local e um link de volta ao HiAdv.
--   Nunca vão CID, diagnóstico, laudo, CPF, telefone, número do benefício nem anotações.
--   O ADM pode trocar as iniciais pelo nome completo (nivel = 'nome').
-- Depende de: meu_escritorio(), meu_papel(), is_equipe(), hiadv_sou_code(), hiadv31_sou_adm(), auditoria, pericias, audiencias, tarefas.

-- Ajuste do escritório (só ADM muda).
create table if not exists public.google_agenda_ajustes (
  escritorio_id uuid primary key references public.escritorios(id) on delete cascade,
  nivel text not null default 'iniciais' check (nivel in ('iniciais', 'nome')),
  equipe_tudo boolean not null default false,   -- true: cada pessoa recebe os compromissos do escritório inteiro
  mudado_por text, mudado_em timestamptz
);
alter table public.google_agenda_ajustes enable row level security;
revoke all on public.google_agenda_ajustes from public, anon, authenticated;

-- Uma conexão por pessoa (e-mail do login) e escritório.
create table if not exists public.google_agenda_contas (
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  email text not null,
  google_email text,
  calendario_id text,
  segredo_id uuid,                -- vault.secrets.id do refresh token
  ativo boolean not null default true,
  conectado_em timestamptz not null default now(),
  ultimo_envio_em timestamptz, ultimo_erro text,
  primary key (escritorio_id, email)
);
alter table public.google_agenda_contas enable row level security;
revoke all on public.google_agenda_contas from public, anon, authenticated;

-- Qual evento do Google corresponde a qual compromisso, por pessoa (para remarcar e cancelar).
create table if not exists public.google_agenda_eventos (
  escritorio_id uuid not null,
  email text not null,
  origem text not null check (origem in ('pericia', 'audiencia', 'prazo')),
  ref_id uuid not null,
  evento_id text not null,
  assinatura text not null,       -- sha256 do corpo enviado: igual = nada a fazer
  enviado_em timestamptz not null default now(),
  primary key (escritorio_id, email, origem, ref_id),
  foreign key (escritorio_id, email) references public.google_agenda_contas(escritorio_id, email) on delete cascade
);
alter table public.google_agenda_eventos enable row level security;
revoke all on public.google_agenda_eventos from public, anon, authenticated;

-- Fila do que mudou. Guarda só o ponteiro, nunca o conteúdo.
create table if not exists public.google_agenda_fila (
  id bigint generated always as identity primary key,
  escritorio_id uuid not null,
  origem text not null check (origem in ('pericia', 'audiencia', 'prazo')),
  ref_id uuid not null,
  criado_em timestamptz not null default now(),
  tentativas int not null default 0
);
create index if not exists google_agenda_fila_ordem on public.google_agenda_fila (criado_em);
alter table public.google_agenda_fila enable row level security;
revoke all on public.google_agenda_fila from public, anon, authenticated;

-- "state" do OAuth: amarra a volta do Google à pessoa que pediu (vale 10 minutos, uso único).
create table if not exists public.google_agenda_pedidos (
  estado_hash text primary key,
  escritorio_id uuid not null,
  email text not null,
  expira_em timestamptz not null default now() + interval '10 minutes'
);
alter table public.google_agenda_pedidos enable row level security;
revoke all on public.google_agenda_pedidos from public, anon, authenticated;

-- Gatilhos: só enfileiram quando há alguém conectado no escritório.
create or replace function public.hiadv52_enfileirar() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare r record := coalesce(new, old); v_origem text := case tg_table_name when 'pericias' then 'pericia' when 'audiencias' then 'audiencia' else 'prazo' end;
begin
  -- tarefas sem prazo fatal (antes e depois) não interessam; campos lidos por json para servir às três tabelas
  if tg_table_name = 'tarefas' then
    if coalesce(to_jsonb(new) ->> 'prazo_fatal', to_jsonb(old) ->> 'prazo_fatal') is null then return null; end if;
  end if;
  if exists (select 1 from public.google_agenda_contas c where c.escritorio_id = r.escritorio_id and c.ativo) then
    insert into public.google_agenda_fila (escritorio_id, origem, ref_id) values (r.escritorio_id, v_origem, r.id);
  end if;
  return null;
end $$;
drop trigger if exists hiadv52_google on public.pericias;
create trigger hiadv52_google after insert or update or delete on public.pericias for each row execute function public.hiadv52_enfileirar();
drop trigger if exists hiadv52_google on public.audiencias;
create trigger hiadv52_google after insert or update or delete on public.audiencias for each row execute function public.hiadv52_enfileirar();
drop trigger if exists hiadv52_google on public.tarefas;
create trigger hiadv52_google after insert or update or delete on public.tarefas for each row execute function public.hiadv52_enfileirar();

-- ---------- para a tela (pessoa logada) ----------
create or replace function public.google_agenda_estado() returns json language sql stable security definer set search_path to 'public' as $$
  select json_build_object(
    'conectado', c.email is not null and c.ativo, 'google_email', c.google_email, 'conectado_em', c.conectado_em,
    'ultimo_envio_em', c.ultimo_envio_em, 'ultimo_erro', c.ultimo_erro,
    'nivel', coalesce(a.nivel, 'iniciais'), 'equipe_tudo', coalesce(a.equipe_tudo, false), 'sou_adm', public.hiadv31_sou_adm())
  from (select 1) x
  left join public.google_agenda_contas c on c.escritorio_id = public.meu_escritorio() and c.email = lower(auth.jwt() ->> 'email')
  left join public.google_agenda_ajustes a on a.escritorio_id = public.meu_escritorio() $$;

create or replace function public.google_agenda_ajustar(p_nivel text, p_equipe_tudo boolean) returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_email text := lower(auth.jwt() ->> 'email');
begin
  if not public.hiadv31_sou_adm() or v_esc is null then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório muda este ajuste.'); end if;
  if p_nivel not in ('iniciais', 'nome') then return json_build_object('ok', false, 'erro', 'Opção desconhecida.'); end if;
  insert into public.google_agenda_ajustes (escritorio_id, nivel, equipe_tudo, mudado_por, mudado_em) values (v_esc, p_nivel, p_equipe_tudo, v_email, now())
    on conflict (escritorio_id) do update set nivel = excluded.nivel, equipe_tudo = excluded.equipe_tudo, mudado_por = excluded.mudado_por, mudado_em = now();
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'google_agenda', 'ajustou', p_nivel || case when p_equipe_tudo then ' + escritório inteiro' else '' end, v_esc);
  -- reenvia tudo com o novo formato
  insert into public.google_agenda_fila (escritorio_id, origem, ref_id) select escritorio_id, origem, ref_id from public.google_agenda_eventos where escritorio_id = v_esc;
  return json_build_object('ok', true);
end $$;

-- Quem está pedindo a conexão (a função usa o login da pessoa para saber escritório e e-mail).
create or replace function public.google_agenda_eu() returns json language sql stable security definer set search_path to 'public' as $$
  select case when public.is_equipe() and public.meu_escritorio() is not null
    then json_build_object('escritorio_id', public.meu_escritorio(), 'email', lower(auth.jwt() ->> 'email')) end $$;

-- ---------- só para a função google-agenda (service_role) ----------
create or replace function public.google_agenda_pedido_gravar(p_escritorio uuid, p_email text, p_hash text) returns void language sql security definer set search_path to 'public' as $$
  delete from public.google_agenda_pedidos where expira_em < now();
  insert into public.google_agenda_pedidos (estado_hash, escritorio_id, email) values (p_hash, p_escritorio, lower(p_email)) $$;

create or replace function public.google_agenda_pedido_usar(p_hash text) returns json language sql security definer set search_path to 'public' as $$
  with u as (delete from public.google_agenda_pedidos where estado_hash = p_hash returning escritorio_id, email, expira_em)
  select json_build_object('escritorio_id', escritorio_id, 'email', email) from u where expira_em > now() $$;

create or replace function public.google_agenda_conta_gravar(p_escritorio uuid, p_email text, p_google_email text, p_calendario text, p_refresh text)
returns void language plpgsql security definer set search_path to 'public', 'vault' as $$
declare v_seg uuid;
begin
  select segredo_id into v_seg from public.google_agenda_contas where escritorio_id = p_escritorio and email = lower(p_email);
  if v_seg is null then v_seg := vault.create_secret(p_refresh, 'google_agenda_' || p_escritorio || '_' || md5(lower(p_email)));
  else perform vault.update_secret(v_seg, p_refresh); end if;
  insert into public.google_agenda_contas (escritorio_id, email, google_email, calendario_id, segredo_id, ativo, conectado_em, ultimo_erro)
    values (p_escritorio, lower(p_email), p_google_email, p_calendario, v_seg, true, now(), null)
    on conflict (escritorio_id, email) do update set google_email = excluded.google_email, calendario_id = excluded.calendario_id,
      segredo_id = excluded.segredo_id, ativo = true, conectado_em = now(), ultimo_erro = null;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (lower(p_email), 'google_agenda', 'conectou', p_google_email, p_escritorio);
  -- primeira carga: tudo que já está marcado daqui para a frente
  insert into public.google_agenda_fila (escritorio_id, origem, ref_id)
    select p_escritorio, 'pericia', id from public.pericias where escritorio_id = p_escritorio and data_hora >= now() - interval '1 day'
    union all select p_escritorio, 'audiencia', id from public.audiencias where escritorio_id = p_escritorio and data_hora >= now() - interval '1 day'
    union all select p_escritorio, 'prazo', id from public.tarefas where escritorio_id = p_escritorio and status = 'aberta' and prazo_fatal >= current_date - 1;
end $$;

create or replace function public.google_agenda_conta_servidor(p_escritorio uuid, p_email text) returns json language sql stable security definer set search_path to 'public', 'vault' as $$
  select json_build_object('calendario_id', c.calendario_id, 'refresh', (select d.decrypted_secret from vault.decrypted_secrets d where d.id = c.segredo_id))
    from public.google_agenda_contas c where c.escritorio_id = p_escritorio and c.email = lower(p_email) $$;

-- Desligar: apaga o token do Vault e os vínculos. A função já revogou o token no Google antes de chamar.
create or replace function public.google_agenda_conta_apagar(p_escritorio uuid, p_email text) returns void language plpgsql security definer set search_path to 'public', 'vault' as $$
declare v_seg uuid;
begin
  select segredo_id into v_seg from public.google_agenda_contas where escritorio_id = p_escritorio and email = lower(p_email);
  if v_seg is not null then delete from vault.secrets where id = v_seg; end if;
  delete from public.google_agenda_contas where escritorio_id = p_escritorio and email = lower(p_email);
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (lower(p_email), 'google_agenda', 'desconectou', null, p_escritorio);
end $$;

-- Lote da fila (deduplicado), com o compromisso e quem deve recebê-lo, já minimizado no banco.
create or replace function public.google_agenda_lote(p_limite int default 100) returns json language plpgsql security definer set search_path to 'public' as $$
declare v_ids bigint[]; v_saida json;
begin
  select array_agg(id) into v_ids from (select id from public.google_agenda_fila order by criado_em limit p_limite for update skip locked) f;
  if v_ids is null then return '[]'::json; end if;
  v_saida := (with itens as (
    select distinct on (f.escritorio_id, f.origem, f.ref_id) f.escritorio_id, f.origem, f.ref_id from public.google_agenda_fila f where f.id = any(v_ids)
  ), dados as (
    select i.*, coalesce(a.nivel, 'iniciais') nivel, coalesce(a.equipe_tudo, false) equipe_tudo,
      case i.origem
        when 'pericia' then (select json_build_object('tipo', p.tipo, 'quando', p.data_hora, 'local', p.local, 'responsavel', p.responsavel, 'cancelado', p.status = 'cancelada',
          'cliente', (select c.nome from public.clientes c where c.id = p.cliente_id)) from public.pericias p where p.id = i.ref_id)
        when 'audiencia' then (select json_build_object('tipo', au.tipo, 'quando', au.data_hora, 'local', concat_ws(' · ', case when au.modo = 'virtual' then 'Virtual' end, au.local), 'responsavel', au.responsavel, 'cancelado', au.status = 'cancelada',
          'cliente', (select c.nome from public.clientes c where c.id = au.cliente_id)) from public.audiencias au where au.id = i.ref_id)
        else (select json_build_object('tipo', 'prazo', 'titulo', t.titulo, 'dia', t.prazo_fatal, 'responsavel', t.responsavel, 'cancelado', t.status <> 'aberta' or t.prazo_fatal is null)
          from public.tarefas t where t.id = i.ref_id)
      end dado
    from itens i left join public.google_agenda_ajustes a on a.escritorio_id = i.escritorio_id
  ), saida as (
    select coalesce(json_agg(json_build_object('escritorio_id', d.escritorio_id, 'origem', d.origem, 'ref_id', d.ref_id, 'nivel', d.nivel, 'dado', d.dado,
      'para', (select coalesce(json_agg(json_build_object('email', c.email, 'calendario_id', c.calendario_id,
                 'evento_id', (select e.evento_id from public.google_agenda_eventos e where e.escritorio_id = c.escritorio_id and e.email = c.email and e.origem = d.origem and e.ref_id = d.ref_id),
                 'assinatura', (select e.assinatura from public.google_agenda_eventos e where e.escritorio_id = c.escritorio_id and e.email = c.email and e.origem = d.origem and e.ref_id = d.ref_id))), '[]'::json)
               from public.google_agenda_contas c where c.escritorio_id = d.escritorio_id and c.ativo
                 and (d.equipe_tudo or lower(coalesce(d.dado ->> 'responsavel', '')) = c.email
                      or exists (select 1 from public.google_agenda_eventos e where e.escritorio_id = c.escritorio_id and e.email = c.email and e.origem = d.origem and e.ref_id = d.ref_id))))), '[]'::json) j
    from dados d
  )
  select j from saida);
  delete from public.google_agenda_fila where id = any(v_ids);
  return v_saida;
end $$;
-- Quem deixou de ser responsável continua na lista acima enquanto tiver o evento: assim a função apaga o evento dele.

create or replace function public.google_agenda_evento_gravar(p_escritorio uuid, p_email text, p_origem text, p_ref uuid, p_evento text, p_assinatura text)
returns void language sql security definer set search_path to 'public' as $$
  insert into public.google_agenda_eventos (escritorio_id, email, origem, ref_id, evento_id, assinatura) values (p_escritorio, lower(p_email), p_origem, p_ref, p_evento, p_assinatura)
    on conflict (escritorio_id, email, origem, ref_id) do update set evento_id = excluded.evento_id, assinatura = excluded.assinatura, enviado_em = now();
  update public.google_agenda_contas set ultimo_envio_em = now(), ultimo_erro = null where escritorio_id = p_escritorio and email = lower(p_email) $$;

create or replace function public.google_agenda_evento_apagar(p_escritorio uuid, p_email text, p_origem text, p_ref uuid) returns void language sql security definer set search_path to 'public' as $$
  delete from public.google_agenda_eventos where escritorio_id = p_escritorio and email = lower(p_email) and origem = p_origem and ref_id = p_ref $$;

create or replace function public.google_agenda_erro(p_escritorio uuid, p_email text, p_erro text, p_desligar boolean) returns void language sql security definer set search_path to 'public' as $$
  update public.google_agenda_contas set ultimo_erro = left(p_erro, 300), ativo = ativo and not p_desligar where escritorio_id = p_escritorio and email = lower(p_email) $$;

do $$ declare f text; begin
  foreach f in array array['public.google_agenda_pedido_gravar(uuid,text,text)', 'public.google_agenda_pedido_usar(text)',
    'public.google_agenda_conta_gravar(uuid,text,text,text,text)', 'public.google_agenda_conta_servidor(uuid,text)', 'public.google_agenda_conta_apagar(uuid,text)',
    'public.google_agenda_lote(int)', 'public.google_agenda_evento_gravar(uuid,text,text,uuid,text,text)', 'public.google_agenda_evento_apagar(uuid,text,text,uuid)',
    'public.google_agenda_erro(uuid,text,text,boolean)', 'public.hiadv52_enfileirar()'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated'; execute 'grant execute on function ' || f || ' to service_role';
  end loop;
  foreach f in array array['public.google_agenda_estado()', 'public.google_agenda_ajustar(text,boolean)', 'public.google_agenda_eu()'] loop
    execute 'revoke all on function ' || f || ' from public, anon'; execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
end $$;

-- Agendador (pg_cron + pg_net), a cada minuto, com o mesmo segredo HIADV_AGENDA_SEGREDO das outras funções:
-- select cron.schedule('hiadv-google-agenda', '* * * * *', $c$ select net.http_post(
--   url := 'https://<projeto>.supabase.co/functions/v1/google-agenda', headers := jsonb_build_object('Content-Type', 'application/json', 'x-hiadv-agenda', '<segredo>'),
--   body := '{"agendado":true}'::jsonb) $c$);
