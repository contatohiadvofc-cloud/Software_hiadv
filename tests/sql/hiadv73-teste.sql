-- Teste do hiadv73 num Postgres vazio, com tabelas de mentira e dados fictícios (nunca no Supabase).
-- Rodar: bash scripts/testar-sql.sh   (sobe um Postgres temporário, aplica isto, o hiadv73 e as verificações)
-- Parte 1: o mínimo do esquema do HiAdv de que o hiadv73 depende.
create role anon nologin; create role authenticated nologin; create role service_role nologin;
create schema auth; create schema extensions;
create extension pgcrypto schema extensions;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('teste.jwt', true), ''), '{}')::jsonb $$;
grant usage on schema auth to authenticated, anon;

create table public.escritorios (id uuid primary key, nome text);
create table public.equipe (email text primary key, escritorio_id uuid, papel text, ativo boolean default true);
create table public.plano_recursos (plano text, recurso text);
create table public.escritorio_assinatura (escritorio_id uuid primary key, plano text, situacao text, teste_ate date);
create table public.auditoria (id bigserial, quem text, tipo text, acao text, alvo text, escritorio_id uuid, em timestamptz default now());
create table public.clientes (id uuid primary key, escritorio_id uuid, nome text, telefone text, email text, cpf text, criado_em timestamptz default now(), arquivado_em timestamptz);
create table public.processos (id uuid primary key, escritorio_id uuid, cliente_id uuid, numero_cnj text);
create table public.casos (id uuid primary key, escritorio_id uuid, cliente_id uuid, processo_id uuid, via text, produto text, status text, campos jsonb, criado_em timestamptz default now(), arquivado_em timestamptz);
create table public.casos_historico (id bigserial, caso_id uuid, em timestamptz default now(), evento text, de text, para text, detalhe text);
create table public.movimentacoes (id bigserial, processo_id uuid, nome text, complemento text, data_hora timestamptz);
create table public.tarefas (id uuid primary key default gen_random_uuid(), escritorio_id uuid, tipo text, titulo text, detalhe text, status text default 'aberta',
  prazo date, prazo_fatal date, responsavel text, cliente_id uuid, processo_id uuid, caso_id uuid, origem text not null default 'equipe' check (origem in ('auto', 'equipe')), chave text, criado_por text, criado_em timestamptz default now(), arquivado_em timestamptz);
create table public.pericias (id uuid primary key, escritorio_id uuid, cliente_id uuid, caso_id uuid, tipo text, data_hora timestamptz, local text, responsavel text, status text);
create table public.audiencias (id uuid primary key, escritorio_id uuid, cliente_id uuid, caso_id uuid, tipo text, data_hora timestamptz, local text, responsavel text, status text);
create table public.fin_lancamentos (id uuid primary key, escritorio_id uuid, titulo text, valor numeric, sentido text, vencimento date, pago_em date);

create function public.hiadv_sou_code() returns boolean language sql stable as $$ select coalesce((auth.jwt() ->> 'code')::boolean, false) $$;
create function public.hiadv_escritorio_gerido(p_escritorio uuid) returns uuid language plpgsql stable security definer set search_path to 'public' as $$
declare eu text := lower(auth.jwt() ->> 'email'); meu uuid; alvo uuid;
begin
  select escritorio_id into meu from public.equipe where email = eu and coalesce(ativo, true);
  alvo := coalesce(p_escritorio, meu);
  if alvo is null then return null; end if;
  if public.hiadv_sou_code() then return alvo; end if;
  if exists (select 1 from public.equipe where email = eu and papel = 'master' and coalesce(ativo, true) and escritorio_id = alvo) then return alvo; end if;
  return null;
end $$;
create function public.hiadv_pode_escritorio(p_escritorio uuid, p_recurso text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.escritorio_assinatura a join public.plano_recursos r on r.plano = a.plano where a.escritorio_id = p_escritorio and r.recurso = p_recurso)
$$;
create function public.caso_log(p_caso uuid, p_evento text, p_de text, p_para text, p_detalhe text) returns void language sql as $$
  insert into public.casos_historico (caso_id, evento, de, para, detalhe) values (p_caso, p_evento, p_de, p_para, p_detalhe)
$$;

-- Dados fictícios: escritório A (Sênior) e B (Sênior), C (Júnior, sem API).
insert into public.plano_recursos values ('senior', 'api'), ('pro', 'casos');
insert into public.escritorios values ('aaaaaaaa-0000-0000-0000-000000000001', 'Silva Prado'), ('bbbbbbbb-0000-0000-0000-000000000002', 'Rocha Lima'), ('cccccccc-0000-0000-0000-000000000003', 'Junior Adv');
insert into public.escritorio_assinatura values ('aaaaaaaa-0000-0000-0000-000000000001', 'senior', 'ativo', null), ('bbbbbbbb-0000-0000-0000-000000000002', 'senior', 'ativo', null), ('cccccccc-0000-0000-0000-000000000003', 'pro', 'ativo', null);
insert into public.equipe values ('ana@silvaprado.exemplo.br', 'aaaaaaaa-0000-0000-0000-000000000001', 'master', true),
  ('bia@silvaprado.exemplo.br', 'aaaaaaaa-0000-0000-0000-000000000001', 'colaborador', true),
  ('rui@rochalima.exemplo.br', 'bbbbbbbb-0000-0000-0000-000000000002', 'master', true),
  ('leo@junior.exemplo.br', 'cccccccc-0000-0000-0000-000000000003', 'master', true);
insert into public.clientes (id, escritorio_id, nome, cpf) values ('aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Maria Teste', '123.456.789-09'),
  ('bbbbbbbb-1111-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002', 'João de Outro Escritório', '987.654.321-00');
insert into public.processos values ('aaaaaaaa-2222-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000001', '5000001-11.2026.4.04.7200');
insert into public.casos (id, escritorio_id, cliente_id, processo_id, via, produto, status, campos) values
  ('aaaaaaaa-3333-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-2222-0000-0000-000000000001', 'previdenciario', 'Auxílio-acidente', 'judicial', '{"nb":"1234567890","cid":"S82"}'),
  ('bbbbbbbb-3333-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002', 'bbbbbbbb-1111-0000-0000-000000000002', null, 'trabalhista', 'Horas extras', 'inicial', '{}');
insert into public.movimentacoes (processo_id, nome, complemento, data_hora) values ('aaaaaaaa-2222-0000-0000-000000000001', 'Publicação oficial: Intimação', 'Intime-se a parte autora para manifestar-se sobre o laudo.', now() - interval '1 day');
insert into public.tarefas (escritorio_id, tipo, titulo, status, prazo, prazo_fatal, caso_id) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'prazo', 'Manifestar sobre o laudo', 'aberta', current_date + 3, current_date + 5, 'aaaaaaaa-3333-0000-0000-000000000001'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'prazo', 'Prazo do outro escritório', 'aberta', current_date + 1, current_date + 2, 'bbbbbbbb-3333-0000-0000-000000000002');
insert into public.pericias values ('aaaaaaaa-4444-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-1111-0000-0000-000000000001', 'aaaaaaaa-3333-0000-0000-000000000001', 'medica', now() + interval '7 days', 'JFSC Joaçaba', 'ana@silvaprado.exemplo.br', 'agendada');
insert into public.fin_lancamentos values ('aaaaaaaa-5555-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Honorários entrada', 1500, 'entrada', current_date, null);
