-- HiAdv 64 (18/12/2026): Lixeira com restauração por 90 dias e Auditoria visível. Rodar primeiro no projeto de TESTE.
-- Nada é apagado. Clientes, casos e tarefas excluídos já ficam guardados com arquivado_em/arquivado_por (hiadv28).
-- Este script só mostra esses itens numa Lixeira e deixa o ADM ler a tabela public.auditoria.
-- Decisão do Felipe (18/12): depois de 90 dias o item sai da Lixeira e continua guardado; só um fundador restaura.
-- O app funciona antes deste SQL: as telas avisam que a Lixeira e a Auditoria ainda não foram ligadas no servidor.
--
-- Usa funções que já existem: meu_escritorio(), is_equipe(), hiadv_sou_gestor(), hiadv_sou_fundador(), posso_ver_tarefa(),
-- hiadv_cliente_arquivar(), hiadv_caso_arquivar() e hiadv_tarefa_arquivar() (estas três já gravam a auditoria e conferem a permissão).

-- 1) Índices --------------------------------------------------------------------------------------------------
create index if not exists clientes_arquivado_idx on public.clientes (escritorio_id, arquivado_em) where arquivado_em is not null;
create index if not exists tarefas_arquivado_idx on public.tarefas (escritorio_id, arquivado_em) where arquivado_em is not null;
create index if not exists auditoria_escritorio_em_idx on public.auditoria (escritorio_id, em desc);

-- 2) Lixeira: o que foi excluído, de quem e quanto falta -------------------------------------------------------
-- Gestor vê tudo do escritório; a equipe vê só o que ela mesma excluiu. p_antigos = true (só fundador) traz também
-- os itens com mais de 90 dias.
create or replace function public.hiadv_lixeira(p_antigos boolean default false)
returns json language plpgsql stable security definer set search_path = public as $$
declare
  esc uuid := public.meu_escritorio();
  eu text := lower(auth.jwt() ->> 'email');
  gestor boolean := public.hiadv_sou_gestor();
  antigos boolean := coalesce(p_antigos, false) and public.hiadv_sou_fundador();
  limite timestamptz := now() - interval '90 days';
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  return coalesce((
    select json_agg(i order by i.em desc) from (
      select 'cliente' as tipo, c.id::text as id, c.nome as titulo, null::text as detalhe,
             c.arquivado_por as quem, c.arquivado_em as em, c.arquivado_em + interval '90 days' as expira_em
        from public.clientes c
       where c.escritorio_id = esc and c.arquivado_em is not null
         and (antigos or c.arquivado_em >= limite) and (gestor or lower(c.arquivado_por) = eu)
      union all
      select 'caso', k.id::text, coalesce(cl.nome, 'Caso sem cliente'), concat_ws(' · ', nullif(k.via, ''), nullif(k.produto, '')),
             k.arquivado_por, k.arquivado_em, k.arquivado_em + interval '90 days'
        from public.casos k left join public.clientes cl on cl.id = k.cliente_id
       where k.escritorio_id = esc and k.arquivado_em is not null
         and (antigos or k.arquivado_em >= limite) and (gestor or lower(k.arquivado_por) = eu)
      union all
      select 'tarefa', t.id::text, t.titulo, cl.nome,
             t.arquivado_por, t.arquivado_em, t.arquivado_em + interval '90 days'
        from public.tarefas t left join public.clientes cl on cl.id = t.cliente_id
       where t.escritorio_id = esc and t.arquivado_em is not null
         and (antigos or t.arquivado_em >= limite) and (gestor or lower(t.arquivado_por) = eu)
         and public.posso_ver_tarefa(t.responsavel, t.tipo)
      limit 1000
    ) i
  ), '[]'::json);
end $$;

-- 3) Restaurar da Lixeira -------------------------------------------------------------------------------------
-- Até 90 dias: quem excluiu ou o gestor. Depois disso: só fundador. A restauração em si usa as funções de arquivar
-- (desfazer = true), que conferem a permissão e gravam a auditoria; aqui fica um registro a mais dizendo que veio da Lixeira.
create or replace function public.hiadv_lixeira_restaurar(p_tipo text, p_id uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  esc uuid := public.meu_escritorio();
  eu text := lower(auth.jwt() ->> 'email');
  quando timestamptz; dono text; r json;
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if p_tipo = 'cliente' then select arquivado_em, arquivado_por into quando, dono from public.clientes where id = p_id and escritorio_id = esc;
  elsif p_tipo = 'caso' then select arquivado_em, arquivado_por into quando, dono from public.casos where id = p_id and escritorio_id = esc;
  elsif p_tipo = 'tarefa' then select arquivado_em, arquivado_por into quando, dono from public.tarefas where id = p_id and escritorio_id = esc;
  else return json_build_object('ok', false, 'erro', 'Tipo de item inválido.');
  end if;
  if quando is null then return json_build_object('ok', false, 'erro', 'Este item não está na Lixeira.'); end if;
  if quando < now() - interval '90 days' and not public.hiadv_sou_fundador() then
    return json_build_object('ok', false, 'erro', 'Passou dos 90 dias. Peça ao suporte do HiAdv para recuperar.');
  end if;
  if not public.hiadv_sou_gestor() and lower(coalesce(dono, '')) <> eu then
    return json_build_object('ok', false, 'erro', 'Só quem excluiu ou o gestor pode restaurar.');
  end if;
  if p_tipo = 'cliente' then r := public.hiadv_cliente_arquivar(p_id, true);
  elsif p_tipo = 'caso' then r := public.hiadv_caso_arquivar(p_id, true);
  else r := public.hiadv_tarefa_arquivar(p_id, true);
  end if;
  if coalesce((r ->> 'ok')::boolean, false) then
    insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, p_tipo, 'restaurou da lixeira', p_id::text, esc);
  end if;
  return r;
end $$;

-- 4) Auditoria visível (só gestor, só leitura) ------------------------------------------------------------------
-- Filtros: pessoa (e-mail), tipo, período (datas no fuso de São Paulo). Paginação: p_antes = "em" do último item já visto.
-- O alvo vira nome quando é cliente, caso ou tarefa do próprio escritório; nos demais aparece como foi gravado.
create or replace function public.hiadv_auditoria(p_quem text default null, p_tipo text default null, p_de date default null,
                                                  p_ate date default null, p_antes timestamptz default null, p_limite int default 50)
returns json language plpgsql stable security definer set search_path = public as $$
declare esc uuid := public.meu_escritorio(); lim int := least(greatest(coalesce(p_limite, 50), 1), 200);
begin
  if esc is null or not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if not public.hiadv_sou_gestor() then return json_build_object('ok', false, 'erro', 'A auditoria fica com o gestor do escritório.'); end if;
  return json_build_object('ok', true,
    'itens', coalesce((
      select json_agg(json_build_object(
               'em', a.em, 'quem', a.quem,
               'nome', coalesce((select nullif(e.nome, '') from public.equipe e where lower(e.email) = lower(a.quem) and e.escritorio_id = esc limit 1), a.quem),
               'tipo', a.tipo, 'acao', a.acao, 'alvo', a.alvo,
               'alvo_nome', case
                 when a.alvo !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then null
                 when a.tipo = 'cliente' then (select c.nome from public.clientes c where c.id = a.alvo::uuid and c.escritorio_id = esc)
                 when a.tipo = 'caso' then (select coalesce(cl.nome, 'Caso') from public.casos k left join public.clientes cl on cl.id = k.cliente_id where k.id = a.alvo::uuid and k.escritorio_id = esc)
                 when a.tipo = 'tarefa' then (select t.titulo from public.tarefas t where t.id = a.alvo::uuid and t.escritorio_id = esc)
               end) order by a.em desc)
        from (select * from public.auditoria a
               where a.escritorio_id = esc
                 and (p_quem is null or lower(a.quem) = lower(p_quem))
                 and (p_tipo is null or a.tipo = p_tipo)
                 and (p_de is null or a.em >= (p_de::timestamp at time zone 'America/Sao_Paulo'))
                 and (p_ate is null or a.em < ((p_ate + 1)::timestamp at time zone 'America/Sao_Paulo'))
                 and (p_antes is null or a.em < p_antes)
               order by a.em desc limit lim) a
    ), '[]'::json),
    'pessoas', coalesce((select json_agg(distinct lower(quem)) from public.auditoria where escritorio_id = esc and em >= now() - interval '1 year'), '[]'::json),
    'tipos', coalesce((select json_agg(distinct tipo) from public.auditoria where escritorio_id = esc and em >= now() - interval '1 year'), '[]'::json)
  );
end $$;

revoke all on function public.hiadv_lixeira(boolean), public.hiadv_lixeira_restaurar(text, uuid),
  public.hiadv_auditoria(text, text, date, date, timestamptz, int) from public, anon;
grant execute on function public.hiadv_lixeira(boolean), public.hiadv_lixeira_restaurar(text, uuid),
  public.hiadv_auditoria(text, text, date, date, timestamptz, int) to authenticated;

-- Conferência rápida (no SQL Editor, logado como ADM do escritório de teste):
--   select public.hiadv_lixeira();
--   select public.hiadv_auditoria(null, null, current_date - 7, current_date);
