-- HiAdv 37 (01/12/2026): agentes em modo básico (sem IA), fluxo por etapa com ordem e limite por plano,
-- mensagens-padrão por etapa e atendimentos no Júnior (cadastro manual e importação por planilha).
-- Depende do hiadv36. Aplicar primeiro no TESTE; no OFICIAL só com autorização.
begin;

-- 1) Atendimentos entram no Júnior; WhatsApp vinculado no Pleno; captação e chatbot no Sênior.
insert into public.plano_recursos (plano, recurso)
select p, r from (values
  ('pro', 'atendimentos'), ('premium', 'atendimentos'), ('senior', 'atendimentos'), ('supremo', 'atendimentos'),
  ('premium', 'whatsapp'), ('senior', 'whatsapp'), ('supremo', 'whatsapp'),
  ('senior', 'captacao'), ('supremo', 'captacao'), ('senior', 'chatbot'), ('supremo', 'chatbot')
) v(p, r)
where not exists (select 1 from public.plano_recursos x where x.plano = v.p and x.recurso = v.r);

-- 2) Catálogo: quais agentes têm modo básico.
alter table public.agentes_catalogo add column if not exists modo_basico boolean not null default false;
update public.agentes_catalogo set modo_basico = true
 where agente in ('conferente_dados', 'pedido_documentos', 'acompanhamento', 'mensageira', 'triagem');
update public.agentes_catalogo set descricao = 'Modo básico: quando o caso entra na etapa, monta o quadro do que tem e do que falta (dados e documentos) e cria a tarefa. Modo completo, com a IA própria: lê o relato e aponta se o caso parece viável. A decisão é do advogado.' where agente = 'triagem';
update public.agentes_catalogo set descricao = 'Modo básico: deixa pronta numa tarefa a mensagem-padrão da etapa, já com o nome do cliente. Modo completo, com a IA própria: escreve a atualização em linguagem simples. Nada sai sem um clique da equipe.' where agente = 'mensageira';
alter table public.escritorio_agentes add column if not exists ordem int not null default 0;

-- 3) Mensagens-padrão por etapa (a Mensageira básica usa; sem texto próprio, usa o padrão).
create table if not exists public.mensagens_etapa (
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  etapa text not null,
  texto text not null check (length(texto) between 10 and 1500),
  atualizado_por text, atualizado_em timestamptz not null default now(),
  primary key (escritorio_id, etapa)
);
alter table public.mensagens_etapa enable row level security;
drop policy if exists mensagens_etapa_ler on public.mensagens_etapa;
create policy mensagens_etapa_ler on public.mensagens_etapa for select to authenticated
  using (escritorio_id = public.meu_escritorio() and public.is_equipe());

create or replace function public.hiadv_mensagem_etapa_salvar(p_etapa text, p_texto text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_t text := btrim(coalesce(p_texto, ''));
begin
  if public.meu_papel() is null or public.meu_papel() not in ('master', 'code') then return json_build_object('ok', false, 'erro', 'Só o Gestor Master edita as mensagens.'); end if;
  if v_t = '' then delete from public.mensagens_etapa where escritorio_id = v_esc and etapa = p_etapa; return json_build_object('ok', true); end if;
  if length(v_t) < 10 or length(v_t) > 1500 then return json_build_object('ok', false, 'erro', 'Mensagem com 10 a 1.500 letras.'); end if;
  insert into public.mensagens_etapa (escritorio_id, etapa, texto, atualizado_por) values (v_esc, p_etapa, v_t, lower(auth.jwt() ->> 'email'))
  on conflict (escritorio_id, etapa) do update set texto = excluded.texto, atualizado_por = excluded.atualizado_por, atualizado_em = now();
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_mensagem_etapa_salvar(text, text) to authenticated;

-- 4) Quantos agentes por etapa cada plano permite (null = sem limite).
create or replace function public.hiadv_agentes_por_etapa()
returns int language sql stable security definer set search_path to 'public' as $$
  select case when public.hiadv_pode('automacoes') then null when public.hiadv_pode('ia') then 3 else 1 end
$$;
grant execute on function public.hiadv_agentes_por_etapa() to authenticated;

-- 5) Quem pode ligar o quê. Modo básico: Júnior tem Conferente de dados, Pedido de documentos, Mensageira e Acompanhamento;
--    do Pleno em diante, todos os modos básicos. Modo completo (com IA) precisa da IA própria (Pleno em diante).
drop function if exists public.hiadv_agente_permitido(text);
create or replace function public.hiadv_agente_permitido(p_agente text, p_modo text default 'basico')
returns text language sql stable security definer set search_path to 'public' as $$
  select case
    when c.agente is null then 'Agente desconhecido.'
    when c.agente in ('organizadora', 'verbas') then 'Este agente não está disponível.'
    when p_modo = 'basico' and not c.modo_basico then 'Este agente só funciona com a IA própria do escritório.'
    when p_modo = 'basico' and c.agente not in ('conferente_dados', 'pedido_documentos', 'mensageira', 'acompanhamento')
         and not public.hiadv_pode('ia') then 'O modo básico deste agente faz parte do plano Pleno.'
    when p_modo = 'completo' and not public.hiadv_pode('ia') then 'O modo completo usa a IA própria do escritório, disponível a partir do plano Pleno.'
    else null end
  from (select 1) x left join public.agentes_catalogo c on c.agente = p_agente
$$;
grant execute on function public.hiadv_agente_permitido(text, text) to authenticated;

create or replace function public.agente_configurar(p_agente text, p_ativo boolean, p_etapas text[], p_modelo uuid DEFAULT NULL::uuid, p_parametros jsonb DEFAULT '{}'::jsonb)
returns json language plpgsql security definer set search_path to 'public' as $function$
declare
  v_email text := lower(auth.jwt() ->> 'email');
  v_esc uuid := public.meu_escritorio();
  v_cat public.agentes_catalogo;
  v_etapa text;
  v_dias int;
  v_ordem int := 0;
  v_modo text;
  v_param jsonb;
  v_bloq text;
  v_lim int := public.hiadv_agentes_por_etapa();
  v_n int;
begin
  if public.meu_papel() is null or public.meu_papel() not in ('master', 'code') then return json_build_object('ok', false, 'erro', 'Só o Gestor Master configura agentes.'); end if;
  select * into v_cat from public.agentes_catalogo where agente = p_agente;
  if v_cat.agente is null then return json_build_object('ok', false, 'erro', 'Agente desconhecido.'); end if;
  v_modo := case when coalesce(p_parametros ->> 'modo', '') in ('basico', 'completo') then p_parametros ->> 'modo'
                 when v_cat.modo_basico then 'basico' else 'completo' end;
  if v_cat.sem_custo then v_modo := 'basico'; end if;
  if p_ativo then
    v_bloq := public.hiadv_agente_permitido(p_agente, v_modo);
    if v_bloq is not null then return json_build_object('ok', false, 'erro', v_bloq); end if;
  end if;
  foreach v_etapa in array coalesce(p_etapas, '{}') loop
    if not exists (select 1 from public.fluxo_status s join public.escritorio_areas a on a.area = s.area and a.escritorio_id = v_esc and a.ativa where s.status = v_etapa) then
      return json_build_object('ok', false, 'erro', format('Etapa "%s" não existe nas áreas do escritório.', v_etapa));
    end if;
    if p_ativo and v_lim is not null then
      select count(*) into v_n from public.escritorio_agentes
       where escritorio_id = v_esc and ativo and agente <> p_agente and v_etapa = any (etapas);
      if v_n >= v_lim then
        return json_build_object('ok', false, 'erro', format('Seu plano permite %s agente(s) por etapa e "%s" já está completa.', v_lim, v_etapa));
      end if;
    end if;
  end loop;
  if p_ativo and coalesce(array_length(p_etapas, 1), 0) = 0 and v_modo = 'basico' then
    return json_build_object('ok', false, 'erro', 'Escolha ao menos uma etapa.');
  end if;
  if p_modelo is not null and not exists (select 1 from public.biblioteca where id = p_modelo and escritorio_id = v_esc and ativo and tipo = 'modelo') then
    return json_build_object('ok', false, 'erro', 'Modelo não encontrado na Biblioteca.');
  end if;
  if p_ativo and v_modo = 'completo' and 'claude' = any (v_cat.precisa) and not exists (
      select 1 from public.escritorio_integracoes where escritorio_id = v_esc and servico in ('claude', 'ia_openai', 'ia_gemini', 'ia_compat') and ativo and segredo_id is not null) then
    return json_build_object('ok', false, 'erro', 'Conecte a IA própria em Integrações para usar o modo completo, ou escolha o modo básico.');
  end if;
  if p_ativo and v_modo = 'completo' and v_cat.usa_modelo and p_modelo is null then
    return json_build_object('ok', false, 'erro', 'Escolha o modelo da Biblioteca que este agente vai usar.');
  end if;
  begin v_ordem := greatest(0, least(99, coalesce((p_parametros ->> 'ordem')::int, 0))); exception when others then v_ordem := 0; end;
  v_param := jsonb_build_object('modo', v_modo);
  if v_cat.agente = 'acompanhamento' then
    begin v_dias := coalesce((p_parametros ->> 'dias')::int, 5); exception when others then v_dias := -1; end;
    if v_dias < 1 or v_dias > 60 then return json_build_object('ok', false, 'erro', 'Informe de 1 a 60 dias úteis.'); end if;
    v_param := v_param || jsonb_build_object('dias', v_dias);
  end if;
  insert into public.escritorio_agentes (escritorio_id, agente, ativo, etapas, modelo_id, parametros, ordem, configurado_por, configurado_em)
  values (v_esc, p_agente, p_ativo, coalesce(p_etapas, '{}'), p_modelo, v_param, v_ordem, v_email, now())
  on conflict (escritorio_id, agente) do update
    set ativo = excluded.ativo, etapas = excluded.etapas, modelo_id = excluded.modelo_id, parametros = excluded.parametros,
        ordem = excluded.ordem, configurado_por = v_email, configurado_em = now();
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (v_email, 'agente', case when p_ativo then 'ligou (' || v_modo || ')' else 'desligou' end, p_agente, v_esc);
  return json_build_object('ok', true);
end $function$;

-- 6) Texto padrão da Mensageira básica, com variáveis {{cliente}}, {{etapa}} e {{escritorio}}.
create or replace function public.hiadv_mensagem_montar(p_texto text, p_cliente text, p_etapa text, p_escritorio text)
returns text language sql immutable as $$
  select replace(replace(replace(coalesce(p_texto,
    'Olá, {{cliente}}! Passando para avisar que o seu caso avançou para a etapa "{{etapa}}". Assim que houver novidade, avisamos por aqui. Qualquer dúvida, estamos à disposição. {{escritorio}}'),
    '{{cliente}}', coalesce(p_cliente, '')), '{{etapa}}', coalesce(p_etapa, '')), '{{escritorio}}', coalesce(p_escritorio, ''))
$$;

-- 7) Executor dos agentes em modo básico, na ordem definida pelo gestor.
create or replace function public.hiadv_agentes_internos()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare
  a record;
  v_cliente text; v_primeiro text; v_escritorio text;
  v_falta text[]; v_docs text[]; v_tem text[];
  v_dias int; v_prazo date; v_det text; v_chave text; v_criou int; v_msg text;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if new.status is not distinct from old.status then return new; end if;
  select cl.nome into v_cliente from public.clientes cl where cl.id = new.cliente_id;
  v_cliente := coalesce(v_cliente, 'cliente');
  v_primeiro := split_part(v_cliente, ' ', 1);
  select e.nome into v_escritorio from public.escritorios e where e.id = new.escritorio_id;

  for a in select e.agente, e.parametros from public.escritorio_agentes e
            where e.escritorio_id = new.escritorio_id and e.ativo and new.status = any (e.etapas)
              and coalesce(e.parametros ->> 'modo', 'basico') = 'basico'
              and e.agente in ('conferente_dados', 'pedido_documentos', 'acompanhamento', 'mensageira', 'triagem')
            order by e.ordem, e.agente loop
    begin
    v_chave := 'agente:' || a.agente || ':' || new.id || ':' || new.status || ':' || to_char(v_hoje, 'YYYY-MM-DD');

    if a.agente = 'conferente_dados' then
      v_falta := public.caso_pendencias_dados(new.id);
      if coalesce(array_length(v_falta, 1), 0) = 0 then
        perform public.caso_log(new.id, 'agente', 'Conferente de dados', new.status, 'Conferiu: nada faltando para esta etapa.');
        continue;
      end if;
      v_det := left('Antes de seguir em "' || new.status || '", falta completar: ' || array_to_string(v_falta, '; ') || '.', 2000);
      insert into public.tarefas (tipo, titulo, detalhe, processo_id, cliente_id, responsavel, prazo, origem, chave, escritorio_id)
      values ('outro', left('Completar dados: ' || v_cliente, 160), v_det, new.processo_id, new.cliente_id, new.responsavel_proximo, v_hoje, 'auto', v_chave, new.escritorio_id)
      on conflict (chave) do nothing;
      get diagnostics v_criou = row_count;
      if v_criou > 0 then perform public.caso_log(new.id, 'agente', 'Conferente de dados', new.status, left('Criou tarefa: ' || array_to_string(v_falta, '; '), 600)); end if;

    elsif a.agente = 'pedido_documentos' then
      select coalesce(array_agg(gp.rotulo order by gp.ordem), '{}') into v_docs from public.gates_produto gp
       where gp.produto = new.produto and gp.ativo and (new.gate ->> gp.item) is null;
      if coalesce(array_length(v_docs, 1), 0) = 0 then
        perform public.caso_log(new.id, 'agente', 'Pedido de documentos', new.status, 'Checklist completo: nenhum documento a pedir.');
        continue;
      end if;
      v_det := left('Mensagem pronta para enviar ao cliente (revise antes): Olá, ' || v_primeiro ||
        '! Para darmos andamento ao seu caso, precisamos de: ' || array_to_string(v_docs, '; ') ||
        '. Pode enviar por aqui mesmo, por foto ou PDF. Qualquer dúvida, estamos à disposição.', 2000);
      insert into public.tarefas (tipo, titulo, detalhe, processo_id, cliente_id, responsavel, prazo, origem, chave, escritorio_id)
      values ('outro', left('Pedir documentos: ' || v_cliente, 160), v_det, new.processo_id, new.cliente_id, new.responsavel_proximo, v_hoje, 'auto', v_chave, new.escritorio_id)
      on conflict (chave) do nothing;
      get diagnostics v_criou = row_count;
      if v_criou > 0 then perform public.caso_log(new.id, 'agente', 'Pedido de documentos', new.status, left('Criou tarefa com ' || array_length(v_docs, 1) || ' documento(s) a pedir', 600)); end if;

    elsif a.agente = 'triagem' then
      v_falta := coalesce(public.caso_pendencias_dados(new.id), '{}');
      select coalesce(array_agg(gp.rotulo order by gp.ordem) filter (where (new.gate ->> gp.item) is not null), '{}'),
             coalesce(array_agg(gp.rotulo order by gp.ordem) filter (where (new.gate ->> gp.item) is null), '{}')
        into v_tem, v_docs
        from public.gates_produto gp where gp.produto = new.produto and gp.ativo;
      v_det := left('Triagem do caso em "' || new.status || '" (para o advogado conferir).' ||
        E'\nTem: ' || coalesce(nullif(array_to_string(v_tem, '; '), ''), 'nenhum documento marcado ainda') || '.' ||
        E'\nFalta (documentos): ' || coalesce(nullif(array_to_string(v_docs, '; '), ''), 'nada') || '.' ||
        E'\nFalta (dados): ' || coalesce(nullif(array_to_string(v_falta, '; '), ''), 'nada') || '.', 2000);
      if coalesce(array_length(v_docs, 1), 0) + coalesce(array_length(v_falta, 1), 0) = 0 then
        perform public.caso_log(new.id, 'agente', 'Triagem', new.status, 'Triagem: dados e documentos completos para esta etapa.');
        continue;
      end if;
      insert into public.tarefas (tipo, titulo, detalhe, processo_id, cliente_id, responsavel, prazo, origem, chave, escritorio_id)
      values ('outro', left('Triagem: ' || v_cliente, 160), v_det, new.processo_id, new.cliente_id, new.responsavel_proximo, v_hoje, 'auto', v_chave, new.escritorio_id)
      on conflict (chave) do nothing;
      get diagnostics v_criou = row_count;
      if v_criou > 0 then perform public.caso_log(new.id, 'agente', 'Triagem', new.status, left('Quadro tem/falta: ' || (coalesce(array_length(v_docs, 1), 0) + coalesce(array_length(v_falta, 1), 0)) || ' pendência(s)', 600)); end if;

    elsif a.agente = 'mensageira' then
      select m.texto into v_msg from public.mensagens_etapa m where m.escritorio_id = new.escritorio_id and m.etapa = new.status;
      v_msg := public.hiadv_mensagem_montar(v_msg, v_primeiro, new.status, v_escritorio);
      insert into public.tarefas (tipo, titulo, detalhe, processo_id, cliente_id, responsavel, prazo, origem, chave, escritorio_id)
      values ('outro', left('Avisar o cliente: ' || v_cliente, 160), left('Mensagem pronta para enviar (revise antes; nada é enviado sozinho): ' || v_msg, 2000),
              new.processo_id, new.cliente_id, new.responsavel_proximo, v_hoje, 'auto', v_chave, new.escritorio_id)
      on conflict (chave) do nothing;
      get diagnostics v_criou = row_count;
      if v_criou > 0 then perform public.caso_log(new.id, 'agente', 'Mensageira', new.status, 'Deixou a mensagem da etapa pronta numa tarefa.'); end if;

    elsif a.agente = 'acompanhamento' then
      v_dias := greatest(1, least(60, coalesce((a.parametros ->> 'dias')::int, 5)));
      v_prazo := v_hoje;
      for i in 1..v_dias loop
        v_prazo := v_prazo + 1;
        while extract(isodow from v_prazo) > 5 loop v_prazo := v_prazo + 1; end loop;
      end loop;
      insert into public.tarefas (tipo, titulo, detalhe, processo_id, cliente_id, responsavel, prazo, origem, chave, escritorio_id)
      values ('outro', left('Acompanhar: ' || v_cliente, 160), left('Retorno do caso em "' || new.status || '" (' || v_dias || ' dias úteis após a mudança de etapa).', 2000),
              new.processo_id, new.cliente_id, new.responsavel_proximo, v_prazo, 'auto', v_chave, new.escritorio_id)
      on conflict (chave) do nothing;
      get diagnostics v_criou = row_count;
      if v_criou > 0 then perform public.caso_log(new.id, 'agente', 'Acompanhamento', new.status, 'Agendou retorno para ' || to_char(v_prazo, 'DD/MM/YYYY')); end if;
    end if;
    exception when others then
      -- Um passo que falha não para os outros: fica registrado e aparece em "Falhas das automações".
      begin perform public.caso_log(new.id, 'agente', 'erro', new.status, left(a.agente || ' não concluiu: ' || sqlerrm, 600)); exception when others then null; end;
    end;
  end loop;
  return new;
end $function$;

-- 7b) Lista dos agentes com modo básico, ordem, mensagens da etapa e o limite do plano.
create or replace function public.agentes_listar()
returns json language sql stable security definer set search_path to 'public' as $function$
  select case when not public.is_equipe() then '[]'::json else coalesce((
    select json_agg(json_build_object(
      'agente', c.agente, 'nome', c.nome, 'descricao', c.descricao, 'areas', c.areas, 'precisa', c.precisa, 'usa_modelo', c.usa_modelo,
      'sem_custo', c.sem_custo, 'modo_basico', c.modo_basico, 'ativo', coalesce(e.ativo, false), 'etapas', coalesce(e.etapas, '{}'),
      'modelo_id', e.modelo_id, 'parametros', coalesce(e.parametros, '{}'::jsonb), 'ordem', coalesce(e.ordem, 0),
      'bloqueio_basico', public.hiadv_agente_permitido(c.agente, 'basico'),
      'bloqueio_completo', case when c.sem_custo then null else public.hiadv_agente_permitido(c.agente, 'completo') end,
      'modelo_titulo', (select b.titulo from public.biblioteca b where b.id = e.modelo_id and b.ativo)) order by c.ordem)
    from public.agentes_catalogo c
    left join public.escritorio_agentes e on e.agente = c.agente and e.escritorio_id = public.meu_escritorio()
    where c.areas is null or exists (
      select 1 from public.escritorio_areas a where a.escritorio_id = public.meu_escritorio() and a.ativa and a.area = any (c.areas))
  ), '[]'::json) end;
$function$;

create or replace function public.hiadv_mensagens_etapa()
returns json language sql stable security definer set search_path to 'public' as $$
  select coalesce(json_agg(json_build_object('etapa', etapa, 'texto', texto) order by etapa), '[]'::json)
    from public.mensagens_etapa where escritorio_id = public.meu_escritorio() and public.is_equipe()
$$;
grant execute on function public.hiadv_mensagens_etapa() to authenticated;

-- 8) Atendimentos por planilha: até 500 linhas; telefone já em atendimento aberto vira "duplicado".
create or replace function public.hiadv_leads_importar(p_linhas jsonb)
returns json language plpgsql security definer set search_path to 'public' as $$
declare
  l jsonb; i int := 0; v_ok int := 0; v_dup int := 0; v_erros jsonb := '[]'::jsonb;
  v_tel text; v_esc uuid := public.meu_escritorio();
begin
  perform public.hiadv_exigir('atendimentos', 'editar');
  if jsonb_typeof(p_linhas) <> 'array' then return json_build_object('ok', false, 'erro', 'Planilha inválida.'); end if;
  if jsonb_array_length(p_linhas) > 500 then return json_build_object('ok', false, 'erro', 'Importe até 500 linhas por vez.'); end if;
  for l in select * from jsonb_array_elements(p_linhas) loop
    i := i + 1;
    v_tel := regexp_replace(coalesce(l ->> 'telefone', ''), '\D', '', 'g');
    if v_tel <> '' and exists (select 1 from public.leads x where x.escritorio_id = v_esc and x.etapa in ('novo', 'conversa', 'proposta')
                                and regexp_replace(coalesce(x.telefone, ''), '\D', '', 'g') in (v_tel, '55' || v_tel, regexp_replace(v_tel, '^55', ''))) then
      v_dup := v_dup + 1; continue;
    end if;
    begin
      perform public.hiadv_lead_salvar__base(null, l || jsonb_build_object('origem', coalesce(nullif(l ->> 'origem', ''), 'Planilha')));
      v_ok := v_ok + 1;
    exception when others then
      v_erros := v_erros || jsonb_build_object('linha', i, 'erro', left(sqlerrm, 200));
    end;
  end loop;
  return json_build_object('ok', true, 'importados', v_ok, 'duplicados', v_dup, 'erros', v_erros);
end $$;
grant execute on function public.hiadv_leads_importar(jsonb) to authenticated;

commit;
