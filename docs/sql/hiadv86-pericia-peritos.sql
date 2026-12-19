-- HiAdv 86 (19/12/2026): perícia médica com cadastro de peritos, conferência da especialidade, preparo,
-- avaliação do laudo e painel de peritos.
--
-- 1) Tabela peritos: o escritório cadastra os peritos com quem trabalha (nome, CRM/UF, RQE, especialidades e onde
--    atua). Nada vem pré-carregado: os dados são digitados pelo próprio escritório. Só o escritório dono vê.
-- 2) Colunas novas em pericias: perito, vara, justiça, CIDs da inicial, data da intimação da nomeação, preparo
--    (lista de marcar), entrega e conclusão do laudo, avaliação (cinco perguntas), intimação do laudo e o resultado
--    da impugnação. Nenhuma coluna existente muda.
-- 3) Funções: peritos_lista, perito_salvar, pericia_ficha, pericia_perito_salvar, pericia_preparo_salvar,
--    pericia_laudo_avaliar, pericia_impugnacao_salvar, pericia_tarefa_criar e pericias_de_peritos (base do painel
--    e da lista "Laudos do mesmo perito").
--    Prazo das tarefas: dias úteis pela contagem do servidor (hiadv_dias_uteis, com feriados e recesso).
--    Impugnar a nomeação, quesitos e assistente técnico: 15 dias úteis da intimação da nomeação (CPC, art. 465, § 1º).
--    Manifestação sobre o laudo: 15 dias úteis da intimação do laudo (CPC, art. 477, § 1º). O escritório pode mudar
--    os dias (no JEF, por exemplo) antes de criar a tarefa.
--
-- APLICAR PRIMEIRO NO PROJETO DE TESTE. Produção só com autorização dos gestores.
-- Depende de: meu_escritorio(), is_equipe(), hiadv_pode(text,text), hiadv_so_meus(text), hiadv_meus_casos(),
--   hiadv_dias_uteis(date,int,text) (hiadv47), pericias (com caso_id, hiadv51), casos, clientes, tarefas
--   (chave única, caso_id, prazo_fatal), equipe, auditoria.
-- Idempotente: pode rodar de novo. Desfazer: bloco no fim.

begin;

-- ---------------------------------------------------------------- 1) peritos
create table if not exists public.peritos (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  nome text not null check (length(btrim(nome)) between 2 and 160),
  crm text check (crm is null or crm ~ '^[0-9]{1,10}$'),
  crm_uf text check (crm_uf is null or crm_uf ~ '^[A-Z]{2}$'),
  rqe text check (rqe is null or length(rqe) <= 40),
  especialidades text[] not null default '{}',
  atuacao text check (atuacao is null or length(atuacao) <= 300),
  observacao text check (observacao is null or length(observacao) <= 1000),
  ativo boolean not null default true,
  criado_por text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index if not exists peritos_crm_unico on public.peritos (escritorio_id, crm_uf, crm) where crm is not null;
create index if not exists peritos_escritorio on public.peritos (escritorio_id);
alter table public.peritos enable row level security;
drop policy if exists peritos_ler on public.peritos;
create policy peritos_ler on public.peritos for select to authenticated
  using (escritorio_id = public.meu_escritorio() and public.is_equipe());
revoke insert, update, delete on public.peritos from anon, authenticated;

-- ---------------------------------------------------------------- 2) colunas da perícia
alter table public.pericias
  add column if not exists perito_id uuid references public.peritos(id) on delete set null,
  add column if not exists vara text,
  add column if not exists justica text,
  add column if not exists cids text[] not null default '{}',
  add column if not exists nomeacao_intimada_em date,
  add column if not exists preparo jsonb not null default '{}'::jsonb,
  add column if not exists laudo_entregue_em date,
  add column if not exists laudo_intimado_em date,
  add column if not exists laudo_conclusao text,
  add column if not exists laudo_avaliacao jsonb,
  add column if not exists laudo_avaliado_por text,
  add column if not exists laudo_avaliado_em timestamptz,
  add column if not exists impugnacao_resultado text;

do $$ begin
  alter table public.pericias add constraint pericias_laudo_conclusao_ck check (laudo_conclusao is null or laudo_conclusao in ('favoravel', 'parcial', 'desfavoravel'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.pericias add constraint pericias_impugnacao_ck check (impugnacao_resultado is null or impugnacao_resultado in ('nao_impugnado', 'pendente', 'acolhida', 'rejeitada'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.pericias add constraint pericias_justica_ck check (justica is null or justica in ('federal', 'estadual'));
exception when duplicate_object then null; end $$;
create index if not exists pericias_perito on public.pericias (perito_id) where perito_id is not null;

-- Especialidades aceitas (as chaves que o app usa; o rótulo fica no app).
create or replace function public.hiadv86_especialidades_validas(p text[]) returns boolean
language sql immutable as $$
  select coalesce(bool_and(e = any (array['ortopedia', 'cirurgia_mao', 'medicina_trabalho', 'pericia_medica', 'clinica_medica',
    'neurologia', 'neurocirurgia', 'psiquiatria', 'reumatologia', 'fisiatria', 'oftalmologia', 'otorrino', 'cardiologia',
    'angiologia', 'pneumologia', 'oncologia', 'dermatologia', 'cirurgia_plastica', 'endocrinologia', 'infectologia', 'outra'])), true)
  from unnest(coalesce(p, '{}')) e
$$;

-- A perícia do escritório, ou null.
create or replace function public.hiadv86_pericia(p_id uuid) returns public.pericias
language sql stable security definer set search_path to 'public' as $$
  select p.* from public.pericias p where p.id = p_id and p.escritorio_id = public.meu_escritorio() and public.is_equipe()
$$;
revoke all on function public.hiadv86_pericia(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- 3) peritos: lista e cadastro
create or replace function public.peritos_lista()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio();
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', x.id, 'nome', x.nome, 'crm', x.crm, 'crm_uf', x.crm_uf, 'rqe', x.rqe, 'especialidades', to_jsonb(x.especialidades),
      'atuacao', x.atuacao, 'observacao', x.observacao, 'ativo', x.ativo,
      'pericias', (select count(*) from public.pericias p where p.perito_id = x.id and p.escritorio_id = esc))
      order by x.ativo desc, x.nome)
    from public.peritos x where x.escritorio_id = esc), '[]'::jsonb);
end $$;

create or replace function public.perito_salvar(p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); v_id uuid := nullif(p ->> 'id', '')::uuid;
  v_nome text := btrim(coalesce(p ->> 'nome', '')); v_crm text := nullif(ltrim(regexp_replace(coalesce(p ->> 'crm', ''), '\D', '', 'g'), '0'), '');  -- "00123" = "123"
  v_uf text := nullif(upper(btrim(coalesce(p ->> 'crm_uf', ''))), ''); v_esp text[];
begin
  if esc is null or not public.is_equipe() or not public.hiadv_pode('agenda', 'editar') then
    return jsonb_build_object('ok', false, 'erro', 'Sem acesso para cadastrar peritos. Peça ao administrador do escritório.');
  end if;
  if length(v_nome) < 2 or length(v_nome) > 160 then return jsonb_build_object('ok', false, 'erro', 'Informe o nome do perito.'); end if;
  if v_crm is not null and (length(v_crm) > 10 or v_uf is null or v_uf !~ '^[A-Z]{2}$') then
    return jsonb_build_object('ok', false, 'erro', 'Confira o CRM e a UF.'); end if;
  select coalesce(array_agg(distinct e), '{}') into v_esp from jsonb_array_elements_text(coalesce(p -> 'especialidades', '[]'::jsonb)) e;
  if not public.hiadv86_especialidades_validas(v_esp) then return jsonb_build_object('ok', false, 'erro', 'Especialidade desconhecida.'); end if;
  if v_crm is not null and exists (select 1 from public.peritos x where x.escritorio_id = esc and x.crm = v_crm and x.crm_uf = v_uf and x.id is distinct from v_id) then
    return jsonb_build_object('ok', false, 'erro', 'Já existe um perito com este CRM.'); end if;

  if v_id is null then
    insert into public.peritos (escritorio_id, nome, crm, crm_uf, rqe, especialidades, atuacao, observacao, criado_por)
    values (esc, v_nome, v_crm, case when v_crm is null then null else v_uf end, nullif(left(btrim(coalesce(p ->> 'rqe', '')), 40), ''), v_esp,
            nullif(left(btrim(coalesce(p ->> 'atuacao', '')), 300), ''), nullif(left(btrim(coalesce(p ->> 'observacao', '')), 1000), ''), eu)
    returning id into v_id;
  else
    update public.peritos set nome = v_nome, crm = v_crm, crm_uf = case when v_crm is null then null else v_uf end,
      rqe = nullif(left(btrim(coalesce(p ->> 'rqe', '')), 40), ''), especialidades = v_esp,
      atuacao = nullif(left(btrim(coalesce(p ->> 'atuacao', '')), 300), ''), observacao = nullif(left(btrim(coalesce(p ->> 'observacao', '')), 1000), ''),
      ativo = coalesce((p ->> 'ativo')::boolean, ativo), atualizado_em = now()
    where id = v_id and escritorio_id = esc;
    if not found then return jsonb_build_object('ok', false, 'erro', 'Perito não encontrado.'); end if;
  end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'peritos', 'salvou perito', v_id::text, esc);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- ---------------------------------------------------------------- 4) ficha da perícia
create or replace function public.pericia_ficha(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); x public.pericias; k public.casos; sug text[]; v_auto jsonb := '{}'::jsonb; v_docs jsonb;
begin
  x := public.hiadv86_pericia(p_id);
  if x.id is null then return jsonb_build_object('ok', false, 'erro', 'Perícia não encontrada.'); end if;
  select * into k from public.casos where id = x.caso_id and escritorio_id = esc;
  -- Preparo marcado sozinho (só leitura: nada é gravado). Quesitos e assistente: a tarefa da perícia foi concluída.
  select coalesce(jsonb_object_agg(split_part(t.chave, ':', 3), 'Tarefa concluída'), '{}'::jsonb) into v_auto
    from public.tarefas t where t.escritorio_id = esc and t.status = 'feita'
     and t.chave in ('pericia:' || x.id || ':quesitos', 'pericia:' || x.id || ':assistente');
  -- Documentos do cliente: arquivo do tipo certo na aba Documentos do caso (caso_anexos, hiadv53), quando existir.
  if x.caso_id is not null and to_regclass('public.caso_anexos') is not null then
    execute $q$
      select coalesce(jsonb_object_agg(item, nome), '{}'::jsonb) from (
        select distinct on (item) item, a.nome from public.caso_anexos a
        cross join lateral (values
          ('exames', a.categoria = 'exame' or a.nome ~* '(exame|raio|\mrx\M|resson|tomogra|ultrass|ecograf|eletroneuro|densitometr)'),
          ('laudos', a.categoria in ('laudo', 'atestado') or a.nome ~* '(laudo|atestado|relat[oó]rio m[eé]dico)'),
          ('receitas', a.nome ~* 'receit'),
          ('cat', a.nome ~* '(\mcat\M|comunica[cç][aã]o de acidente)')) v(item, bate)
        where a.caso_id = $1 and a.escritorio_id = $2 and a.removido_em is null and v.bate
        order by item, a.criado_em desc) d
    $q$ into v_docs using x.caso_id, esc;
    v_auto := v_auto || jsonb_strip_nulls(coalesce(v_docs, '{}'::jsonb) - 'quesitos' - 'assistente');
  end if;
  -- CIDs já informados em outra perícia do mesmo caso: sugestão para não digitar de novo.
  if coalesce(array_length(x.cids, 1), 0) = 0 and x.caso_id is not null then
    select p.cids into sug from public.pericias p where p.caso_id = x.caso_id and p.escritorio_id = esc and p.id <> x.id
      and coalesce(array_length(p.cids, 1), 0) > 0 order by p.data_hora desc limit 1;
  end if;
  return jsonb_build_object('ok', true,
    'id', x.id, 'tipo', x.tipo, 'data_hora', x.data_hora, 'status', x.status, 'caso_id', x.caso_id, 'area', k.via,
    'perito_id', x.perito_id, 'vara', x.vara, 'justica', coalesce(x.justica, case when k.via = 'judicial' then 'federal' end),
    'cids', to_jsonb(x.cids), 'cids_sugeridos', to_jsonb(coalesce(sug, '{}')), 'nomeacao_intimada_em', x.nomeacao_intimada_em,
    'preparo', x.preparo, 'preparo_auto', v_auto, 'laudo_entregue_em', x.laudo_entregue_em, 'laudo_intimado_em', x.laudo_intimado_em,
    'laudo_conclusao', x.laudo_conclusao, 'laudo_avaliacao', x.laudo_avaliacao, 'impugnacao_resultado', x.impugnacao_resultado,
    'tarefas', coalesce((select jsonb_agg(jsonb_build_object('tipo', split_part(t.chave, ':', 3), 'id', t.id, 'prazo', coalesce(t.prazo_fatal, t.prazo), 'status', t.status))
       from public.tarefas t where t.escritorio_id = esc and t.chave like 'pericia:' || x.id || ':%'), '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------- 5) gravações na perícia
create or replace function public.pericia_perito_salvar(p_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); x public.pericias;
  v_perito uuid := nullif(p ->> 'perito_id', '')::uuid; v_cids text[]; v_just text := nullif(p ->> 'justica', '');
  v_intim date := nullif(p ->> 'nomeacao_intimada_em', '')::date;
begin
  if not public.hiadv_pode('agenda', 'editar') then return jsonb_build_object('ok', false, 'erro', 'Sem acesso para editar a perícia.'); end if;
  x := public.hiadv86_pericia(p_id);
  if x.id is null then return jsonb_build_object('ok', false, 'erro', 'Perícia não encontrada.'); end if;
  if v_perito is not null and not exists (select 1 from public.peritos r where r.id = v_perito and r.escritorio_id = esc) then
    return jsonb_build_object('ok', false, 'erro', 'Perito não encontrado.'); end if;
  if v_just is not null and v_just not in ('federal', 'estadual') then return jsonb_build_object('ok', false, 'erro', 'Escolha a Justiça.'); end if;
  if v_intim is not null and (v_intim > current_date + 1 or v_intim < current_date - 3650) then return jsonb_build_object('ok', false, 'erro', 'Confira a data da intimação.'); end if;
  select coalesce(array_agg(distinct upper(c)), '{}') into v_cids from jsonb_array_elements_text(coalesce(p -> 'cids', '[]'::jsonb)) c;
  if exists (select 1 from unnest(v_cids) c where c !~ '^[A-Z][0-9]{2}(\.[0-9A-Z]{1,2})?$') or coalesce(array_length(v_cids, 1), 0) > 12 then
    return jsonb_build_object('ok', false, 'erro', 'Confira os CIDs (ex.: S82.1, M75).'); end if;
  update public.pericias set perito_id = v_perito, vara = nullif(left(btrim(coalesce(p ->> 'vara', '')), 160), ''),
    justica = v_just, cids = v_cids, nomeacao_intimada_em = v_intim where id = x.id;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'agenda', 'perícia: perito e CIDs', x.id::text, esc);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.pericia_preparo_salvar(p_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare x public.pericias; v jsonb := '{}'::jsonb; c text;
begin
  if not public.hiadv_pode('agenda', 'editar') then return jsonb_build_object('ok', false, 'erro', 'Sem acesso para editar a perícia.'); end if;
  x := public.hiadv86_pericia(p_id);
  if x.id is null then return jsonb_build_object('ok', false, 'erro', 'Perícia não encontrada.'); end if;
  -- Só as chaves conhecidas, só verdadeiro ou falso.
  foreach c in array array['quesitos', 'assistente', 'exames', 'laudos', 'receitas', 'cat', 'orientado'] loop
    if jsonb_typeof(p -> c) = 'boolean' then v := v || jsonb_build_object(c, (p ->> c)::boolean); end if;
  end loop;
  update public.pericias set preparo = v where id = x.id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.pericia_laudo_avaliar(p_id uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); x public.pericias; av jsonb := '{}'::jsonb; c text;
  v_concl text := nullif(p ->> 'conclusao', ''); v_ent date := nullif(p ->> 'entregue_em', '')::date; v_int date := nullif(p ->> 'intimado_em', '')::date;
begin
  if not public.hiadv_pode('agenda', 'editar') then return jsonb_build_object('ok', false, 'erro', 'Sem acesso para editar a perícia.'); end if;
  x := public.hiadv86_pericia(p_id);
  if x.id is null then return jsonb_build_object('ok', false, 'erro', 'Perícia não encontrada.'); end if;
  if v_concl is null or v_concl not in ('favoravel', 'parcial', 'desfavoravel') then return jsonb_build_object('ok', false, 'erro', 'Escolha a conclusão do laudo.'); end if;
  if v_ent is null or v_ent > current_date + 1 then return jsonb_build_object('ok', false, 'erro', 'Informe quando o laudo foi entregue.'); end if;
  if v_ent < (x.data_hora at time zone 'America/Sao_Paulo')::date then return jsonb_build_object('ok', false, 'erro', 'O laudo não pode ser anterior à perícia.'); end if;
  if v_int is not null and v_int < v_ent then return jsonb_build_object('ok', false, 'erro', 'A intimação não pode ser antes da entrega do laudo.'); end if;
  foreach c in array array['respondeu_quesitos', 'examinou_membro', 'conclusao_coerente', 'considerou_exames', 'analisou_profissao'] loop
    if jsonb_typeof(p -> 'respostas' -> c) = 'boolean' then av := av || jsonb_build_object(c, (p -> 'respostas' ->> c)::boolean); end if;
  end loop;
  update public.pericias set laudo_conclusao = v_concl, laudo_entregue_em = v_ent, laudo_intimado_em = v_int,
    laudo_avaliacao = av || jsonb_build_object('nota', nullif(left(btrim(coalesce(p ->> 'nota', '')), 1000), '')),
    laudo_avaliado_por = eu, laudo_avaliado_em = now(),
    impugnacao_resultado = coalesce(impugnacao_resultado, case when v_concl = 'favoravel' then 'nao_impugnado' else 'pendente' end)
  where id = x.id;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'agenda', 'avaliou laudo', x.id::text, esc);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.pericia_impugnacao_salvar(p_id uuid, p_resultado text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); x public.pericias;
begin
  if not public.hiadv_pode('agenda', 'editar') then return jsonb_build_object('ok', false, 'erro', 'Sem acesso para editar a perícia.'); end if;
  x := public.hiadv86_pericia(p_id);
  if x.id is null then return jsonb_build_object('ok', false, 'erro', 'Perícia não encontrada.'); end if;
  if p_resultado not in ('nao_impugnado', 'pendente', 'acolhida', 'rejeitada') then return jsonb_build_object('ok', false, 'erro', 'Escolha o resultado.'); end if;
  update public.pericias set impugnacao_resultado = p_resultado where id = x.id;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'agenda', 'impugnação do laudo: ' || p_resultado, x.id::text, esc);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- 6) tarefas da perícia (prazo em dias úteis)
create or replace function public.pericia_tarefa_criar(p_id uuid, p_tipo text, p_inicio date, p_dias int default 15, p_responsavel text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); x public.pericias; k public.casos;
  v_fim date; v_tit text; v_det text; v_chave text; v_resp text := nullif(lower(btrim(coalesce(p_responsavel, ''))), ''); n int;
  v_cli text;
begin
  if not public.hiadv_pode('agenda', 'editar') then return jsonb_build_object('ok', false, 'erro', 'Sem acesso para criar tarefas.'); end if;
  x := public.hiadv86_pericia(p_id);
  if x.id is null then return jsonb_build_object('ok', false, 'erro', 'Perícia não encontrada.'); end if;
  if p_tipo not in ('impugnar_nomeacao', 'quesitos', 'assistente', 'manifestar_laudo') then return jsonb_build_object('ok', false, 'erro', 'Tarefa desconhecida.'); end if;
  if p_inicio is null or p_inicio > current_date + 1 or p_inicio < current_date - 365 then return jsonb_build_object('ok', false, 'erro', 'Informe a data da intimação.'); end if;
  if p_dias is null or p_dias < 1 or p_dias > 60 then return jsonb_build_object('ok', false, 'erro', 'Use de 1 a 60 dias úteis.'); end if;
  if v_resp is not null and not exists (select 1 from public.equipe e where e.escritorio_id = esc and lower(e.email) = v_resp) then v_resp := null; end if;
  select * into k from public.casos where id = x.caso_id and escritorio_id = esc;
  select nome into v_cli from public.clientes where id = x.cliente_id and escritorio_id = esc;

  v_fim := public.hiadv_dias_uteis(p_inicio, p_dias, coalesce(x.justica, 'federal'));
  v_tit := case p_tipo
    when 'impugnar_nomeacao' then 'Avaliar impugnação da nomeação do perito'
    when 'quesitos' then 'Apresentar quesitos da perícia'
    when 'assistente' then 'Indicar assistente técnico'
    else 'Manifestar sobre o laudo pericial' end || coalesce(' · ' || v_cli, '');
  v_det := case p_tipo
    when 'impugnar_nomeacao' then 'A especialidade do perito não bate com os CIDs do caso. Decidir se cabe impugnar (CPC, arts. 465 e 468, I).'
    when 'manifestar_laudo' then 'Prazo para manifestação sobre o laudo (CPC, art. 477, § 1º).'
    else 'Prazo contado da intimação da nomeação (CPC, art. 465, § 1º).' end
    || ' Contagem: ' || p_dias || ' dias úteis a partir de ' || to_char(p_inicio, 'DD/MM/YYYY') || '.';
  v_chave := 'pericia:' || x.id || ':' || p_tipo;

  insert into public.tarefas (tipo, titulo, detalhe, processo_id, cliente_id, caso_id, responsavel, prazo, prazo_fatal, origem, chave, escritorio_id, prioridade)
  values ('outro', left(v_tit, 200), v_det, k.processo_id, x.cliente_id, x.caso_id, coalesce(v_resp, x.responsavel, eu), v_fim, v_fim, 'auto', v_chave, esc, 'alta')
  on conflict (chave) do nothing;
  get diagnostics n = row_count;

  if p_tipo in ('impugnar_nomeacao', 'quesitos', 'assistente') and x.nomeacao_intimada_em is null then
    update public.pericias set nomeacao_intimada_em = p_inicio where id = x.id;
  elsif p_tipo = 'manifestar_laudo' and x.laudo_intimado_em is null then
    update public.pericias set laudo_intimado_em = p_inicio where id = x.id;
  end if;
  if n > 0 then
    insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'tarefas', 'criou tarefa da perícia: ' || p_tipo, x.id::text, esc);
  end if;
  return jsonb_build_object('ok', true, 'ja', n = 0, 'prazo', v_fim);
end $$;

-- ---------------------------------------------------------------- 7) base do painel e da prova emprestada
-- Uma linha por perícia com perito. O app soma por perito e por vara. Quem só vê "os meus" na Agenda
-- recebe só as perícias de que é responsável, que criou ou dos seus casos.
create or replace function public.pericias_de_peritos()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); so_meus boolean := coalesce(public.hiadv_so_meus('agenda'), false);
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'perito_id', p.perito_id, 'vara', p.vara, 'data_hora', p.data_hora, 'caso_id', p.caso_id,
      'cliente', (select c.nome from public.clientes c where c.id = p.cliente_id and c.escritorio_id = esc),
      'cids', to_jsonb(p.cids), 'entregue_em', p.laudo_entregue_em, 'conclusao', p.laudo_conclusao,
      'avaliacao', p.laudo_avaliacao, 'impugnacao', p.impugnacao_resultado) order by p.data_hora desc)
    from (select * from public.pericias q where q.escritorio_id = esc and q.perito_id is not null
            and (not so_meus or lower(q.responsavel) = eu or lower(q.criado_por) = eu or q.caso_id in (select public.hiadv_meus_casos()))
          order by q.data_hora desc limit 3000) p), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------- permissões
do $$
declare f text;
begin
  foreach f in array array['peritos_lista()', 'perito_salvar(jsonb)', 'pericia_ficha(uuid)', 'pericia_perito_salvar(uuid,jsonb)',
    'pericia_preparo_salvar(uuid,jsonb)', 'pericia_laudo_avaliar(uuid,jsonb)', 'pericia_impugnacao_salvar(uuid,text)',
    'pericia_tarefa_criar(uuid,text,date,int,text)', 'pericias_de_peritos()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

commit;

-- Conferência (logado como alguém da equipe do escritório de teste):
-- select public.peritos_lista();
-- select public.perito_salvar('{"nome":"Perito Teste","crm":"1","crm_uf":"SC","especialidades":["ortopedia"]}');
-- select public.pericia_ficha('<id de uma perícia>');
-- select public.pericia_tarefa_criar('<id>', 'quesitos', current_date, 15);  -- de novo devolve "ja": true

-- Desfazer:
-- begin;
-- drop function if exists public.pericias_de_peritos(), public.pericia_tarefa_criar(uuid,text,date,int,text),
--   public.pericia_impugnacao_salvar(uuid,text), public.pericia_laudo_avaliar(uuid,jsonb), public.pericia_preparo_salvar(uuid,jsonb),
--   public.pericia_perito_salvar(uuid,jsonb), public.pericia_ficha(uuid), public.perito_salvar(jsonb), public.peritos_lista(),
--   public.hiadv86_pericia(uuid), public.hiadv86_especialidades_validas(text[]);
-- alter table public.pericias drop constraint if exists pericias_laudo_conclusao_ck, drop constraint if exists pericias_impugnacao_ck,
--   drop constraint if exists pericias_justica_ck;
-- alter table public.pericias drop column if exists perito_id, drop column if exists vara, drop column if exists justica,
--   drop column if exists cids, drop column if exists nomeacao_intimada_em, drop column if exists preparo,
--   drop column if exists laudo_entregue_em, drop column if exists laudo_intimado_em, drop column if exists laudo_conclusao,
--   drop column if exists laudo_avaliacao, drop column if exists laudo_avaliado_por, drop column if exists laudo_avaliado_em,
--   drop column if exists impugnacao_resultado;
-- drop table if exists public.peritos;
-- commit;
