-- HiAdv 45 (01/12/2026): protocolo com anexos na ordem de juntada, preferências do escritório e conferência do protocolo.
-- 1) O envio leva os PDFs do cliente (a função ordena e gera link temporário) e as escolhas fixas (conciliação,
--    Juízo 100% Digital, tramitação ágil) cadastradas no conector.
-- 2) Recebido sem número: abre a tarefa "Verificar protocolo" para o dia seguinte.
-- 3) A automação devolve o número depois (retorno assinado): a peça fica protocolada, o número vai para o caso e a tarefa fecha.
begin;

create or replace function public.hiadv31_campos_config(p_conector text)
returns text[] language sql immutable as $$
  select case p_conector
    when 'ia_openai' then array['modelo'] when 'ia_anthropic' then array['modelo'] when 'ia_gemini' then array['modelo']
    when 'ia_compat' then array['modelo', 'base_url']
    when 'djen_oab' then array['oab'] when 'escavador' then array['oab'] when 'judit' then array['oab']
    when 'whatsapp' then array['phone_number_id', 'numero']
    when 'protocolo' then array['base_url', 'sistema', 'conciliacao', 'juizo_digital', 'tramitacao_agil']
    else array[]::text[] end $$;

do $$
declare def text;
begin
  def := pg_get_functiondef('public.hiadv_minuta_protocolo(uuid, boolean)'::regprocedure);
  def := replace(def, '''texto'', case when p_confirmar then m.texto end,',
    '''texto'', case when p_confirmar then m.texto end,
    ''documentos'', case when p_confirmar then (select coalesce(json_agg(json_build_object(''nome'', d.nome_original, ''caminho'', d.caminho) order by d.criado_em), ''[]''::json)
       from public.documentos d where d.cliente_id = c.cliente_id and d.escritorio_id = m.escritorio_id and coalesce(d.tipo_mime, '''') = ''application/pdf'') end,');
  if position('''documentos''' in def) = 0 then raise exception 'hiadv_minuta_protocolo: trecho não encontrado'; end if;
  execute def;

  def := pg_get_functiondef('public.conector_minuta_protocolo_resultado(uuid, boolean, text, text)'::regprocedure);
  def := replace(def, '  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (coalesce(m.protocolo_por, ''sistema''),',
  '  if p_ok and nullif(btrim(coalesce(p_numero, '''')), '''') is null then
    insert into public.tarefas (tipo, titulo, detalhe, processo_id, cliente_id, responsavel, prazo, origem, chave, escritorio_id)
    select ''outro'', left(''Verificar protocolo: '' || m.titulo, 160),
           ''A automação recebeu a peça e ainda não devolveu o número do protocolo. Confira no sistema do tribunal e registre em Peças.'',
           c.processo_id, c.cliente_id, (select q.email from public.equipe q where q.escritorio_id = m.escritorio_id and lower(q.email) = lower(coalesce(m.aprovado_por, m.protocolo_por)) limit 1),
           ((now() at time zone ''America/Sao_Paulo'')::date + 1), ''auto'', ''protocolo:'' || m.id::text, m.escritorio_id
      from public.casos c where c.id = m.caso_id
    on conflict (chave) do nothing;
  end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (coalesce(m.protocolo_por, ''sistema''),');
  if position('Verificar protocolo' in def) = 0 then raise exception 'conector_minuta_protocolo_resultado: trecho não encontrado'; end if;
  execute def;
end $$;

-- Escritório da peça que aguarda número (para a função conferir a assinatura com a chave certa).
create or replace function public.conector_minuta_escritorio(p_id uuid)
returns uuid language sql stable security definer set search_path to 'public' as $$
  select escritorio_id from public.minutas where id = p_id and status in ('enviando', 'enviada', 'erro_envio')
$$;
revoke all on function public.conector_minuta_escritorio(uuid) from public, anon, authenticated;
grant execute on function public.conector_minuta_escritorio(uuid) to service_role;

create or replace function public.conector_minuta_protocolo_retorno(p_id uuid, p_numero text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
declare m public.minutas;
begin
  select * into m from public.minutas where id = p_id and status in ('enviando', 'enviada', 'erro_envio');
  if m.id is null or coalesce(btrim(p_numero), '') !~ '^[0-9A-Za-z./ -]{4,60}$' then return false; end if;
  update public.minutas set status = 'protocolada', protocolo_numero = btrim(p_numero), protocolo_em = coalesce(protocolo_em, now()),
         protocolo_msg = 'número devolvido pela automação', atualizado_em = now() where id = p_id;
  update public.tarefas set status = 'feita' where chave = 'protocolo:' || p_id::text and status = 'aberta';
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values ('automação de protocolo', 'minuta', 'protocolo confirmado', btrim(p_numero), m.escritorio_id);
  begin perform public.caso_log(m.caso_id, 'protocolo', 'Protocolo', null, 'Protocolo confirmado · nº ' || btrim(p_numero)); exception when others then null; end;
  return true;
end $$;
revoke all on function public.conector_minuta_protocolo_retorno(uuid, text) from public, anon, authenticated;
grant execute on function public.conector_minuta_protocolo_retorno(uuid, text) to service_role;

commit;
