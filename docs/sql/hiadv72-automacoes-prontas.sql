-- HiAdv 72 (18/12/2026): galeria de automações prontas.
-- Receitas declarativas do HiAdv ("quando acontece X, o HiAdv faz Y") que cada escritório liga quando quiser.
-- Toda automação nasce PAUSADA. Para ligar: o gestor simula (o que teria acontecido nos últimos 30 dias,
-- sem gravar nada), confirma e só então liga; quem ligou ou pausou fica na auditoria.
-- As ações são só internas e reversíveis: criar tarefa (com mensagem pronta para revisão quando for o caso)
-- ou o preparo de perícia/audiência que já existe. Nenhuma automação envia mensagem ao cliente nem muda fase.
-- Limite por plano (decisão do Felipe em 18/12): Júnior até 3 ligadas, Pleno até 10, Sênior sem limite.
-- Roda quando alguém da equipe abre o app (no máximo a cada 15 minutos por escritório) e pelo botão "Rodar agora".
-- Depende de: hiadv26 (hiadv_pode), hiadv36 (planos), hiadv37 (agentes), hiadv51 (caso_id nas tarefas,
-- perícias, audiências e honorários). Aplicar primeiro no TESTE; no OFICIAL só com autorização.
begin;

-- 1) Catálogo (do HiAdv, igual para todos). "campos" é o schema dos ajustes: só esses nomes, só esses limites.
create table if not exists public.automacoes_catalogo (
  modelo text primary key,
  nome text not null,
  quando text not null,
  faz text not null,
  grupo text not null default 'casos',
  campos jsonb not null default '[]'::jsonb,
  ordem int not null default 0,
  ativo boolean not null default true
);
alter table public.automacoes_catalogo enable row level security;
drop policy if exists automacoes_catalogo_ler on public.automacoes_catalogo;
create policy automacoes_catalogo_ler on public.automacoes_catalogo for select to authenticated using (true);

insert into public.automacoes_catalogo (modelo, nome, quando, faz, grupo, campos, ordem) values
  ('pericia_preparo', 'Preparar a perícia', 'Quando uma perícia é marcada', 'cria a tarefa de preparar o cliente, com o roteiro, na antecedência das Regras de atenção', 'agenda', '[]', 10),
  ('audiencia_preparo', 'Preparar a audiência', 'Quando uma audiência é marcada', 'cria a tarefa de preparo e do rol de testemunhas, na antecedência das Regras de atenção', 'agenda', '[]', 20),
  ('caso_parado', 'Caso parado', 'Quando um caso fica parado', 'cria uma tarefa para o responsável revisar', 'casos',
   '[{"campo":"dias","rotulo":"Dias parado","tipo":"numero","min":5,"max":180,"padrao":30}]', 30),
  ('prazo_fatal_perto', 'Prazo fatal chegando', 'Quando o prazo fatal fica perto e a tarefa ainda está aberta', 'cria uma tarefa de hoje para o gestor conferir',
   'prazos', '[{"campo":"dias","rotulo":"Dias úteis antes","tipo":"numero","min":1,"max":10,"padrao":2},{"campo":"para","rotulo":"Quem confere","tipo":"pessoa","padrao":"gestor"}]', 40),
  ('caso_novo_conferir', 'Conferir caso novo', 'Quando um caso novo é aberto', 'cria a tarefa de conferir dados e documentos',
   'casos', '[{"campo":"dias","rotulo":"Prazo em dias úteis","tipo":"numero","min":0,"max":10,"padrao":1}]', 50),
  ('atendimento_sem_resposta', 'Atendimento sem resposta', 'Quando um atendimento fica sem resposta', 'cria uma tarefa de hoje para o responsável responder',
   'atendimentos', '[{"campo":"horas","rotulo":"Horas sem resposta","tipo":"numero","min":2,"max":72,"padrao":24}]', 60),
  ('honorario_vencido', 'Honorário vencido', 'Quando uma parcela de honorário vence e não é paga', 'cria a tarefa de cobrança com a mensagem pronta para revisar',
   'financeiro', '[{"campo":"dias","rotulo":"Dias depois do vencimento","tipo":"numero","min":1,"max":60,"padrao":3},{"campo":"para","rotulo":"Quem cobra","tipo":"pessoa","padrao":"gestor"}]', 70),
  ('cliente_sem_novidade', 'Cliente sem novidade', 'Quando o cliente passa um tempo sem novidade do caso', 'deixa uma atualização pronta para revisar e enviar',
   'casos', '[{"campo":"dias","rotulo":"Dias sem novidade","tipo":"numero","min":15,"max":120,"padrao":30}]', 80),
  ('beneficio_concedido', 'Benefício concedido', 'Quando o caso chega na etapa escolhida', 'cria a tarefa de conferir a implantação e o cálculo',
   'casos', '[{"campo":"etapa","rotulo":"Etapa","tipo":"etapa","padrao":"Concedido"}]', 90),
  ('caso_concluido', 'Caso concluído', 'Quando o caso é concluído', 'cria a tarefa de conferir o pagamento final e arquivar', 'casos', '[]', 100)
on conflict (modelo) do update set nome = excluded.nome, quando = excluded.quando, faz = excluded.faz, grupo = excluded.grupo,
  campos = excluded.campos, ordem = excluded.ordem;

-- 2) O que cada escritório ligou. Nasce pausada (ativo = false). A simulação fica guardada para liberar o "Ligar".
create table if not exists public.escritorio_automacoes (
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  modelo text not null references public.automacoes_catalogo(modelo) on delete cascade,
  ativo boolean not null default false,
  parametros jsonb not null default '{}'::jsonb,
  simulada_em timestamptz, simulada_parametros jsonb, simulada_total int,
  ligada_em timestamptz, ligada_por text,
  pausada_em timestamptz, pausada_por text,
  rodou_em timestamptz, criou_total int not null default 0, ultimo_erro text, ultimo_erro_em timestamptz,
  primary key (escritorio_id, modelo)
);
alter table public.escritorio_automacoes enable row level security;
drop policy if exists escritorio_automacoes_ler on public.escritorio_automacoes;
create policy escritorio_automacoes_ler on public.escritorio_automacoes for select to authenticated
  using (escritorio_id = public.meu_escritorio() and public.is_equipe());
-- Gravação só pelas funções abaixo (security definer).

create table if not exists public.automacoes_rodadas (
  escritorio_id uuid primary key references public.escritorios(id) on delete cascade,
  rodou_em timestamptz not null default now()
);
alter table public.automacoes_rodadas enable row level security;

-- 3) Quantas o plano deixa ligar (null = sem limite).
create or replace function public.hiadv_automacoes_limite()
returns int language sql stable security definer set search_path to 'public' as $$
  select case when public.hiadv_pode('automacoes') then null when public.hiadv_pode('ia') then 10 else 3 end
$$;

-- 4) Validação dos ajustes contra o schema do catálogo: campo desconhecido, fora do limite ou etapa inexistente = erro.
create or replace function public.hiadv_automacao_parametros(p_esc uuid, p_modelo text, p jsonb)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare c jsonb; v_cat public.automacoes_catalogo; v_out jsonb := '{}'::jsonb; k text; v_n int; v_t text;
begin
  select * into v_cat from public.automacoes_catalogo where modelo = p_modelo and ativo;
  if v_cat.modelo is null then raise exception 'Automação desconhecida.'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then p := '{}'::jsonb; end if;
  for k in select jsonb_object_keys(p) loop
    if not exists (select 1 from jsonb_array_elements(v_cat.campos) x where x ->> 'campo' = k) then
      raise exception 'Ajuste "%" não existe nesta automação.', k;
    end if;
  end loop;
  for c in select * from jsonb_array_elements(v_cat.campos) loop
    k := c ->> 'campo';
    if c ->> 'tipo' = 'numero' then
      begin v_n := coalesce((p ->> k)::int, (c ->> 'padrao')::int); exception when others then raise exception '% precisa ser um número.', c ->> 'rotulo'; end;
      if v_n < (c ->> 'min')::int or v_n > (c ->> 'max')::int then
        raise exception '% vai de % a %.', c ->> 'rotulo', c ->> 'min', c ->> 'max';
      end if;
      v_out := v_out || jsonb_build_object(k, v_n);
    elsif c ->> 'tipo' = 'pessoa' then
      v_t := lower(btrim(coalesce(p ->> k, c ->> 'padrao')));
      if v_t not in ('gestor', 'responsavel') and not exists (
          select 1 from public.equipe e where e.escritorio_id = p_esc and lower(e.email) = v_t and coalesce(e.ativo, true)) then
        raise exception 'Escolha alguém da equipe em "%".', c ->> 'rotulo';
      end if;
      v_out := v_out || jsonb_build_object(k, v_t);
    elsif c ->> 'tipo' = 'etapa' then
      v_t := btrim(coalesce(p ->> k, c ->> 'padrao'));
      if not exists (select 1 from public.fluxo_status s join public.escritorio_areas a on a.area = s.area and a.escritorio_id = p_esc and a.ativa
                      where s.status = v_t) then
        raise exception 'A etapa "%" não existe nas áreas do escritório.', v_t;
      end if;
      v_out := v_out || jsonb_build_object(k, v_t);
    end if;
  end loop;
  return v_out;
end $$;

-- 5) Auxiliares: somar/subtrair dias úteis (fim de semana, feriados e feriados da comarca) e achar o gestor.
create or replace function public.hiadv_auto_uteis(p_dia date, p_n int)
returns date language plpgsql stable security definer set search_path to 'public' as $$
declare d date := p_dia; passo int := case when p_n < 0 then -1 else 1 end; i int := 0;
begin
  while i < abs(p_n) loop
    d := d + passo;
    if public.dia_util(d, 'estadual') then i := i + 1; end if;
  end loop;
  return d;
end $$;

create or replace function public.hiadv_auto_pessoa(p_esc uuid, p_para text, p_responsavel text)
returns text language sql stable security definer set search_path to 'public' as $$
  select case
    when p_para = 'responsavel' then nullif(p_responsavel, '')
    when p_para = 'gestor' or p_para is null then (select lower(e.email) from public.equipe e
       where e.escritorio_id = p_esc and e.papel = 'master' and coalesce(e.ativo, true) order by e.email limit 1)
    else p_para end
$$;

-- 6) O coração: o que a automação faria. Uma consulta por receita; a simulação e a execução usam a mesma.
--    p_desde: eventos (perícia marcada, caso novo, etapa) só contam a partir daí. Estados (parado, vencido) contam agora.
create or replace function public.hiadv_automacao_candidatos(p_esc uuid, p_modelo text, p jsonb, p_desde timestamptz)
returns table (chave text, titulo text, detalhe text, caso_id uuid, processo_id uuid, cliente_id uuid,
               responsavel text, prazo date, evento_id uuid, quando timestamptz)
language plpgsql stable security definer set search_path to 'public' as $$
declare v_hoje date := (now() at time zone 'America/Sao_Paulo')::date; v_n int := coalesce((p ->> 'dias')::int, 0);
begin
  if p_modelo in ('pericia_preparo', 'audiencia_preparo') then
    return query
      select 'auto:' || p_modelo || ':' || e.id, (case when p_modelo = 'pericia_preparo' then 'Preparar a perícia · ' else 'Preparar a audiência · ' end) || coalesce(cl.nome, 'cliente'),
             'Preparo criado com o roteiro de sempre.', k.id, k.processo_id, coalesce(k.cliente_id, (to_jsonb(e) ->> 'cliente_id')::uuid),
             coalesce(to_jsonb(e) ->> 'responsavel', k.responsavel_proximo), null::date, e.id, e.data_hora
        from (select x.id, x.caso_id, x.data_hora, to_jsonb(x) as j from public.pericias x
               where p_modelo = 'pericia_preparo' and x.escritorio_id = p_esc
              union all
              select x.id, x.caso_id, x.data_hora, to_jsonb(x) from public.audiencias x
               where p_modelo = 'audiencia_preparo' and x.escritorio_id = p_esc) e
        left join public.casos k on k.id = e.caso_id
        left join public.clientes cl on cl.id = coalesce(k.cliente_id, (e.j ->> 'cliente_id')::uuid)
       where e.data_hora > now() and coalesce(e.j ->> 'status', '') not in ('cancelada', 'cancelado', 'realizada')
         and coalesce((e.j ->> 'criado_em')::timestamptz, e.data_hora) >= p_desde;

  elsif p_modelo = 'caso_parado' then
    return query
      select 'auto:caso_parado:' || k.id || ':' || to_char(u.ultimo, 'YYYYMMDD'), 'Revisar caso parado · ' || coalesce(cl.nome, 'cliente'),
             format('O caso está em "%s" sem movimento desde %s.', k.status, to_char(u.ultimo, 'DD/MM/YYYY')),
             k.id, k.processo_id, k.cliente_id, k.responsavel_proximo, v_hoje, null::uuid, u.ultimo
        from public.casos k
        join public.fluxo_status f on f.area = k.via and f.status = k.status and not f.final
        left join public.clientes cl on cl.id = k.cliente_id
        cross join lateral (select greatest(k.criado_em, (select max(h.em) from public.casos_historico h where h.caso_id = k.id)) as ultimo) u
       where k.escritorio_id = p_esc and k.arquivado_em is null and u.ultimo < now() - make_interval(days => v_n);

  elsif p_modelo = 'cliente_sem_novidade' then
    return query
      select 'auto:sem_novidade:' || k.id || ':' || to_char(u.ultimo, 'YYYYMMDD'), 'Atualizar o cliente · ' || coalesce(cl.nome, 'cliente'),
             'Mensagem pronta para revisar e enviar (nada é enviado sozinho): Olá, ' || coalesce(split_part(cl.nome, ' ', 1), '') ||
             '! Passando para contar que o seu caso segue na etapa "' || k.status || '". Assim que houver novidade, avisamos por aqui. Qualquer dúvida, estamos à disposição.',
             k.id, k.processo_id, k.cliente_id, k.responsavel_proximo, v_hoje, null::uuid, u.ultimo
        from public.casos k
        join public.fluxo_status f on f.area = k.via and f.status = k.status and not f.final
        left join public.clientes cl on cl.id = k.cliente_id
        cross join lateral (select greatest(k.criado_em, (select max(h.em) from public.casos_historico h where h.caso_id = k.id),
                                     (select max(m.data_hora) from public.movimentacoes m where k.processo_id is not null and m.processo_id = k.processo_id)) as ultimo) u
       where k.escritorio_id = p_esc and k.arquivado_em is null and u.ultimo < now() - make_interval(days => v_n);

  elsif p_modelo = 'prazo_fatal_perto' then
    return query
      select 'auto:prazo_fatal:' || t.id, 'Conferir prazo fatal · ' || left(t.titulo, 120),
             format('O prazo fatal é %s e a tarefa ainda está aberta (responsável: %s).', to_char(t.prazo_fatal, 'DD/MM/YYYY'), coalesce(t.responsavel, 'ninguém')),
             t.caso_id, t.processo_id, t.cliente_id, public.hiadv_auto_pessoa(p_esc, p ->> 'para', t.responsavel), v_hoje, t.id, t.prazo_fatal::timestamptz
        from public.tarefas t
       where t.escritorio_id = p_esc and t.status = 'aberta' and t.arquivado_em is null and t.prazo_fatal is not null
         and t.prazo_fatal >= v_hoje and t.prazo_fatal <= public.hiadv_auto_uteis(v_hoje, v_n)
         and coalesce(t.chave, '') not like 'auto:prazo_fatal:%';

  elsif p_modelo = 'caso_novo_conferir' then
    return query
      select 'auto:caso_novo:' || k.id, 'Conferir dados e documentos · ' || coalesce(cl.nome, 'cliente'),
             'Caso novo em "' || k.status || '". Confira os dados do cliente e os documentos antes de seguir.',
             k.id, k.processo_id, k.cliente_id, k.responsavel_proximo, public.hiadv_auto_uteis(v_hoje, v_n), null::uuid, k.criado_em
        from public.casos k left join public.clientes cl on cl.id = k.cliente_id
       where k.escritorio_id = p_esc and k.arquivado_em is null and k.criado_em >= p_desde;

  elsif p_modelo = 'atendimento_sem_resposta' then
    return query
      select 'auto:atendimento:' || l.id || ':' || to_char(u.ultima, 'YYYYMMDDHH24MI'), 'Responder atendimento · ' || coalesce(l.nome, 'contato'),
             'O contato espera resposta desde ' || to_char(u.ultima at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || '.',
             null::uuid, null::uuid, null::uuid, l.responsavel, v_hoje, l.id, u.ultima
        from public.leads l
        cross join lateral (select m.direcao, m.enviada_em from public.lead_mensagens m where m.lead_id = l.id order by m.enviada_em desc limit 1) um_
        cross join lateral (select um_.enviada_em as ultima) u
       where l.escritorio_id = p_esc and l.etapa in ('novo', 'conversa', 'proposta') and um_.direcao = 'entrada'
         and u.ultima < now() - make_interval(hours => coalesce((p ->> 'horas')::int, 24))
      union all
      select 'auto:atendimento:' || l.id || ':novo', 'Responder atendimento · ' || coalesce(l.nome, 'contato'),
             'Contato novo sem nenhuma resposta desde ' || to_char(l.criado_em at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI') || '.',
             null::uuid, null::uuid, null::uuid, l.responsavel, v_hoje, l.id, l.criado_em
        from public.leads l
       where l.escritorio_id = p_esc and l.etapa = 'novo' and l.criado_em < now() - make_interval(hours => coalesce((p ->> 'horas')::int, 24))
         and not exists (select 1 from public.lead_mensagens m where m.lead_id = l.id);

  elsif p_modelo = 'honorario_vencido' then
    return query
      select 'auto:honorario:' || l.id, 'Cobrar parcela · ' || coalesce(cl.nome, 'cliente'),
             'Mensagem pronta para revisar e enviar (nada é enviado sozinho): Olá, ' || coalesce(split_part(cl.nome, ' ', 1), '') ||
             '! Lembramos que a parcela "' || coalesce(l.titulo, 'honorários') || '", de R$ ' || translate(to_char(l.valor, 'FM999G999G990D00'), ',.', '.,') ||
             ', venceu em ' || to_char(l.vencimento, 'DD/MM/YYYY') || '. Se já pagou, desconsidere. Qualquer dúvida, estamos à disposição.',
             h.caso_id, k.processo_id, coalesce((to_jsonb(h) ->> 'cliente_id')::uuid, k.cliente_id), public.hiadv_auto_pessoa(p_esc, p ->> 'para', k.responsavel_proximo), v_hoje, l.id, l.vencimento::timestamptz
        from public.fin_lancamentos l
        join public.honorarios h on h.id = l.honorario_id
        left join public.casos k on k.id = h.caso_id
        left join public.clientes cl on cl.id = coalesce((to_jsonb(h) ->> 'cliente_id')::uuid, k.cliente_id)
       where l.escritorio_id = p_esc and l.sentido = 'entrada' and l.pago_em is null
         and coalesce(to_jsonb(l) ->> 'cancelado_em', to_jsonb(l) ->> 'arquivado_em') is null
         and l.vencimento <= v_hoje - v_n;

  elsif p_modelo in ('beneficio_concedido', 'caso_concluido') then
    return query
      select 'auto:' || p_modelo || ':' || k.id || ':' || to_char(h.em, 'YYYYMMDD'),
             (case when p_modelo = 'beneficio_concedido' then 'Conferir implantação e cálculo · ' else 'Conferir pagamento final e arquivar · ' end) || coalesce(cl.nome, 'cliente'),
             case when p_modelo = 'beneficio_concedido'
                  then 'O caso chegou em "' || h.para || '". Confira a implantação, a DIB e o cálculo dos atrasados.'
                  else 'O caso foi concluído em "' || h.para || '". Confira o pagamento final dos honorários e arquive os documentos.' end,
             k.id, k.processo_id, k.cliente_id, k.responsavel_proximo, public.hiadv_auto_uteis(v_hoje, 2), null::uuid, h.em
        from public.casos_historico h
        join public.casos k on k.id = h.caso_id and k.escritorio_id = p_esc
        left join public.clientes cl on cl.id = k.cliente_id
       where h.em >= p_desde
         and ((p_modelo = 'beneficio_concedido' and h.para = coalesce(p ->> 'etapa', 'Concedido'))
           or (p_modelo = 'caso_concluido' and exists (select 1 from public.fluxo_status f where f.area = k.via and f.status = h.para and f.final)));
  end if;
end $$;

-- 7) Lista para a tela: catálogo + o estado do escritório + limite do plano + equipe e etapas para os ajustes.
create or replace function public.automacoes_listar()
returns json language plpgsql stable security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio();
begin
  if not public.is_equipe() then return json_build_object('itens', '[]'::json); end if;
  return json_build_object(
    'limite', public.hiadv_automacoes_limite(),
    'gestor', public.meu_papel() in ('master', 'code'),
    'itens', coalesce((select json_agg(json_build_object(
        'modelo', c.modelo, 'nome', c.nome, 'quando', c.quando, 'faz', c.faz, 'grupo', c.grupo, 'campos', c.campos,
        'ativo', coalesce(e.ativo, false), 'parametros', coalesce(e.parametros, '{}'::jsonb),
        'simulada_em', e.simulada_em, 'simulada_parametros', e.simulada_parametros, 'simulada_total', e.simulada_total,
        'ligada_em', e.ligada_em, 'ligada_por', e.ligada_por, 'pausada_em', e.pausada_em,
        'rodou_em', e.rodou_em, 'criou_total', coalesce(e.criou_total, 0), 'ultimo_erro', e.ultimo_erro, 'ultimo_erro_em', e.ultimo_erro_em) order by c.ordem)
      from public.automacoes_catalogo c left join public.escritorio_automacoes e on e.modelo = c.modelo and e.escritorio_id = v_esc
      where c.ativo), '[]'::json),
    'equipe', coalesce((select json_agg(json_build_object('email', lower(q.email), 'nome', coalesce(to_jsonb(q) ->> 'nome', q.email)) order by q.email)
      from public.equipe q where q.escritorio_id = v_esc and coalesce(q.ativo, true)), '[]'::json),
    'etapas', coalesce((select json_agg(distinct s.status) from public.fluxo_status s
      join public.escritorio_areas a on a.area = s.area and a.escritorio_id = v_esc and a.ativa), '[]'::json));
end $$;

-- 8) Simular: o que teria acontecido nos últimos 30 dias. Não cria nada; só guarda que a simulação foi feita.
create or replace function public.automacao_simular(p_modelo text, p_parametros jsonb)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_p jsonb; v_total int; v_itens json;
begin
  if public.meu_papel() is null or public.meu_papel() not in ('master', 'code') then return json_build_object('ok', false, 'erro', 'Só o gestor simula e liga automações.'); end if;
  begin v_p := public.hiadv_automacao_parametros(v_esc, p_modelo, p_parametros);
  exception when others then return json_build_object('ok', false, 'erro', sqlerrm); end;
  select count(*) into v_total from public.hiadv_automacao_candidatos(v_esc, p_modelo, v_p, now() - interval '30 days') c;
  select coalesce(json_agg(json_build_object('titulo', c.titulo, 'detalhe', c.detalhe, 'responsavel', c.responsavel, 'prazo', c.prazo, 'quando', c.quando,
           'ja', exists (select 1 from public.tarefas t where t.chave = c.chave)) order by c.quando desc nulls last), '[]'::json)
    into v_itens from (select * from public.hiadv_automacao_candidatos(v_esc, p_modelo, v_p, now() - interval '30 days') limit 20) c;
  insert into public.escritorio_automacoes (escritorio_id, modelo, parametros, simulada_em, simulada_parametros, simulada_total)
  values (v_esc, p_modelo, v_p, now(), v_p, v_total)
  on conflict (escritorio_id, modelo) do update set simulada_em = now(), simulada_parametros = v_p, simulada_total = v_total,
    parametros = case when escritorio_automacoes.ativo then escritorio_automacoes.parametros else v_p end;
  return json_build_object('ok', true, 'total', v_total, 'itens', v_itens, 'parametros', v_p);
end $$;

-- 9) Ligar ou pausar. Ligar exige: gestor, confirmação, simulação com os mesmos ajustes nas últimas 24 horas
--    e vaga no plano. Pausar não exige nada. As duas ficam na auditoria.
create or replace function public.automacao_salvar(p_modelo text, p_ativo boolean, p_parametros jsonb, p_confirmo boolean default false)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_email text := lower(auth.jwt() ->> 'email'); v_p jsonb;
        v_e public.escritorio_automacoes; v_lim int := public.hiadv_automacoes_limite(); v_n int;
begin
  if public.meu_papel() is null or public.meu_papel() not in ('master', 'code') then return json_build_object('ok', false, 'erro', 'Só o gestor simula e liga automações.'); end if;
  select * into v_e from public.escritorio_automacoes where escritorio_id = v_esc and modelo = p_modelo;
  begin v_p := public.hiadv_automacao_parametros(v_esc, p_modelo, p_parametros);
  exception when others then
    if p_ativo then return json_build_object('ok', false, 'erro', sqlerrm); end if;
    v_p := coalesce(v_e.parametros, '{}'::jsonb);  -- pausar nunca falha por causa de um ajuste
  end;
  if p_ativo then
    if not coalesce(p_confirmo, false) then return json_build_object('ok', false, 'erro', 'Confirme para ligar.'); end if;
    if v_e.simulada_em is null or v_e.simulada_em < now() - interval '24 hours' or v_e.simulada_parametros is distinct from v_p then
      return json_build_object('ok', false, 'erro', 'Simule com estes ajustes antes de ligar.');
    end if;
    if v_lim is not null and not coalesce(v_e.ativo, false) then
      select count(*) into v_n from public.escritorio_automacoes where escritorio_id = v_esc and ativo;
      if v_n >= v_lim then
        return json_build_object('ok', false, 'erro', format('Seu plano permite %s automações ligadas. Pause uma para ligar esta.', v_lim));
      end if;
    end if;
    update public.escritorio_automacoes set ativo = true, parametros = v_p,
      ligada_em = case when coalesce(v_e.ativo, false) then ligada_em else now() end, ligada_por = v_email
     where escritorio_id = v_esc and modelo = p_modelo;
    if not coalesce(v_e.ativo, false) or v_e.parametros is distinct from v_p then
      insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
      values (v_email, 'automacao', case when coalesce(v_e.ativo, false) then 'mudou os ajustes' else 'ligou' end, p_modelo || ' ' || v_p::text, v_esc);
    end if;
  else
    insert into public.escritorio_automacoes (escritorio_id, modelo, ativo, parametros, pausada_em, pausada_por)
    values (v_esc, p_modelo, false, v_p, now(), v_email)
    on conflict (escritorio_id, modelo) do update set ativo = false, pausada_em = now(), pausada_por = v_email;
    if coalesce(v_e.ativo, false) then
      insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'automacao', 'pausou', p_modelo, v_esc);
    end if;
  end if;
  return json_build_object('ok', true);
end $$;

-- 10) Executar as ligadas do escritório. Idempotente pela chave da tarefa. Um erro não para as outras.
create or replace function public.hiadv_automacoes_executar(p_esc uuid)
returns int language plpgsql security definer set search_path to 'public' as $$
declare a record; c record; v_criou int; v_total int := 0; v_n int; r json;
begin
  for a in select * from public.escritorio_automacoes where escritorio_id = p_esc and ativo order by modelo loop
    begin
      v_n := 0;
      for c in select * from public.hiadv_automacao_candidatos(p_esc, a.modelo, a.parametros, a.ligada_em) limit 200 loop
        if a.modelo in ('pericia_preparo', 'audiencia_preparo') then
          -- Reaproveita o preparo que já existe (roteiro, antecedência das Regras de atenção, uma vez só por evento).
          r := public.preparo_criar(case when a.modelo = 'pericia_preparo' then 'pericia' else 'audiencia' end, c.evento_id);
          if coalesce((r ->> 'ok')::boolean, true) and not coalesce((r ->> 'ja')::boolean, false) then v_n := v_n + 1; end if;
        else
          insert into public.tarefas (tipo, titulo, detalhe, caso_id, processo_id, cliente_id, responsavel, prazo, origem, chave, escritorio_id)
          values ('outro', left(c.titulo, 160), left(c.detalhe, 2000), c.caso_id, c.processo_id, c.cliente_id, c.responsavel, c.prazo, 'auto', c.chave, p_esc)
          on conflict (chave) do nothing;
          get diagnostics v_criou = row_count;
          if v_criou > 0 then
            v_n := v_n + 1;
            if c.caso_id is not null then
              begin perform public.caso_log(c.caso_id, 'automacao', 'Automação', null, left('Criou tarefa: ' || c.titulo, 600)); exception when others then null; end;
            end if;
          end if;
        end if;
      end loop;
      update public.escritorio_automacoes set rodou_em = now(), criou_total = criou_total + v_n, ultimo_erro = null
       where escritorio_id = p_esc and modelo = a.modelo;
      v_total := v_total + v_n;
    exception when others then
      update public.escritorio_automacoes set rodou_em = now(), ultimo_erro = left(sqlerrm, 300), ultimo_erro_em = now()
       where escritorio_id = p_esc and modelo = a.modelo;
    end;
  end loop;
  return v_total;
end $$;

-- 11) O app chama ao abrir (qualquer pessoa da equipe); roda no máximo a cada 15 minutos por escritório.
--     O gestor pode forçar com p_agora = true ("Rodar agora").
create or replace function public.automacoes_rodar(p_agora boolean default false)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_ult timestamptz; v_n int;
begin
  if v_esc is null or not public.is_equipe() then return json_build_object('ok', false); end if;
  if p_agora and public.meu_papel() not in ('master', 'code') then p_agora := false; end if;
  if not exists (select 1 from public.escritorio_automacoes where escritorio_id = v_esc and ativo) then return json_build_object('ok', true, 'criou', 0); end if;
  select rodou_em into v_ult from public.automacoes_rodadas where escritorio_id = v_esc for update skip locked;
  if not p_agora and v_ult is not null and v_ult > now() - interval '15 minutes' then return json_build_object('ok', true, 'criou', 0, 'pulou', true); end if;
  insert into public.automacoes_rodadas (escritorio_id, rodou_em) values (v_esc, now())
  on conflict (escritorio_id) do update set rodou_em = now();
  v_n := public.hiadv_automacoes_executar(v_esc);
  return json_build_object('ok', true, 'criou', v_n);
end $$;

revoke all on function public.hiadv_automacao_candidatos(uuid, text, jsonb, timestamptz), public.hiadv_automacoes_executar(uuid),
  public.hiadv_automacao_parametros(uuid, text, jsonb), public.hiadv_auto_pessoa(uuid, text, text), public.hiadv_auto_uteis(date, int) from public, anon, authenticated;
grant execute on function public.automacoes_listar(), public.automacao_simular(text, jsonb), public.automacao_salvar(text, boolean, jsonb, boolean),
  public.automacoes_rodar(boolean), public.hiadv_automacoes_limite() to authenticated;
revoke all on function public.automacoes_listar(), public.automacao_simular(text, jsonb), public.automacao_salvar(text, boolean, jsonb, boolean),
  public.automacoes_rodar(boolean) from anon;

commit;
