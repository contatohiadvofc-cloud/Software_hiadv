-- HiAdv 77 (18/12/2026): carteira de processos em tabela.
-- Só leitura: lista os processos do escritório com cliente, casos ligados (área, etapa, se é etapa final),
-- responsáveis, último movimento, próximo prazo em aberto e o valor da causa quando o caso tem esse campo.
-- Nada é gravado e nenhuma tabela muda.
-- Escopo: só equipe do próprio escritório (meu_escritorio + is_equipe). Quem tem "Casos" liberado só com
-- os próprios (escopo 'meus') vê apenas os processos dos seus casos ou com tarefa sua em aberto.
-- APLICAR PRIMEIRO NO PROJETO DE TESTE. Produção só com autorização dos gestores.
-- Depende de: meu_escritorio(), is_equipe(), hiadv_so_meus(text), hiadv_meus_casos(), processos, clientes,
-- casos, fluxo_status, tarefas, equipe.

begin;

create or replace function public.hiadv_carteira_processos()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  esc uuid := public.meu_escritorio();
  eu text := lower(auth.jwt() ->> 'email');
  so_meus boolean := coalesce(public.hiadv_so_meus('casos'), false);
  r jsonb;
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;

  select coalesce(jsonb_agg(linha order by (linha ->> 'ultima_novidade') desc nulls last), '[]'::jsonb) into r
  from (
    select jsonb_build_object(
      'id', p.id, 'numero_cnj', p.numero_cnj, 'apelido', p.apelido, 'classe', p.classe,
      'tribunal', p.tribunal, 'orgao', p.orgao_julgador, 'fase', coalesce(p.fase_manual, p.fase_auto),
      'ativo', p.ativo, 'concluido', p.concluido, 'resultado', p.resultado,
      'ultima_novidade', p.ultima_novidade, 'criado_em', p.criado_em,
      'cliente', (select jsonb_build_object('id', c.id, 'nome', c.nome) from public.clientes c where c.id = p.cliente_id and c.escritorio_id = esc),
      'casos', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', k.id, 'area', k.via, 'produto', k.produto, 'status', k.status,
          'final', coalesce((select f.final from public.fluxo_status f where f.area = k.via and f.status = k.status limit 1), false),
          'responsavel', k.responsavel_proximo,
          'valor_causa', nullif(k.campos ->> 'valor_causa', '')))
        from public.casos k where k.processo_id = p.id and k.escritorio_id = esc and k.arquivado_em is null), '[]'::jsonb),
      'responsaveis', coalesce((
        select jsonb_agg(distinct jsonb_build_object('email', x.email,
          'nome', coalesce((select nullif(e.nome, '') from public.equipe e where lower(e.email) = x.email and e.escritorio_id = esc limit 1), split_part(x.email, '@', 1))))
        from (
          select lower(k.responsavel_proximo) as email from public.casos k
           where k.processo_id = p.id and k.escritorio_id = esc and k.arquivado_em is null and k.responsavel_proximo is not null
          union
          select lower(t.responsavel) from public.tarefas t
           where t.processo_id = p.id and t.escritorio_id = esc and t.arquivado_em is null
             and t.status = 'aberta' and t.responsavel is not null
        ) x), '[]'::jsonb),
      'proximo_prazo', (
        select jsonb_build_object('id', t.id, 'titulo', t.titulo, 'prazo', coalesce(t.prazo_fatal, t.prazo), 'fatal', t.prazo_fatal is not null)
          from public.tarefas t
         where t.processo_id = p.id and t.escritorio_id = esc and t.arquivado_em is null
           and t.status = 'aberta' and coalesce(t.prazo_fatal, t.prazo) is not null
         order by coalesce(t.prazo_fatal, t.prazo) limit 1)
    ) as linha
    from public.processos p
    where p.escritorio_id = esc
      and (not so_meus
           or exists (select 1 from public.casos k where k.processo_id = p.id and k.id in (select public.hiadv_meus_casos()))
           or exists (select 1 from public.tarefas t where t.processo_id = p.id and t.escritorio_id = esc and lower(t.responsavel) = eu and t.arquivado_em is null))
    limit 3000
  ) q;
  return r;
end $$;

revoke all on function public.hiadv_carteira_processos() from public, anon;
grant execute on function public.hiadv_carteira_processos() to authenticated;

-- Conferência (rodar logado como alguém da equipe, pelo app ou pelo SQL editor com o JWT de teste):
-- select jsonb_array_length(public.hiadv_carteira_processos());
-- select public.hiadv_carteira_processos() -> 0;

commit;

-- Desfazer:
-- drop function if exists public.hiadv_carteira_processos();
