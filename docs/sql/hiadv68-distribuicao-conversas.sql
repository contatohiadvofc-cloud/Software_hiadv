-- HiAdv 68 (18/12/2026): distribuição das conversas novas (WhatsApp, formulário do site e Lead Ads) por rodízio e expediente.
-- O ADM escolhe quem entra, o jeito de dividir ("um de cada vez" ou "menos conversas abertas"), o expediente do escritório
-- e, se quiser, um horário próprio por pessoa. Quem voltar em até N dias (padrão 90) fica com o mesmo atendente.
-- Sem configuração salva, nada muda: vale o jeito de antes (menos atendimentos abertos, toda a equipe, a qualquer hora).
-- O expediente do escritório usa a mesma tabela do horário de acesso (hiadv65); o "create if not exists" deixa aplicar em qualquer ordem.
-- Depende de hiadv38 (WhatsApp) e hiadv39 (captação).
begin;

-- Expediente do escritório (mesmo formato do hiadv65). "ligado" é só do bloqueio de acesso; a distribuição usa dias e horas sempre.
create table if not exists public.escritorio_expediente (
  escritorio_id uuid primary key references public.escritorios(id) on delete cascade,
  ligado boolean not null default false,
  dias smallint[] not null default '{1,2,3,4,5}',
  inicio time not null default '08:00',
  fim time not null default '18:00',
  fuso text not null default 'America/Sao_Paulo',
  atualizado_em timestamptz not null default now(),
  atualizado_por text,
  constraint escritorio_expediente_dias check (dias <@ '{1,2,3,4,5,6,7}'::smallint[]),
  constraint escritorio_expediente_horas check (inicio <> fim)
);
alter table public.escritorio_expediente enable row level security;
-- Igual ao hiadv65: leitura pela equipe do escritório; escrita só por RPC.
drop policy if exists escritorio_expediente_ler on public.escritorio_expediente;
create policy escritorio_expediente_ler on public.escritorio_expediente for select to authenticated
  using (escritorio_id = public.meu_escritorio() or public.hiadv_sou_code());

create table if not exists public.atendimento_distribuicao (
  escritorio_id uuid primary key references public.escritorios(id) on delete cascade,
  modo text not null default 'carga' check (modo in ('carga', 'vez')),
  retorno_dias int not null default 90 check (retorno_dias between 0 and 365),
  ultimo text,
  atualizado_em timestamptz not null default now(),
  atualizado_por text
);
alter table public.atendimento_distribuicao enable row level security;
drop policy if exists atendimento_distribuicao_ler on public.atendimento_distribuicao;
create policy atendimento_distribuicao_ler on public.atendimento_distribuicao for select to authenticated
  using (escritorio_id = public.meu_escritorio() and public.hiadv_sou_gestor());

-- Quem entra na distribuição. Horário vazio = expediente do escritório.
create table if not exists public.atendimento_distribuicao_pessoas (
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  email text not null,
  ordem int not null default 0,
  dias smallint[],
  inicio time,
  fim time,
  primary key (escritorio_id, email),
  check ((dias is null and inicio is null and fim is null) or (dias is not null and inicio is not null and fim is not null and inicio <> fim))
);
alter table public.atendimento_distribuicao_pessoas enable row level security;
drop policy if exists atendimento_distribuicao_pessoas_ler on public.atendimento_distribuicao_pessoas;
create policy atendimento_distribuicao_pessoas_ler on public.atendimento_distribuicao_pessoas for select to authenticated
  using (escritorio_id = public.meu_escritorio() and public.hiadv_sou_gestor());

-- Por que o atendimento foi para aquela pessoa (aparece em uma linha no card).
alter table public.leads add column if not exists distribuicao text;

-- Está dentro do horário? (dias: 1 = segunda ... 7 = domingo). Fim antes do início = turno que vira a meia-noite (como no hiadv65).
create or replace function public.hiadv68_no_horario(p_quando timestamptz, p_dias smallint[], p_inicio time, p_fim time, p_fuso text)
returns boolean language sql immutable as $$
  with l as (select (p_quando at time zone p_fuso) as t)
  select coalesce(case
    when p_inicio < p_fim then extract(isodow from l.t)::smallint = any (p_dias) and l.t::time >= p_inicio and l.t::time < p_fim
    else (extract(isodow from l.t)::smallint = any (p_dias) and l.t::time >= p_inicio)
      or ((extract(isodow from l.t)::int + 5) % 7 + 1)::smallint = any (p_dias) and l.t::time < p_fim
  end, false) from l
$$;

-- Quando começa o próximo expediente (nos próximos 7 dias), contando de p_quando.
create or replace function public.hiadv68_proximo_inicio(p_quando timestamptz, p_dias smallint[], p_inicio time, p_fuso text)
returns timestamptz language sql immutable as $$
  select min(((((p_quando at time zone p_fuso)::date + d) + p_inicio) at time zone p_fuso))
    from generate_series(0, 7) d
   where extract(isodow from ((p_quando at time zone p_fuso)::date + d))::smallint = any (coalesce(p_dias, '{}'))
     and ((((p_quando at time zone p_fuso)::date + d) + p_inicio) at time zone p_fuso) > p_quando
$$;

-- Escolhe quem recebe o atendimento novo. Devolve {email, motivo}. Com p_simular = true não avança a vez.
-- motivo: 'carga' | 'vez' | 'retorno:<dias>' | 'fora' (fora do expediente: quem começa primeiro) | null (sem ninguém).
create or replace function public.hiadv68_escolher(p_escritorio uuid, p_telefone text, p_simular boolean default false)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  c public.atendimento_distribuicao%rowtype;
  x public.escritorio_expediente%rowtype;
  v_tel text := regexp_replace(regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g'), '^55(?=\d{10,11}$)', '');
  v_email text; v_quando timestamptz; v_fora boolean := false; v_ult int;
begin
  if p_simular then
    select * into c from public.atendimento_distribuicao where escritorio_id = p_escritorio;
  else
    select * into c from public.atendimento_distribuicao where escritorio_id = p_escritorio for update;
  end if;

  -- Sem configuração: o jeito de antes.
  if c.escritorio_id is null then
    select q.email into v_email from public.equipe q
     where q.escritorio_id = p_escritorio and coalesce(q.ativo, true) and q.papel in ('master', 'colaborador')
     order by (select count(*) from public.leads l where l.escritorio_id = p_escritorio and l.responsavel = q.email and l.etapa in ('novo', 'conversa', 'proposta')), q.email
     limit 1;
    return jsonb_build_object('email', v_email, 'motivo', case when v_email is null then null else 'carga' end);
  end if;

  -- Cliente que volta: mesmo atendente da última conversa, se ainda estiver ativo.
  if c.retorno_dias > 0 and v_tel <> '' then
    select l.responsavel, coalesce(l.atualizado_em, l.criado_em) into v_email, v_quando
      from public.leads l
      join public.equipe q on q.escritorio_id = l.escritorio_id and q.email = l.responsavel and coalesce(q.ativo, true) and q.papel in ('master', 'colaborador')
     where l.escritorio_id = p_escritorio
       and regexp_replace(regexp_replace(coalesce(l.telefone, ''), '\D', '', 'g'), '^55(?=\d{10,11}$)', '') = v_tel
       and coalesce(l.atualizado_em, l.criado_em) >= now() - make_interval(days => c.retorno_dias)
     order by coalesce(l.atualizado_em, l.criado_em) desc
     limit 1;
    if v_email is not null then
      return jsonb_build_object('email', v_email, 'motivo', 'retorno:' || greatest(0, (now()::date - v_quando::date)));
    end if;
  end if;

  select * into x from public.escritorio_expediente where escritorio_id = p_escritorio;
  if x.escritorio_id is null then x.dias := '{1,2,3,4,5}'; x.inicio := '08:00'; x.fim := '18:00'; x.fuso := 'America/Sao_Paulo'; end if;

  if to_regclass('pg_temp.hiadv68_cand') is null then
    create temporary table hiadv68_cand (email text primary key, ordem int, abertas int, agora boolean, proximo timestamptz) on commit drop;
  end if;
  delete from hiadv68_cand;
  insert into hiadv68_cand
  select q.email, p.ordem,
         (select count(*) from public.leads l where l.escritorio_id = p_escritorio and l.responsavel = q.email and l.etapa in ('novo', 'conversa', 'proposta')),
         public.hiadv68_no_horario(now(), coalesce(p.dias, x.dias), coalesce(p.inicio, x.inicio), coalesce(p.fim, x.fim), x.fuso),
         public.hiadv68_proximo_inicio(now(), coalesce(p.dias, x.dias), coalesce(p.inicio, x.inicio), x.fuso)
    from public.atendimento_distribuicao_pessoas p
    join public.equipe q on q.escritorio_id = p.escritorio_id and q.email = p.email and coalesce(q.ativo, true) and q.papel in ('master', 'colaborador')
   where p.escritorio_id = p_escritorio;

  if not exists (select 1 from hiadv68_cand) then
    return jsonb_build_object('email', null, 'motivo', null);
  end if;

  -- Fora do expediente de todos: fica só quem começa primeiro.
  if not exists (select 1 from hiadv68_cand where agora) then
    v_fora := true;
    delete from hiadv68_cand where proximo is distinct from (select min(proximo) from hiadv68_cand);
    if not exists (select 1 from hiadv68_cand) then
      -- Ninguém tem expediente marcado: segue o rodízio entre todos.
      insert into hiadv68_cand
      select q.email, p.ordem, 0, true, null from public.atendimento_distribuicao_pessoas p
        join public.equipe q on q.escritorio_id = p.escritorio_id and q.email = p.email and coalesce(q.ativo, true) and q.papel in ('master', 'colaborador')
       where p.escritorio_id = p_escritorio;
    end if;
  else
    delete from hiadv68_cand where not agora;
  end if;

  if c.modo = 'vez' then
    -- Próximo na ordem depois de quem recebeu por último; volta ao começo da lista.
    select p.ordem into v_ult from public.atendimento_distribuicao_pessoas p where p.escritorio_id = p_escritorio and p.email = c.ultimo;
    select k.email into v_email from hiadv68_cand k
     order by case when v_ult is null or k.ordem > v_ult or (k.ordem = v_ult and k.email > c.ultimo) then 0 else 1 end, k.ordem, k.email
     limit 1;
  else
    select k.email into v_email from hiadv68_cand k order by k.abertas, k.ordem, k.email limit 1;
  end if;

  if not p_simular and v_email is not null then
    update public.atendimento_distribuicao set ultimo = v_email where escritorio_id = p_escritorio;
  end if;
  return jsonb_build_object('email', v_email, 'motivo', case when v_email is null then null when v_fora then 'fora' else c.modo end);
end $$;
revoke all on function public.hiadv68_escolher(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.hiadv68_escolher(uuid, text, boolean) to service_role;

-- Configuração para a tela (só o gestor).
create or replace function public.distribuicao_obter()
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); c public.atendimento_distribuicao%rowtype; x public.escritorio_expediente%rowtype;
begin
  if v_esc is null or not public.hiadv_sou_gestor() then return json_build_object('ok', false, 'erro', 'Só o gestor do escritório configura a distribuição.'); end if;
  select * into c from public.atendimento_distribuicao where escritorio_id = v_esc;
  select * into x from public.escritorio_expediente where escritorio_id = v_esc;
  return json_build_object('ok', true,
    'configurado', c.escritorio_id is not null,
    'modo', coalesce(c.modo, 'carga'), 'retorno_dias', coalesce(c.retorno_dias, 90), 'ultimo', c.ultimo,
    'expediente', json_build_object('dias', coalesce(x.dias, '{1,2,3,4,5}'::smallint[]), 'inicio', to_char(coalesce(x.inicio, '08:00'::time), 'HH24:MI'), 'fim', to_char(coalesce(x.fim, '18:00'::time), 'HH24:MI')),
    'pessoas', coalesce((
      select json_agg(json_build_object('email', q.email, 'nome', coalesce(nullif(q.nome, ''), q.email),
               'incluida', p.email is not null or c.escritorio_id is null, 'ordem', coalesce(p.ordem, 0),
               'dias', p.dias, 'inicio', to_char(p.inicio, 'HH24:MI'), 'fim', to_char(p.fim, 'HH24:MI'),
               'abertas', (select count(*) from public.leads l where l.escritorio_id = v_esc and l.responsavel = q.email and l.etapa in ('novo', 'conversa', 'proposta')))
             order by coalesce(p.ordem, 9999), q.nome, q.email)
        from public.equipe q
        left join public.atendimento_distribuicao_pessoas p on p.escritorio_id = q.escritorio_id and p.email = q.email
       where q.escritorio_id = v_esc and coalesce(q.ativo, true) and q.papel in ('master', 'colaborador')), '[]'::json),
    'agora', case when c.escritorio_id is null then null else public.hiadv68_escolher(v_esc, null, true) end);
end $$;
revoke all on function public.distribuicao_obter() from public, anon;
grant execute on function public.distribuicao_obter() to authenticated;

-- Salva (só o gestor). p = {modo, retorno_dias, expediente: {dias, inicio, fim}, pessoas: [{email, dias?, inicio?, fim?}]} (a ordem da lista é a ordem da vez).
create or replace function public.distribuicao_salvar(p jsonb)
returns json language plpgsql security definer set search_path to 'public' as $$
declare
  v_esc uuid := public.meu_escritorio(); v_email text := lower(auth.jwt() ->> 'email');
  v_modo text := p ->> 'modo'; v_ret int; v_dias smallint[]; v_ini time; v_fim time; e jsonb; i int := 0; v_pd smallint[]; v_pi time; v_pf time;
begin
  if v_esc is null or not public.hiadv_sou_gestor() then return json_build_object('ok', false, 'erro', 'Só o gestor do escritório configura a distribuição.'); end if;
  if v_modo not in ('carga', 'vez') then return json_build_object('ok', false, 'erro', 'Escolha como dividir as conversas.'); end if;
  begin
    v_ret := (p ->> 'retorno_dias')::int;
    v_dias := array(select distinct d::smallint from jsonb_array_elements_text(p -> 'expediente' -> 'dias') d order by 1);
    v_ini := (p -> 'expediente' ->> 'inicio')::time; v_fim := (p -> 'expediente' ->> 'fim')::time;
  exception when others then return json_build_object('ok', false, 'erro', 'Dados inválidos.'); end;
  if v_ret is null or v_ret < 0 or v_ret > 365 then return json_build_object('ok', false, 'erro', 'Cliente que volta: use de 0 a 365 dias.'); end if;
  if cardinality(v_dias) = 0 or exists (select 1 from unnest(v_dias) d where d < 1 or d > 7) then return json_build_object('ok', false, 'erro', 'Marque ao menos um dia do expediente.'); end if;
  if v_ini is null or v_fim is null or v_ini = v_fim then return json_build_object('ok', false, 'erro', 'O expediente precisa ter começo e fim diferentes.'); end if;
  if jsonb_typeof(p -> 'pessoas') <> 'array' or jsonb_array_length(p -> 'pessoas') = 0 then return json_build_object('ok', false, 'erro', 'Escolha ao menos uma pessoa.'); end if;
  if jsonb_array_length(p -> 'pessoas') > 60 then return json_build_object('ok', false, 'erro', 'Pessoas demais.'); end if;

  insert into public.atendimento_distribuicao (escritorio_id, modo, retorno_dias, atualizado_em, atualizado_por)
  values (v_esc, v_modo, v_ret, now(), v_email)
  on conflict (escritorio_id) do update set modo = excluded.modo, retorno_dias = excluded.retorno_dias, atualizado_em = now(), atualizado_por = v_email;
  insert into public.escritorio_expediente (escritorio_id, dias, inicio, fim, atualizado_em, atualizado_por)
  values (v_esc, v_dias, v_ini, v_fim, now(), v_email)
  on conflict (escritorio_id) do update set dias = excluded.dias, inicio = excluded.inicio, fim = excluded.fim, atualizado_em = now(), atualizado_por = v_email;

  delete from public.atendimento_distribuicao_pessoas where escritorio_id = v_esc;
  for e in select * from jsonb_array_elements(p -> 'pessoas') loop
    if not exists (select 1 from public.equipe q where q.escritorio_id = v_esc and q.email = lower(e ->> 'email') and coalesce(q.ativo, true) and q.papel in ('master', 'colaborador')) then
      raise exception 'Pessoa fora da equipe ativa: %', e ->> 'email' using errcode = 'P0001';
    end if;
    v_pd := null; v_pi := null; v_pf := null;
    if e ? 'dias' and jsonb_typeof(e -> 'dias') = 'array' then
      begin
        v_pd := array(select distinct d::smallint from jsonb_array_elements_text(e -> 'dias') d order by 1);
        v_pi := (e ->> 'inicio')::time; v_pf := (e ->> 'fim')::time;
      exception when others then raise exception 'Horário inválido para %', e ->> 'email' using errcode = 'P0001'; end;
      if cardinality(v_pd) = 0 or exists (select 1 from unnest(v_pd) d where d < 1 or d > 7) or v_pi is null or v_pf is null or v_pi = v_pf then
        raise exception 'Horário inválido para %', e ->> 'email' using errcode = 'P0001';
      end if;
    end if;
    insert into public.atendimento_distribuicao_pessoas (escritorio_id, email, ordem, dias, inicio, fim)
    values (v_esc, lower(e ->> 'email'), i, v_pd, v_pi, v_pf)
    on conflict (escritorio_id, email) do nothing;
    i := i + 1;
  end loop;

  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (v_email, 'atendimentos', 'mudou a distribuição das conversas', v_modo || ', ' || i || ' pessoa(s), retorno ' || v_ret || ' dias', v_esc);
  return public.distribuicao_obter();
exception when sqlstate 'P0001' then
  return json_build_object('ok', false, 'erro', sqlerrm);
end $$;
revoke all on function public.distribuicao_salvar(jsonb) from public, anon;
grant execute on function public.distribuicao_salvar(jsonb) to authenticated;

-- Motivo da distribuição dos atendimentos (a lista de Atendimentos junta pelo id).
create or replace function public.hiadv_leads_distribuicao()
returns json language sql stable security definer set search_path to 'public' as $$
  select coalesce(json_agg(json_build_object('id', l.id, 'distribuicao', l.distribuicao)), '[]'::json)
    from public.leads l
   where l.escritorio_id = public.meu_escritorio() and public.hiadv_pode('atendimentos', 'ver')
     and l.distribuicao is not null and l.etapa in ('novo', 'conversa', 'proposta')
$$;
revoke all on function public.hiadv_leads_distribuicao() from public, anon;
grant execute on function public.hiadv_leads_distribuicao() to authenticated;

-- WhatsApp (hiadv38): igual, trocando só a escolha do responsável.
create or replace function public.conector_whatsapp_receber(p_escritorio uuid, p_itens jsonb)
returns json language plpgsql security definer set search_path to 'public' as $$
declare
  m jsonb; v_tel text; v_lead uuid; v_novos int := 0; v_msgs int := 0; v_criou int; v_resp text; v_dist jsonb; v_triagem boolean; v_eh_novo boolean; v_saida jsonb := '[]'::jsonb;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not public.hiadv_pode_escritorio(p_escritorio, 'whatsapp') then return json_build_object('ok', false, 'erro', 'plano'); end if;
  select e.ativo and coalesce(e.parametros ->> 'modo', 'basico') = 'basico' into v_triagem
    from public.escritorio_agentes e where e.escritorio_id = p_escritorio and e.agente = 'triagem';
  for m in select * from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) limit 50 loop
    v_tel := regexp_replace(coalesce(m ->> 'telefone', ''), '\D', '', 'g');
    if v_tel !~ '^\d{10,15}$' or coalesce(m ->> 'id', '') = '' then continue; end if;
    if exists (select 1 from public.lead_mensagens where escritorio_id = p_escritorio and wa_id = m ->> 'id') then continue; end if;
    v_tel := regexp_replace(v_tel, '^55(?=\d{10,11}$)', '');
    select l.id into v_lead from public.leads l
     where l.escritorio_id = p_escritorio and l.etapa in ('novo', 'conversa', 'proposta')
       and regexp_replace(regexp_replace(coalesce(l.telefone, ''), '\D', '', 'g'), '^55(?=\d{10,11}$)', '') = v_tel
     order by l.criado_em desc limit 1;
    v_eh_novo := v_lead is null;
    if v_lead is null then
      -- Rodízio e expediente do hiadv68 (sem configuração, o jeito de antes).
      v_dist := public.hiadv68_escolher(p_escritorio, v_tel);
      v_resp := v_dist ->> 'email';
      insert into public.leads (escritorio_id, nome, telefone, origem, assunto, responsavel, proximo_contato, criado_por, distribuicao)
      values (p_escritorio, left(coalesce(nullif(btrim(m ->> 'nome'), ''), 'Contato ' || right(v_tel, 4)), 120), v_tel, 'WhatsApp',
              left(nullif(btrim(m ->> 'texto'), ''), 2000), v_resp, v_hoje, 'whatsapp', v_dist ->> 'motivo')
      returning id into v_lead;
      v_novos := v_novos + 1;
      if coalesce(v_triagem, false) then
        insert into public.tarefas (tipo, titulo, detalhe, cliente_id, responsavel, prazo, origem, chave, escritorio_id)
        values ('outro', left('Primeiro contato: ' || coalesce(nullif(btrim(m ->> 'nome'), ''), v_tel), 160),
                left('Chegou pelo WhatsApp: "' || coalesce(m ->> 'texto', '(sem texto)') || '"' ||
                  E'\nPara a triagem, pergunte: o que aconteceu e quando; profissão na época; documentos que já tem (laudos, exames, CNIS); se já pediu algo ao INSS ou à Justiça.' ||
                  E'\nO contato está em Atendimentos.', 2000),
                null, v_resp, v_hoje, 'auto', 'whatsapp:' || v_lead::text, p_escritorio)
        on conflict (chave) do nothing;
      end if;
    end if;
    insert into public.lead_mensagens (escritorio_id, lead_id, tipo, texto, wa_id, enviada_em)
    values (p_escritorio, v_lead, left(coalesce(m ->> 'tipo', 'texto'), 20), left(m ->> 'texto', 4000), m ->> 'id',
            coalesce(to_timestamp(nullif(m ->> 'quando', '')::bigint), now()))
    on conflict (escritorio_id, wa_id) do nothing;
    get diagnostics v_criou = row_count;
    v_msgs := v_msgs + v_criou;
    update public.leads set atualizado_em = now() where id = v_lead;
    if v_criou > 0 then v_saida := v_saida || jsonb_build_object('lead', v_lead, 'telefone', v_tel, 'texto', m ->> 'texto', 'novo', v_eh_novo); end if;
  end loop;
  return json_build_object('ok', true, 'novos', v_novos, 'mensagens', v_msgs, 'itens', v_saida);
end $$;
revoke all on function public.conector_whatsapp_receber(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.conector_whatsapp_receber(uuid, jsonb) to service_role;

-- Formulário do site e Lead Ads (hiadv39): igual, trocando só a escolha do responsável.
create or replace function public.conector_captacao_receber(p_escritorio uuid, p_item jsonb)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_tel text := regexp_replace(coalesce(p_item ->> 'telefone', ''), '\D', '', 'g'); v_lead uuid; v_dist jsonb;
begin
  if not public.hiadv_pode_escritorio(p_escritorio, 'captacao') then return json_build_object('ok', false, 'erro', 'plano'); end if;
  if length(btrim(coalesce(p_item ->> 'nome', ''))) < 2 or v_tel !~ '^\d{10,11}$' then return json_build_object('ok', false, 'erro', 'dados'); end if;
  select l.id into v_lead from public.leads l
   where l.escritorio_id = p_escritorio and l.etapa in ('novo', 'conversa', 'proposta')
     and regexp_replace(regexp_replace(coalesce(l.telefone, ''), '\D', '', 'g'), '^55(?=\d{10,11}$)', '') = v_tel limit 1;
  if v_lead is not null then
    update public.leads set assunto = left(coalesce(assunto || E'\n', '') || 'Chegou de novo por ' || coalesce(p_item ->> 'origem', 'captação') ||
      coalesce(' (' || nullif(p_item ->> 'campanha', '') || ')', '') || coalesce(': ' || nullif(p_item ->> 'assunto', ''), ''), 2000), atualizado_em = now()
     where id = v_lead;
    return json_build_object('ok', true, 'lead', v_lead, 'novo', false);
  end if;
  v_dist := public.hiadv68_escolher(p_escritorio, v_tel);
  insert into public.leads (escritorio_id, nome, telefone, origem, campanha, assunto, responsavel, proximo_contato, criado_por, distribuicao)
  values (p_escritorio, left(btrim(p_item ->> 'nome'), 120), v_tel, left(coalesce(nullif(p_item ->> 'origem', ''), 'Site'), 40),
          left(nullif(p_item ->> 'campanha', ''), 120),
          left(nullif(concat_ws(E'\n', nullif(p_item ->> 'assunto', ''), 'Campanha: ' || nullif(p_item ->> 'campanha', '')), ''), 2000), v_dist ->> 'email',
          (now() at time zone 'America/Sao_Paulo')::date, 'captacao', v_dist ->> 'motivo')
  returning id into v_lead;
  return json_build_object('ok', true, 'lead', v_lead, 'novo', true);
end $$;
revoke all on function public.conector_captacao_receber(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.conector_captacao_receber(uuid, jsonb) to service_role;

commit;
