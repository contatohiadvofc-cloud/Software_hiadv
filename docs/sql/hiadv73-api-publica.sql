-- =====================================================================================================
-- HiAdv 73 (18/12/2026): API pública, etapa 1 (chaves do escritório, registro, limite de uso, leitura e escrita).
--
--   O ADM cria em Configurações › Integrações › API e MCP uma chave com nome, escopos e validade. A chave aparece
--   UMA vez; no banco fica só o hash SHA-256. A função "api" (supabase/functions/api) recebe a chave no cabeçalho
--   Authorization, calcula o hash e chama api_ler / api_escrever. O escritório sai SEMPRE da chave: nada vem do
--   cliente (nem cabeçalho, nem parâmetro), então uma chave nunca enxerga outro escritório.
--
--   Plano: o recurso 'api' (Sênior; nos outros planos a Central libera como ajuste do escritório, API Base à parte).
--   O MCP (pacote API + MCP) é a etapa 2 e usa estas mesmas funções.
--
--   Escrita na versão 1: criar tarefa e anotar no caso. Nada apaga, nada fala com o cliente, nada mexe em cobrança.
--   Tudo o que entra pela API fica com criado_por 'api:<prefixo da chave>' (tarefas.origem só aceita 'auto' e 'equipe',
--   então a tarefa entra como 'equipe') e aparece na auditoria e na linha do tempo do caso.
--
-- COMO APLICAR (SQL Editor do Supabase, primeiro no projeto de TESTE lanhi-teste, com dados fictícios):
--   1. Rode este arquivo inteiro de uma vez. É idempotente: pode rodar de novo sem estragar nada.
--   2. Confira no fim: select * from public.hiadv73_conferir();   (tudo deve vir 'ok')
--   3. Publique a função "api" (supabase/functions/api) com "Verify JWT" DESLIGADO: quem autentica é a chave.
--   4. No app, como ADM: Integrações › API e MCP › Criar chave. Teste com:
--        curl -H "Authorization: Bearer hiadv_live_..." https://<projeto>.supabase.co/functions/v1/api/v1/casos
--
-- COMO REVERTER: bloco "REVERTER" comentado no fim.
--
-- Depende de: meu_escritorio(), hiadv_escritorio_gerido (hiadv26), hiadv_sou_code (hiadv26), hiadv_pode_escritorio
-- (hiadv36), auditoria, caso_log e tarefas.caso_id (hiadv51), tabelas casos, clientes, tarefas, processos,
-- movimentacoes, pericias, audiencias e fin_lancamentos.
-- =====================================================================================================

-- 0) Pré-requisitos --------------------------------------------------------------------------------------
do $$
begin
  if to_regprocedure('public.hiadv_escritorio_gerido(uuid)') is null or to_regprocedure('public.hiadv_sou_code()') is null then
    raise exception 'Aplique antes o hiadv26 (falta hiadv_escritorio_gerido ou hiadv_sou_code).'; end if;
  if to_regprocedure('public.hiadv_pode_escritorio(uuid,text)') is null then raise exception 'Aplique antes o hiadv36 (falta hiadv_pode_escritorio).'; end if;
  if to_regprocedure('public.caso_log(uuid,text,text,text,text)') is null then raise exception 'Aplique antes o hiadv51 (falta caso_log).'; end if;
  if to_regprocedure('extensions.gen_random_bytes(integer)') is null and to_regprocedure('public.gen_random_bytes(integer)') is null then
    raise exception 'Ative a extensão pgcrypto (Database › Extensions).'; end if;
end $$;

-- 1) Chaves ----------------------------------------------------------------------------------------------
create table if not exists public.api_chaves (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  nome text not null check (length(btrim(nome)) between 1 and 60),
  prefixo text not null,                                   -- hiadv_live_ + 4 caracteres: só para reconhecer a chave
  hash text not null unique,                               -- sha256 hex da chave inteira
  escopos text[] not null default '{}',
  criado_por text not null,
  criado_em timestamptz not null default now(),
  expira_em timestamptz,                                   -- null = sem validade
  revogada_em timestamptz,
  revogada_por text,
  ultimo_uso_em timestamptz
);
alter table public.api_chaves enable row level security;
create index if not exists api_chaves_escritorio on public.api_chaves (escritorio_id, criado_em desc);
-- Ninguém lê a tabela direto (nem o hash): só pelas funções abaixo.
revoke all on public.api_chaves from anon, authenticated;

-- 2) Registro de cada chamada (12 meses) ------------------------------------------------------------------
create table if not exists public.api_registro (
  id bigint generated always as identity primary key,
  escritorio_id uuid not null,
  chave_id uuid,
  quando timestamptz not null default now(),
  metodo text not null,
  caminho text not null,
  status smallint not null,
  itens int,
  ip text
);
alter table public.api_registro enable row level security;
create index if not exists api_registro_escritorio on public.api_registro (escritorio_id, quando desc);
revoke all on public.api_registro from anon, authenticated;

-- 3) Limite de uso por escritório: 60 por minuto e 10 mil por dia ------------------------------------------
create table if not exists public.api_uso (
  escritorio_id uuid not null,
  minuto timestamptz not null,
  n int not null default 0,
  primary key (escritorio_id, minuto)
);
alter table public.api_uso enable row level security;
revoke all on public.api_uso from anon, authenticated;

-- 4) Escopos ---------------------------------------------------------------------------------------------
-- A mesma lista está em supabase/functions/api/nucleo.ts e src/data/apiPublica.ts. Mudou aqui, mude lá.
create or replace function public.api_escopos_validos() returns text[] language sql immutable as $$
  select array['casos:ler','clientes:ler','prazos:ler','publicacoes:ler','agenda:ler','tarefas:ler','financeiro:ler','tarefas:escrever','dados_sensiveis']
$$;

-- 5) ADM: criar, listar e revogar -------------------------------------------------------------------------
create or replace function public.api_chave_criar(p_nome text, p_escopos text[], p_validade_dias int default null, p_escritorio uuid default null)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare esc uuid := public.hiadv_escritorio_gerido(p_escritorio); eu text := lower(auth.jwt() ->> 'email');
  k text; v_id uuid; v_esc text[];
begin
  if esc is null then return jsonb_build_object('ok', false, 'erro', 'Só o ADM do escritório cria chaves de API.'); end if;
  if not public.hiadv_pode_escritorio(esc, 'api') then return jsonb_build_object('ok', false, 'erro', 'A API faz parte do plano Sênior ou do pacote API Base.'); end if;
  if length(btrim(coalesce(p_nome, ''))) not between 1 and 60 then return jsonb_build_object('ok', false, 'erro', 'Dê um nome curto para a chave (até 60 letras).'); end if;
  select coalesce(array_agg(distinct e order by e), '{}') into v_esc from unnest(coalesce(p_escopos, '{}')) e;
  if cardinality(v_esc) = 0 then return jsonb_build_object('ok', false, 'erro', 'Marque pelo menos um escopo.'); end if;
  if not v_esc <@ public.api_escopos_validos() then return jsonb_build_object('ok', false, 'erro', 'Escopo desconhecido.'); end if;
  if p_validade_dias is not null and p_validade_dias not between 1 and 730 then return jsonb_build_object('ok', false, 'erro', 'A validade vai de 1 a 730 dias.'); end if;
  if (select count(*) from public.api_chaves where escritorio_id = esc and revogada_em is null and (expira_em is null or expira_em > now())) >= 10 then
    return jsonb_build_object('ok', false, 'erro', 'O escritório já tem 10 chaves ativas. Revogue uma antes.'); end if;
  k := 'hiadv_live_' || encode(gen_random_bytes(24), 'hex');
  insert into public.api_chaves (escritorio_id, nome, prefixo, hash, escopos, criado_por, expira_em)
    values (esc, btrim(p_nome), left(k, 15), encode(sha256(convert_to(k, 'UTF8')), 'hex'), v_esc, coalesce(eu, 'fundador'),
            case when p_validade_dias is null then null else now() + make_interval(days => p_validade_dias) end)
    returning id into v_id;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'api', 'criou chave de API', left(btrim(p_nome), 60) || ' (' || array_to_string(v_esc, ', ') || ')', esc);
  return jsonb_build_object('ok', true, 'id', v_id, 'chave', k);
end $$;

create or replace function public.api_chaves_listar(p_escritorio uuid default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.hiadv_escritorio_gerido(p_escritorio);
begin
  if esc is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'prefixo', c.prefixo, 'escopos', c.escopos,
      'criado_por', c.criado_por, 'criado_em', c.criado_em, 'expira_em', c.expira_em, 'revogada_em', c.revogada_em,
      'ultimo_uso_em', c.ultimo_uso_em,
      'chamadas_30d', (select count(*) from public.api_registro r where r.chave_id = c.id and r.quando > now() - interval '30 days'))
    order by c.revogada_em nulls first, c.criado_em desc)
    from public.api_chaves c where c.escritorio_id = esc), '[]'::jsonb);
end $$;

create or replace function public.api_chave_revogar(p_id uuid, p_escritorio uuid default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.hiadv_escritorio_gerido(p_escritorio); eu text := lower(auth.jwt() ->> 'email'); c public.api_chaves;
begin
  if esc is null then return jsonb_build_object('ok', false, 'erro', 'Só o ADM do escritório revoga chaves.'); end if;
  update public.api_chaves set revogada_em = now(), revogada_por = coalesce(eu, 'fundador')
   where id = p_id and escritorio_id = esc and revogada_em is null returning * into c;
  if c.id is null then return jsonb_build_object('ok', false, 'erro', 'Chave não encontrada ou já revogada.'); end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'api', 'revogou chave de API', c.nome, esc);
  return jsonb_build_object('ok', true);
end $$;

-- Últimas chamadas (para a tela): sem IP, só o suficiente para o ADM ver o uso.
create or replace function public.api_registro_listar(p_escritorio uuid default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.hiadv_escritorio_gerido(p_escritorio);
begin
  if esc is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('quando', r.quando, 'metodo', r.metodo, 'caminho', r.caminho, 'status', r.status,
      'itens', r.itens, 'chave', (select c.nome from public.api_chaves c where c.id = r.chave_id)) order by r.quando desc)
    from (select * from public.api_registro where escritorio_id = esc order by quando desc limit 50) r), '[]'::jsonb);
end $$;

-- 6) Contexto da chave (só o servidor) ---------------------------------------------------------------------
-- Valida a chave, o plano, o escopo e o limite. Devolve {ok, status, erro} ou {ok, escritorio, chave, escopos, prefixo}.
create or replace function public.api_contexto(p_hash text, p_escopo text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare c public.api_chaves; m timestamptz := date_trunc('minute', now()); n_min int; n_dia int;
begin
  select * into c from public.api_chaves where hash = p_hash;
  if c.id is null or c.revogada_em is not null or (c.expira_em is not null and c.expira_em <= now()) then
    return jsonb_build_object('ok', false, 'status', 401, 'erro', 'Chave inválida, revogada ou vencida.'); end if;
  if not public.hiadv_pode_escritorio(c.escritorio_id, 'api') then
    return jsonb_build_object('ok', false, 'status', 403, 'erro', 'O plano do escritório não inclui a API.', 'escritorio', c.escritorio_id, 'chave', c.id); end if;
  if p_escopo is not null and not (p_escopo = any (c.escopos)) then
    return jsonb_build_object('ok', false, 'status', 403, 'erro', 'Falta o escopo ' || p_escopo || ' nesta chave.', 'escopo', p_escopo, 'escritorio', c.escritorio_id, 'chave', c.id); end if;
  insert into public.api_uso (escritorio_id, minuto, n) values (c.escritorio_id, m, 1)
    on conflict (escritorio_id, minuto) do update set n = public.api_uso.n + 1 returning n into n_min;
  select coalesce(sum(n), 0) into n_dia from public.api_uso where escritorio_id = c.escritorio_id and minuto > now() - interval '1 day';
  if n_min > 60 or n_dia > 10000 then
    return jsonb_build_object('ok', false, 'status', 429, 'erro', 'Limite de uso atingido.',
      'tentar_em', case when n_min > 60 then 60 - extract(second from now())::int else 3600 end, 'escritorio', c.escritorio_id, 'chave', c.id); end if;
  if c.ultimo_uso_em is null or c.ultimo_uso_em < now() - interval '1 minute' then
    update public.api_chaves set ultimo_uso_em = now() where id = c.id; end if;
  -- faxina de vez em quando (no minuto 0 de cada hora): contador de 2 dias e registro de 12 meses
  if extract(minute from now()) = 0 and n_min = 1 then
    delete from public.api_uso where minuto < now() - interval '2 days';
    delete from public.api_registro where id in (select id from public.api_registro where quando < now() - interval '12 months' limit 5000);
  end if;
  return jsonb_build_object('ok', true, 'escritorio', c.escritorio_id, 'chave', c.id, 'escopos', c.escopos, 'prefixo', c.prefixo);
end $$;

create or replace function public.api_registrar(p_escritorio uuid, p_chave uuid, p_metodo text, p_caminho text, p_status int, p_itens int, p_ip text)
returns void language sql security definer set search_path to 'public' as $$
  insert into public.api_registro (escritorio_id, chave_id, metodo, caminho, status, itens, ip)
  select p_escritorio, p_chave, left(coalesce(p_metodo, '?'), 8), left(coalesce(p_caminho, '?'), 200), p_status, p_itens, left(p_ip, 64)
  where p_escritorio is not null
$$;

-- 7) Leitura -----------------------------------------------------------------------------------------------
create or replace function public.api_cpf_mascarado(p text) returns text language sql immutable as $$
  select case when p is null or p = '' then null
              when length(regexp_replace(p, '\D', '', 'g')) = 11 then '***.' || substr(regexp_replace(p, '\D', '', 'g'), 4, 3) || '.***-**'
              else '***' end
$$;

-- p_recurso: casos | caso | clientes | prazos | tarefas | publicacoes | agenda | lancamentos
-- p: { limite (1..100, padrão 50), pagina (1..), id, cliente_id, caso_id, de, ate (YYYY-MM-DD), responsavel, status }
create or replace function public.api_ler(p_hash text, p_recurso text, p jsonb default '{}', p_ip text default null, p_caminho text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  escopo text := case p_recurso when 'casos' then 'casos:ler' when 'caso' then 'casos:ler' when 'clientes' then 'clientes:ler'
    when 'prazos' then 'prazos:ler' when 'tarefas' then 'tarefas:ler' when 'publicacoes' then 'publicacoes:ler'
    when 'agenda' then 'agenda:ler' when 'lancamentos' then 'financeiro:ler' end;
  ctx jsonb; esc uuid; sens boolean;
  lim int := least(greatest(coalesce((p ->> 'limite')::int, 50), 1), 100);
  pag int := greatest(coalesce((p ->> 'pagina')::int, 1), 1);
  ofs int; de date; ate date; d jsonb; n int; st int := 200;
begin
  if escopo is null then return jsonb_build_object('ok', false, 'status', 404, 'erro', 'Recurso desconhecido.'); end if;
  ctx := public.api_contexto(p_hash, escopo);
  if not (ctx ->> 'ok')::boolean then
    perform public.api_registrar((ctx ->> 'escritorio')::uuid, (ctx ->> 'chave')::uuid, 'GET', coalesce(p_caminho, p_recurso), (ctx ->> 'status')::int, null, p_ip);
    return ctx;
  end if;
  esc := (ctx ->> 'escritorio')::uuid;
  sens := 'dados_sensiveis' = any (array(select jsonb_array_elements_text(ctx -> 'escopos')));
  ofs := (pag - 1) * lim;
  begin
    de := nullif(p ->> 'de', '')::date; ate := nullif(p ->> 'ate', '')::date;
  exception when others then
    return jsonb_build_object('ok', false, 'status', 400, 'erro', 'Use datas no formato AAAA-MM-DD.');
  end;

  if p_recurso = 'casos' then
    select coalesce(jsonb_agg(x), '[]') into d from (
      select k.id, k.cliente_id, c.nome as cliente, k.via as area, k.produto, k.status, k.processo_id,
             (select pr.numero_cnj from public.processos pr where pr.id = k.processo_id and pr.escritorio_id = esc) as numero_cnj,
             k.criado_em
        from public.casos k join public.clientes c on c.id = k.cliente_id and c.escritorio_id = esc
       where k.escritorio_id = esc and k.arquivado_em is null
         and (p ->> 'cliente_id' is null or k.cliente_id::text = p ->> 'cliente_id')
         and (p ->> 'status' is null or k.status = p ->> 'status')
       order by k.criado_em desc, k.id limit lim offset ofs) x;

  elsif p_recurso = 'caso' then
    select jsonb_build_object('id', k.id, 'cliente_id', k.cliente_id, 'cliente', c.nome, 'area', k.via, 'produto', k.produto, 'status', k.status,
             'processo_id', k.processo_id, 'numero_cnj', (select pr.numero_cnj from public.processos pr where pr.id = k.processo_id and pr.escritorio_id = esc),
             'criado_em', k.criado_em,
             'campos', case when sens then to_jsonb(k) -> 'campos' end,
             'tarefas_abertas', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'titulo', t.titulo, 'prazo', t.prazo, 'prazo_fatal', t.prazo_fatal, 'responsavel', t.responsavel) order by coalesce(t.prazo_fatal, t.prazo) nulls last)
                 from public.tarefas t where t.escritorio_id = esc and t.caso_id = k.id and t.status = 'aberta' and t.arquivado_em is null), '[]'),
             'historico', coalesce((select jsonb_agg(jsonb_build_object('quando', h.em, 'evento', h.evento, 'de', h.de, 'para', h.para, 'detalhe', to_jsonb(h) ->> 'detalhe') order by h.em desc)
                 from (select * from public.casos_historico where caso_id = k.id order by em desc limit 50) h), '[]'))
      into d
      from public.casos k join public.clientes c on c.id = k.cliente_id and c.escritorio_id = esc
     where k.escritorio_id = esc and k.id::text = p ->> 'id' and k.arquivado_em is null;
    if d is null then st := 404; end if;

  elsif p_recurso = 'clientes' then
    select coalesce(jsonb_agg(x), '[]') into d from (
      select c.id, c.nome, c.telefone, to_jsonb(c) ->> 'email' as email,
             case when sens then to_jsonb(c) ->> 'cpf' else public.api_cpf_mascarado(to_jsonb(c) ->> 'cpf') end as cpf,
             c.criado_em
        from public.clientes c
       where c.escritorio_id = esc and c.arquivado_em is null
       order by c.nome, c.id limit lim offset ofs) x;

  elsif p_recurso = 'prazos' then
    select coalesce(jsonb_agg(x), '[]') into d from (
      select t.id, t.titulo, t.detalhe, t.prazo_fatal, t.prazo as prazo_interno, t.responsavel, t.caso_id, t.cliente_id, t.status
        from public.tarefas t
       where t.escritorio_id = esc and t.arquivado_em is null and t.prazo_fatal is not null
         and t.status = coalesce(p ->> 'status', 'aberta')
         and (de is null or t.prazo_fatal >= de) and (ate is null or t.prazo_fatal <= ate)
         and (p ->> 'responsavel' is null or lower(t.responsavel) = lower(p ->> 'responsavel'))
       order by t.prazo_fatal, t.id limit lim offset ofs) x;

  elsif p_recurso = 'tarefas' then
    select coalesce(jsonb_agg(x), '[]') into d from (
      select t.id, t.titulo, t.detalhe, t.status, t.prazo, t.prazo_fatal, t.responsavel, t.caso_id, t.cliente_id, t.origem, t.criado_em
        from public.tarefas t
       where t.escritorio_id = esc and t.arquivado_em is null
         and (p ->> 'status' is null or t.status = p ->> 'status')
         and (p ->> 'caso_id' is null or t.caso_id::text = p ->> 'caso_id')
         and (p ->> 'responsavel' is null or lower(t.responsavel) = lower(p ->> 'responsavel'))
       order by t.criado_em desc, t.id limit lim offset ofs) x;

  elsif p_recurso = 'publicacoes' then
    select coalesce(jsonb_agg(x), '[]') into d from (
      select m.id, m.processo_id, pr.numero_cnj, pr.cliente_id, m.data_hora as quando,
             regexp_replace(m.nome, '^Publica\S+ oficial: ', '') as titulo, left(m.complemento, 4000) as teor
        from public.movimentacoes m join public.processos pr on pr.id = m.processo_id
       where pr.escritorio_id = esc and m.nome like 'Publica%'
         and (de is null or m.data_hora >= de) and (ate is null or m.data_hora < ate + 1)
       order by m.data_hora desc, m.id limit lim offset ofs) x;

  elsif p_recurso = 'agenda' then
    select coalesce(jsonb_agg(x order by x.quando), '[]') into d from (
      select * from (
        select 'pericia' as tipo, a.id, a.data_hora as quando, to_jsonb(a) ->> 'tipo' as subtipo, to_jsonb(a) ->> 'local' as local,
               to_jsonb(a) ->> 'responsavel' as responsavel, to_jsonb(a) ->> 'status' as status, a.cliente_id, a.caso_id
          from public.pericias a where a.escritorio_id = esc
        union all
        select 'audiencia', a.id, a.data_hora, to_jsonb(a) ->> 'tipo', to_jsonb(a) ->> 'local', to_jsonb(a) ->> 'responsavel', to_jsonb(a) ->> 'status', a.cliente_id, a.caso_id
          from public.audiencias a where a.escritorio_id = esc
      ) u
      where u.quando >= coalesce(de, current_date) and (ate is null or u.quando < ate + 1)
      order by u.quando, u.id limit lim offset ofs) x;

  elsif p_recurso = 'lancamentos' then
    select coalesce(jsonb_agg(x), '[]') into d from (
      select l.id, l.titulo, l.valor, l.sentido, l.vencimento, l.pago_em
        from public.fin_lancamentos l
       where l.escritorio_id = esc
         and (de is null or l.vencimento >= de) and (ate is null or l.vencimento <= ate)
         and (p ->> 'status' is null or (p ->> 'status' = 'pago' and l.pago_em is not null) or (p ->> 'status' = 'aberto' and l.pago_em is null))
       order by l.vencimento desc nulls last, l.id limit lim offset ofs) x;
  end if;

  n := case when jsonb_typeof(d) = 'array' then jsonb_array_length(d) when d is null then 0 else 1 end;
  perform public.api_registrar(esc, (ctx ->> 'chave')::uuid, 'GET', coalesce(p_caminho, p_recurso), st, n, p_ip);
  if st = 404 then return jsonb_build_object('ok', false, 'status', 404, 'erro', 'Não encontrado.'); end if;
  return jsonb_build_object('ok', true, 'status', 200, 'dados', d,
    'pagina', case when p_recurso = 'caso' then null else pag end,
    'proxima', case when p_recurso <> 'caso' and n = lim then pag + 1 end);
end $$;

-- 8) Escrita: criar tarefa e anotar no caso --------------------------------------------------------------------
-- p_acao: tarefa_criar { titulo, detalhe?, caso_id?, cliente_id?, prazo?, prazo_fatal?, responsavel? }
--         caso_anotar  { caso_id, texto }
create or replace function public.api_escrever(p_hash text, p_acao text, p jsonb default '{}', p_ip text default null, p_caminho text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare ctx jsonb; esc uuid; quem text; k public.casos; v_cli uuid; v_resp text; v_id uuid; v_prazo date; v_fatal date;
  v_titulo text := left(btrim(coalesce(p ->> 'titulo', '')), 160); v_det text := nullif(left(btrim(coalesce(p ->> 'detalhe', '')), 2000), '');
  r jsonb;
begin
  if p_acao not in ('tarefa_criar', 'caso_anotar') then return jsonb_build_object('ok', false, 'status', 404, 'erro', 'Ação desconhecida.'); end if;
  ctx := public.api_contexto(p_hash, 'tarefas:escrever');
  if not (ctx ->> 'ok')::boolean then
    perform public.api_registrar((ctx ->> 'escritorio')::uuid, (ctx ->> 'chave')::uuid, 'POST', coalesce(p_caminho, p_acao), (ctx ->> 'status')::int, null, p_ip);
    return ctx;
  end if;
  esc := (ctx ->> 'escritorio')::uuid;
  quem := 'api:' || (ctx ->> 'prefixo');

  r := null;
  begin
    if nullif(p ->> 'caso_id', '') is not null then
      select * into k from public.casos where id = (p ->> 'caso_id')::uuid and escritorio_id = esc and arquivado_em is null;
      if k.id is null then r := jsonb_build_object('ok', false, 'status', 404, 'erro', 'Caso não encontrado.'); end if;
    end if;
    if r is null and p_acao = 'tarefa_criar' then
      if length(v_titulo) = 0 then r := jsonb_build_object('ok', false, 'status', 400, 'erro', 'Informe o título da tarefa.'); end if;
      v_cli := coalesce(k.cliente_id, nullif(p ->> 'cliente_id', '')::uuid);
      if r is null and v_cli is not null and not exists (select 1 from public.clientes where id = v_cli and escritorio_id = esc) then
        r := jsonb_build_object('ok', false, 'status', 404, 'erro', 'Cliente não encontrado.'); end if;
      v_prazo := nullif(p ->> 'prazo', '')::date; v_fatal := nullif(p ->> 'prazo_fatal', '')::date;
      if r is null and ((v_prazo is not null and v_prazo not between current_date - 1 and current_date + 1100)
                     or (v_fatal is not null and v_fatal not between current_date - 1 and current_date + 1100)) then
        r := jsonb_build_object('ok', false, 'status', 400, 'erro', 'Confira as datas do prazo.'); end if;
      if r is null and v_fatal is not null and v_prazo is not null and v_prazo > v_fatal then
        r := jsonb_build_object('ok', false, 'status', 400, 'erro', 'O prazo interno não pode passar do prazo fatal.'); end if;
      v_resp := nullif(lower(btrim(coalesce(p ->> 'responsavel', ''))), '');
      if r is null and v_resp is not null and not exists (select 1 from public.equipe e where e.escritorio_id = esc and lower(e.email) = v_resp and coalesce(e.ativo, true)) then
        r := jsonb_build_object('ok', false, 'status', 400, 'erro', 'O responsável precisa ser alguém da equipe do escritório.'); end if;
    end if;
    if r is null and p_acao = 'caso_anotar' then
      if k.id is null then r := jsonb_build_object('ok', false, 'status', 400, 'erro', 'Informe o caso.');
      elsif length(btrim(coalesce(p ->> 'texto', ''))) not between 1 and 2000 then r := jsonb_build_object('ok', false, 'status', 400, 'erro', 'A anotação vai de 1 a 2.000 caracteres.'); end if;
    end if;
  exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
    r := jsonb_build_object('ok', false, 'status', 400, 'erro', 'Confira os identificadores e as datas (AAAA-MM-DD).');
  end;
  if r is not null then
    perform public.api_registrar(esc, (ctx ->> 'chave')::uuid, 'POST', coalesce(p_caminho, p_acao), (r ->> 'status')::int, null, p_ip);
    return r;
  end if;

  if p_acao = 'tarefa_criar' then
    insert into public.tarefas (tipo, titulo, detalhe, cliente_id, processo_id, caso_id, responsavel, prazo, prazo_fatal, status, origem, criado_por, escritorio_id)
      values ('outro', v_titulo, v_det, v_cli, k.processo_id, k.id, v_resp, coalesce(v_prazo, v_fatal), v_fatal, 'aberta', 'equipe', quem, esc)
      returning id into v_id;
    if k.id is not null then
      begin perform public.caso_log(k.id, 'tarefa', 'criada pela API', null, left('Tarefa criada pela API: ' || v_titulo, 600));
      exception when others then null; end;
    end if;
    insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (quem, 'api', 'criou tarefa', v_id::text, esc);
  else
    perform public.caso_log(k.id, 'anotacao', 'API', null, left(btrim(p ->> 'texto'), 2000));
    insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (quem, 'api', 'anotou no caso', k.id::text, esc);
  end if;
  perform public.api_registrar(esc, (ctx ->> 'chave')::uuid, 'POST', coalesce(p_caminho, p_acao), 201, 1, p_ip);
  return jsonb_build_object('ok', true, 'status', 201, 'dados', jsonb_build_object('id', coalesce(v_id, k.id)));
end $$;

-- 9) Permissões -------------------------------------------------------------------------------------------
revoke all on function public.api_escopos_validos(), public.api_chave_criar(text, text[], int, uuid), public.api_chaves_listar(uuid),
  public.api_chave_revogar(uuid, uuid), public.api_registro_listar(uuid), public.api_contexto(text, text),
  public.api_registrar(uuid, uuid, text, text, int, int, text), public.api_cpf_mascarado(text),
  public.api_ler(text, text, jsonb, text, text), public.api_escrever(text, text, jsonb, text, text) from public, anon, authenticated;
-- ADM pelo app
grant execute on function public.api_escopos_validos(), public.api_chave_criar(text, text[], int, uuid), public.api_chaves_listar(uuid),
  public.api_chave_revogar(uuid, uuid), public.api_registro_listar(uuid) to authenticated;
-- Só a função "api" do servidor (service_role do ambiente) lê e escreve com a chave.
grant execute on function public.api_contexto(text, text), public.api_registrar(uuid, uuid, text, text, int, int, text), public.api_cpf_mascarado(text),
  public.api_ler(text, text, jsonb, text, text), public.api_escrever(text, text, jsonb, text, text) to service_role;

-- 10) Conferência ------------------------------------------------------------------------------------------
create or replace function public.hiadv73_conferir() returns table (item text, situacao text) language sql stable set search_path to 'public' as $$
  select 'tabelas', case when to_regclass('public.api_chaves') is not null and to_regclass('public.api_registro') is not null and to_regclass('public.api_uso') is not null then 'ok' else 'falta' end
  union all select 'rls', case when (select bool_and(relrowsecurity) from pg_class where oid in ('public.api_chaves'::regclass, 'public.api_registro'::regclass, 'public.api_uso'::regclass)) then 'ok' else 'falta' end
  union all select 'app sem acesso ao hash', case when not has_table_privilege('authenticated', 'public.api_chaves', 'select') then 'ok' else 'ERRO: authenticated lê api_chaves' end
  union all select 'leitura só no servidor', case when not has_function_privilege('authenticated', 'public.api_ler(text,text,jsonb,text,text)', 'execute')
                                                  and not has_function_privilege('anon', 'public.api_ler(text,text,jsonb,text,text)', 'execute') then 'ok' else 'ERRO: api_ler aberta' end
  union all select 'escrita só no servidor', case when not has_function_privilege('authenticated', 'public.api_escrever(text,text,jsonb,text,text)', 'execute') then 'ok' else 'ERRO: api_escrever aberta' end
  union all select 'recurso api no Sênior', case when exists (select 1 from public.plano_recursos where plano = 'senior' and recurso = 'api') then 'ok' else 'falta' end
$$;

-- REVERTER --------------------------------------------------------------------------------------------------
-- drop function if exists public.hiadv73_conferir();
-- drop function if exists public.api_escrever(text, text, jsonb, text, text);
-- drop function if exists public.api_ler(text, text, jsonb, text, text);
-- drop function if exists public.api_cpf_mascarado(text);
-- drop function if exists public.api_registrar(uuid, uuid, text, text, int, int, text);
-- drop function if exists public.api_contexto(text, text);
-- drop function if exists public.api_registro_listar(uuid);
-- drop function if exists public.api_chave_revogar(uuid, uuid);
-- drop function if exists public.api_chaves_listar(uuid);
-- drop function if exists public.api_chave_criar(text, text[], int, uuid);
-- drop function if exists public.api_escopos_validos();
-- drop table if exists public.api_uso; drop table if exists public.api_registro; drop table if exists public.api_chaves;
