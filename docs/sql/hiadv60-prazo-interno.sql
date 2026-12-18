-- HiAdv 60 (18/12/2026): prazo interno ao lado do prazo fatal.
-- A tarefa de prazo vinda da calculadora (publicações) nasce com o prazo interno N dias úteis antes do fatal.
-- N é do escritório (Configurações > Regras de atenção), padrão 2. O app calcula a data na hora, pulando fins de semana
-- e os feriados da própria contagem; a pessoa pode mudar antes de criar a tarefa.
-- Onde fica cada data: tarefas.prazo = prazo interno; tarefas.prazo_fatal = fatal (hiadv30 já mantém o prazo gravado).
-- Nada muda nas tarefas que já existem.
-- APLICAR PRIMEIRO NO PROJETO DE TESTE. Produção só com autorização dos gestores.
-- Depende de: meu_escritorio(), is_equipe(), hiadv_sou_gestor(), escritorios, auditoria.

begin;

create table if not exists public.escritorio_prazo_interno (
  escritorio_id uuid primary key references public.escritorios(id) on delete cascade,
  dias int not null default 2 check (dias between 0 and 10),
  atualizado_por text,
  atualizado_em timestamptz not null default now()
);
-- Só as funções abaixo leem e gravam (sem política: nenhum acesso direto pela API).
alter table public.escritorio_prazo_interno enable row level security;
revoke all on public.escritorio_prazo_interno from anon, authenticated;

create or replace function public.hiadv_prazo_interno_dias()
returns int language sql stable security definer set search_path to 'public' as $$
  select case when public.is_equipe() and public.meu_escritorio() is not null
    then coalesce((select dias from public.escritorio_prazo_interno where escritorio_id = public.meu_escritorio()), 2)
    else 2 end
$$;

create or replace function public.hiadv_prazo_interno_dias_salvar(p_dias int)
returns json language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); antes int;
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if not public.hiadv_sou_gestor() then return json_build_object('ok', false, 'erro', 'Só o Gestor muda o prazo interno.'); end if;
  if p_dias is null or p_dias < 0 or p_dias > 10 then return json_build_object('ok', false, 'erro', 'Prazo interno: use de 0 a 10 dias úteis.'); end if;
  select dias into antes from public.escritorio_prazo_interno where escritorio_id = esc;
  if antes is not distinct from p_dias or (antes is null and p_dias = 2) then
    return json_build_object('ok', true, 'dias', p_dias);
  end if;
  insert into public.escritorio_prazo_interno (escritorio_id, dias, atualizado_por, atualizado_em)
  values (esc, p_dias, eu, now())
  on conflict (escritorio_id) do update set dias = excluded.dias, atualizado_por = excluded.atualizado_por, atualizado_em = now();
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (eu, 'prazo', 'mudou o prazo interno', coalesce(antes, 2) || ' → ' || p_dias || ' dias úteis antes do fatal', esc);
  return json_build_object('ok', true, 'dias', p_dias);
end $$;

revoke all on function public.hiadv_prazo_interno_dias(), public.hiadv_prazo_interno_dias_salvar(int) from public, anon;
grant execute on function public.hiadv_prazo_interno_dias(), public.hiadv_prazo_interno_dias_salvar(int) to authenticated;

commit;

-- Conferência
select 'prazo interno: tabela' as item, case when to_regclass('public.escritorio_prazo_interno') is not null then 'ok' else 'FALTA' end as situacao
union all select 'prazo interno: funções', case when to_regprocedure('public.hiadv_prazo_interno_dias()') is not null and to_regprocedure('public.hiadv_prazo_interno_dias_salvar(integer)') is not null then 'ok' else 'FALTA' end;

-- Desfazer (só se precisar):
-- drop function if exists public.hiadv_prazo_interno_dias_salvar(int);
-- drop function if exists public.hiadv_prazo_interno_dias();
-- drop table if exists public.escritorio_prazo_interno;
