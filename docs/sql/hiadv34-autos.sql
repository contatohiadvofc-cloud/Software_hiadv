-- HiAdv 34 (30/11/2026): PDF completo dos autos dentro do HiAdv.
-- O advogado baixa os autos no sistema do tribunal (com o login dele) e anexa ao processo no HiAdv.
-- Bucket privado "autos", pasta {escritorio_id}/{processo_id}/{uuid}.pdf; só a equipe do próprio escritório lê e envia.
-- Rodar primeiro no projeto de TESTE.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('autos', 'autos', false, 209715200, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 209715200, allowed_mime_types = array['application/pdf'];

drop policy if exists autos_enviar on storage.objects;
create policy autos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'autos' and public.is_equipe() and (storage.foldername(name))[1] = public.meu_escritorio()::text);
drop policy if exists autos_ler on storage.objects;
create policy autos_ler on storage.objects for select to authenticated
  using (bucket_id = 'autos' and public.is_equipe() and (storage.foldername(name))[1] = public.meu_escritorio()::text);

create table if not exists public.processo_autos (
  id uuid primary key default gen_random_uuid(),
  processo_id uuid not null references public.processos(id) on delete cascade,
  escritorio_id uuid not null,
  caminho text not null unique,
  nome text not null,
  tamanho bigint not null check (tamanho > 0 and tamanho <= 209715200),
  paginas int,
  enviado_por text not null,
  criado_em timestamptz not null default now(),
  removido_em timestamptz
);
alter table public.processo_autos enable row level security;
create index if not exists processo_autos_proc on public.processo_autos (processo_id, criado_em desc);

-- Registra a versão enviada (o arquivo já está no bucket, na pasta do escritório e do processo).
create or replace function public.hiadv_autos_registrar(p_processo uuid, p_caminho text, p_nome text, p_tamanho bigint, p_paginas int default null)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); v_id uuid;
begin
  if not public.is_equipe() or not (public.hiadv_pode('casos', 'editar') or public.hiadv_pode('publicacoes', 'editar')) then raise exception 'Sem acesso para anexar autos.'; end if;
  if not exists (select 1 from public.processos where id = p_processo and escritorio_id = esc) then raise exception 'Processo não encontrado.'; end if;
  if p_caminho not like esc::text || '/' || p_processo::text || '/%' or p_caminho like '%..%' or p_caminho !~ '\.pdf$' then raise exception 'Arquivo inválido.'; end if;
  insert into public.processo_autos (processo_id, escritorio_id, caminho, nome, tamanho, paginas, enviado_por)
  values (p_processo, esc, p_caminho, left(btrim(coalesce(p_nome, 'Autos.pdf')), 160), p_tamanho, p_paginas, lower(auth.jwt() ->> 'email'))
  returning id into v_id;
  perform public.auditar('processo', 'anexou os autos (PDF)', p_processo::text);
  return v_id;
end $$;

-- Versões dos autos de um processo, da mais nova para a mais antiga.
create or replace function public.hiadv_autos(p_processo uuid)
returns json language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.is_equipe() then raise exception 'Sem acesso.'; end if;
  if not exists (select 1 from public.processos where id = p_processo and escritorio_id = public.meu_escritorio()) then raise exception 'Processo não encontrado.'; end if;
  return coalesce((select json_agg(json_build_object('id', a.id, 'caminho', a.caminho, 'nome', a.nome, 'tamanho', a.tamanho, 'paginas', a.paginas,
      'enviado_por', a.enviado_por, 'criado_em', a.criado_em) order by a.criado_em desc)
    from public.processo_autos a where a.processo_id = p_processo and a.removido_em is null), '[]'::json);
end $$;

-- Tirar uma versão da lista (o arquivo continua guardado para a auditoria).
create or replace function public.hiadv_autos_remover(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_equipe() or not (public.hiadv_pode('casos', 'editar') or public.hiadv_pode('publicacoes', 'editar')) then raise exception 'Sem acesso.'; end if;
  update public.processo_autos set removido_em = now() where id = p_id and escritorio_id = public.meu_escritorio() and removido_em is null;
  if not found then raise exception 'Versão não encontrada.'; end if;
  perform public.auditar('processo', 'tirou uma versão dos autos da lista', p_id::text);
end $$;

revoke all on function public.hiadv_autos_registrar(uuid, text, text, bigint, int), public.hiadv_autos(uuid), public.hiadv_autos_remover(uuid) from public, anon;
grant execute on function public.hiadv_autos_registrar(uuid, text, text, bigint, int), public.hiadv_autos(uuid), public.hiadv_autos_remover(uuid) to authenticated;
