-- HiAdv 76 (18/12/2026): fila de triagem das publicações.
-- Cada publicação do DJEN recebe uma decisão registrada: cumprir, recorrer, não recorrer, apenas ciência ou descartar
-- (com motivo). Quem decidiu e quando ficam gravados, e cada decisão (ou desfazer) entra na auditoria.
-- A publicação em si (public.movimentacoes) e a função hiadv_publicacoes NÃO mudam: as decisões ficam numa tabela
-- à parte e a tela junta as duas listas.
-- APLICAR PRIMEIRO NO PROJETO DE TESTE. Produção só com autorização dos gestores.
-- Depende de: meu_escritorio(), is_equipe(), hiadv_pode(modulo, acao), movimentacoes, processos, equipe, auditoria.

begin;

create table if not exists public.publicacao_decisoes (
  movimentacao_id bigint primary key,
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  decisao text not null check (decisao in ('cumprir', 'recorrer', 'nao_recorrer', 'ciencia', 'descartar')),
  motivo text check (motivo is null or char_length(motivo) <= 200),
  decidido_por text not null,
  decidido_em timestamptz not null default now()
);
create index if not exists publicacao_decisoes_escritorio on public.publicacao_decisoes (escritorio_id, decidido_em desc);
-- Só as funções abaixo leem e gravam (sem política: nenhum acesso direto pela API).
alter table public.publicacao_decisoes enable row level security;
revoke all on public.publicacao_decisoes from anon, authenticated;

-- Decisões das publicações do escritório nos últimos p_dias (o mesmo período da lista de Publicações).
create or replace function public.hiadv_publicacoes_decisoes(p_dias int)
returns json language sql stable security definer set search_path to 'public' as $$
  select coalesce(json_agg(json_build_object(
      'id', d.movimentacao_id, 'decisao', d.decisao, 'motivo', d.motivo,
      'decidido_por', d.decidido_por,
      'decidido_por_nome', coalesce((select nullif(e.nome, '') from public.equipe e where lower(e.email) = d.decidido_por and e.escritorio_id = d.escritorio_id limit 1), split_part(d.decidido_por, '@', 1)),
      'decidido_em', d.decidido_em)), '[]'::json)
    from public.publicacao_decisoes d
    join public.movimentacoes m on m.id = d.movimentacao_id
   where public.is_equipe() and public.hiadv_pode('publicacoes', 'ver')
     and d.escritorio_id = public.meu_escritorio()
     and m.data_hora > now() - make_interval(days => greatest(1, least(coalesce(p_dias, 30), 366)))
$$;

-- Grava (ou desfaz, com p_decisao nulo) a decisão sobre uma publicação do próprio escritório.
create or replace function public.hiadv_publicacao_decidir(p_id bigint, p_decisao text, p_motivo text default null)
returns json language plpgsql security definer set search_path to 'public' as $$
declare
  esc uuid := public.meu_escritorio();
  eu text := lower(auth.jwt() ->> 'email');
  titulo text;
  antes text;
  rotulo text;
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if not public.hiadv_pode('publicacoes', 'editar') then return json_build_object('ok', false, 'erro', 'Você não pode decidir publicações. Peça ao Gestor.'); end if;
  select m.nome into titulo from public.movimentacoes m join public.processos p on p.id = m.processo_id
   where m.id = p_id and p.escritorio_id = esc;
  if not found then return json_build_object('ok', false, 'erro', 'Publicação não encontrada.'); end if;
  select decisao into antes from public.publicacao_decisoes where movimentacao_id = p_id;

  if p_decisao is null then
    delete from public.publicacao_decisoes where movimentacao_id = p_id;
    if antes is not null then
      insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
      values (eu, 'publicacao', 'desfez a decisão', left(coalesce(titulo, 'Publicação') || ' (era: ' || antes || ')', 300), esc);
    end if;
    return json_build_object('ok', true);
  end if;

  if p_decisao not in ('cumprir', 'recorrer', 'nao_recorrer', 'ciencia', 'descartar') then
    return json_build_object('ok', false, 'erro', 'Decisão desconhecida.');
  end if;
  if p_decisao = 'descartar' and coalesce(btrim(p_motivo), '') = '' then
    return json_build_object('ok', false, 'erro', 'Diga o motivo do descarte.');
  end if;

  insert into public.publicacao_decisoes (movimentacao_id, escritorio_id, decisao, motivo, decidido_por, decidido_em)
  values (p_id, esc, p_decisao, nullif(left(btrim(coalesce(p_motivo, '')), 200), ''), eu, now())
  on conflict (movimentacao_id) do update
    set decisao = excluded.decisao, motivo = excluded.motivo, decidido_por = excluded.decidido_por, decidido_em = now();

  rotulo := case p_decisao when 'cumprir' then 'cumprir' when 'recorrer' then 'recorrer' when 'nao_recorrer' then 'não recorrer'
                           when 'ciencia' then 'apenas ciência' else 'descartar' end;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (eu, 'publicacao', 'decidiu: ' || rotulo, left(coalesce(titulo, 'Publicação') || coalesce(' · ' || nullif(btrim(p_motivo), ''), ''), 300), esc);
  return json_build_object('ok', true, 'decidido_em', now());
end $$;

revoke all on function public.hiadv_publicacoes_decisoes(int), public.hiadv_publicacao_decidir(bigint, text, text) from public, anon;
grant execute on function public.hiadv_publicacoes_decisoes(int), public.hiadv_publicacao_decidir(bigint, text, text) to authenticated;

commit;

-- Conferência
select 'triagem: tabela' as item, case when to_regclass('public.publicacao_decisoes') is not null then 'ok' else 'FALTA' end as situacao
union all select 'triagem: funções', case when to_regprocedure('public.hiadv_publicacoes_decisoes(integer)') is not null
  and to_regprocedure('public.hiadv_publicacao_decidir(bigint, text, text)') is not null then 'ok' else 'FALTA' end;

-- Desfazer (só se precisar):
-- drop function if exists public.hiadv_publicacao_decidir(bigint, text, text);
-- drop function if exists public.hiadv_publicacoes_decisoes(int);
-- drop table if exists public.publicacao_decisoes;
