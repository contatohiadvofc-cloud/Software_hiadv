-- HiAdv 33 (30/11/2026): pedido de documento ao cliente com prazo, envio pelo Meu Processo e conferência pela equipe.
-- Rodar primeiro no projeto de TESTE. Arquivos no bucket privado "documentos-clientes", pasta {cliente_id}/pendencias/{pendencia_id}/.
-- O envio do cliente passa pela edge function "mp-documento" (service role no servidor); as funções mp_* abaixo só ela executa.

alter table public.pendencias add column if not exists prazo date;

create table if not exists public.pendencia_arquivos (
  id uuid primary key default gen_random_uuid(),
  pendencia_id uuid not null references public.pendencias(id) on delete cascade,
  escritorio_id uuid not null,
  cliente_id uuid not null,
  caminho text not null unique,
  nome text not null,
  tipo text not null,
  tamanho integer not null check (tamanho > 0 and tamanho <= 15728640),
  criado_em timestamptz not null default now()
);
alter table public.pendencia_arquivos enable row level security;
-- sem políticas: leitura e escrita só pelas funções abaixo
create index if not exists pendencia_arquivos_pend on public.pendencia_arquivos (pendencia_id);

-- Equipe: pedir documento (com prazo opcional), só para cliente do próprio escritório.
create or replace function public.hiadv_pendencia_criar(p_cliente uuid, p_titulo text, p_detalhe text default null, p_prazo date default null, p_processo uuid default null)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_t text := btrim(coalesce(p_titulo, '')); v_d text := nullif(btrim(coalesce(p_detalhe, '')), ''); esc uuid := public.meu_escritorio();
begin
  if not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if not exists (select 1 from public.clientes where id = p_cliente and escritorio_id = esc) then raise exception 'Cliente não encontrado.'; end if;
  if length(v_t) < 2 or length(v_t) > 120 then raise exception 'Escreva o que precisa ser enviado (até 120 letras).'; end if;
  if v_t ~ '[<>`\\]|javascript:' or coalesce(v_d, '') ~ '[<>`\\]|javascript:' then raise exception 'Use só palavras, sem códigos.'; end if;
  if p_prazo is not null and p_prazo < (now() at time zone 'America/Sao_Paulo')::date then raise exception 'O prazo não pode estar no passado.'; end if;
  if p_processo is not null and not exists (select 1 from public.processos where id = p_processo and cliente_id = p_cliente) then raise exception 'Esse processo não é deste cliente.'; end if;
  insert into public.pendencias (cliente_id, processo_id, titulo, detalhe, prazo, criado_por, escritorio_id, status)
  values (p_cliente, p_processo, v_t, left(v_d, 600), p_prazo, lower(auth.jwt() ->> 'email'), esc, 'aberta') returning id into v_id;
  perform public.auditar('pendencia', 'pediu documento: ' || v_t, p_cliente::text);
  return v_id;
end $$;

-- Equipe: documentos pedidos de um cliente, com os arquivos recebidos.
create or replace function public.hiadv_pendencias(p_cliente uuid)
returns json language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if not exists (select 1 from public.clientes where id = p_cliente and escritorio_id = public.meu_escritorio()) then raise exception 'Cliente não encontrado.'; end if;
  return coalesce((select json_agg(json_build_object(
      'id', d.id, 'titulo', d.titulo, 'detalhe', d.detalhe, 'status', d.status, 'motivo', d.motivo, 'prazo', d.prazo,
      'criado_em', d.criado_em, 'enviado_em', d.enviado_em, 'conferido_em', d.conferido_em, 'conferido_por', d.conferido_por,
      'arquivos', coalesce((select json_agg(json_build_object('id', a.id, 'caminho', a.caminho, 'nome', a.nome, 'tipo', a.tipo, 'tamanho', a.tamanho, 'em', a.criado_em) order by a.criado_em)
                    from public.pendencia_arquivos a where a.pendencia_id = d.id), '[]'::json))
    order by (d.status in ('enviada', 'reenviar', 'aberta')) desc, d.criado_em desc)
    from public.pendencias d where d.cliente_id = p_cliente and d.status <> 'cancelada'), '[]'::json);
end $$;

-- Equipe: aceitar ou pedir reenvio (com motivo), só no próprio escritório.
create or replace function public.hiadv_pendencia_conferir(p_id uuid, p_ok boolean, p_motivo text default null)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if not exists (select 1 from public.pendencias where id = p_id and escritorio_id = public.meu_escritorio()) then raise exception 'Pedido não encontrado.'; end if;
  perform public.pendencia_conferir(p_id, p_ok, p_motivo);
end $$;

-- Equipe: cancelar um pedido que não é mais necessário.
create or replace function public.hiadv_pendencia_cancelar(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  update public.pendencias set status = 'cancelada' where id = p_id and escritorio_id = public.meu_escritorio() and status in ('aberta', 'reenviar', 'enviada');
  if not found then raise exception 'Pedido não encontrado ou já encerrado.'; end if;
  perform public.auditar('pendencia', 'cancelou pedido de documento', p_id::text);
end $$;

-- Edge function: confere link e pedido antes de aceitar o envio.
create or replace function public.mp_pendencia_validar(p_token text, p_pendencia uuid)
returns json language plpgsql security definer set search_path to 'public' as $$
declare l public.portal_links := public.mp_cliente(p_token); d public.pendencias;
begin
  if l.id is null then return json_build_object('ok', false, 'erro', 'Este link não está mais valendo.'); end if;
  select * into d from public.pendencias where id = p_pendencia and cliente_id = l.cliente_id;
  if d.id is null then return json_build_object('ok', false, 'erro', 'Pedido não encontrado.'); end if;
  if d.status not in ('aberta', 'reenviar') then return json_build_object('ok', false, 'erro', 'Este documento já foi recebido. Se quiser mandar outro, fale com a equipe pela conversa.'); end if;
  if (select count(*) from public.pendencia_arquivos where cliente_id = l.cliente_id and criado_em > now() - interval '1 hour') >= 40 then
    return json_build_object('ok', false, 'erro', 'Muitos envios seguidos. Aguarde um pouco e tente de novo.'); end if;
  return json_build_object('ok', true, 'escritorio', l.escritorio_id, 'cliente', l.cliente_id);
end $$;

-- Edge function: registra os arquivos já gravados e avisa a equipe com uma tarefa de conferência.
create or replace function public.mp_pendencia_receber(p_token text, p_pendencia uuid, p_arquivos jsonb)
returns json language plpgsql security definer set search_path to 'public' as $$
declare l public.portal_links := public.mp_cliente(p_token); d public.pendencias; a jsonb; n int := 0; nomecli text;
begin
  if l.id is null then return json_build_object('ok', false, 'erro', 'Este link não está mais valendo.'); end if;
  select * into d from public.pendencias where id = p_pendencia and cliente_id = l.cliente_id for update;
  if d.id is null or d.status not in ('aberta', 'reenviar') then return json_build_object('ok', false, 'erro', 'Pedido não encontrado ou já recebido.'); end if;
  for a in select * from jsonb_array_elements(coalesce(p_arquivos, '[]'::jsonb)) loop
    if (a ->> 'caminho') not like l.cliente_id::text || '/pendencias/' || d.id::text || '/%' or (a ->> 'caminho') like '%..%' then raise exception 'caminho inválido'; end if;
    insert into public.pendencia_arquivos (pendencia_id, escritorio_id, cliente_id, caminho, nome, tipo, tamanho)
    values (d.id, l.escritorio_id, l.cliente_id, a ->> 'caminho', left(coalesce(a ->> 'nome', 'documento'), 120), a ->> 'tipo', (a ->> 'tamanho')::int);
    n := n + 1;
  end loop;
  if n = 0 then return json_build_object('ok', false, 'erro', 'Nenhum arquivo recebido.'); end if;
  update public.pendencias set status = 'enviada', enviado_em = now(), motivo = null where id = d.id;
  select split_part(nome, ' ', 1) into nomecli from public.clientes where id = l.cliente_id;
  insert into public.tarefas (tipo, titulo, detalhe, cliente_id, processo_id, status, origem, chave, prazo, escritorio_id)
  values ('documento', left('Conferir documento: ' || d.titulo || ' (' || coalesce(nomecli, 'cliente') || ')', 160),
          n || ' arquivo(s) enviado(s) pelo Meu Processo.', l.cliente_id, d.processo_id, 'aberta', 'meu-processo',
          'doc-conferir:' || d.id, (now() at time zone 'America/Sao_Paulo')::date + 1, l.escritorio_id)
  on conflict (chave) do update set status = 'aberta', feito_em = null, feito_por = null, detalhe = excluded.detalhe, prazo = excluded.prazo, titulo = excluded.titulo;
  return json_build_object('ok', true, 'arquivos', n);
end $$;

revoke all on function public.mp_pendencia_validar(text, uuid), public.mp_pendencia_receber(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.mp_pendencia_validar(text, uuid), public.mp_pendencia_receber(text, uuid, jsonb) to service_role;
revoke all on function public.hiadv_pendencia_criar(uuid, text, text, date, uuid), public.hiadv_pendencias(uuid), public.hiadv_pendencia_conferir(uuid, boolean, text), public.hiadv_pendencia_cancelar(uuid) from public, anon;
grant execute on function public.hiadv_pendencia_criar(uuid, text, text, date, uuid), public.hiadv_pendencias(uuid), public.hiadv_pendencia_conferir(uuid, boolean, text), public.hiadv_pendencia_cancelar(uuid) to authenticated;

-- Meu Processo: pedidos de documento com prazo e quantos arquivos já foram enviados.
create or replace function public.mp_inicio(p_token text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare l public.portal_links := public.mp_cliente(p_token); c public.clientes; e public.escritorios;
begin
  if l.id is null then
    perform public.limitar('mp_token', 30, interval '1 hour');
    return json_build_object('ok', false);
  end if;
  update public.portal_links set acessos = acessos + 1, ultimo_acesso = now() where id = l.id;
  select * into c from public.clientes where id = l.cliente_id;
  select * into e from public.escritorios where id = l.escritorio_id;
  return json_build_object('ok', true,
    'escritorio', json_build_object('nome', e.nome, 'whatsapp', e.whatsapp, 'cidade', e.cidade),
    'cliente', split_part(c.nome, ' ', 1),
    'casos', coalesce((select json_agg(json_build_object('area', coalesce(a.nome, k.via), 'fase', public.hiadv_fase_cliente(k.status, f.final),
                         'etapa', f.ordem, 'etapas', (select count(*) from public.fluxo_status z where z.area = k.via and not z.final) + 1,
                         'desde', (k.entrada_status_em at time zone 'America/Sao_Paulo')::date, 'concluido', f.final) order by f.final, k.atualizado_em desc)
                        from public.casos k join public.fluxo_status f on f.area = k.via and f.status = k.status
                        left join public.escritorio_areas a on a.escritorio_id = k.escritorio_id and a.area = k.via
                       where k.cliente_id = c.id), '[]'::json),
    'compromissos', coalesce((select json_agg(x order by x.quando) from (
        select 'Perícia' tipo, p.data_hora quando, p.local from public.pericias p where p.cliente_id = c.id and p.data_hora >= now()
        union all
        select 'Audiência', a.data_hora, a.local from public.audiencias a where a.cliente_id = c.id and a.data_hora >= now()) x), '[]'::json),
    'atualizacoes', coalesce((select json_agg(json_build_object('id', u.id, 'titulo', u.titulo, 'texto', u.texto, 'em', u.publicado_em, 'lida', u.lida_em is not null) order by u.publicado_em desc)
                     from (select * from public.cliente_atualizacoes where cliente_id = c.id and status = 'publicada' order by publicado_em desc limit 60) u), '[]'::json),
    'pendencias', coalesce((select json_agg(json_build_object('id', d.id, 'titulo', d.titulo, 'detalhe', d.detalhe, 'status', d.status, 'motivo', d.motivo,
                       'prazo', d.prazo, 'arquivos', (select count(*) from public.pendencia_arquivos f where f.pendencia_id = d.id)) order by d.prazo nulls last, d.criado_em desc)
                     from public.pendencias d where d.cliente_id = c.id and d.status in ('aberta', 'reenviar', 'enviada')), '[]'::json),
    'naoLidas', (select count(*) from public.mp_mensagens m where m.cliente_id = c.id and m.autor <> 'cliente' and m.lida_cliente_em is null),
    'expiraEm', l.expira_em);
end $$;
