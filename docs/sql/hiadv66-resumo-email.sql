-- HiAdv 66 (18/12/2026): resumo do dia (cada pessoa, 7h dos dias úteis) e relatório semanal com metas (ADM, segunda 7h), por e-mail.
-- APLICAR SÓ NO PROJETO DE TESTE. Produção só com autorização dos gestores.
-- Depende de: meu_escritorio(), is_equipe(), hiadv_sou_gestor(), hiadv_pode(text,text), equipe, tarefas, clientes, auditoria, hiadv_ambiente.
-- Usa, se existirem: tarefa_tipos (hiadv51), pericias, audiencias, publicacoes, casos. Sem elas, a parte some do e-mail.
-- LGPD: o e-mail leva o tipo do item, as iniciais do cliente e a data. Nunca nome completo, CPF, CID, laudo, título livre ou notas.
-- Quem recebe: só quem ligou (começa desligado). O envio fica registrado em resumo_email_envios, um por pessoa, tipo e data.

-- 1) Tabelas ------------------------------------------------------------------------------------------------
create table if not exists public.resumo_email_prefs (
  escritorio_id uuid not null,
  email text not null,
  diario boolean not null default false,
  semanal boolean not null default false,
  atualizado_em timestamptz not null default now(),
  primary key (escritorio_id, email)
);
create table if not exists public.equipe_metas (
  escritorio_id uuid not null,
  email text not null,
  tarefas_semana int check (tarefas_semana between 0 and 500),
  no_prazo_pct int check (no_prazo_pct between 0 and 100),
  atualizado_por text,
  atualizado_em timestamptz not null default now(),
  primary key (escritorio_id, email)
);
create table if not exists public.resumo_email_envios (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null,
  email text not null,
  tipo text not null check (tipo in ('diario', 'semanal', 'teste_diario', 'teste_semanal')),
  referencia date not null,
  ok boolean not null,
  erro text,
  criado_em timestamptz not null default now(),
  unique (email, tipo, referencia)
);
alter table public.resumo_email_prefs enable row level security;
alter table public.equipe_metas enable row level security;
alter table public.resumo_email_envios enable row level security;
-- Sem políticas para authenticated: tudo passa pelas funções abaixo, que conferem o escritório.
revoke all on public.resumo_email_prefs, public.equipe_metas, public.resumo_email_envios from anon, authenticated;

-- 2) Ajudantes ----------------------------------------------------------------------------------------------
create or replace function public.hiadv66_hoje() returns date language sql stable as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;

-- "Maria da Silva Souza" -> "M. S." (primeira e última palavra com 3 letras ou mais).
create or replace function public.hiadv66_iniciais(p_nome text) returns text language sql immutable as $$
  with p as (select array_agg(w order by i) a from regexp_split_to_table(btrim(coalesce(p_nome, '')), '\s+') with ordinality x(w, i) where length(w) >= 3)
  select case when a is null then null
              when cardinality(a) = 1 then upper(left(a[1], 1)) || '.'
              else upper(left(a[1], 1)) || '. ' || upper(left(a[cardinality(a)], 1)) || '.' end from p
$$;

-- Nome do tipo da tarefa (hiadv51). Sem a tabela, devolve null.
create or replace function public.hiadv66_tipo_nome(p_tipo uuid) returns text language plpgsql stable security definer set search_path to 'public' as $$
declare n text;
begin
  if p_tipo is null or to_regclass('public.tarefa_tipos') is null then return null; end if;
  execute 'select left(nome, 40) from public.tarefa_tipos where id = $1' into n using p_tipo;
  return n;
exception when others then return null;
end $$;

-- Uma tarefa no formato do e-mail: { rotulo, iniciais, data }.
create or replace function public.hiadv66_item_tarefa(t public.tarefas) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'rotulo', coalesce(public.hiadv66_tipo_nome(nullif(to_jsonb(t) ->> 'tipo_id', '')::uuid),
                       case when t.prazo_fatal is not null then 'Prazo fatal' when t.tipo = 'prazo' then 'Prazo' else 'Tarefa' end),
    'iniciais', (select public.hiadv66_iniciais(c.nome) from public.clientes c where c.id = t.cliente_id and c.escritorio_id = t.escritorio_id),
    'data', coalesce(t.prazo_fatal, t.prazo))
$$;

-- Perícias ou audiências do dia de uma pessoa: [{ rotulo, iniciais, hora }]. Sem a tabela, [].
create or replace function public.hiadv66_compromissos(p_tabela text, p_esc uuid, p_email text, p_dia date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb;
begin
  if p_tabela not in ('pericias', 'audiencias') or to_regclass('public.' || p_tabela) is null then return '[]'::jsonb; end if;
  execute format($q$
    select coalesce(jsonb_agg(jsonb_build_object(
        'rotulo', %L || case x.tipo when 'medica' then ' médica' when 'social' then ' social' when 'inicial' then ' inicial' when 'instrucao' then ' de instrução'
                             when 'conciliacao' then ' de conciliação' when 'una' then ' una' else '' end,
        'iniciais', (select public.hiadv66_iniciais(c.nome) from public.clientes c where c.id = x.cliente_id and c.escritorio_id = $1),
        'hora', to_char(x.data_hora at time zone 'America/Sao_Paulo', 'HH24:MI')) order by x.data_hora), '[]'::jsonb)
    from public.%I x
    where x.escritorio_id = $1 and lower(coalesce(x.responsavel, '')) = $2
      and (x.data_hora at time zone 'America/Sao_Paulo')::date = $3
      and coalesce(x.status, '') not in ('cancelada', 'cancelado', 'remarcada', 'realizada')$q$,
    case p_tabela when 'pericias' then 'Perícia' else 'Audiência' end, p_tabela)
  into r using p_esc, lower(p_email), p_dia;
  return r;
exception when others then return '[]'::jsonb;
end $$;

-- Publicações que chegaram nas últimas 24h para o escritório (só número). Sem a tabela, null.
create or replace function public.hiadv66_publicacoes_novas(p_esc uuid) returns int
language plpgsql stable security definer set search_path to 'public' as $$
declare n int;
begin
  if to_regclass('public.publicacoes') is null then return null; end if;
  execute 'select count(*) from public.publicacoes p where p.escritorio_id = $1 and p.criado_em >= now() - interval ''1 day''' into n using p_esc;
  return n;
exception when others then return null;
end $$;

-- 3) O conteúdo dos dois e-mails (só o servidor chama; a prévia passa pelas funções da seção 4) ---------------
create or replace function public.hiadv66_dia(p_esc uuid, p_email text, p_dia date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare eu text := lower(p_email); pessoa record; gestor boolean;
begin
  select e.nome, e.papel into pessoa from public.equipe e where e.escritorio_id = p_esc and lower(e.email) = eu and coalesce(e.ativo, true);
  if not found then return null; end if;
  gestor := pessoa.papel in ('master', 'code');
  return jsonb_build_object(
    'tipo', 'diario', 'dia', p_dia, 'nome', split_part(coalesce(pessoa.nome, ''), ' ', 1),
    'escritorio', (select x.nome from public.escritorios x where x.id = p_esc),
    'prazos', coalesce((select jsonb_agg(public.hiadv66_item_tarefa(t) order by t.prazo_fatal) from public.tarefas t
        where t.escritorio_id = p_esc and t.status = 'aberta' and lower(t.responsavel) = eu and t.prazo_fatal between p_dia and p_dia + 1), '[]'::jsonb),
    'hoje', coalesce((select jsonb_agg(public.hiadv66_item_tarefa(t)) from public.tarefas t where t.id in (select t2.id from public.tarefas t2
        where t2.escritorio_id = p_esc and t2.status = 'aberta' and lower(t2.responsavel) = eu and t2.prazo = p_dia and t2.prazo_fatal is null limit 15)), '[]'::jsonb),
    'atrasadas', (select count(*) from public.tarefas t
        where t.escritorio_id = p_esc and t.status = 'aberta' and lower(t.responsavel) = eu and coalesce(t.prazo_fatal, t.prazo) < p_dia),
    'atrasadas_lista', coalesce((select jsonb_agg(public.hiadv66_item_tarefa(t) order by coalesce(t.prazo_fatal, t.prazo)) from public.tarefas t
        where t.id in (select t2.id from public.tarefas t2 where t2.escritorio_id = p_esc and t2.status = 'aberta' and lower(t2.responsavel) = eu
          and coalesce(t2.prazo_fatal, t2.prazo) < p_dia order by coalesce(t2.prazo_fatal, t2.prazo) limit 5)), '[]'::jsonb),
    'pericias', public.hiadv66_compromissos('pericias', p_esc, eu, p_dia),
    'audiencias', public.hiadv66_compromissos('audiencias', p_esc, eu, p_dia),
    'publicacoes', case when gestor then public.hiadv66_publicacoes_novas(p_esc) end);
end $$;

-- Semana de segunda (p_inicio) a domingo. Por pessoa: feitas, no prazo, atrasadas hoje e a meta.
create or replace function public.hiadv66_semana(p_esc uuid, p_inicio date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare fim date := p_inicio + 6; novos int;
begin
  begin
    execute 'select count(*) from public.casos c where c.escritorio_id = $1
               and ((to_jsonb(c) ->> ''criado_em'')::timestamptz at time zone ''America/Sao_Paulo'')::date between $2 and $3'
      into novos using p_esc, p_inicio, fim;
  exception when others then novos := null;
  end;
  return jsonb_build_object(
    'tipo', 'semanal', 'inicio', p_inicio, 'fim', fim,
    'escritorio', (select x.nome from public.escritorios x where x.id = p_esc),
    'pessoas', coalesce((select jsonb_agg(p order by p ->> 'nome') from (
      select jsonb_build_object(
        'nome', coalesce(nullif(e.nome, ''), split_part(e.email, '@', 1)),
        'feitas', s.feitas, 'no_prazo', s.no_prazo,
        'atrasadas', (select count(*) from public.tarefas t where t.escritorio_id = p_esc and t.status = 'aberta' and lower(t.responsavel) = lower(e.email)
                        and coalesce(t.prazo_fatal, t.prazo) < public.hiadv66_hoje()),
        'meta_tarefas', m.tarefas_semana, 'meta_no_prazo', m.no_prazo_pct) p
      from public.equipe e
      left join public.equipe_metas m on m.escritorio_id = p_esc and m.email = lower(e.email)
      cross join lateral (
        select count(*) feitas,
               count(*) filter (where coalesce(t.prazo_fatal, t.prazo) is null or f.quando::date <= coalesce(t.prazo_fatal, t.prazo)) no_prazo
        from public.tarefas t
        cross join lateral (select coalesce((to_jsonb(t) ->> 'concluida_em')::timestamptz, (to_jsonb(t) ->> 'atualizado_em')::timestamptz) quando) f
        where t.escritorio_id = p_esc and t.status = 'feita' and lower(t.responsavel) = lower(e.email)
          and (f.quando at time zone 'America/Sao_Paulo')::date between p_inicio and fim) s
      where e.escritorio_id = p_esc and coalesce(e.ativo, true) and e.papel <> 'parceiro') x), '[]'::jsonb),
    'prazos_cumpridos', (select count(*) from public.tarefas t where t.escritorio_id = p_esc and t.prazo_fatal between p_inicio and fim and t.status = 'feita'),
    'prazos_vencidos', (select count(*) from public.tarefas t where t.escritorio_id = p_esc and t.prazo_fatal between p_inicio and fim and t.status = 'aberta' and t.prazo_fatal < public.hiadv66_hoje()),
    'casos_novos', novos);
end $$;

-- Quem recebe agora: pessoas ativas que ligaram o tipo e ainda não receberam nesta data.
create or replace function public.hiadv66_fila(p_tipo text, p_ref date) returns table (escritorio_id uuid, email text)
language sql stable security definer set search_path to 'public' as $$
  select p.escritorio_id, p.email from public.resumo_email_prefs p
  join public.equipe e on e.escritorio_id = p.escritorio_id and lower(e.email) = p.email and coalesce(e.ativo, true)
  where ((p_tipo = 'diario' and p.diario) or (p_tipo = 'semanal' and p.semanal and e.papel in ('master', 'code')))
    and not exists (select 1 from public.resumo_email_envios v where v.email = p.email and v.tipo = p_tipo and v.referencia = p_ref)
  order by p.escritorio_id, p.email
  limit 90
$$;

create or replace function public.hiadv66_registrar(p_esc uuid, p_email text, p_tipo text, p_ref date, p_ok boolean, p_erro text default null) returns boolean
language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.resumo_email_envios (escritorio_id, email, tipo, referencia, ok, erro)
  values (p_esc, lower(p_email), p_tipo, p_ref, p_ok, left(p_erro, 300))
  on conflict (email, tipo, referencia) do update set ok = excluded.ok, erro = excluded.erro, criado_em = now();
  return true;
end $$;

revoke all on function public.hiadv66_tipo_nome(uuid), public.hiadv66_item_tarefa(public.tarefas), public.hiadv66_compromissos(text, uuid, text, date),
  public.hiadv66_publicacoes_novas(uuid), public.hiadv66_dia(uuid, text, date), public.hiadv66_semana(uuid, date),
  public.hiadv66_fila(text, date), public.hiadv66_registrar(uuid, text, text, date, boolean, text) from public, anon, authenticated;
grant execute on function public.hiadv66_dia(uuid, text, date), public.hiadv66_semana(uuid, date),
  public.hiadv66_fila(text, date), public.hiadv66_registrar(uuid, text, text, date, boolean, text) to service_role;

-- 4) O que o app chama (pessoa logada, sempre no próprio escritório) -----------------------------------------
create or replace function public.hiadv_resumo_config() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); gestor boolean;
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  gestor := public.hiadv_sou_gestor() or public.hiadv_pode('relatorios', 'ver');
  return jsonb_build_object(
    'diario', coalesce((select p.diario from public.resumo_email_prefs p where p.escritorio_id = esc and p.email = eu), false),
    'semanal', coalesce((select p.semanal from public.resumo_email_prefs p where p.escritorio_id = esc and p.email = eu), false),
    'gestor', gestor,
    'ultimo', (select jsonb_build_object('tipo', v.tipo, 'ok', v.ok, 'quando', v.criado_em) from public.resumo_email_envios v
               where v.escritorio_id = esc and v.email = eu order by v.criado_em desc limit 1),
    'metas', case when gestor then coalesce((select jsonb_agg(jsonb_build_object('email', lower(e.email), 'nome', coalesce(nullif(e.nome, ''), split_part(e.email, '@', 1)),
                 'tarefas_semana', m.tarefas_semana, 'no_prazo_pct', m.no_prazo_pct) order by e.nome)
               from public.equipe e left join public.equipe_metas m on m.escritorio_id = esc and m.email = lower(e.email)
               where e.escritorio_id = esc and coalesce(e.ativo, true) and e.papel <> 'parceiro'), '[]'::jsonb) end);
end $$;

create or replace function public.hiadv_resumo_prefs_salvar(p_diario boolean, p_semanal boolean) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); semanal boolean;
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  semanal := coalesce(p_semanal, false) and (public.hiadv_sou_gestor() or public.hiadv_pode('relatorios', 'ver'));
  insert into public.resumo_email_prefs (escritorio_id, email, diario, semanal) values (esc, eu, coalesce(p_diario, false), semanal)
  on conflict (escritorio_id, email) do update set diario = excluded.diario, semanal = excluded.semanal, atualizado_em = now();
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (eu, 'resumo_email', 'resumo por e-mail: diário ' || case when p_diario then 'ligado' else 'desligado' end || ', semanal ' || case when semanal then 'ligado' else 'desligado' end, eu, esc);
  return jsonb_build_object('ok', true, 'semanal', semanal);
end $$;

create or replace function public.hiadv_meta_salvar(p_email text, p_tarefas_semana int, p_no_prazo_pct int) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); alvo text := lower(btrim(coalesce(p_email, '')));
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if not (public.hiadv_sou_gestor() or public.hiadv_pode('relatorios', 'ver')) then return jsonb_build_object('ok', false, 'erro', 'Só o Gestor define as metas.'); end if;
  if not exists (select 1 from public.equipe e where e.escritorio_id = esc and lower(e.email) = alvo) then return jsonb_build_object('ok', false, 'erro', 'Essa pessoa não é da equipe do escritório.'); end if;
  if p_tarefas_semana is not null and (p_tarefas_semana < 0 or p_tarefas_semana > 500) then return jsonb_build_object('ok', false, 'erro', 'Meta de tarefas entre 0 e 500.'); end if;
  if p_no_prazo_pct is not null and (p_no_prazo_pct < 0 or p_no_prazo_pct > 100) then return jsonb_build_object('ok', false, 'erro', 'Meta no prazo entre 0 e 100%.'); end if;
  insert into public.equipe_metas (escritorio_id, email, tarefas_semana, no_prazo_pct, atualizado_por) values (esc, alvo, p_tarefas_semana, p_no_prazo_pct, eu)
  on conflict (escritorio_id, email) do update set tarefas_semana = excluded.tarefas_semana, no_prazo_pct = excluded.no_prazo_pct, atualizado_por = eu, atualizado_em = now();
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (eu, 'meta', 'meta da semana: ' || coalesce(p_tarefas_semana::text, '—') || ' tarefas, ' || coalesce(p_no_prazo_pct::text, '—') || '% no prazo', alvo, esc);
  return jsonb_build_object('ok', true);
end $$;

-- Prévia: o mesmo conteúdo que o e-mail levaria hoje (diário) ou da semana passada (semanal), só para a própria pessoa.
create or replace function public.hiadv_resumo_previa(p_tipo text) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); hoje date := public.hiadv66_hoje();
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if p_tipo = 'semanal' then
    if not (public.hiadv_sou_gestor() or public.hiadv_pode('relatorios', 'ver')) then return jsonb_build_object('ok', false, 'erro', 'O relatório semanal é do Gestor.'); end if;
    return public.hiadv66_semana(esc, date_trunc('week', hoje)::date - 7);
  end if;
  return public.hiadv66_dia(esc, eu, hoje);
end $$;

-- "Enviar teste para mim": um por tipo por dia, sempre para o e-mail de quem pediu. Devolve false se já usou hoje.
create or replace function public.hiadv_resumo_teste_reservar(p_tipo text) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); n int;
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if p_tipo not in ('diario', 'semanal') then return false; end if;
  insert into public.resumo_email_envios (escritorio_id, email, tipo, referencia, ok, erro)
  values (esc, eu, 'teste_' || p_tipo, public.hiadv66_hoje(), false, 'enviando')
  on conflict (email, tipo, referencia) do nothing;
  get diagnostics n = row_count;
  if n = 1 then insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'resumo_email', 'pediu e-mail de teste (' || p_tipo || ')', eu, esc); end if;
  return n = 1;
end $$;

revoke all on function public.hiadv_resumo_config(), public.hiadv_resumo_prefs_salvar(boolean, boolean), public.hiadv_meta_salvar(text, int, int),
  public.hiadv_resumo_previa(text), public.hiadv_resumo_teste_reservar(text) from public, anon;
grant execute on function public.hiadv_resumo_config(), public.hiadv_resumo_prefs_salvar(boolean, boolean), public.hiadv_meta_salvar(text, int, int),
  public.hiadv_resumo_previa(text), public.hiadv_resumo_teste_reservar(text) to authenticated;

-- 5) Agendamento (rodar depois de publicar a função resumo-email e cadastrar os secrets dela) -----------------
-- Antes: guardar o segredo do agendador no cofre (o endereço vem de funcoes_url, do hiadv42), trocando o valor:
--   select vault.create_secret('<o mesmo valor de HIADV_RESUMO_SEGREDO>', 'hiadv_resumo_segredo');
-- Depois (precisa das extensões pg_cron e pg_net ligadas no painel). 10h UTC = 7h de Brasília.
create or replace function public.hiadv66_disparar(p_tipo text) returns bigint
language plpgsql security definer set search_path to 'public' as $$
declare u text := (select valor || '/resumo-email' from public.hiadv_ambiente where chave = 'funcoes_url');
  s text := (select decrypted_secret from vault.decrypted_secrets where name = 'hiadv_resumo_segredo');
begin
  if u is null or s is null then raise notice 'Falta funcoes_url (hiadv42) ou hiadv_resumo_segredo no cofre.'; return null; end if;
  return net.http_post(url := u, headers := jsonb_build_object('Content-Type', 'application/json', 'x-hiadv-segredo', s), body := jsonb_build_object('tipo', p_tipo));
end $$;
revoke all on function public.hiadv66_disparar(text) from public, anon, authenticated;
-- select cron.schedule('hiadv-resumo-diario', '0 10 * * 1-5', $$select public.hiadv66_disparar('diario')$$);
-- select cron.schedule('hiadv-relatorio-semanal', '30 10 * * 1', $$select public.hiadv66_disparar('semanal')$$);

-- 6) Conferência --------------------------------------------------------------------------------------------
-- select public.hiadv66_iniciais('Maria da Silva Souza');            -- M. S.
-- select public.hiadv66_dia('<escritorio>', '<email>', public.hiadv66_hoje());
-- select public.hiadv66_semana('<escritorio>', date_trunc('week', public.hiadv66_hoje())::date - 7);
