-- HiAdv 28 (27/11/2026): auditoria B (clientes, casos, tarefas, horas). Rodar primeiro no projeto de TESTE.
-- Tudo é security definer, preso ao escritório de quem pede (public.meu_escritorio()) e só para a equipe (public.is_equipe()).
-- Nada é apagado: "excluir" tarefa e "arquivar" cliente/caso gravam arquivado_em; o Desfazer limpa a marca.
-- O app funciona antes deste SQL (cai no caminho antigo); depois dele ganha: código da pasta em campo próprio,
-- busca por CPF/telefone/código/sem acento, editar contato, arquivar com desfazer, excluir tarefa e editar horas numa operação só.
--
-- CONFERIR ANTES DE APLICAR (não tive acesso ao esquema):
--  * clientes, casos, tarefas e horas têm a coluna escritorio_id (a exportação hiadv22 já supõe isso);
--  * clientes tem cpf e email; horas tem email, cliente_id, descricao, dia, minutos;
--  * tarefas.status hoje aceita 'aberta' e 'feita' (o bloco abaixo inclui 'arquivada' sem perder os valores existentes).

-- 1) Colunas novas -----------------------------------------------------------------------------------------
alter table public.clientes add column if not exists codigo text;
alter table public.clientes add column if not exists arquivado_em timestamptz;
alter table public.clientes add column if not exists arquivado_por text;
alter table public.casos add column if not exists arquivado_em timestamptz;
alter table public.casos add column if not exists arquivado_por text;
alter table public.tarefas add column if not exists arquivado_em timestamptz;
alter table public.tarefas add column if not exists arquivado_por text;
alter table public.tarefas add column if not exists status_antes text;

create index if not exists clientes_codigo_idx on public.clientes (escritorio_id, codigo) where codigo is not null;
create index if not exists casos_arquivado_idx on public.casos (escritorio_id) where arquivado_em is not null;

-- tarefas.status passa a aceitar 'arquivada' (as listas já mostram só status = 'aberta').
do $$
declare c record; vals text;
begin
  for c in select conname from pg_constraint where conrelid = 'public.tarefas'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%status%' loop
    execute format('alter table public.tarefas drop constraint %I', c.conname);
  end loop;
  select string_agg(quote_literal(s), ',') into vals from (
    select distinct status as s from public.tarefas where status is not null
    union select unnest(array['aberta', 'feita', 'arquivada'])) x;
  execute format('alter table public.tarefas add constraint tarefas_status_check check (status in (%s))', vals);
end $$;

-- 2) Busca sem acento ---------------------------------------------------------------------------------------
create or replace function public.hiadv_sem_acento(t text) returns text language sql immutable parallel safe as $$
  select lower(translate(coalesce(t, ''),
    'áàâãäåÁÀÂÃÄÅéèêëÉÈÊËíìîïÍÌÎÏóòôõöÓÒÔÕÖúùûüÚÙÛÜçÇñÑ',
    'aaaaaaaaaaaaeeeeeeeeiiiiiiiioooooooooouuuuuuuuccnn'))
$$;

-- Até 100 clientes não arquivados. Cada palavra precisa casar com o nome (sem acento), o código, o CPF, o telefone ou o e-mail.
-- Termo só de números (com pontos, traços, parênteses) compara só dígitos com código, CPF e telefone.
create or replace function public.hiadv_clientes_buscar(p_termo text)
returns json language plpgsql stable security definer set search_path = public as $$
declare esc uuid := public.meu_escritorio(); t text := public.hiadv_sem_acento(btrim(coalesce(p_termo, ''))); dig text; r json;
begin
  if esc is null or not public.is_equipe() then return '[]'::json; end if;
  if length(t) > 120 then t := left(t, 120); end if;
  dig := regexp_replace(t, '\D', '', 'g');
  select coalesce(json_agg(x order by x.nome), '[]'::json) into r from (
    select c.id, c.nome, c.telefone, c.origem, c.criado_em, c.codigo, c.cpf, c.email,
      (select count(*) from public.casos k where k.cliente_id = c.id and k.arquivado_em is null) as casos,
      (select count(*) from public.processos p where p.cliente_id = c.id) as processos
    from public.clientes c
    where c.escritorio_id = esc and c.arquivado_em is null
      and (
        length(t) < 2
        or (length(dig) >= 3 and t ~ '^[0-9 ().+/-]+$' and (
              coalesce(c.codigo, '') like '%' || dig || '%'
           or regexp_replace(coalesce(c.cpf, ''), '\D', '', 'g') like '%' || dig || '%'
           or regexp_replace(coalesce(c.telefone, ''), '\D', '', 'g') like '%' || dig || '%'
           or ('55' || regexp_replace(coalesce(c.telefone, ''), '\D', '', 'g')) like '%' || dig || '%'))
        or (not (t ~ '^[0-9 ().+/-]+$') and not exists (
              select 1 from unnest(string_to_array(t, ' ')) p(w)
              where w <> '' and position(w in public.hiadv_sem_acento(c.nome || ' ' || coalesce(c.codigo, '') || ' ' || coalesce(c.email, ''))) = 0))
      )
    order by c.nome limit 100) x;
  return r;
end $$;

-- 3) Cliente: código, editar contato, arquivar ---------------------------------------------------------------
create or replace function public.hiadv_cliente_codigo(p_id uuid, p_codigo text)
returns json language plpgsql security definer set search_path = public as $$
declare esc uuid := public.meu_escritorio(); cod text := nullif(btrim(coalesce(p_codigo, '')), '');
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if cod is not null and cod !~ '^[[:alnum:]./-]{1,20}$' then return json_build_object('ok', false, 'erro', 'Código da pasta: até 20 letras ou números, sem espaço.'); end if;
  update public.clientes set codigo = cod where id = p_id and escritorio_id = esc;
  if not found then return json_build_object('ok', false, 'erro', 'Cliente não encontrado.'); end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.hiadv_cliente_editar(p_id uuid, p jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare
  esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email');
  v_nome text := regexp_replace(btrim(coalesce(p ->> 'nome', '')), '\s+', ' ', 'g');
  v_cod text := nullif(btrim(coalesce(p ->> 'codigo', '')), '');
  v_cpf text := nullif(regexp_replace(coalesce(p ->> 'cpf', ''), '\D', '', 'g'), '');
  v_tel text := nullif(regexp_replace(coalesce(p ->> 'telefone', ''), '\D', '', 'g'), '');
  v_mail text := nullif(lower(btrim(coalesce(p ->> 'email', ''))), '');
  outro text;
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if length(v_nome) < 2 or length(v_nome) > 160 then return json_build_object('ok', false, 'erro', 'Informe o nome (até 160 letras).'); end if;
  if v_cod is not null and v_cod !~ '^[[:alnum:]./-]{1,20}$' then return json_build_object('ok', false, 'erro', 'Código da pasta: até 20 letras ou números, sem espaço.'); end if;
  if v_tel is not null and length(v_tel) >= 12 and left(v_tel, 2) = '55' then v_tel := substr(v_tel, 3); end if;
  if v_tel is not null and v_tel !~ '^\d{10,11}$' then return json_build_object('ok', false, 'erro', 'Telefone precisa de DDD e número.'); end if;
  if v_cpf is not null and v_cpf !~ '^\d{11}$' then return json_build_object('ok', false, 'erro', 'CPF inválido.'); end if;
  if v_mail is not null and v_mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return json_build_object('ok', false, 'erro', 'E-mail inválido.'); end if;
  if v_cpf is not null then
    select nome into outro from public.clientes where escritorio_id = esc and id <> p_id and regexp_replace(coalesce(cpf, ''), '\D', '', 'g') = v_cpf limit 1;
    if outro is not null then return json_build_object('ok', false, 'erro', 'Este CPF já é de outro cliente (' || outro || ').'); end if;
  end if;
  update public.clientes set nome = v_nome, codigo = v_cod, cpf = v_cpf, telefone = v_tel, email = v_mail where id = p_id and escritorio_id = esc;
  if not found then return json_build_object('ok', false, 'erro', 'Cliente não encontrado.'); end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'cliente', 'editou o contato', p_id::text, esc);
  return json_build_object('ok', true);
end $$;

create or replace function public.hiadv_cliente_arquivar(p_id uuid, p_desfazer boolean default false)
returns json language plpgsql security definer set search_path = public as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email');
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  -- Quem pode arquivar: gestor sempre; equipe conforme a matriz de acessos (hiadv26), se existir.
  if not public.hiadv_sou_gestor() and to_regprocedure('public.hiadv_pode(text,text)') is not null then
    if not public.hiadv_pode('clientes', 'excluir') then return json_build_object('ok', false, 'erro', 'Sem permissão para arquivar clientes.'); end if;
  end if;
  update public.clientes set arquivado_em = case when p_desfazer then null else now() end, arquivado_por = case when p_desfazer then null else eu end
   where id = p_id and escritorio_id = esc;
  if not found then return json_build_object('ok', false, 'erro', 'Cliente não encontrado.'); end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'cliente', case when p_desfazer then 'desarquivou' else 'arquivou' end, p_id::text, esc);
  return json_build_object('ok', true);
end $$;

-- 4) Caso: arquivar ----------------------------------------------------------------------------------------
create or replace function public.hiadv_caso_arquivar(p_id uuid, p_desfazer boolean default false)
returns json language plpgsql security definer set search_path = public as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email');
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if not public.hiadv_sou_gestor() and to_regprocedure('public.hiadv_pode(text,text)') is not null then
    if not public.hiadv_pode('casos', 'excluir') then return json_build_object('ok', false, 'erro', 'Sem permissão para arquivar casos.'); end if;
  end if;
  update public.casos set arquivado_em = case when p_desfazer then null else now() end, arquivado_por = case when p_desfazer then null else eu end
   where id = p_id and escritorio_id = esc;
  if not found then return json_build_object('ok', false, 'erro', 'Caso não encontrado.'); end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'caso', case when p_desfazer then 'desarquivou' else 'arquivou' end, p_id::text, esc);
  return json_build_object('ok', true);
end $$;

-- casos_quadro continua igual; o app tira do quadro os ids com arquivado_em (consulta à parte).
-- Se preferir filtrar no servidor, acrescente "and c.arquivado_em is null" no where de casos_quadro.

-- 5) Tarefa: excluir (arquivar) com desfazer ---------------------------------------------------------------
create or replace function public.hiadv_tarefa_arquivar(p_id uuid, p_desfazer boolean default false)
returns json language plpgsql security definer set search_path = public as $$
declare t public.tarefas; esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email');
begin
  select * into t from public.tarefas where id = p_id and escritorio_id = esc;
  if t.id is null or not public.posso_ver_tarefa(t.responsavel, t.tipo) then return json_build_object('ok', false, 'erro', 'Tarefa não encontrada.'); end if;
  if not public.hiadv_sou_gestor() and to_regprocedure('public.hiadv_pode(text,text)') is not null then
    if not public.hiadv_pode('tarefas', 'excluir') then return json_build_object('ok', false, 'erro', 'Sem permissão para excluir tarefas.'); end if;
  end if;
  if p_desfazer then
    if t.arquivado_em is null then return json_build_object('ok', true); end if;
    update public.tarefas set status = coalesce(status_antes, 'aberta'), status_antes = null, arquivado_em = null, arquivado_por = null where id = p_id;
  else
    if t.arquivado_em is not null then return json_build_object('ok', true); end if;
    update public.tarefas set status_antes = status, status = 'arquivada', arquivado_em = now(), arquivado_por = eu where id = p_id;
  end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'tarefa', case when p_desfazer then 'restaurou' else 'excluiu (arquivou)' end, p_id::text, esc);
  return json_build_object('ok', true);
end $$;

-- tarefa_editar (hiadv24) passa a conferir o escritório da tarefa e do responsável.
create or replace function public.tarefa_editar(p_id uuid, p_titulo text, p_detalhe text, p_prazo date, p_responsavel text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare t public.tarefas; r text; esc uuid := public.meu_escritorio();
begin
  select * into t from public.tarefas where id = p_id and escritorio_id = esc;
  if t.id is null or not public.posso_ver_tarefa(t.responsavel, t.tipo) then raise exception 'Tarefa não encontrada.'; end if;
  if length(btrim(coalesce(p_titulo, ''))) < 2 then raise exception 'Escreva o que precisa ser feito.'; end if;
  if length(p_titulo) > 200 then raise exception 'O título passou de 200 caracteres.'; end if;
  if length(coalesce(p_detalhe, '')) > 2000 then raise exception 'O detalhe passou de 2000 caracteres.'; end if;
  r := nullif(lower(btrim(coalesce(p_responsavel, ''))), '');
  if r is not null and not exists (select 1 from public.equipe e where lower(e.email) = r and e.escritorio_id = esc) then raise exception 'Responsável não encontrado na equipe.'; end if;
  update public.tarefas set titulo = btrim(p_titulo), detalhe = nullif(btrim(coalesce(p_detalhe, '')), ''), prazo = p_prazo, responsavel = r where id = p_id;
  return json_build_object('ok', true);
end $$;

-- 6) Horas: editar numa operação só ------------------------------------------------------------------------
create or replace function public.hiadv_horas_editar(p_id uuid, p jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email');
  v_min int := nullif(p ->> 'minutos', '')::int; v_dia date := nullif(p ->> 'dia', '')::date; v_desc text := nullif(btrim(coalesce(p ->> 'descricao', '')), '');
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if v_min is null or v_min < 1 or v_min > 1440 then return json_build_object('ok', false, 'erro', 'Informe de 1 minuto a 24 horas.'); end if;
  if v_dia is null or v_dia > (now() at time zone 'America/Sao_Paulo')::date then return json_build_object('ok', false, 'erro', 'Informe um dia até hoje.'); end if;
  if length(coalesce(v_desc, '')) > 300 then return json_build_object('ok', false, 'erro', 'Descrição com mais de 300 letras.'); end if;
  -- Só quem lançou corrige (igual ao remover).
  update public.horas set minutos = v_min, dia = v_dia, descricao = v_desc where id = p_id and escritorio_id = esc and lower(email) = eu;
  if not found then return json_build_object('ok', false, 'erro', 'Registro não encontrado (só quem lançou pode corrigir).'); end if;
  return json_build_object('ok', true);
end $$;

-- 7) Duplicados: devolver também telefone, CPF, código e data, para decidir (se duplicidades_listar existir).
-- Ajuste manual: em duplicidades_listar, troque json_build_object('id', a.id, 'nome', a.nome) por
--   json_build_object('id', a.id, 'nome', a.nome, 'telefone', a.telefone, 'cpf', a.cpf, 'codigo', a.codigo, 'criado_em', a.criado_em)
-- (o mesmo para b) e acrescente "and a.arquivado_em is null and b.arquivado_em is null".

-- 8) Permissões --------------------------------------------------------------------------------------------
revoke all on function public.hiadv_sem_acento(text) from public, anon;
revoke all on function public.hiadv_clientes_buscar(text) from public, anon;
revoke all on function public.hiadv_cliente_codigo(uuid, text) from public, anon;
revoke all on function public.hiadv_cliente_editar(uuid, jsonb) from public, anon;
revoke all on function public.hiadv_cliente_arquivar(uuid, boolean) from public, anon;
revoke all on function public.hiadv_caso_arquivar(uuid, boolean) from public, anon;
revoke all on function public.hiadv_tarefa_arquivar(uuid, boolean) from public, anon;
revoke all on function public.tarefa_editar(uuid, text, text, date, text) from public, anon;
revoke all on function public.hiadv_horas_editar(uuid, jsonb) from public, anon;
grant execute on function public.hiadv_sem_acento(text) to authenticated;
grant execute on function public.hiadv_clientes_buscar(text) to authenticated;
grant execute on function public.hiadv_cliente_codigo(uuid, text) to authenticated;
grant execute on function public.hiadv_cliente_editar(uuid, jsonb) to authenticated;
grant execute on function public.hiadv_cliente_arquivar(uuid, boolean) to authenticated;
grant execute on function public.hiadv_caso_arquivar(uuid, boolean) to authenticated;
grant execute on function public.hiadv_tarefa_arquivar(uuid, boolean) to authenticated;
grant execute on function public.tarefa_editar(uuid, text, text, date, text) to authenticated;
grant execute on function public.hiadv_horas_editar(uuid, jsonb) to authenticated;
