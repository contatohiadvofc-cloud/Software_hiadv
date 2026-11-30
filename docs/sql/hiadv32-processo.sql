-- HiAdv 32 (30/11/2026): processo na íntegra. Rodar primeiro no projeto de TESTE.
-- Uma leitura só, com escopo do escritório: capa, andamentos completos, tarefas e casos ligados.
-- Só equipe do próprio escritório (meu_escritorio + is_equipe). Nada cruza escritórios.

create or replace function public.hiadv_processo(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  p public.processos;
  r jsonb;
begin
  if not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  select * into p from public.processos where id = p_id and escritorio_id = public.meu_escritorio();
  if p.id is null then raise exception 'Processo não encontrado.'; end if;

  select jsonb_build_object(
    'processo', jsonb_build_object(
      'id', p.id, 'numero_cnj', p.numero_cnj, 'apelido', p.apelido, 'ativo', p.ativo, 'classe', p.classe,
      'orgao', p.orgao_julgador, 'tribunal', p.tribunal, 'vinculo', p.vinculo, 'concluido', p.concluido,
      'pericia_em', p.pericia_em, 'fase', coalesce(p.fase_manual, p.fase_auto), 'oabs', to_jsonb(p.oabs),
      'fontes', p.fontes, 'ultima_sincronizacao', p.ultima_sincronizacao, 'ultima_novidade', p.ultima_novidade,
      'ultimo_erro', p.ultimo_erro, 'resultado', p.resultado, 'resultado_em', p.resultado_em, 'criado_em', p.criado_em),
    'cliente', (select jsonb_build_object('id', c.id, 'nome', c.nome) from public.clientes c where c.id = p.cliente_id),
    'andamentos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'quando', m.data_hora, 'publicacao', m.nome like 'Publica%',
        'titulo', regexp_replace(m.nome, '^Publica\S+ oficial: ', ''), 'texto', left(m.complemento, 20000),
        'grau', m.grau, 'fonte', case when m.hash like 'djen:%' then 'DJEN' when m.hash is null then 'Manual' else 'Tribunal' end,
        'tarefa', (select jsonb_build_object('id', t.id, 'prazo', t.prazo, 'status', t.status) from public.tarefas t
                    where t.processo_id = p.id and t.arquivado_em is null
                      and (t.chave = 'prazo:' || m.hash
                           or t.chave like '%:' || p.id || ':' || to_char(m.data_hora at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') || '%')
                    order by t.criado_em limit 1)
      ) order by m.data_hora desc, m.id desc)
      from (select * from public.movimentacoes where processo_id = p.id order by data_hora desc, id desc limit 1000) m), '[]'::jsonb),
    'tarefas', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'titulo', t.titulo, 'tipo', t.tipo, 'prazo', t.prazo, 'prazo_fatal', t.prazo_fatal,
        'status', t.status, 'responsavel', t.responsavel, 'conferido', t.prazo_conferido_em is not null) order by t.prazo nulls last)
      from public.tarefas t where t.processo_id = p.id and t.arquivado_em is null), '[]'::jsonb),
    'casos', coalesce((
      select jsonb_agg(jsonb_build_object('id', k.id, 'produto', k.produto, 'status', k.status))
      from public.casos k where k.processo_id = p.id and k.arquivado_em is null), '[]'::jsonb)
  ) into r;
  return r;
end $$;

revoke all on function public.hiadv_processo(uuid) from public, anon;
grant execute on function public.hiadv_processo(uuid) to authenticated;
