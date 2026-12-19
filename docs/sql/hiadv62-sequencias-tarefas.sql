-- HiAdv 62 (18/12/2026): sequências de tarefas (modelo de várias tarefas aplicado de uma vez na ficha do caso).
-- APLICAR PRIMEIRO NO PROJETO DE TESTE. Produção só com autorização dos gestores.
-- Depende de: hiadv51 (tarefas.caso_id, tarefas.tipo_id, tarefa_tipos, tarefa_tipos_lista, caso_log), meu_escritorio(), is_equipe(), hiadv_pode(text,text).
-- Não apaga nada; só acrescenta uma coluna, uma tabela e funções.
--
-- 1) tarefas.prioridade: 'alta' | 'normal' | 'baixa' (null = normal, como era antes).
-- 2) tarefa_sequencias: o modelo do escritório. Cada passo tem tipo de tarefa, título, responsável, prioridade e prazo
--    relativo em dias à "data de referência" (negativo = antes; ex.: 10 dias antes da perícia). Fim de semana:
--    passo "antes" volta para a sexta, passo "depois" vai para a segunda (feriados ficam com a conferência de sempre).
-- 3) tarefa_sequencias_lista: na primeira vez, cria três modelos padrão (Perícia, Exigência do INSS, Petição inicial).
-- 4) tarefa_sequencia_salvar: cria/edita/desativa um modelo (só quem edita as configurações).
-- 5) caso_aplicar_sequencia: cria as tarefas no caso, já ligadas a ele, ao processo e ao cliente.
--    O app mostra a prévia e a pessoa confirma; o que chega aqui é a lista já conferida (passos desmarcados não vêm).
--    A chave sequencia:<caso>:<modelo>:<data>:<n do passo no modelo> impede tarefa repetida se a mesma sequência for aplicada duas vezes
--    com a mesma data de referência. Fica no histórico do caso e na auditoria.

begin;

-- 1) Prioridade da tarefa -------------------------------------------------------------------------------
alter table public.tarefas add column if not exists prioridade text check (prioridade is null or prioridade in ('alta', 'normal', 'baixa'));

-- 2) Modelos ----------------------------------------------------------------------------------------------
create table if not exists public.tarefa_sequencias (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null,
  nome text not null check (char_length(btrim(nome)) between 2 and 60),
  referencia text not null default 'Início' check (char_length(btrim(referencia)) between 2 and 40),
  passos jsonb not null default '[]'::jsonb check (jsonb_typeof(passos) = 'array'),
  ativo boolean not null default true,
  ordem int not null default 100,
  criado_em timestamptz not null default now()
);
create unique index if not exists tarefa_sequencias_nome_uq on public.tarefa_sequencias (escritorio_id, lower(btrim(nome)));
alter table public.tarefa_sequencias enable row level security;
drop policy if exists tarefa_sequencias_ler on public.tarefa_sequencias;
create policy tarefa_sequencias_ler on public.tarefa_sequencias for select to authenticated using (escritorio_id = public.meu_escritorio());
revoke insert, update, delete on public.tarefa_sequencias from anon, authenticated;

-- Dia útil a partir do prazo relativo: antes volta para a sexta, depois vai para a segunda.
create or replace function public.hiadv_seq_dia(p_base date, p_dias int) returns date
language sql immutable as $$
  select case
    when extract(isodow from p_base + p_dias)::int = 6 then p_base + p_dias + case when p_dias < 0 then -1 else 2 end
    when extract(isodow from p_base + p_dias)::int = 7 then p_base + p_dias + case when p_dias < 0 then -2 else 1 end
    else p_base + p_dias end
$$;

-- Confere e normaliza a lista de passos. Devolve null se algo estiver errado (o erro vai em p_erro).
create or replace function public.hiadv_seq_passos(p jsonb, p_esc uuid, out passos jsonb, out erro text)
language plpgsql stable security definer set search_path to 'public' as $$
declare x jsonb; n int := 0; v_tipo uuid; v_tit text; v_dias int; v_pri text; v_resp text; v_det text; v_prazo date;
begin
  passos := '[]'::jsonb;
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) = 0 then erro := 'Coloque pelo menos uma tarefa no workflow.'; passos := null; return; end if;
  if jsonb_array_length(p) > 30 then erro := 'Um workflow vai até 30 tarefas.'; passos := null; return; end if;
  for x in select * from jsonb_array_elements(p) loop
    n := n + 1;
    v_tipo := nullif(x ->> 'tipo_id', '')::uuid;
    if v_tipo is not null and not exists (select 1 from public.tarefa_tipos where id = v_tipo and escritorio_id = p_esc) then
      erro := 'Tarefa ' || n || ': tipo de tarefa não encontrado.'; passos := null; return; end if;
    v_tit := nullif(btrim(coalesce(x ->> 'titulo', '')), '');
    if v_tit is null and v_tipo is null then erro := 'Tarefa ' || n || ': escolha o tipo ou escreva o que fazer.'; passos := null; return; end if;
    if v_tit is not null and char_length(v_tit) > 120 then erro := 'Tarefa ' || n || ': o título passa de 120 letras.'; passos := null; return; end if;
    begin v_dias := coalesce(nullif(x ->> 'dias', '')::int, 0); exception when others then v_dias := null; end;
    if v_dias is null or v_dias not between -365 and 365 then erro := 'Tarefa ' || n || ': o prazo vai de 365 dias antes a 365 dias depois.'; passos := null; return; end if;
    v_pri := coalesce(nullif(x ->> 'prioridade', ''), 'normal');
    if v_pri not in ('alta', 'normal', 'baixa') then erro := 'Tarefa ' || n || ': prioridade inválida.'; passos := null; return; end if;
    v_resp := nullif(lower(btrim(coalesce(x ->> 'responsavel', ''))), '');
    if v_resp is not null and not exists (select 1 from public.equipe e where lower(e.email) = v_resp and e.escritorio_id = p_esc) then
      erro := 'Tarefa ' || n || ': o responsável precisa ser da equipe.'; passos := null; return; end if;
    v_det := nullif(left(coalesce(x ->> 'detalhe', ''), 2000), '');
    -- só na aplicação: data trocada na prévia
    begin v_prazo := nullif(x ->> 'prazo', '')::date; exception when others then erro := 'Tarefa ' || n || ': confira a data.'; passos := null; return; end;
    passos := passos || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('prazo', v_prazo, 'n', case when (x ->> 'n') ~ '^[0-9]{1,2}$' then (x ->> 'n')::int end)) || jsonb_build_object('tipo_id', v_tipo, 'titulo', v_tit, 'dias', v_dias, 'prioridade', v_pri, 'responsavel', v_resp, 'detalhe', v_det));
  end loop;
end $$;

-- 3) Lista do escritório; na primeira vez, cria os modelos padrão --------------------------------------
create or replace function public.tarefa_sequencias_lista() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio();
  t_conf uuid; t_docs uuid; t_prot uuid; t_pericia uuid; t_ligar uuid; t_calc uuid;
begin
  if not public.is_equipe() or esc is null then raise exception 'Sem acesso.'; end if;
  if not exists (select 1 from public.tarefa_sequencias where escritorio_id = esc) then
    perform public.tarefa_tipos_lista(); -- garante os tipos padrão
    select id into t_conf from public.tarefa_tipos where escritorio_id = esc and lower(nome) = 'conferir';
    select id into t_docs from public.tarefa_tipos where escritorio_id = esc and lower(nome) = 'pedir documentos';
    select id into t_prot from public.tarefa_tipos where escritorio_id = esc and lower(nome) = 'protocolar';
    select id into t_pericia from public.tarefa_tipos where escritorio_id = esc and lower(nome) = 'preparar perícia';
    select id into t_ligar from public.tarefa_tipos where escritorio_id = esc and lower(nome) = 'ligar para o cliente';
    select id into t_calc from public.tarefa_tipos where escritorio_id = esc and lower(nome) = 'cálculo';
    insert into public.tarefa_sequencias (escritorio_id, nome, referencia, ordem, passos) values
      (esc, 'Perícia', 'Data da perícia', 10, jsonb_build_array(
        jsonb_build_object('tipo_id', t_ligar, 'titulo', 'Avisar o cliente da perícia', 'dias', -10, 'prioridade', 'alta', 'detalhe', 'Data, hora, local e o que levar.'),
        jsonb_build_object('tipo_id', t_docs, 'titulo', 'Pedir laudos e exames atualizados', 'dias', -10, 'prioridade', 'alta'),
        jsonb_build_object('tipo_id', t_pericia, 'titulo', null, 'dias', -5, 'prioridade', 'alta'),
        jsonb_build_object('tipo_id', t_ligar, 'titulo', 'Confirmar presença na perícia', 'dias', -1, 'prioridade', 'normal'),
        jsonb_build_object('tipo_id', t_conf, 'titulo', 'Conferir como foi a perícia', 'dias', 1, 'prioridade', 'normal'),
        jsonb_build_object('tipo_id', t_conf, 'titulo', 'Conferir se o laudo foi juntado', 'dias', 20, 'prioridade', 'normal'))),
      (esc, 'Exigência do INSS', 'Ciência da exigência', 20, jsonb_build_array(
        jsonb_build_object('tipo_id', t_conf, 'titulo', 'Ler a exigência e listar o que o INSS pediu', 'dias', 0, 'prioridade', 'alta', 'detalhe', 'Confira o prazo na carta de exigência.'),
        jsonb_build_object('tipo_id', t_docs, 'titulo', 'Pedir ao cliente os documentos da exigência', 'dias', 1, 'prioridade', 'alta'),
        jsonb_build_object('tipo_id', t_ligar, 'titulo', 'Cobrar os documentos que faltam', 'dias', 7, 'prioridade', 'normal'),
        jsonb_build_object('tipo_id', t_prot, 'titulo', 'Cumprir a exigência no Meu INSS', 'dias', 20, 'prioridade', 'alta'),
        jsonb_build_object('tipo_id', t_conf, 'titulo', 'Conferir se a exigência foi baixada', 'dias', 25, 'prioridade', 'normal'))),
      (esc, 'Petição inicial', 'Início', 30, jsonb_build_array(
        jsonb_build_object('tipo_id', t_docs, 'titulo', 'Pedir os documentos da inicial', 'dias', 0, 'prioridade', 'alta'),
        jsonb_build_object('tipo_id', t_conf, 'titulo', 'Conferir CNIS e documentos', 'dias', 2, 'prioridade', 'normal'),
        jsonb_build_object('tipo_id', t_calc, 'titulo', 'Calcular o valor da causa', 'dias', 5, 'prioridade', 'normal'),
        jsonb_build_object('tipo_id', null, 'titulo', 'Redigir a petição inicial', 'dias', 7, 'prioridade', 'alta'),
        jsonb_build_object('tipo_id', t_conf, 'titulo', 'Revisar a petição inicial', 'dias', 9, 'prioridade', 'normal'),
        jsonb_build_object('tipo_id', t_prot, 'titulo', 'Protocolar a petição inicial', 'dias', 10, 'prioridade', 'alta')))
    on conflict do nothing;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.nome, 'referencia', s.referencia, 'passos', s.passos,
            'ativo', s.ativo, 'ordem', s.ordem) order by s.ordem, lower(s.nome))
    from public.tarefa_sequencias s where s.escritorio_id = esc), '[]'::jsonb);
end $$;

-- 4) Cria (sem id) ou altera um modelo ------------------------------------------------------------------
create or replace function public.tarefa_sequencia_salvar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); v_id uuid := nullif(p ->> 'id', '')::uuid; v_nome text := btrim(coalesce(p ->> 'nome', ''));
  v_ref text := coalesce(nullif(btrim(coalesce(p ->> 'referencia', '')), ''), 'Início'); v record;
begin
  if not public.is_equipe() or not public.hiadv_pode('configuracoes', 'editar') then
    return jsonb_build_object('ok', false, 'erro', 'Só quem edita as configurações do escritório mexe nos workflows.');
  end if;
  if char_length(v_nome) not between 2 and 60 then return jsonb_build_object('ok', false, 'erro', 'Dê um nome de 2 a 60 letras ao workflow.'); end if;
  if char_length(v_ref) not between 2 and 40 then return jsonb_build_object('ok', false, 'erro', 'A data de referência vai de 2 a 40 letras.'); end if;
  if exists (select 1 from public.tarefa_sequencias where escritorio_id = esc and lower(btrim(nome)) = lower(v_nome) and id is distinct from v_id) then
    return jsonb_build_object('ok', false, 'erro', 'Já existe um workflow com esse nome.');
  end if;
  select * into v from public.hiadv_seq_passos(p -> 'passos', esc);
  if v.erro is not null then return jsonb_build_object('ok', false, 'erro', v.erro); end if;
  v.passos := (select jsonb_agg(e - 'prazo' - 'n' order by o) from jsonb_array_elements(v.passos) with ordinality as a(e, o)); -- o modelo guarda só o prazo relativo
  if v_id is null then
    insert into public.tarefa_sequencias (escritorio_id, nome, referencia, passos, ordem)
    values (esc, v_nome, v_ref, v.passos, coalesce((select max(ordem) + 10 from public.tarefa_sequencias where escritorio_id = esc), 10))
    returning id into v_id;
  else
    update public.tarefa_sequencias set nome = v_nome, referencia = v_ref, passos = v.passos, ativo = coalesce((p ->> 'ativo')::boolean, ativo)
     where id = v_id and escritorio_id = esc;
    if not found then return jsonb_build_object('ok', false, 'erro', 'Workflow não encontrado.'); end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- 5) Aplica a sequência no caso -------------------------------------------------------------------------
-- p_passos: a lista conferida na prévia (mesmo formato dos passos, mais 'prazo' quando a data foi trocada). Cada passo vira uma tarefa aberta.
create or replace function public.caso_aplicar_sequencia(p_caso uuid, p_sequencia uuid, p_data_base date, p_passos jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); c public.casos; s public.tarefa_sequencias;
  v record; x jsonb; n int := 0; criadas int := 0; v_tipo public.tarefa_tipos; v_cliente text; v_tit text; v_resp text; v_det text; k int;
begin
  if not public.is_equipe() or esc is null or not public.hiadv_pode('tarefas', 'criar') then
    return jsonb_build_object('ok', false, 'erro', 'Sem acesso para criar tarefas. Peça ao administrador do escritório.');
  end if;
  select * into c from public.casos where id = p_caso and escritorio_id = esc and arquivado_em is null;
  if c.id is null then return jsonb_build_object('ok', false, 'erro', 'Caso não encontrado.'); end if;
  select * into s from public.tarefa_sequencias where id = p_sequencia and escritorio_id = esc;
  if s.id is null then return jsonb_build_object('ok', false, 'erro', 'Workflow não encontrado.'); end if;
  if p_data_base is null or p_data_base < (now() at time zone 'America/Sao_Paulo')::date - 365 or p_data_base > (now() at time zone 'America/Sao_Paulo')::date + 1095 then
    return jsonb_build_object('ok', false, 'erro', 'Confira a data de referência.');
  end if;
  select * into v from public.hiadv_seq_passos(p_passos, esc);
  if v.erro is not null then return jsonb_build_object('ok', false, 'erro', v.erro); end if;
  select cl.nome into v_cliente from public.clientes cl where cl.id = c.cliente_id;

  for x in select * from jsonb_array_elements(v.passos) loop
    n := n + 1;
    v_tipo := null;
    if x ->> 'tipo_id' is not null then select * into v_tipo from public.tarefa_tipos where id = (x ->> 'tipo_id')::uuid; end if;
    v_tit := coalesce(x ->> 'titulo', v_tipo.nome);
    v_tit := left(case when nullif(btrim(coalesce(v_cliente, '')), '') is null then v_tit else v_tit || ' · ' || btrim(v_cliente) end, 200);
    v_resp := coalesce(x ->> 'responsavel', v_tipo.responsavel, eu);
    v_det := left(concat_ws(E'\n', coalesce(x ->> 'detalhe', v_tipo.modelo), 'Workflow: ' || s.nome || ' (' || s.referencia || ' ' || to_char(p_data_base, 'DD/MM/YYYY') || ').'), 2000);
    insert into public.tarefas (tipo, titulo, detalhe, processo_id, cliente_id, caso_id, tipo_id, prioridade, responsavel, prazo, origem, chave, escritorio_id)
    values ('outro', v_tit, v_det, c.processo_id, c.cliente_id, c.id, v_tipo.id, x ->> 'prioridade', v_resp,
            coalesce((x ->> 'prazo')::date, public.hiadv_seq_dia(p_data_base, (x ->> 'dias')::int)), 'auto',
            'sequencia:' || c.id || ':' || s.id || ':' || to_char(p_data_base, 'YYYY-MM-DD') || ':' || coalesce(x ->> 'n', n::text), esc)
    on conflict (chave) do nothing;
    get diagnostics k = row_count;
    criadas := criadas + k;
  end loop;

  begin
    perform public.caso_log(c.id, 'tarefa', 'workflow', null, left('Workflow "' || s.nome || '" aplicado (' || s.referencia || ' ' || to_char(p_data_base, 'DD/MM/YYYY') || '): '
      || criadas || ' tarefa(s) criada(s)' || case when criadas < n then ', ' || (n - criadas) || ' já existia(m)' else '' end || '.', 600));
  exception when others then null;
  end;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'tarefas', 'aplicou workflow ' || s.nome, c.id::text, esc);
  return jsonb_build_object('ok', true, 'criadas', criadas, 'repetidas', n - criadas);
end $$;

revoke all on function public.hiadv_seq_dia(date, int), public.hiadv_seq_passos(jsonb, uuid), public.tarefa_sequencias_lista(),
  public.tarefa_sequencia_salvar(jsonb), public.caso_aplicar_sequencia(uuid, uuid, date, jsonb) from public, anon;
grant execute on function public.tarefa_sequencias_lista(), public.tarefa_sequencia_salvar(jsonb), public.caso_aplicar_sequencia(uuid, uuid, date, jsonb) to authenticated;

commit;

-- Conferência depois de rodar (só leitura):
-- select nome, referencia, jsonb_array_length(passos) from public.tarefa_sequencias order by escritorio_id, ordem;
-- select titulo, prazo, prioridade, caso_id from public.tarefas where chave like 'sequencia:%' limit 20;
