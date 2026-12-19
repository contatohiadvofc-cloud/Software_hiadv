-- HiAdv 80 (19/12/2026): motor de automação "Quando, Se, Então" (sem IA).
-- Decisões do Felipe (18/12, 21h30): o motor é a prioridade e a IA entra só no que ele não resolve;
-- a ação "mover etapa" está liberada (igual a arrastar o cartão); automações sem limite em todos os planos.
--
-- Como funciona:
--  1) Gatilhos do banco gravam cada acontecimento numa fila única (automacao_eventos): caso criado, caso mudou
--     de etapa, campo do caso mudou, responsável trocado, tarefa criada ou feita, perícia ou audiência marcada,
--     publicação recebida, andamento do INSS, honorário pago, contato do funil mudou de etapa. Os gatilhos nunca
--     travam quem gravou: qualquer erro aqui é engolido.
--  2) Gatilhos de tempo (caso parado, prazo fatal perto, perícia ou audiência chegando, honorário vencido) são
--     procurados pela própria rotina, no máximo a cada 10 minutos.
--  3) A rotina (hiadv80_processar) casa cada evento com as regras LIGADAS do escritório, confere as condições
--     ("todas" ou "qualquer uma") e roda as ações em ordem. "Esperar" guarda a execução e retoma depois.
--     Uma ação do motor pode gerar evento novo e disparar outra regra (cascata) até 5 níveis; a mesma regra não
--     roda duas vezes no mesmo evento (chave única) nem no mesmo caso dentro de 1 minuto.
--  4) Roda pelo pg_cron (a cada minuto, se o projeto tiver pg_cron) e também quando alguém da equipe abre o app
--     (no máximo 1 vez por minuto por escritório), como a galeria.
--
-- Segurança (CLAUDE.md, regra 4): toda regra nasce pausada; ligar exige ser gestor, simular (últimos 30 dias,
-- sem gravar) com a mesma definição nas últimas 24 horas e confirmar; mudar a definição de uma regra ligada a
-- pausa de novo. Cada execução fica registrada (automacao_execucoes) e ligar/pausar/apagar vai para a auditoria.
-- Mensagem ao cliente: só como rascunho numa tarefa para revisar e enviar. Nada sai do sistema sozinho.
-- As regras são só dados (JSON validado contra o catálogo abaixo): nada aqui vira código executável.
--
-- Depende de: hiadv26 (hiadv_pode), hiadv37 (caso_log), hiadv51 (caso_id em tarefas/perícias/audiências/honorários),
-- hiadv62 (tarefa_sequencias, hiadv_seq_dia), hiadv72 (hiadv_auto_uteis, hiadv_auto_pessoa, galeria).
-- Aplicar primeiro no TESTE; no OFICIAL só com autorização.
begin;

-- 0) Galeria: sem limite em nenhum plano (decisão de 18/12, 21h30).
create or replace function public.hiadv_automacoes_limite()
returns int language sql stable security definer set search_path to 'public' as $$ select null::int $$;

-- 1) Tabelas ---------------------------------------------------------------------------------------------------
create table if not exists public.automacao_regras (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 2 and 80),
  area text,                                    -- null = todas as áreas
  gatilho jsonb not null,
  condicoes jsonb not null default '{"modo":"todas","itens":[]}'::jsonb,
  acoes jsonb not null check (jsonb_typeof(acoes) = 'array'),
  ativo boolean not null default false,
  rodizio_pos int not null default 0,
  simulada_em timestamptz, simulada_assinatura text, simulada_total int,
  ligada_em timestamptz, ligada_por text, pausada_em timestamptz, pausada_por text,
  rodou_em timestamptz, execucoes_total int not null default 0, ultimo_erro text, ultimo_erro_em timestamptz,
  criado_em timestamptz not null default now(), criado_por text,
  atualizado_em timestamptz not null default now(), atualizado_por text
);
create index if not exists automacao_regras_esc on public.automacao_regras (escritorio_id, ativo);
alter table public.automacao_regras enable row level security;
drop policy if exists automacao_regras_ler on public.automacao_regras;
create policy automacao_regras_ler on public.automacao_regras for select to authenticated
  using (escritorio_id = public.meu_escritorio() and public.is_equipe());
revoke insert, update, delete on public.automacao_regras from anon, authenticated;

create table if not exists public.automacao_eventos (
  id bigserial primary key,
  escritorio_id uuid not null,
  tipo text not null,
  caso_id uuid,
  alvo_id uuid,
  dados jsonb not null default '{}'::jsonb,
  regra_origem uuid,
  profundidade int not null default 0,
  criado_em timestamptz not null default now(),
  processado_em timestamptz
);
create index if not exists automacao_eventos_fila on public.automacao_eventos (escritorio_id, id) where processado_em is null;
create index if not exists automacao_eventos_hist on public.automacao_eventos (escritorio_id, tipo, criado_em);
alter table public.automacao_eventos enable row level security;
revoke all on public.automacao_eventos from anon, authenticated;

create table if not exists public.automacao_execucoes (
  id bigserial primary key,
  escritorio_id uuid not null,
  regra_id uuid not null references public.automacao_regras(id) on delete cascade,
  evento_id bigint,
  caso_id uuid,
  chave text not null unique,
  situacao text not null default 'rodando' check (situacao in ('rodando', 'esperando', 'feito', 'pulou', 'erro')),
  passo int not null default 0,
  retomar_em timestamptz,
  contexto jsonb not null default '{}'::jsonb,
  log jsonb not null default '[]'::jsonb,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists automacao_execucoes_regra on public.automacao_execucoes (regra_id, criado_em desc);
create index if not exists automacao_execucoes_espera on public.automacao_execucoes (retomar_em) where situacao = 'esperando';
alter table public.automacao_execucoes enable row level security;
drop policy if exists automacao_execucoes_ler on public.automacao_execucoes;
create policy automacao_execucoes_ler on public.automacao_execucoes for select to authenticated
  using (escritorio_id = public.meu_escritorio() and public.is_equipe());
revoke insert, update, delete on public.automacao_execucoes from anon, authenticated;

create table if not exists public.automacao_motor_estado (
  escritorio_id uuid primary key,
  rodou_em timestamptz,
  varreu_tempo_em timestamptz
);
alter table public.automacao_motor_estado enable row level security;
revoke all on public.automacao_motor_estado from anon, authenticated;

-- 2) Catálogo: o que o construtor oferece. A tela lê o mesmo catálogo (src/data/motor.ts). -------------------
--    gatilho.tipo e seus ajustes; tempo = procurado pela rotina, sem evento.
create or replace function public.hiadv80_gatilhos() returns jsonb language sql immutable as $$ select '{
  "caso_criado":        {"tempo": false, "ajustes": []},
  "caso_etapa":         {"tempo": false, "ajustes": ["para", "de"]},
  "caso_campo":         {"tempo": false, "ajustes": ["chave"]},
  "caso_responsavel":   {"tempo": false, "ajustes": []},
  "caso_parado":        {"tempo": true,  "ajustes": ["dias"]},
  "tarefa_criada":      {"tempo": false, "ajustes": ["tipo_id"]},
  "tarefa_feita":       {"tempo": false, "ajustes": ["tipo_id"]},
  "prazo_fatal_perto":  {"tempo": true,  "ajustes": ["dias"]},
  "pericia_marcada":    {"tempo": false, "ajustes": []},
  "audiencia_marcada":  {"tempo": false, "ajustes": []},
  "compromisso_perto":  {"tempo": true,  "ajustes": ["qual", "dias"]},
  "publicacao_recebida":{"tempo": false, "ajustes": ["contem"]},
  "inss_andamento":     {"tempo": false, "ajustes": ["inss_tipo", "contem"]},
  "honorario_pago":     {"tempo": false, "ajustes": []},
  "honorario_vencido":  {"tempo": true,  "ajustes": ["dias"]},
  "lead_etapa":         {"tempo": false, "ajustes": ["para"]}
}'::jsonb $$;

create or replace function public.hiadv80_acoes() returns text[] language sql immutable as $$
  select array['criar_tarefa', 'aplicar_workflow', 'mover_etapa', 'trocar_responsavel', 'preencher_campo', 'nota', 'avisar', 'mensagem_cliente', 'esperar'] $$;

-- Campos que as condições podem ler (o resto é "campo.<chave>" dos campos da área ou "evento.<nome>").
create or replace function public.hiadv80_campos_fixos() returns text[] language sql immutable as $$
  select array['caso.area', 'caso.etapa', 'caso.produto', 'caso.responsavel', 'caso.dias_na_etapa', 'caso.tem_processo',
               'evento.de', 'evento.para', 'evento.texto', 'evento.tipo_id', 'evento.inss_tipo', 'evento.chave', 'evento.valor'] $$;

-- 3) Validação da regra contra o catálogo. Devolve a regra normalizada ou o erro. --------------------------------
create or replace function public.hiadv80_validar(p_esc uuid, p jsonb, out regra jsonb, out erro text)
language plpgsql stable security definer set search_path to 'public' as $$
declare v_nome text; v_area text; g jsonb; v_tipo text; v_cat jsonb; c jsonb; a jsonb; v_itens jsonb := '[]'::jsonb; v_acoes jsonb := '[]'::jsonb;
        v_modo text; v_campo text; v_op text; n int := 0; k text; v_n int; v_t text; v_tem_esperar boolean := false;
begin
  if p is null or jsonb_typeof(p) <> 'object' then erro := 'Regra vazia.'; return; end if;
  v_nome := btrim(coalesce(p ->> 'nome', ''));
  if char_length(v_nome) not between 2 and 80 then erro := 'Dê um nome de 2 a 80 letras.'; return; end if;
  v_area := nullif(btrim(coalesce(p ->> 'area', '')), '');
  if v_area is not null and not exists (select 1 from public.escritorio_areas ea where ea.escritorio_id = p_esc and ea.area = v_area and ea.ativa) then
    erro := 'Escolha uma área ligada no escritório.'; return; end if;

  -- Quando
  g := p -> 'gatilho';
  v_tipo := g ->> 'tipo';
  v_cat := public.hiadv80_gatilhos() -> v_tipo;
  if v_cat is null then erro := 'Escolha o que dispara a automação.'; return; end if;
  for k in select jsonb_object_keys(g) loop
    if k <> 'tipo' and not (v_cat -> 'ajustes') ? k then erro := 'Ajuste "' || k || '" não existe neste gatilho.'; return; end if;
  end loop;
  if (v_cat -> 'ajustes') ? 'dias' then
    begin v_n := (g ->> 'dias')::int; exception when others then v_n := null; end;
    if v_n is null or v_n not between 0 and 365 then erro := 'Os dias do gatilho vão de 0 a 365.'; return; end if;
  end if;
  if v_tipo in ('caso_etapa') then
    -- sem "para" nem "de": qualquer mudança de etapa vale
    for k in select unnest(array['para', 'de']) loop
      v_t := nullif(g ->> k, '');
      if v_t is not null and not exists (select 1 from public.fluxo_status s join public.escritorio_areas ea on ea.area = s.area and ea.escritorio_id = p_esc and ea.ativa
                                          where s.status = v_t and (v_area is null or s.area = v_area)) then
        erro := 'A etapa "' || v_t || '" não existe ' || case when v_area is null then 'nas áreas do escritório.' else 'nesta área.' end; return;
      end if;
    end loop;
  end if;
  if v_tipo = 'caso_campo' and nullif(g ->> 'chave', '') is null then erro := 'Escolha qual campo do caso.'; return; end if;
  if v_tipo = 'compromisso_perto' and coalesce(g ->> 'qual', '') not in ('pericia', 'audiencia') then erro := 'Escolha perícia ou audiência.'; return; end if;
  if v_tipo in ('tarefa_criada', 'tarefa_feita') and nullif(g ->> 'tipo_id', '') is not null
     and not exists (select 1 from public.tarefa_tipos tt where tt.id::text = g ->> 'tipo_id' and tt.escritorio_id = p_esc) then
    erro := 'Tipo de tarefa não encontrado.'; return; end if;
  if v_tipo = 'inss_andamento' and nullif(g ->> 'inss_tipo', '') is not null
     and g ->> 'inss_tipo' not in ('situacao', 'comentario', 'exigencia', 'decisao', 'agendamento') then erro := 'Tipo de andamento do INSS inválido.'; return; end if;
  if char_length(coalesce(g ->> 'contem', '')) > 120 then erro := 'O texto procurado vai até 120 letras.'; return; end if;

  -- Se
  v_modo := coalesce(p -> 'condicoes' ->> 'modo', 'todas');
  if v_modo not in ('todas', 'qualquer') then erro := 'As condições são "todas" ou "qualquer uma".'; return; end if;
  if jsonb_typeof(coalesce(p -> 'condicoes' -> 'itens', '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p -> 'condicoes' -> 'itens', '[]'::jsonb)) > 10 then
    erro := 'Até 10 condições por automação.'; return; end if;
  for c in select * from jsonb_array_elements(coalesce(p -> 'condicoes' -> 'itens', '[]'::jsonb)) loop
    v_campo := c ->> 'campo'; v_op := c ->> 'op';
    if v_campo is null or not (v_campo = any (public.hiadv80_campos_fixos()) or v_campo ~ '^campo\.[a-z0-9_]{1,40}$') then
      erro := 'Condição com campo desconhecido.'; return; end if;
    if v_op is null or v_op not in ('igual', 'diferente', 'contem', 'nao_contem', 'vazio', 'preenchido', 'maior', 'menor') then
      erro := 'Condição com comparação desconhecida.'; return; end if;
    if v_op in ('maior', 'menor') and (c ->> 'valor') !~ '^-?[0-9]{1,9}([.,][0-9]{1,4})?$' then erro := 'Maior e menor pedem um número.'; return; end if;
    if char_length(coalesce(c ->> 'valor', '')) > 200 then erro := 'O valor da condição vai até 200 letras.'; return; end if;
    v_itens := v_itens || jsonb_build_array(jsonb_build_object('campo', v_campo, 'op', v_op, 'valor', case when v_op in ('vazio', 'preenchido') then null else coalesce(c ->> 'valor', '') end));
  end loop;

  -- Então
  if jsonb_typeof(p -> 'acoes') <> 'array' or jsonb_array_length(p -> 'acoes') = 0 then erro := 'Coloque pelo menos uma ação.'; return; end if;
  if jsonb_array_length(p -> 'acoes') > 12 then erro := 'Até 12 ações por automação.'; return; end if;
  for a in select * from jsonb_array_elements(p -> 'acoes') loop
    n := n + 1;
    v_t := a ->> 'tipo';
    if v_t is null or not (v_t = any (public.hiadv80_acoes())) then erro := 'Ação ' || n || ': tipo desconhecido.'; return; end if;
    if v_t in ('criar_tarefa', 'avisar', 'mensagem_cliente', 'nota') then
      v_n := case when v_t = 'criar_tarefa' then 160 else 1500 end;
      if char_length(btrim(coalesce(a ->> 'texto', ''))) not between 2 and v_n then
        erro := 'Ação ' || n || ': escreva o texto.'; return; end if;
    end if;
    if v_t in ('criar_tarefa', 'avisar', 'mensagem_cliente', 'trocar_responsavel') then
      v_t := lower(btrim(coalesce(a ->> 'para', case when a ->> 'tipo' = 'trocar_responsavel' then '' else 'responsavel' end)));
      if v_t = 'rodizio' then
        if jsonb_typeof(a -> 'rodizio') <> 'array' or jsonb_array_length(a -> 'rodizio') not between 2 and 20 then erro := 'Ação ' || n || ': o rodízio pede de 2 a 20 pessoas.'; return; end if;
        if exists (select 1 from jsonb_array_elements_text(a -> 'rodizio') r where not exists (select 1 from public.equipe e where e.escritorio_id = p_esc and lower(e.email) = lower(r) and coalesce(e.ativo, true))) then
          erro := 'Ação ' || n || ': o rodízio só aceita gente da equipe.'; return; end if;
      elsif v_t not in ('responsavel', 'gestor') and not exists (select 1 from public.equipe e where e.escritorio_id = p_esc and lower(e.email) = v_t and coalesce(e.ativo, true)) then
        erro := 'Ação ' || n || ': escolha alguém da equipe.'; return;
      end if;
      v_t := a ->> 'tipo';
    end if;
    if v_t in ('criar_tarefa', 'avisar', 'mensagem_cliente', 'esperar') then
      begin v_n := coalesce(nullif(a ->> 'dias', '')::int, 0); exception when others then v_n := null; end;
      if v_n is null or v_n < 0 or v_n > (case when v_t = 'esperar' then 180 else 365 end) then erro := 'Ação ' || n || ': confira os dias.'; return; end if;
    end if;
    if v_t = 'esperar' then
      if coalesce(nullif(a ->> 'dias', '')::int, 0) = 0 then erro := 'Ação ' || n || ': esperar pede pelo menos 1 dia útil.'; return; end if;
      v_tem_esperar := true;
    end if;
    if v_t = 'criar_tarefa' and nullif(a ->> 'tipo_id', '') is not null and not exists (select 1 from public.tarefa_tipos tt where tt.id::text = a ->> 'tipo_id' and tt.escritorio_id = p_esc) then
      erro := 'Ação ' || n || ': tipo de tarefa não encontrado.'; return; end if;
    if v_t = 'criar_tarefa' and coalesce(a ->> 'prioridade', 'normal') not in ('alta', 'normal', 'baixa') then erro := 'Ação ' || n || ': prioridade inválida.'; return; end if;
    if v_t = 'aplicar_workflow' and not exists (select 1 from public.tarefa_sequencias s where s.id::text = a ->> 'sequencia_id' and s.escritorio_id = p_esc and s.ativo) then
      erro := 'Ação ' || n || ': escolha um workflow ativo.'; return; end if;
    if v_t = 'mover_etapa' and not exists (select 1 from public.fluxo_status s join public.escritorio_areas ea on ea.area = s.area and ea.escritorio_id = p_esc and ea.ativa
                                           where s.status = a ->> 'etapa' and (v_area is null or s.area = v_area)) then
      erro := 'Ação ' || n || ': a etapa não existe ' || case when v_area is null then 'nas áreas do escritório.' else 'nesta área.' end; return; end if;
    if v_t = 'preencher_campo' and (coalesce(a ->> 'chave', '') !~ '^[a-z0-9_]{1,40}$' or char_length(coalesce(a ->> 'valor', '')) > 200) then
      erro := 'Ação ' || n || ': escolha o campo e o valor.'; return; end if;
    v_acoes := v_acoes || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'tipo', v_t, 'texto', nullif(left(btrim(coalesce(a ->> 'texto', '')), 1500), ''), 'detalhe', nullif(left(btrim(coalesce(a ->> 'detalhe', '')), 2000), ''),
      'para', nullif(lower(btrim(coalesce(a ->> 'para', ''))), ''), 'rodizio', case when lower(coalesce(a ->> 'para', '')) = 'rodizio' then (select jsonb_agg(lower(r)) from jsonb_array_elements_text(a -> 'rodizio') r) end,
      'dias', case when v_t in ('criar_tarefa', 'avisar', 'mensagem_cliente', 'esperar') then coalesce(nullif(a ->> 'dias', '')::int, 0) end,
      'tipo_id', nullif(a ->> 'tipo_id', ''), 'prioridade', case when v_t = 'criar_tarefa' then coalesce(a ->> 'prioridade', 'normal') end,
      'sequencia_id', nullif(a ->> 'sequencia_id', ''), 'etapa', nullif(a ->> 'etapa', ''), 'chave', nullif(a ->> 'chave', ''),
      'valor', case when v_t = 'preencher_campo' then coalesce(a ->> 'valor', '') end,
      'reconferir', case when v_t = 'esperar' then coalesce((a ->> 'reconferir')::boolean, true) end)));
  end loop;
  if v_acoes -> -1 ->> 'tipo' = 'esperar' then erro := 'A última ação não pode ser "Esperar".'; return; end if;

  regra := jsonb_build_object('nome', v_nome, 'area', v_area, 'gatilho', jsonb_strip_nulls(g), 'condicoes', jsonb_build_object('modo', v_modo, 'itens', v_itens), 'acoes', v_acoes);
end $$;

-- Assinatura da definição: simular vale para esta definição e não outra.
create or replace function public.hiadv80_assinatura(r public.automacao_regras) returns text language sql immutable as $$
  select md5(coalesce(r.area, '') || '|' || r.gatilho::text || '|' || r.condicoes::text || '|' || r.acoes::text) $$;

-- 4) Contexto de um caso para as condições e os textos ----------------------------------------------------------
create or replace function public.hiadv80_contexto(p_caso uuid, p_dados jsonb) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare c public.casos; v_cliente text; v_entrou timestamptz; v_cnj text;
begin
  if p_caso is null then return jsonb_build_object('caso', null, 'campo', '{}'::jsonb, 'evento', coalesce(p_dados, '{}'::jsonb)); end if;
  select * into c from public.casos where id = p_caso;
  if c.id is null then return jsonb_build_object('caso', null, 'campo', '{}'::jsonb, 'evento', coalesce(p_dados, '{}'::jsonb)); end if;
  select cl.nome into v_cliente from public.clientes cl where cl.id = c.cliente_id;
  select max(h.em) into v_entrou from public.casos_historico h where h.caso_id = c.id and h.para = c.status;
  begin select to_jsonb(p) ->> 'numero_cnj' into v_cnj from public.processos p where p.id = c.processo_id; exception when others then v_cnj := null; end;
  return jsonb_build_object(
    'caso', jsonb_build_object('id', c.id, 'area', c.via, 'etapa', c.status, 'produto', to_jsonb(c) ->> 'produto',
      'responsavel', c.responsavel_proximo, 'cliente', v_cliente, 'cliente_id', c.cliente_id, 'processo_id', c.processo_id,
      'processo', v_cnj, 'tem_processo', case when c.processo_id is null then 'não' else 'sim' end,
      'dias_na_etapa', greatest(0, ((now() at time zone 'America/Sao_Paulo')::date - (coalesce(v_entrou, c.criado_em) at time zone 'America/Sao_Paulo')::date)),
      'arquivado', c.arquivado_em is not null),
    'campo', coalesce(to_jsonb(c) -> 'campos', '{}'::jsonb),
    'evento', coalesce(p_dados, '{}'::jsonb));
end $$;

-- Sem acento e em minúsculas, para comparar texto.
create or replace function public.hiadv80_norm(t text) returns text language sql immutable as $$
  select lower(translate(coalesce(t, ''), 'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç', 'AAAAAEEEEIIIIOOOOOUUUUCaaaaaeeeeiiiiooooouuuuc')) $$;

create or replace function public.hiadv80_condicoes_ok(p_cond jsonb, p_ctx jsonb) returns boolean
language plpgsql stable as $$
declare c jsonb; v text; alvo text; ok boolean; algum boolean := false; todos boolean := true; n int := 0; vn numeric; an numeric;
begin
  for c in select * from jsonb_array_elements(coalesce(p_cond -> 'itens', '[]'::jsonb)) loop
    n := n + 1;
    v := p_ctx #>> string_to_array(c ->> 'campo', '.');
    alvo := c ->> 'valor';
    ok := case c ->> 'op'
      when 'vazio' then nullif(btrim(coalesce(v, '')), '') is null
      when 'preenchido' then nullif(btrim(coalesce(v, '')), '') is not null
      when 'igual' then public.hiadv80_norm(btrim(v)) = public.hiadv80_norm(btrim(alvo))
      when 'diferente' then public.hiadv80_norm(btrim(coalesce(v, ''))) <> public.hiadv80_norm(btrim(alvo))
      when 'contem' then position(public.hiadv80_norm(alvo) in public.hiadv80_norm(v)) > 0
      when 'nao_contem' then position(public.hiadv80_norm(alvo) in public.hiadv80_norm(coalesce(v, ''))) = 0
      else null end;
    if c ->> 'op' in ('maior', 'menor') then
      begin vn := replace(v, ',', '.')::numeric; an := replace(alvo, ',', '.')::numeric; exception when others then vn := null; end;
      ok := vn is not null and case when c ->> 'op' = 'maior' then vn > an else vn < an end;
    end if;
    ok := coalesce(ok, false);
    algum := algum or ok; todos := todos and ok;
  end loop;
  if n = 0 then return true; end if;
  return case when coalesce(p_cond ->> 'modo', 'todas') = 'qualquer' then algum else todos end;
end $$;

-- O gatilho da regra combina com o evento?
create or replace function public.hiadv80_combina(r public.automacao_regras, p_tipo text, p_dados jsonb, p_area text) returns boolean
language sql stable as $$
  select r.gatilho ->> 'tipo' = p_tipo
     and (r.area is null or p_area is null or r.area = p_area)
     and (nullif(r.gatilho ->> 'para', '') is null or r.gatilho ->> 'para' = p_dados ->> 'para')
     and (nullif(r.gatilho ->> 'de', '') is null or r.gatilho ->> 'de' = p_dados ->> 'de')
     and (nullif(r.gatilho ->> 'chave', '') is null or r.gatilho ->> 'chave' = p_dados ->> 'chave')
     and (nullif(r.gatilho ->> 'tipo_id', '') is null or r.gatilho ->> 'tipo_id' = p_dados ->> 'tipo_id')
     and (nullif(r.gatilho ->> 'inss_tipo', '') is null or r.gatilho ->> 'inss_tipo' = p_dados ->> 'inss_tipo')
     and (nullif(r.gatilho ->> 'contem', '') is null or position(public.hiadv80_norm(r.gatilho ->> 'contem') in public.hiadv80_norm(p_dados ->> 'texto')) > 0)
$$;

-- Troca {{cliente}}, {{primeiro_nome}}, {{etapa}}, {{area}}, {{processo}}, {{escritorio}} e {{data}}.
create or replace function public.hiadv80_texto(p_t text, p_ctx jsonb, p_esc uuid) returns text
language sql stable security definer set search_path to 'public' as $$
  select replace(replace(replace(replace(replace(replace(replace(coalesce(p_t, ''),
    '{{cliente}}', coalesce(p_ctx #>> '{caso,cliente}', 'cliente')),
    '{{primeiro_nome}}', coalesce(split_part(p_ctx #>> '{caso,cliente}', ' ', 1), '')),
    '{{etapa}}', coalesce(p_ctx #>> '{caso,etapa}', '')),
    '{{area}}', coalesce(p_ctx #>> '{caso,area}', '')),
    '{{processo}}', coalesce(p_ctx #>> '{caso,processo}', '')),
    '{{escritorio}}', coalesce((select e.nome from public.escritorios e where e.id = p_esc), '')),
    '{{data}}', coalesce(to_char((p_ctx #>> '{evento,data}')::date, 'DD/MM/YYYY'), ''))
$$;

-- 5) Emissão de eventos (gatilhos das tabelas). Nunca travam a gravação. -----------------------------------------
create or replace function public.hiadv80_emitir(p_esc uuid, p_tipo text, p_caso uuid, p_alvo uuid, p_dados jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_prof int := coalesce(nullif(current_setting('hiadv.auto_prof', true), '')::int, 0);
        v_regra uuid := nullif(current_setting('hiadv.auto_regra', true), '')::uuid;
begin
  if p_esc is null then return; end if;
  -- Só guarda se o escritório tem alguma regra ligada para este tipo (a simulação lê o histórico das tabelas).
  if not exists (select 1 from public.automacao_regras r where r.escritorio_id = p_esc and r.ativo and r.gatilho ->> 'tipo' = p_tipo) then return; end if;
  insert into public.automacao_eventos (escritorio_id, tipo, caso_id, alvo_id, dados, regra_origem, profundidade)
  values (p_esc, p_tipo, p_caso, p_alvo, coalesce(p_dados, '{}'::jsonb), v_regra, v_prof);
exception when others then null;
end $$;

create or replace function public.hiadv80_ev_casos() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare k text;
begin
  begin
    if tg_op = 'INSERT' then
      perform public.hiadv80_emitir(new.escritorio_id, 'caso_criado', new.id, new.id, jsonb_build_object('para', new.status, 'area', new.via));
    else
      if new.status is distinct from old.status then
        perform public.hiadv80_emitir(new.escritorio_id, 'caso_etapa', new.id, new.id, jsonb_build_object('de', old.status, 'para', new.status, 'area', new.via));
      end if;
      if new.responsavel_proximo is distinct from old.responsavel_proximo then
        perform public.hiadv80_emitir(new.escritorio_id, 'caso_responsavel', new.id, new.id, jsonb_build_object('de', old.responsavel_proximo, 'para', new.responsavel_proximo, 'area', new.via));
      end if;
      if (to_jsonb(new) -> 'campos') is distinct from (to_jsonb(old) -> 'campos') then
        for k in select x from (select jsonb_object_keys(coalesce(to_jsonb(new) -> 'campos', '{}'::jsonb)) x
                                union select jsonb_object_keys(coalesce(to_jsonb(old) -> 'campos', '{}'::jsonb))) z loop
          if (to_jsonb(new) -> 'campos' -> k) is distinct from (to_jsonb(old) -> 'campos' -> k) then
            perform public.hiadv80_emitir(new.escritorio_id, 'caso_campo', new.id, new.id,
              jsonb_build_object('chave', k, 'de', to_jsonb(old) -> 'campos' ->> k, 'para', to_jsonb(new) -> 'campos' ->> k, 'valor', to_jsonb(new) -> 'campos' ->> k, 'area', new.via));
          end if;
        end loop;
      end if;
    end if;
  exception when others then null;
  end;
  return null;
end $$;
drop trigger if exists hiadv80_ev_casos on public.casos;
create trigger hiadv80_ev_casos after insert or update on public.casos for each row execute function public.hiadv80_ev_casos();

create or replace function public.hiadv80_ev_tarefas() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  begin
    if tg_op = 'INSERT' then
      perform public.hiadv80_emitir(new.escritorio_id, 'tarefa_criada', new.caso_id, new.id, jsonb_build_object('tipo_id', new.tipo_id, 'texto', new.titulo, 'data', new.prazo));
    elsif new.status = 'feita' and old.status is distinct from 'feita' then
      perform public.hiadv80_emitir(new.escritorio_id, 'tarefa_feita', new.caso_id, new.id, jsonb_build_object('tipo_id', new.tipo_id, 'texto', new.titulo, 'data', new.prazo));
    end if;
  exception when others then null;
  end;
  return null;
end $$;
drop trigger if exists hiadv80_ev_tarefas on public.tarefas;
create trigger hiadv80_ev_tarefas after insert or update of status on public.tarefas for each row execute function public.hiadv80_ev_tarefas();

create or replace function public.hiadv80_ev_compromisso() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  begin
    perform public.hiadv80_emitir(new.escritorio_id, case when tg_table_name = 'pericias' then 'pericia_marcada' else 'audiencia_marcada' end,
      new.caso_id, new.id, jsonb_build_object('data', (new.data_hora at time zone 'America/Sao_Paulo')::date, 'texto', coalesce(to_jsonb(new) ->> 'local', '')));
  exception when others then null;
  end;
  return null;
end $$;
drop trigger if exists hiadv80_ev_pericias on public.pericias;
create trigger hiadv80_ev_pericias after insert on public.pericias for each row execute function public.hiadv80_ev_compromisso();
drop trigger if exists hiadv80_ev_audiencias on public.audiencias;
create trigger hiadv80_ev_audiencias after insert on public.audiencias for each row execute function public.hiadv80_ev_compromisso();

create or replace function public.hiadv80_ev_movimentacoes() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid; v_caso uuid;
begin
  begin
    select p.escritorio_id into v_esc from public.processos p where p.id = new.processo_id;
    select k.id into v_caso from public.casos k where k.processo_id = new.processo_id and k.arquivado_em is null order by k.criado_em desc limit 1;
    perform public.hiadv80_emitir(v_esc, 'publicacao_recebida', v_caso, new.processo_id,
      jsonb_build_object('texto', left(coalesce(new.nome, '') || ' ' || coalesce(new.complemento, ''), 4000), 'data', (new.data_hora at time zone 'America/Sao_Paulo')::date));
  exception when others then null;
  end;
  return null;
end $$;
drop trigger if exists hiadv80_ev_movimentacoes on public.movimentacoes;
create trigger hiadv80_ev_movimentacoes after insert on public.movimentacoes for each row execute function public.hiadv80_ev_movimentacoes();

create or replace function public.hiadv80_ev_inss() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_caso uuid;
begin
  begin
    select r.caso_id into v_caso from public.inss_requerimentos r where r.id = new.requerimento_id;
    perform public.hiadv80_emitir(new.escritorio_id, 'inss_andamento', v_caso, new.id,
      jsonb_build_object('inss_tipo', new.tipo, 'texto', left(new.texto, 4000), 'data', new.quando));
  exception when others then null;
  end;
  return null;
end $$;
drop trigger if exists hiadv80_ev_inss on public.inss_eventos;
create trigger hiadv80_ev_inss after insert on public.inss_eventos for each row execute function public.hiadv80_ev_inss();

create or replace function public.hiadv80_ev_lancamentos() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_caso uuid;
begin
  begin
    if new.pago_em is not null and old.pago_em is null and new.sentido = 'entrada' then
      select h.caso_id into v_caso from public.honorarios h where h.id = (to_jsonb(new) ->> 'honorario_id')::uuid;
      perform public.hiadv80_emitir(new.escritorio_id, 'honorario_pago', v_caso, new.id,
        jsonb_build_object('texto', coalesce(to_jsonb(new) ->> 'titulo', ''), 'valor', new.valor, 'data', (new.pago_em at time zone 'America/Sao_Paulo')::date));
    end if;
  exception when others then null;
  end;
  return null;
end $$;
drop trigger if exists hiadv80_ev_lancamentos on public.fin_lancamentos;
create trigger hiadv80_ev_lancamentos after update of pago_em on public.fin_lancamentos for each row execute function public.hiadv80_ev_lancamentos();

create or replace function public.hiadv80_ev_leads() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  begin
    if new.etapa is distinct from old.etapa then
      perform public.hiadv80_emitir(new.escritorio_id, 'lead_etapa', null, new.id, jsonb_build_object('de', old.etapa, 'para', new.etapa, 'texto', coalesce(new.nome, '')));
    end if;
  exception when others then null;
  end;
  return null;
end $$;
drop trigger if exists hiadv80_ev_leads on public.leads;
create trigger hiadv80_ev_leads after update of etapa on public.leads for each row execute function public.hiadv80_ev_leads();

-- 6) Gatilhos de tempo: o que está na condição AGORA (caso, alvo, marca para não repetir, dados). -----------------
create or replace function public.hiadv80_tempo(r public.automacao_regras)
returns table (caso_id uuid, alvo_id uuid, marca text, dados jsonb, quando timestamptz)
language plpgsql stable security definer set search_path to 'public' as $$
declare v_hoje date := (now() at time zone 'America/Sao_Paulo')::date; v_n int := coalesce((r.gatilho ->> 'dias')::int, 0); v_t text := r.gatilho ->> 'tipo';
begin
  if v_t = 'caso_parado' then
    return query
      select k.id, k.id, to_char(u.ultimo, 'YYYYMMDD'), jsonb_build_object('para', k.status, 'area', k.via, 'data', (u.ultimo at time zone 'America/Sao_Paulo')::date), u.ultimo
        from public.casos k
        join public.fluxo_status f on f.area = k.via and f.status = k.status and not f.final
        cross join lateral (select greatest(k.criado_em, (select max(h.em) from public.casos_historico h where h.caso_id = k.id)) as ultimo) u
       where k.escritorio_id = r.escritorio_id and k.arquivado_em is null and (r.area is null or k.via = r.area)
         and u.ultimo < now() - make_interval(days => v_n);
  elsif v_t = 'prazo_fatal_perto' then
    return query
      select t.caso_id, t.id, to_char(t.prazo_fatal, 'YYYYMMDD'), jsonb_build_object('tipo_id', t.tipo_id, 'texto', t.titulo, 'data', t.prazo_fatal), t.prazo_fatal::timestamptz
        from public.tarefas t left join public.casos k on k.id = t.caso_id
       where t.escritorio_id = r.escritorio_id and t.status = 'aberta' and t.arquivado_em is null and t.prazo_fatal is not null
         and t.prazo_fatal >= v_hoje and t.prazo_fatal <= public.hiadv_auto_uteis(v_hoje, v_n) and (r.area is null or k.via = r.area);
  elsif v_t = 'compromisso_perto' then
    return query
      select e.caso_id, e.id, to_char(e.data_hora, 'YYYYMMDDHH24MI'), jsonb_build_object('data', (e.data_hora at time zone 'America/Sao_Paulo')::date, 'texto', e.j ->> 'local'), e.data_hora
        from (select x.id, x.caso_id, x.data_hora, to_jsonb(x) as j from public.pericias x where r.gatilho ->> 'qual' = 'pericia' and x.escritorio_id = r.escritorio_id
              union all
              select x.id, x.caso_id, x.data_hora, to_jsonb(x) from public.audiencias x where r.gatilho ->> 'qual' = 'audiencia' and x.escritorio_id = r.escritorio_id) e
        left join public.casos k on k.id = e.caso_id
       where e.data_hora > now() and (e.data_hora at time zone 'America/Sao_Paulo')::date <= public.hiadv_auto_uteis(v_hoje, v_n)
         and coalesce(e.j ->> 'status', '') not in ('cancelada', 'cancelado', 'realizada') and (r.area is null or k.via = r.area);
  elsif v_t = 'honorario_vencido' then
    return query
      select h.caso_id, l.id, to_char(l.vencimento, 'YYYYMMDD'), jsonb_build_object('texto', coalesce(l.titulo, 'honorários'), 'valor', l.valor, 'data', l.vencimento), l.vencimento::timestamptz
        from public.fin_lancamentos l
        join public.honorarios h on h.id = l.honorario_id
        left join public.casos k on k.id = h.caso_id
       where l.escritorio_id = r.escritorio_id and l.sentido = 'entrada' and l.pago_em is null
         and coalesce(to_jsonb(l) ->> 'cancelado_em', to_jsonb(l) ->> 'arquivado_em') is null
         and l.vencimento <= v_hoje - v_n and (r.area is null or k.via = r.area);
  end if;
end $$;

-- 7) Histórico para a simulação: o que teria disparado a regra desde p_desde (lido das próprias tabelas). ---------
create or replace function public.hiadv80_historico(r public.automacao_regras, p_desde timestamptz)
returns table (caso_id uuid, alvo_id uuid, dados jsonb, quando timestamptz)
language plpgsql stable security definer set search_path to 'public' as $$
declare v_t text := r.gatilho ->> 'tipo'; v_esc uuid := r.escritorio_id;
begin
  if v_t = 'caso_criado' then
    return query select k.id, k.id, jsonb_build_object('para', k.status, 'area', k.via), k.criado_em from public.casos k
      where k.escritorio_id = v_esc and k.criado_em >= p_desde;
  elsif v_t = 'caso_etapa' then
    return query select k.id, k.id, jsonb_build_object('de', h.de, 'para', h.para, 'area', k.via), h.em
      from public.casos_historico h join public.casos k on k.id = h.caso_id and k.escritorio_id = v_esc
      where h.evento = 'status' and h.para is not null and h.em >= p_desde;
  elsif v_t in ('tarefa_criada', 'tarefa_feita') then
    return query select t.caso_id, t.id, jsonb_build_object('tipo_id', t.tipo_id, 'texto', t.titulo, 'data', t.prazo),
        case when v_t = 'tarefa_criada' then t.criado_em else coalesce((to_jsonb(t) ->> 'atualizado_em')::timestamptz, t.criado_em) end
      from public.tarefas t where t.escritorio_id = v_esc and t.arquivado_em is null
        and (case when v_t = 'tarefa_criada' then t.criado_em >= p_desde
                  else t.status = 'feita' and coalesce((to_jsonb(t) ->> 'atualizado_em')::timestamptz, t.criado_em) >= p_desde end);
  elsif v_t in ('pericia_marcada', 'audiencia_marcada') then
    return query select e.caso_id, e.id, jsonb_build_object('data', (e.data_hora at time zone 'America/Sao_Paulo')::date, 'texto', e.j ->> 'local'),
        coalesce((e.j ->> 'criado_em')::timestamptz, e.data_hora)
      from (select x.id, x.caso_id, x.data_hora, to_jsonb(x) j from public.pericias x where v_t = 'pericia_marcada' and x.escritorio_id = v_esc
            union all select x.id, x.caso_id, x.data_hora, to_jsonb(x) from public.audiencias x where v_t = 'audiencia_marcada' and x.escritorio_id = v_esc) e
      where coalesce((e.j ->> 'criado_em')::timestamptz, e.data_hora) >= p_desde;
  elsif v_t = 'publicacao_recebida' then
    return query select (select k.id from public.casos k where k.processo_id = m.processo_id and k.arquivado_em is null order by k.criado_em desc limit 1),
        m.processo_id, jsonb_build_object('texto', left(coalesce(m.nome, '') || ' ' || coalesce(m.complemento, ''), 4000), 'data', (m.data_hora at time zone 'America/Sao_Paulo')::date), m.data_hora
      from public.movimentacoes m join public.processos p on p.id = m.processo_id and p.escritorio_id = v_esc
      where m.data_hora >= p_desde;
  elsif v_t = 'inss_andamento' then
    return query select q.caso_id, e.id, jsonb_build_object('inss_tipo', e.tipo, 'texto', left(e.texto, 4000), 'data', e.quando), e.capturado_em
      from public.inss_eventos e left join public.inss_requerimentos q on q.id = e.requerimento_id
      where e.escritorio_id = v_esc and e.capturado_em >= p_desde;
  else
    -- campo, responsável, honorário pago, funil: só a fila do próprio motor guarda o histórico.
    return query select e.caso_id, e.alvo_id, e.dados, e.criado_em from public.automacao_eventos e
      where e.escritorio_id = v_esc and e.tipo = v_t and e.criado_em >= p_desde;
  end if;
end $$;

-- 8) Ações ------------------------------------------------------------------------------------------------------
-- Quem recebe: responsável do caso, gestor, alguém da equipe ou o próximo do rodízio da regra.
create or replace function public.hiadv80_pessoa(p_regra uuid, p_acao jsonb, p_ctx jsonb, p_esc uuid) returns text
language plpgsql security definer set search_path to 'public' as $$
declare v_para text := coalesce(p_acao ->> 'para', 'responsavel'); v_lista jsonb := p_acao -> 'rodizio'; v_pos int;
begin
  if v_para = 'rodizio' and jsonb_typeof(v_lista) = 'array' and jsonb_array_length(v_lista) > 0 then
    update public.automacao_regras set rodizio_pos = rodizio_pos + 1 where id = p_regra returning rodizio_pos - 1 into v_pos;
    return v_lista ->> (coalesce(v_pos, 0) % jsonb_array_length(v_lista));
  end if;
  return coalesce(public.hiadv_auto_pessoa(p_esc, v_para, p_ctx #>> '{caso,responsavel}'), public.hiadv_auto_pessoa(p_esc, 'gestor', null));
end $$;

create or replace function public.hiadv80_tarefa(p_esc uuid, p_ctx jsonb, p_chave text, p_titulo text, p_detalhe text, p_tipo uuid,
                                                 p_pri text, p_resp text, p_prazo date) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  insert into public.tarefas (tipo, titulo, detalhe, caso_id, processo_id, cliente_id, tipo_id, prioridade, responsavel, prazo, origem, chave, escritorio_id)
  values ('outro', left(p_titulo, 200), left(p_detalhe, 2000), (p_ctx #>> '{caso,id}')::uuid, (p_ctx #>> '{caso,processo_id}')::uuid,
          (p_ctx #>> '{caso,cliente_id}')::uuid, p_tipo, coalesce(p_pri, 'normal'), p_resp, p_prazo, 'auto', p_chave, p_esc)
  on conflict (chave) do nothing;
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- Roda UMA ação. Devolve o que fez (texto curto para o registro) ou 'esperar:<timestamptz>'.
create or replace function public.hiadv80_acao(r public.automacao_regras, p_exec bigint, p_n int, a jsonb, p_ctx jsonb) returns text
language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := r.escritorio_id; v_caso uuid := (p_ctx #>> '{caso,id}')::uuid; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
        v_t text := a ->> 'tipo'; v_chave text := 'motor:' || p_exec || ':' || p_n; v_resp text; v_txt text; v_tit text; v_ok boolean;
        c public.casos; s public.tarefa_sequencias; x jsonb; v_tipo public.tarefa_tipos; v_base date; k int := 0; v_de text;
begin
  if v_t in ('mover_etapa', 'trocar_responsavel', 'preencher_campo', 'nota', 'aplicar_workflow') and v_caso is null then
    return 'pulou: sem caso ligado';
  end if;

  if v_t in ('criar_tarefa', 'avisar', 'mensagem_cliente') then
    v_resp := public.hiadv80_pessoa(r.id, a, p_ctx, v_esc);
    v_txt := public.hiadv80_texto(a ->> 'texto', p_ctx, v_esc);
    if v_t = 'criar_tarefa' then
      select * into v_tipo from public.tarefa_tipos where id = nullif(a ->> 'tipo_id', '')::uuid;
      v_tit := v_txt || case when p_ctx #>> '{caso,cliente}' is not null and position(p_ctx #>> '{caso,cliente}' in v_txt) = 0 then ' · ' || (p_ctx #>> '{caso,cliente}') else '' end;
      v_ok := public.hiadv80_tarefa(v_esc, p_ctx, v_chave, v_tit,
        concat_ws(E'\n', nullif(public.hiadv80_texto(coalesce(a ->> 'detalhe', v_tipo.modelo), p_ctx, v_esc), ''), 'Criada pela automação "' || r.nome || '".'),
        v_tipo.id, a ->> 'prioridade', v_resp, public.hiadv_auto_uteis(v_hoje, coalesce((a ->> 'dias')::int, 0)));
      return case when v_ok then 'criou a tarefa "' || left(v_tit, 80) || '" para ' || coalesce(v_resp, 'ninguém') else 'tarefa já existia' end;
    elsif v_t = 'avisar' then
      v_ok := public.hiadv80_tarefa(v_esc, p_ctx, v_chave, 'Aviso: ' || left(v_txt, 150),
        'Aviso da automação "' || r.nome || '": ' || v_txt, null, 'normal', v_resp, public.hiadv_auto_uteis(v_hoje, coalesce((a ->> 'dias')::int, 0)));
      return case when v_ok then 'avisou ' || coalesce(v_resp, 'ninguém') else 'aviso já existia' end;
    else
      v_ok := public.hiadv80_tarefa(v_esc, p_ctx, v_chave, 'Revisar e enviar mensagem · ' || coalesce(p_ctx #>> '{caso,cliente}', 'cliente'),
        'Mensagem pronta para revisar e enviar (nada é enviado sozinho): ' || v_txt || E'\nPreparada pela automação "' || r.nome || '".',
        null, 'normal', v_resp, public.hiadv_auto_uteis(v_hoje, coalesce((a ->> 'dias')::int, 0)));
      return case when v_ok then 'deixou a mensagem ao cliente para ' || coalesce(v_resp, 'ninguém') || ' revisar' else 'mensagem já existia' end;
    end if;

  elsif v_t = 'mover_etapa' then
    select * into c from public.casos where id = v_caso for update;
    if c.status = a ->> 'etapa' then return 'pulou: o caso já está em "' || (a ->> 'etapa') || '"'; end if;
    if not exists (select 1 from public.fluxo_status f where f.area = c.via and f.status = a ->> 'etapa') then
      return 'pulou: a etapa "' || (a ->> 'etapa') || '" não existe na área do caso';
    end if;
    v_de := c.status;
    update public.casos set status = a ->> 'etapa' where id = v_caso;
    -- Linha do tempo: se nenhum gatilho do banco registrou a mudança, registra aqui.
    if not exists (select 1 from public.casos_historico h where h.caso_id = v_caso and h.evento = 'status' and h.para = a ->> 'etapa' and h.em > now() - interval '5 seconds') then
      perform public.caso_log(v_caso, 'status', v_de, a ->> 'etapa', left('Movido pela automação "' || r.nome || '".', 600));
    end if;
    return 'moveu de "' || coalesce(v_de, '') || '" para "' || (a ->> 'etapa') || '"';

  elsif v_t = 'trocar_responsavel' then
    v_resp := public.hiadv80_pessoa(r.id, a, p_ctx, v_esc);
    update public.casos set responsavel_proximo = v_resp where id = v_caso and responsavel_proximo is distinct from v_resp;
    get diagnostics k = row_count;
    if k > 0 then perform public.caso_log(v_caso, 'automacao', r.nome, v_resp, left('Responsável trocado para ' || coalesce(v_resp, 'ninguém') || ' pela automação.', 600)); end if;
    return case when k > 0 then 'passou o caso para ' || coalesce(v_resp, 'ninguém') else 'responsável já era ' || coalesce(v_resp, 'ninguém') end;

  elsif v_t = 'preencher_campo' then
    if not exists (select 1 from public.area_campos ac join public.casos kk on kk.id = v_caso and kk.via = ac.area where ac.chave = a ->> 'chave' and coalesce(ac.ativo, true)) then
      return 'pulou: o campo não existe na área do caso';
    end if;
    update public.casos set campos = coalesce(campos, '{}'::jsonb) || jsonb_build_object(a ->> 'chave', nullif(public.hiadv80_texto(a ->> 'valor', p_ctx, v_esc), ''))
     where id = v_caso;
    perform public.caso_log(v_caso, 'automacao', r.nome, a ->> 'chave', left('Campo "' || (a ->> 'chave') || '" preenchido pela automação.', 600));
    return 'preencheu o campo "' || (a ->> 'chave') || '"';

  elsif v_t = 'nota' then
    perform public.caso_log(v_caso, 'automacao', r.nome, null, left(public.hiadv80_texto(a ->> 'texto', p_ctx, v_esc), 600));
    return 'anotou na linha do tempo';

  elsif v_t = 'aplicar_workflow' then
    select * into s from public.tarefa_sequencias where id = (a ->> 'sequencia_id')::uuid and escritorio_id = v_esc and ativo;
    if s.id is null then return 'pulou: workflow não encontrado ou desligado'; end if;
    select * into c from public.casos where id = v_caso;
    v_base := coalesce(nullif(p_ctx #>> '{evento,data}', '')::date, v_hoje);
    for x in select * from jsonb_array_elements(s.passos) loop
      k := k + 1;
      v_tipo := null;
      if x ->> 'tipo_id' is not null then select * into v_tipo from public.tarefa_tipos where id = (x ->> 'tipo_id')::uuid; end if;
      v_tit := coalesce(x ->> 'titulo', v_tipo.nome, 'Tarefa') || case when p_ctx #>> '{caso,cliente}' is not null then ' · ' || (p_ctx #>> '{caso,cliente}') else '' end;
      perform public.hiadv80_tarefa(v_esc, p_ctx, 'sequencia:' || c.id || ':' || s.id || ':' || to_char(v_base, 'YYYY-MM-DD') || ':' || coalesce(x ->> 'n', k::text),
        v_tit, concat_ws(E'\n', coalesce(x ->> 'detalhe', v_tipo.modelo), 'Workflow: ' || s.nome || ' (' || s.referencia || ' ' || to_char(v_base, 'DD/MM/YYYY') || '), pela automação "' || r.nome || '".'),
        v_tipo.id, x ->> 'prioridade', coalesce(x ->> 'responsavel', v_tipo.responsavel, c.responsavel_proximo), public.hiadv_seq_dia(v_base, coalesce((x ->> 'dias')::int, 0)));
    end loop;
    perform public.caso_log(v_caso, 'tarefa', 'workflow', null, left('Workflow "' || s.nome || '" aplicado pela automação "' || r.nome || '" (' || s.referencia || ' ' || to_char(v_base, 'DD/MM/YYYY') || ').', 600));
    return 'aplicou o workflow "' || s.nome || '"';

  elsif v_t = 'esperar' then
    return 'esperar:' || ((public.hiadv_auto_uteis(v_hoje, coalesce((a ->> 'dias')::int, 1))::timestamp + time '08:00') at time zone 'America/Sao_Paulo')::text;
  end if;
  return 'pulou: ação desconhecida';
end $$;

-- 9) Uma execução: confere as condições (no começo e depois de cada "Esperar") e roda as ações a partir do passo.
create or replace function public.hiadv80_executar(p_exec bigint) returns void
language plpgsql security definer set search_path to 'public' as $$
declare e public.automacao_execucoes; r public.automacao_regras; v_ctx jsonb; v_res text; v_n int; a jsonb; v_prof int; v_log jsonb;
begin
  select * into e from public.automacao_execucoes where id = p_exec for update skip locked;
  if e.id is null or e.situacao not in ('rodando', 'esperando') then return; end if;
  select * into r from public.automacao_regras where id = e.regra_id;
  if r.id is null or not r.ativo then
    update public.automacao_execucoes set situacao = 'pulou', log = log || jsonb_build_array(jsonb_build_object('em', now(), 'texto', 'automação pausada antes de terminar')), atualizado_em = now() where id = e.id;
    return;
  end if;
  v_log := e.log;
  v_ctx := public.hiadv80_contexto(e.caso_id, e.contexto -> 'evento');
  -- Começo, ou retomada depois de "Esperar" com reconferir: as condições valem para o caso como está agora.
  if e.passo = 0 or (e.passo > 0 and coalesce((r.acoes -> (e.passo - 1) ->> 'reconferir')::boolean, true)) then
    if coalesce((v_ctx #>> '{caso,arquivado}')::boolean, false) then
      update public.automacao_execucoes set situacao = 'pulou', log = v_log || jsonb_build_array(jsonb_build_object('em', now(), 'texto', 'caso arquivado')), atualizado_em = now() where id = e.id;
      return;
    end if;
    if not public.hiadv80_condicoes_ok(r.condicoes, v_ctx) then
      update public.automacao_execucoes set situacao = 'pulou', log = v_log || jsonb_build_array(jsonb_build_object('em', now(), 'texto', case when e.passo = 0 then 'condições não batem' else 'depois da espera, as condições não batem mais' end)), atualizado_em = now() where id = e.id;
      return;
    end if;
  end if;

  select coalesce(ev.profundidade, 0) into v_prof from public.automacao_eventos ev where ev.id = e.evento_id;
  perform set_config('hiadv.auto_prof', (coalesce(v_prof, 0) + 1)::text, true);
  perform set_config('hiadv.auto_regra', r.id::text, true);
  v_n := e.passo;
  while v_n < jsonb_array_length(r.acoes) loop
    a := r.acoes -> v_n;
    begin
      v_res := public.hiadv80_acao(r, e.id, v_n + 1, a, v_ctx);
    exception when others then
      update public.automacao_execucoes set situacao = 'erro', passo = v_n, atualizado_em = now(),
        log = v_log || jsonb_build_array(jsonb_build_object('em', now(), 'n', v_n + 1, 'texto', 'não concluiu: ' || left(sqlerrm, 300))) where id = e.id;
      update public.automacao_regras set ultimo_erro = left(sqlerrm, 300), ultimo_erro_em = now() where id = r.id;
      perform set_config('hiadv.auto_prof', '', true); perform set_config('hiadv.auto_regra', '', true);
      return;
    end;
    v_n := v_n + 1;
    if v_res like 'esperar:%' then
      update public.automacao_execucoes set situacao = 'esperando', passo = v_n, retomar_em = substr(v_res, 9)::timestamptz, atualizado_em = now(),
        log = v_log || jsonb_build_array(jsonb_build_object('em', now(), 'n', v_n, 'texto', 'esperando até ' || to_char(substr(v_res, 9)::timestamptz at time zone 'America/Sao_Paulo', 'DD/MM/YYYY'))) where id = e.id;
      perform set_config('hiadv.auto_prof', '', true); perform set_config('hiadv.auto_regra', '', true);
      return;
    end if;
    v_log := v_log || jsonb_build_array(jsonb_build_object('em', now(), 'n', v_n, 'texto', v_res));
    v_ctx := public.hiadv80_contexto(e.caso_id, e.contexto -> 'evento');  -- a ação anterior pode ter mudado o caso
  end loop;
  update public.automacao_execucoes set situacao = 'feito', passo = v_n, retomar_em = null, log = v_log, atualizado_em = now() where id = e.id;
  update public.automacao_regras set ultimo_erro = null where id = r.id and ultimo_erro is not null;
  perform set_config('hiadv.auto_prof', '', true); perform set_config('hiadv.auto_regra', '', true);
end $$;

-- Abre a execução de uma regra para um evento (ou um alvo de tempo). Chave única = nunca roda duas vezes.
create or replace function public.hiadv80_abrir(r public.automacao_regras, p_evento bigint, p_caso uuid, p_chave text, p_dados jsonb, p_prof int) returns bigint
language plpgsql security definer set search_path to 'public' as $$
declare v_id bigint;
begin
  if p_prof >= 5 then
    insert into public.automacao_execucoes (escritorio_id, regra_id, evento_id, caso_id, chave, situacao, log)
    values (r.escritorio_id, r.id, p_evento, p_caso, p_chave, 'pulou', jsonb_build_array(jsonb_build_object('em', now(), 'texto', 'cadeia de automações passou de 5 níveis')))
    on conflict (chave) do nothing;
    return null;
  end if;
  -- A mesma regra no mesmo caso dentro de 1 minuto: provável vaivém entre regras.
  if p_caso is not null and exists (select 1 from public.automacao_execucoes x where x.regra_id = r.id and x.caso_id = p_caso and x.criado_em > now() - interval '1 minute') then
    insert into public.automacao_execucoes (escritorio_id, regra_id, evento_id, caso_id, chave, situacao, log)
    values (r.escritorio_id, r.id, p_evento, p_caso, p_chave, 'pulou', jsonb_build_array(jsonb_build_object('em', now(), 'texto', 'já rodou neste caso há menos de 1 minuto')))
    on conflict (chave) do nothing;
    return null;
  end if;
  insert into public.automacao_execucoes (escritorio_id, regra_id, evento_id, caso_id, chave, contexto)
  values (r.escritorio_id, r.id, p_evento, p_caso, p_chave, jsonb_build_object('evento', coalesce(p_dados, '{}'::jsonb)))
  on conflict (chave) do nothing returning id into v_id;
  if v_id is not null then
    update public.automacao_regras set rodou_em = now(), execucoes_total = execucoes_total + 1 where id = r.id;
  end if;
  return v_id;
end $$;

-- 10) A rotina. p_esc = null: todos os escritórios (pg_cron); com escritório: só ele (app aberto). ----------------
create or replace function public.hiadv80_processar(p_esc uuid default null, p_max int default 300) returns int
language plpgsql security definer set search_path to 'public' as $$
declare ev record; r public.automacao_regras; t record; v_id bigint; v_total int := 0; v_area text; x record; v_esc uuid; v_volta int;
begin
  if not pg_try_advisory_xact_lock(80080, coalesce(hashtext(p_esc::text), 0)) then return 0; end if;

  -- a) gatilhos de tempo, no máximo a cada 10 minutos por escritório
  for v_esc in select distinct rr.escritorio_id from public.automacao_regras rr
                where rr.ativo and (p_esc is null or rr.escritorio_id = p_esc)
                  and (public.hiadv80_gatilhos() -> (rr.gatilho ->> 'tipo') ->> 'tempo')::boolean loop
    if exists (select 1 from public.automacao_motor_estado m where m.escritorio_id = v_esc and m.varreu_tempo_em > now() - interval '10 minutes') then continue; end if;
    insert into public.automacao_motor_estado (escritorio_id, varreu_tempo_em) values (v_esc, now())
    on conflict (escritorio_id) do update set varreu_tempo_em = now();
    for r in select * from public.automacao_regras rr where rr.escritorio_id = v_esc and rr.ativo
              and (public.hiadv80_gatilhos() -> (rr.gatilho ->> 'tipo') ->> 'tempo')::boolean loop
      for t in select * from public.hiadv80_tempo(r) limit 200 loop
        v_id := public.hiadv80_abrir(r, null, t.caso_id, 'r:' || r.id || ':t:' || coalesce(t.alvo_id::text, '') || ':' || t.marca, t.dados, 0);
        if v_id is not null then perform public.hiadv80_executar(v_id); v_total := v_total + 1; end if;
      end loop;
    end loop;
  end loop;

  -- b) eventos novos da fila; até 5 voltas, para a cascata (evento gerado por uma ação) andar na mesma rodada
  for v_volta in 1..5 loop
  if not exists (select 1 from public.automacao_eventos e where e.processado_em is null and (p_esc is null or e.escritorio_id = p_esc)) then exit; end if;
  for ev in select * from public.automacao_eventos e where e.processado_em is null and (p_esc is null or e.escritorio_id = p_esc)
             order by e.id limit p_max for update skip locked loop
    select k.via into v_area from public.casos k where k.id = ev.caso_id;
    v_area := coalesce(v_area, ev.dados ->> 'area');
    for r in select * from public.automacao_regras rr where rr.escritorio_id = ev.escritorio_id and rr.ativo
              and coalesce(rr.ligada_em, rr.criado_em) <= ev.criado_em order by rr.criado_em loop
      if not public.hiadv80_combina(r, ev.tipo, ev.dados, v_area) then continue; end if;
      if r.area is not null and v_area is distinct from r.area then continue; end if;
      if ev.regra_origem = r.id then continue; end if;  -- uma regra não dispara a si mesma
      v_id := public.hiadv80_abrir(r, ev.id, ev.caso_id, 'r:' || r.id || ':e:' || ev.id, ev.dados, ev.profundidade);
      if v_id is not null then perform public.hiadv80_executar(v_id); v_total := v_total + 1; end if;
    end loop;
    update public.automacao_eventos set processado_em = now() where id = ev.id;
  end loop;
  end loop;

  -- c) execuções que terminaram de esperar
  for x in select id from public.automacao_execucoes where situacao = 'esperando' and retomar_em <= now()
            and (p_esc is null or escritorio_id = p_esc) order by retomar_em limit p_max loop
    perform public.hiadv80_executar(x.id);
  end loop;

  -- d) limpeza: eventos processados há mais de 60 dias
  delete from public.automacao_eventos where processado_em < now() - interval '60 days' and (p_esc is null or escritorio_id = p_esc);
  return v_total;
end $$;

-- 11) Para a tela ------------------------------------------------------------------------------------------------
create or replace function public.motor_listar() returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio();
begin
  if not public.is_equipe() or v_esc is null then return json_build_object('regras', '[]'::json); end if;
  return json_build_object(
    'gestor', public.meu_papel() in ('master', 'code'),
    'regras', coalesce((select json_agg(json_build_object('id', r.id, 'nome', r.nome, 'area', r.area, 'gatilho', r.gatilho, 'condicoes', r.condicoes, 'acoes', r.acoes,
        'ativo', r.ativo, 'simulada_em', r.simulada_em, 'simulada_ok', r.simulada_assinatura = public.hiadv80_assinatura(r), 'simulada_total', r.simulada_total,
        'ligada_em', r.ligada_em, 'ligada_por', r.ligada_por, 'rodou_em', r.rodou_em, 'execucoes_total', r.execucoes_total,
        'ultimo_erro', r.ultimo_erro, 'ultimo_erro_em', r.ultimo_erro_em) order by r.criado_em)
      from public.automacao_regras r where r.escritorio_id = v_esc), '[]'::json),
    'areas', coalesce((select json_agg(json_build_object('area', ea.area, 'etapas', coalesce((select json_agg(s.status order by s.ordem) from public.fluxo_status s where s.area = ea.area), '[]'::json),
        'campos', coalesce((select json_agg(json_build_object('chave', ac.chave, 'rotulo', ac.rotulo, 'tipo', ac.tipo, 'opcoes', ac.opcoes) order by ac.ordem)
                            from public.area_campos ac where ac.area = ea.area and coalesce(ac.ativo, true)), '[]'::json)) order by ea.area)
      from public.escritorio_areas ea where ea.escritorio_id = v_esc and ea.ativa), '[]'::json),
    'equipe', coalesce((select json_agg(json_build_object('email', lower(q.email), 'nome', coalesce(to_jsonb(q) ->> 'nome', q.email)) order by q.email)
      from public.equipe q where q.escritorio_id = v_esc and coalesce(q.ativo, true)), '[]'::json),
    'tipos', coalesce((select json_agg(json_build_object('id', tt.id, 'nome', tt.nome) order by tt.nome) from public.tarefa_tipos tt where tt.escritorio_id = v_esc and coalesce(to_jsonb(tt) ->> 'ativo', 'true') = 'true'), '[]'::json),
    'workflows', coalesce((select json_agg(json_build_object('id', s.id, 'nome', s.nome) order by s.ordem, s.nome) from public.tarefa_sequencias s where s.escritorio_id = v_esc and s.ativo), '[]'::json));
end $$;

create or replace function public.motor_salvar(p jsonb) returns json
language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_email text := lower(auth.jwt() ->> 'email'); v record; r public.automacao_regras; v_id uuid; v_mudou boolean;
begin
  if public.meu_papel() is null or public.meu_papel() not in ('master', 'code') then return json_build_object('ok', false, 'erro', 'Só o gestor cria e muda automações.'); end if;
  select * into v from public.hiadv80_validar(v_esc, p);
  if v.erro is not null then return json_build_object('ok', false, 'erro', v.erro); end if;
  v_id := nullif(p ->> 'id', '')::uuid;
  if v_id is null then
    insert into public.automacao_regras (escritorio_id, nome, area, gatilho, condicoes, acoes, criado_por, atualizado_por)
    values (v_esc, v.regra ->> 'nome', v.regra ->> 'area', v.regra -> 'gatilho', v.regra -> 'condicoes', v.regra -> 'acoes', v_email, v_email)
    returning id into v_id;
    insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'automacao', 'criou', v.regra ->> 'nome', v_esc);
    return json_build_object('ok', true, 'id', v_id);
  end if;
  select * into r from public.automacao_regras where id = v_id and escritorio_id = v_esc for update;
  if r.id is null then return json_build_object('ok', false, 'erro', 'Automação não encontrada.'); end if;
  v_mudou := r.area is distinct from v.regra ->> 'area' or r.gatilho <> v.regra -> 'gatilho' or r.condicoes <> v.regra -> 'condicoes' or r.acoes <> v.regra -> 'acoes';
  update public.automacao_regras set nome = v.regra ->> 'nome', area = v.regra ->> 'area', gatilho = v.regra -> 'gatilho', condicoes = v.regra -> 'condicoes',
    acoes = v.regra -> 'acoes', atualizado_em = now(), atualizado_por = v_email,
    ativo = case when v_mudou then false else ativo end, pausada_em = case when v_mudou and r.ativo then now() else pausada_em end,
    pausada_por = case when v_mudou and r.ativo then v_email else pausada_por end
   where id = v_id;
  if v_mudou then
    insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'automacao', case when r.ativo then 'mudou e pausou' else 'mudou' end, v.regra ->> 'nome', v_esc);
  end if;
  return json_build_object('ok', true, 'id', v_id, 'pausou', v_mudou and r.ativo);
end $$;

-- Simular: o que teria acontecido nos últimos 30 dias, sem gravar nada (só a marca da simulação).
create or replace function public.motor_simular(p_id uuid) returns json
language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); r public.automacao_regras; h record; v_ctx jsonb; v_total int := 0; v_itens jsonb := '[]'::jsonb; v_area text;
        v_tempo boolean; v_desde timestamptz := now() - interval '30 days';
begin
  if public.meu_papel() is null or public.meu_papel() not in ('master', 'code') then return json_build_object('ok', false, 'erro', 'Só o gestor simula e liga automações.'); end if;
  select * into r from public.automacao_regras where id = p_id and escritorio_id = v_esc;
  if r.id is null then return json_build_object('ok', false, 'erro', 'Automação não encontrada.'); end if;
  v_tempo := (public.hiadv80_gatilhos() -> (r.gatilho ->> 'tipo') ->> 'tempo')::boolean;
  for h in (select t.caso_id, t.dados, t.quando from public.hiadv80_tempo(r) t where v_tempo limit 500)
           union all
           (select x.caso_id, x.dados, x.quando from public.hiadv80_historico(r, v_desde) x where not v_tempo order by x.quando desc limit 500) loop
    select k.via into v_area from public.casos k where k.id = h.caso_id;
    v_area := coalesce(v_area, h.dados ->> 'area');
    if not v_tempo and not public.hiadv80_combina(r, r.gatilho ->> 'tipo', h.dados, v_area) then continue; end if;
    if r.area is not null and v_area is distinct from r.area then continue; end if;
    v_ctx := public.hiadv80_contexto(h.caso_id, h.dados);
    if not public.hiadv80_condicoes_ok(r.condicoes, v_ctx) then continue; end if;
    v_total := v_total + 1;
    if v_total <= 20 then
      v_itens := v_itens || jsonb_build_array(jsonb_build_object('quando', h.quando, 'cliente', v_ctx #>> '{caso,cliente}', 'etapa', v_ctx #>> '{caso,etapa}',
        'texto', coalesce(left(h.dados ->> 'texto', 140), h.dados ->> 'para')));
    end if;
  end loop;
  update public.automacao_regras set simulada_em = now(), simulada_assinatura = public.hiadv80_assinatura(r), simulada_total = v_total where id = r.id;
  return json_build_object('ok', true, 'total', v_total, 'itens', v_itens, 'tempo', v_tempo);
end $$;

create or replace function public.motor_ligar(p_id uuid, p_ativo boolean, p_confirmo boolean default false) returns json
language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_email text := lower(auth.jwt() ->> 'email'); r public.automacao_regras;
begin
  if public.meu_papel() is null or public.meu_papel() not in ('master', 'code') then return json_build_object('ok', false, 'erro', 'Só o gestor simula e liga automações.'); end if;
  select * into r from public.automacao_regras where id = p_id and escritorio_id = v_esc for update;
  if r.id is null then return json_build_object('ok', false, 'erro', 'Automação não encontrada.'); end if;
  if p_ativo then
    if not coalesce(p_confirmo, false) then return json_build_object('ok', false, 'erro', 'Confirme para ligar.'); end if;
    if r.simulada_em is null or r.simulada_em < now() - interval '24 hours' or r.simulada_assinatura is distinct from public.hiadv80_assinatura(r) then
      return json_build_object('ok', false, 'erro', 'Simule esta automação antes de ligar.');
    end if;
    if not r.ativo then
      update public.automacao_regras set ativo = true, ligada_em = now(), ligada_por = v_email where id = r.id;
      insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'automacao', 'ligou', r.nome, v_esc);
    end if;
  elsif r.ativo then
    update public.automacao_regras set ativo = false, pausada_em = now(), pausada_por = v_email where id = r.id;
    insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'automacao', 'pausou', r.nome, v_esc);
  end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.motor_apagar(p_id uuid) returns json
language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_email text := lower(auth.jwt() ->> 'email'); r public.automacao_regras;
begin
  if public.meu_papel() is null or public.meu_papel() not in ('master', 'code') then return json_build_object('ok', false, 'erro', 'Só o gestor apaga automações.'); end if;
  select * into r from public.automacao_regras where id = p_id and escritorio_id = v_esc;
  if r.id is null then return json_build_object('ok', false, 'erro', 'Automação não encontrada.'); end if;
  if r.ativo then return json_build_object('ok', false, 'erro', 'Pause antes de apagar.'); end if;
  delete from public.automacao_regras where id = r.id;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'automacao', 'apagou', r.nome || ' ' || r.gatilho::text || ' ' || r.acoes::text, v_esc);
  return json_build_object('ok', true);
end $$;

create or replace function public.motor_execucoes(p_regra uuid default null, p_limite int default 30) returns json
language sql stable security definer set search_path to 'public' as $$
  select coalesce(json_agg(x order by x.criado_em desc), '[]'::json) from (
    select e.id, e.regra_id, r.nome as regra, e.caso_id, (select cl.nome from public.casos k join public.clientes cl on cl.id = k.cliente_id where k.id = e.caso_id) as cliente,
           e.situacao, e.retomar_em, e.log, e.criado_em
      from public.automacao_execucoes e join public.automacao_regras r on r.id = e.regra_id
     where e.escritorio_id = public.meu_escritorio() and public.is_equipe() and (p_regra is null or e.regra_id = p_regra)
     order by e.criado_em desc limit least(greatest(coalesce(p_limite, 30), 1), 100)) x
$$;

-- O app chama ao abrir: no máximo 1 vez por minuto por escritório (funciona sem pg_cron).
create or replace function public.motor_rodar() returns json
language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_n int;
begin
  if v_esc is null or not public.is_equipe() then return json_build_object('ok', false); end if;
  if not exists (select 1 from public.automacao_regras where escritorio_id = v_esc and ativo)
     and not exists (select 1 from public.automacao_execucoes where escritorio_id = v_esc and situacao = 'esperando') then
    return json_build_object('ok', true, 'rodou', 0);
  end if;
  if exists (select 1 from public.automacao_motor_estado where escritorio_id = v_esc and rodou_em > now() - interval '1 minute') then
    return json_build_object('ok', true, 'rodou', 0, 'pulou', true);
  end if;
  insert into public.automacao_motor_estado (escritorio_id, rodou_em) values (v_esc, now())
  on conflict (escritorio_id) do update set rodou_em = now();
  v_n := public.hiadv80_processar(v_esc, 300);
  return json_build_object('ok', true, 'rodou', v_n);
end $$;

revoke all on function public.hiadv80_validar(uuid, jsonb), public.hiadv80_contexto(uuid, jsonb), public.hiadv80_emitir(uuid, text, uuid, uuid, jsonb),
  public.hiadv80_tempo(public.automacao_regras), public.hiadv80_historico(public.automacao_regras, timestamptz),
  public.hiadv80_pessoa(uuid, jsonb, jsonb, uuid), public.hiadv80_tarefa(uuid, jsonb, text, text, text, uuid, text, text, date),
  public.hiadv80_acao(public.automacao_regras, bigint, int, jsonb, jsonb), public.hiadv80_executar(bigint),
  public.hiadv80_abrir(public.automacao_regras, bigint, uuid, text, jsonb, int), public.hiadv80_processar(uuid, int),
  public.hiadv80_texto(text, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.motor_listar(), public.motor_salvar(jsonb), public.motor_simular(uuid), public.motor_ligar(uuid, boolean, boolean),
  public.motor_apagar(uuid), public.motor_execucoes(uuid, int), public.motor_rodar() from public, anon;
grant execute on function public.motor_listar(), public.motor_salvar(jsonb), public.motor_simular(uuid), public.motor_ligar(uuid, boolean, boolean),
  public.motor_apagar(uuid), public.motor_execucoes(uuid, int), public.motor_rodar() to authenticated;

commit;

-- ---------------------------------------------------------------- agendador (opcional; sem ele, o app roda ao abrir)
-- Se o projeto tiver a extensão pg_cron ligada, a rotina roda a cada minuto para todos os escritórios:
-- select cron.schedule('hiadv-motor-automacoes', '* * * * *', $c$ select public.hiadv80_processar(null, 500) $c$);

-- ---------------------------------------------------------------- conferência (rodar no TESTE depois de aplicar: tudo true)
create or replace function public.hiadv80_conferir() returns table (item text, ok boolean) language sql stable set search_path = public as $$
  select 'galeria sem limite', public.hiadv_automacoes_limite() is null
  union all select 'condição igual sem acento', public.hiadv80_condicoes_ok('{"modo":"todas","itens":[{"campo":"caso.produto","op":"igual","valor":"Auxilio-acidente"}]}', '{"caso":{"produto":"Auxílio-acidente"}}')
  union all select 'condição qualquer uma', public.hiadv80_condicoes_ok('{"modo":"qualquer","itens":[{"campo":"caso.etapa","op":"igual","valor":"X"},{"campo":"caso.dias_na_etapa","op":"maior","valor":"5"}]}', '{"caso":{"etapa":"Y","dias_na_etapa":9}}')
  union all select 'condição todas falha', not public.hiadv80_condicoes_ok('{"modo":"todas","itens":[{"campo":"caso.etapa","op":"igual","valor":"X"},{"campo":"caso.dias_na_etapa","op":"maior","valor":"5"}]}', '{"caso":{"etapa":"Y","dias_na_etapa":9}}')
  union all select 'campo vazio', public.hiadv80_condicoes_ok('{"itens":[{"campo":"campo.cid","op":"vazio"}]}', '{"campo":{}}')
  union all select 'eventos fechados', not has_table_privilege('authenticated', 'public.automacao_eventos', 'select')
  union all select 'regras sem gravação direta', not has_table_privilege('authenticated', 'public.automacao_regras', 'insert')
  union all select 'rotina só do servidor', not has_function_privilege('authenticated', 'public.hiadv80_processar(uuid,integer)', 'execute')
  union all select 'anon sem motor', not has_function_privilege('anon', 'public.motor_salvar(jsonb)', 'execute')
  union all select 'gatilho em casos', exists (select 1 from pg_trigger where tgname = 'hiadv80_ev_casos')
  union all select 'gatilho em tarefas', exists (select 1 from pg_trigger where tgname = 'hiadv80_ev_tarefas') $$;
-- select * from public.hiadv80_conferir();
