-- HiAdv 51 (18/12/2026): tudo o que é de um caso fica ligado a ele, a ficha mostra a linha do tempo, e as tarefas ganham tipos padronizados.
-- Rodar primeiro no projeto de TESTE. Não apaga nada; só acrescenta colunas, gatilhos e funções de leitura.
--
-- 1) caso_id em tarefas, perícias, audiências e honorários (nullable; apagar o caso só solta o vínculo).
-- 2) Ligação automática, só quando há certeza:
--    a) a chave da tarefa traz o id de um caso do mesmo escritório (agentes, exigência, protocolo…);
--    b) tarefa do Leitor do INSS (chave inss:<evento>): o caso do requerimento;
--    c) o processo da tarefa tem um caso só (não arquivado).
--    Perícia e audiência: o caso do processo; sem processo, o cliente com um caso só.
--    Honorário: o cliente com um caso só. Quando há dúvida, NÃO liga: a tarefa fica só no processo/cliente.
--    O mesmo vale para o que já existe (preenchimento no fim do script) e para o que for criado depois (gatilhos).
-- 3) tarefa_vinculo e tarefa_vincular_caso: ver e trocar o caso de uma tarefa (fica no histórico do caso).
-- 4) caso_linha_do_tempo: uma leitura só com tudo do caso, do próprio escritório, respeitando as permissões
--    (tarefas, agenda, publicações e financeiro). Tarefas soltas do cliente (sem caso) ficam de fora.
-- 5) Tipos de tarefa do escritório (padronização): nome, prazo sugerido, responsável padrão, texto modelo.
--    Cada escritório começa com uma lista padrão, editável. tarefas.tipo_id aponta para o tipo (o antigo tarefas.tipo fica como está).
-- Colunas que podem não existir em todos os bancos são lidas por to_jsonb(...) ->> 'coluna' (não quebra).

begin;

-- 1) Colunas -----------------------------------------------------------------------------------------
alter table public.tarefas add column if not exists caso_id uuid references public.casos(id) on delete set null;
create index if not exists tarefas_caso_idx on public.tarefas (caso_id) where caso_id is not null;

do $$
declare t text;
begin
  foreach t in array array['pericias', 'audiencias', 'honorarios'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I add column if not exists caso_id uuid references public.casos(id) on delete set null', t);
      execute format('create index if not exists %I on public.%I (caso_id) where caso_id is not null', t || '_caso_idx', t);
    end if;
  end loop;
end $$;

-- 2) Qual é o caso? ----------------------------------------------------------------------------------
-- Caso único (não arquivado) de um processo, no escritório. Dois ou mais: null.
create or replace function public.hiadv_caso_unico_processo(p_processo uuid, p_escritorio uuid) returns uuid
language sql stable security definer set search_path to 'public' as $$
  select case when count(*) = 1 then (array_agg(c.id))[1] end
    from public.casos c
   where p_processo is not null and c.processo_id = p_processo and c.escritorio_id = p_escritorio and c.arquivado_em is null
$$;

-- Caso único (não arquivado) de um cliente, no escritório. Dois ou mais: null.
create or replace function public.hiadv_caso_unico_cliente(p_cliente uuid, p_escritorio uuid) returns uuid
language sql stable security definer set search_path to 'public' as $$
  select case when count(*) = 1 then (array_agg(c.id))[1] end
    from public.casos c
   where p_cliente is not null and c.cliente_id = p_cliente and c.escritorio_id = p_escritorio and c.arquivado_em is null
$$;

create or replace function public.hiadv_caso_da_tarefa(p_chave text, p_processo uuid, p_escritorio uuid) returns uuid
language plpgsql stable security definer set search_path to 'public' as $$
declare v uuid; m text[];
begin
  -- a) id de caso escrito na chave
  if p_chave is not null then
    for m in select regexp_matches(lower(p_chave), '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', 'g') loop
      select c.id into v from public.casos c where c.id = m[1]::uuid and c.escritorio_id = p_escritorio;
      if v is not null then return v; end if;
    end loop;
  end if;
  -- b) Leitor do INSS: inss:<evento> -> requerimento -> caso
  if p_chave like 'inss:%' and to_regclass('public.inss_eventos') is not null then
    begin
      execute 'select r.caso_id from public.inss_eventos e join public.inss_requerimentos r on r.id = e.requerimento_id
                 join public.casos c on c.id = r.caso_id where e.id::text = $1 and c.escritorio_id = $2'
        into v using substr(p_chave, 6), p_escritorio;
      if v is not null then return v; end if;
    exception when others then null;
    end;
  end if;
  -- c) processo com um caso só
  return public.hiadv_caso_unico_processo(p_processo, p_escritorio);
end $$;

-- Gatilhos: o que nasce sem caso ganha o caso quando há certeza.
create or replace function public.hiadv_tarefa_caso_auto() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.caso_id is null then
    new.caso_id := public.hiadv_caso_da_tarefa(new.chave, new.processo_id, new.escritorio_id);
  end if;
  -- caso de outro escritório nunca
  if new.caso_id is not null and not exists (select 1 from public.casos c where c.id = new.caso_id and c.escritorio_id = new.escritorio_id) then
    new.caso_id := null;
  end if;
  return new;
end $$;

drop trigger if exists tarefas_caso_auto on public.tarefas;
create trigger tarefas_caso_auto before insert on public.tarefas
  for each row execute function public.hiadv_tarefa_caso_auto();

-- Perícia, audiência e honorário: processo com um caso só; sem isso, cliente com um caso só.
create or replace function public.hiadv_agenda_caso_auto() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare j jsonb := to_jsonb(new); esc uuid; v uuid;
begin
  if j ->> 'caso_id' is not null then return new; end if;
  esc := (j ->> 'escritorio_id')::uuid;
  if TG_TABLE_NAME <> 'honorarios' then
    v := public.hiadv_caso_unico_processo((j ->> 'processo_id')::uuid, esc);
  end if;
  v := coalesce(v, public.hiadv_caso_unico_cliente((j ->> 'cliente_id')::uuid, esc));
  if v is not null then new := jsonb_populate_record(new, jsonb_build_object('caso_id', v)); end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['pericias', 'audiencias', 'honorarios'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists %I on public.%I', t || '_caso_auto', t);
      execute format('create trigger %I before insert on public.%I for each row execute function public.hiadv_agenda_caso_auto()', t || '_caso_auto', t);
    end if;
  end loop;
end $$;

-- 3) Ver e trocar o caso de uma tarefa ---------------------------------------------------------------
create or replace function public.tarefa_vinculo(p_tarefa uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare t public.tarefas; esc uuid := public.meu_escritorio();
begin
  if not public.is_equipe() or not public.hiadv_pode('tarefas', 'ver') then raise exception 'Sem acesso.'; end if;
  select * into t from public.tarefas where id = p_tarefa and escritorio_id = esc;
  if t.id is null then raise exception 'Tarefa não encontrada.'; end if;
  return jsonb_build_object(
    'caso', (select jsonb_build_object('id', c.id, 'produto', c.produto, 'status', c.status, 'area', c.via, 'cliente', cl.nome)
               from public.casos c left join public.clientes cl on cl.id = c.cliente_id where c.id = t.caso_id),
    -- casos que fazem sentido para esta tarefa: do mesmo cliente ou do mesmo processo, não arquivados
    'opcoes', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'produto', c.produto, 'status', c.status, 'area', c.via, 'cliente', cl.nome) order by c.criado_em desc)
                 from public.casos c left join public.clientes cl on cl.id = c.cliente_id
                where c.escritorio_id = esc and c.arquivado_em is null
                  and ((t.cliente_id is not null and c.cliente_id = t.cliente_id) or (t.processo_id is not null and c.processo_id = t.processo_id))), '[]'::jsonb));
end $$;

-- p_caso null solta a tarefa do caso. Fica registrado no histórico dos dois casos.
create or replace function public.tarefa_vincular_caso(p_tarefa uuid, p_caso uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare t public.tarefas; c public.casos; esc uuid := public.meu_escritorio();
begin
  if not public.is_equipe() or not public.hiadv_pode('tarefas', 'editar') then
    return jsonb_build_object('ok', false, 'erro', 'Sem acesso para editar tarefas. Peça ao administrador do escritório.');
  end if;
  select * into t from public.tarefas where id = p_tarefa and escritorio_id = esc for update;
  if t.id is null then return jsonb_build_object('ok', false, 'erro', 'Tarefa não encontrada.'); end if;
  if p_caso is not null then
    select * into c from public.casos where id = p_caso and escritorio_id = esc and arquivado_em is null;
    if c.id is null then return jsonb_build_object('ok', false, 'erro', 'Caso não encontrado.'); end if;
  end if;
  if t.caso_id is not distinct from p_caso then return jsonb_build_object('ok', true, 'mudou', false); end if;
  update public.tarefas set caso_id = p_caso,
         cliente_id = coalesce(cliente_id, c.cliente_id), processo_id = coalesce(processo_id, c.processo_id)
   where id = t.id;
  begin
    if t.caso_id is not null then perform public.caso_log(t.caso_id, 'tarefa', 'desvinculada', null, left('Tarefa saiu deste caso: ' || t.titulo, 600)); end if;
    if p_caso is not null then perform public.caso_log(p_caso, 'tarefa', 'vinculada', null, left('Tarefa ligada a este caso: ' || t.titulo, 600)); end if;
  exception when others then null;
  end;
  return jsonb_build_object('ok', true, 'mudou', true);
end $$;

-- 4) Linha do tempo do caso --------------------------------------------------------------------------
-- Devolve uma lista de eventos; o app separa "Próximos compromissos" (futuro e pendente) do que já passou.
-- tipo: caso | tarefa | prazo | publicacao | andamento | pericia | audiencia | honorario
create or replace function public.caso_linha_do_tempo(p_caso uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare
  c public.casos; esc uuid := public.meu_escritorio(); ev jsonb := '[]'::jsonb; x jsonb;
begin
  if not public.is_equipe() or not public.hiadv_pode('casos', 'ver') then raise exception 'Sem acesso.'; end if;
  select * into c from public.casos where id = p_caso and escritorio_id = esc;
  if c.id is null then raise exception 'Caso não encontrado.'; end if;
  if public.hiadv_so_meus('casos') and c.id not in (select public.hiadv_meus_casos()) then raise exception 'Sem acesso a este caso.'; end if;

  -- histórico do próprio caso (etapas, protocolo, exigência, checklist, agentes)
  select coalesce(jsonb_agg(jsonb_build_object('id', 'h:' || coalesce(to_jsonb(h) ->> 'id', md5(h.em::text || coalesce(to_jsonb(h) ->> 'detalhe', ''))),
           'tipo', 'caso', 'quando', h.em, 'dia', false, 'evento', h.evento, 'de', h.de, 'para', h.para,
           'titulo', null, 'detalhe', to_jsonb(h) ->> 'detalhe', 'quem', to_jsonb(h) ->> 'quem')), '[]'::jsonb)
    into x from (select * from public.casos_historico where caso_id = c.id order by em desc limit 400) h;
  ev := ev || x;

  -- tarefas e prazos ligados ao caso
  if public.hiadv_pode('tarefas', 'ver') then
    select coalesce(jsonb_agg(jsonb_build_object('id', 't:' || t.id, 'tarefa_id', t.id,
             'tipo', case when t.prazo_fatal is not null then 'prazo' else 'tarefa' end,
             'titulo', t.titulo, 'detalhe', t.detalhe, 'quem', t.responsavel, 'conferido_por', to_jsonb(t) ->> 'conferido_por', 'conferido_em', to_jsonb(t) ->> 'conferido_em', 'situacao', t.status,
             'prazo', coalesce(t.prazo_fatal, t.prazo), 'prazo_interno', case when t.prazo_fatal is not null then t.prazo end,
             'criada_em', t.criado_em,
             'concluida_em', coalesce(to_jsonb(t) ->> 'concluida_em', to_jsonb(t) ->> 'concluido_em', case when t.status = 'feita' then to_jsonb(t) ->> 'atualizado_em' end),
             'origem', t.origem, 'tipo_id', t.tipo_id, 'tipo_nome', (select tt.nome from public.tarefa_tipos tt where tt.id = t.tipo_id))), '[]'::jsonb)
      into x from (select * from public.tarefas where caso_id = c.id and arquivado_em is null order by criado_em desc limit 400) t;
    ev := ev || x;
  end if;

  -- publicações e andamentos do processo do caso
  if c.processo_id is not null and public.hiadv_pode('publicacoes', 'ver') then
    select coalesce(jsonb_agg(jsonb_build_object('id', 'm:' || m.id, 'processo_id', m.processo_id,
             'tipo', case when m.nome like 'Publica%' then 'publicacao' else 'andamento' end,
             'quando', m.data_hora, 'dia', false,
             'titulo', regexp_replace(m.nome, '^Publica\S+ oficial: ', ''), 'detalhe', left(m.complemento, 400),
             'fonte', case when m.hash like 'djen:%' then 'DJEN' when m.hash is null then 'Manual' else 'Tribunal' end)), '[]'::jsonb)
      into x from (select * from public.movimentacoes where processo_id = c.processo_id order by data_hora desc, id desc limit 300) m;
    ev := ev || x;
  end if;

  -- perícias e audiências (do caso, ou do processo do caso)
  if public.hiadv_pode('agenda', 'ver') then
    select coalesce(jsonb_agg(jsonb_build_object('id', 'p:' || p.id, 'tipo', 'pericia', 'quando', p.data_hora, 'dia', false,
             'titulo', 'Perícia' || coalesce(' ' || nullif(to_jsonb(p) ->> 'tipo', ''), ''), 'detalhe', to_jsonb(p) ->> 'local',
             'quem', to_jsonb(p) ->> 'responsavel', 'situacao', to_jsonb(p) ->> 'status')), '[]'::jsonb)
      into x from public.pericias p
     where p.escritorio_id = esc and (p.caso_id = c.id or (c.processo_id is not null and (to_jsonb(p) ->> 'processo_id')::uuid = c.processo_id));
    ev := ev || x;
    select coalesce(jsonb_agg(jsonb_build_object('id', 'a:' || a.id, 'tipo', 'audiencia', 'quando', a.data_hora, 'dia', false,
             'titulo', 'Audiência' || coalesce(' ' || nullif(to_jsonb(a) ->> 'tipo', ''), ''), 'detalhe', to_jsonb(a) ->> 'local',
             'quem', to_jsonb(a) ->> 'responsavel', 'situacao', to_jsonb(a) ->> 'status')), '[]'::jsonb)
      into x from public.audiencias a
     where a.escritorio_id = esc and (a.caso_id = c.id or (c.processo_id is not null and (to_jsonb(a) ->> 'processo_id')::uuid = c.processo_id));
    ev := ev || x;
  end if;

  -- honorários: parcelas de entrada dos contratos ligados ao caso
  if public.hiadv_pode('financeiro', 'ver') and not public.hiadv_so_meus('financeiro') then
    select coalesce(jsonb_agg(jsonb_build_object('id', 'f:' || l.id, 'tipo', 'honorario', 'dia', true,
             'prazo', l.vencimento, 'pago_em', l.pago_em, 'titulo', l.titulo, 'valor', l.valor,
             'situacao', case when l.pago_em is not null then 'paga' else 'aberta' end)), '[]'::jsonb)
      into x from public.fin_lancamentos l join public.honorarios h on h.id = l.honorario_id
     where h.caso_id = c.id and l.escritorio_id = esc and l.sentido = 'entrada';
    ev := ev || x;
  end if;

  return jsonb_build_object('caso', c.id, 'processo', c.processo_id, 'eventos', ev);
end $$;

revoke all on function public.hiadv_caso_unico_processo(uuid, uuid), public.hiadv_caso_unico_cliente(uuid, uuid),
  public.hiadv_caso_da_tarefa(text, uuid, uuid), public.hiadv_tarefa_caso_auto(), public.hiadv_agenda_caso_auto(),
  public.tarefa_vinculo(uuid), public.tarefa_vincular_caso(uuid, uuid), public.caso_linha_do_tempo(uuid) from public, anon;
grant execute on function public.tarefa_vinculo(uuid), public.tarefa_vincular_caso(uuid, uuid), public.caso_linha_do_tempo(uuid) to authenticated;


-- 5) Tipos de tarefa ---------------------------------------------------------------------------------
create table if not exists public.tarefa_tipos (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null,
  nome text not null check (char_length(btrim(nome)) between 2 and 60),
  prazo_dias int check (prazo_dias is null or prazo_dias between 0 and 365),
  responsavel text,
  modelo text check (modelo is null or char_length(modelo) <= 2000),
  processual boolean not null default false,
  ativo boolean not null default true,
  ordem int not null default 100,
  criado_em timestamptz not null default now()
);
create unique index if not exists tarefa_tipos_nome_uq on public.tarefa_tipos (escritorio_id, lower(btrim(nome)));
alter table public.tarefa_tipos enable row level security;
drop policy if exists tarefa_tipos_ler on public.tarefa_tipos;
create policy tarefa_tipos_ler on public.tarefa_tipos for select to authenticated using (escritorio_id = public.meu_escritorio());
revoke insert, update, delete on public.tarefa_tipos from anon, authenticated;

alter table public.tarefas add column if not exists tipo_id uuid references public.tarefa_tipos(id) on delete set null;
create index if not exists tarefas_tipo_idx on public.tarefas (tipo_id) where tipo_id is not null;

-- Lista do escritório; na primeira vez, cria a lista padrão.
create or replace function public.tarefa_tipos_lista() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio();
begin
  if not public.is_equipe() or esc is null then raise exception 'Sem acesso.'; end if;
  if not exists (select 1 from public.tarefa_tipos where escritorio_id = esc) then
    insert into public.tarefa_tipos (escritorio_id, nome, prazo_dias, processual, modelo, ordem) values
      (esc, 'Conferir', 1, false, null, 10),
      (esc, 'Manifestação', null, true, 'Prazo processual: confira a contagem na calculadora de prazos.', 20),
      (esc, 'Contestação', null, true, 'Prazo processual: confira a contagem na calculadora de prazos.', 30),
      (esc, 'Recurso', null, true, 'Prazo processual: confira a contagem na calculadora de prazos.', 40),
      (esc, 'Pedir documentos', 2, false, 'Documentos a pedir ao cliente:', 50),
      (esc, 'Protocolar', 1, false, null, 60),
      (esc, 'Diligência', 3, false, 'Onde, o quê e com quem:', 70),
      (esc, 'Preparar perícia', 5, false, 'Quesitos, documentos médicos e orientação ao cliente.', 80),
      (esc, 'Preparar audiência', 5, false, 'Testemunhas, documentos e orientação ao cliente.', 90),
      (esc, 'Ligar para o cliente', 1, false, null, 100),
      (esc, 'Cálculo', 3, false, null, 110)
    on conflict do nothing;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'nome', t.nome, 'prazo_dias', t.prazo_dias, 'responsavel', t.responsavel,
            'modelo', t.modelo, 'processual', t.processual, 'ativo', t.ativo, 'ordem', t.ordem) order by t.ordem, lower(t.nome))
    from public.tarefa_tipos t where t.escritorio_id = esc), '[]'::jsonb);
end $$;

-- Cria (sem id) ou altera um tipo. Só quem edita as configurações do escritório.
create or replace function public.tarefa_tipo_salvar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); v_id uuid := nullif(p ->> 'id', '')::uuid; v_nome text := btrim(coalesce(p ->> 'nome', ''));
  v_dias int := nullif(p ->> 'prazo_dias', '')::int; v_resp text := nullif(lower(btrim(coalesce(p ->> 'responsavel', ''))), '');
begin
  if not public.is_equipe() or not public.hiadv_pode('configuracoes', 'editar') then
    return jsonb_build_object('ok', false, 'erro', 'Só quem edita as configurações do escritório mexe nos tipos de tarefa.');
  end if;
  if char_length(v_nome) not between 2 and 60 then return jsonb_build_object('ok', false, 'erro', 'Dê um nome de 2 a 60 letras ao tipo.'); end if;
  if v_dias is not null and v_dias not between 0 and 365 then return jsonb_build_object('ok', false, 'erro', 'O prazo sugerido vai de 0 a 365 dias.'); end if;
  if v_resp is not null and not exists (select 1 from public.equipe e where e.email = v_resp and e.escritorio_id = esc) then
    return jsonb_build_object('ok', false, 'erro', 'O responsável padrão precisa ser da equipe.');
  end if;
  if exists (select 1 from public.tarefa_tipos where escritorio_id = esc and lower(btrim(nome)) = lower(v_nome) and id is distinct from v_id) then
    return jsonb_build_object('ok', false, 'erro', 'Já existe um tipo com esse nome.');
  end if;
  if v_id is null then
    insert into public.tarefa_tipos (escritorio_id, nome, prazo_dias, responsavel, modelo, processual, ordem)
    values (esc, v_nome, v_dias, v_resp, nullif(left(p ->> 'modelo', 2000), ''), coalesce((p ->> 'processual')::boolean, false),
            coalesce((select max(ordem) + 10 from public.tarefa_tipos where escritorio_id = esc), 10))
    returning id into v_id;
  else
    update public.tarefa_tipos set nome = v_nome, prazo_dias = v_dias, responsavel = v_resp, modelo = nullif(left(p ->> 'modelo', 2000), ''),
           processual = coalesce((p ->> 'processual')::boolean, processual), ativo = coalesce((p ->> 'ativo')::boolean, ativo)
     where id = v_id and escritorio_id = esc;
    if not found then return jsonb_build_object('ok', false, 'erro', 'Tipo não encontrado.'); end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Define (ou tira, com null) o tipo de uma tarefa.
create or replace function public.tarefa_definir_tipo(p_tarefa uuid, p_tipo uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio();
begin
  if not public.is_equipe() or not public.hiadv_pode('tarefas', 'editar') then
    return jsonb_build_object('ok', false, 'erro', 'Sem acesso para editar tarefas. Peça ao administrador do escritório.');
  end if;
  if p_tipo is not null and not exists (select 1 from public.tarefa_tipos where id = p_tipo and escritorio_id = esc) then
    return jsonb_build_object('ok', false, 'erro', 'Tipo de tarefa não encontrado.');
  end if;
  update public.tarefas set tipo_id = p_tipo where id = p_tarefa and escritorio_id = esc;
  if not found then return jsonb_build_object('ok', false, 'erro', 'Tarefa não encontrada.'); end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.tarefa_tipos_lista(), public.tarefa_tipo_salvar(jsonb), public.tarefa_definir_tipo(uuid, uuid) from public, anon;
grant execute on function public.tarefa_tipos_lista(), public.tarefa_tipo_salvar(jsonb), public.tarefa_definir_tipo(uuid, uuid) to authenticated;

-- 6) Preenchimento do que já existe (só onde há certeza) ---------------------------------------------
update public.tarefas t set caso_id = public.hiadv_caso_da_tarefa(t.chave, t.processo_id, t.escritorio_id)
 where t.caso_id is null and t.arquivado_em is null;

do $$
declare t text;
begin
  foreach t in array array['pericias', 'audiencias'] loop
    if to_regclass('public.' || t) is not null then
      execute format($f$update public.%I x set caso_id = coalesce(
          public.hiadv_caso_unico_processo((to_jsonb(x) ->> 'processo_id')::uuid, x.escritorio_id),
          public.hiadv_caso_unico_cliente(x.cliente_id, x.escritorio_id))
        where x.caso_id is null$f$, t);
    end if;
  end loop;
  if to_regclass('public.honorarios') is not null then
    update public.honorarios h set caso_id = public.hiadv_caso_unico_cliente(h.cliente_id, h.escritorio_id) where h.caso_id is null;
  end if;
end $$;

commit;

-- Conferência depois de rodar (só leitura):
-- select count(*) total, count(caso_id) com_caso, count(*) filter (where caso_id is null and processo_id is not null) so_processo,
--        count(*) filter (where caso_id is null and processo_id is null and cliente_id is not null) so_cliente
--   from public.tarefas where arquivado_em is null;
