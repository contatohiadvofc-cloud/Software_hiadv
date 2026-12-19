-- Teste do hiadv88 (Monitor GERID) num Postgres vazio, com tabelas de mentira e dados fictícios (nunca no Supabase).
-- Rodar: bash scripts/testar-sql.sh hiadv88
create role anon nologin; create role authenticated nologin; create role service_role nologin;
create schema auth; create schema extensions;
create extension pgcrypto schema extensions;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('teste.jwt', true), ''), '{}')::jsonb $$;

create table public.planos (id text primary key);
insert into public.planos values ('pro'), ('premium'), ('senior'), ('supremo');
create table public.plano_recursos (plano text, recurso text);
create table public.escritorios (id uuid primary key, nome text);
create table public.equipe (email text primary key, escritorio_id uuid, papel text, ativo boolean default true);
create table public.escritorio_assinatura (escritorio_id uuid primary key, plano text, situacao text, teste_ate date, pago_ate date,
  atualizado_em timestamptz, atualizado_por text);
create table public.auditoria (id bigserial, quem text, tipo text, acao text, alvo text, escritorio_id uuid, em timestamptz default now());
create table public.hiadv_cobrancas (id uuid primary key default gen_random_uuid(), escritorio_id uuid, descricao text, valor numeric, vencimento date,
  referencia text, criado_por text, status text default 'rascunho');
create table public.inss_chaves (id uuid primary key default gen_random_uuid(), escritorio_id uuid not null, usuario text not null, hash text not null unique, revogado_em timestamptz, ultimo_uso timestamptz);
create table public.inss_requerimentos (id uuid primary key default gen_random_uuid(), escritorio_id uuid not null, protocolo text not null, servico text, situacao text,
  atualizado_em timestamptz default now(), unique (escritorio_id, protocolo));
create table public.inss_eventos (id uuid primary key default gen_random_uuid(), requerimento_id uuid references public.inss_requerimentos(id) on delete cascade,
  escritorio_id uuid, tipo text, quando date, texto text, capturado_em timestamptz default now());

create function public.hiadv_sou_code() returns boolean language sql stable as $$ select coalesce((auth.jwt() ->> 'code')::boolean, false) $$;
create function public.meu_escritorio() returns uuid language sql stable as $$ select escritorio_id from public.equipe where email = lower(auth.jwt() ->> 'email') $$;
create function public.hiadv_sou_gestor() returns boolean language sql stable as $$ select exists (select 1 from public.equipe where email = lower(auth.jwt() ->> 'email') and papel = 'master') $$;

-- Função de antes (resumo da do hiadv35): grava protocolo e situação.
create function public.hiadv_inss_receber(p_chave text, p_dados jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare ch record; r jsonb; n int := 0;
begin
  if p_chave is null or p_chave !~ '^[0-9a-f]{64}$' then raise exception 'Chave da extensão inválida.'; end if;
  select * into ch from public.inss_chaves where hash = encode(digest(p_chave, 'sha256'), 'hex') and revogado_em is null;
  if not found then raise exception 'Chave da extensão inválida ou desativada. Gere uma nova no HiAdv.'; end if;
  for r in select * from jsonb_array_elements(p_dados -> 'requerimentos') loop
    insert into public.inss_requerimentos (escritorio_id, protocolo, situacao) values (ch.escritorio_id, r ->> 'protocolo', r ->> 'situacao')
      on conflict (escritorio_id, protocolo) do update set situacao = excluded.situacao;
    n := n + 1;
  end loop;
  return jsonb_build_object('requerimentos', n, 'novos', n);
end $$;

-- Dados fictícios: A (Júnior, 15 de cota), B (sem assinatura: sem limite).
insert into public.escritorios values ('aaaaaaaa-0000-0000-0000-000000000001', 'Silva Prado'), ('bbbbbbbb-0000-0000-0000-000000000002', 'Antigo Adv');
insert into public.escritorio_assinatura (escritorio_id, plano, situacao, pago_ate) values ('aaaaaaaa-0000-0000-0000-000000000001', 'pro', 'ativo', current_date + 10);
insert into public.equipe values ('ana@silvaprado.exemplo.br', 'aaaaaaaa-0000-0000-0000-000000000001', 'master', true),
  ('bia@silvaprado.exemplo.br', 'aaaaaaaa-0000-0000-0000-000000000001', 'colaborador', true);
insert into public.inss_chaves (escritorio_id, usuario, hash) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'ana@silvaprado.exemplo.br', encode(extensions.digest(repeat('a', 64), 'sha256'), 'hex')),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'rui@antigo.exemplo.br', encode(extensions.digest(repeat('b', 64), 'sha256'), 'hex'));
-- 14 protocolos em análise e 3 concluídos há muito tempo (não contam)
insert into public.inss_requerimentos (escritorio_id, protocolo, situacao)
select 'aaaaaaaa-0000-0000-0000-000000000001', (100000 + g)::text, 'Em análise' from generate_series(1, 14) g;
insert into public.inss_requerimentos (escritorio_id, protocolo, situacao)
select 'aaaaaaaa-0000-0000-0000-000000000001', (200000 + g)::text, 'Concluída' from generate_series(1, 3) g;
insert into public.inss_eventos (requerimento_id, escritorio_id, tipo, quando, texto)
select id, escritorio_id, 'situacao', current_date - 200, 'Concluída' from public.inss_requerimentos where protocolo like '2%';
