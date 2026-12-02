-- HiAdv 42 (01/12/2026): Redatora de verdade, encaminhamento para protocolo com dupla confirmação e Central reforçada.
-- Redatora: quando o caso chega numa etapa escolhida com dados e checklist completos, a IA própria do escritório
-- monta o rascunho a partir do MODELO e das TESES da Biblioteca do escritório. O rascunho só vai para revisão.
-- Protocolo: depois de aprovado, o advogado confirma duas vezes e o HiAdv envia a peça, assinada (HMAC), para a
-- automação de protocolo que o próprio escritório conectou (Make, Zapier, Legal Mail via automação). Sem conector,
-- a peça fica pronta para protocolo manual. Depende do hiadv41. Aplicar primeiro no TESTE.
begin;

-- 1) Recursos novos: a Redatora usa a IA própria (Pleno em diante); o protocolo automático é do Sênior.
insert into public.plano_recursos (plano, recurso)
select p, r from (values ('premium', 'redatora'), ('senior', 'redatora'), ('supremo', 'redatora'), ('senior', 'protocolo'), ('supremo', 'protocolo')) v(p, r)
where not exists (select 1 from public.plano_recursos x where x.plano = v.p and x.recurso = v.r);

-- 2) Configuração do ambiente (endereço das funções do servidor, para a Redatora começar sozinha).
create table if not exists public.hiadv_ambiente (chave text primary key, valor text not null);
alter table public.hiadv_ambiente enable row level security;
-- Depois de aplicar, em cada projeto:
--   insert into public.hiadv_ambiente values ('funcoes_url', 'https://<projeto>.supabase.co/functions/v1') on conflict (chave) do update set valor = excluded.valor;

-- 3) Mensagem certa quando a Central pausou o recurso (antes dizia "faz parte do plano …").
create or replace function public.hiadv_aviso(p_recurso text, p_padrao text)
returns text language sql stable security definer set search_path to 'public' as $$
  select case when exists (select 1 from public.escritorio_ajustes a where a.escritorio_id = public.meu_escritorio() and a.recurso = p_recurso
                            and a.valor = 'bloqueado' and (a.valido_ate is null or a.valido_ate >= current_date))
              then 'Este recurso foi pausado pela administração do HiAdv. Fale com o suporte.' else p_padrao end
$$;
grant execute on function public.hiadv_aviso(text, text) to authenticated;

do $$
declare f record; def text; novo text;
  trocas text[][] := array[
    array['''O WhatsApp vinculado faz parte do plano Pleno.''', 'public.hiadv_aviso(''whatsapp'', ''O WhatsApp vinculado faz parte do plano Pleno.'')'],
    array['''A captação unificada faz parte do plano Sênior.''', 'public.hiadv_aviso(''captacao'', ''A captação unificada faz parte do plano Sênior.'')'],
    array['''O chatbot faz parte do plano Sênior.''', 'public.hiadv_aviso(''chatbot'', ''O chatbot faz parte do plano Sênior.'')']];
  i int;
begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace
            and p.proname in ('conector_salvar', 'conector_webhook_gerar', 'hiadv_chatbot_salvar', 'hiadv_chatbot_ativar', 'hiadv_whatsapp_responder_preparar') loop
    def := pg_get_functiondef(f.oid); novo := def;
    for i in 1 .. array_length(trocas, 1) loop novo := replace(novo, trocas[i][1], trocas[i][2]); end loop;
    if novo <> def then execute novo; end if;
  end loop;
end $$;

-- 4) Central: limites reais (teste: 1 gestor, 3 acessos, 60 processos) e uso de processos.
create or replace function public.hiadv_central_escritorios()
returns json language plpgsql stable security definer set search_path to 'public' as $function$
begin
  if not public.hiadv_sou_code() then raise exception 'Só o papel Code abre a Central.' using errcode = 'P0403'; end if;
  return coalesce((select json_agg(json_build_object(
      'id', e.id, 'nome', e.nome, 'cidade', e.cidade, 'ativo', e.ativo, 'oabs_master', e.oabs_master,
      'plano', a.plano, 'situacao', a.situacao, 'fundador', coalesce(a.fundador, false), 'teste_ate', a.teste_ate, 'pago_ate', a.pago_ate, 'obs', a.obs,
      'preco', p.preco, 'saude', public.hiadv_central_saude(e.id),
      'ultimo_acesso', (select max(em) from public.auditoria u where u.escritorio_id = e.id),
      'master_nome', (select q.nome from public.equipe q where q.escritorio_id = e.id and q.papel = 'master' order by q.criado_em limit 1),
      'casos', (select count(*) from public.casos c where c.escritorio_id = e.id),
      'limites', json_build_object(
        'masters', coalesce((public.hiadv_limites(e.id) ->> 'gestores')::int, a.masters, p.masters),
        'colaboradores', coalesce((public.hiadv_limites(e.id) ->> 'total')::int - (public.hiadv_limites(e.id) ->> 'gestores')::int, a.colaboradores, p.colaboradores),
        'oabs', coalesce(a.oabs, p.oabs), 'ia_mensal', coalesce(a.ia_mensal, p.ia_mensal),
        'processos', (public.hiadv_limites(e.id) ->> 'processos')::int),
      'uso', json_build_object(
        'masters', (select count(*) from public.equipe q where q.escritorio_id = e.id and q.papel = 'master'),
        'colaboradores', (select count(*) from public.equipe q where q.escritorio_id = e.id and coalesce(q.papel, 'colaborador') not in ('master', 'code')),
        'oabs', coalesce(array_length(e.oabs_master, 1), 0),
        'ia_mes', (select count(*) from public.ia_uso u where u.escritorio_id = e.id and u.criado_em >= date_trunc('month', now())),
        'processos', (select count(*) from public.processos x where x.escritorio_id = e.id),
        'minutas_mes', (select count(*) from public.minutas m where m.escritorio_id = e.id and m.criado_em >= date_trunc('month', now()))),
      'ajustes', (select count(*) from public.escritorio_ajustes j where j.escritorio_id = e.id)
    ) order by e.nome) from public.escritorios e
      left join public.escritorio_assinatura a on a.escritorio_id = e.id
      left join public.planos p on p.id = a.plano), '[]'::json);
end $function$;

-- 5) Peças geradas (minutas) e a fila da Redatora.
create table if not exists public.minutas (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  caso_id uuid not null references public.casos(id) on delete cascade,
  modelo_id uuid references public.biblioteca(id) on delete set null,
  titulo text not null,
  texto text not null check (length(texto) <= 60000),
  faltas text[] not null default '{}',
  status text not null default 'rascunho' check (status in ('rascunho', 'aprovada', 'enviando', 'enviada', 'protocolada', 'erro_envio', 'descartada')),
  aprovado_por text, aprovado_em timestamptz,
  protocolo_numero text, protocolo_em timestamptz, protocolo_por text, protocolo_msg text,
  editado_por text, criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now()
);
create index if not exists minutas_esc on public.minutas (escritorio_id, status, criado_em desc);
create index if not exists minutas_caso on public.minutas (caso_id);
alter table public.minutas enable row level security;
drop policy if exists minutas_ler on public.minutas;
create policy minutas_ler on public.minutas for select to authenticated
  using (escritorio_id = public.meu_escritorio() and public.is_equipe() and public.hiadv_pode('casos', 'ver'));

create table if not exists public.redatora_fila (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  caso_id uuid not null references public.casos(id) on delete cascade,
  etapa text not null,
  token_hash text not null unique,
  status text not null default 'pendente' check (status in ('pendente', 'gerando', 'ok', 'erro')),
  erro text, pedido_por text,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now()
);
create unique index if not exists redatora_fila_um on public.redatora_fila (caso_id, etapa) where status in ('pendente', 'gerando', 'ok');
alter table public.redatora_fila enable row level security;

-- O que impede a Redatora de rodar neste caso agora (null = pode).
create or replace function public.hiadv_redatora_bloqueio(p_caso uuid)
returns text language plpgsql stable security definer set search_path to 'public' as $$
declare c public.casos; a record; faltas text[];
begin
  select * into c from public.casos where id = p_caso;
  if c.id is null then return 'Caso não encontrado.'; end if;
  if not public.hiadv_pode_escritorio(c.escritorio_id, 'redatora') then return 'A Redatora faz parte do plano Pleno em diante.'; end if;
  select e.ativo, e.etapas, e.modelo_id, coalesce(e.parametros ->> 'modo', 'basico') modo into a
    from public.escritorio_agentes e where e.escritorio_id = c.escritorio_id and e.agente = 'redatora';
  if a is null or not a.ativo or a.modo <> 'completo' then return 'Ligue a Redatora em Configurações > Agentes.'; end if;
  if a.modelo_id is null then return 'Escolha o modelo de peça da Redatora.'; end if;
  if not exists (select 1 from public.escritorio_conectores x where x.escritorio_id = c.escritorio_id and x.conector like 'ia\_%' and x.ativo) then
    return 'Conecte a IA própria do escritório em Integrações.'; end if;
  faltas := public.caso_pendencias_dados(p_caso);
  if coalesce(array_length(faltas, 1), 0) > 0 then return 'Ainda falta: ' || array_to_string(faltas, '; ') || '.'; end if;
  return null;
end $$;

-- Cria o pedido na fila e devolve o token de uso único (o servidor só guarda o hash).
create or replace function public.hiadv_redatora_enfileirar(p_caso uuid, p_quem text)
returns text language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare c public.casos; v_tok text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  select * into c from public.casos where id = p_caso;
  delete from public.redatora_fila where caso_id = p_caso and etapa = c.status and status = 'erro';
  insert into public.redatora_fila (escritorio_id, caso_id, etapa, token_hash, pedido_por)
  values (c.escritorio_id, p_caso, c.status, encode(extensions.digest(v_tok, 'sha256'), 'hex'), p_quem)
  on conflict do nothing;
  if not found then return null; end if;
  return v_tok;
end $$;
revoke all on function public.hiadv_redatora_enfileirar(uuid, text) from public, anon, authenticated;

-- Gatilho: dados e checklist completos numa etapa da Redatora -> pede o rascunho sozinho (uma vez por etapa).
create or replace function public.hiadv_redatora_gatilho()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_tok text; v_url text; v_etapas text[];
begin
  if new.status is not distinct from old.status and new.gate is not distinct from old.gate and new.relato is not distinct from old.relato
     and new.campos is not distinct from old.campos then return new; end if;
  select e.etapas into v_etapas from public.escritorio_agentes e where e.escritorio_id = new.escritorio_id and e.agente = 'redatora' and e.ativo;
  if v_etapas is null or not (new.status = any (v_etapas)) then return new; end if;
  if public.hiadv_redatora_bloqueio(new.id) is not null then return new; end if;
  v_tok := public.hiadv_redatora_enfileirar(new.id, 'automático');
  if v_tok is null then return new; end if;
  select valor into v_url from public.hiadv_ambiente where chave = 'funcoes_url';
  if v_url is not null then
    begin perform net.http_post(url := v_url || '/conectores', body := jsonb_build_object('redatora', v_tok), headers := '{"Content-Type":"application/json"}'::jsonb);
    exception when others then null; end;
  end if;
  begin perform public.caso_log(new.id, 'agente', 'Redatora', new.status, 'Dados e checklist completos: pediu o rascunho da peça.'); exception when others then null; end;
  return new;
exception when others then return new; -- nunca trava a edição do caso
end $$;
drop trigger if exists hiadv_redatora_gatilho on public.casos;
create trigger hiadv_redatora_gatilho after update on public.casos for each row execute function public.hiadv_redatora_gatilho();

-- Pedido manual ("Gerar peça agora"), com o login de quem pede.
create or replace function public.hiadv_redatora_pedir(p_caso uuid)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_b text; v_tok text;
begin
  if not public.is_equipe() or not public.hiadv_pode('casos', 'editar') then return json_build_object('ok', false, 'erro', 'Sem acesso para editar casos.'); end if;
  if not exists (select 1 from public.casos where id = p_caso and escritorio_id = public.meu_escritorio()) then return json_build_object('ok', false, 'erro', 'Caso não encontrado.'); end if;
  v_b := public.hiadv_redatora_bloqueio(p_caso);
  if v_b is not null then return json_build_object('ok', false, 'erro', public.hiadv_aviso('redatora', v_b)); end if;
  update public.redatora_fila set status = 'erro', erro = 'refeito a pedido' where caso_id = p_caso and status in ('ok', 'pendente')
    and etapa = (select status from public.casos where id = p_caso);
  v_tok := public.hiadv_redatora_enfileirar(p_caso, lower(auth.jwt() ->> 'email'));
  if v_tok is null then return json_build_object('ok', false, 'erro', 'A peça deste caso já está sendo gerada.'); end if;
  return json_build_object('ok', true, 'token', v_tok);
end $$;
grant execute on function public.hiadv_redatora_pedir(uuid) to authenticated;

-- Para a função do servidor: tudo o que a IA precisa, só do escritório do caso.
create or replace function public.conector_redatora_contexto(p_token text)
returns json language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare q public.redatora_fila; c public.casos; a record; v_ia text;
begin
  select * into q from public.redatora_fila where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') and status = 'pendente';
  if q.id is null then return null; end if;
  update public.redatora_fila set status = 'gerando', atualizado_em = now() where id = q.id;
  select * into c from public.casos where id = q.caso_id;
  select e.modelo_id, e.parametros into a from public.escritorio_agentes e where e.escritorio_id = q.escritorio_id and e.agente = 'redatora';
  select conector into v_ia from public.escritorio_conectores where escritorio_id = q.escritorio_id and conector like 'ia\_%' and ativo limit 1;
  return json_build_object(
    'fila', q.id, 'escritorio', q.escritorio_id, 'caso', c.id, 'ia', v_ia,
    'modelo', (select json_build_object('id', b.id, 'titulo', b.titulo, 'conteudo', b.conteudo) from public.biblioteca b where b.id = a.modelo_id and b.escritorio_id = q.escritorio_id and b.ativo),
    'teses', coalesce((select json_agg(json_build_object('tipo', b.tipo, 'titulo', b.titulo, 'conteudo', left(coalesce(b.conteudo, ''), 3000), 'link', b.link))
               from (select * from public.biblioteca b where b.escritorio_id = q.escritorio_id and b.ativo and b.tipo in ('tese', 'jurisprudencia', 'referencia')
                     and (b.area is null or b.area = c.via) order by b.atualizado_em desc nulls last limit 12) b), '[]'::json),
    'escritorio_dados', (select json_build_object('nome', e.nome, 'cidade', e.cidade, 'oabs', e.oabs_master) from public.escritorios e where e.id = q.escritorio_id),
    'cliente', (select json_build_object('nome', cl.nome, 'cpf', cl.cpf, 'dados', coalesce(cl.dados, '{}'::jsonb)) from public.clientes cl where cl.id = c.cliente_id),
    'caso_dados', json_build_object('area', c.via, 'produto', c.produto, 'etapa', c.status, 'relato', c.relato, 'campos', coalesce(c.campos, '{}'::jsonb),
      'data_fato', c.data_acidente, 'profissao_epoca', c.profissao_epoca, 'sequela', c.sequela, 'nb', c.nb, 'protocolo_adm', c.protocolo_adm, 'uf', c.uf,
      'checklist', coalesce((select json_agg(gp.rotulo order by gp.ordem) from public.gates_produto gp where gp.produto = c.produto and gp.ativo and (c.gate ->> gp.item) is not null), '[]'::json)),
    'processo', (select json_build_object('numero', p.numero_cnj) from public.processos p where p.id = c.processo_id),
    'documentos', coalesce((select json_agg(d.nome_original) from (select nome_original from public.documentos where cliente_id = c.cliente_id order by criado_em desc limit 40) d), '[]'::json));
exception when undefined_table or undefined_column then
  return json_build_object('fila', q.id, 'escritorio', q.escritorio_id, 'caso', c.id, 'ia', v_ia,
    'modelo', (select json_build_object('id', b.id, 'titulo', b.titulo, 'conteudo', b.conteudo) from public.biblioteca b where b.id = a.modelo_id),
    'teses', '[]'::json, 'cliente', (select json_build_object('nome', cl.nome) from public.clientes cl where cl.id = c.cliente_id),
    'caso_dados', json_build_object('area', c.via, 'produto', c.produto, 'relato', c.relato, 'campos', c.campos));
end $$;
revoke all on function public.conector_redatora_contexto(text) from public, anon, authenticated;
grant execute on function public.conector_redatora_contexto(text) to service_role;

create or replace function public.conector_redatora_gravar(p_fila uuid, p_texto text, p_erro text, p_entrada int default 0, p_saida int default 0)
returns json language plpgsql security definer set search_path to 'public' as $$
declare q public.redatora_fila; c public.casos; v_id uuid; v_faltas text[]; v_titulo text; v_cli text;
begin
  select * into q from public.redatora_fila where id = p_fila and status = 'gerando';
  if q.id is null then return json_build_object('ok', false); end if;
  if p_erro is not null or coalesce(btrim(p_texto), '') = '' then
    update public.redatora_fila set status = 'erro', erro = left(coalesce(p_erro, 'texto vazio'), 300), atualizado_em = now() where id = q.id;
    begin perform public.caso_log(q.caso_id, 'agente', 'erro', q.etapa, left('Redatora não concluiu: ' || coalesce(p_erro, 'texto vazio'), 600)); exception when others then null; end;
    return json_build_object('ok', false);
  end if;
  select * into c from public.casos where id = q.caso_id;
  select nome into v_cli from public.clientes where id = c.cliente_id;
  select coalesce(array_agg(distinct m[1]), '{}') into v_faltas from regexp_matches(p_texto, '\[completar:\s*([^\]]{1,160})\]', 'gi') m;
  select left(coalesce(b.titulo, 'Peça') || ' · ' || coalesce(v_cli, 'cliente'), 200) into v_titulo
    from public.escritorio_agentes e left join public.biblioteca b on b.id = e.modelo_id where e.escritorio_id = q.escritorio_id and e.agente = 'redatora';
  insert into public.minutas (escritorio_id, caso_id, modelo_id, titulo, texto, faltas)
  values (q.escritorio_id, q.caso_id, (select modelo_id from public.escritorio_agentes where escritorio_id = q.escritorio_id and agente = 'redatora'),
          coalesce(v_titulo, 'Peça'), left(p_texto, 60000), v_faltas)
  returning id into v_id;
  update public.redatora_fila set status = 'ok', atualizado_em = now() where id = q.id;
  insert into public.tarefas (tipo, titulo, detalhe, processo_id, cliente_id, responsavel, prazo, origem, chave, escritorio_id)
  values ('outro', left('Revisar peça: ' || coalesce(v_cli, 'cliente'), 160),
          left('A Redatora preparou o rascunho "' || coalesce(v_titulo, 'Peça') || '". Revise em Peças.' ||
               case when coalesce(array_length(v_faltas, 1), 0) > 0 then E'\nCompletar: ' || array_to_string(v_faltas, '; ') else '' end, 2000),
          c.processo_id, c.cliente_id, c.responsavel_proximo, (now() at time zone 'America/Sao_Paulo')::date, 'auto', 'minuta:' || v_id::text, q.escritorio_id)
  on conflict (chave) do nothing;
  begin perform public.caso_log(q.caso_id, 'agente', 'Redatora', q.etapa, 'Rascunho da peça pronto para revisão.'); exception when others then null; end;
  begin insert into public.ia_uso (escritorio_id, email, acao, tokens_entrada, tokens_saida) values (q.escritorio_id, 'redatora', 'redatora', p_entrada, p_saida); exception when others then null; end;
  return json_build_object('ok', true, 'minuta', v_id);
end $$;
revoke all on function public.conector_redatora_gravar(uuid, text, text, int, int) from public, anon, authenticated;
grant execute on function public.conector_redatora_gravar(uuid, text, text, int, int) to service_role;

-- 6) Revisão da peça pela equipe.
create or replace function public.hiadv_minutas(p_caso uuid default null)
returns json language sql stable security definer set search_path to 'public' as $$
  select coalesce(json_agg(json_build_object('id', m.id, 'caso', m.caso_id, 'cliente', cl.nome, 'titulo', m.titulo, 'texto', m.texto, 'faltas', m.faltas,
           'status', m.status, 'criado_em', m.criado_em, 'aprovado_por', m.aprovado_por, 'aprovado_em', m.aprovado_em,
           'protocolo_numero', m.protocolo_numero, 'protocolo_em', m.protocolo_em, 'protocolo_msg', m.protocolo_msg) order by m.criado_em desc), '[]'::json)
    from public.minutas m join public.casos c on c.id = m.caso_id left join public.clientes cl on cl.id = c.cliente_id
   where m.escritorio_id = public.meu_escritorio() and public.is_equipe() and public.hiadv_pode('casos', 'ver')
     and (p_caso is null or m.caso_id = p_caso) and m.status <> 'descartada'
$$;
grant execute on function public.hiadv_minutas(uuid) to authenticated;

create or replace function public.hiadv_minuta_salvar(p_id uuid, p_texto text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_faltas text[];
begin
  if not public.is_equipe() or not public.hiadv_pode('casos', 'editar') then return json_build_object('ok', false, 'erro', 'Sem acesso para editar.'); end if;
  if length(coalesce(p_texto, '')) < 20 or length(p_texto) > 60000 then return json_build_object('ok', false, 'erro', 'Texto da peça inválido.'); end if;
  select coalesce(array_agg(distinct m[1]), '{}') into v_faltas from regexp_matches(p_texto, '\[completar:\s*([^\]]{1,160})\]', 'gi') m;
  update public.minutas set texto = p_texto, faltas = v_faltas, status = 'rascunho', aprovado_por = null, aprovado_em = null,
         editado_por = lower(auth.jwt() ->> 'email'), atualizado_em = now()
   where id = p_id and escritorio_id = public.meu_escritorio() and status in ('rascunho', 'aprovada', 'erro_envio');
  if not found then return json_build_object('ok', false, 'erro', 'Esta peça não pode mais ser editada.'); end if;
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_minuta_salvar(uuid, text) to authenticated;

create or replace function public.hiadv_minuta_aprovar(p_id uuid)
returns json language plpgsql security definer set search_path to 'public' as $$
declare m public.minutas;
begin
  if not public.hiadv_pode_juridico() then return json_build_object('ok', false, 'erro', 'Só o jurídico ou o gestor aprova a peça.'); end if;
  select * into m from public.minutas where id = p_id and escritorio_id = public.meu_escritorio();
  if m.id is null or m.status not in ('rascunho', 'erro_envio') then return json_build_object('ok', false, 'erro', 'Peça não encontrada ou já aprovada.'); end if;
  if coalesce(array_length(m.faltas, 1), 0) > 0 then return json_build_object('ok', false, 'erro', 'Complete os trechos marcados antes de aprovar: ' || array_to_string(m.faltas, '; ') || '.'); end if;
  update public.minutas set status = 'aprovada', aprovado_por = lower(auth.jwt() ->> 'email'), aprovado_em = now(), atualizado_em = now() where id = p_id;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (lower(auth.jwt() ->> 'email'), 'minuta', 'aprovou a peça', m.titulo, m.escritorio_id);
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_minuta_aprovar(uuid) to authenticated;

create or replace function public.hiadv_minuta_descartar(p_id uuid)
returns json language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_equipe() or not public.hiadv_pode('casos', 'editar') then return json_build_object('ok', false, 'erro', 'Sem acesso.'); end if;
  update public.minutas set status = 'descartada', atualizado_em = now() where id = p_id and escritorio_id = public.meu_escritorio() and status in ('rascunho', 'aprovada', 'erro_envio');
  if not found then return json_build_object('ok', false, 'erro', 'Esta peça não pode ser descartada.'); end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (lower(auth.jwt() ->> 'email'), 'minuta', 'descartou a peça', p_id::text, public.meu_escritorio());
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_minuta_descartar(uuid) to authenticated;

-- 7) Conector de protocolo: endereço https da automação do escritório + chave para assinar o envio.
alter table public.escritorio_conectores drop constraint if exists escritorio_conectores_conector_check;
alter table public.escritorio_conectores add constraint escritorio_conectores_conector_check check (conector in ('ia_openai','ia_compat','ia_anthropic','ia_gemini','djen_oab','escavador','judit','email_intimacoes','webhook_intimacoes','csv_intimacoes','whatsapp','captacao','protocolo'));

create or replace function public.hiadv31_campos_config(p_conector text)
returns text[] language sql immutable as $$
  select case p_conector
    when 'ia_openai' then array['modelo'] when 'ia_anthropic' then array['modelo'] when 'ia_gemini' then array['modelo']
    when 'ia_compat' then array['modelo', 'base_url']
    when 'djen_oab' then array['oab'] when 'escavador' then array['oab'] when 'judit' then array['oab']
    when 'whatsapp' then array['phone_number_id', 'numero']
    when 'protocolo' then array['base_url', 'sistema']
    else array[]::text[] end $$;
create or replace function public.hiadv31_usa_segredo(p_conector text)
returns boolean language sql immutable as $$ select p_conector in ('ia_openai','ia_compat','ia_anthropic','ia_gemini','escavador','judit','whatsapp','protocolo') $$;

do $$
declare def text;
begin
  def := pg_get_functiondef('public.conector_salvar(text, jsonb, text)'::regprocedure);
  def := replace(def, '''csv_intimacoes'',''whatsapp'') then', '''csv_intimacoes'',''whatsapp'',''protocolo'') then');
  def := replace(def, 'if p_conector = ''whatsapp'' and not public.hiadv_pode(''whatsapp'')',
    'if p_conector = ''protocolo'' and not public.hiadv_pode(''protocolo'') then return json_build_object(''ok'', false, ''erro'', public.hiadv_aviso(''protocolo'', ''O protocolo automático faz parte do plano Sênior.'')); end if;
    if p_conector = ''whatsapp'' and not public.hiadv_pode(''whatsapp'')');
  execute def;
end $$;

-- Primeira confirmação (resumo) e, com p_confirmar, a trava que marca "enviando" para a função do servidor.
create or replace function public.hiadv_minuta_protocolo(p_id uuid, p_confirmar boolean default false)
returns json language plpgsql security definer set search_path to 'public' as $$
declare m public.minutas; c public.casos; v_cfg jsonb; v_cli text; v_proc text;
begin
  if not public.hiadv_pode_juridico() then return json_build_object('ok', false, 'erro', 'Só o jurídico ou o gestor encaminha para protocolo.'); end if;
  select * into m from public.minutas where id = p_id and escritorio_id = public.meu_escritorio();
  if m.id is null then return json_build_object('ok', false, 'erro', 'Peça não encontrada.'); end if;
  if m.status not in ('aprovada', 'erro_envio') then return json_build_object('ok', false, 'erro', 'Aprove a peça antes de encaminhar.'); end if;
  if not public.hiadv_pode('protocolo') then return json_build_object('ok', false, 'erro', public.hiadv_aviso('protocolo', 'O protocolo automático faz parte do plano Sênior. A peça aprovada pode ser protocolada à mão.')); end if;
  select config into v_cfg from public.escritorio_conectores where escritorio_id = m.escritorio_id and conector = 'protocolo' and ativo and segredo_id is not null;
  if v_cfg is null then return json_build_object('ok', false, 'erro', 'Conecte a automação de protocolo em Integrações, ou protocole à mão.'); end if;
  select * into c from public.casos where id = m.caso_id;
  select nome into v_cli from public.clientes where id = c.cliente_id;
  select numero_cnj into v_proc from public.processos where id = c.processo_id;
  if p_confirmar then
    update public.minutas set status = 'enviando', protocolo_por = lower(auth.jwt() ->> 'email'), atualizado_em = now() where id = p_id;
    insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (lower(auth.jwt() ->> 'email'), 'minuta', 'confirmou o envio para protocolo', m.titulo, m.escritorio_id);
  end if;
  return json_build_object('ok', true, 'escritorio', m.escritorio_id, 'titulo', m.titulo, 'cliente', v_cli, 'processo', v_proc,
    'destino', regexp_replace(coalesce(v_cfg ->> 'base_url', ''), '^https://([^/]+).*$', '\1'), 'sistema', v_cfg ->> 'sistema',
    'texto', case when p_confirmar then m.texto end, 'caso', m.caso_id, 'aprovado_por', m.aprovado_por);
end $$;
grant execute on function public.hiadv_minuta_protocolo(uuid, boolean) to authenticated;

create or replace function public.conector_minuta_protocolo_resultado(p_id uuid, p_ok boolean, p_numero text, p_msg text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare m public.minutas;
begin
  select * into m from public.minutas where id = p_id and status = 'enviando';
  if m.id is null then return; end if;
  update public.minutas set
    status = case when not p_ok then 'erro_envio' when nullif(btrim(coalesce(p_numero, '')), '') is not null then 'protocolada' else 'enviada' end,
    protocolo_numero = nullif(left(btrim(coalesce(p_numero, '')), 60), ''), protocolo_em = case when p_ok then now() end,
    protocolo_msg = left(p_msg, 300), atualizado_em = now()
   where id = p_id;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (coalesce(m.protocolo_por, 'sistema'), 'minuta', case when p_ok then 'peça enviada para protocolo' else 'envio para protocolo falhou' end, left(coalesce(p_numero, p_msg, m.titulo), 200), m.escritorio_id);
  begin perform public.caso_log(m.caso_id, 'protocolo', 'Protocolo', null, left(case when p_ok then 'Peça enviada à automação de protocolo' || coalesce(' · nº ' || nullif(p_numero, ''), '') else 'Envio para protocolo falhou: ' || coalesce(p_msg, '') end, 600)); exception when others then null; end;
end $$;
revoke all on function public.conector_minuta_protocolo_resultado(uuid, boolean, text, text) from public, anon, authenticated;
grant execute on function public.conector_minuta_protocolo_resultado(uuid, boolean, text, text) to service_role;

-- Protocolo feito à mão a partir da peça aprovada.
create or replace function public.hiadv_minuta_protocolo_manual(p_id uuid, p_numero text)
returns json language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.hiadv_pode_juridico() then return json_build_object('ok', false, 'erro', 'Só o jurídico ou o gestor registra o protocolo.'); end if;
  if coalesce(btrim(p_numero), '') !~ '^[0-9A-Za-z./ -]{4,60}$' then return json_build_object('ok', false, 'erro', 'Informe o número do protocolo.'); end if;
  update public.minutas set status = 'protocolada', protocolo_numero = btrim(p_numero), protocolo_em = now(), protocolo_por = lower(auth.jwt() ->> 'email'), protocolo_msg = 'registrado à mão', atualizado_em = now()
   where id = p_id and escritorio_id = public.meu_escritorio() and status in ('aprovada', 'erro_envio', 'enviada');
  if not found then return json_build_object('ok', false, 'erro', 'Aprove a peça antes de registrar o protocolo.'); end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (lower(auth.jwt() ->> 'email'), 'minuta', 'registrou protocolo manual', btrim(p_numero), public.meu_escritorio());
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_minuta_protocolo_manual(uuid, text) to authenticated;

commit;
