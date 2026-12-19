-- Teste do hiadv86 num Postgres vazio, com tabelas de mentira e dados fictícios (nunca no Supabase).
-- Rodar: bash scripts/testar-sql.sh hiadv86
create role anon nologin; create role authenticated nologin; create role service_role nologin;
create schema auth;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('teste.jwt', true), ''), '{}')::jsonb $$;
grant usage on schema auth to authenticated, anon;

create table public.escritorios (id uuid primary key, nome text);
create table public.equipe (email text primary key, escritorio_id uuid, papel text, ativo boolean default true, pode_agenda boolean default true, so_meus boolean default false);
create table public.auditoria (id bigserial, quem text, tipo text, acao text, alvo text, escritorio_id uuid, em timestamptz default now());
create table public.clientes (id uuid primary key, escritorio_id uuid, nome text);
create table public.casos (id uuid primary key, escritorio_id uuid, cliente_id uuid, processo_id uuid, via text, responsavel_proximo text);
create table public.tarefas (id uuid primary key default gen_random_uuid(), escritorio_id uuid, tipo text, titulo text, detalhe text, status text default 'aberta',
  prazo date, prazo_fatal date, responsavel text, cliente_id uuid, processo_id uuid, caso_id uuid, origem text, chave text unique, prioridade text, criado_em timestamptz default now());
create table public.pericias (id uuid primary key, escritorio_id uuid, cliente_id uuid, caso_id uuid, tipo text, data_hora timestamptz, local text, responsavel text, status text, criado_por text);
grant select on all tables in schema public to authenticated;
-- Como no Supabase: tabela nova já nasce com acesso para authenticated (o script tira o que não deve).
alter default privileges in schema public grant all on tables to authenticated;

create function public.meu_escritorio() returns uuid language sql stable security definer set search_path to 'public' as $$
  select escritorio_id from public.equipe where email = lower(auth.jwt() ->> 'email') and ativo $$;
create function public.is_equipe() returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.equipe where email = lower(auth.jwt() ->> 'email') and ativo) $$;
create function public.hiadv_pode(p_modulo text, p_acao text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select pode_agenda from public.equipe where email = lower(auth.jwt() ->> 'email') and ativo), false) $$;
create function public.hiadv_so_meus(p_modulo text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select so_meus from public.equipe where email = lower(auth.jwt() ->> 'email')), false) $$;
create function public.hiadv_meus_casos() returns setof uuid language sql stable security definer set search_path to 'public' as $$
  select id from public.casos where lower(responsavel_proximo) = lower(auth.jwt() ->> 'email') $$;
-- Contagem simplificada (só fins de semana); a de verdade é a do hiadv47.
create function public.hiadv_dias_uteis(p_inicio date, p_dias int, p_justica text) returns date language plpgsql immutable as $$
declare d date := p_inicio; k int := 0;
begin
  while k < p_dias loop d := d + 1; if extract(isodow from d) < 6 then k := k + 1; end if; end loop;
  return d;
end $$;

-- Dados fictícios: escritório A (ADM ana, colaboradora bia só com os dela, leo sem permissão de editar) e B (rui).
insert into public.escritorios values ('aaaaaaaa-0000-0000-0000-000000000001', 'Silva Prado'), ('bbbbbbbb-0000-0000-0000-000000000002', 'Rocha Lima');
insert into public.equipe values ('ana@silvaprado.exemplo.br', 'aaaaaaaa-0000-0000-0000-000000000001', 'master', true, true, false),
  ('bia@silvaprado.exemplo.br', 'aaaaaaaa-0000-0000-0000-000000000001', 'colaborador', true, true, true),
  ('leo@silvaprado.exemplo.br', 'aaaaaaaa-0000-0000-0000-000000000001', 'colaborador', true, false, false),
  ('rui@rochalima.exemplo.br', 'bbbbbbbb-0000-0000-0000-000000000002', 'master', true, true, false);
insert into public.clientes values ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Maria Teste'),
  ('aaaaaaaa-1111-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'José Teste'),
  ('bbbbbbbb-1111-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 'Cliente de Outro');
insert into public.casos values ('aaaaaaaa-3333-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000001', null, 'judicial', 'ana@silvaprado.exemplo.br'),
  ('aaaaaaaa-3333-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000002', null, 'judicial', 'ana@silvaprado.exemplo.br'),
  ('bbbbbbbb-3333-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 'bbbbbbbb-1111-0000-0000-000000000001', null, 'judicial', 'rui@rochalima.exemplo.br');
insert into public.pericias values
  ('aaaaaaaa-4444-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-3333-0000-0000-000000000001', 'medica', now() - interval '20 days', 'Fórum', 'ana@silvaprado.exemplo.br', 'realizada', 'ana@silvaprado.exemplo.br'),
  ('aaaaaaaa-4444-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-3333-0000-0000-000000000001', 'medica', now() + interval '10 days', 'Fórum', 'ana@silvaprado.exemplo.br', 'agendada', 'ana@silvaprado.exemplo.br'),
  ('aaaaaaaa-4444-0000-0000-000000000003', 'aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000002', 'aaaaaaaa-3333-0000-0000-000000000002', 'medica', now() - interval '40 days', 'Fórum', 'ana@silvaprado.exemplo.br', 'realizada', 'ana@silvaprado.exemplo.br'),
  ('bbbbbbbb-4444-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 'bbbbbbbb-1111-0000-0000-000000000001', 'bbbbbbbb-3333-0000-0000-000000000001', 'medica', now() - interval '5 days', 'Fórum', 'rui@rochalima.exemplo.br', 'realizada', 'rui@rochalima.exemplo.br');
