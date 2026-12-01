-- HiAdv 36 (01/12/2026): planos novos e teste grátis de 90 dias.
-- Júnior R$ 99,90 (o básico, sem atendimentos) · Pleno R$ 184,50 · Sênior R$ 328,79 (tudo, 4 gestores e 20 acessos).
-- Teste: 90 dias com tudo do Sênior, até 60 processos, 1 gestor e 2 pessoas da equipe.
-- Mesma lista de src/data/planos.ts. Rodar primeiro no projeto de TESTE.
begin;

delete from public.plano_recursos;
insert into public.plano_recursos (plano, recurso)
select 'pro', unnest(array['casos','clientes','prazos','publicacoes','agenda','acompanhamento','documentos','celular','intimacoes_conectadas','calc_prazos','conversas'])
union all
select 'premium', unnest(array['casos','clientes','prazos','publicacoes','agenda','acompanhamento','documentos','celular','intimacoes_conectadas','calc_prazos','conversas',
  'atendimentos','financeiro','relatorios','horas','atencao','calculadoras','assinatura','cobranca','recrutamento','intimacoes_avancadas','webhook','leitor_inss'])
union all
select p, unnest(array['casos','clientes','prazos','publicacoes','agenda','acompanhamento','documentos','celular','intimacoes_conectadas','calc_prazos','conversas',
  'atendimentos','financeiro','relatorios','horas','atencao','calculadoras','assinatura','cobranca','recrutamento','intimacoes_avancadas','webhook','leitor_inss',
  'assinatura_plus','drive','identificador','whatsapp','api','ia','sara'])
from unnest(array['senior','supremo']) p;

-- Em teste (dentro do prazo), o escritório usa tudo do Sênior. Teste vencido sem plano pago fica no básico.
create or replace function public.hiadv_pode_escritorio(p_escritorio uuid, p_recurso text)
returns boolean language sql stable security definer set search_path to 'public' as $$
  with a as (select * from public.escritorio_assinatura where escritorio_id = p_escritorio),
       aj as (select valor from public.escritorio_ajustes
               where escritorio_id = p_escritorio and recurso = p_recurso and (valido_ate is null or valido_ate >= current_date))
  select case
    when p_escritorio is null then false
    when not exists (select 1 from a) then true
    when (select situacao from a) = 'suspenso' then exists (select 1 from public.plano_recursos where plano = 'pro' and recurso = p_recurso)
    when exists (select 1 from aj) then (select valor from aj) = 'liberado'
    when (select situacao from a) = 'teste' then exists (select 1 from public.plano_recursos where recurso = p_recurso
      and plano = case when coalesce((select teste_ate from a), current_date) >= current_date then 'senior' else 'pro' end)
    else exists (select 1 from public.plano_recursos r join a on a.plano = r.plano where r.recurso = p_recurso)
  end
$$;

-- Limites de acessos e processos de cada escritório (plano ou teste). Os números do contrato na Central (masters/colaboradores) valem quando preenchidos.
create or replace function public.hiadv_limites(p_escritorio uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select case
    when a.escritorio_id is null then jsonb_build_object('gestores', null, 'total', null, 'processos', null)
    when a.situacao = 'teste' then jsonb_build_object('gestores', 1, 'total', 3, 'processos', 60)
    else jsonb_build_object(
      'gestores', coalesce(a.masters, case a.plano when 'pro' then 2 when 'premium' then 3 when 'senior' then 4 else 5 end),
      'total', coalesce(a.masters + a.colaboradores, case a.plano when 'pro' then 2 when 'premium' then 9 when 'senior' then 20 else 13 end),
      'processos', null)
  end
  from (select 1) x left join public.escritorio_assinatura a on a.escritorio_id = p_escritorio
$$;
revoke all on function public.hiadv_limites(uuid) from public, anon;
grant execute on function public.hiadv_limites(uuid) to authenticated;

-- O 61º processo de um escritório em teste é recusado com uma mensagem clara.
create or replace function public.hiadv_limite_processos()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare lim int;
begin
  lim := (public.hiadv_limites(new.escritorio_id) ->> 'processos')::int;
  if lim is not null and (select count(*) from public.processos where escritorio_id = new.escritorio_id) >= lim then
    raise exception 'O teste grátis permite até % processos. Escolha um plano para cadastrar mais.', lim;
  end if;
  return new;
end $$;
drop trigger if exists hiadv_limite_processos on public.processos;
create trigger hiadv_limite_processos before insert on public.processos for each row execute function public.hiadv_limite_processos();

-- Convite respeita os limites do plano ou do teste.
create or replace function public.hiadv_acesso_convidar(p_email text, p_nome text, p_papel text, p_preset text, p_permissoes jsonb, p_escritorio uuid DEFAULT NULL::uuid)
returns json language plpgsql security definer set search_path to 'public' as $function$
declare esc uuid := public.hiadv_escritorio_gerido(p_escritorio); eu text := lower(auth.jwt() ->> 'email');
        em text := lower(btrim(coalesce(p_email, ''))); nm text := btrim(coalesce(p_nome, '')); outro uuid; lim jsonb; n_total int; n_gest int;
begin
  if esc is null then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório e os fundadores convidam pessoas.'); end if;
  if em !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then return json_build_object('ok', false, 'erro', 'Escreva um e-mail válido.'); end if;
  if length(nm) < 2 then return json_build_object('ok', false, 'erro', 'Escreva o nome da pessoa.'); end if;
  if p_papel not in ('master', 'colaborador', 'parceiro') then return json_build_object('ok', false, 'erro', 'Papel inválido.'); end if;
  select escritorio_id into outro from public.equipe where email = em;
  if found then
    return json_build_object('ok', false, 'erro', case when outro = esc then 'Essa pessoa já está na equipe.' else 'Esse e-mail já está em outro escritório do HiAdv.' end);
  end if;
  if not public.hiadv_sou_code() then
    lim := public.hiadv_limites(esc);
    select count(*), count(*) filter (where papel = 'master') into n_total, n_gest from public.equipe where escritorio_id = esc and coalesce(ativo, true) and papel in ('master', 'colaborador', 'parceiro');
    if p_papel = 'master' and (lim ->> 'gestores') is not null and n_gest >= (lim ->> 'gestores')::int then
      return json_build_object('ok', false, 'erro', format('O plano permite até %s gestor(es). Convide como colaborador ou mude de plano.', lim ->> 'gestores'));
    end if;
    if (lim ->> 'total') is not null and n_total >= (lim ->> 'total')::int then
      return json_build_object('ok', false, 'erro', format('O plano permite até %s acessos. Desative alguém ou mude de plano.', lim ->> 'total'));
    end if;
  end if;
  insert into public.equipe (email, nome, papel, escritorio_id, admin, ativo, preset, convidado_por)
  values (em, nm, p_papel, esc, false, true, case when p_papel = 'master' then null else coalesce(nullif(p_preset, ''), 'personalizado') end, eu);
  perform public.hiadv_gravar_matriz(esc, em, p_papel,
    case when p_permissoes is null or p_permissoes = '{}'::jsonb then public.hiadv_preset_matriz(coalesce(nullif(p_preset, 'personalizado'), 'padrao')) else p_permissoes end, eu);
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'equipe', 'convite: ' || nm || ' (' || p_papel || ', ' || coalesce(p_preset, '-') || ')', em, esc);
  return json_build_object('ok', true);
end $function$;

commit;
