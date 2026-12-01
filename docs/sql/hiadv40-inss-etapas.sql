-- HiAdv 40 (01/12/2026): Leitor do INSS, etapas 2 e 3. Depende do hiadv35.
-- Etapa 2: exigência, indeferimento e agendamento capturados viram tarefa no caso, com prazo fatal a conferir.
-- Etapa 3: painel com todos os requerimentos do escritório (situação, último andamento, parados e sem caso).
begin;

-- Soma dias corridos e, se cair em fim de semana, passa para o próximo dia útil (feriados ficam com a conferência do prazo).
create or replace function public.hiadv_inss_dia_util(p date)
returns date language sql immutable as $$
  select case extract(isodow from p)::int when 6 then p + 2 when 7 then p + 1 else p end
$$;

create or replace function public.hiadv_inss_evento_tarefa()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  q record; v_cliente text; v_resp text; v_proc uuid; v_cli uuid; v_base date; v_fatal date; v_interno date; v_dias int;
  v_titulo text; v_det text; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  select r.*, c.cliente_id, c.processo_id, c.responsavel_proximo into q
    from public.inss_requerimentos r join public.casos c on c.id = r.caso_id where r.id = new.requerimento_id;
  if q.caso_id is null then return new; end if;
  select nome into v_cliente from public.clientes where id = q.cliente_id;
  v_cliente := coalesce(v_cliente, 'cliente'); v_resp := q.responsavel_proximo; v_cli := q.cliente_id; v_proc := q.processo_id;
  v_base := coalesce(new.quando, v_hoje);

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
             E'\nPrazo do recurso: 30 dias da ciência. Calculado a partir de ' || to_char(v_base, 'DD/MM/YYYY') || '; confira a data da ciência antes de confirmar.';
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

drop trigger if exists hiadv_inss_evento_tarefa on public.inss_eventos;
create trigger hiadv_inss_evento_tarefa after insert on public.inss_eventos for each row execute function public.hiadv_inss_evento_tarefa();

-- Painel: um item por requerimento, com o último andamento e quantos dias está parado.
create or replace function public.hiadv_inss_painel()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(x order by (x ->> 'parado_dias')::int desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'protocolo', q.protocolo, 'servico', q.servico, 'situacao', q.situacao, 'caso', q.caso_id,
      'cliente', (select cl.nome from public.casos c join public.clientes cl on cl.id = c.cliente_id where c.id = q.caso_id),
      'ultimo_tipo', ev.tipo, 'ultimo_texto', left(ev.texto, 300), 'ultimo_quando', coalesce(ev.quando, ev.capturado_em::date),
      'parado_dias', ((now() at time zone 'America/Sao_Paulo')::date - coalesce(ev.quando, ev.capturado_em::date, q.criado_em::date)),
      'exigencias', (select count(*) from public.inss_eventos e2 where e2.requerimento_id = q.id and e2.tipo = 'exigencia'),
      'atualizado', q.atualizado_em) x
    from public.inss_requerimentos q
    left join lateral (select e.* from public.inss_eventos e where e.requerimento_id = q.id
                       order by e.quando desc nulls last, e.capturado_em desc limit 1) ev on true
    where q.escritorio_id = public.meu_escritorio() and public.is_equipe() and public.hiadv_pode('leitor_inss')
  ) t
$$;
revoke all on function public.hiadv_inss_painel() from public, anon;
grant execute on function public.hiadv_inss_painel() to authenticated;

-- Ligar um requerimento sem caso ao caso certo (o painel mostra os "sem caso").
create or replace function public.hiadv_inss_vincular(p_protocolo text, p_caso uuid)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio();
begin
  if not public.is_equipe() or not public.hiadv_pode('casos', 'editar') then return json_build_object('ok', false, 'erro', 'Sem acesso aos casos.'); end if;
  if not exists (select 1 from public.casos where id = p_caso and escritorio_id = v_esc) then return json_build_object('ok', false, 'erro', 'Caso não encontrado.'); end if;
  update public.inss_requerimentos set caso_id = p_caso, atualizado_em = now() where escritorio_id = v_esc and protocolo = regexp_replace(p_protocolo, '\D', '', 'g');
  if not found then return json_build_object('ok', false, 'erro', 'Requerimento não encontrado.'); end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (lower(auth.jwt() ->> 'email'), 'inss', 'ligou requerimento ao caso', p_protocolo, v_esc);
  return json_build_object('ok', true);
end $$;
revoke all on function public.hiadv_inss_vincular(text, uuid) from public, anon;
grant execute on function public.hiadv_inss_vincular(text, uuid) to authenticated;

commit;
