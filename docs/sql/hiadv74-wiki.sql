-- HiAdv 74 (19/12/2026): Wiki do escritório, fase 1. A Biblioteca vira a Wiki (mesma tabela public.biblioteca).
-- APLICAR PRIMEIRO NO PROJETO DE TESTE (lanhi-teste), com dados fictícios. Produção só com autorização dos gestores.
--
-- Por que a mesma tabela: a Redatora (hiadv42), os agentes (hiadv36/37) e o gerador de documentos já leem modelos e
-- teses de public.biblioteca. Este arquivo NÃO cria tabela paralela, NÃO apaga nada e NÃO mexe em biblioteca_salvar
-- nem em biblioteca_retirar: só acrescenta colunas, uma tabela de versões, um gatilho e três funções.
--
-- 1) Tipo novo "procedimento" (POPs da equipe: protocolo no Meu INSS, checklist de perícia...).
-- 2) Colunas pasta, etiquetas e atualizado_por (atualizado_em já existe no lanhi-teste; o script só garante).
-- 3) biblioteca_versoes: antes de cada alteração de texto, título, tipo, área, peça, link ou arquivo, o gatilho guarda
--    a versão anterior (até 50 por item; as mais antigas saem). Ninguém escreve nela direto.
-- 4) wiki_organizar(p_id, p_pasta, p_etiquetas): põe o item numa pasta e com etiquetas (quem edita Documentos/Biblioteca).
-- 5) wiki_versoes(p_id): histórico do item (quem vê Documentos/Biblioteca).
-- 6) wiki_restaurar(p_versao): volta o item para uma versão (quem edita). A versão atual vira versão também, então
--    restaurar nunca perde nada. Fica na auditoria.
--
-- Depende de: public.biblioteca, meu_escritorio(), is_equipe(), hiadv_pode(text,text) (hiadv26). O bloco 0 confere.
-- É idempotente: pode rodar de novo sem estragar nada.
--
-- Conferência depois de rodar: ver o fim do arquivo. Reverter: bloco "REVERTER" comentado no fim.
-- =====================================================================================================

-- 0) Pré-requisitos --------------------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.biblioteca') is null then raise exception 'Falta a tabela public.biblioteca.'; end if;
  if to_regprocedure('public.hiadv_pode(text,text)') is null then raise exception 'Aplique antes o hiadv26 (falta hiadv_pode(text,text)).'; end if;
  if to_regprocedure('public.meu_escritorio()') is null or to_regprocedure('public.is_equipe()') is null then
    raise exception 'Faltam meu_escritorio() ou is_equipe().';
  end if;
end $$;

begin;

-- 1) Tipo "procedimento" ------------------------------------------------------------------------------------
-- Troca a regra (check) de tipo, qualquer que seja o nome dela, por uma que aceita também "procedimento".
do $$
declare r record;
begin
  for r in
    select c.conname from pg_constraint c
     where c.conrelid = 'public.biblioteca'::regclass and c.contype = 'c' and pg_get_constraintdef(c.oid) ilike '%tipo%'
  loop
    execute format('alter table public.biblioteca drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.biblioteca add constraint biblioteca_tipo_check
  check (tipo in ('modelo', 'jurisprudencia', 'referencia', 'tese', 'procedimento'));

-- Se a função de salvar conferir os tipos por dentro, ela também precisa aceitar "procedimento".
do $$
declare src text;
begin
  select p.prosrc into src from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'biblioteca_salvar' limit 1;
  if src is not null and src ilike '%jurisprudencia%' and src not ilike '%procedimento%' then
    raise warning 'biblioteca_salvar confere a lista de tipos e não tem "procedimento". Inclua o tipo nela antes de usar a aba Procedimentos.';
  end if;
end $$;

-- 2) Colunas da Wiki ----------------------------------------------------------------------------------------
alter table public.biblioteca add column if not exists pasta text check (pasta is null or char_length(btrim(pasta)) between 1 and 60);
alter table public.biblioteca add column if not exists etiquetas text[] not null default '{}'
  check (cardinality(etiquetas) <= 10);
alter table public.biblioteca add column if not exists atualizado_em timestamptz;
alter table public.biblioteca add column if not exists atualizado_por text;
create index if not exists biblioteca_pasta_idx on public.biblioteca (escritorio_id, lower(pasta)) where ativo;

-- 3) Versões --------------------------------------------------------------------------------------------------
create table if not exists public.biblioteca_versoes (
  id uuid primary key default gen_random_uuid(),
  biblioteca_id uuid not null references public.biblioteca(id) on delete cascade,
  escritorio_id uuid not null,
  tipo text, titulo text, area text, peca text, conteudo text, link text, arquivo text, arquivo_nome text,
  salvo_por text,
  salvo_em timestamptz not null default now()
);
create index if not exists biblioteca_versoes_item_idx on public.biblioteca_versoes (biblioteca_id, salvo_em desc);
alter table public.biblioteca_versoes enable row level security;
revoke all on public.biblioteca_versoes from anon, authenticated;

create or replace function public.hiadv_biblioteca_versao() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if (old.tipo, old.titulo, old.area, old.peca, old.conteudo, old.link, old.arquivo)
     is distinct from (new.tipo, new.titulo, new.area, new.peca, new.conteudo, new.link, new.arquivo) then
    insert into public.biblioteca_versoes (biblioteca_id, escritorio_id, tipo, titulo, area, peca, conteudo, link, arquivo, arquivo_nome, salvo_por, salvo_em)
    values (old.id, old.escritorio_id, old.tipo, old.titulo, old.area, old.peca, old.conteudo, old.link, old.arquivo, old.arquivo_nome,
            coalesce(old.atualizado_por, old.criado_por::text), coalesce(old.atualizado_em, old.criado_em, now()));
    delete from public.biblioteca_versoes v
     where v.biblioteca_id = old.id
       and v.id not in (select x.id from public.biblioteca_versoes x where x.biblioteca_id = old.id order by x.salvo_em desc limit 50);
    new.atualizado_em := now();
    new.atualizado_por := coalesce(lower(auth.jwt() ->> 'email'), new.atualizado_por);
  end if;
  return new;
end $$;
drop trigger if exists biblioteca_versao on public.biblioteca;
create trigger biblioteca_versao before update on public.biblioteca
  for each row execute function public.hiadv_biblioteca_versao();

-- 4) Pasta e etiquetas -------------------------------------------------------------------------------------
-- Etiquetas: até 10, de 1 a 30 caracteres, sem repetir (sem diferença de maiúscula), na ordem em que vieram.
create or replace function public.wiki_organizar(p_id uuid, p_pasta text, p_etiquetas text[])
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  esc uuid := public.meu_escritorio();
  v_pasta text := nullif(btrim(regexp_replace(coalesce(p_pasta, ''), '\s+', ' ', 'g')), '');
  v_etq text[] := '{}';
  e text;
begin
  if esc is null or not public.is_equipe() or not public.hiadv_pode('documentos', 'editar') then
    return jsonb_build_object('ok', false, 'erro', 'Você não tem permissão para editar a Wiki.');
  end if;
  if not exists (select 1 from public.biblioteca where id = p_id and escritorio_id = esc and ativo) then
    return jsonb_build_object('ok', false, 'erro', 'Item não encontrado.');
  end if;
  if v_pasta is not null and char_length(v_pasta) > 60 then return jsonb_build_object('ok', false, 'erro', 'O nome da pasta vai até 60 caracteres.'); end if;
  foreach e in array coalesce(p_etiquetas, '{}') loop
    e := btrim(regexp_replace(e, '\s+', ' ', 'g'));
    continue when e = '';
    if char_length(e) > 30 then return jsonb_build_object('ok', false, 'erro', 'Cada etiqueta vai até 30 caracteres.'); end if;
    if not exists (select 1 from unnest(v_etq) x where lower(x) = lower(e)) then v_etq := v_etq || e; end if;
  end loop;
  if cardinality(v_etq) > 10 then return jsonb_build_object('ok', false, 'erro', 'Use até 10 etiquetas.'); end if;
  update public.biblioteca set pasta = v_pasta, etiquetas = v_etq where id = p_id and escritorio_id = esc;
  return jsonb_build_object('ok', true);
end $$;

-- 5) Histórico ---------------------------------------------------------------------------------------------
create or replace function public.wiki_versoes(p_id uuid)
returns json language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio();
begin
  if esc is null or not public.is_equipe() or not public.hiadv_pode('documentos', 'ver') then return '[]'::json; end if;
  return coalesce((
    select json_agg(json_build_object('id', v.id, 'titulo', v.titulo, 'tipo', v.tipo, 'conteudo', v.conteudo,
                                      'arquivo_nome', v.arquivo_nome, 'salvo_por', v.salvo_por, 'salvo_em', v.salvo_em) order by v.salvo_em desc)
      from public.biblioteca_versoes v
     where v.biblioteca_id = p_id and v.escritorio_id = esc), '[]'::json);
end $$;

-- 6) Restaurar ---------------------------------------------------------------------------------------------
create or replace function public.wiki_restaurar(p_versao uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  esc uuid := public.meu_escritorio();
  eu text := lower(auth.jwt() ->> 'email');
  v public.biblioteca_versoes%rowtype;
begin
  if esc is null or not public.is_equipe() or not public.hiadv_pode('documentos', 'editar') then
    return jsonb_build_object('ok', false, 'erro', 'Você não tem permissão para editar a Wiki.');
  end if;
  select * into v from public.biblioteca_versoes where id = p_versao and escritorio_id = esc;
  if v.id is null then return jsonb_build_object('ok', false, 'erro', 'Versão não encontrada.'); end if;
  if not exists (select 1 from public.biblioteca where id = v.biblioteca_id and escritorio_id = esc and ativo) then
    return jsonb_build_object('ok', false, 'erro', 'Item não encontrado.');
  end if;
  update public.biblioteca
     set tipo = v.tipo, titulo = v.titulo, area = v.area, peca = v.peca, conteudo = v.conteudo, link = v.link,
         arquivo = v.arquivo, arquivo_nome = v.arquivo_nome
   where id = v.biblioteca_id and escritorio_id = esc;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (eu, 'documentos', 'restaurou versão de ' || to_char(v.salvo_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') || ' na Wiki', v.biblioteca_id::text, esc);
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.hiadv_biblioteca_versao(), public.wiki_organizar(uuid, text, text[]),
  public.wiki_versoes(uuid), public.wiki_restaurar(uuid) from public, anon;
grant execute on function public.wiki_organizar(uuid, text, text[]), public.wiki_versoes(uuid), public.wiki_restaurar(uuid) to authenticated;

commit;

-- Conferência depois de rodar (só leitura):
-- select pg_get_constraintdef(oid) from pg_constraint where conname = 'biblioteca_tipo_check';
-- select titulo, pasta, etiquetas, atualizado_em from public.biblioteca where ativo order by atualizado_em desc nulls last limit 20;
-- No app: edite o texto de um item duas vezes e abra "Histórico": a versão anterior aparece e "Restaurar" volta o texto.
--
-- REVERTER (só se precisar; apaga o histórico de versões):
-- begin;
-- drop trigger if exists biblioteca_versao on public.biblioteca;
-- drop function if exists public.wiki_restaurar(uuid), public.wiki_versoes(uuid), public.wiki_organizar(uuid, text, text[]), public.hiadv_biblioteca_versao();
-- drop table if exists public.biblioteca_versoes;
-- alter table public.biblioteca drop column if exists pasta, drop column if exists etiquetas, drop column if exists atualizado_por;
-- (atualizado_em já existia antes deste script no lanhi-teste: não apague.)
-- (o tipo "procedimento" pode ficar; para tirar, primeiro mude os itens desse tipo para "referencia".)
-- commit;
