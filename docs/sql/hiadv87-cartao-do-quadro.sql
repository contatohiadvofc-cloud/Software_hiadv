-- HiAdv 87 (19/12/2026): o escritório escolhe o que aparece no cartão do quadro, por área.
-- Rodar primeiro no projeto de TESTE. Produção só com autorização dos gestores. Não apaga nada.
--
-- 1) escritorio_cartao: a lista de informações do cartão de cada área (no máximo 7). Sem linha, vale o padrão do app.
-- 2) cartao_salvar(p_area, p_itens): só o Gestor (master/code), com auditoria. Aceita os itens conhecidos e
--    "campo:<chave>" dos campos próprios ativos da área (area_campos).
-- 3) casos_quadro_cartao(p_via): o que o cartão precisa além do casos_quadro: responsável, próximo prazo (e se é fatal),
--    tarefas abertas, próxima perícia ou audiência, telefone do cliente, NB, DER e data de entrada.
--    Só casos do próprio escritório e, para quem vê "só os meus", só os dele. Honorários ficam de fora de propósito.

begin;

create table if not exists public.escritorio_cartao (
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  area text not null,
  itens text[] not null check (cardinality(itens) <= 7),
  atualizado_em timestamptz not null default now(),
  atualizado_por text,
  primary key (escritorio_id, area)
);
alter table public.escritorio_cartao enable row level security;
drop policy if exists escritorio_cartao_ler on public.escritorio_cartao;
create policy escritorio_cartao_ler on public.escritorio_cartao for select to authenticated using (escritorio_id = public.meu_escritorio());
revoke insert, update, delete on public.escritorio_cartao from anon, authenticated;
grant select on public.escritorio_cartao to authenticated;

create or replace function public.cartao_salvar(p_area text, p_itens text[]) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare
  esc uuid := public.meu_escritorio();
  quem text := lower(auth.jwt() ->> 'email');
  conhecidos text[] := array['produto', 'processo', 'dias', 'checklist', 'responsavel', 'prazo', 'tarefas', 'agenda', 'telefone', 'nb', 'der', 'entrada'];
  limpos text[];
  x text;
begin
  if esc is null or public.meu_papel() is null or public.meu_papel() not in ('master', 'code') then
    raise exception 'Só o Gestor escolhe o que aparece no cartão.';
  end if;
  if p_area is null or not exists (select 1 from public.escritorio_areas a where a.escritorio_id = esc and a.area = p_area) then
    raise exception 'Área não encontrada no escritório.';
  end if;
  -- null = voltar ao padrão do app
  if p_itens is null then
    delete from public.escritorio_cartao where escritorio_id = esc and area = p_area;
    insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (quem, 'escritorio', 'cartão do quadro no padrão', p_area, esc);
    return jsonb_build_object('ok', true);
  end if;
  select coalesce(array_agg(i order by n), '{}') into limpos
    from (select distinct on (i) i, n from unnest(p_itens) with ordinality u(i, n) where i is not null order by i, n) d;
  if cardinality(limpos) > 7 then raise exception 'O cartão mostra no máximo 7 informações.'; end if;
  foreach x in array limpos loop
    if not (x = any (conhecidos))
       and not (x ~ '^campo:[a-z0-9_]{1,60}$' and exists (select 1 from public.area_campos f where f.area = p_area and f.chave = substr(x, 7) and f.ativo)) then
      raise exception 'Informação desconhecida para o cartão: %.', x;
    end if;
  end loop;
  insert into public.escritorio_cartao (escritorio_id, area, itens, atualizado_por) values (esc, p_area, limpos, quem)
  on conflict (escritorio_id, area) do update set itens = excluded.itens, atualizado_em = now(), atualizado_por = excluded.atualizado_por;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (quem, 'escritorio', 'mudou o cartão do quadro', p_area || ': ' || array_to_string(limpos, ', '), esc);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.casos_quadro_cartao(p_via text) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); so_meus boolean;
begin
  if not public.is_equipe() or esc is null then raise exception 'Sem acesso.'; end if;
  so_meus := coalesce(public.hiadv_so_meus('casos'), false);
  return jsonb_build_object(
    'itens', (select to_jsonb(k.itens) from public.escritorio_cartao k where k.escritorio_id = esc and k.area = p_via),
    'casos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id,
        'responsavel', c.responsavel_proximo,
        'responsavel_nome', (select coalesce(nullif(btrim(e.nome), ''), split_part(e.email, '@', 1)) from public.equipe e
                              where lower(e.email) = lower(c.responsavel_proximo) and e.escritorio_id = esc limit 1),
        'prazo', pz.quando, 'prazo_fatal', pz.fatal,
        'tarefas', (select count(*) from public.tarefas t where t.escritorio_id = esc and t.arquivado_em is null and t.feito_em is null
                      and coalesce(t.status, 'aberta') = 'aberta' and t.caso_id = c.id),
        'agenda_tipo', ag.tipo, 'agenda_em', ag.quando,
        'telefone', cl.telefone,
        'nb', nullif(btrim(c.nb), ''), 'der', c.requerimento_realizado_em,
        'entrada', (c.criado_em at time zone 'America/Sao_Paulo')::date))
        from public.casos c
        join public.clientes cl on cl.id = c.cliente_id
        left join lateral (
          select coalesce(t.prazo_fatal, t.prazo) quando, t.prazo_fatal is not null fatal
            from public.tarefas t
           where t.escritorio_id = esc and t.arquivado_em is null and t.feito_em is null and coalesce(t.status, 'aberta') = 'aberta'
             and t.caso_id = c.id and coalesce(t.prazo_fatal, t.prazo) is not null
           order by coalesce(t.prazo_fatal, t.prazo), t.prazo_fatal is null limit 1) pz on true
        left join lateral (
          select x.tipo, x.quando from (
            select 'Perícia' tipo, p.data_hora quando from public.pericias p where p.escritorio_id = esc and p.caso_id = c.id and p.data_hora >= now()
            union all
            select 'Audiência', a.data_hora from public.audiencias a where a.escritorio_id = esc and a.caso_id = c.id and a.data_hora >= now()
          ) x order by x.quando limit 1) ag on true
       where c.escritorio_id = esc and c.via = p_via and c.arquivado_em is null
         and (not so_meus or c.id in (select public.hiadv_meus_casos()))), '[]'::jsonb));
end $$;

revoke all on function public.cartao_salvar(text, text[]), public.casos_quadro_cartao(text) from public, anon;
grant execute on function public.cartao_salvar(text, text[]), public.casos_quadro_cartao(text) to authenticated;

commit;

-- Conferência (só leitura, logado como alguém do escritório):
-- select public.casos_quadro_cartao('administrativo');
