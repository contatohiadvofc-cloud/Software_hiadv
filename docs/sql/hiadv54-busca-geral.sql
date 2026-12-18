-- HiAdv 54 (18/12/2026): buscador geral, fase 2. O Ctrl K passa a achar também o teor das publicações e intimações,
-- os documentos enviados pelos clientes e os casos pelo benefício, NB ou qualquer campo da ficha, tudo sem acento.
--
-- O que muda: uma função NOVA, public.hiadv_busca_tudo(p_q text). A busca_geral (clientes e processos) não é tocada.
-- O app já chama as duas; enquanto este arquivo não for aplicado, a função nova simplesmente não existe e o app
-- segue só com a fase 1 (sem erro na tela).
--
-- COMO APLICAR (SQL Editor do Supabase, primeiro no projeto de TESTE, com dados fictícios):
--   1. Precisa do hiadv28 (hiadv_sem_acento), do hiadv26 (hiadv_pode(text,text)) e do hiadv30 (hiadv_so_meus,
--      hiadv_meus_clientes, hiadv_meus_casos) aplicados antes. O bloco 0 confere e para se faltar algo.
--   2. Rode este arquivo inteiro. É idempotente: pode rodar de novo sem estragar nada.
--   3. Confira (logado no app como alguém da equipe, ou no SQL Editor trocando o termo):
--        select public.hiadv_busca_tudo('auxilio');
--   4. Teste com um colaborador de escopo "só os meus": ele só pode ver o que é dele.
--
-- Segurança: security definer preso ao escritório de quem pede (meu_escritorio()), só para a equipe (is_equipe()),
-- cada fonte só entra se o módulo estiver liberado (hiadv_pode(modulo, 'ver')) e o escopo "só os meus" é respeitado.
-- Devolve só título e um trecho curto (até 160 caracteres) em volta do termo; o resto continua na tela de origem.
--
-- COMO REVERTER: bloco "REVERTER" comentado no fim.
-- =====================================================================================================

-- 0) Pré-requisitos --------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.hiadv_sem_acento(text)') is null then raise exception 'Aplique antes o hiadv28 (falta hiadv_sem_acento).'; end if;
  if to_regprocedure('public.hiadv_pode(text,text)') is null then raise exception 'Aplique antes o hiadv26 (falta hiadv_pode(text,text)).'; end if;
  if to_regprocedure('public.hiadv_so_meus(text)') is null or to_regprocedure('public.hiadv_meus_clientes()') is null or to_regprocedure('public.hiadv_meus_casos()') is null then
    raise exception 'Aplique antes o hiadv30 (falta hiadv_so_meus, hiadv_meus_clientes ou hiadv_meus_casos).';
  end if;
end $$;

-- 1) Trecho em volta do termo (sem acento para achar, com o texto original para mostrar) -----------------------
create or replace function public.hiadv_trecho_busca(p_texto text, p_palavra text, p_raio int default 70)
returns text language sql immutable parallel safe set search_path to 'public' as $$
  with x as (
    select regexp_replace(coalesce(p_texto, ''), '\s+', ' ', 'g') as t
  ), y as (
    select t, strpos(public.hiadv_sem_acento(t), public.hiadv_sem_acento(coalesce(p_palavra, ''))) as i from x
  )
  select case
    when i <= 0 then left(t, p_raio * 2) || case when length(t) > p_raio * 2 then '…' else '' end
    else case when i > p_raio then '…' else '' end
         || substr(t, greatest(1, i - p_raio), p_raio * 2 + length(p_palavra))
         || case when i + length(p_palavra) + p_raio < length(t) then '…' else '' end
  end from y
$$;

-- 2) A busca ---------------------------------------------------------------------------------------------
-- Cada palavra do termo precisa aparecer (sem acento). Termo com 5 ou mais dígitos também casa pelo número
-- (CNJ, NB, CPF), com ou sem pontuação. No máximo 10 itens por tipo, os mais recentes primeiro.
create or replace function public.hiadv_busca_tudo(p_q text)
returns json language plpgsql stable security definer set search_path to 'public' as $$
declare
  esc uuid := public.meu_escritorio();
  t text := public.hiadv_sem_acento(btrim(coalesce(p_q, '')));
  palavras text[];
  primeira text;
  dig text;
  meus_cli boolean := public.hiadv_so_meus('clientes') or public.hiadv_so_meus('casos');
  pubs json := '[]'; docs json := '[]'; casos json := '[]';
begin
  if esc is null or not public.is_equipe() then return '[]'::json; end if;
  t := left(regexp_replace(t, '[%_\\]', ' ', 'g'), 120);
  palavras := array_remove(regexp_split_to_array(btrim(t), '\s+'), '');
  if coalesce(array_length(palavras, 1), 0) = 0 or length(btrim(t)) < 2 then return '[]'::json; end if;
  primeira := palavras[1];
  dig := regexp_replace(t, '\D', '', 'g');
  if length(dig) < 5 then dig := null; end if;

  -- Publicações e intimações (movimentações capturadas) dos processos do escritório.
  if public.hiadv_pode('publicacoes', 'ver') then
    select coalesce(json_agg(r), '[]') into pubs from (
      select 'publicacao' as tipo,
             regexp_replace(m.nome, '^Publica\S+ oficial: ', '') || coalesce(' · ' || p.numero_cnj, '') as titulo,
             public.hiadv_trecho_busca(m.complemento, primeira) as trecho,
             p.cliente_id, p.id as processo_id, m.data_hora as quando
        from public.movimentacoes m join public.processos p on p.id = m.processo_id
       where p.escritorio_id = esc
         and (not meus_cli or p.cliente_id in (select public.hiadv_meus_clientes()))
         and (
           (select bool_and(public.hiadv_sem_acento(coalesce(m.nome, '') || ' ' || coalesce(m.complemento, '')) like '%' || w || '%') from unnest(palavras) w)
           or (dig is not null and regexp_replace(coalesce(p.numero_cnj, ''), '\D', '', 'g') like '%' || dig || '%')
         )
       order by m.data_hora desc
       limit 10) r;
  end if;

  -- Documentos enviados pelo cliente (Meu Processo / pedidos de documento), pelo nome do arquivo.
  if public.hiadv_pode('documentos', 'ver') and to_regclass('public.pendencia_arquivos') is not null then
    select coalesce(json_agg(r), '[]') into docs from (
      select 'documento' as tipo, a.nome as titulo, c.nome as trecho, a.cliente_id, null::uuid as processo_id, a.criado_em as quando
        from public.pendencia_arquivos a join public.clientes c on c.id = a.cliente_id
       where a.escritorio_id = esc and c.escritorio_id = esc and c.arquivado_em is null
         and (not meus_cli or a.cliente_id in (select public.hiadv_meus_clientes()))
         and (select bool_and(public.hiadv_sem_acento(a.nome || ' ' || c.nome) like '%' || w || '%') from unnest(palavras) w)
       order by a.criado_em desc
       limit 10) r;
  end if;

  -- Casos: benefício/produto, área e qualquer campo da ficha (NB, DER, espécie...), com o nome do cliente.
  if public.hiadv_pode('casos', 'ver') then
    select coalesce(json_agg(r), '[]') into casos from (
      select 'caso' as tipo,
             coalesce(nullif(k.produto, ''), 'Caso') || ' · ' || c.nome as titulo,
             coalesce(nullif(k.status, ''), '') as trecho,
             k.cliente_id, null::uuid as processo_id, k.criado_em as quando
        from public.casos k join public.clientes c on c.id = k.cliente_id
       where k.escritorio_id = esc and c.escritorio_id = esc and k.arquivado_em is null and c.arquivado_em is null
         and (not public.hiadv_so_meus('casos') or k.id in (select public.hiadv_meus_casos()))
         and (not public.hiadv_so_meus('clientes') or k.cliente_id in (select public.hiadv_meus_clientes()))
         and (
           (select bool_and(public.hiadv_sem_acento(coalesce(k.produto, '') || ' ' || coalesce(k.via, '') || ' ' || c.nome || ' ' || coalesce(to_jsonb(k) ->> 'campos', '')) like '%' || w || '%') from unnest(palavras) w)
           or (dig is not null and regexp_replace(coalesce(to_jsonb(k) ->> 'campos', ''), '\D', '', 'g') like '%' || dig || '%')
         )
       order by k.criado_em desc
       limit 10) r;
  end if;

  return (select coalesce(json_agg(e), '[]'::json) from (
    select json_array_elements(pubs) e union all select json_array_elements(docs) union all select json_array_elements(casos)) x);
end $$;

comment on function public.hiadv_busca_tudo(text) is 'hiadv54: buscador geral (publicações, documentos, casos)';
revoke all on function public.hiadv_busca_tudo(text), public.hiadv_trecho_busca(text, text, int) from public, anon;
grant execute on function public.hiadv_busca_tudo(text) to authenticated;
grant execute on function public.hiadv_trecho_busca(text, text, int) to authenticated;

-- 3) Índice para o teor das publicações não pesar (busca por palavra dentro do texto) -----------------------
-- Opcional: só cria se a extensão pg_trgm já estiver no banco (no Supabase: Database > Extensions > pg_trgm).
do $$
declare esq text;
begin
  -- no Supabase a extensão costuma ficar no esquema "extensions": a classe de operador vai com o esquema.
  select n.nspname into esq from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'pg_trgm';
  if esq is not null then
    execute format('create index if not exists movimentacoes_busca_trgm on public.movimentacoes using gin (public.hiadv_sem_acento(coalesce(nome, %L) || %L || coalesce(complemento, %L)) %I.gin_trgm_ops)', '', ' ', '', esq);
  else
    raise notice 'pg_trgm não está ativa: a busca funciona, só sem o índice. Ative a extensão e rode este arquivo de novo se ficar lenta.';
  end if;
end $$;

-- REVERTER ------------------------------------------------------------------------------------------------
-- drop index if exists public.movimentacoes_busca_trgm;
-- drop function if exists public.hiadv_busca_tudo(text);
-- drop function if exists public.hiadv_trecho_busca(text, text, int);
