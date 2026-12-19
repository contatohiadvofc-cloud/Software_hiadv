-- =====================================================================================================
-- HiAdv 84 (19/12/2026): parceiros do escritório, por área e por caso.
--
--   CADASTRO      = tabela parceiros: nome, OAB, e-mail, WhatsApp, áreas e percentual padrão. Login é opcional:
--                   o parceiro entra pelo convite de Equipe e acessos (papel 'parceiro', hiadv26) com o MESMO e-mail.
--   COMPARTILHAR  = tabela caso_parceiros: um caso, um parceiro, percentual, se vê documentos, se vê a parte dele
--                   no financeiro e até quando vale. "Tirar acesso" grava revogado_em (nada é apagado).
--   O QUE ELE VÊ  = hiadv_meus_casos() (hiadv30) passa a incluir os casos compartilhados com ele. Como o parceiro
--                   sempre tem escopo 'meus', o quadro, os clientes, a agenda e a busca seguem sozinhos.
--                   As tarefas do caso passam a ser lidas por ele (política restritiva do hiadv30 ampliada) e a
--                   linha do tempo (hiadv51) mostra também as publicações do processo do caso compartilhado.
--                   No financeiro ele nunca abre o módulo: vê só a parte dele, por hiadv_parceiro_minha_parte.
--   LGPD          = aceite do termo de sigilo antes do primeiro acesso: sem aceite o servidor recusa TODA
--                   requisição do parceiro (hiadv84_portao no hiadv_pre_request), menos perfil e o próprio termo;
--                   o aceite guarda IP e navegador; o ADM vê o histórico de acesso de cada parceiro;
--                   registro do que abriu/baixou na auditoria, data de expiração e revogação imediata.
--   RATEIO        = hiadv_parcerias_rateio: por parceiro, o que entrou nos casos dele, a parte dele e o que já foi
--                   repassado. hiadv_parceria_repasse lança uma saída "Repasse a parceiro" (entra no DRE do hiadv70).
--
-- COMO APLICAR (SQL Editor do Supabase, primeiro no projeto de TESTE, com dados fictícios):
--   1. Precisa de hiadv26, hiadv30 e hiadv51 aplicados (usa hiadv_pode, hiadv_escopo, hiadv_meus_casos, caso_linha_do_tempo).
--   2. Rode este arquivo inteiro de uma vez. É idempotente: pode rodar de novo sem estragar nada.
--   3. Confira: select * from public.hiadv84_conferir();   (tudo 'ok')
--   4. Teste: cadastre um parceiro fictício, convide-o em Equipe e acessos como parceiro, compartilhe um caso.
--      Entre como ele: aceita o termo, vê só aquele caso, e some tudo depois de "Tirar acesso".
--
-- COMO REVERTER: bloco "REVERTER" comentado no fim.
-- Colunas que podem não existir em todos os bancos são lidas por to_jsonb(...) ->> 'coluna' (não quebra).
-- =====================================================================================================

do $$
begin
  if to_regprocedure('public.hiadv_pode(text,text)') is null or to_regprocedure('public.hiadv_meus_casos()') is null then
    raise exception 'Aplique antes o hiadv26 e o hiadv30 (falta hiadv_pode(text,text) ou hiadv_meus_casos()).';
  end if;
end $$;

-- 1) Tabelas -------------------------------------------------------------------------------------------
create table if not exists public.parceiros (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 2 and 120),
  email text check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  oab text check (oab is null or char_length(oab) <= 30),
  telefone text check (telefone is null or char_length(telefone) <= 20),
  areas text[] not null default '{}',
  percentual_padrao numeric(5,2) check (percentual_padrao is null or (percentual_padrao >= 0 and percentual_padrao <= 100)),
  observacao text check (observacao is null or char_length(observacao) <= 500),
  ativo boolean not null default true,
  criado_por text,
  criado_em timestamptz not null default now()
);
create unique index if not exists parceiros_email_uq on public.parceiros (escritorio_id, lower(email)) where email is not null;
create index if not exists parceiros_esc_idx on public.parceiros (escritorio_id);

create table if not exists public.caso_parceiros (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  caso_id uuid not null references public.casos(id) on delete cascade,
  parceiro_id uuid not null references public.parceiros(id) on delete cascade,
  percentual numeric(5,2) check (percentual is null or (percentual >= 0 and percentual <= 100)),
  ve_documentos boolean not null default true,
  ve_financeiro boolean not null default true,
  expira_em date,
  compartilhado_por text,
  compartilhado_em timestamptz not null default now(),
  revogado_em timestamptz,
  revogado_por text,
  unique (caso_id, parceiro_id)
);
create index if not exists caso_parceiros_parceiro_idx on public.caso_parceiros (parceiro_id);
create index if not exists caso_parceiros_esc_idx on public.caso_parceiros (escritorio_id);

-- Versão do termo: subir o número obriga um aceite novo.
create table if not exists public.parceiro_aceites (
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  email text not null,
  versao int not null,
  aceito_em timestamptz not null default now(),
  primary key (escritorio_id, email, versao)
);
-- Prova do aceite (LGPD): de onde e de qual navegador ele aceitou.
alter table public.parceiro_aceites add column if not exists ip text;
alter table public.parceiro_aceites add column if not exists navegador text;

-- Repasse ao parceiro fica marcado no próprio lançamento (saída).
alter table public.fin_lancamentos add column if not exists parceiro_id uuid references public.parceiros(id) on delete set null;
create index if not exists fin_lancamentos_parceiro_idx on public.fin_lancamentos (parceiro_id) where parceiro_id is not null;

-- 2) Perguntas de acesso -------------------------------------------------------------------------------
create or replace function public.hiadv84_termo_versao() returns int language sql immutable as $$ select 1 $$;

create or replace function public.hiadv84_gestor() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select public.hiadv_pode('equipe', 'editar')
$$;

-- Casos que estão compartilhados com quem pede, valendo agora (não revogado, não vencido, termo aceito).
create or replace function public.hiadv_casos_compartilhados_comigo() returns setof uuid
language sql stable security definer set search_path to 'public' as $$
  select cp.caso_id
    from public.caso_parceiros cp
    join public.parceiros p on p.id = cp.parceiro_id and p.ativo
   where cp.escritorio_id = public.meu_escritorio()
     and lower(p.email) = lower(auth.jwt() ->> 'email')
     and cp.revogado_em is null
     and (cp.expira_em is null or cp.expira_em >= (now() at time zone 'America/Sao_Paulo')::date)
     and exists (select 1 from public.parceiro_aceites a where a.escritorio_id = cp.escritorio_id
                   and a.email = lower(auth.jwt() ->> 'email') and a.versao = public.hiadv84_termo_versao())
$$;

create or replace function public.hiadv_parceiro_no_caso(p_caso uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select p_caso is not null and p_caso in (select public.hiadv_casos_compartilhados_comigo())
$$;

-- O compartilhamento valendo de quem pede, para um caso (null se não houver).
create or replace function public.hiadv84_meu_compartilhamento(p_caso uuid) returns public.caso_parceiros
language sql stable security definer set search_path to 'public' as $$
  select cp.* from public.caso_parceiros cp join public.parceiros p on p.id = cp.parceiro_id
   where cp.caso_id = p_caso and lower(p.email) = lower(auth.jwt() ->> 'email')
     and public.hiadv_parceiro_no_caso(p_caso)
   limit 1
$$;

-- hiadv30: "os meus casos" passa a somar os compartilhados. Mesmo corpo de antes, mais a última linha.
create or replace function public.hiadv_meus_casos() returns setof uuid
language sql stable security definer set search_path to 'public' as $$
  select c.id from public.casos c
   where c.escritorio_id = public.meu_escritorio()
     and (c.responsavel_proximo = lower(auth.jwt() ->> 'email') or to_jsonb(c) ->> 'criado_por' = lower(auth.jwt() ->> 'email'))
  union
  select public.hiadv_casos_compartilhados_comigo()
$$;

revoke all on function public.hiadv84_termo_versao(), public.hiadv84_gestor(), public.hiadv_casos_compartilhados_comigo(),
  public.hiadv_parceiro_no_caso(uuid), public.hiadv84_meu_compartilhamento(uuid) from public, anon;
grant execute on function public.hiadv84_termo_versao(), public.hiadv84_gestor(), public.hiadv_casos_compartilhados_comigo(),
  public.hiadv_parceiro_no_caso(uuid), public.hiadv84_meu_compartilhamento(uuid), public.hiadv_meus_casos() to authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'hiadv_exec') then
    grant execute on function public.hiadv_casos_compartilhados_comigo(), public.hiadv_parceiro_no_caso(uuid), public.hiadv84_termo_versao() to hiadv_exec;
  end if;
end $$;

-- 3) RLS: leitura direta só do próprio escritório; escrita só pelas RPCs abaixo --------------------------
alter table public.parceiros enable row level security;
alter table public.caso_parceiros enable row level security;
alter table public.parceiro_aceites enable row level security;
revoke all on public.parceiros, public.caso_parceiros, public.parceiro_aceites from anon;
revoke insert, update, delete on public.parceiros, public.caso_parceiros, public.parceiro_aceites from authenticated;
grant select on public.parceiros, public.caso_parceiros, public.parceiro_aceites to authenticated;

drop policy if exists parceiros_ler on public.parceiros;
create policy parceiros_ler on public.parceiros for select to authenticated
  using (escritorio_id = public.meu_escritorio() and (public.hiadv84_gestor() or lower(email) = lower(auth.jwt() ->> 'email')));
drop policy if exists caso_parceiros_ler on public.caso_parceiros;
create policy caso_parceiros_ler on public.caso_parceiros for select to authenticated
  using (escritorio_id = public.meu_escritorio()
         and (public.hiadv84_gestor() or parceiro_id in (select p.id from public.parceiros p where lower(p.email) = lower(auth.jwt() ->> 'email'))));
drop policy if exists parceiro_aceites_ler on public.parceiro_aceites;
create policy parceiro_aceites_ler on public.parceiro_aceites for select to authenticated
  using (escritorio_id = public.meu_escritorio() and (public.hiadv84_gestor() or email = lower(auth.jwt() ->> 'email')));

-- Tarefas (hiadv30): quem tem "só os meus" lê também as tarefas dos casos compartilhados com ele.
drop policy if exists hiadv30_escopo_tarefas on public.tarefas;
create policy hiadv30_escopo_tarefas on public.tarefas as restrictive for select to authenticated
  using (not public.hiadv_so_meus('tarefas') or responsavel = lower(auth.jwt() ->> 'email')
         or to_jsonb(tarefas.*) ->> 'criado_por' = lower(auth.jwt() ->> 'email')
         or (caso_id is not null and caso_id in (select public.hiadv_casos_compartilhados_comigo())));

-- 4) Linha do tempo (hiadv51): o parceiro do caso vê o caso inteiro -----------------------------------
-- Troca de trechos no corpo que está no banco (como no hiadv30). Cada troca é guardada para o REVERTER.
create table if not exists public.hiadv84_trocas (ordem int primary key, de text not null, para text not null);
revoke all on public.hiadv84_trocas from anon, authenticated;
delete from public.hiadv84_trocas;
insert into public.hiadv84_trocas (ordem, de, para) values
  (1, $t$if not public.is_equipe() or not public.hiadv_pode('casos', 'ver') then$t$,
      $t$if not public.is_equipe() or not (public.hiadv_pode('casos', 'ver') or public.hiadv_parceiro_no_caso(p_caso)) then$t$),
  (2, $t$if public.hiadv_pode('tarefas', 'ver') then$t$,
      $t$if public.hiadv_pode('tarefas', 'ver') or public.hiadv_parceiro_no_caso(c.id) then$t$),
  (3, $t$if c.processo_id is not null and public.hiadv_pode('publicacoes', 'ver') then$t$,
      $t$if c.processo_id is not null and (public.hiadv_pode('publicacoes', 'ver') or public.hiadv_parceiro_no_caso(c.id)) then$t$),
  (4, $t$if public.hiadv_pode('agenda', 'ver') then$t$,
      $t$if public.hiadv_pode('agenda', 'ver') or public.hiadv_parceiro_no_caso(c.id) then$t$);

create or replace function public.hiadv84_trocar(p_reverter boolean default false) returns int
language plpgsql security definer set search_path to 'public' as $fn$
declare d text; novo text; t record; n int := 0;
begin
  if to_regprocedure('public.caso_linha_do_tempo(uuid)') is null then raise notice 'caso_linha_do_tempo não existe: aplique o hiadv51.'; return 0; end if;
  d := pg_get_functiondef('public.caso_linha_do_tempo(uuid)'::regprocedure); novo := d;
  for t in select * from public.hiadv84_trocas order by ordem loop
    if p_reverter then novo := replace(novo, t.para, t.de);
    elsif position(t.para in novo) = 0 then
      if position(t.de in novo) = 0 then raise notice 'caso_linha_do_tempo: trecho % não encontrado; ajuste à mão.', t.ordem; end if;
      novo := replace(novo, t.de, t.para);
    end if;
  end loop;
  if novo <> d then execute novo; n := 1; end if;
  return n;
end $fn$;
revoke all on function public.hiadv84_trocar(boolean) from public, anon, authenticated;
select public.hiadv84_trocar(false) as linha_do_tempo_trocada;

-- 5) Cadastro de parceiros -----------------------------------------------------------------------------
create or replace function public.hiadv_parceiros_lista() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio();
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.' using errcode = '42501'; end if;
  -- A equipe vê nomes e áreas (para a pergunta do caso novo); contatos e percentuais só o ADM.
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'nome', p.nome, 'areas', p.areas, 'ativo', p.ativo,
      'email', case when public.hiadv84_gestor() then p.email end,
      'oab', case when public.hiadv84_gestor() then p.oab end,
      'telefone', case when public.hiadv84_gestor() then p.telefone end,
      'percentual_padrao', case when public.hiadv84_gestor() then p.percentual_padrao end,
      'observacao', case when public.hiadv84_gestor() then p.observacao end,
      'tem_login', exists (select 1 from public.equipe e where e.escritorio_id = esc and lower(e.email) = lower(p.email) and e.papel = 'parceiro' and coalesce(e.ativo, true)),
      'aceitou_em', (select max(a.aceito_em) from public.parceiro_aceites a where a.escritorio_id = esc and a.email = lower(p.email) and a.versao = public.hiadv84_termo_versao()),
      'casos_ativos', (select count(*) from public.caso_parceiros cp where cp.parceiro_id = p.id and cp.revogado_em is null
                         and (cp.expira_em is null or cp.expira_em >= (now() at time zone 'America/Sao_Paulo')::date)))
      order by p.ativo desc, lower(p.nome))
    from public.parceiros p where p.escritorio_id = esc and (p.ativo or public.hiadv84_gestor())), '[]'::jsonb);
end $$;

create or replace function public.hiadv_parceiro_salvar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_nome text := btrim(coalesce(p ->> 'nome', '')); v_email text := nullif(lower(btrim(coalesce(p ->> 'email', ''))), '');
  v_pct numeric := nullif(p ->> 'percentual_padrao', '')::numeric;
  v_areas text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'areas', '[]'::jsonb))), '{}');
begin
  if esc is null or not public.hiadv84_gestor() then return jsonb_build_object('ok', false, 'erro', 'Só o ADM cadastra parceiros.'); end if;
  if char_length(v_nome) < 2 then return jsonb_build_object('ok', false, 'erro', 'Informe o nome do parceiro.'); end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return jsonb_build_object('ok', false, 'erro', 'Confira o e-mail.'); end if;
  if v_pct is not null and (v_pct < 0 or v_pct > 100) then return jsonb_build_object('ok', false, 'erro', 'Percentual de 0 a 100.'); end if;
  if v_email is not null and exists (select 1 from public.parceiros x where x.escritorio_id = esc and lower(x.email) = v_email and x.id is distinct from v_id) then
    return jsonb_build_object('ok', false, 'erro', 'Já existe um parceiro com este e-mail.');
  end if;
  if v_id is null then
    insert into public.parceiros (escritorio_id, nome, email, oab, telefone, areas, percentual_padrao, observacao, criado_por)
    values (esc, v_nome, v_email, nullif(btrim(coalesce(p ->> 'oab', '')), ''), nullif(regexp_replace(coalesce(p ->> 'telefone', ''), '\D', '', 'g'), ''),
            v_areas, v_pct, nullif(btrim(coalesce(p ->> 'observacao', '')), ''), eu)
    returning id into v_id;
    insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'parceiro', 'cadastrou parceiro', left(v_nome, 120), esc);
  else
    update public.parceiros set nome = v_nome, email = v_email, oab = nullif(btrim(coalesce(p ->> 'oab', '')), ''),
           telefone = nullif(regexp_replace(coalesce(p ->> 'telefone', ''), '\D', '', 'g'), ''), areas = v_areas,
           percentual_padrao = v_pct, observacao = nullif(btrim(coalesce(p ->> 'observacao', '')), '')
     where id = v_id and escritorio_id = esc;
    if not found then return jsonb_build_object('ok', false, 'erro', 'Parceiro não encontrado.'); end if;
    insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'parceiro', 'alterou parceiro', left(v_nome, 120), esc);
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Desativar corta na hora todos os casos dele (hiadv_casos_compartilhados_comigo exige p.ativo). Reativar volta.
create or replace function public.hiadv_parceiro_ativar(p_id uuid, p_ativo boolean) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); v_nome text;
begin
  if esc is null or not public.hiadv84_gestor() then return jsonb_build_object('ok', false, 'erro', 'Só o ADM mexe nos parceiros.'); end if;
  update public.parceiros set ativo = coalesce(p_ativo, false) where id = p_id and escritorio_id = esc returning nome into v_nome;
  if v_nome is null then return jsonb_build_object('ok', false, 'erro', 'Parceiro não encontrado.'); end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
    values (eu, 'parceiro', case when p_ativo then 'reativou parceiro' else 'desativou parceiro' end, left(v_nome, 120), esc);
  return jsonb_build_object('ok', true);
end $$;

-- 6) Compartilhar o caso -------------------------------------------------------------------------------
-- ADM vê todos os parceiros do caso; o parceiro vê só o próprio compartilhamento.
create or replace function public.hiadv_caso_parceiros(p_caso uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', cp.id, 'parceiro_id', p.id, 'nome', p.nome, 'email', p.email, 'percentual', cp.percentual,
      've_documentos', cp.ve_documentos, 've_financeiro', cp.ve_financeiro, 'expira_em', cp.expira_em,
      'compartilhado_em', cp.compartilhado_em, 'compartilhado_por', cp.compartilhado_por, 'revogado_em', cp.revogado_em,
      'situacao', case when cp.revogado_em is not null then 'revogado' when not p.ativo then 'inativo'
                       when cp.expira_em is not null and cp.expira_em < hoje then 'vencido' else 'ativo' end,
      'tem_login', exists (select 1 from public.equipe e where e.escritorio_id = esc and lower(e.email) = lower(p.email) and e.papel = 'parceiro'),
      'ultimo_acesso', (select max(a.em) from public.auditoria a where a.escritorio_id = esc and a.tipo = 'parceiro'
                          and a.quem = lower(p.email) and a.alvo = cp.caso_id::text))
      order by cp.revogado_em nulls first, cp.compartilhado_em desc)
    from public.caso_parceiros cp join public.parceiros p on p.id = cp.parceiro_id
   where cp.caso_id = p_caso and cp.escritorio_id = esc
     and (public.hiadv84_gestor() or (lower(p.email) = lower(auth.jwt() ->> 'email') and public.hiadv_parceiro_no_caso(p_caso)))), '[]'::jsonb);
end $$;

-- Garante ao parceiro com login o mínimo para trabalhar no caso (sempre com escopo 'meus': só os compartilhados).
create or replace function public.hiadv84_garantir_minimo(p_esc uuid, p_email text, p_docs boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
declare m record; eu text := lower(auth.jwt() ->> 'email');
begin
  if not exists (select 1 from public.equipe e where e.escritorio_id = p_esc and lower(e.email) = lower(p_email) and e.papel = 'parceiro') then return; end if;
  for m in select * from (values ('casos', array['ver']), ('tarefas', array['ver','criar','editar']), ('agenda', array['ver']),
                                 ('documentos', case when p_docs then array['ver','criar'] else array[]::text[] end)) v(modulo, acoes) loop
    if cardinality(m.acoes) = 0 then continue; end if;
    insert into public.equipe_permissoes (escritorio_id, email, modulo, acoes, escopo, atualizado_por)
    select p_esc, e.email, m.modulo, m.acoes, 'meus', 'hiadv84 (' || coalesce(eu, 'parceria') || ')'
      from public.equipe e where e.escritorio_id = p_esc and lower(e.email) = lower(p_email)
    on conflict (escritorio_id, email, modulo) do update
      set acoes = array(select distinct x from unnest(public.equipe_permissoes.acoes || excluded.acoes) x), escopo = 'meus',
          atualizado_em = now(), atualizado_por = excluded.atualizado_por;
  end loop;
end $$;

create or replace function public.hiadv_caso_compartilhar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); c public.casos; par public.parceiros;
  v_pct numeric := nullif(p ->> 'percentual', '')::numeric; v_exp date := nullif(p ->> 'expira_em', '')::date;
  v_docs boolean := coalesce((p ->> 've_documentos')::boolean, true); v_fin boolean := coalesce((p ->> 've_financeiro')::boolean, true);
  hoje date := (now() at time zone 'America/Sao_Paulo')::date; v_id uuid;
begin
  if esc is null or not public.hiadv84_gestor() then return jsonb_build_object('ok', false, 'erro', 'Só o ADM compartilha casos com parceiros.'); end if;
  select * into c from public.casos where id = (p ->> 'caso')::uuid and escritorio_id = esc;
  if c.id is null then return jsonb_build_object('ok', false, 'erro', 'Caso não encontrado.'); end if;
  select * into par from public.parceiros where id = (p ->> 'parceiro')::uuid and escritorio_id = esc;
  if par.id is null then return jsonb_build_object('ok', false, 'erro', 'Parceiro não encontrado.'); end if;
  if not par.ativo then return jsonb_build_object('ok', false, 'erro', 'Este parceiro está desativado. Reative no cadastro.'); end if;
  if v_pct is not null and (v_pct < 0 or v_pct > 100) then return jsonb_build_object('ok', false, 'erro', 'Percentual de 0 a 100.'); end if;
  if v_exp is not null and v_exp < hoje then return jsonb_build_object('ok', false, 'erro', 'A data de fim não pode ser no passado.'); end if;
  if v_pct is not null and coalesce((select sum(x.percentual) from public.caso_parceiros x where x.caso_id = c.id and x.parceiro_id <> par.id and x.revogado_em is null), 0) + v_pct > 100 then
    return jsonb_build_object('ok', false, 'erro', 'Os percentuais dos parceiros deste caso passam de 100%.');
  end if;

  insert into public.caso_parceiros (escritorio_id, caso_id, parceiro_id, percentual, ve_documentos, ve_financeiro, expira_em, compartilhado_por)
  values (esc, c.id, par.id, coalesce(v_pct, par.percentual_padrao), v_docs, v_fin, v_exp, eu)
  on conflict (caso_id, parceiro_id) do update
    set percentual = excluded.percentual, ve_documentos = excluded.ve_documentos, ve_financeiro = excluded.ve_financeiro,
        expira_em = excluded.expira_em, revogado_em = null, revogado_por = null,
        compartilhado_por = case when public.caso_parceiros.revogado_em is not null then excluded.compartilhado_por else public.caso_parceiros.compartilhado_por end,
        compartilhado_em = case when public.caso_parceiros.revogado_em is not null then now() else public.caso_parceiros.compartilhado_em end
  returning id into v_id;

  if par.email is not null then perform public.hiadv84_garantir_minimo(esc, par.email, v_docs); end if;
  begin perform public.caso_log(c.id, 'parceria', 'compartilhado', par.nome, 'Compartilhado com o parceiro ' || par.nome
      || coalesce(' (' || to_char(coalesce(v_pct, par.percentual_padrao), 'FM990D##') || '%)', '')); exception when others then null; end;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'parceiro', 'compartilhou caso com ' || left(par.nome, 80), c.id::text, esc);
  return jsonb_build_object('ok', true, 'id', v_id, 'tem_login', exists (select 1 from public.equipe e where e.escritorio_id = esc and lower(e.email) = lower(par.email) and e.papel = 'parceiro'));
end $$;

-- "Tirar acesso": corta na hora. p_desfazer = true devolve (para o Desfazer logo depois).
create or replace function public.hiadv_caso_tirar_acesso(p_id uuid, p_desfazer boolean default false) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); cp public.caso_parceiros; v_nome text;
begin
  if esc is null or not public.hiadv84_gestor() then return jsonb_build_object('ok', false, 'erro', 'Só o ADM tira o acesso de parceiros.'); end if;
  select * into cp from public.caso_parceiros where id = p_id and escritorio_id = esc for update;
  if cp.id is null then return jsonb_build_object('ok', false, 'erro', 'Compartilhamento não encontrado.'); end if;
  select nome into v_nome from public.parceiros where id = cp.parceiro_id;
  if coalesce(p_desfazer, false) then
    update public.caso_parceiros set revogado_em = null, revogado_por = null where id = cp.id;
  else
    update public.caso_parceiros set revogado_em = now(), revogado_por = eu where id = cp.id and revogado_em is null;
  end if;
  begin perform public.caso_log(cp.caso_id, 'parceria', case when p_desfazer then 'devolvido' else 'revogado' end, v_nome,
      case when p_desfazer then 'Acesso devolvido ao parceiro ' else 'Acesso tirado do parceiro ' end || coalesce(v_nome, '')); exception when others then null; end;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
    values (eu, 'parceiro', case when p_desfazer then 'devolveu acesso de ' else 'tirou acesso de ' end || left(coalesce(v_nome, ''), 80), cp.caso_id::text, esc);
  return jsonb_build_object('ok', true);
end $$;

-- 7) O parceiro: termo de sigilo, registro de acesso, comentário e a parte dele -------------------------
create or replace function public.hiadv_parceiro_estado() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email');
begin
  if esc is null or not exists (select 1 from public.equipe e where lower(e.email) = eu and e.papel = 'parceiro') then
    return jsonb_build_object('parceiro', false);
  end if;
  return jsonb_build_object('parceiro', true, 'versao', public.hiadv84_termo_versao(),
    'escritorio', (select x.nome from public.escritorios x where x.id = esc),
    'aceito_em', (select a.aceito_em from public.parceiro_aceites a where a.escritorio_id = esc and a.email = eu and a.versao = public.hiadv84_termo_versao()),
    'casos', (select count(*) from public.hiadv_casos_compartilhados_comigo()));
end $$;

create or replace function public.hiadv_parceiro_aceitar() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email');
begin
  if esc is null or not exists (select 1 from public.equipe e where lower(e.email) = eu and e.papel = 'parceiro' and coalesce(e.ativo, true)) then
    return jsonb_build_object('ok', false, 'erro', 'Só o parceiro aceita o termo.');
  end if;
  insert into public.parceiro_aceites (escritorio_id, email, versao, ip, navegador)
    values (esc, eu, public.hiadv84_termo_versao(),
            nullif(left(btrim(split_part(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for', ''), ',', 1)), 60), ''),
            nullif(left(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'user-agent', ''), 300), ''))
    on conflict do nothing;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'parceiro', 'aceitou o termo de sigilo v' || public.hiadv84_termo_versao(), 'termo de sigilo', esc);
  return jsonb_build_object('ok', true);
end $$;

-- O que o parceiro abriu e baixou. "abriu" o mesmo caso conta uma vez a cada 10 minutos.
create or replace function public.hiadv_parceiro_registrar(p_caso uuid, p_acao text, p_detalhe text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email');
begin
  if p_acao not in ('abriu', 'baixou') or not public.hiadv_parceiro_no_caso(p_caso) then return; end if;
  if not exists (select 1 from public.equipe e where lower(e.email) = eu and e.papel = 'parceiro') then return; end if;
  if p_acao = 'abriu' and exists (select 1 from public.auditoria a where a.escritorio_id = esc and a.quem = eu and a.tipo = 'parceiro'
        and a.alvo = p_caso::text and a.acao = 'abriu o caso' and a.em > now() - interval '10 minutes') then return; end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
    values (eu, 'parceiro', case when p_acao = 'abriu' then 'abriu o caso' else left('baixou ' || coalesce(nullif(btrim(p_detalhe), ''), 'documento'), 200) end, p_caso::text, esc);
end $$;

-- Comentário no caso, com o nome de quem escreveu (vai para o histórico e para a linha do tempo).
create or replace function public.hiadv_caso_comentar(p_caso uuid, p_texto text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); v_texto text := btrim(coalesce(p_texto, ''));
begin
  if esc is null or not public.is_equipe() then return jsonb_build_object('ok', false, 'erro', 'Sem acesso.'); end if;
  if not exists (select 1 from public.casos c where c.id = p_caso and c.escritorio_id = esc) then return jsonb_build_object('ok', false, 'erro', 'Caso não encontrado.'); end if;
  if not (public.hiadv_parceiro_no_caso(p_caso)
          or (public.hiadv_pode('casos', 'ver') and (not public.hiadv_so_meus('casos') or p_caso in (select public.hiadv_meus_casos())))) then
    return jsonb_build_object('ok', false, 'erro', 'Sem acesso a este caso.');
  end if;
  if char_length(v_texto) < 2 then return jsonb_build_object('ok', false, 'erro', 'Escreva o comentário.'); end if;
  if char_length(v_texto) > 1000 then return jsonb_build_object('ok', false, 'erro', 'Comentário com até 1.000 letras.'); end if;
  perform public.caso_log(p_caso, 'comentario', coalesce((select e.nome from public.equipe e where lower(e.email) = eu), eu), null, v_texto);
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'caso', 'comentou no caso', p_caso::text, esc);
  return jsonb_build_object('ok', true);
end $$;

-- A parte do parceiro no caso: recebido nos honorários do caso × percentual. Só com "vê a parte dele" ligado.
-- repassado = tudo o que o escritório já repassou a ele (em todos os casos).
create or replace function public.hiadv_parceiro_minha_parte(p_caso uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); cp public.caso_parceiros; v_rec numeric; v_aber numeric;
begin
  cp := public.hiadv84_meu_compartilhamento(p_caso);
  if cp.id is null or not cp.ve_financeiro then return null; end if;
  select coalesce(sum(l.valor) filter (where l.pago_em is not null), 0), coalesce(sum(l.valor) filter (where l.pago_em is null), 0)
    into v_rec, v_aber
    from public.fin_lancamentos l join public.honorarios h on h.id = l.honorario_id
   where h.caso_id = p_caso and l.escritorio_id = esc and l.sentido = 'entrada';
  return jsonb_build_object('percentual', cp.percentual,
    'recebido', round(v_rec * coalesce(cp.percentual, 0) / 100, 2), 'a_receber', round(v_aber * coalesce(cp.percentual, 0) / 100, 2),
    'repassado', (select coalesce(sum(l.valor), 0) from public.fin_lancamentos l where l.escritorio_id = esc and l.parceiro_id = cp.parceiro_id
                    and l.sentido = 'saida' and l.pago_em is not null));
end $$;

-- 8) Rateio no Financeiro --------------------------------------------------------------------------------
-- Por parceiro, no período (regime de caixa, pelo pago_em): entrou nos casos dele, a parte dele, já repassado.
create or replace function public.hiadv_parcerias_rateio(p_de date, p_ate date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio();
begin
  if esc is null or not public.hiadv_pode('financeiro', 'ver') or public.hiadv_so_meus('financeiro') then
    raise exception 'Sem acesso a esta área. Peça ao administrador do escritório.' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(x order by x ->> 'nome') from (
    select jsonb_build_object('parceiro_id', p.id, 'nome', p.nome, 'telefone', p.telefone,
      'entrou', coalesce(sum(r.valor), 0), 'parte', coalesce(sum(r.parte), 0),
      'repassado', (select coalesce(sum(l.valor), 0) from public.fin_lancamentos l where l.escritorio_id = esc and l.parceiro_id = p.id
                      and l.sentido = 'saida' and l.pago_em between p_de and p_ate),
      'casos', coalesce(jsonb_agg(jsonb_build_object('caso_id', r.caso_id, 'cliente', r.cliente, 'percentual', r.percentual, 'entrou', r.valor, 'parte', r.parte))
                        filter (where r.caso_id is not null), '[]'::jsonb)) x
      from public.parceiros p
      left join lateral (
        select cp.caso_id, cp.percentual, (select cl.nome from public.clientes cl where cl.id = c.cliente_id) cliente,
               sum(l.valor) valor, round(sum(l.valor) * coalesce(cp.percentual, 0) / 100, 2) parte
          from public.caso_parceiros cp
          join public.casos c on c.id = cp.caso_id
          join public.honorarios h on h.caso_id = cp.caso_id
          join public.fin_lancamentos l on l.honorario_id = h.id and l.sentido = 'entrada' and l.escritorio_id = esc and l.pago_em between p_de and p_ate
         where cp.parceiro_id = p.id and cp.escritorio_id = esc
         group by cp.caso_id, cp.percentual, c.cliente_id
      ) r on true
     where p.escritorio_id = esc
     group by p.id
    having coalesce(sum(r.valor), 0) > 0 or exists (select 1 from public.caso_parceiros cp where cp.parceiro_id = p.id and cp.revogado_em is null)
        or exists (select 1 from public.fin_lancamentos l where l.escritorio_id = esc and l.parceiro_id = p.id and l.pago_em between p_de and p_ate)
  ) s), '[]'::jsonb);
end $$;

-- Lança o repasse como saída paga "Repasse a parceiro". O mês fechado (hiadv70) continua travando.
create or replace function public.hiadv_parceria_repasse(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); par public.parceiros;
  v_valor numeric := nullif(p ->> 'valor', '')::numeric; v_data date := nullif(p ->> 'data', '')::date; v_id uuid;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if esc is null or not public.hiadv_pode('financeiro', 'criar') then return jsonb_build_object('ok', false, 'erro', 'Sem acesso para lançar no financeiro. Peça ao administrador do escritório.'); end if;
  select * into par from public.parceiros where id = (p ->> 'parceiro')::uuid and escritorio_id = esc;
  if par.id is null then return jsonb_build_object('ok', false, 'erro', 'Parceiro não encontrado.'); end if;
  if v_valor is null or v_valor <= 0 or v_valor > 10000000 then return jsonb_build_object('ok', false, 'erro', 'Confira o valor.'); end if;
  if v_data is null or v_data > hoje then return jsonb_build_object('ok', false, 'erro', 'Informe a data do repasse (hoje ou antes).'); end if;
  insert into public.fin_lancamentos (escritorio_id, sentido, etiqueta, titulo, descricao, valor, vencimento, pago_em, criado_por, parceiro_id)
  values (esc, 'saida', 'Repasse a parceiro', left('Repasse a ' || par.nome, 120), nullif(btrim(coalesce(p ->> 'descricao', '')), ''), round(v_valor, 2), v_data, v_data, eu, par.id)
  returning id into v_id;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'financeiro', 'lançou repasse a parceiro ' || to_char(v_valor, 'FM999G999G990D00'), left(par.nome, 120), esc);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- 8b) Sem o termo aceito, o parceiro não acessa nada ----------------------------------------------------
-- Roda dentro do hiadv_pre_request (hiadv30), antes de TODA requisição da API. Parceiro ativo sem o aceite da
-- versão atual só consegue: carregar o próprio perfil (equipe, escritorios, hiadv_sou_code, hiadv_meu_horario),
-- ler e aceitar o termo, e trocar de escritório. Qualquer outra leitura ou escrita é recusada no servidor,
-- mesmo que o app seja burlado.
create or replace function public.hiadv84_portao() returns void
language plpgsql stable security definer set search_path to 'public' as $$
declare eu text := lower(coalesce(auth.jwt() ->> 'email', '')); esc uuid; caminho text;
begin
  if eu = '' or not exists (select 1 from public.equipe e where lower(e.email) = eu and e.papel = 'parceiro' and coalesce(e.ativo, true)) then return; end if;
  esc := public.meu_escritorio();
  if esc is null or exists (select 1 from public.parceiro_aceites a where a.escritorio_id = esc and a.email = eu and a.versao = public.hiadv84_termo_versao()) then return; end if;
  caminho := lower(coalesce(current_setting('request.path', true), ''));
  if caminho ~ '(^|/)(equipe|escritorios)$' and upper(coalesce(current_setting('request.method', true), 'GET')) in ('GET', 'HEAD') then return; end if;
  if caminho ~ '(^|/)rpc/(hiadv_parceiro_estado|hiadv_parceiro_aceitar|hiadv_sou_code|hiadv_meu_horario|hiadv_escritorios_disponiveis|hiadv_trocar_escritorio)$' then return; end if;
  raise exception 'Aceite o termo de sigilo para entrar.' using errcode = '42501', hint = 'hiadv84_termo';
end $$;
revoke all on function public.hiadv84_portao() from public;
grant execute on function public.hiadv84_portao() to anon, authenticated, service_role;

do $$
declare d text; novo text;
begin
  if to_regprocedure('public.hiadv_pre_request()') is null then
    raise notice 'hiadv_pre_request() não existe: aplique o hiadv30 antes. O termo de sigilo NÃO está travando no servidor.';
    return;
  end if;
  d := pg_get_functiondef('public.hiadv_pre_request()'::regprocedure);
  if d ~ 'hiadv84_portao' then return; end if;
  novo := regexp_replace(d, '(\mbegin\M)', E'\\1\n  perform public.hiadv84_portao();', 'i');
  if novo = d then raise notice 'hiadv_pre_request(): "begin" não encontrado, inclua "perform public.hiadv84_portao();" à mão.';
  else execute novo; end if;
end $$;

-- Histórico de acesso de um parceiro, para o ADM (aceite do termo, casos abertos, documentos baixados).
create or replace function public.hiadv_parceiro_acessos(p_parceiro uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); v_email text;
begin
  if esc is null or not public.hiadv84_gestor() then return '[]'::jsonb; end if;
  select lower(p.email) into v_email from public.parceiros p where p.id = p_parceiro and p.escritorio_id = esc;
  if v_email is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x order by x.em desc) from (
    select a.em, a.acao,
           (select cl.nome from public.casos c join public.clientes cl on cl.id = c.cliente_id
             where c.escritorio_id = esc and c.id::text = a.alvo) as caso
      from public.auditoria a
     where a.escritorio_id = esc and a.quem = v_email and a.tipo = 'parceiro' and a.acao not like 'aceitou o termo%'
     order by a.em desc limit 100) x), '[]'::jsonb)
    || coalesce((select jsonb_agg(jsonb_build_object('em', t.aceito_em, 'acao', 'aceitou o termo de sigilo v' || t.versao,
                                                     'ip', t.ip, 'navegador', t.navegador) order by t.aceito_em desc)
                   from public.parceiro_aceites t where t.escritorio_id = esc and t.email = v_email), '[]'::jsonb);
end $$;
revoke all on function public.hiadv_parceiro_acessos(uuid) from public, anon;
grant execute on function public.hiadv_parceiro_acessos(uuid) to authenticated;

-- 9) Grants ----------------------------------------------------------------------------------------------
revoke all on function public.hiadv_parceiros_lista(), public.hiadv_parceiro_salvar(jsonb), public.hiadv_parceiro_ativar(uuid, boolean),
  public.hiadv_caso_parceiros(uuid), public.hiadv84_garantir_minimo(uuid, text, boolean), public.hiadv_caso_compartilhar(jsonb),
  public.hiadv_caso_tirar_acesso(uuid, boolean), public.hiadv_parceiro_estado(), public.hiadv_parceiro_aceitar(),
  public.hiadv_parceiro_registrar(uuid, text, text), public.hiadv_caso_comentar(uuid, text), public.hiadv_parceiro_minha_parte(uuid),
  public.hiadv_parcerias_rateio(date, date), public.hiadv_parceria_repasse(jsonb) from public, anon;
revoke all on function public.hiadv84_garantir_minimo(uuid, text, boolean) from authenticated;
grant execute on function public.hiadv_parceiros_lista(), public.hiadv_parceiro_salvar(jsonb), public.hiadv_parceiro_ativar(uuid, boolean),
  public.hiadv_caso_parceiros(uuid), public.hiadv_caso_compartilhar(jsonb), public.hiadv_caso_tirar_acesso(uuid, boolean),
  public.hiadv_parceiro_estado(), public.hiadv_parceiro_aceitar(), public.hiadv_parceiro_registrar(uuid, text, text),
  public.hiadv_caso_comentar(uuid, text), public.hiadv_parceiro_minha_parte(uuid), public.hiadv_parcerias_rateio(date, date),
  public.hiadv_parceria_repasse(jsonb) to authenticated;

-- 10) Conferência ------------------------------------------------------------------------------------------
create or replace function public.hiadv84_conferir() returns table (item text, situacao text)
language sql stable security definer set search_path to 'public' as $$
  select 'tabelas', case when to_regclass('public.parceiros') is not null and to_regclass('public.caso_parceiros') is not null
                              and to_regclass('public.parceiro_aceites') is not null then 'ok' else 'FALTA' end
  union all select 'RLS ligada', case when (select bool_and(relrowsecurity) from pg_class where oid in ('public.parceiros'::regclass, 'public.caso_parceiros'::regclass, 'public.parceiro_aceites'::regclass)) then 'ok' else 'FALTA' end
  union all select 'fin_lancamentos.parceiro_id', case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'fin_lancamentos' and column_name = 'parceiro_id') then 'ok' else 'FALTA' end
  union all select 'meus casos inclui compartilhados', case when pg_get_functiondef('public.hiadv_meus_casos()'::regprocedure) ~ 'hiadv_casos_compartilhados_comigo' then 'ok' else 'FALTA' end
  union all select 'tarefas do caso compartilhado (RLS)', case when exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'tarefas'
                                                                 and policyname = 'hiadv30_escopo_tarefas' and qual ~ 'hiadv_casos_compartilhados_comigo') then 'ok' else 'FALTA' end
  union all select 'linha do tempo do parceiro', case when to_regprocedure('public.caso_linha_do_tempo(uuid)') is null then 'função não existe neste banco'
                                                     when (select count(*) from public.hiadv84_trocas t where position(t.para in pg_get_functiondef('public.caso_linha_do_tempo(uuid)'::regprocedure)) > 0) = 4 then 'ok'
                                                     else 'FALTA (ver os avisos do passo 4)' end
  union all select 'termo trava no servidor', case when to_regprocedure('public.hiadv_pre_request()') is not null
                                                     and pg_get_functiondef('public.hiadv_pre_request()'::regprocedure) ~ 'hiadv84_portao' then 'ok' else 'FALTA (aplique o hiadv30 e rode de novo)' end
  union all select 'caso_log existe', case when exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'caso_log') then 'ok' else 'FALTA (histórico do caso não registra)' end
$$;
revoke all on function public.hiadv84_conferir() from public, anon, authenticated;

notify pgrst, 'reload schema';

-- =====================================================================================================
-- REVERTER (descomente e rode tudo de uma vez). Os cadastros e compartilhamentos são apagados junto.
-- =====================================================================================================
-- select public.hiadv84_trocar(true);
-- do $$ declare d text := pg_get_functiondef('public.hiadv_pre_request()'::regprocedure);
-- begin execute replace(d, E'\n  perform public.hiadv84_portao();', ''); end $$;
-- drop function if exists public.hiadv_parceiro_acessos(uuid);
-- drop function if exists public.hiadv84_portao();
-- drop policy if exists hiadv30_escopo_tarefas on public.tarefas;
-- create policy hiadv30_escopo_tarefas on public.tarefas as restrictive for select to authenticated
--   using (not public.hiadv_so_meus('tarefas') or responsavel = lower(auth.jwt() ->> 'email') or to_jsonb(tarefas.*) ->> 'criado_por' = lower(auth.jwt() ->> 'email'));
-- create or replace function public.hiadv_meus_casos() returns setof uuid
-- language sql stable security definer set search_path to 'public' as $$
--   select c.id from public.casos c
--    where c.escritorio_id = public.meu_escritorio()
--      and (c.responsavel_proximo = lower(auth.jwt() ->> 'email') or to_jsonb(c) ->> 'criado_por' = lower(auth.jwt() ->> 'email'))
-- $$;
-- drop function if exists public.hiadv84_conferir();
-- drop function if exists public.hiadv_parceria_repasse(jsonb);
-- drop function if exists public.hiadv_parcerias_rateio(date, date);
-- drop function if exists public.hiadv_parceiro_minha_parte(uuid);
-- drop function if exists public.hiadv_caso_comentar(uuid, text);
-- drop function if exists public.hiadv_parceiro_registrar(uuid, text, text);
-- drop function if exists public.hiadv_parceiro_aceitar();
-- drop function if exists public.hiadv_parceiro_estado();
-- drop function if exists public.hiadv_caso_tirar_acesso(uuid, boolean);
-- drop function if exists public.hiadv_caso_compartilhar(jsonb);
-- drop function if exists public.hiadv84_garantir_minimo(uuid, text, boolean);
-- drop function if exists public.hiadv_caso_parceiros(uuid);
-- drop function if exists public.hiadv_parceiro_ativar(uuid, boolean);
-- drop function if exists public.hiadv_parceiro_salvar(jsonb);
-- drop function if exists public.hiadv_parceiros_lista();
-- drop function if exists public.hiadv84_trocar(boolean);
-- drop table if exists public.hiadv84_trocas;
-- drop function if exists public.hiadv84_meu_compartilhamento(uuid);
-- drop function if exists public.hiadv_parceiro_no_caso(uuid);
-- drop function if exists public.hiadv_casos_compartilhados_comigo();
-- drop function if exists public.hiadv84_gestor();
-- drop function if exists public.hiadv84_termo_versao();
-- alter table public.fin_lancamentos drop column if exists parceiro_id;
-- drop table if exists public.parceiro_aceites;
-- drop table if exists public.caso_parceiros;
-- drop table if exists public.parceiros;
-- (as permissões mínimas dadas a parceiros com login ficam em equipe_permissoes; o ADM ajusta em Equipe e acessos)
-- notify pgrst, 'reload schema';
