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
  'atendimentos','financeiro','relatorios','horas','atencao','calculadoras','assinatura','cobranca','recrutamento','intimacoes_avancadas','webhook','leitor_inss','ia'])
union all
select 'senior', unnest(array['casos','clientes','prazos','publicacoes','agenda','acompanhamento','documentos','celular','intimacoes_conectadas','calc_prazos','conversas',
  'atendimentos','financeiro','relatorios','horas','atencao','calculadoras','assinatura','cobranca','recrutamento','intimacoes_avancadas','webhook','leitor_inss',
  'ia','assinatura_plus','drive','identificador','whatsapp','api','automacoes'])
union all
-- Master (antigo, não oferecido): mantém a IA que já tinha.
select 'supremo', unnest(array['casos','clientes','prazos','publicacoes','agenda','acompanhamento','documentos','celular','intimacoes_conectadas','calc_prazos','conversas',
  'atendimentos','financeiro','relatorios','horas','atencao','calculadoras','assinatura','cobranca','recrutamento','intimacoes_avancadas','webhook','leitor_inss',
  'assinatura_plus','drive','identificador','whatsapp','api','automacoes','ia','sara']);
-- Pacote Sara (R$ 139,99, só no Sênior, fora do teste): liberado pela Central como ajuste do escritório no recurso 'sara'. IA própria ('ia') a partir do Pleno.

-- Em teste (dentro do prazo), o escritório usa tudo do Sênior, que não inclui a Sara (Pacote Sara). Teste vencido sem plano pago fica no básico.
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

-- Escritório novo começa com 90 dias de teste (inclusive fundadores).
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
  if exists (select 1 from public.equipe where email = v_master) then return json_build_object('ok', false, 'erro', 'Este e-mail já tem acesso a um escritório.'); end if;
  insert into public.escritorios (nome, cidade, oabs_master) values (v_nome, nullif(btrim(coalesce(p ->> 'cidade', '')), ''),
    case when nullif(btrim(coalesce(p ->> 'oab', '')), '') is null then '{}' else array[coalesce(public.hiadv_oab_normalizar(p ->> 'oab'), left(btrim(p ->> 'oab'), 20))] end)
  returning id into v_id;
  insert into public.equipe (email, nome, admin, papel, escritorio_id) values (v_master, v_mnome, true, 'master', v_id);
  insert into public.escritorio_assinatura (escritorio_id, plano, situacao, fundador, teste_ate, atualizado_por)
  values (v_id, v_plano, 'teste', coalesce((p ->> 'fundador')::boolean, false), current_date + 90, v_email);
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'central', 'criou o escritório com ' || v_master, v_id::text, v_id);
  return json_build_object('ok', true, 'id', v_id);
end $function$;

-- Agentes: os sem IA (conferência, pedido de documentos, retorno) são as automações do Sênior; os que usam IA precisam da IA própria (a partir do Pleno) e só atuam no que o plano libera.
create or replace function public.hiadv_agente_permitido(p_agente text)
returns text language sql stable security definer set search_path to 'public' as $$
  select case
    when c.agente is null then 'Agente desconhecido.'
    when c.sem_custo and not public.hiadv_pode('automacoes') then 'As automações fazem parte do plano Sênior.'
    when not c.sem_custo and not public.hiadv_pode('ia') then 'Este agente usa a IA própria do escritório, disponível a partir do plano Pleno.'
    when c.agente = 'triagem' and not public.hiadv_pode('atendimentos') then 'A Triagem trabalha nos atendimentos, que fazem parte do plano Pleno.'
    else null end
  from (select 1) x left join public.agentes_catalogo c on c.agente = p_agente
$$;
grant execute on function public.hiadv_agente_permitido(text) to authenticated;

create or replace function public.agente_configurar(p_agente text, p_ativo boolean, p_etapas text[], p_modelo uuid DEFAULT NULL::uuid, p_parametros jsonb DEFAULT '{}'::jsonb)
returns json language plpgsql security definer set search_path to 'public' as $function$
declare
  v_email text := lower(auth.jwt() ->> 'email');
  v_esc uuid := public.meu_escritorio();
  v_cat public.agentes_catalogo;
  v_etapa text;
  v_dias int;
  v_param jsonb := '{}'::jsonb;
  v_bloq text;
begin
  if public.meu_papel() is null or public.meu_papel() not in ('master', 'code') then return json_build_object('ok', false, 'erro', 'Só o Gestor Master configura agentes.'); end if;
  select * into v_cat from public.agentes_catalogo where agente = p_agente;
  if v_cat.agente is null then return json_build_object('ok', false, 'erro', 'Agente desconhecido.'); end if;
  if v_cat.agente in ('organizadora', 'verbas') and p_ativo then return json_build_object('ok', false, 'erro', 'Este agente não está disponível.'); end if;
  if p_ativo then
    v_bloq := public.hiadv_agente_permitido(p_agente);
    if v_bloq is not null then return json_build_object('ok', false, 'erro', v_bloq); end if;
  end if;
  foreach v_etapa in array coalesce(p_etapas, '{}') loop
    if not exists (select 1 from public.fluxo_status s join public.escritorio_areas a on a.area = s.area and a.escritorio_id = v_esc and a.ativa where s.status = v_etapa) then
      return json_build_object('ok', false, 'erro', format('Etapa "%s" não existe nas áreas do escritório.', v_etapa));
    end if;
  end loop;
  if p_ativo and coalesce(array_length(p_etapas, 1), 0) = 0 and v_cat.agente in ('conferente_dados', 'pedido_documentos', 'acompanhamento') then
    return json_build_object('ok', false, 'erro', 'Escolha ao menos uma etapa.');
  end if;
  if p_modelo is not null and not exists (select 1 from public.biblioteca where id = p_modelo and escritorio_id = v_esc and ativo and tipo = 'modelo') then
    return json_build_object('ok', false, 'erro', 'Modelo não encontrado na Biblioteca.');
  end if;
  if p_ativo and 'claude' = any (v_cat.precisa) and not exists (
      select 1 from public.escritorio_integracoes where escritorio_id = v_esc and servico = 'claude' and ativo and segredo_id is not null) then
    return json_build_object('ok', false, 'erro', 'Ative a Claude em Integrações antes de ligar este agente.');
  end if;
  if p_ativo and v_cat.usa_modelo and p_modelo is null then
    return json_build_object('ok', false, 'erro', 'Escolha o modelo da Biblioteca que este agente vai usar.');
  end if;
  if v_cat.agente = 'acompanhamento' then
    begin v_dias := coalesce((p_parametros ->> 'dias')::int, 5); exception when others then v_dias := -1; end;
    if v_dias < 1 or v_dias > 60 then return json_build_object('ok', false, 'erro', 'Informe de 1 a 60 dias úteis.'); end if;
    v_param := jsonb_build_object('dias', v_dias);
  end if;
  insert into public.escritorio_agentes (escritorio_id, agente, ativo, etapas, modelo_id, parametros, configurado_por, configurado_em)
  values (v_esc, p_agente, p_ativo, coalesce(p_etapas, '{}'), p_modelo, v_param, v_email, now())
  on conflict (escritorio_id, agente) do update
    set ativo = excluded.ativo, etapas = excluded.etapas, modelo_id = excluded.modelo_id, parametros = excluded.parametros,
        configurado_por = v_email, configurado_em = now();
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (v_email, 'agente', case when p_ativo then 'ligou' else 'desligou' end, p_agente, v_esc);
  return json_build_object('ok', true);
end $function$;

commit;
