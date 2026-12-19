-- HiAdv 56 (18/12/2026): criar perícia ou audiência direto da Agenda, já ligada ao caso.
-- APLICAR SÓ NO PROJETO DE TESTE. Produção só com autorização dos gestores.
-- Depende de: hiadv51 (caso_id em audiências e caso_log), meu_escritorio(), is_equipe(), hiadv_pode(text,text).
-- Atenção ao testar: as tabelas pericias e audiencias não estão em docs/sql. As colunas abaixo são as que o app já lê
-- (tipo, data_hora, local, responsavel, status, cliente_id, caso_id, modo, criado_por). Se o insert reclamar de
-- alguma coluna obrigatória, ajustar aqui antes de ir à produção.

create or replace function public.agenda_compromisso_criar(
  p_origem text,            -- 'pericia' | 'audiencia'
  p_caso uuid,
  p_tipo text,              -- perícia: medica | social; audiência: inicial | instrucao | conciliacao | una
  p_data_hora timestamptz,
  p_local text default null,
  p_modo text default null, -- audiência: presencial | virtual
  p_responsavel text default null
) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); c public.casos; v_id uuid;
  v_local text := nullif(left(btrim(coalesce(p_local, '')), 200), ''); v_resp text := nullif(lower(btrim(coalesce(p_responsavel, ''))), '');
begin
  if not public.is_equipe() or esc is null or not public.hiadv_pode('agenda', 'editar') then
    return jsonb_build_object('ok', false, 'erro', 'Sem acesso para lançar na agenda. Peça ao administrador do escritório.');
  end if;
  if p_origem not in ('pericia', 'audiencia') then return jsonb_build_object('ok', false, 'erro', 'Escolha perícia ou audiência.'); end if;
  if p_origem = 'pericia' and p_tipo not in ('medica', 'social') then return jsonb_build_object('ok', false, 'erro', 'Escolha o tipo da perícia.'); end if;
  if p_origem = 'audiencia' and p_tipo not in ('inicial', 'instrucao', 'conciliacao', 'una') then return jsonb_build_object('ok', false, 'erro', 'Escolha o tipo da audiência.'); end if;
  if p_data_hora is null or p_data_hora < now() - interval '1 day' or p_data_hora > now() + interval '3 years' then
    return jsonb_build_object('ok', false, 'erro', 'Confira a data e a hora.'); end if;
  if v_local is not null and length(v_local) < (case p_origem when 'pericia' then 5 else 3 end) then
    return jsonb_build_object('ok', false, 'erro', 'Escreva o local com mais detalhe, ou deixe em branco.'); end if;
  select * into c from public.casos where id = p_caso and escritorio_id = esc and arquivado_em is null;
  if c.id is null then return jsonb_build_object('ok', false, 'erro', 'Escolha o caso.'); end if;
  if v_resp is not null and not exists (select 1 from public.equipe e where e.escritorio_id = esc and lower(e.email) = v_resp) then v_resp := eu; end if;

  if p_origem = 'pericia' then
    insert into public.pericias (escritorio_id, cliente_id, caso_id, tipo, data_hora, local, responsavel, status, criado_por)
      values (esc, c.cliente_id, c.id, p_tipo, p_data_hora, v_local, coalesce(v_resp, eu), 'ag. realização', eu) returning id into v_id;
  else
    insert into public.audiencias (escritorio_id, cliente_id, caso_id, tipo, modo, data_hora, local, responsavel, status, criado_por)
      values (esc, c.cliente_id, c.id, p_tipo, case when p_modo = 'virtual' then 'virtual' else 'presencial' end, p_data_hora, v_local, coalesce(v_resp, eu), 'ag. realização', eu) returning id into v_id;
  end if;
  begin
    perform public.caso_log(c.id, p_origem, 'marcada', null, left(case p_origem when 'pericia' then 'Perícia marcada para ' else 'Audiência marcada para ' end
      || to_char(p_data_hora at time zone 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24:MI'), 600));
  exception when others then null;
  end;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'agenda', 'criou ' || p_origem, v_id::text, esc);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
revoke all on function public.agenda_compromisso_criar(text, uuid, text, timestamptz, text, text, text) from public, anon;
grant execute on function public.agenda_compromisso_criar(text, uuid, text, timestamptz, text, text, text) to authenticated;
