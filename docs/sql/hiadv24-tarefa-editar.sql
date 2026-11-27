-- hiadv24: editar tarefa (título, detalhe, prazo, responsável). Roda no projeto de teste primeiro.
-- Mesma regra de visão da tarefa_atualizar (posso_ver_tarefa). Não muda status nem prazo fatal.
create or replace function public.tarefa_editar(p_id uuid, p_titulo text, p_detalhe text, p_prazo date, p_responsavel text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare t public.tarefas; r text;
begin
  select * into t from public.tarefas where id = p_id;
  if t.id is null or not public.posso_ver_tarefa(t.responsavel, t.tipo) then raise exception 'Tarefa não encontrada.'; end if;
  if length(btrim(coalesce(p_titulo, ''))) < 2 then raise exception 'Escreva o que precisa ser feito.'; end if;
  if length(p_titulo) > 200 then raise exception 'O título passou de 200 caracteres.'; end if;
  if length(coalesce(p_detalhe, '')) > 2000 then raise exception 'O detalhe passou de 2000 caracteres.'; end if;
  r := nullif(lower(btrim(coalesce(p_responsavel, ''))), '');
  if r is not null and not exists (select 1 from public.equipe e where lower(e.email) = r) then raise exception 'Responsável não encontrado na equipe.'; end if;
  update public.tarefas set titulo = btrim(p_titulo), detalhe = nullif(btrim(coalesce(p_detalhe, '')), ''), prazo = p_prazo, responsavel = r where id = p_id;
  return json_build_object('ok', true);
end $$;
revoke all on function public.tarefa_editar(uuid, text, text, date, text) from public, anon;
grant execute on function public.tarefa_editar(uuid, text, text, date, text) to authenticated;
