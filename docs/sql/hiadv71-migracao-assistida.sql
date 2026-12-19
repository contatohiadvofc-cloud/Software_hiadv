-- HiAdv 71 (18/12/2026): migração assistida. Clientes, casos e prazos vindos de planilha ou do sistema anterior.
-- Rodar primeiro no projeto de TESTE (lanhi-teste), com dados fictícios. Não apaga nada.
--
-- O que entra:
-- 1) hiadv_importacoes: cada importação gravada vira um lote, com os ids do que ela criou.
-- 2) hiadv_migracao_importar(tipo, itens, simular): só o gestor. Até 1.000 linhas por vez.
--    Com simular = true faz tudo de verdade dentro de um bloco que é desfeito no fim: o resultado da conferência
--    é exatamente o que a gravação faria, e nada fica no banco.
--    Usa as funções que o app já usa (hiadv_cliente_criar, hiadv_cliente_codigo, hiadv_caso_criar, tarefa_criar),
--    então as mesmas regras de validação, etapas iniciais e gatilhos (hiadv51 liga a tarefa ao caso) valem aqui.
--    Já existente não duplica: cliente com o mesmo CPF; caso do mesmo cliente com o mesmo processo
--    (ou, sem processo, da mesma área e benefício e ainda aberto); prazo do mesmo processo/caso com o mesmo prazo fatal e o mesmo título.
-- 3) hiadv_migracao_lotes(): as 20 últimas importações do escritório.
-- 4) hiadv_migracao_desfazer(lote): até 7 dias depois, só o que aquele lote criou. Nada é apagado:
--    clientes e casos são arquivados, tarefas vão para "arquivada" (com o Desfazer de sempre) e
--    o processo criado pela importação fica inativo. Tudo fica na auditoria.
--
-- CONFERIR ANTES DE APLICAR (não tive acesso ao esquema completo):
--  * processos aceita insert só com escritorio_id, cliente_id, numero_cnj (só números) e ativo;
--  * tarefa_criar(p_titulo, p_responsavel, p_prazo, p_detalhe, p_processo) devolve o id (json com "id" ou uuid);
--  * hiadv_caso_criar(p_cliente, p_area, p_produto, p_relato, p_responsavel) devolve json com ok/id/erro;
--  * hiadv_cliente_criar(p jsonb) devolve json com ok/id/ja/erro;
--  * casos tem as colunas area, produto, cliente_id e processo_id; tarefas tem prazo_fatal, tipo e caso_id (hiadv30 e hiadv51).

begin;

-- 1) Lotes ---------------------------------------------------------------------------------------------
create table if not exists public.hiadv_importacoes (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null,
  tipo text not null check (tipo in ('clientes', 'casos', 'prazos')),
  quem text,
  criado_em timestamptz not null default now(),
  linhas int not null default 0,
  criados jsonb not null default '{}'::jsonb,
  desfeito_em timestamptz,
  desfeito_por text
);
create index if not exists hiadv_importacoes_esc_idx on public.hiadv_importacoes (escritorio_id, criado_em desc);
alter table public.hiadv_importacoes enable row level security;
-- Sem política: só as funções abaixo (security definer, presas ao escritório de quem pede) leem e gravam.
revoke all on public.hiadv_importacoes from anon, authenticated;

-- id devolvido por uma função do app, venha ele como json {"id": ...}, como texto ou como uuid.
create or replace function public.hiadv_id_de(p jsonb) returns uuid language sql immutable as $$
  select nullif(coalesce(p ->> 'id', case when jsonb_typeof(p) = 'string' then p #>> '{}' end), '')::uuid
$$;

-- Junta o que uma linha criou à lista do lote (só depois que a linha deu certo).
create or replace function public.hiadv_juntar_criados(a jsonb, b jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(k, coalesce(a -> k, '[]'::jsonb) || coalesce(b -> k, '[]'::jsonb)), '{}'::jsonb)
    from unnest(array['clientes', 'casos', 'processos', 'tarefas']) k
$$;

-- Cliente do escritório pelo CPF, pelo código da pasta ou pelo nome (só quando um único cliente tem aquele nome).
create or replace function public.hiadv_migracao_cliente(p_esc uuid, p_cpf text, p_codigo text, p_nome text)
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_cpf text := nullif(regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g'), '');
  v_cod text := nullif(btrim(coalesce(p_codigo, '')), '');
  v_nome text := nullif(public.hiadv_sem_acento(regexp_replace(btrim(coalesce(p_nome, '')), '\s+', ' ', 'g')), '');
  v uuid; n int;
begin
  if v_cpf is not null then
    select c.id into v from public.clientes c
     where c.escritorio_id = p_esc and c.arquivado_em is null and lpad(regexp_replace(coalesce(c.cpf, ''), '\D', '', 'g'), 11, '0') = lpad(v_cpf, 11, '0') limit 1;
    if v is not null then return json_build_object('id', v); end if;
  end if;
  if v_cod is not null then
    select c.id into v from public.clientes c where c.escritorio_id = p_esc and c.arquivado_em is null and c.codigo = v_cod limit 1;
    if v is not null then return json_build_object('id', v); end if;
  end if;
  if v_nome is not null then
    select count(*), (array_agg(c.id))[1] into n, v from public.clientes c
     where c.escritorio_id = p_esc and c.arquivado_em is null and public.hiadv_sem_acento(regexp_replace(btrim(c.nome), '\s+', ' ', 'g')) = v_nome;
    if n = 1 then return json_build_object('id', v); end if;
    if n > 1 then return json_build_object('erro', 'Há ' || n || ' clientes com este nome. Use o CPF ou o código da pasta.'); end if;
  end if;
  return json_build_object('erro', 'Cliente não encontrado. Importe os clientes primeiro.');
end $$;

-- 2) Importar ------------------------------------------------------------------------------------------
create or replace function public.hiadv_migracao_importar(p_tipo text, p_itens jsonb, p_simular boolean default true)
returns json language plpgsql security definer set search_path = public as $$
declare
  esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email');
  it jsonb; n_linha int; v_nome text; res text; mot text;
  linhas jsonb := '[]'::jsonb; novos int := 0; ja int := 0; erros int := 0;
  criados jsonb := jsonb_build_object('clientes', '[]'::jsonb, 'casos', '[]'::jsonb, 'processos', '[]'::jsonb, 'tarefas', '[]'::jsonb);
  vistos text[] := '{}'; chave text;
  pend jsonb; r jsonb; v_cli uuid; v_caso uuid; v_proc uuid; v_tar uuid; v_lote uuid; v_dono uuid;
  v_cpf text; v_cnj text; v_fatal date; v_interno date; v_titulo text;
  tem_cliente_id boolean := exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tarefas' and column_name = 'cliente_id');
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if not public.hiadv_sou_gestor() then return json_build_object('ok', false, 'erro', 'Só o gestor do escritório importa dados.'); end if;
  if p_tipo not in ('clientes', 'casos', 'prazos') then return json_build_object('ok', false, 'erro', 'Tipo de importação desconhecido.'); end if;
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then return json_build_object('ok', false, 'erro', 'A planilha está vazia.'); end if;
  if jsonb_array_length(p_itens) > 1000 then return json_build_object('ok', false, 'erro', 'Importe em partes de até 1.000 linhas.'); end if;

  begin -- bloco da simulação: no fim, com simular = true, tudo o que foi gravado aqui dentro é desfeito
    for it in select * from jsonb_array_elements(p_itens) loop
      n_linha := coalesce(nullif(it ->> 'linha', '')::int, 0);
      v_nome := left(coalesce(nullif(btrim(it ->> 'nome'), ''), nullif(btrim(it ->> 'titulo'), ''), ''), 120);
      res := 'novo'; mot := null; pend := '{}'::jsonb;
      begin -- cada linha no seu bloco: um erro numa linha não desfaz as outras
        if nullif(it ->> 'erro', '') is not null then
          res := 'erro'; mot := left(it ->> 'erro', 200);

        elsif p_tipo = 'clientes' then
          v_cpf := nullif(regexp_replace(coalesce(it ->> 'cpf', ''), '\D', '', 'g'), '');
          chave := 'nome:' || public.hiadv_sem_acento(regexp_replace(btrim(coalesce(it ->> 'nome', '')), '\s+', ' ', 'g'));
          if v_cpf is not null and lpad(v_cpf, 11, '0') = any (vistos) then res := 'erro'; mot := 'CPF repetido na planilha.';
          elsif v_cpf is null and chave = any (vistos) then res := 'erro'; mot := 'Nome repetido na planilha sem CPF: informe o CPF para separar.';
          else
            vistos := vistos || chave;
            if v_cpf is not null then vistos := vistos || lpad(v_cpf, 11, '0'); end if;
            r := to_jsonb(public.hiadv_cliente_criar(jsonb_build_object('nome', it ->> 'nome', 'cpf', it ->> 'cpf', 'telefone', it ->> 'telefone', 'email', it ->> 'email')));
            if (r ->> 'ok') = 'false' then res := 'erro'; mot := left(coalesce(r ->> 'erro', 'Não foi possível cadastrar.'), 200);
            elsif (r ->> 'ja') = 'true' then res := 'ja';
            else
              v_cli := public.hiadv_id_de(r);
              pend := jsonb_build_object('clientes', jsonb_build_array(v_cli));
              if nullif(btrim(it ->> 'codigo'), '') is not null then
                r := to_jsonb(public.hiadv_cliente_codigo(v_cli, it ->> 'codigo'));
                if (r ->> 'ok') = 'false' then raise exception '%', r ->> 'erro'; end if;
              end if;
            end if;
          end if;

        elsif p_tipo = 'casos' then
          r := to_jsonb(public.hiadv_migracao_cliente(esc, it ->> 'cpf', it ->> 'codigo', it ->> 'nome'));
          if r ? 'erro' then res := 'erro'; mot := r ->> 'erro';
          else
            v_cli := (r ->> 'id')::uuid;
            select nome into v_nome from public.clientes where id = v_cli;
            v_cnj := nullif(regexp_replace(coalesce(it ->> 'processo', ''), '\D', '', 'g'), '');
            v_proc := null; v_dono := null;
            if v_cnj is not null then
              select p.id, p.cliente_id into v_proc, v_dono from public.processos p where p.escritorio_id = esc and p.numero_cnj = v_cnj limit 1;
            end if;
            chave := v_cli::text || '|' || coalesce(v_cnj, (it ->> 'area') || '|' || coalesce(it ->> 'produto', ''));
            if v_dono is not null and v_dono <> v_cli then res := 'erro'; mot := 'Este processo já é de outro cliente.';
            elsif chave = any (vistos) then res := 'erro'; mot := 'Caso repetido na planilha.';
            elsif (v_proc is not null and exists (select 1 from public.casos c where c.escritorio_id = esc and c.processo_id = v_proc and c.cliente_id = v_cli and c.arquivado_em is null))
               or (v_cnj is null and exists (select 1 from public.casos c where c.escritorio_id = esc and c.cliente_id = v_cli and c.arquivado_em is null
                     and c.area = (it ->> 'area') and coalesce(c.produto, '') = coalesce(nullif(it ->> 'produto', ''), coalesce(c.produto, ''))
                     and c.processo_id is null)) then
              res := 'ja';
            else
              vistos := vistos || chave;
              r := to_jsonb(public.hiadv_caso_criar(v_cli, it ->> 'area', nullif(it ->> 'produto', ''), nullif(btrim(it ->> 'relato'), ''), nullif(it ->> 'responsavel', '')));
              if (r ->> 'ok') = 'false' then res := 'erro'; mot := left(coalesce(r ->> 'erro', 'Não foi possível abrir o caso.'), 200);
              else
                v_caso := public.hiadv_id_de(r);
                pend := jsonb_build_object('casos', jsonb_build_array(v_caso));
                if v_cnj is not null then
                  if v_proc is null then
                    insert into public.processos (escritorio_id, cliente_id, numero_cnj, ativo) values (esc, v_cli, v_cnj, true) returning id into v_proc;
                    pend := pend || jsonb_build_object('processos', jsonb_build_array(v_proc));
                  end if;
                  update public.casos set processo_id = v_proc where id = v_caso and escritorio_id = esc;
                end if;
              end if;
            end if;
          end if;

        else -- prazos
          v_cnj := nullif(regexp_replace(coalesce(it ->> 'processo', ''), '\D', '', 'g'), '');
          v_proc := null; v_cli := null; v_caso := null;
          v_fatal := nullif(it ->> 'fatal', '')::date; v_interno := nullif(it ->> 'interno', '')::date;
          v_titulo := left(btrim(coalesce(it ->> 'titulo', '')), 200);
          if v_cnj is not null then
            select p.id, p.cliente_id into v_proc, v_cli from public.processos p where p.escritorio_id = esc and p.numero_cnj = v_cnj limit 1;
            if v_proc is null then res := 'erro'; mot := 'Processo não encontrado. Importe os casos com o número do processo primeiro.'; end if;
          else
            r := to_jsonb(public.hiadv_migracao_cliente(esc, it ->> 'cpf', it ->> 'codigo', it ->> 'nome'));
            if r ? 'erro' then res := 'erro'; mot := r ->> 'erro'; else v_cli := (r ->> 'id')::uuid; end if;
          end if;
          if res = 'novo' then
            if v_cli is not null then select nome into v_nome from public.clientes where id = v_cli; end if;
            v_caso := case when v_proc is not null then public.hiadv_caso_unico_processo(v_proc, esc) else public.hiadv_caso_unico_cliente(v_cli, esc) end;
            chave := coalesce(v_proc::text, v_cli::text) || '|' || v_fatal::text || '|' || lower(v_titulo);
            if v_fatal is null then res := 'erro'; mot := 'Informe o prazo fatal.';
            elsif chave = any (vistos) then res := 'erro'; mot := 'Prazo repetido na planilha.';
            elsif exists (select 1 from public.tarefas t where t.escritorio_id = esc and t.status = 'aberta' and t.prazo_fatal = v_fatal
                            and lower(btrim(t.titulo)) = lower(v_titulo)
                            and ((v_proc is not null and t.processo_id = v_proc) or (v_proc is null and v_caso is not null and t.caso_id = v_caso))) then
              res := 'ja';
            else
              vistos := vistos || chave;
              r := to_jsonb(public.tarefa_criar(v_titulo, nullif(it ->> 'responsavel', ''), coalesce(v_interno, v_fatal), nullif(btrim(it ->> 'detalhe'), ''), v_proc));
              v_tar := public.hiadv_id_de(r);
              if v_tar is null then raise exception 'Não foi possível criar o prazo.'; end if;
              update public.tarefas set prazo_fatal = v_fatal, prazo = coalesce(v_interno, v_fatal), tipo = 'prazo',
                     caso_id = coalesce(caso_id, v_caso)
               where id = v_tar and escritorio_id = esc;
              if tem_cliente_id and v_cli is not null then
                execute 'update public.tarefas set cliente_id = coalesce(cliente_id, $1) where id = $2' using v_cli, v_tar;
              end if;
              pend := jsonb_build_object('tarefas', jsonb_build_array(v_tar));
              if v_fatal < current_date then mot := 'Prazo fatal já passou: confira.'; end if;
            end if;
          end if;
        end if;
        if res = 'novo' then criados := public.hiadv_juntar_criados(criados, pend); end if;
      exception when others then
        res := 'erro'; mot := left(regexp_replace(sqlerrm, '\s+', ' ', 'g'), 200);
      end;
      if res = 'novo' then novos := novos + 1; elsif res = 'ja' then ja := ja + 1; else erros := erros + 1; end if;
      linhas := linhas || jsonb_build_object('linha', n_linha, 'nome', coalesce(v_nome, ''), 'resultado', res, 'motivo', mot);
    end loop;

    if p_simular then raise exception using errcode = 'P0001', message = 'hiadv_simulacao'; end if;
  exception when raise_exception then
    if sqlerrm <> 'hiadv_simulacao' then raise; end if;
  end;

  if not p_simular and novos > 0 then
    insert into public.hiadv_importacoes (escritorio_id, tipo, quem, linhas, criados) values (esc, p_tipo, eu, jsonb_array_length(p_itens), criados) returning id into v_lote;
    insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
    values (eu, 'migracao', 'importou ' || novos || ' ' || case p_tipo when 'clientes' then 'cliente(s)' when 'casos' then 'caso(s)' else 'prazo(s)' end || ' da planilha', v_lote::text, esc);
  end if;
  return json_build_object('ok', true, 'simulado', p_simular, 'novos', novos, 'existentes', ja, 'erros', erros, 'linhas', linhas, 'lote', v_lote);
end $$;

-- 3) Lotes do escritório -------------------------------------------------------------------------------
create or replace function public.hiadv_migracao_lotes()
returns json language plpgsql stable security definer set search_path = public as $$
declare esc uuid := public.meu_escritorio();
begin
  if esc is null or not public.hiadv_sou_gestor() then return '[]'::json; end if;
  return coalesce((select json_agg(x order by x.criado_em desc) from (
    select l.id, l.tipo, l.quem, l.criado_em, l.desfeito_em,
      (select count(*) from jsonb_array_elements(l.criados -> l.tipo_chave)) as criados,
      (l.desfeito_em is null and l.criado_em > now() - interval '7 days') as pode_desfazer
      from (select *, case tipo when 'prazos' then 'tarefas' else tipo end as tipo_chave from public.hiadv_importacoes where escritorio_id = esc order by criado_em desc limit 20) l
  ) x), '[]'::json);
end $$;

-- 4) Desfazer um lote ----------------------------------------------------------------------------------
create or replace function public.hiadv_migracao_desfazer(p_lote uuid)
returns json language plpgsql security definer set search_path = public as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); l public.hiadv_importacoes; n_cli int; n_caso int; n_proc int; n_tar int;
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if not public.hiadv_sou_gestor() then return json_build_object('ok', false, 'erro', 'Só o gestor desfaz uma importação.'); end if;
  select * into l from public.hiadv_importacoes where id = p_lote and escritorio_id = esc for update;
  if l.id is null then return json_build_object('ok', false, 'erro', 'Importação não encontrada.'); end if;
  if l.desfeito_em is not null then return json_build_object('ok', false, 'erro', 'Esta importação já foi desfeita.'); end if;
  if l.criado_em < now() - interval '7 days' then return json_build_object('ok', false, 'erro', 'Passaram 7 dias: arquive um por um, se precisar.'); end if;

  update public.tarefas set status_antes = status, status = 'arquivada', arquivado_em = now(), arquivado_por = eu
   where escritorio_id = esc and arquivado_em is null and id in (select (x #>> '{}')::uuid from jsonb_array_elements(coalesce(l.criados -> 'tarefas', '[]')) x);
  get diagnostics n_tar = row_count;
  update public.casos set arquivado_em = now(), arquivado_por = eu
   where escritorio_id = esc and arquivado_em is null and id in (select (x #>> '{}')::uuid from jsonb_array_elements(coalesce(l.criados -> 'casos', '[]')) x);
  get diagnostics n_caso = row_count;
  update public.processos set ativo = false
   where escritorio_id = esc and id in (select (x #>> '{}')::uuid from jsonb_array_elements(coalesce(l.criados -> 'processos', '[]')) x);
  get diagnostics n_proc = row_count;
  update public.clientes set arquivado_em = now(), arquivado_por = eu
   where escritorio_id = esc and arquivado_em is null and id in (select (x #>> '{}')::uuid from jsonb_array_elements(coalesce(l.criados -> 'clientes', '[]')) x);
  get diagnostics n_cli = row_count;

  update public.hiadv_importacoes set desfeito_em = now(), desfeito_por = eu where id = l.id;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (eu, 'migracao', 'desfez a importação: ' || n_cli || ' cliente(s), ' || n_caso || ' caso(s) e ' || n_tar || ' prazo(s) arquivados', l.id::text, esc);
  return json_build_object('ok', true, 'clientes', n_cli, 'casos', n_caso, 'processos', n_proc, 'tarefas', n_tar);
end $$;

revoke all on function public.hiadv_migracao_cliente(uuid, text, text, text) from anon, authenticated;
revoke all on function public.hiadv_migracao_importar(text, jsonb, boolean) from anon;
revoke all on function public.hiadv_migracao_lotes() from anon;
revoke all on function public.hiadv_migracao_desfazer(uuid) from anon;
grant execute on function public.hiadv_migracao_importar(text, jsonb, boolean) to authenticated;
grant execute on function public.hiadv_migracao_lotes() to authenticated;
grant execute on function public.hiadv_migracao_desfazer(uuid) to authenticated;

commit;

-- Teste rápido no lanhi-teste (logado como gestor de um escritório de teste, com dados fictícios):
--   select public.hiadv_migracao_importar('clientes', '[{"linha":"2","nome":"Maria Fictícia","cpf":"52998224725"}]', true);
--   -- deve dizer novos = 1 e nada deve aparecer em clientes; com false, aparece e hiadv_migracao_lotes() mostra o lote.
