-- HiAdv 38 (01/12/2026): WhatsApp vinculado (API oficial da Meta, Cloud API) a partir do Pleno.
-- Quem chama no número do escritório vira um atendimento (card) com a conversa anexada; se a Triagem estiver ligada,
-- cria a tarefa de primeiro contato. A equipe responde pelo card (envio registrado). Depende do hiadv37.
begin;

alter table public.escritorio_conectores drop constraint if exists escritorio_conectores_conector_check;
alter table public.escritorio_conectores add constraint escritorio_conectores_conector_check
  check (conector in ('ia_openai','ia_compat','ia_anthropic','ia_gemini','djen_oab','escavador','judit','email_intimacoes','webhook_intimacoes','csv_intimacoes','whatsapp'));

create or replace function public.hiadv31_campos_config(p_conector text)
returns text[] language sql immutable as $$
  select case p_conector
    when 'ia_openai' then array['modelo'] when 'ia_anthropic' then array['modelo'] when 'ia_gemini' then array['modelo']
    when 'ia_compat' then array['modelo', 'base_url']
    when 'djen_oab' then array['oab'] when 'escavador' then array['oab'] when 'judit' then array['oab']
    when 'whatsapp' then array['phone_number_id', 'numero']
    else array[]::text[] end $$;

create or replace function public.hiadv31_usa_segredo(p_conector text)
returns boolean language sql immutable as $$ select p_conector in ('ia_openai','ia_compat','ia_anthropic','ia_gemini','escavador','judit','whatsapp') $$;

create or replace function public.conector_salvar(p_conector text, p_config jsonb, p_segredo text default null)
returns json language plpgsql security definer set search_path to 'public', 'vault' as $$
declare v_email text := lower(auth.jwt() ->> 'email'); v_esc uuid := public.meu_escritorio(); v_seg uuid;
        v_cfg jsonb := '{}'::jsonb; k text; s text := btrim(coalesce(p_segredo, '')); v_json jsonb; v_ant jsonb := '{}'::jsonb; v_txt text;
begin
  if not public.hiadv31_sou_adm() or v_esc is null then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório conecta ferramentas.'); end if;
  if p_conector not in ('ia_openai','ia_compat','ia_anthropic','ia_gemini','djen_oab','escavador','judit','email_intimacoes','webhook_intimacoes','csv_intimacoes','whatsapp') then
    return json_build_object('ok', false, 'erro', 'Conector desconhecido.'); end if;
  foreach k in array public.hiadv31_campos_config(p_conector) loop
    if p_config ? k then v_cfg := v_cfg || jsonb_build_object(k, left(btrim(p_config ->> k), 300)); end if;
  end loop;
  if v_cfg ? 'base_url' and (v_cfg ->> 'base_url') !~ '^https://[a-z0-9.-]+\.[a-z]{2,}(/[A-Za-z0-9._/-]*)?$' then
    return json_build_object('ok', false, 'erro', 'Endereço precisa começar com https:// e ser um domínio público.'); end if;
  if s <> '' then
    if not public.hiadv31_usa_segredo(p_conector) then return json_build_object('ok', false, 'erro', 'Este conector não usa chave.'); end if;
    if p_conector = 'whatsapp' and not public.hiadv_pode('whatsapp') then return json_build_object('ok', false, 'erro', 'O WhatsApp vinculado faz parte do plano Pleno.'); end if;
    -- WhatsApp guarda dois segredos (App Secret e token de acesso): chegam juntos em JSON; o que vier vazio mantém o anterior.
    if p_conector = 'whatsapp' and left(s, 1) = '{' then
      begin v_json := s::jsonb; exception when others then return json_build_object('ok', false, 'erro', 'Credencial inválida.'); end;
      select segredo_id into v_seg from public.escritorio_conectores where escritorio_id = v_esc and conector = p_conector;
      if v_seg is not null then
        select decrypted_secret into v_txt from vault.decrypted_secrets where id = v_seg;
        begin v_ant := coalesce(v_txt::jsonb, '{}'::jsonb); exception when others then v_ant := '{}'::jsonb; end;
      end if;
      foreach k in array array['chave', 'token'] loop
        if coalesce(btrim(v_json ->> k), '') <> '' then
          if length(btrim(v_json ->> k)) < 16 or length(btrim(v_json ->> k)) > 600 or (v_json ->> k) ~ '\s' then
            return json_build_object('ok', false, 'erro', case k when 'chave' then 'A chave secreta do app não parece válida.' else 'O token de acesso não parece válido.' end); end if;
          v_ant := v_ant || jsonb_build_object(k, btrim(v_json ->> k));
        end if;
      end loop;
      s := coalesce(v_ant ->> 'chave', v_ant ->> 'token', '');
      if v_seg is null then v_seg := vault.create_secret(v_ant::text, 'hiadv31_' || p_conector || '_' || v_esc::text, 'Conector ' || p_conector);
      else perform vault.update_secret(v_seg, v_ant::text); end if;
      insert into public.escritorio_conectores (escritorio_id, conector, config, segredo_id, final, configurado_por, configurado_em)
      values (v_esc, p_conector, v_cfg, v_seg, right(s, 4), v_email, now())
      on conflict (escritorio_id, conector) do update set config = excluded.config, segredo_id = excluded.segredo_id, final = excluded.final,
        configurado_por = v_email, configurado_em = now(), ultimo_teste_ok = null;
      insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'conector', 'salvou credencial', p_conector, v_esc);
      return json_build_object('ok', true, 'final', right(s, 4));
    end if;
    if length(s) < 16 or length(s) > 600 or s ~ '\s' then return json_build_object('ok', false, 'erro', 'A chave não parece válida.'); end if;
    if p_conector = 'ia_anthropic' and s !~ '^sk-ant-' then return json_build_object('ok', false, 'erro', 'A chave da Anthropic começa com sk-ant-.'); end if;
    select segredo_id into v_seg from public.escritorio_conectores where escritorio_id = v_esc and conector = p_conector;
    if v_seg is null then v_seg := vault.create_secret(json_build_object('chave', s)::text, 'hiadv31_' || p_conector || '_' || v_esc::text, 'Conector ' || p_conector);
    else perform vault.update_secret(v_seg, json_build_object('chave', s)::text); end if;
  end if;
  insert into public.escritorio_conectores (escritorio_id, conector, config, segredo_id, final, configurado_por, configurado_em)
  values (v_esc, p_conector, v_cfg, v_seg, case when s <> '' then right(s, 4) end, v_email, now())
  on conflict (escritorio_id, conector) do update set config = excluded.config,
    segredo_id = coalesce(excluded.segredo_id, public.escritorio_conectores.segredo_id),
    final = coalesce(excluded.final, public.escritorio_conectores.final),
    configurado_por = v_email, configurado_em = now(), ultimo_teste_ok = case when s <> '' then null else public.escritorio_conectores.ultimo_teste_ok end;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'conector', case when s <> '' then 'salvou credencial' else 'salvou configuração' end, p_conector, v_esc);
  return json_build_object('ok', true, 'final', case when s <> '' then right(s, 4) end);
end $$;

create or replace function public.conector_webhook_gerar(p_conector text)
returns json language plpgsql security definer set search_path to 'public', 'extensions' as $function$
declare v_email text := lower(auth.jwt() ->> 'email'); v_esc uuid := public.meu_escritorio(); v_tok text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not public.hiadv31_sou_adm() then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório gera o endereço.'); end if;
  if p_conector not in ('email_intimacoes', 'webhook_intimacoes', 'whatsapp') then return json_build_object('ok', false, 'erro', 'Este conector não recebe envios.'); end if;
  if p_conector = 'whatsapp' and not public.hiadv_pode('whatsapp') then return json_build_object('ok', false, 'erro', 'O WhatsApp vinculado faz parte do plano Pleno.'); end if;
  insert into public.escritorio_conectores (escritorio_id, conector, ativo, webhook_hash, configurado_por, configurado_em)
  values (v_esc, p_conector, p_conector <> 'whatsapp', encode(extensions.digest(v_tok, 'sha256'), 'hex'), v_email, now())
  on conflict (escritorio_id, conector) do update set webhook_hash = excluded.webhook_hash,
    ativo = case when p_conector = 'whatsapp' then public.escritorio_conectores.ativo else true end, configurado_por = v_email, configurado_em = now();
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'conector', 'gerou endereço de recebimento', p_conector, v_esc);
  return json_build_object('ok', true, 'token', v_tok);
end $function$;

-- O WhatsApp precisa responder ao "aperto de mão" da Meta mesmo antes de ligado; só o hash é comparado.
create or replace function public.conector_webhook_escritorio(p_hash text)
returns json language sql stable security definer set search_path to 'public' as $function$
  select json_build_object('escritorio', escritorio_id, 'conector', conector, 'ativo', ativo) from public.escritorio_conectores
   where webhook_hash = p_hash and (ativo or conector = 'whatsapp') limit 1 $function$;

-- Conversa recebida, anexada ao atendimento.
create table if not exists public.lead_mensagens (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  direcao text not null default 'entrada' check (direcao in ('entrada', 'saida')),
  autor text,
  tipo text not null default 'texto',
  texto text,
  wa_id text not null,
  enviada_em timestamptz not null default now(),
  unique (escritorio_id, wa_id)
);
create index if not exists lead_mensagens_lead on public.lead_mensagens (lead_id, enviada_em);
alter table public.lead_mensagens enable row level security;
drop policy if exists lead_mensagens_ler on public.lead_mensagens;
create policy lead_mensagens_ler on public.lead_mensagens for select to authenticated
  using (escritorio_id = public.meu_escritorio() and public.hiadv_pode('atendimentos', 'ver'));

create or replace function public.hiadv_lead_mensagens(p_lead uuid)
returns json language sql stable security definer set search_path to 'public' as $$
  select coalesce(json_agg(json_build_object('id', m.id, 'tipo', m.tipo, 'texto', m.texto, 'enviada_em', m.enviada_em, 'direcao', m.direcao, 'autor', m.autor) order by m.enviada_em), '[]'::json)
    from public.lead_mensagens m
   where m.lead_id = p_lead and m.escritorio_id = public.meu_escritorio() and public.hiadv_pode('atendimentos', 'ver')
$$;
grant execute on function public.hiadv_lead_mensagens(uuid) to authenticated;

-- Só a função "conectores" (service_role) chama: grava as mensagens e cria o card quando o número ainda não está em atendimento.
create or replace function public.conector_whatsapp_receber(p_escritorio uuid, p_itens jsonb)
returns json language plpgsql security definer set search_path to 'public' as $$
declare
  m jsonb; v_tel text; v_lead uuid; v_novos int := 0; v_msgs int := 0; v_criou int; v_resp text; v_triagem boolean; v_eh_novo boolean; v_saida jsonb := '[]'::jsonb;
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
      -- Rodízio simples: quem tem menos atendimentos abertos entre os gestores e a equipe com acesso a Atendimentos.
      select q.email into v_resp from public.equipe q
       where q.escritorio_id = p_escritorio and coalesce(q.ativo, true) and q.papel in ('master', 'colaborador')
       order by (select count(*) from public.leads x where x.escritorio_id = p_escritorio and x.responsavel = q.email and x.etapa in ('novo', 'conversa', 'proposta')), q.email
       limit 1;
      insert into public.leads (escritorio_id, nome, telefone, origem, assunto, responsavel, proximo_contato, criado_por)
      values (p_escritorio, left(coalesce(nullif(btrim(m ->> 'nome'), ''), 'Contato ' || right(v_tel, 4)), 120), v_tel, 'WhatsApp',
              left(nullif(btrim(m ->> 'texto'), ''), 2000), v_resp, v_hoje, 'whatsapp')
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

-- Resposta enviada pela equipe (ou pelo chatbot) fica registrada na conversa do atendimento.
create or replace function public.conector_whatsapp_registrar_saida(p_escritorio uuid, p_lead uuid, p_texto text, p_wa_id text, p_autor text)
returns void language sql security definer set search_path to 'public' as $$
  insert into public.lead_mensagens (escritorio_id, lead_id, direcao, autor, tipo, texto, wa_id)
  select p_escritorio, p_lead, 'saida', left(p_autor, 160), 'texto', left(p_texto, 4000), coalesce(nullif(p_wa_id, ''), 'saida-' || gen_random_uuid()::text)
   where exists (select 1 from public.leads where id = p_lead and escritorio_id = p_escritorio)
  on conflict (escritorio_id, wa_id) do nothing
$$;
revoke all on function public.conector_whatsapp_registrar_saida(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.conector_whatsapp_registrar_saida(uuid, uuid, text, text, text) to service_role;

-- Quem pode responder pelo HiAdv: equipe com permissão de editar atendimentos, no plano com WhatsApp e com o conector ligado.
create or replace function public.hiadv_whatsapp_responder_preparar(p_lead uuid)
returns json language plpgsql stable security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_tel text;
begin
  if v_esc is null or not public.is_equipe() or not public.hiadv_pode('atendimentos', 'editar') then return json_build_object('ok', false, 'erro', 'Sem permissão para responder atendimentos.'); end if;
  if not public.hiadv_pode('whatsapp') then return json_build_object('ok', false, 'erro', 'O WhatsApp vinculado faz parte do plano Pleno.'); end if;
  if not exists (select 1 from public.escritorio_conectores where escritorio_id = v_esc and conector = 'whatsapp' and ativo) then return json_build_object('ok', false, 'erro', 'O WhatsApp do escritório não está ligado.'); end if;
  select regexp_replace(coalesce(telefone, ''), '\D', '', 'g') into v_tel from public.leads where id = p_lead and escritorio_id = v_esc;
  if coalesce(v_tel, '') = '' then return json_build_object('ok', false, 'erro', 'Atendimento sem telefone.'); end if;
  if length(v_tel) <= 11 then v_tel := '55' || v_tel; end if;
  -- A Meta só aceita texto livre até 24 horas depois da última mensagem do contato.
  if not exists (select 1 from public.lead_mensagens where lead_id = p_lead and direcao = 'entrada' and enviada_em > now() - interval '24 hours') then
    return json_build_object('ok', false, 'erro', 'Passaram 24 horas da última mensagem do contato. A Meta só libera texto livre dentro desse prazo; responda pelo telefone ou espere ele escrever de novo.'); end if;
  return json_build_object('ok', true, 'escritorio', v_esc, 'telefone', v_tel, 'autor', lower(auth.jwt() ->> 'email'));
end $$;
revoke all on function public.hiadv_whatsapp_responder_preparar(uuid) from public, anon;
grant execute on function public.hiadv_whatsapp_responder_preparar(uuid) to authenticated;

commit;
