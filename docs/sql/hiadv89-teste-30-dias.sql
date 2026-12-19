-- hiadv89: teste grátis de 30 dias (antes 90). Pedido do Felipe em 19/12/2026.
-- Vale só para escritório criado depois de rodar; quem já está em teste mantém a data que tem.
-- Mesmo corpo do hiadv85, só troca current_date + 90 por current_date + 30.

create or replace function public.hiadv_central_novo(p jsonb)
returns json language plpgsql security definer set search_path to 'public' as $function$
declare v_email text := lower(auth.jwt() ->> 'email'); v_nome text := btrim(coalesce(p ->> 'nome', ''));
  v_master text := lower(btrim(coalesce(p ->> 'master_email', ''))); v_mnome text := btrim(coalesce(p ->> 'master_nome', ''));
  v_plano text := coalesce(p ->> 'plano', 'senior'); v_id uuid;
begin
  if not public.hiadv_sou_code() then return json_build_object('ok', false, 'erro', 'Só o papel Code cria escritórios.'); end if;
  if length(v_nome) < 2 or length(v_nome) > 160 then return json_build_object('ok', false, 'erro', 'Informe o nome do escritório.'); end if;
  if v_master !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return json_build_object('ok', false, 'erro', 'E-mail do Gestor Master inválido.'); end if;
  if length(v_mnome) < 2 then return json_build_object('ok', false, 'erro', 'Informe o nome do Gestor Master.'); end if;
  if v_plano not in ('pro', 'premium', 'senior', 'supremo') then return json_build_object('ok', false, 'erro', 'Plano inválido.'); end if;
  perform public.hiadv_liberar_email_excluido(v_master);
  if exists (select 1 from public.equipe where email = v_master) then return json_build_object('ok', false, 'erro', 'Este e-mail já tem acesso a um escritório.'); end if;
  insert into public.escritorios (nome, cidade, oabs_master) values (v_nome, nullif(btrim(coalesce(p ->> 'cidade', '')), ''),
    case when nullif(btrim(coalesce(p ->> 'oab', '')), '') is null then '{}' else array[coalesce(public.hiadv_oab_normalizar(p ->> 'oab'), left(btrim(p ->> 'oab'), 20))] end)
  returning id into v_id;
  insert into public.equipe (email, nome, admin, papel, escritorio_id) values (v_master, v_mnome, true, 'master', v_id);
  insert into public.escritorio_assinatura (escritorio_id, plano, situacao, fundador, teste_ate, atualizado_por)
  values (v_id, v_plano, 'teste', coalesce((p ->> 'fundador')::boolean, false), current_date + 30, v_email);
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'central', 'criou o escritório com ' || v_master, v_id::text, v_id);
  return json_build_object('ok', true, 'id', v_id);
end $function$;
