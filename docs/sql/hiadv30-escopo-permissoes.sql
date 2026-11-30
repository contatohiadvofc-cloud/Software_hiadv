-- =====================================================================================================
-- HiAdv 30 (30/11/2026): as permissões da tela passam a valer também no servidor.
--
--   (a) Escopo "só os meus": quando o ADM libera um módulo com escopo 'meus', as RPCs de lista devolvem só o que é
--       da pessoa (responsável ou quem criou). Listas cobertas: clientes (hiadv_clientes_buscar e busca_geral),
--       quadro de casos (casos_quadro), agenda (pericias_lista, audiencias_lista), tarefas (leitura direta da tabela,
--       por política RLS restritiva), horas (hiadv_horas_cliente) e financeiro (hiadv_fin_lista, hiadv_honorarios_cliente).
--   (b) Financeiro, relatórios, horas e exportação deixam de perguntar "é gestor?" e passam a perguntar
--       hiadv_pode(modulo, acao) (ADM e fundador continuam podendo tudo): liberar o Financeiro a um colaborador funciona.
--   (c) Pessoa desativada (equipe.ativo = false) não executa nada pela API, mesmo com o token ainda válido:
--       verificação antes de cada requisição (pgrst.db_pre_request) e meu_papel() exigindo ativo.
--
-- COMO APLICAR (SQL Editor do Supabase, primeiro no projeto de TESTE, com dados fictícios):
--   1. Precisa do hiadv26-acessos.sql aplicado antes (usa hiadv_pode(text,text) e hiadv_escopo(text)).
--      ATENÇÃO: o banco tem outra função hiadv_pode(p_recurso text), de planos. Aqui só se usa a de 2 argumentos.
--   2. Rode este arquivo inteiro. É idempotente: pode rodar de novo sem estragar nada.
--   3. Confira: select * from public.hiadv30_conferir();   (tudo 'ok' ou 'função não existe neste banco')
--   4. Teste com um colaborador de escopo "só os meus" e com um colaborador com o Financeiro liberado.
--
-- Técnica: igual ao hiadv26. Nada é reescrito de memória. (b) troca só o trecho "hiadv_sou_gestor()" do corpo que
-- está no banco (a versão __base, quando a guarda do hiadv26 existe). (a) põe um filtro por fora das listas que
-- devolvem json: a original vira <nome>__escopo e a nova devolve o mesmo json, só sem os itens de outras pessoas.
--
-- COMO REVERTER: bloco "REVERTER" comentado no fim.
-- =====================================================================================================

do $$
begin
  if to_regprocedure('public.hiadv_pode(text,text)') is null or to_regprocedure('public.hiadv_escopo(text)') is null then
    raise exception 'Aplique antes o hiadv26-acessos.sql (falta hiadv_pode(text,text) ou hiadv_escopo(text)).';
  end if;
end $$;

-- 1) Apoio --------------------------------------------------------------------------------------------
-- true só quando o módulo está liberado com escopo 'meus' para quem pede (ADM, fundador e servidor: sempre false).
create or replace function public.hiadv_so_meus(p_modulo text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce(public.hiadv_escopo(p_modulo) = 'meus', false)
$$;

-- Casos da pessoa: responsável pela próxima ação ou quem criou (to_jsonb: funciona mesmo sem a coluna criado_por).
create or replace function public.hiadv_meus_casos() returns setof uuid
language sql stable security definer set search_path to 'public' as $$
  select c.id from public.casos c
   where c.escritorio_id = public.meu_escritorio()
     and (c.responsavel_proximo = lower(auth.jwt() ->> 'email') or to_jsonb(c) ->> 'criado_por' = lower(auth.jwt() ->> 'email'))
$$;

-- Clientes da pessoa: criou o cliente, tem caso dele ou tarefa dele sob sua responsabilidade.
create or replace function public.hiadv_meus_clientes() returns setof uuid
language sql stable security definer set search_path to 'public' as $$
  select cl.id from public.clientes cl
   where cl.escritorio_id = public.meu_escritorio()
     and (to_jsonb(cl) ->> 'criado_por' = lower(auth.jwt() ->> 'email')
          or exists (select 1 from public.casos c where c.cliente_id = cl.id and c.id in (select public.hiadv_meus_casos()))
          or exists (select 1 from public.tarefas t where t.cliente_id = cl.id and t.responsavel = lower(auth.jwt() ->> 'email')))
$$;

revoke all on function public.hiadv_so_meus(text), public.hiadv_meus_casos(), public.hiadv_meus_clientes() from public, anon;
grant execute on function public.hiadv_so_meus(text), public.hiadv_meus_casos(), public.hiadv_meus_clientes() to authenticated;
-- As funções do financeiro pertencem ao papel hiadv_exec (hiadv2-financeiro.sql): ele precisa chamar as perguntas de acesso.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'hiadv_exec') then
    grant execute on function public.hiadv_so_meus(text), public.hiadv_meus_casos(), public.hiadv_meus_clientes(),
                              public.hiadv_pode(text, text), public.hiadv_escopo(text) to hiadv_exec;
  end if;
end $$;

-- 2) (c) Desativado não executa nada -------------------------------------------------------------------
-- Roda antes de toda requisição da API (PostgREST). Cliente do Meu Processo e visitante do site não estão em equipe: passam.
create or replace function public.hiadv_pre_request() returns void
language plpgsql stable security definer set search_path to 'public' as $$
declare eu text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if eu <> '' and exists (select 1 from public.equipe where email = eu and ativo = false) then
    raise exception 'Seu acesso a este escritório foi desativado. Fale com o administrador.' using errcode = '42501';
  end if;
end $$;
revoke all on function public.hiadv_pre_request() from public;
-- Exceção consciente à regra "só authenticated": o PostgREST chama esta função em TODA requisição, inclusive as anônimas
-- (site e Meu Processo). Sem execução para anon, essas requisições falhariam. A função não devolve dado nenhum.
grant execute on function public.hiadv_pre_request() to anon, authenticated, service_role;

do $$
declare atual text;
begin
  select substr(s, length('pgrst.db_pre_request=') + 1) into atual
    from pg_db_role_setting rs join pg_roles r on r.oid = rs.setrole, unnest(rs.setconfig) s
   where r.rolname = 'authenticator' and s like 'pgrst.db_pre_request=%';
  if atual is null or atual in ('public.hiadv_pre_request', 'hiadv_pre_request') then
    execute 'alter role authenticator set pgrst.db_pre_request to ''public.hiadv_pre_request''';
    perform pg_notify('pgrst', 'reload config');
  else
    raise notice 'Já existe outro pgrst.db_pre_request (%): chame public.hiadv_pre_request() de dentro dele, à mão.', atual;
  end if;
end $$;

-- meu_papel() passa a exigir ativo (várias RPCs antigas perguntam o papel por ela).
do $$
declare d text; novo text;
begin
  if to_regprocedure('public.meu_papel()') is null then return; end if;
  d := pg_get_functiondef('public.meu_papel()'::regprocedure);
  if d !~ 'ativo' then
    novo := regexp_replace(d, $q$(from public\.equipe where email = lower\(auth\.jwt\(\) ->> 'email'\))$q$, '\1 and coalesce(ativo, true)');
    if novo = d then raise notice 'meu_papel(): trecho não encontrado, ajuste à mão para exigir equipe.ativo'; else execute novo; end if;
  end if;
end $$;

-- 3) (b) Gestor -> permissão do módulo ----------------------------------------------------------------
-- Cada linha: função, trecho de hoje, trecho novo. Aplicado no corpo que está no banco (o __base, se a guarda existir).
create table if not exists public.hiadv30_trocas (funcao text not null, ordem int not null, de text not null, para text not null, primary key (funcao, ordem));
revoke all on public.hiadv30_trocas from anon, authenticated;
delete from public.hiadv30_trocas;
insert into public.hiadv30_trocas (funcao, ordem, de, para) values
  ('hiadv_fin_lista', 1, 'where public.hiadv_sou_gestor() and l.escritorio_id',
     'where public.hiadv_pode(''financeiro'', ''ver'') and (not public.hiadv_so_meus(''financeiro'') or l.criado_por = lower(auth.jwt() ->> ''email'') or l.cliente_id in (select public.hiadv_meus_clientes())) and l.escritorio_id'),
  ('hiadv_honorarios_cliente', 1, 'where public.hiadv_sou_gestor() and h.cliente_id',
     'where public.hiadv_pode(''financeiro'', ''ver'') and (not public.hiadv_so_meus(''financeiro'') or h.criado_por = lower(auth.jwt() ->> ''email'') or h.cliente_id in (select public.hiadv_meus_clientes())) and h.cliente_id'),
  ('hiadv_fin_lancar', 1, 'not public.hiadv_sou_gestor()', 'not public.hiadv_pode(''financeiro'', ''criar'')'),
  ('hiadv_fin_lancar', 2, 'Só o Gestor Master lança no financeiro.', 'Sem acesso para lançar no financeiro. Peça ao administrador do escritório.'),
  ('hiadv_honorario_criar', 1, 'not public.hiadv_sou_gestor()', 'not public.hiadv_pode(''financeiro'', ''criar'')'),
  ('hiadv_honorario_criar', 2, 'Só o Gestor Master lança honorários.', 'Sem acesso para lançar honorários. Peça ao administrador do escritório.'),
  ('hiadv_honorario_exito', 1, 'not public.hiadv_sou_gestor()', 'not public.hiadv_pode(''financeiro'', ''editar'')'),
  ('hiadv_honorario_exito', 2, 'Só o Gestor Master lança honorários.', 'Sem acesso para lançar honorários. Peça ao administrador do escritório.'),
  ('hiadv_fin_baixar', 1, 'not public.hiadv_sou_gestor()', 'not public.hiadv_pode(''financeiro'', ''editar'')'),
  ('hiadv_fin_baixar', 2, 'Só o Gestor Master dá baixa.', 'Sem acesso para dar baixa. Peça ao administrador do escritório.'),
  ('hiadv_relatorio', 1, 'not public.hiadv_sou_gestor()', 'not public.hiadv_pode(''relatorios'', ''ver'')'),
  ('hiadv_relatorio', 2, 'Só o Gestor Master vê os relatórios.', 'Sem acesso aos relatórios. Peça ao administrador do escritório.'),
  ('hiadv_exportar', 1, 'not public.hiadv_sou_gestor()', 'not public.hiadv_pode(''exportar'', ''exportar'')'),
  ('hiadv_horas_cliente', 1, '(public.hiadv_sou_gestor() or h.email', '((public.hiadv_pode(''horas'', ''ver'') and not public.hiadv_so_meus(''horas'')) or h.email'),
  ('hiadv_horas_remover', 1, 'or public.hiadv_sou_gestor())', 'or (public.hiadv_pode(''horas'', ''excluir'') and not public.hiadv_so_meus(''horas'')))');

create or replace function public.hiadv30_trocar(p_reverter boolean default false) returns int
language plpgsql security definer set search_path to 'public' as $fn$
declare fn text; f record; d text; novo text; t record; n int := 0;
begin
  for fn in select distinct funcao from public.hiadv30_trocas loop
    for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace
               and p.proname = case when exists (select 1 from pg_proc b where b.pronamespace = 'public'::regnamespace and b.proname = fn || '__base') then fn || '__base' else fn end loop
      d := pg_get_functiondef(f.oid); novo := d;
      for t in select * from public.hiadv30_trocas where funcao = fn order by ordem loop
        novo := case when p_reverter then replace(novo, t.para, t.de) else replace(novo, t.de, t.para) end;
      end loop;
      if novo <> d then execute novo; n := n + 1;
      elsif not p_reverter and d ~ 'hiadv_sou_gestor\(\)' then raise notice '%: trecho não encontrado; ajuste à mão (troque hiadv_sou_gestor() por hiadv_pode).', fn;
      end if;
    end loop;
  end loop;
  return n;
end $fn$;
revoke all on function public.hiadv30_trocar(boolean) from public, anon, authenticated;
select public.hiadv30_trocar(false) as funcoes_trocadas;

-- 4) (a) "Só os meus" nas listas que devolvem json -----------------------------------------------------
-- A condição usa e (o item do json) e eu (e-mail de quem pede).
create table if not exists public.hiadv30_filtros (funcao text primary key, modulo text not null, condicao text not null);
revoke all on public.hiadv30_filtros from anon, authenticated;
insert into public.hiadv30_filtros (funcao, modulo, condicao) values
  ('casos_quadro', 'casos', $c$(e ->> 'id')::uuid in (select public.hiadv_meus_casos())$c$),
  ('hiadv_clientes_buscar', 'clientes', $c$(e ->> 'id')::uuid in (select public.hiadv_meus_clientes())$c$),
  ('pericias_lista', 'agenda', $c$(e ->> 'responsavel' = eu or e ->> 'criado_por' = eu or (e ->> 'caso_id')::uuid in (select public.hiadv_meus_casos()))$c$),
  ('audiencias_lista', 'agenda', $c$(e ->> 'responsavel' = eu or e ->> 'criado_por' = eu or (e ->> 'cliente_id')::uuid in (select public.hiadv_meus_clientes()))$c$),
  ('busca_geral', 'clientes', $c$((e ->> 'cliente_id') is null or (e ->> 'cliente_id')::uuid in (select public.hiadv_meus_clientes()))
      and ((e ->> 'processo_id') is null or (e ->> 'processo_id')::uuid in (select p.id from public.processos p where p.cliente_id in (select public.hiadv_meus_clientes())))$c$)
on conflict (funcao) do update set modulo = excluded.modulo, condicao = excluded.condicao;

create or replace function public.hiadv30_aplicar_filtros() returns int
language plpgsql security definer set search_path to 'public' as $fn$
declare g record; f record; base text; chamada text; n int := 0;
begin
  for g in select * from public.hiadv30_filtros loop
    for f in select p.oid, pg_get_function_arguments(p.oid) args, pg_get_function_identity_arguments(p.oid) ident,
                    pg_get_function_result(p.oid) res, p.pronargs, p.provolatile
             from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = g.funcao loop
      if coalesce(obj_description(f.oid, 'pg_proc'), '') = 'hiadv30-escopo' then continue; end if;
      if f.res <> 'json' then raise notice '%: devolve % (esperado json); filtro não aplicado.', g.funcao, f.res; continue; end if;
      base := g.funcao || '__escopo';
      execute format('drop function if exists public.%I(%s)', base, f.ident);
      execute format('alter function public.%I(%s) rename to %I', g.funcao, f.ident, base);
      execute format('revoke all on function public.%I(%s) from public, anon, authenticated', base, f.ident);
      select coalesce(string_agg('$' || i, ', ' order by i), '') into chamada from generate_series(1, f.pronargs) i;
      execute format($w$create function public.%I(%s) returns json language plpgsql stable security definer set search_path to 'public' as $b$
        declare r json := public.%I(%s); eu text := lower(auth.jwt() ->> 'email');
        begin
          if r is null or json_typeof(r) <> 'array' or not public.hiadv_so_meus(%L) then return r; end if;
          return coalesce((select json_agg(e order by i) from json_array_elements(r) with ordinality x(e, i) where %s), '[]'::json);
        end $b$ $w$, g.funcao, f.args, base, chamada, g.modulo, g.condicao);
      execute format('comment on function public.%I(%s) is %L', g.funcao, f.ident, 'hiadv30-escopo');
      execute format('revoke all on function public.%I(%s) from public, anon', g.funcao, f.ident);
      execute format('grant execute on function public.%I(%s) to authenticated', g.funcao, f.ident);
      n := n + 1;
    end loop;
  end loop;
  return n;
end $fn$;
revoke all on function public.hiadv30_aplicar_filtros() from public, anon, authenticated;
select public.hiadv30_aplicar_filtros() as listas_filtradas;

-- Tarefas são lidas direto da tabela (Tarefas, Seu dia, ficha do cliente): política restritiva.
drop policy if exists hiadv30_escopo_tarefas on public.tarefas;
create policy hiadv30_escopo_tarefas on public.tarefas as restrictive for select to authenticated
  using (not public.hiadv_so_meus('tarefas') or responsavel = lower(auth.jwt() ->> 'email') or to_jsonb(tarefas.*) ->> 'criado_por' = lower(auth.jwt() ->> 'email'));

-- 5) Prazo fatal e conferência do prazo (fluxo intimação -> prazo -> tarefa) ------------------------------
-- A calculadora de prazos cria a tarefa (tarefa_criar) e, quando o prazo é de intimação, marca o fatal.
-- Conferência: uma segunda pessoa confere a data; fica quem conferiu e quando (com desfazer). Tudo na auditoria.
alter table public.tarefas add column if not exists conferido_por text;
alter table public.tarefas add column if not exists conferido_em timestamptz;

create or replace function public.hiadv_tarefa_prazo_fatal(p_id uuid, p_fatal date)
returns json language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); t public.tarefas;
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if not public.hiadv_pode('tarefas', 'criar') and not public.hiadv_pode('tarefas', 'editar') then return json_build_object('ok', false, 'erro', 'Sem permissão para tarefas.'); end if;
  select * into t from public.tarefas where id = p_id and escritorio_id = esc;
  if t.id is null or not public.posso_ver_tarefa(t.responsavel, t.tipo) then return json_build_object('ok', false, 'erro', 'Tarefa não encontrada.'); end if;
  if p_fatal is null then return json_build_object('ok', false, 'erro', 'Informe a data do prazo.'); end if;
  if t.prazo_fatal is not null and t.prazo_fatal <> p_fatal then return json_build_object('ok', false, 'erro', 'Esta tarefa já tem prazo fatal.'); end if;
  update public.tarefas set prazo_fatal = p_fatal, prazo = coalesce(prazo, p_fatal), tipo = 'prazo' where id = p_id;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (lower(auth.jwt() ->> 'email'), 'tarefa', 'marcou prazo fatal ' || to_char(p_fatal, 'DD/MM/YYYY'), left(t.titulo, 120), esc);
  return json_build_object('ok', true);
end $$;

create or replace function public.hiadv_prazo_conferir(p_id uuid, p_desfazer boolean default false)
returns json language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); t public.tarefas;
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if not public.hiadv_pode('tarefas', 'ver') then return json_build_object('ok', false, 'erro', 'Sem permissão para tarefas.'); end if;
  select * into t from public.tarefas where id = p_id and escritorio_id = esc for update;
  if t.id is null or not public.posso_ver_tarefa(t.responsavel, t.tipo) then return json_build_object('ok', false, 'erro', 'Tarefa não encontrada.'); end if;
  if t.prazo_fatal is null then return json_build_object('ok', false, 'erro', 'Só prazo fatal é conferido.'); end if;
  if t.status <> 'aberta' then return json_build_object('ok', false, 'erro', 'Este prazo já foi encerrado.'); end if;
  if coalesce(p_desfazer, false) then
    update public.tarefas set conferido_por = null, conferido_em = null where id = p_id;
  else
    update public.tarefas set conferido_por = eu, conferido_em = now() where id = p_id;
  end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (eu, 'tarefa', case when coalesce(p_desfazer, false) then 'desfez a conferência do prazo' else 'conferiu o prazo fatal ' || to_char(t.prazo_fatal, 'DD/MM/YYYY') end, left(t.titulo, 120), esc);
  return json_build_object('ok', true);
end $$;
revoke all on function public.hiadv_tarefa_prazo_fatal(uuid, date), public.hiadv_prazo_conferir(uuid, boolean) from public, anon;
grant execute on function public.hiadv_tarefa_prazo_fatal(uuid, date), public.hiadv_prazo_conferir(uuid, boolean) to authenticated;

-- 6) Conferência ---------------------------------------------------------------------------------------
create or replace function public.hiadv30_conferir() returns table (item text, situacao text)
language sql stable security definer set search_path to 'public' as $$
  select 'pre_request ligado', case when exists (select 1 from pg_db_role_setting rs join pg_roles r on r.oid = rs.setrole, unnest(rs.setconfig) s
                                                where r.rolname = 'authenticator' and s = 'pgrst.db_pre_request=public.hiadv_pre_request') then 'ok' else 'FALTA' end
  union all select 'meu_papel exige ativo', case when to_regprocedure('public.meu_papel()') is null then 'função não existe neste banco'
                                                 when pg_get_functiondef('public.meu_papel()'::regprocedure) ~ 'ativo' then 'ok' else 'FALTA' end
  union all select 'permissão: ' || t.funcao, case
      when not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (t.funcao, t.funcao || '__base')) then 'função não existe neste banco'
      when exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (t.funcao, t.funcao || '__base')
                   and pg_get_functiondef(p.oid) ~ 'hiadv_sou_gestor\(\)') then 'FALTA (ainda pergunta hiadv_sou_gestor)'
      else 'ok' end
    from (select distinct funcao from public.hiadv30_trocas) t
  union all select 'só os meus: ' || g.funcao, case
      when exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = g.funcao and obj_description(p.oid, 'pg_proc') = 'hiadv30-escopo') then 'ok'
      when not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = g.funcao) then 'função não existe neste banco'
      else 'FALTA' end
    from public.hiadv30_filtros g
  union all select 'prazo: conferência', case when to_regprocedure('public.hiadv_prazo_conferir(uuid,boolean)') is not null and to_regprocedure('public.hiadv_tarefa_prazo_fatal(uuid,date)') is not null then 'ok' else 'FALTA' end
  union all select 'só os meus: tarefas (RLS)', case when exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'tarefas' and policyname = 'hiadv30_escopo_tarefas') then 'ok' else 'FALTA' end
$$;
revoke all on function public.hiadv30_conferir() from public, anon, authenticated;

-- =====================================================================================================
-- REVERTER (descomente e rode tudo de uma vez)
-- =====================================================================================================
-- select public.hiadv30_trocar(true);
-- do $$
-- declare f record;
-- begin
--   for f in select p.proname, pg_get_function_identity_arguments(p.oid) ident from pg_proc p
--            where p.pronamespace = 'public'::regnamespace and obj_description(p.oid, 'pg_proc') = 'hiadv30-escopo' loop
--     execute format('drop function public.%I(%s)', f.proname, f.ident);
--     execute format('alter function public.%I(%s) rename to %I', f.proname || '__escopo', f.ident, f.proname);
--     execute format('grant execute on function public.%I(%s) to authenticated', f.proname, f.ident);
--   end loop;
-- end $$;
-- drop policy if exists hiadv30_escopo_tarefas on public.tarefas;
-- alter role authenticator reset pgrst.db_pre_request;
-- notify pgrst, 'reload config';
-- -- meu_papel(): para voltar, tire o trecho "and coalesce(ativo, true)" da função à mão (inofensivo deixar).
-- drop function if exists public.hiadv_prazo_conferir(uuid, boolean);
-- drop function if exists public.hiadv_tarefa_prazo_fatal(uuid, date);
-- (as colunas tarefas.conferido_por/conferido_em ficam: sem dado sensível, não atrapalham)
-- drop function if exists public.hiadv30_conferir();
-- drop function if exists public.hiadv30_aplicar_filtros();
-- drop function if exists public.hiadv30_trocar(boolean);
-- drop table if exists public.hiadv30_filtros;
-- drop table if exists public.hiadv30_trocas;
-- drop function if exists public.hiadv_pre_request();
-- drop function if exists public.hiadv_meus_clientes();
-- drop function if exists public.hiadv_meus_casos();
-- drop function if exists public.hiadv_so_meus(text);
