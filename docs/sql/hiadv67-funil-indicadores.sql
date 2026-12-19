-- HiAdv 67 (18/12/2026): indicadores do funil de Atendimentos (conversão e tempo em cada etapa).
-- APLICAR SÓ NO PROJETO DE TESTE. Produção só com autorização dos gestores.
-- Depende de: tabela leads (etapa, criado_em, atualizado_em, escritorio_id), meu_escritorio(), is_equipe(), hiadv_pode(text,text).
-- Atenção ao testar: a tabela leads e hiadv_lead_etapa não estão em docs/sql. O histórico é gravado por gatilho na
-- própria tabela, então nenhuma função existente é reescrita.

-- 1) Histórico: uma linha a cada vez que o atendimento entra numa etapa ---------------------------------
create table if not exists public.lead_etapas (
  id bigint generated always as identity primary key,
  escritorio_id uuid not null,
  lead_id uuid not null references public.leads(id) on delete cascade,
  etapa text not null check (etapa in ('novo', 'conversa', 'proposta', 'contratou', 'perdido')),
  entrou_em timestamptz not null default now(),
  -- true = linha criada por este script a partir do estado de hoje (data aproximada)
  estimado boolean not null default false
);
create index if not exists lead_etapas_lead on public.lead_etapas (lead_id, entrou_em, id);
create index if not exists lead_etapas_esc on public.lead_etapas (escritorio_id, entrou_em);
alter table public.lead_etapas enable row level security;
-- sem políticas: ninguém lê direto pela API; só pela função abaixo, que filtra o escritório
revoke all on public.lead_etapas from anon, authenticated;

create or replace function public.hiadv67_lead_etapa_registrar() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'INSERT' or new.etapa is distinct from old.etapa then
    insert into public.lead_etapas (escritorio_id, lead_id, etapa) values (new.escritorio_id, new.id, new.etapa);
  end if;
  return null;
end $$;
revoke all on function public.hiadv67_lead_etapa_registrar() from public, anon, authenticated;

drop trigger if exists hiadv67_lead_etapa on public.leads;
create trigger hiadv67_lead_etapa after insert or update of etapa on public.leads
  for each row execute function public.hiadv67_lead_etapa_registrar();

-- 2) Ponto de partida para quem já está no funil (data aproximada) -------------------------------------
-- Abertos: entraram na etapa atual quando foram criados. Encerrados: na última atualização.
insert into public.lead_etapas (escritorio_id, lead_id, etapa, entrou_em, estimado)
select l.escritorio_id, l.id, l.etapa,
       case when l.etapa in ('novo', 'conversa', 'proposta') then l.criado_em else coalesce(l.atualizado_em, l.criado_em) end, true
  from public.leads l
 where not exists (select 1 from public.lead_etapas e where e.lead_id = l.id);

-- 3) Indicadores ----------------------------------------------------------------------------------------
-- Base: atendimentos criados nos últimos p_dias. Para cada etapa aberta:
--   passaram  = chegaram nela ou além;   avancaram = foram além dela;
--   perderam  = encerraram como "não fechou" com ela como a etapa mais longe;   aqui = estão nela agora;
--   mediana_dias = tempo típico de permanência (só passagens já encerradas).
-- Quem tem só a linha estimada e encerrou como "não fechou" não sabe em que etapa parou: fica fora das etapas
-- e entra só no total.
create or replace function public.hiadv_funil_indicadores(p_dias int default 90) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); v_dias int := least(greatest(coalesce(p_dias, 90), 7), 730); r jsonb;
begin
  if not public.is_equipe() or esc is null or not public.hiadv_pode('atendimentos', 'ver') then
    return jsonb_build_object('ok', false, 'erro', 'Sem acesso aos atendimentos. Peça ao administrador do escritório.');
  end if;
  with coorte as (
    select l.id, l.etapa, l.criado_em from public.leads l
     where l.escritorio_id = esc and l.criado_em >= now() - make_interval(days => v_dias)
  ), h as (
    select e.lead_id, e.etapa, e.entrou_em, e.estimado,
           lead(e.entrou_em) over (partition by e.lead_id order by e.entrou_em, e.id) as saiu_em
      from public.lead_etapas e join coorte c on c.id = e.lead_id
     where e.escritorio_id = esc
  ), mx as (
    select c.id, c.etapa as atual,
           max(case h.etapa when 'novo' then 1 when 'conversa' then 2 when 'proposta' then 3 when 'contratou' then 4 end) as rk
      from coorte c left join h on h.lead_id = c.id group by c.id, c.etapa
  ), etapas(etapa, rk) as (values ('novo', 1), ('conversa', 2), ('proposta', 3))
  select jsonb_build_object(
    'ok', true, 'dias', v_dias,
    'desde', (select min(entrou_em) from public.lead_etapas where escritorio_id = esc and not estimado),
    'etapas', (select jsonb_agg(jsonb_build_object(
        'etapa', e.etapa,
        'passaram', (select count(*) from mx where mx.rk >= e.rk),
        'avancaram', (select count(*) from mx where mx.rk > e.rk),
        'perderam', (select count(*) from mx where mx.atual = 'perdido' and mx.rk = e.rk),
        'aqui', (select count(*) from mx where mx.atual = e.etapa),
        'mediana_dias', (select round((percentile_cont(0.5) within group (order by extract(epoch from h.saiu_em - h.entrou_em)) / 86400)::numeric, 1)
                           from h where h.etapa = e.etapa and h.saiu_em is not null)
      ) order by e.rk) from etapas e),
    'geral', jsonb_build_object(
      'entraram', (select count(*) from coorte),
      'contratou', (select count(*) from coorte where etapa = 'contratou'),
      'perdido', (select count(*) from coorte where etapa = 'perdido'),
      'mediana_dias_cliente', (select round((percentile_cont(0.5) within group (order by extract(epoch from h.entrou_em - c.criado_em)) / 86400)::numeric, 1)
                                 from h join coorte c on c.id = h.lead_id where h.etapa = 'contratou' and not h.estimado)
    )) into r;
  return r;
end $$;
revoke all on function public.hiadv_funil_indicadores(int) from public, anon;
grant execute on function public.hiadv_funil_indicadores(int) to authenticated;

-- 4) Conferência ----------------------------------------------------------------------------------------
select 'histórico de etapas' as item, (select count(*) from public.lead_etapas)::text as situacao
union all select 'gatilho na tabela leads', case when exists (select 1 from pg_trigger where tgname = 'hiadv67_lead_etapa') then 'ok' else 'FALTA' end
union all select 'leads sem histórico', (select count(*) from public.leads l where not exists (select 1 from public.lead_etapas e where e.lead_id = l.id))::text;
