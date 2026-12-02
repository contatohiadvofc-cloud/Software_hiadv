-- HiAdv 46 (01/12/2026): regras do Leitor do INSS iguais às do escritório.
-- Exigência -> prazo (já existia); decisão desfavorável -> avaliar recurso (já existia);
-- NOVO: requerimento concluído (decisão favorável ou sem indicação) -> "Conferir decisão do INSS", com o nome do PDF
--       no padrão "NOME DO SEGURADO - NB 000.000.000-0" para juntar ao caso;
-- NOVO: andamento de requerimento sem caso ligado -> uma tarefa de triagem por requerimento.
create or replace function public.hiadv_inss_nb(p_texto text)
returns text language sql immutable as $$
  select case when d is null then null else substr(d,1,3) || '.' || substr(d,4,3) || '.' || substr(d,7,3) || '-' || substr(d,10,1) end
  from (select regexp_replace((regexp_match(coalesce(p_texto, ''), '(?:NB|benef[ií]cio)[^0-9]{0,20}(\d{3}\.?\d{3}\.?\d{3}-?\d)', 'i'))[1], '\D', '', 'g') d) x
$$;

create or replace function public.hiadv_inss_evento_tarefa()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  q record; v_cliente text; v_resp text; v_proc uuid; v_cli uuid; v_base date; v_fatal date; v_interno date; v_dias int;
  v_titulo text; v_det text; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date; v_req record; v_nb text; v_chave text;
begin
  select r.*, c.cliente_id, c.processo_id, c.responsavel_proximo into q
    from public.inss_requerimentos r join public.casos c on c.id = r.caso_id where r.id = new.requerimento_id;
  if q.caso_id is null then
    select * into v_req from public.inss_requerimentos where id = new.requerimento_id;
    insert into public.tarefas (tipo, titulo, detalhe, prazo, origem, chave, escritorio_id)
    values ('outro', left('Triagem INSS: requerimento ' || coalesce(v_req.protocolo, '') || ' sem cliente', 160),
            left('O Leitor do INSS trouxe um andamento de um requerimento que não está ligado a nenhum caso (' || coalesce(v_req.servico, 'serviço não informado') || '): ' ||
                 left(new.texto, 800) || E'\nLigue o requerimento ao caso certo no painel do INSS ou cadastre o cliente.', 2000),
            v_hoje, 'auto', 'inss-triagem:' || new.requerimento_id::text, new.escritorio_id)
    on conflict (chave) do nothing;
    return new;
  end if;
  select nome into v_cliente from public.clientes where id = q.cliente_id;
  v_cliente := coalesce(v_cliente, 'cliente'); v_resp := q.responsavel_proximo; v_cli := q.cliente_id; v_proc := q.processo_id;
  v_base := coalesce(new.quando, v_hoje);
  v_nb := public.hiadv_inss_nb(new.texto);

  if new.tipo = 'exigencia' then
    v_dias := coalesce((regexp_match(new.texto, '(\d{1,3})\s*\(?[a-z ]*\)?\s*dias', 'i'))[1]::int, 30);
    v_dias := greatest(5, least(v_dias, 120));
    v_fatal := public.hiadv_inss_dia_util(v_base + v_dias);
    v_titulo := 'Cumprir exigência do INSS: ' || v_cliente;
    v_det := 'Exigência no requerimento ' || q.protocolo || ' (' || coalesce(q.servico, 'serviço não informado') || '): ' || left(new.texto, 1500) ||
             E'\nPrazo calculado: ' || v_dias || ' dias a partir de ' || to_char(v_base, 'DD/MM/YYYY') || '. Confira a data da ciência no Meu INSS antes de confirmar o prazo.';
  elsif new.tipo = 'decisao' and new.texto ~* 'indefer|negad|improced' then
    v_fatal := public.hiadv_inss_dia_util(v_base + 30);
    v_titulo := 'Avaliar recurso ao CRPS: ' || v_cliente;
    v_det := 'Decisão desfavorável no requerimento ' || q.protocolo || ': ' || left(new.texto, 1500) ||
             E'\nPrazo do recurso: 30 dias da ciência. Calculado a partir de ' || to_char(v_base, 'DD/MM/YYYY') || '; confira a data da ciência antes de confirmar.' ||
             E'\nBaixe a cópia do processo administrativo e junte ao caso como "' || upper(v_cliente) || ' - NB ' || coalesce(v_nb, '[número do benefício]') || '".';
  elsif new.tipo = 'decisao' then
    v_fatal := null;
    v_interno := least(public.hiadv_inss_dia_util(v_hoje + 2), v_hoje + 4);
    v_titulo := 'Conferir decisão do INSS: ' || v_cliente;
    v_det := 'Requerimento ' || q.protocolo || ' (' || coalesce(q.servico, 'serviço não informado') || ') concluído: ' || left(new.texto, 1500) ||
             E'\nConfira a carta de decisão, a DIB e a RMI. Baixe a cópia do processo administrativo e junte ao caso como "' ||
             upper(v_cliente) || ' - NB ' || coalesce(v_nb, '[número do benefício]') || '". Sem a cópia, peça no Meu INSS.';
  elsif new.tipo = 'agendamento' and new.quando is not null and new.quando >= v_hoje then
    v_fatal := null;
    v_interno := greatest(v_hoje, new.quando - 2);
    v_titulo := 'Preparar o cliente: ' || v_cliente;
    v_det := 'Agendamento no requerimento ' || q.protocolo || ' em ' || to_char(new.quando, 'DD/MM/YYYY') || ': ' || left(new.texto, 1500) ||
             E'\nAvise o cliente e confira os documentos que ele deve levar.';
  else
    return new;
  end if;
  v_interno := coalesce(v_interno, greatest(v_hoje, v_fatal - 5));
  insert into public.tarefas (tipo, titulo, detalhe, processo_id, cliente_id, responsavel, prazo, prazo_fatal, origem, chave, escritorio_id)
  values ('outro', left(v_titulo, 160), left(v_det, 2000), v_proc, v_cli, v_resp, v_interno, v_fatal, 'auto', 'inss:' || new.id::text, new.escritorio_id)
  on conflict (chave) do nothing;
  begin perform public.caso_log(q.caso_id, 'agente', 'Leitor do INSS', null, left('Criou tarefa: ' || v_titulo, 600)); exception when others then null; end;
  return new;
exception when others then
  return new; -- a captura nunca falha por causa da tarefa
end $$;
