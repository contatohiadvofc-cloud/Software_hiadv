-- HiAdv 81 (19/12/2026): cada escritório monta as etapas do próprio quadro.
-- Rodar primeiro no projeto de TESTE. Produção só com autorização dos gestores. Não apaga nada.
--
-- Antes: as etapas (fluxo_status) eram uma lista só, igual para todos os escritórios.
-- Agora o Gestor (master) de cada escritório, em Configurações > Etapas do quadro, pode:
--   renomear, mudar a ordem e ocultar qualquer etapa da área; criar etapas próprias (com "encerra o caso" e
--   "pede motivo") e excluir as próprias. Nada disso aparece para outro escritório.
--
-- Como fica guardado (sem mexer nos casos):
--   1) fluxo_status ganha escritorio_id: vazio = etapa padrão do HiAdv; preenchido = etapa criada por aquele escritório.
--      A chave (area, status) continua sendo a mesma que casos, perícias e audiências já usam.
--   2) escritorio_etapas guarda, por escritório, o nome que aparece, a ordem e se a etapa está oculta.
--      Renomear muda só o nome que aparece; casos.status e o histórico não mudam.
--   3) Uma guarda em casos impede que um caso vá para a etapa própria de outro escritório.
--   4) Leituras que listavam todas as etapas da área passam a ver só as do escritório:
--      caso_detalhe (lista do "Mudar de etapa", com nome e ordem do escritório), mp_inicio (etapa X de Y no Meu Processo),
--      hiadv_caso_criar__base e caso_mudar_via (o caso novo entra na primeira etapa visível da ordem do escritório),
--      caso_exigencia e automacoes_listar (quando existirem).
-- Ocultar e excluir ficam bloqueados enquanto houver caso na etapa. Toda mudança vai para a auditoria.

begin;

-- 1) Colunas e tabela -------------------------------------------------------------------------------
alter table public.fluxo_status add column if not exists escritorio_id uuid references public.escritorios(id) on delete cascade;
create index if not exists fluxo_status_escritorio_idx on public.fluxo_status (escritorio_id) where escritorio_id is not null;

create table if not exists public.escritorio_etapas (
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  area text not null,
  status text not null,
  nome text check (nome is null or char_length(btrim(nome)) between 2 and 40),
  ordem int not null,
  oculta boolean not null default false,
  atualizado_em timestamptz not null default now(),
  atualizado_por text,
  primary key (escritorio_id, area, status),
  foreign key (area, status) references public.fluxo_status (area, status) on delete cascade on update cascade
);
alter table public.escritorio_etapas enable row level security;
drop policy if exists escritorio_etapas_ler on public.escritorio_etapas;
create policy escritorio_etapas_ler on public.escritorio_etapas for select to authenticated using (escritorio_id = public.meu_escritorio());
revoke insert, update, delete on public.escritorio_etapas from anon, authenticated;
grant select on public.escritorio_etapas to authenticated;

-- Quem lê fluxo_status direto vê as padrão e as do próprio escritório, nunca as de outro.
drop policy if exists fluxo_status_le on public.fluxo_status;
create policy fluxo_status_le on public.fluxo_status for select using (public.is_equipe() and (escritorio_id is null or escritorio_id = public.meu_escritorio()));

-- 2) Leitura: as etapas de uma área como o escritório as vê -------------------------------------------
create or replace function public.hiadv_etapas_do_escritorio(p_esc uuid, p_area text)
returns table (status text, nome text, ordem int, final boolean, pede_motivo boolean, inicial boolean, propria boolean, oculta boolean)
language sql stable security definer set search_path to 'public' as $$
  select f.status, coalesce(nullif(btrim(ee.nome), ''), f.status),
         (row_number() over (order by coalesce(ee.ordem, f.ordem), f.ordem, f.status))::int,
         f.final, f.pede_motivo, f.inicial, f.escritorio_id is not null, coalesce(ee.oculta, false)
    from public.fluxo_status f
    left join public.escritorio_etapas ee on ee.escritorio_id = p_esc and ee.area = f.area and ee.status = f.status
   where f.area = p_area and (f.escritorio_id is null or f.escritorio_id = p_esc)
$$;

-- Meu Processo: "etapa X de Y" contando só as etapas abertas e visíveis do escritório.
create or replace function public.hiadv_etapas_abertas(p_esc uuid, p_area text) returns int
language sql stable security definer set search_path to 'public' as $$
  select count(*)::int from public.hiadv_etapas_do_escritorio(p_esc, p_area) e where not e.final and not e.oculta
$$;

create or replace function public.hiadv_etapa_posicao(p_esc uuid, p_area text, p_status text) returns int
language sql stable security definer set search_path to 'public' as $$
  select coalesce(
    (select x.n from (select e.status, (row_number() over (order by e.ordem))::int n
                        from public.hiadv_etapas_do_escritorio(p_esc, p_area) e where not e.final and not e.oculta) x where x.status = p_status),
    public.hiadv_etapas_abertas(p_esc, p_area) + 1)
$$;

-- Configurações > Etapas do quadro (e o quadro): as áreas ligadas do escritório, cada uma com as etapas na ordem dele.
create or replace function public.etapas_lista(p_area text default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio();
begin
  if not public.is_equipe() or esc is null then raise exception 'Sem acesso.'; end if;
  return jsonb_build_object(
    'gestor', public.meu_papel() in ('master', 'code'),
    'areas', coalesce((
      select jsonb_agg(jsonb_build_object('area', a.area, 'nome', a.nome, 'etapas', (
               select coalesce(jsonb_agg(jsonb_build_object('status', e.status, 'nome', e.nome, 'ordem', e.ordem, 'final', e.final,
                        'pede_motivo', e.pede_motivo, 'inicial', e.inicial, 'propria', e.propria, 'oculta', e.oculta,
                        'casos', (select count(*) from public.casos c where c.escritorio_id = esc and c.via = a.area and c.status = e.status and c.arquivado_em is null),
                        'arquivados', (select count(*) from public.casos c where c.escritorio_id = esc and c.via = a.area and c.status = e.status and c.arquivado_em is not null))
                      order by e.ordem), '[]'::jsonb)
                 from public.hiadv_etapas_do_escritorio(esc, a.area) e))
             order by a.ordem, a.nome)
        from public.escritorio_areas a
       where a.escritorio_id = esc and (p_area is null and a.ativa or a.area = p_area)), '[]'::jsonb));
end $$;

-- 3) Escrita (só o Gestor) ------------------------------------------------------------------------------
create or replace function public.hiadv_etapas_gestor() returns uuid
language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio();
begin
  if esc is null or public.meu_papel() is null or public.meu_papel() not in ('master', 'code') then
    raise exception 'Só o Gestor muda as etapas do quadro.';
  end if;
  return esc;
end $$;

create or replace function public.hiadv_etapas_area_valida(p_area text) returns void
language plpgsql as $$
begin
  if p_area is null or p_area not in ('administrativo', 'judicial', 'trabalhista', 'civel', 'bancario', 'penal', 'extrajudicial') then
    raise exception 'Esta área não tem quadro editável.';
  end if;
end $$;

-- Grava a ordem atual de todas as etapas da área para o escritório (a primeira mudança "congela" a lista padrão).
create or replace function public.hiadv_etapas_materializar(p_esc uuid, p_area text, p_quem text) returns void
language sql security definer set search_path to 'public' as $$
  insert into public.escritorio_etapas (escritorio_id, area, status, ordem, atualizado_por)
  select p_esc, p_area, e.status, e.ordem * 10, p_quem from public.hiadv_etapas_do_escritorio(p_esc, p_area) e
  on conflict (escritorio_id, area, status) do nothing;
  update public.escritorio_etapas ee set ordem = x.ordem * 10
    from public.hiadv_etapas_do_escritorio(p_esc, p_area) x
   where ee.escritorio_id = p_esc and ee.area = p_area and ee.status = x.status and ee.ordem is distinct from x.ordem * 10;
$$;

-- Cria (sem status) ou altera (com status) uma etapa. p: {area, status?, nome, final?, pede_motivo?}
create or replace function public.etapa_salvar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare
  esc uuid := public.hiadv_etapas_gestor();
  quem text := lower(auth.jwt() ->> 'email');
  v_area text := p ->> 'area';
  v_status text := nullif(p ->> 'status', '');
  v_nome text := btrim(regexp_replace(coalesce(p ->> 'nome', ''), '\s+', ' ', 'g'));
  v_final boolean := coalesce((p ->> 'final')::boolean, false);
  v_motivo boolean := coalesce((p ->> 'pede_motivo')::boolean, false);
  atual record;
  chave text;
  depois int;
  n int := 0;
begin
  perform public.hiadv_etapas_area_valida(v_area);
  if char_length(v_nome) < 2 or char_length(v_nome) > 40 then raise exception 'O nome da etapa tem de 2 a 40 letras.'; end if;
  if exists (select 1 from public.hiadv_etapas_do_escritorio(esc, v_area) e
              where lower(e.nome) = lower(v_nome) and e.status is distinct from v_status) then
    raise exception 'Já existe uma etapa com esse nome nesta área.';
  end if;
  perform public.hiadv_etapas_materializar(esc, v_area, quem);

  if v_status is null then
    -- Nova etapa do escritório. A chave é o próprio nome; se outro escritório (ou o padrão) já usa, ganha um final curto.
    chave := lower(v_nome);
    while exists (select 1 from public.fluxo_status f where f.area = v_area and f.status = chave) loop
      n := n + 1;
      if n > 20 then raise exception 'Não foi possível criar a etapa. Tente outro nome.'; end if;
      chave := lower(v_nome) || ' · ' || substr(md5(esc::text || clock_timestamp()::text || n), 1, 4);
    end loop;
    insert into public.fluxo_status (area, status, ordem, final, pede_motivo, inicial, escritorio_id)
    values (v_area, chave, 1000 + (select count(*) from public.fluxo_status where area = v_area), v_final, v_motivo, false, esc);
    -- Entra logo depois da última etapa aberta (se for de encerramento, depois de todas).
    select coalesce(max(ee.ordem), 0) into depois from public.escritorio_etapas ee join public.fluxo_status f on f.area = ee.area and f.status = ee.status
     where ee.escritorio_id = esc and ee.area = v_area and (v_final or not f.final);
    update public.escritorio_etapas set ordem = ordem + 10 where escritorio_id = esc and area = v_area and ordem > depois;
    insert into public.escritorio_etapas (escritorio_id, area, status, nome, ordem, atualizado_por)
    values (esc, v_area, chave, v_nome, depois + 5, quem);
    perform public.hiadv_etapas_materializar(esc, v_area, quem);
    insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (quem, 'escritorio', 'criou etapa', v_area || ': ' || v_nome, esc);
    return jsonb_build_object('ok', true, 'status', chave);
  end if;

  select * into atual from public.hiadv_etapas_do_escritorio(esc, v_area) e where e.status = v_status;
  if atual.status is null then raise exception 'Etapa não encontrada.'; end if;
  update public.escritorio_etapas set nome = case when v_nome = v_status then null else v_nome end, atualizado_em = now(), atualizado_por = quem
   where escritorio_id = esc and area = v_area and status = v_status;
  if atual.propria then
    update public.fluxo_status set final = v_final, pede_motivo = v_motivo where area = v_area and status = v_status and escritorio_id = esc;
  end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (quem, 'escritorio', 'alterou etapa', v_area || ': ' || atual.nome || case when atual.nome <> v_nome then ' → ' || v_nome else '' end, esc);
  return jsonb_build_object('ok', true, 'status', v_status);
end $$;

-- Nova ordem: a lista completa das chaves da área, na ordem desejada.
create or replace function public.etapas_ordenar(p_area text, p_ordem text[]) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.hiadv_etapas_gestor(); quem text := lower(auth.jwt() ->> 'email');
begin
  perform public.hiadv_etapas_area_valida(p_area);
  if (select array_agg(e.status order by e.status) from public.hiadv_etapas_do_escritorio(esc, p_area) e)
     is distinct from (select array_agg(x order by x) from unnest(p_ordem) x) then
    raise exception 'A lista mudou enquanto você editava. Abra de novo e tente outra vez.';
  end if;
  perform public.hiadv_etapas_materializar(esc, p_area, quem);
  update public.escritorio_etapas ee set ordem = x.i * 10, atualizado_em = now(), atualizado_por = quem
    from unnest(p_ordem) with ordinality x(status, i)
   where ee.escritorio_id = esc and ee.area = p_area and ee.status = x.status;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (quem, 'escritorio', 'reordenou etapas', p_area, esc);
  return jsonb_build_object('ok', true);
end $$;

-- Ocultar some com a etapa do quadro e do "Mudar de etapa". Só sem casos abertos nela, e sempre fica ao menos uma etapa aberta.
create or replace function public.etapa_ocultar(p_area text, p_status text, p_oculta boolean) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.hiadv_etapas_gestor(); quem text := lower(auth.jwt() ->> 'email'); e record;
begin
  perform public.hiadv_etapas_area_valida(p_area);
  select * into e from public.hiadv_etapas_do_escritorio(esc, p_area) x where x.status = p_status;
  if e.status is null then raise exception 'Etapa não encontrada.'; end if;
  if p_oculta then
    if exists (select 1 from public.casos c where c.escritorio_id = esc and c.via = p_area and c.status = p_status and c.arquivado_em is null) then
      raise exception 'Ainda há casos nesta etapa. Mova os casos antes de ocultar.';
    end if;
    if not e.final and not exists (select 1 from public.hiadv_etapas_do_escritorio(esc, p_area) x where not x.final and not x.oculta and x.status <> p_status) then
      raise exception 'A área precisa de ao menos uma etapa aberta.';
    end if;
  end if;
  perform public.hiadv_etapas_materializar(esc, p_area, quem);
  update public.escritorio_etapas set oculta = coalesce(p_oculta, false), atualizado_em = now(), atualizado_por = quem
   where escritorio_id = esc and area = p_area and status = p_status;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (quem, 'escritorio', case when p_oculta then 'ocultou etapa' else 'mostrou etapa' end, p_area || ': ' || e.nome, esc);
  return jsonb_build_object('ok', true);
end $$;

-- Excluir: só etapa criada pelo escritório e sem nenhum caso (nem arquivado). As padrão só se ocultam.
create or replace function public.etapa_excluir(p_area text, p_status text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.hiadv_etapas_gestor(); quem text := lower(auth.jwt() ->> 'email'); e record;
begin
  perform public.hiadv_etapas_area_valida(p_area);
  select * into e from public.hiadv_etapas_do_escritorio(esc, p_area) x where x.status = p_status;
  if e.status is null then raise exception 'Etapa não encontrada.'; end if;
  if not e.propria then raise exception 'As etapas padrão não se excluem; dá para ocultar.'; end if;
  if exists (select 1 from public.casos c where c.via = p_area and c.status = p_status) then
    raise exception 'Há casos (abertos ou arquivados) nesta etapa. Mova os casos antes de excluir.';
  end if;
  if not e.final and not exists (select 1 from public.hiadv_etapas_do_escritorio(esc, p_area) x where not x.final and not x.oculta and x.status <> p_status) then
    raise exception 'A área precisa de ao menos uma etapa aberta.';
  end if;
  delete from public.fluxo_status where area = p_area and status = p_status and escritorio_id = esc;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (quem, 'escritorio', 'excluiu etapa', p_area || ': ' || e.nome, esc);
  return jsonb_build_object('ok', true);
end $$;

-- 4) Guarda: caso só vai para etapa padrão ou do próprio escritório ------------------------------------
create or replace function public.hiadv_etapa_guarda() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if exists (select 1 from public.fluxo_status f where f.area = new.via and f.status = new.status
              and f.escritorio_id is not null and f.escritorio_id is distinct from new.escritorio_id) then
    raise exception 'Esta etapa não é do seu escritório.';
  end if;
  return new;
end $$;
drop trigger if exists hiadv_etapa_guarda on public.casos;
create trigger hiadv_etapa_guarda before insert or update of status, via, escritorio_id on public.casos
  for each row execute function public.hiadv_etapa_guarda();

-- 5) Leituras que listavam todas as etapas da área -------------------------------------------------------
-- Troca um trecho no texto atual da função (o mesmo do banco) e recria. Se a marca já está lá, não faz nada
-- (rodar duas vezes é seguro). Obrigatória e sem o trecho: para tudo, sem gravar nada.
create or replace function pg_temp.hiadv81_trocar(p_funcao text, p_marca text, p_de text, p_para text, p_obrigatoria boolean) returns void
language plpgsql as $$
declare r record; d text; nd text; achou boolean := false;
begin
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = p_funcao loop
    d := pg_get_functiondef(r.oid);
    if position(p_marca in d) > 0 then achou := true; continue; end if;
    nd := regexp_replace(d, p_de, p_para);
    if nd <> d then execute nd; achou := true; end if;
  end loop;
  if not achou and p_obrigatoria then raise exception 'hiadv81: não achei o trecho esperado em %. Nada foi gravado.', p_funcao; end if;
  if not achou then raise notice 'hiadv81: % não existe ou já é diferente; segue sem mudar.', p_funcao; end if;
end $$;

-- Ficha do caso: só as etapas do escritório, na ordem dele, com o nome que ele deu.
select pg_temp.hiadv81_trocar('caso_detalhe', 'escritorio_etapas',
  '''inicial'',\s*s\.inicial\)\s*order\s+by\s+s\.ordem\)\s*from\s+public\.fluxo_status\s+s\s+join\s+public\.casos\s+c\s+on\s+c\.id\s*=\s*p_caso\s+and\s+s\.area\s*=\s*c\.via\)',
  '''inicial'', s.inicial, ''nome'', coalesce(nullif(btrim(ee.nome), ''''), s.status), ''oculta'', coalesce(ee.oculta, false)) order by coalesce(ee.ordem, s.ordem), s.ordem) from public.fluxo_status s join public.casos c on c.id = p_caso and s.area = c.via and (s.escritorio_id is null or s.escritorio_id = c.escritorio_id) left join public.escritorio_etapas ee on ee.escritorio_id = c.escritorio_id and ee.area = s.area and ee.status = s.status)',
  true);

-- Meu Processo: etapa X de Y do escritório.
select pg_temp.hiadv81_trocar('mp_inicio', 'hiadv_etapa_posicao',
  '''etapa'',\s*f\.ordem,\s*''etapas'',\s*\(select\s+count\(\*\)\s+from\s+public\.fluxo_status\s+z\s+where\s+z\.area\s*=\s*k\.via\s+and\s+not\s+z\.final\)',
  '''etapa'', public.hiadv_etapa_posicao(k.escritorio_id, k.via, k.status), ''etapas'', public.hiadv_etapas_abertas(k.escritorio_id, k.via)',
  true);

-- Caso novo e troca de via: a primeira etapa visível na ordem do escritório.
select pg_temp.hiadv81_trocar('hiadv_caso_criar__base', 'hiadv_etapas_do_escritorio',
  'select\s+f\.status\s+into\s+inicio\s+from\s+public\.fluxo_status\s+f\s+where\s+f\.area\s*=\s*p_area\s+order\s+by\s+\(not\s+f\.inicial\),\s*f\.ordem\s+limit\s+1',
  'select e.status into inicio from public.hiadv_etapas_do_escritorio(esc, p_area) e where not e.oculta and not e.final order by e.ordem limit 1',
  true);
select pg_temp.hiadv81_trocar('caso_mudar_via', 'hiadv_etapas_do_escritorio',
  'select\s+f\.status\s+into\s+inicio\s+from\s+public\.fluxo_status\s+f\s+where\s+f\.area\s*=\s*p_via\s+order\s+by\s+\(not\s+f\.inicial\),\s*f\.ordem\s+limit\s+1',
  'select e.status into inicio from public.hiadv_etapas_do_escritorio(c.escritorio_id, p_via) e where not e.oculta and not e.final order by e.ordem limit 1',
  true);

-- Exigência do INSS e galeria de automações: não olhar etapas de outro escritório.
select pg_temp.hiadv81_trocar('caso_exigencia', 'escritorio_id = c.escritorio_id',
  'from\s+public\.fluxo_status\s+where\s+area\s*=\s*c\.via\s+and\s+not\s+final\s+and\s+status\s+ilike\s+''%exig%''',
  'from public.fluxo_status where area = c.via and not final and status ilike ''%exig%'' and (escritorio_id is null or escritorio_id = c.escritorio_id)',
  false);
select pg_temp.hiadv81_trocar('automacoes_listar', 's.escritorio_id = v_esc',
  '(json_agg\(distinct\s+s\.status\)\s+from\s+public\.fluxo_status\s+s\s+join\s+public\.escritorio_areas\s+a\s+on\s+a\.area\s*=\s*s\.area\s+and\s+a\.escritorio_id\s*=\s*v_esc\s+and\s+a\.ativa)\)',
  '\1 where (s.escritorio_id is null or s.escritorio_id = v_esc))',
  false);

-- 6) Permissões ------------------------------------------------------------------------------------------
revoke all on function public.hiadv_etapas_do_escritorio(uuid, text), public.hiadv_etapas_abertas(uuid, text), public.hiadv_etapa_posicao(uuid, text, text),
  public.hiadv_etapas_gestor(), public.hiadv_etapas_area_valida(text), public.hiadv_etapas_materializar(uuid, text, text), public.hiadv_etapa_guarda()
  from public, anon, authenticated;
revoke all on function public.etapas_lista(text), public.etapa_salvar(jsonb), public.etapas_ordenar(text, text[]),
  public.etapa_ocultar(text, text, boolean), public.etapa_excluir(text, text) from public, anon;
grant execute on function public.etapas_lista(text), public.etapa_salvar(jsonb), public.etapas_ordenar(text, text[]),
  public.etapa_ocultar(text, text, boolean), public.etapa_excluir(text, text) to authenticated;

commit;

-- Conferência depois de rodar (só leitura):
-- select escritorio_id is not null propria, count(*) from public.fluxo_status group by 1;   -- antes de criar etapas: só padrão
-- select public.etapas_lista();                                                             -- logado como alguém do escritório
-- select proname, position('escritorio_etapas' in pg_get_functiondef(oid)) > 0 from pg_proc where proname = 'caso_detalhe';
