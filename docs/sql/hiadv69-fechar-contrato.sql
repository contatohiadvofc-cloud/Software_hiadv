-- HiAdv 69 (18/12/2026): "Fechar contrato" direto na ficha do caso.
-- APLICAR SÓ NO PROJETO DE TESTE. Produção só com autorização dos gestores.
-- Depende de: hiadv51 (caso_log), meu_escritorio(), is_equipe(), hiadv_pode(text,text), hiadv_so_meus(text), hiadv_meus_casos().
-- O que faz: guarda a data em que o contrato do caso foi fechado e registra no histórico do caso
-- (evento 'contrato'), que já aparece na linha do tempo da ficha. O contrato em si (documento) e o
-- honorário continuam nas funções que já existem (modelo da Biblioteca e hiadv_honorario_criar).

alter table public.casos add column if not exists contrato_fechado_em date;

-- p_data nula desfaz (para o "Desfazer" logo depois de registrar).
create or replace function public.hiadv_caso_contrato_fechar(p_caso uuid, p_data date) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); c public.casos;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not public.is_equipe() or esc is null or not public.hiadv_pode('casos', 'editar') then
    return jsonb_build_object('ok', false, 'erro', 'Sem acesso para editar casos. Peça ao administrador do escritório.');
  end if;
  select * into c from public.casos where id = p_caso and escritorio_id = esc and arquivado_em is null for update;
  if c.id is null then return jsonb_build_object('ok', false, 'erro', 'Caso não encontrado.'); end if;
  if public.hiadv_so_meus('casos') and c.id not in (select public.hiadv_meus_casos()) then
    return jsonb_build_object('ok', false, 'erro', 'Sem acesso a este caso.');
  end if;
  if p_data is not null and (p_data > hoje or p_data < hoje - 3650) then
    return jsonb_build_object('ok', false, 'erro', 'Confira a data: não pode ser no futuro.');
  end if;
  if c.contrato_fechado_em is not distinct from p_data then return jsonb_build_object('ok', true, 'mudou', false); end if;

  update public.casos set contrato_fechado_em = p_data where id = c.id;
  begin
    if p_data is null then
      perform public.caso_log(c.id, 'contrato', 'desfeito', null, 'Registro de contrato fechado desfeito');
    else
      perform public.caso_log(c.id, 'contrato', 'fechado', p_data::text, 'Contrato fechado em ' || to_char(p_data, 'DD/MM/YYYY'));
    end if;
  exception when others then null;
  end;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
    values (eu, 'caso', case when p_data is null then 'desfez contrato fechado' else 'fechou contrato' end, c.id::text, esc);
  return jsonb_build_object('ok', true, 'mudou', true);
end $$;
revoke all on function public.hiadv_caso_contrato_fechar(uuid, date) from public, anon;
grant execute on function public.hiadv_caso_contrato_fechar(uuid, date) to authenticated;
