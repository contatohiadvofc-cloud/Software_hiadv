-- HiAdv 53 (18/12/2026): aba Documentos do caso, com anexos da equipe, espaço por plano e leitura pela IA própria do escritório.
-- Rodar primeiro no projeto de TESTE (vzjjzgbwaswpgrojqkhv), com dados fictícios. Produção só com autorização dos gestores.
-- Bucket privado "anexos", pasta {escritorio_id}/{caso_id}/{uuid}.{ext}. Sem leitura direta pelo navegador:
-- o link temporário sai da função "anexos", que confere a permissão e registra a abertura na auditoria.
-- O envio exige uma reserva feita antes (hiadv_anexo_reservar), que confere tipo, tamanho e o espaço do plano.

begin;

-- 1) Bucket ------------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('anexos', 'anexos', false, 31457280, array[
  'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 2) Espaço por plano (em MB) e pacotes extras liberados pela Central -------------------------------------
create table if not exists public.plano_espaco (
  plano text primary key,
  mb integer not null check (mb > 0)
);
insert into public.plano_espaco (plano, mb) values
  ('teste', 2048), ('pro', 5120), ('premium', 20480), ('senior', 61440), ('supremo', 61440)
on conflict (plano) do nothing;
alter table public.plano_espaco enable row level security;
revoke all on public.plano_espaco from anon, authenticated;

create table if not exists public.escritorio_espaco_extra (
  id bigint generated always as identity primary key,
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  mb integer not null check (mb > 0),
  valido_ate date,
  criado_por text not null,
  criado_em timestamptz not null default now()
);
alter table public.escritorio_espaco_extra enable row level security;
revoke all on public.escritorio_espaco_extra from anon, authenticated;
create index if not exists escritorio_espaco_extra_esc on public.escritorio_espaco_extra (escritorio_id);

-- 3) Anexos do caso ---------------------------------------------------------------------------------------
create table if not exists public.caso_anexos (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  caso_id uuid not null references public.casos(id) on delete cascade,
  cliente_id uuid,
  caminho text not null unique,
  nome text not null,
  tipo text not null,
  tamanho bigint not null check (tamanho > 0 and tamanho <= 31457280),
  categoria text not null default 'outro' check (categoria in ('laudo', 'exame', 'atestado', 'cnis', 'decisao', 'procuracao', 'documento_pessoal', 'outro')),
  saude boolean not null default false,
  enviado_por text not null,
  criado_em timestamptz not null default now(),
  removido_em timestamptz,
  removido_por text
);
alter table public.caso_anexos enable row level security;
-- sem políticas: leitura e escrita só pelas funções abaixo
create index if not exists caso_anexos_caso on public.caso_anexos (caso_id, criado_em desc) where removido_em is null;
create index if not exists caso_anexos_esc on public.caso_anexos (escritorio_id);

-- Reserva: o caminho só pode ser enviado ao bucket depois de reservado (vale 15 minutos).
create table if not exists public.anexo_reservas (
  caminho text primary key,
  escritorio_id uuid not null,
  caso_id uuid not null,
  tamanho bigint not null,
  tipo text not null,
  quem text not null,
  expira_em timestamptz not null default now() + interval '15 minutes'
);
alter table public.anexo_reservas enable row level security;
revoke all on public.anexo_reservas from anon, authenticated;

-- Autorização do cliente para o uso de IA (termo de autorização). null = não informado.
alter table public.clientes add column if not exists ia_autorizacao text check (ia_autorizacao in ('sim', 'nao'));

-- 4) Funções de apoio -------------------------------------------------------------------------------------
create or replace function public.hiadv_sou_parceiro() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.equipe e where e.email = lower(auth.jwt() ->> 'email') and e.papel = 'parceiro' and coalesce(e.ativo, true))
$$;

-- Espaço do escritório em MB: limite do plano (ou do teste) mais os pacotes válidos.
create or replace function public.hiadv_espaco_limite_mb(p_escritorio uuid) returns integer
language sql stable security definer set search_path to 'public' as $$
  with a as (select * from public.escritorio_assinatura where escritorio_id = p_escritorio)
  select coalesce((select mb from public.plano_espaco where plano = case
      when (select situacao from a) = 'teste' then 'teste'
      else coalesce((select plano from a), 'teste') end), 2048)
    + coalesce((select sum(x.mb)::int from public.escritorio_espaco_extra x
                where x.escritorio_id = p_escritorio and (x.valido_ate is null or x.valido_ate >= current_date)), 0)
$$;

-- Uso em bytes: anexos do caso, autos e documentos enviados pelo cliente (arquivo tirado da lista continua contando).
create or replace function public.hiadv_espaco_usado(p_escritorio uuid) returns bigint
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select sum(tamanho) from public.caso_anexos where escritorio_id = p_escritorio), 0)
       + coalesce((select sum(tamanho) from public.processo_autos where escritorio_id = p_escritorio), 0)
       + coalesce((select sum(tamanho) from public.pendencia_arquivos where escritorio_id = p_escritorio), 0)
       + coalesce((select sum(tamanho) from public.anexo_reservas where escritorio_id = p_escritorio and expira_em > now()), 0)
$$;

-- Equipe: quanto o escritório usa e quanto tem.
create or replace function public.hiadv_espaco() returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio();
begin
  if not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  return json_build_object('usado', public.hiadv_espaco_usado(esc), 'limite', public.hiadv_espaco_limite_mb(esc)::bigint * 1048576);
end $$;

-- 5) Envio: reservar, enviar ao bucket, registrar --------------------------------------------------------
create or replace function public.hiadv_anexo_reservar(p_caso uuid, p_nome text, p_tipo text, p_tamanho bigint)
returns json language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); v_ext text; v_caminho text;
begin
  if not public.is_equipe() or not public.hiadv_pode('casos', 'editar') then raise exception 'Sem acesso para anexar documentos.'; end if;
  if not exists (select 1 from public.casos where id = p_caso and escritorio_id = esc) then raise exception 'Caso não encontrado.'; end if;
  v_ext := case p_tipo
    when 'application/pdf' then 'pdf' when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'image/webp' then 'webp'
    when 'image/heic' then 'heic' when 'image/heif' then 'heic'
    when 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' then 'docx' else null end;
  if v_ext is null then raise exception 'Envie PDF, foto ou Word (.docx).'; end if;
  if p_tamanho is null or p_tamanho <= 0 or p_tamanho > 31457280 then raise exception 'O arquivo passou de 30 MB.'; end if;
  if public.hiadv_espaco_usado(esc) + p_tamanho > public.hiadv_espaco_limite_mb(esc)::bigint * 1048576 then
    raise exception 'O espaço do escritório acabou. Libere espaço ou peça um pacote extra.';
  end if;
  delete from public.anexo_reservas where expira_em < now();
  v_caminho := esc::text || '/' || p_caso::text || '/' || gen_random_uuid()::text || '.' || v_ext;
  insert into public.anexo_reservas (caminho, escritorio_id, caso_id, tamanho, tipo, quem)
  values (v_caminho, esc, p_caso, p_tamanho, p_tipo, lower(auth.jwt() ->> 'email'));
  return json_build_object('caminho', v_caminho);
end $$;

-- O bucket só aceita o caminho reservado, pela própria pessoa, dentro do prazo.
create or replace function public.anexo_reserva_valida(p_caminho text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.anexo_reservas r
                 where r.caminho = p_caminho and r.quem = lower(auth.jwt() ->> 'email') and r.expira_em > now()
                   and r.escritorio_id = public.meu_escritorio())
$$;

drop policy if exists anexos_enviar on storage.objects;
create policy anexos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'anexos' and public.is_equipe() and public.anexo_reserva_valida(name));
-- Sem política de leitura, de troca ou de apagar: o link temporário sai só da função "anexos".

create or replace function public.hiadv_anexo_registrar(p_caminho text, p_nome text, p_categoria text default 'outro', p_saude boolean default false)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare r public.anexo_reservas; v_id uuid; v_obj bigint; v_cli uuid;
begin
  if not public.is_equipe() or not public.hiadv_pode('casos', 'editar') then raise exception 'Sem acesso para anexar documentos.'; end if;
  select * into r from public.anexo_reservas where caminho = p_caminho and quem = lower(auth.jwt() ->> 'email') and escritorio_id = public.meu_escritorio();
  if r.caminho is null then raise exception 'Envio não encontrado. Tente de novo.'; end if;
  select coalesce((metadata ->> 'size')::bigint, 0) into v_obj from storage.objects where bucket_id = 'anexos' and name = p_caminho;
  if v_obj is null or v_obj = 0 then raise exception 'O arquivo não chegou. Tente de novo.'; end if;
  if p_categoria not in ('laudo', 'exame', 'atestado', 'cnis', 'decisao', 'procuracao', 'documento_pessoal', 'outro') then p_categoria := 'outro'; end if;
  select cliente_id into v_cli from public.casos where id = r.caso_id;
  insert into public.caso_anexos (escritorio_id, caso_id, cliente_id, caminho, nome, tipo, tamanho, categoria, saude, enviado_por)
  values (r.escritorio_id, r.caso_id, v_cli, r.caminho, left(regexp_replace(btrim(coalesce(p_nome, 'Documento')), '[<>`\\]', '', 'g'), 160),
          r.tipo, v_obj, p_categoria, coalesce(p_saude, false) or p_categoria in ('laudo', 'exame', 'atestado'), r.quem)
  returning id into v_id;
  delete from public.anexo_reservas where caminho = p_caminho;
  perform public.auditar('caso', 'anexou documento: ' || left(btrim(coalesce(p_nome, '')), 80), r.caso_id::text);
  return v_id;
end $$;

-- 6) Lista da aba Documentos: anexos da equipe, documentos enviados pelo cliente e autos ------------------
create or replace function public.hiadv_documentos_caso(p_caso uuid)
returns json language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); v_cli uuid; parceiro boolean := public.hiadv_sou_parceiro();
begin
  if not public.is_equipe() or not public.hiadv_pode('casos', 'ver') then raise exception 'Sem acesso.'; end if;
  select cliente_id into v_cli from public.casos where id = p_caso and escritorio_id = esc;
  if not found then raise exception 'Caso não encontrado.'; end if;
  return json_build_object(
    'anexos', coalesce((select json_agg(json_build_object('id', a.id, 'origem', 'anexo', 'nome', a.nome, 'tipo', a.tipo, 'tamanho', a.tamanho,
        'categoria', a.categoria, 'saude', a.saude, 'por', a.enviado_por, 'em', a.criado_em) order by a.criado_em desc)
      from public.caso_anexos a where a.caso_id = p_caso and a.removido_em is null and not (parceiro and a.saude)), '[]'::json),
    'cliente', coalesce((select json_agg(json_build_object('id', f.id, 'origem', 'cliente', 'nome', f.nome, 'tipo', f.tipo, 'tamanho', f.tamanho,
        'pedido', d.titulo, 'em', f.criado_em) order by f.criado_em desc)
      from public.pendencia_arquivos f join public.pendencias d on d.id = f.pendencia_id
      where f.cliente_id = v_cli and f.escritorio_id = esc and d.status <> 'cancelada' and not parceiro), '[]'::json),
    'autos', coalesce((select json_agg(json_build_object('id', x.id, 'origem', 'autos', 'nome', x.nome, 'tamanho', x.tamanho, 'paginas', x.paginas,
        'em', x.criado_em) order by x.criado_em desc)
      from public.processo_autos x join public.processos p on p.id = x.processo_id
      where p.cliente_id = v_cli and x.escritorio_id = esc and x.removido_em is null), '[]'::json),
    'ia_autorizacao', (select ia_autorizacao from public.clientes where id = v_cli));
end $$;

-- Tirar da lista (o arquivo continua guardado e contando no espaço até o apagar definitivo, que fica para a etapa de guarda).
create or replace function public.hiadv_anexo_remover(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_caso uuid;
begin
  if not public.is_equipe() or not public.hiadv_pode('casos', 'editar') then raise exception 'Sem acesso.'; end if;
  update public.caso_anexos set removido_em = now(), removido_por = lower(auth.jwt() ->> 'email')
   where id = p_id and escritorio_id = public.meu_escritorio() and removido_em is null returning caso_id into v_caso;
  if v_caso is null then raise exception 'Documento não encontrado.'; end if;
  perform public.auditar('caso', 'tirou um documento da lista', v_caso::text);
end $$;

-- Registro da autorização do cliente para a IA (vem do termo assinado), a partir do caso aberto na ficha.
create or replace function public.hiadv_caso_ia_autorizacao(p_caso uuid, p_valor text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_cli uuid;
begin
  if not public.is_equipe() or not public.hiadv_pode('casos', 'editar') then raise exception 'Sem acesso.'; end if;
  if p_valor is not null and p_valor not in ('sim', 'nao') then raise exception 'Valor inválido.'; end if;
  select cliente_id into v_cli from public.casos where id = p_caso and escritorio_id = public.meu_escritorio();
  if v_cli is null then raise exception 'Caso não encontrado.'; end if;
  update public.clientes set ia_autorizacao = p_valor where id = v_cli and escritorio_id = public.meu_escritorio();
  perform public.auditar('cliente', 'autorização de IA: ' || coalesce(p_valor, 'não informada'), v_cli::text);
end $$;

-- 7) Abrir e ler (chamadas pelas funções "anexos" e "ia", com o login da pessoa) -------------------------
-- Confere a permissão, registra na auditoria e devolve onde está cada arquivo. O link é assinado na função.
create or replace function public.hiadv_documentos_abrir(p_itens jsonb, p_motivo text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); parceiro boolean := public.hiadv_sou_parceiro(); it jsonb; out jsonb := '[]'::jsonb;
        v_bucket text; v_caminho text; v_nome text; v_tipo text; v_caso text; v_cli uuid; v_tam bigint;
begin
  if not public.is_equipe() or not public.hiadv_pode('casos', 'ver') then raise exception 'Sem acesso.'; end if;
  if p_motivo not in ('abrir', 'ia') then raise exception 'Pedido inválido.'; end if;
  if p_motivo = 'ia' and not public.hiadv_pode('ia', 'criar') then raise exception 'Sem acesso à IA.'; end if;
  if jsonb_array_length(coalesce(p_itens, '[]'::jsonb)) > 40 then raise exception 'Escolha até 40 documentos.'; end if;
  for it in select * from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) loop
    v_bucket := null;
    if it ->> 'origem' = 'anexo' then
      select 'anexos', a.caminho, a.nome, a.tipo, a.caso_id::text, a.cliente_id, a.tamanho into v_bucket, v_caminho, v_nome, v_tipo, v_caso, v_cli, v_tam
        from public.caso_anexos a where a.id = (it ->> 'id')::uuid and a.escritorio_id = esc and a.removido_em is null and not (parceiro and a.saude);
    elsif it ->> 'origem' = 'cliente' and not parceiro then
      select 'documentos-clientes', f.caminho, f.nome, f.tipo, f.cliente_id::text, f.cliente_id, f.tamanho into v_bucket, v_caminho, v_nome, v_tipo, v_caso, v_cli, v_tam
        from public.pendencia_arquivos f where f.id = (it ->> 'id')::uuid and f.escritorio_id = esc;
    elsif it ->> 'origem' = 'autos' then
      select 'autos', x.caminho, x.nome, 'application/pdf', x.processo_id::text, p.cliente_id, x.tamanho into v_bucket, v_caminho, v_nome, v_tipo, v_caso, v_cli, v_tam
        from public.processo_autos x join public.processos p on p.id = x.processo_id where x.id = (it ->> 'id')::uuid and x.escritorio_id = esc and x.removido_em is null;
    end if;
    if v_bucket is null then raise exception 'Documento não encontrado.'; end if;
    if p_motivo = 'ia' and exists (select 1 from public.clientes where id = v_cli and ia_autorizacao = 'nao') then
      raise exception 'O cliente não autorizou o uso de IA nos documentos dele.';
    end if;
    perform public.auditar('documento', case when p_motivo = 'ia' then 'enviou à IA: ' else 'abriu: ' end || left(v_nome, 80), v_caso);
    out := out || jsonb_build_object('bucket', v_bucket, 'caminho', v_caminho, 'nome', v_nome, 'tipo', v_tipo, 'tamanho', v_tam);
  end loop;
  return out::json;
end $$;

revoke all on function public.hiadv_sou_parceiro(), public.hiadv_espaco_limite_mb(uuid), public.hiadv_espaco_usado(uuid),
  public.anexo_reserva_valida(text) from public, anon;
grant execute on function public.anexo_reserva_valida(text), public.hiadv_sou_parceiro() to authenticated;
revoke all on function public.hiadv_espaco(), public.hiadv_anexo_reservar(uuid, text, text, bigint), public.hiadv_anexo_registrar(text, text, text, boolean),
  public.hiadv_documentos_caso(uuid), public.hiadv_anexo_remover(uuid), public.hiadv_caso_ia_autorizacao(uuid, text),
  public.hiadv_documentos_abrir(jsonb, text) from public, anon;
grant execute on function public.hiadv_espaco(), public.hiadv_anexo_reservar(uuid, text, text, bigint), public.hiadv_anexo_registrar(text, text, text, boolean),
  public.hiadv_documentos_caso(uuid), public.hiadv_anexo_remover(uuid), public.hiadv_caso_ia_autorizacao(uuid, text),
  public.hiadv_documentos_abrir(jsonb, text) to authenticated;

commit;
