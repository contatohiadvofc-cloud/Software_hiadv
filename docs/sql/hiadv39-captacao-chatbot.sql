-- HiAdv 39 (01/12/2026): captação unificada e roteiro do chatbot (Sênior). Depende do hiadv38.
-- Captação: endereço próprio que recebe contatos do site, do formulário do anúncio (via Make/Zapier) e de outras ferramentas;
-- cada contato vira atendimento com a origem e a campanha. Chatbot: roteiro declarativo (só dados), conferido aqui de novo.
begin;

alter table public.escritorio_conectores drop constraint if exists escritorio_conectores_conector_check;
alter table public.escritorio_conectores add constraint escritorio_conectores_conector_check check (conector in ('ia_openai','ia_compat','ia_anthropic','ia_gemini','djen_oab','escavador','judit','email_intimacoes','webhook_intimacoes','csv_intimacoes','whatsapp','captacao'));
alter table public.leads add column if not exists campanha text;

create or replace function public.conector_webhook_gerar(p_conector text)
returns json language plpgsql security definer set search_path to 'public', 'extensions' as $function$
declare v_email text := lower(auth.jwt() ->> 'email'); v_esc uuid := public.meu_escritorio(); v_tok text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not public.hiadv31_sou_adm() then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório gera o endereço.'); end if;
  if p_conector not in ('email_intimacoes', 'webhook_intimacoes', 'whatsapp', 'captacao') then return json_build_object('ok', false, 'erro', 'Este conector não recebe envios.'); end if;
  if p_conector = 'whatsapp' and not public.hiadv_pode('whatsapp') then return json_build_object('ok', false, 'erro', 'O WhatsApp vinculado faz parte do plano Pleno.'); end if;
  if p_conector = 'captacao' and not public.hiadv_pode('captacao') then return json_build_object('ok', false, 'erro', 'A captação unificada faz parte do plano Sênior.'); end if;
  insert into public.escritorio_conectores (escritorio_id, conector, ativo, webhook_hash, configurado_por, configurado_em)
  values (v_esc, p_conector, p_conector <> 'whatsapp', encode(extensions.digest(v_tok, 'sha256'), 'hex'), v_email, now())
  on conflict (escritorio_id, conector) do update set webhook_hash = excluded.webhook_hash,
    ativo = case when p_conector = 'whatsapp' then public.escritorio_conectores.ativo else true end, configurado_por = v_email, configurado_em = now();
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'conector', 'gerou endereço de recebimento', p_conector, v_esc);
  return json_build_object('ok', true, 'token', v_tok);
end $function$;

-- Só a função "conectores" chama. Telefone já em atendimento aberto não duplica: a origem nova fica anotada.
create or replace function public.conector_captacao_receber(p_escritorio uuid, p_item jsonb)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_tel text := regexp_replace(coalesce(p_item ->> 'telefone', ''), '\D', '', 'g'); v_lead uuid; v_resp text;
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
  select q.email into v_resp from public.equipe q
   where q.escritorio_id = p_escritorio and coalesce(q.ativo, true) and q.papel in ('master', 'colaborador')
   order by (select count(*) from public.leads x where x.escritorio_id = p_escritorio and x.responsavel = q.email and x.etapa in ('novo', 'conversa', 'proposta')), q.email
   limit 1;
  insert into public.leads (escritorio_id, nome, telefone, origem, campanha, assunto, responsavel, proximo_contato, criado_por)
  values (p_escritorio, left(btrim(p_item ->> 'nome'), 120), v_tel, left(coalesce(nullif(p_item ->> 'origem', ''), 'Site'), 40),
          left(nullif(p_item ->> 'campanha', ''), 120),
          left(nullif(concat_ws(E'\n', nullif(p_item ->> 'assunto', ''), 'Campanha: ' || nullif(p_item ->> 'campanha', '')), ''), 2000), v_resp,
          (now() at time zone 'America/Sao_Paulo')::date, 'captacao')
  returning id into v_lead;
  return json_build_object('ok', true, 'lead', v_lead, 'novo', true);
end $$;
revoke all on function public.conector_captacao_receber(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.conector_captacao_receber(uuid, jsonb) to service_role;

-- Roteiro do chatbot (um por escritório), versionado pelo histórico da auditoria.
create table if not exists public.chatbot_roteiros (
  escritorio_id uuid primary key references public.escritorios(id) on delete cascade,
  roteiro jsonb not null,
  atualizado_por text, atualizado_em timestamptz not null default now()
);
alter table public.chatbot_roteiros enable row level security;
drop policy if exists chatbot_roteiros_ler on public.chatbot_roteiros;
create policy chatbot_roteiros_ler on public.chatbot_roteiros for select to authenticated using (escritorio_id = public.meu_escritorio() and public.is_equipe());

create or replace function public.hiadv_chatbot_roteiro()
returns json language sql stable security definer set search_path to 'public' as $$
  select roteiro::json from public.chatbot_roteiros where escritorio_id = public.meu_escritorio() and public.is_equipe()
$$;
grant execute on function public.hiadv_chatbot_roteiro() to authenticated;

-- Conferência do lado do servidor (a tela confere tudo antes; aqui, estrutura, tamanhos, destinos e texto sem marcação).
create or replace function public.hiadv_chatbot_salvar(p_roteiro jsonb)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); p jsonb; o jsonb; v_ids text[]; v_fim boolean := false;
begin
  if public.meu_papel() is null or public.meu_papel() not in ('master', 'code') then return json_build_object('ok', false, 'erro', 'Só o Gestor Master edita o chatbot.'); end if;
  if not public.hiadv_pode('chatbot') then return json_build_object('ok', false, 'erro', 'O chatbot faz parte do plano Sênior.'); end if;
  if jsonb_typeof(p_roteiro) = 'object' then p_roteiro := p_roteiro - 'ativo'; end if;
  if jsonb_typeof(p_roteiro) <> 'object' or (p_roteiro ->> 'versao') <> '1' or jsonb_typeof(p_roteiro -> 'passos') <> 'array'
     or jsonb_array_length(p_roteiro -> 'passos') not between 1 and 20 or length(p_roteiro::text) > 20000 then
    return json_build_object('ok', false, 'erro', 'Roteiro inválido.'); end if;
  select array_agg(x ->> 'id') into v_ids from jsonb_array_elements(p_roteiro -> 'passos') x;
  if (select count(distinct i) from unnest(v_ids) i) <> array_length(v_ids, 1) or not (p_roteiro ->> 'inicio') = any (v_ids) then
    return json_build_object('ok', false, 'erro', 'Roteiro inválido.'); end if;
  for p in select * from jsonb_array_elements(p_roteiro -> 'passos') loop
    if coalesce(p ->> 'id', '') !~ '^[a-z0-9_]{1,30}$' or length(btrim(coalesce(p ->> 'pergunta', ''))) not between 3 and 400
       or (p ->> 'pergunta') ~* '(<[a-z/!]|\{\{|\$\{|javascript:)'
       or (p ->> 'pergunta') ~* '(garant|com certeza|100 ?%|vai ganhar|sem risco)'
       or coalesce(p ->> 'tipo', '') not in ('texto', 'opcoes', 'fim') or coalesce(p ->> 'campo', '') not in ('nome', 'assunto', 'area', 'nenhum') then
      return json_build_object('ok', false, 'erro', format('Pergunta "%s" inválida.', p ->> 'id')); end if;
    if p ->> 'tipo' = 'fim' then v_fim := true; end if;
    if p ->> 'tipo' = 'texto' and not (p ->> 'proximo') = any (v_ids) then return json_build_object('ok', false, 'erro', format('Pergunta "%s" sem próxima.', p ->> 'id')); end if;
    if p ->> 'tipo' = 'opcoes' then
      if jsonb_typeof(p -> 'opcoes') <> 'array' or jsonb_array_length(p -> 'opcoes') not between 2 and 6 then return json_build_object('ok', false, 'erro', format('Pergunta "%s": de 2 a 6 opções.', p ->> 'id')); end if;
      for o in select * from jsonb_array_elements(p -> 'opcoes') loop
        if length(btrim(coalesce(o ->> 'rotulo', ''))) not between 1 and 40 or not (o ->> 'proximo') = any (v_ids) then
          return json_build_object('ok', false, 'erro', format('Pergunta "%s": opção inválida.', p ->> 'id')); end if;
      end loop;
    end if;
  end loop;
  if not v_fim then return json_build_object('ok', false, 'erro', 'Inclua um passo final.'); end if;
  insert into public.chatbot_roteiros (escritorio_id, roteiro, atualizado_por) values (v_esc, p_roteiro, lower(auth.jwt() ->> 'email'))
  on conflict (escritorio_id) do update set roteiro = excluded.roteiro, atualizado_por = excluded.atualizado_por, atualizado_em = now();
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (lower(auth.jwt() ->> 'email'), 'chatbot', 'salvou o roteiro', jsonb_array_length(p_roteiro -> 'passos')::text || ' perguntas', v_esc);
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_chatbot_salvar(jsonb) to authenticated;

-- Chatbot no WhatsApp (decisão do Felipe em 01/12/2026): com o roteiro ligado, o HiAdv responde sozinho só as perguntas do roteiro,
-- com as frases fixas de ética no início e no fim, e passa o caso à equipe com o resumo. Cada mensagem enviada fica registrada.
alter table public.chatbot_roteiros add column if not exists ativo boolean not null default false;

create table if not exists public.chatbot_sessoes (
  lead_id uuid primary key references public.leads(id) on delete cascade,
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  passo text,
  respostas jsonb not null default '{}'::jsonb,
  tentativas int not null default 0,
  terminou boolean not null default false,
  iniciado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.chatbot_sessoes enable row level security;
drop policy if exists chatbot_sessoes_ler on public.chatbot_sessoes;
create policy chatbot_sessoes_ler on public.chatbot_sessoes for select to authenticated using (escritorio_id = public.meu_escritorio() and public.is_equipe());

create or replace function public.hiadv_chatbot_roteiro()
returns json language sql stable security definer set search_path to 'public' as $$
  select (roteiro || jsonb_build_object('ativo', ativo))::json from public.chatbot_roteiros where escritorio_id = public.meu_escritorio() and public.is_equipe()
$$;

create or replace function public.hiadv_chatbot_ativar(p_ativo boolean)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio();
begin
  if public.meu_papel() is null or public.meu_papel() not in ('master', 'code') then return json_build_object('ok', false, 'erro', 'Só o Gestor Master liga o chatbot.'); end if;
  if p_ativo and not public.hiadv_pode('chatbot') then return json_build_object('ok', false, 'erro', 'O chatbot faz parte do plano Sênior.'); end if;
  if p_ativo and not exists (select 1 from public.escritorio_conectores where escritorio_id = v_esc and conector = 'whatsapp' and ativo) then
    return json_build_object('ok', false, 'erro', 'Ligue o WhatsApp oficial em Integrações antes.'); end if;
  update public.chatbot_roteiros set ativo = p_ativo, atualizado_por = lower(auth.jwt() ->> 'email'), atualizado_em = now() where escritorio_id = v_esc;
  if not found then return json_build_object('ok', false, 'erro', 'Salve o roteiro antes de ligar.'); end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (lower(auth.jwt() ->> 'email'), 'chatbot', case when p_ativo then 'ligou no WhatsApp' else 'desligou' end, 'chatbot', v_esc);
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_chatbot_ativar(boolean) to authenticated;

-- Para a função "conectores": roteiro e sessão do contato. Só conversa com contato novo (sessão aberta ao chegar) e para no fim.
create or replace function public.conector_chatbot_contexto(p_escritorio uuid, p_lead uuid, p_novo boolean)
returns json language plpgsql security definer set search_path to 'public' as $$
declare r record; s record;
begin
  select * into r from public.chatbot_roteiros where escritorio_id = p_escritorio and ativo;
  if r is null or not public.hiadv_pode_escritorio(p_escritorio, 'chatbot') then return null; end if;
  select * into s from public.chatbot_sessoes where lead_id = p_lead;
  if s is null then
    if not p_novo then return null; end if;
    insert into public.chatbot_sessoes (lead_id, escritorio_id) values (p_lead, p_escritorio) returning * into s;
  end if;
  if s.terminou or s.atualizado_em < now() - interval '2 days' then return null; end if;
  return json_build_object('roteiro', r.roteiro, 'passo', s.passo, 'respostas', s.respostas, 'tentativas', s.tentativas);
end $$;
revoke all on function public.conector_chatbot_contexto(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.conector_chatbot_contexto(uuid, uuid, boolean) to service_role;

create or replace function public.conector_chatbot_gravar(p_escritorio uuid, p_lead uuid, p_passo text, p_respostas jsonb, p_tentativas int, p_terminou boolean, p_resumo text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_resp text; v_nome text;
begin
  update public.chatbot_sessoes set passo = left(p_passo, 30), respostas = coalesce(p_respostas, '{}'::jsonb), tentativas = greatest(0, p_tentativas),
         terminou = p_terminou, atualizado_em = now()
   where lead_id = p_lead and escritorio_id = p_escritorio;
  if p_terminou then
    v_nome := nullif(btrim(p_respostas ->> 'nome'), '');
    update public.leads set nome = coalesce(left(v_nome, 120), nome),
           assunto = left(concat_ws(E'\n', nullif(assunto, ''), 'Resumo do chatbot:', p_resumo), 2000), atualizado_em = now()
     where id = p_lead and escritorio_id = p_escritorio returning responsavel into v_resp;
    insert into public.tarefas (tipo, titulo, detalhe, responsavel, prazo, origem, chave, escritorio_id)
    values ('outro', left('Atender: ' || coalesce(v_nome, 'contato do WhatsApp'), 160),
            left('O chatbot terminou o primeiro atendimento. ' || E'\n' || p_resumo || E'\nContinue a conversa pelo card em Atendimentos.', 2000),
            v_resp, (now() at time zone 'America/Sao_Paulo')::date, 'auto', 'chatbot:' || p_lead::text, p_escritorio)
    on conflict (chave) do nothing;
  end if;
end $$;
revoke all on function public.conector_chatbot_gravar(uuid, uuid, text, jsonb, int, boolean, text) from public, anon, authenticated;
grant execute on function public.conector_chatbot_gravar(uuid, uuid, text, jsonb, int, boolean, text) to service_role;

commit;
