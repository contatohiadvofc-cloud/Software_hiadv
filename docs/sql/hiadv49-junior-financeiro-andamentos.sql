-- HiAdv 49 (02/12/2026): Júnior com financeiro básico e andamentos dos tribunais.
-- 1) Júnior (pro): financeiro (honorário fixo e parcelas) e intimacoes_avancadas (Escavador e JUDIT com a chave do escritório).
-- 2) Novo recurso financeiro_exito (honorário de êxito e misto), do Pleno em diante.
-- 3) O servidor recusa honorário de êxito ou misto para quem não tem financeiro_exito.

begin;

insert into public.plano_recursos (plano, recurso)
select v.p, v.r from (values ('pro', 'financeiro'), ('pro', 'intimacoes_avancadas'),
  ('premium', 'financeiro_exito'), ('senior', 'financeiro_exito'), ('supremo', 'financeiro_exito')) v(p, r)
where exists (select 1 from public.planos where id = v.p)
  and not exists (select 1 from public.plano_recursos x where x.plano = v.p and x.recurso = v.r);

create or replace function public.hiadv_honorario_criar(p jsonb)
returns json language plpgsql security definer set search_path to 'public' as $$
begin
  perform public.hiadv_exigir('financeiro', 'criar');
  if coalesce(p ->> 'tipo', 'fixo') <> 'fixo' and not public.hiadv_pode('financeiro_exito') then
    raise exception 'Honorário de êxito e misto a partir do Pleno.';
  end if;
  return public.hiadv_honorario_criar__base($1);
end $$;

commit;
