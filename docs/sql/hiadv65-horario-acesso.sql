-- =====================================================================================================
-- HiAdv 65 (18/12/2026): horário de acesso da equipe.
--
--   O ADM define os dias e as horas (hora de Brasília) em que a equipe e os parceiros podem usar o HiAdv.
--   Fora do horário, is_equipe() e meu_escritorio() deixam de reconhecer a pessoa: nenhum dado do escritório
--   sai do servidor, mesmo pela API. O app desconecta e mostra quando o acesso volta.
--   Ficam livres: ADM (master), fundadores (code / acesso_code) e quem tem a exceção equipe.livre_horario.
--
--   A regra de horário é a mesma de src/data/horario.ts (noExpediente). Mudou lá, mude aqui.
--   A distribuição de conversas (hiadv68) usa a mesma tabela escritorio_expediente (dias, inicio, fim), sem o "ligado".
--
-- COMO APLICAR (SQL Editor do Supabase, primeiro no projeto de TESTE lanhi-teste):
--   1. Rode este arquivo inteiro de uma vez. Ele é idempotente: pode rodar de novo sem estragar nada.
--   2. Confira no fim: select * from public.hiadv65_conferir();   (tudo deve vir 'ok')
--   3. No app, como ADM: Configurações › Equipe e acessos › Horário de acesso. Ligue, salve e entre como
--      alguém da equipe fora do horário para ver a mensagem.
--   Ninguém é travado ao rodar: o horário começa DESLIGADO em todos os escritórios.
--
-- COMO REVERTER: rode o bloco "REVERTER" no fim do arquivo (está comentado).
--
-- Depende de: hiadv26 (equipe.ativo, hiadv_escritorio_gerido, hiadv_sou_code, auditoria), meu_escritorio(), is_equipe().
-- =====================================================================================================

-- 1) Expediente do escritório -------------------------------------------------------------------------
create table if not exists public.escritorio_expediente (
  escritorio_id uuid primary key references public.escritorios(id) on delete cascade,
  ligado boolean not null default false,
  dias smallint[] not null default '{1,2,3,4,5}',             -- 1 = segunda ... 7 = domingo (isodow)
  inicio time not null default '08:00',
  fim time not null default '18:00',                            -- fim <= inicio: o turno vira a meia-noite
  fuso text not null default 'America/Sao_Paulo',
  atualizado_em timestamptz not null default now(),
  atualizado_por text,
  constraint escritorio_expediente_dias check (dias <@ '{1,2,3,4,5,6,7}'::smallint[]),
  constraint escritorio_expediente_horas check (inicio <> fim)
);
alter table public.escritorio_expediente enable row level security;
-- Leitura pela equipe do próprio escritório; escrita só pela RPC (ADM ou fundador).
drop policy if exists escritorio_expediente_ler on public.escritorio_expediente;
create policy escritorio_expediente_ler on public.escritorio_expediente for select to authenticated
  using (escritorio_id = public.meu_escritorio() or public.hiadv_sou_code());
revoke insert, update, delete on public.escritorio_expediente from anon, authenticated;
revoke all on public.escritorio_expediente from anon;
grant select on public.escritorio_expediente to authenticated;

-- 2) Exceção por pessoa ---------------------------------------------------------------------------------
alter table public.equipe add column if not exists livre_horario boolean not null default false;

-- A exceção só muda pela RPC (o mesmo cuidado do hiadv26 com papel e ativo).
create or replace function public.hiadv65_proteger_livre() returns trigger
language plpgsql security invoker set search_path to 'public' as $$
begin
  if current_user in ('authenticated', 'anon') and not public.hiadv_servidor() and new.livre_horario is distinct from old.livre_horario then
    raise exception 'O horário de acesso só muda por Configurações › Equipe e acessos.';
  end if;
  return new;
end $$;
drop trigger if exists equipe_proteger_livre on public.equipe;
create trigger equipe_proteger_livre before update of livre_horario on public.equipe
  for each row execute function public.hiadv65_proteger_livre();

-- 3) A regra ------------------------------------------------------------------------------------------
-- Está dentro do expediente? Não olha o "ligado" (a distribuição de conversas usa os mesmos dias e horas).
create or replace function public.hiadv_no_expediente(p_escritorio uuid, p_quando timestamptz default now()) returns boolean
language plpgsql stable security definer set search_path to 'public' as $$
declare x public.escritorio_expediente; l timestamp; d smallint; t time; ontem smallint;
begin
  select * into x from public.escritorio_expediente where escritorio_id = p_escritorio;
  if not found then return true; end if;
  l := p_quando at time zone x.fuso;
  d := extract(isodow from l)::smallint;
  t := l::time;
  ontem := case when d = 1 then 7 else d - 1 end;
  if x.fim > x.inicio then return d = any (x.dias) and t >= x.inicio and t < x.fim; end if;
  return (d = any (x.dias) and t >= x.inicio) or (ontem = any (x.dias) and t < x.fim);
end $$;
-- Só as funções do servidor chamam (diria a qualquer um se outro escritório está no expediente).
revoke all on function public.hiadv_no_expediente(uuid, timestamptz) from public, anon, authenticated;

-- A pessoa logada pode usar o escritório agora? Sem linha na equipe: true (as outras travas cuidam disso).
create or replace function public.hiadv_horario_liberado() returns boolean
language plpgsql stable security definer set search_path to 'public' as $$
declare e record; x public.escritorio_expediente;
begin
  select papel, acesso_code, livre_horario, escritorio_id into e from public.equipe where email = lower(auth.jwt() ->> 'email');
  if not found or e.escritorio_id is null then return true; end if;
  if e.papel in ('code', 'master') or coalesce(e.acesso_code, false) or coalesce(e.livre_horario, false) then return true; end if;
  select * into x from public.escritorio_expediente where escritorio_id = e.escritorio_id;
  if not found or not x.ligado then return true; end if;
  return public.hiadv_no_expediente(e.escritorio_id, now());
end $$;
revoke all on function public.hiadv_horario_liberado() from public, anon;
grant execute on function public.hiadv_horario_liberado() to authenticated;

-- 4) Fora do horário, is_equipe() e meu_escritorio() não reconhecem a pessoa ---------------------------
-- Edita só o trecho que o hiadv26 deixou (o "ativo"), sem reescrever o resto da função.
do $$
declare d text; novo text;
begin
  d := pg_get_functiondef('public.is_equipe()'::regprocedure);
  if d !~ 'hiadv_horario_liberado' then
    novo := replace(d, $q$and coalesce(e.ativo, true)$q$, $q$and coalesce(e.ativo, true) and public.hiadv_horario_liberado()$q$);
    if novo = d then raise notice 'is_equipe(): trecho do hiadv26 não encontrado, ajuste à mão para exigir hiadv_horario_liberado()'; else execute novo; end if;
  end if;
  d := pg_get_functiondef('public.meu_escritorio()'::regprocedure);
  if d !~ 'hiadv_horario_liberado' then
    novo := replace(d, $q$and coalesce(ativo, true);$q$, $q$and coalesce(ativo, true) and public.hiadv_horario_liberado();$q$);
    if novo = d then raise notice 'meu_escritorio(): trecho do hiadv26 não encontrado, ajuste à mão para exigir hiadv_horario_liberado()'; else execute novo; end if;
  end if;
end $$;

-- 5) O que o app da pessoa logada recebe ----------------------------------------------------------------
-- Lê a equipe direto (security definer): funciona mesmo fora do horário, para o app saber quando volta.
create or replace function public.hiadv_meu_horario() returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare e record; x public.escritorio_expediente;
begin
  select papel, acesso_code, livre_horario, escritorio_id into e from public.equipe where email = lower(auth.jwt() ->> 'email') and coalesce(ativo, true);
  if not found or e.escritorio_id is null then return null; end if;
  select * into x from public.escritorio_expediente where escritorio_id = e.escritorio_id;
  return json_build_object(
    'sujeito', not (e.papel in ('code', 'master') or coalesce(e.acesso_code, false) or coalesce(e.livre_horario, false)),
    'liberado', public.hiadv_horario_liberado(),
    'expediente', case when x.escritorio_id is null then null else json_build_object(
      'ligado', x.ligado, 'dias', x.dias, 'inicio', to_char(x.inicio, 'HH24:MI'), 'fim', to_char(x.fim, 'HH24:MI'), 'fuso', x.fuso) end);
end $$;
revoke all on function public.hiadv_meu_horario() from public, anon;
grant execute on function public.hiadv_meu_horario() to authenticated;

-- 6) Tela do ADM ----------------------------------------------------------------------------------------
create or replace function public.hiadv_expediente_ver(p_escritorio uuid default null) returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.hiadv_escritorio_gerido(p_escritorio); x public.escritorio_expediente;
begin
  if esc is null then raise exception 'Só o ADM do escritório e os fundadores mexem no horário de acesso.' using errcode = '42501'; end if;
  select * into x from public.escritorio_expediente where escritorio_id = esc;
  return json_build_object(
    'expediente', json_build_object(
      'ligado', coalesce(x.ligado, false), 'dias', coalesce(x.dias, '{1,2,3,4,5}'::smallint[]),
      'inicio', to_char(coalesce(x.inicio, '08:00'::time), 'HH24:MI'), 'fim', to_char(coalesce(x.fim, '18:00'::time), 'HH24:MI'),
      'fuso', coalesce(x.fuso, 'America/Sao_Paulo')),
    'livres', coalesce((select json_agg(email order by email) from public.equipe where escritorio_id = esc and livre_horario), '[]'::json));
end $$;
revoke all on function public.hiadv_expediente_ver(uuid) from public, anon;
grant execute on function public.hiadv_expediente_ver(uuid) to authenticated;

create or replace function public.hiadv_expediente_salvar(p_ligado boolean, p_dias smallint[], p_inicio text, p_fim text, p_escritorio uuid default null) returns json
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.hiadv_escritorio_gerido(p_escritorio); eu text := lower(auth.jwt() ->> 'email'); ini time; fi time;
begin
  if esc is null then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório e os fundadores mexem no horário de acesso.'); end if;
  if p_inicio !~ '^([01]\d|2[0-3]):[0-5]\d$' or p_fim !~ '^([01]\d|2[0-3]):[0-5]\d$' then
    return json_build_object('ok', false, 'erro', 'Escreva as horas no formato 08:00.'); end if;
  ini := p_inicio::time; fi := p_fim::time;
  if ini = fi then return json_build_object('ok', false, 'erro', 'O início e o fim não podem ser iguais.'); end if;
  if p_dias is null or not (p_dias <@ '{1,2,3,4,5,6,7}'::smallint[]) then return json_build_object('ok', false, 'erro', 'Dia da semana inválido.'); end if;
  if p_ligado and cardinality(p_dias) = 0 then return json_build_object('ok', false, 'erro', 'Marque pelo menos um dia.'); end if;
  insert into public.escritorio_expediente (escritorio_id, ligado, dias, inicio, fim, atualizado_em, atualizado_por)
  values (esc, p_ligado, (select coalesce(array_agg(distinct d order by d), '{}') from unnest(p_dias) d), ini, fi, now(), eu)
  on conflict (escritorio_id) do update set ligado = excluded.ligado, dias = excluded.dias, inicio = excluded.inicio, fim = excluded.fim,
    atualizado_em = now(), atualizado_por = eu;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (eu, 'equipe', case when p_ligado then 'horário de acesso: ' || array_to_string(p_dias, ',') || ' das ' || p_inicio || ' às ' || p_fim
                             else 'horário de acesso desligado' end, 'horário de acesso', esc);
  return json_build_object('ok', true);
end $$;
revoke all on function public.hiadv_expediente_salvar(boolean, smallint[], text, text, uuid) from public, anon;
grant execute on function public.hiadv_expediente_salvar(boolean, smallint[], text, text, uuid) to authenticated;

create or replace function public.hiadv_acesso_livre_horario(p_email text, p_livre boolean, p_escritorio uuid default null) returns json
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.hiadv_escritorio_gerido(p_escritorio); eu text := lower(auth.jwt() ->> 'email'); a record;
begin
  if esc is null then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório e os fundadores mexem no horário de acesso.'); end if;
  select * into a from public.equipe where email = lower(p_email) and escritorio_id = esc;
  if not found then return json_build_object('ok', false, 'erro', 'Pessoa não encontrada neste escritório.'); end if;
  update public.equipe set livre_horario = p_livre where email = a.email;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (eu, 'equipe', case when p_livre then 'pode entrar fora do horário' else 'segue o horário de acesso' end, a.email, esc);
  return json_build_object('ok', true);
end $$;
revoke all on function public.hiadv_acesso_livre_horario(text, boolean, uuid) from public, anon;
grant execute on function public.hiadv_acesso_livre_horario(text, boolean, uuid) to authenticated;

-- 7) Conferência --------------------------------------------------------------------------------------
create or replace function public.hiadv65_conferir() returns table (item text, situacao text)
language sql stable security definer set search_path to 'public' as $$
  select 'tabela escritorio_expediente', case when to_regclass('public.escritorio_expediente') is not null then 'ok' else 'FALTA' end
  union all select 'coluna equipe.livre_horario', case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'equipe' and column_name = 'livre_horario') then 'ok' else 'FALTA' end
  union all select 'is_equipe exige o horário', case when pg_get_functiondef('public.is_equipe()'::regprocedure) ~ 'hiadv_horario_liberado' then 'ok' else 'FALTA' end
  union all select 'meu_escritorio exige o horário', case when pg_get_functiondef('public.meu_escritorio()'::regprocedure) ~ 'hiadv_horario_liberado' then 'ok' else 'FALTA' end
  union all select 'escritórios com horário ligado', (select count(*)::text from public.escritorio_expediente where ligado)
$$;
revoke all on function public.hiadv65_conferir() from public, anon, authenticated;

-- =====================================================================================================
-- REVERTER (descomente e rode tudo de uma vez)
-- =====================================================================================================
-- do $$
-- declare d text;
-- begin
--   d := pg_get_functiondef('public.is_equipe()'::regprocedure);
--   execute replace(d, ' and public.hiadv_horario_liberado()', '');
--   d := pg_get_functiondef('public.meu_escritorio()'::regprocedure);
--   execute replace(d, ' and public.hiadv_horario_liberado()', '');
-- end $$;
-- drop function if exists public.hiadv65_conferir();
-- drop function if exists public.hiadv_acesso_livre_horario(text, boolean, uuid);
-- drop function if exists public.hiadv_expediente_salvar(boolean, smallint[], text, text, uuid);
-- drop function if exists public.hiadv_expediente_ver(uuid);
-- drop function if exists public.hiadv_meu_horario();
-- drop function if exists public.hiadv_horario_liberado();
-- drop trigger if exists equipe_proteger_livre on public.equipe;
-- drop function if exists public.hiadv65_proteger_livre();
-- (a tabela escritorio_expediente e a coluna livre_horario ficam: a distribuição de conversas também usa a tabela)
