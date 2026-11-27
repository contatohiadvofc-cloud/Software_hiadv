-- =====================================================================================================
-- HiAdv 26 (27/11/2026): hierarquia interna e controladoria de acessos.
--
--   FUNDADOR  = papel 'code' (Deividy) ou acesso_code ligado (Felipe): tudo, em qualquer escritório.
--   ADM       = papel 'master': tudo, só no próprio escritório.
--   EQUIPE    = papel 'colaborador': só os módulos/ações que o ADM liberou (padrão negar).
--   PARCEIRO  = papel 'parceiro': como a equipe, com teto menor (só os próprios registros, sem excluir/exportar,
--               sem financeiro, relatórios, horas, atendimentos, publicações, configurações, integrações, IA, exportar).
--
-- O modelo é o mesmo de src/data/permissoes.ts (MODULOS, PRESETS, limitarMatriz). Mudou lá, mude aqui.
--
-- COMO APLICAR (SQL Editor do Supabase, primeiro no projeto de TESTE):
--   1. Rode este arquivo inteiro de uma vez. Ele é idempotente: pode rodar de novo sem estragar nada.
--   2. Confira no fim: select * from public.hiadv26_conferir();   (tudo deve vir 'ok')
--   3. Abra o app como ADM em Configurações › Equipe e acessos e confira a lista.
--   Quem já era colaborador recebe o perfil "Advogado(a)" (o que já via hoje) e parceiro recebe "Somente leitura"
--   (só os próprios registros): ninguém perde acesso de repente no lançamento. Convites novos começam no padrão negar.
--
-- COMO REVERTER: rode o bloco "REVERTER" no fim do arquivo (está comentado). Ele desfaz as guardas das RPCs,
--   remove as funções novas e a tabela de permissões. As colunas novas de equipe (ativo, preset...) ficam,
--   com o valor padrão, para não perder o histórico de quem foi desativado.
--
-- Depende de: equipe (email, nome, papel, escritorio_id, acesso_code), escritorios, auditoria (escritorio_id),
--   hiadv_servidor(), hiadv_sou_code() (hiadv5), meu_escritorio(), is_equipe().
-- =====================================================================================================

-- 1) Colunas novas em equipe -------------------------------------------------------------------------
alter table public.equipe add column if not exists ativo boolean not null default true;
alter table public.equipe add column if not exists preset text;
alter table public.equipe add column if not exists desativado_em timestamptz;
alter table public.equipe add column if not exists desativado_por text;
alter table public.equipe add column if not exists convidado_por text;

-- 2) Fundadores: Felipe com o mesmo poder do Deividy ---------------------------------------------------
-- E-mail do Felipe tirado dos SQL de implantação do escritório (equipe da Lanhi). Confira antes de rodar.
-- (O gatilho de hiadv5 deixa o SQL Editor mudar acesso_code, porque ali hiadv_servidor() é verdadeiro.)
update public.equipe set acesso_code = true where email = 'felipe@lanhiadvogados.com.br' and not acesso_code;

-- Fundador = papel code OU acesso_code, e precisa estar ativo.
create or replace function public.hiadv_sou_code() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.equipe where email = lower(auth.jwt() ->> 'email') and (papel = 'code' or acesso_code) and coalesce(ativo, true))
$$;
create or replace function public.hiadv_sou_fundador() returns boolean
language sql stable security definer set search_path to 'public' as $$ select public.hiadv_sou_code() $$;
grant execute on function public.hiadv_sou_code(), public.hiadv_sou_fundador() to authenticated;

-- 3) Desativado não entra: is_equipe() e meu_escritorio() passam a exigir ativo -------------------------
-- Edita só o trecho do e-mail, sem reescrever o resto da função (cada ambiente tem a sua versão).
do $$
declare d text; novo text;
begin
  d := pg_get_functiondef('public.is_equipe()'::regprocedure);
  if d !~ 'coalesce\(e\.ativo, true\)' then
    novo := replace(d, $q$from public.equipe e where e.email = lower(auth.jwt() ->> 'email')$q$, $q$from public.equipe e where e.email = lower(auth.jwt() ->> 'email') and coalesce(e.ativo, true)$q$);
    if novo = d then raise notice 'is_equipe(): trecho não encontrado, ajuste à mão para exigir equipe.ativo'; else execute novo; end if;
  end if;
  d := pg_get_functiondef('public.meu_escritorio()'::regprocedure);
  if d !~ 'coalesce\(ativo, true\)' then
    novo := replace(d, $q$from public.equipe where email = lower(auth.jwt() ->> 'email');$q$, $q$from public.equipe where email = lower(auth.jwt() ->> 'email') and coalesce(ativo, true);$q$);
    if novo = d then raise notice 'meu_escritorio(): trecho não encontrado, ajuste à mão para exigir equipe.ativo'; else execute novo; end if;
  end if;
end $$;

-- 4) Catálogo de módulos (igual a MODULOS em src/data/permissoes.ts) ------------------------------------
create or replace function public.hiadv_modulos()
returns table (id text, acoes text[], parceiro boolean, tem_escopo boolean, so_adm boolean)
language sql immutable as $$
  values
    ('seu_dia',       array['ver'],                                   true,  false, false),
    ('atendimentos',  array['ver','criar','editar','excluir','exportar'], false, true,  false),
    ('clientes',      array['ver','criar','editar','excluir','exportar'], true,  true,  false),
    ('casos',         array['ver','criar','editar','excluir','exportar'], true,  true,  false),
    ('tarefas',       array['ver','criar','editar','excluir'],         true,  true,  false),
    ('agenda',        array['ver','criar','editar','excluir'],         true,  true,  false),
    ('publicacoes',   array['ver','criar','editar'],                   false, false, false),
    ('conversas',     array['ver','criar','editar','excluir'],         true,  false, false),
    ('chamadas',      array['ver','criar'],                            true,  false, false),
    ('documentos',    array['ver','criar','editar','excluir','exportar'], true,  true,  false),
    ('financeiro',    array['ver','criar','editar','excluir','exportar'], false, true,  false),
    ('relatorios',    array['ver','exportar'],                         false, false, false),
    ('horas',         array['ver','criar','editar','excluir'],         false, true,  false),
    ('configuracoes', array['ver','editar'],                           false, false, false),
    ('equipe',        array['ver','criar','editar','excluir'],         false, false, true),
    ('integracoes',   array['ver','editar'],                           false, false, false),
    ('ia',            array['ver','criar'],                            false, false, false),
    ('exportar',      array['ver','exportar'],                         false, false, false),
    ('portal',        array['ver','criar','editar'],                   false, true,  false)
$$;

-- Limita uma matriz ao que o papel pode receber (mesma regra de limitarMatriz no app).
create or replace function public.hiadv_limitar_matriz(p_papel text, p jsonb) returns jsonb
language sql immutable set search_path to 'public' as $$
  with m as (
    select md.id, md.tem_escopo,
      array(select a from unnest(md.acoes) a
            where a = any (array(select jsonb_array_elements_text(coalesce(p -> md.id -> 'acoes', '[]'::jsonb))))
              and not (p_papel = 'parceiro' and a in ('excluir', 'exportar'))) as acoes,
      case when not md.tem_escopo then 'todos' when p_papel = 'parceiro' then 'meus'
           when p -> md.id ->> 'escopo' = 'meus' then 'meus' else 'todos' end as escopo
    from public.hiadv_modulos() md
    where not md.so_adm and (p_papel <> 'parceiro' or md.parceiro) and p ? md.id
  )
  select coalesce(jsonb_object_agg(id, jsonb_build_object(
           'acoes', to_jsonb(case when 'ver' = any (acoes) then acoes else array['ver'] || acoes end), 'escopo', escopo)), '{}'::jsonb)
  from m where cardinality(acoes) > 0
$$;

-- Presets (iguais a PRESETS no app). 'padrao' = o que um convite recebe sem escolher nada.
create or replace function public.hiadv_preset_matriz(p_preset text) returns jsonb
language sql immutable as $$
  select case p_preset
    when 'advogado' then '{"seu_dia":{"acoes":["ver"],"escopo":"todos"},"atendimentos":{"acoes":["ver","criar","editar"],"escopo":"todos"},"clientes":{"acoes":["ver","criar","editar"],"escopo":"todos"},"casos":{"acoes":["ver","criar","editar"],"escopo":"todos"},"tarefas":{"acoes":["ver","criar","editar","excluir"],"escopo":"todos"},"agenda":{"acoes":["ver","criar","editar","excluir"],"escopo":"todos"},"publicacoes":{"acoes":["ver","criar","editar"],"escopo":"todos"},"conversas":{"acoes":["ver","criar","editar"],"escopo":"todos"},"chamadas":{"acoes":["ver","criar"],"escopo":"todos"},"documentos":{"acoes":["ver","criar","editar"],"escopo":"todos"},"horas":{"acoes":["ver","criar","editar"],"escopo":"meus"},"ia":{"acoes":["ver","criar"],"escopo":"todos"},"portal":{"acoes":["ver","criar","editar"],"escopo":"todos"}}'
    when 'estagiario' then '{"seu_dia":{"acoes":["ver"],"escopo":"todos"},"clientes":{"acoes":["ver"],"escopo":"meus"},"casos":{"acoes":["ver","editar"],"escopo":"meus"},"tarefas":{"acoes":["ver","criar","editar"],"escopo":"meus"},"agenda":{"acoes":["ver","criar"],"escopo":"meus"},"publicacoes":{"acoes":["ver"],"escopo":"todos"},"conversas":{"acoes":["ver","criar"],"escopo":"todos"},"chamadas":{"acoes":["ver","criar"],"escopo":"todos"},"documentos":{"acoes":["ver","criar"],"escopo":"meus"},"horas":{"acoes":["ver","criar"],"escopo":"meus"}}'
    when 'atendimento' then '{"seu_dia":{"acoes":["ver"],"escopo":"todos"},"atendimentos":{"acoes":["ver","criar","editar"],"escopo":"todos"},"clientes":{"acoes":["ver","criar","editar"],"escopo":"todos"},"agenda":{"acoes":["ver","criar","editar"],"escopo":"todos"},"tarefas":{"acoes":["ver","criar","editar"],"escopo":"meus"},"conversas":{"acoes":["ver","criar"],"escopo":"todos"},"chamadas":{"acoes":["ver","criar"],"escopo":"todos"},"documentos":{"acoes":["ver"],"escopo":"todos"},"portal":{"acoes":["ver","criar"],"escopo":"todos"}}'
    when 'financeiro' then '{"seu_dia":{"acoes":["ver"],"escopo":"todos"},"clientes":{"acoes":["ver"],"escopo":"todos"},"financeiro":{"acoes":["ver","criar","editar","exportar"],"escopo":"todos"},"relatorios":{"acoes":["ver","exportar"],"escopo":"todos"},"horas":{"acoes":["ver"],"escopo":"todos"},"tarefas":{"acoes":["ver","criar","editar"],"escopo":"meus"},"conversas":{"acoes":["ver","criar"],"escopo":"todos"},"chamadas":{"acoes":["ver","criar"],"escopo":"todos"}}'
    when 'leitura' then '{"seu_dia":{"acoes":["ver"],"escopo":"todos"},"clientes":{"acoes":["ver"],"escopo":"todos"},"casos":{"acoes":["ver"],"escopo":"todos"},"tarefas":{"acoes":["ver"],"escopo":"todos"},"agenda":{"acoes":["ver"],"escopo":"todos"},"publicacoes":{"acoes":["ver"],"escopo":"todos"},"conversas":{"acoes":["ver"],"escopo":"todos"},"documentos":{"acoes":["ver"],"escopo":"todos"}}'
    when 'padrao' then '{"seu_dia":{"acoes":["ver"],"escopo":"todos"},"tarefas":{"acoes":["ver","criar","editar"],"escopo":"meus"},"conversas":{"acoes":["ver","criar"],"escopo":"todos"},"chamadas":{"acoes":["ver","criar"],"escopo":"todos"}}'
    else '{}' end::jsonb
$$;

-- 5) Permissões por membro ---------------------------------------------------------------------------
create table if not exists public.equipe_permissoes (
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  email text not null references public.equipe(email) on update cascade on delete cascade,
  modulo text not null,
  acoes text[] not null default '{}',
  escopo text not null default 'todos' check (escopo in ('todos', 'meus')),
  atualizado_em timestamptz not null default now(),
  atualizado_por text,
  primary key (escritorio_id, email, modulo)
);
create index if not exists equipe_permissoes_email_idx on public.equipe_permissoes (email);
alter table public.equipe_permissoes enable row level security;
-- leitura: a própria pessoa, o ADM do mesmo escritório ou fundador. Escrita só pelas RPCs (security definer).
drop policy if exists equipe_permissoes_ler on public.equipe_permissoes;
create policy equipe_permissoes_ler on public.equipe_permissoes for select to authenticated using (
  email = lower(auth.jwt() ->> 'email')
  or public.hiadv_sou_code()
  or exists (select 1 from public.equipe e where e.email = lower(auth.jwt() ->> 'email') and e.papel = 'master'
             and coalesce(e.ativo, true) and e.escritorio_id = equipe_permissoes.escritorio_id)
);
revoke insert, update, delete on public.equipe_permissoes from anon, authenticated;

-- Grava a matriz de um membro (substitui tudo). Uso interno.
create or replace function public.hiadv_gravar_matriz(p_esc uuid, p_email text, p_papel text, p jsonb, p_por text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare m jsonb := public.hiadv_limitar_matriz(p_papel, coalesce(p, '{}'::jsonb)); k text;
begin
  delete from public.equipe_permissoes where escritorio_id = p_esc and email = p_email;
  if p_papel in ('colaborador', 'parceiro') then
    for k in select jsonb_object_keys(m) loop
      insert into public.equipe_permissoes (escritorio_id, email, modulo, acoes, escopo, atualizado_por)
      values (p_esc, p_email, k, array(select jsonb_array_elements_text(m -> k -> 'acoes')), m -> k ->> 'escopo', p_por);
    end loop;
  end if;
end $$;
revoke all on function public.hiadv_gravar_matriz(uuid, text, text, jsonb, text) from public, anon, authenticated;

-- Quem já trabalhava antes não perde acesso no lançamento (só roda para quem ainda não tem linha nenhuma).
do $$
declare r record;
begin
  for r in select e.email, e.papel, e.escritorio_id from public.equipe e
           where e.papel in ('colaborador', 'parceiro') and e.escritorio_id is not null
             and not exists (select 1 from public.equipe_permissoes p where p.email = e.email) and e.preset is null loop
    perform public.hiadv_gravar_matriz(r.escritorio_id, r.email, r.papel,
      public.hiadv_preset_matriz(case when r.papel = 'parceiro' then 'leitura' else 'advogado' end), 'hiadv26 (acesso de antes)');
    update public.equipe set preset = case when r.papel = 'parceiro' then 'leitura' else 'advogado' end where email = r.email;
  end loop;
end $$;

-- 6) hiadv_pode: a pergunta que as RPCs fazem --------------------------------------------------------
create or replace function public.hiadv_pode(p_modulo text, p_acao text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select case
    when public.hiadv_servidor() then true
    when public.hiadv_sou_code() then true
    else exists (
      select 1 from public.equipe e
      where e.email = lower(auth.jwt() ->> 'email') and coalesce(e.ativo, true) and e.escritorio_id is not null
        and (e.papel = 'master'
             or (e.papel in ('colaborador', 'parceiro') and p_modulo = 'seu_dia' and p_acao = 'ver')
             or (e.papel in ('colaborador', 'parceiro') and exists (
                   select 1 from public.equipe_permissoes p, public.hiadv_modulos() md
                   where p.escritorio_id = e.escritorio_id and p.email = e.email and p.modulo = p_modulo
                     and md.id = p_modulo and not md.so_adm and (e.papel <> 'parceiro' or md.parceiro)
                     and p_acao = any (p.acoes) and p_acao = any (md.acoes)
                     and not (e.papel = 'parceiro' and p_acao in ('excluir', 'exportar'))))))
  end
$$;
-- Escopo do módulo para a pessoa logada ('todos' | 'meus' | null = sem acesso). Para RPCs que filtram listas.
create or replace function public.hiadv_escopo(p_modulo text) returns text
language sql stable security definer set search_path to 'public' as $$
  select case
    when public.hiadv_servidor() or public.hiadv_sou_code() then 'todos'
    when exists (select 1 from public.equipe e where e.email = lower(auth.jwt() ->> 'email') and e.papel = 'master' and coalesce(e.ativo, true)) then 'todos'
    else (select case when e.papel = 'parceiro' then 'meus' else p.escopo end
          from public.equipe e join public.equipe_permissoes p on p.email = e.email and p.escritorio_id = e.escritorio_id and p.modulo = p_modulo
          where e.email = lower(auth.jwt() ->> 'email') and coalesce(e.ativo, true) and 'ver' = any (p.acoes))
  end
$$;
-- Para usar dentro de RPC: perform public.hiadv_exigir('financeiro', 'ver');
create or replace function public.hiadv_exigir(p_modulo text, p_acao text) returns void
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.hiadv_pode(p_modulo, p_acao) then
    raise exception 'Sem acesso a esta área. Peça ao administrador do escritório.' using errcode = '42501';
  end if;
end $$;
grant execute on function public.hiadv_pode(text, text), public.hiadv_escopo(text), public.hiadv_exigir(text, text) to authenticated;

-- 7) O que o app pergunta ao abrir -------------------------------------------------------------------
create or replace function public.hiadv_minhas_permissoes() returns json
language sql stable security definer set search_path to 'public' as $$
  select json_build_object(
    'ativo', coalesce(e.ativo, true),
    'papel', e.papel,
    'fundador', e.papel = 'code' or coalesce(e.acesso_code, false),
    'permissoes', coalesce((select json_object_agg(p.modulo, json_build_object('acoes', p.acoes, 'escopo', p.escopo))
                            from public.equipe_permissoes p where p.email = e.email and p.escritorio_id = e.escritorio_id), '{}'::json))
  from public.equipe e where e.email = lower(auth.jwt() ->> 'email')
$$;
grant execute on function public.hiadv_minhas_permissoes() to authenticated;

-- 8) Gestão da equipe (ADM no próprio escritório; fundador em qualquer um) ----------------------------
-- Resolve o escritório alvo e confere se quem pede pode gerir. Devolve null quando não pode.
create or replace function public.hiadv_escritorio_gerido(p_escritorio uuid) returns uuid
language plpgsql stable security definer set search_path to 'public' as $$
declare eu text := lower(auth.jwt() ->> 'email'); meu uuid; alvo uuid;
begin
  select escritorio_id into meu from public.equipe where email = eu and coalesce(ativo, true);
  alvo := coalesce(p_escritorio, meu);
  if alvo is null then return null; end if;
  if public.hiadv_sou_code() then return alvo; end if;
  if exists (select 1 from public.equipe where email = eu and papel = 'master' and coalesce(ativo, true) and escritorio_id = alvo) then return alvo; end if;
  return null;
end $$;
revoke all on function public.hiadv_escritorio_gerido(uuid) from public, anon;
grant execute on function public.hiadv_escritorio_gerido(uuid) to authenticated;

create or replace function public.hiadv_acessos_equipe(p_escritorio uuid default null) returns json
language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.hiadv_escritorio_gerido(p_escritorio);
begin
  if esc is null then raise exception 'Só o ADM do escritório e os fundadores veem a equipe e os acessos.' using errcode = '42501'; end if;
  return coalesce((select json_agg(json_build_object(
      'email', e.email, 'nome', e.nome, 'papel', coalesce(e.papel, 'colaborador'),
      'fundador', e.papel = 'code' or coalesce(e.acesso_code, false), 'ativo', coalesce(e.ativo, true),
      'preset', coalesce(e.preset, 'personalizado'),
      'ultimo_acesso', (select u.last_sign_in_at from auth.users u where lower(u.email) = e.email),
      'permissoes', coalesce((select json_object_agg(p.modulo, json_build_object('acoes', p.acoes, 'escopo', p.escopo))
                              from public.equipe_permissoes p where p.email = e.email and p.escritorio_id = esc), '{}'::json))
    order by coalesce(e.ativo, true) desc, case e.papel when 'code' then 0 when 'master' then 1 when 'colaborador' then 2 else 3 end, e.nome)
    from public.equipe e where e.escritorio_id = esc), '[]'::json);
end $$;
grant execute on function public.hiadv_acessos_equipe(uuid) to authenticated;

-- Conta ADMs ativos do escritório, sem contar p_fora.
create or replace function public.hiadv_outros_adm(p_esc uuid, p_fora text) returns int
language sql stable security definer set search_path to 'public' as $$
  select count(*)::int from public.equipe where escritorio_id = p_esc and papel = 'master' and coalesce(ativo, true) and email <> p_fora
$$;
revoke all on function public.hiadv_outros_adm(uuid, text) from public, anon, authenticated;

create or replace function public.hiadv_acesso_convidar(p_email text, p_nome text, p_papel text, p_preset text, p_permissoes jsonb, p_escritorio uuid default null) returns json
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.hiadv_escritorio_gerido(p_escritorio); eu text := lower(auth.jwt() ->> 'email');
        em text := lower(btrim(coalesce(p_email, ''))); nm text := btrim(coalesce(p_nome, '')); outro uuid;
begin
  if esc is null then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório e os fundadores convidam pessoas.'); end if;
  if em !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then return json_build_object('ok', false, 'erro', 'Escreva um e-mail válido.'); end if;
  if length(nm) < 2 then return json_build_object('ok', false, 'erro', 'Escreva o nome da pessoa.'); end if;
  if p_papel not in ('master', 'colaborador', 'parceiro') then return json_build_object('ok', false, 'erro', 'Papel inválido.'); end if;
  select escritorio_id into outro from public.equipe where email = em;
  if found then
    return json_build_object('ok', false, 'erro', case when outro = esc then 'Essa pessoa já está na equipe.' else 'Esse e-mail já está em outro escritório do HiAdv.' end);
  end if;
  insert into public.equipe (email, nome, papel, escritorio_id, admin, ativo, preset, convidado_por)
  values (em, nm, p_papel, esc, false, true, case when p_papel = 'master' then null else coalesce(nullif(p_preset, ''), 'personalizado') end, eu);
  perform public.hiadv_gravar_matriz(esc, em, p_papel,
    case when p_permissoes is null or p_permissoes = '{}'::jsonb then public.hiadv_preset_matriz(coalesce(nullif(p_preset, 'personalizado'), 'padrao')) else p_permissoes end, eu);
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'equipe', 'convite: ' || nm || ' (' || p_papel || ', ' || coalesce(p_preset, '-') || ')', em, esc);
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_acesso_convidar(text, text, text, text, jsonb, uuid) to authenticated;

create or replace function public.hiadv_acesso_salvar(p_email text, p_papel text, p_preset text, p_permissoes jsonb, p_escritorio uuid default null) returns json
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.hiadv_escritorio_gerido(p_escritorio); eu text := lower(auth.jwt() ->> 'email'); a record;
begin
  if esc is null then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório e os fundadores mudam acessos.'); end if;
  select * into a from public.equipe where email = lower(p_email) and escritorio_id = esc;
  if not found then return json_build_object('ok', false, 'erro', 'Pessoa não encontrada neste escritório.'); end if;
  if (a.papel = 'code' or a.acesso_code) and not public.hiadv_sou_code() then
    return json_build_object('ok', false, 'erro', 'O acesso de fundador só é alterado pela administração do HiAdv.'); end if;
  if p_papel not in ('master', 'colaborador', 'parceiro') then return json_build_object('ok', false, 'erro', 'O papel de fundador não é dado por aqui.'); end if;
  if a.papel = 'code' then p_papel := 'code'; end if; -- o Deividy continua 'code'; o fundador só ajusta o resto
  if a.papel = 'master' and p_papel <> 'master' and public.hiadv_outros_adm(esc, a.email) = 0 then
    return json_build_object('ok', false, 'erro', 'O escritório precisa de pelo menos um ADM ativo. Promova outra pessoa antes.'); end if;
  update public.equipe set papel = p_papel, preset = case when p_papel in ('colaborador', 'parceiro') then coalesce(nullif(p_preset, ''), 'personalizado') end
   where email = a.email;
  perform public.hiadv_gravar_matriz(esc, a.email, p_papel, p_permissoes, eu);
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (eu, 'equipe', 'acesso alterado: ' || coalesce(a.papel, '-') || ' → ' || p_papel || coalesce(' (' || p_preset || ')', '') || ' · '
          || left(coalesce(public.hiadv_limitar_matriz(p_papel, coalesce(p_permissoes, '{}'::jsonb))::text, ''), 200), a.email, esc);
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_acesso_salvar(text, text, text, jsonb, uuid) to authenticated;

-- Desativar não apaga nada: a pessoa só deixa de entrar (equipe.ativo = false e login bloqueado no Supabase Auth).
create or replace function public.hiadv_acesso_ativo(p_email text, p_ativo boolean, p_escritorio uuid default null) returns json
language plpgsql security definer set search_path to 'public', 'auth' as $$
declare esc uuid := public.hiadv_escritorio_gerido(p_escritorio); eu text := lower(auth.jwt() ->> 'email'); a record;
begin
  if esc is null then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório e os fundadores desativam pessoas.'); end if;
  select * into a from public.equipe where email = lower(p_email) and escritorio_id = esc;
  if not found then return json_build_object('ok', false, 'erro', 'Pessoa não encontrada neste escritório.'); end if;
  if (a.papel = 'code' or a.acesso_code) and not public.hiadv_sou_code() then
    return json_build_object('ok', false, 'erro', 'O acesso de fundador só é alterado pela administração do HiAdv.'); end if;
  if not p_ativo and a.email = eu then return json_build_object('ok', false, 'erro', 'Você não pode desativar a si mesmo.'); end if;
  if not p_ativo and a.papel = 'master' and public.hiadv_outros_adm(esc, a.email) = 0 then
    return json_build_object('ok', false, 'erro', 'O escritório precisa de pelo menos um ADM ativo. Promova outra pessoa antes.'); end if;
  update public.equipe set ativo = p_ativo,
         desativado_em = case when p_ativo then null else now() end,
         desativado_por = case when p_ativo then null else eu end
   where email = a.email;
  -- corta o login (novas entradas e renovação da sessão). Sessão já aberta dura até o token vencer (cerca de 1 h).
  begin
    update auth.users set banned_until = case when p_ativo then null else 'infinity'::timestamptz end where lower(email) = a.email;
  exception when others then raise notice 'Não deu para bloquear o login no Auth: %', sqlerrm;
  end;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (eu, 'equipe', case when p_ativo then 'membro reativado' else 'membro desativado (histórico mantido)' end, a.email, esc);
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_acesso_ativo(text, boolean, uuid) to authenticated;

-- ADM não troca o próprio papel nem o escritório de ninguém por update direto na tabela equipe.
create or replace function public.hiadv_proteger_papel() returns trigger
language plpgsql security invoker set search_path to 'public' as $$
begin
  -- As RPCs de acesso são security definer e rodam como dono da tabela; quem chega pela API roda como authenticated/anon.
  if current_user in ('authenticated', 'anon') and not public.hiadv_servidor()
     and (new.papel is distinct from old.papel or new.escritorio_id is distinct from old.escritorio_id or new.ativo is distinct from old.ativo) then
    raise exception 'Papel e acesso só mudam por Configurações › Equipe e acessos.';
  end if;
  return new;
end $$;
drop trigger if exists equipe_proteger_papel on public.equipe;
create trigger equipe_proteger_papel before update of papel, escritorio_id, ativo on public.equipe
  for each row execute function public.hiadv_proteger_papel();

-- 9) Guardas nas RPCs sensíveis -----------------------------------------------------------------------
-- Cada função da lista ganha um "porteiro": a original vira <nome>__base (sem acesso direto pela API) e a
-- de mesmo nome pergunta hiadv_pode antes de chamá-la. Nada do corpo original é reescrito.
-- ATENÇÃO: se algum SQL futuro fizer "create or replace" de uma destas funções, rode este bloco de novo.
create table if not exists public.hiadv_guardas (funcao text primary key, modulo text not null, acao text not null);
insert into public.hiadv_guardas (funcao, modulo, acao) values
  ('hiadv_fin_lista', 'financeiro', 'ver'), ('hiadv_fin_lancar', 'financeiro', 'criar'), ('hiadv_fin_baixar', 'financeiro', 'editar'),
  ('hiadv_honorario_criar', 'financeiro', 'criar'), ('hiadv_honorario_exito', 'financeiro', 'editar'), ('hiadv_honorarios_cliente', 'financeiro', 'ver'),
  ('hiadv_relatorio', 'relatorios', 'ver'),
  ('hiadv_horas_cliente', 'horas', 'ver'), ('hiadv_horas_lancar', 'horas', 'criar'), ('hiadv_horas_editar', 'horas', 'editar'), ('hiadv_horas_remover', 'horas', 'excluir'),
  ('hiadv_exportar', 'exportar', 'exportar'),
  ('hiadv_leads', 'atendimentos', 'ver'), ('hiadv_lead_salvar', 'atendimentos', 'editar'), ('hiadv_lead_etapa', 'atendimentos', 'editar'), ('hiadv_lead_converter', 'atendimentos', 'editar'),
  ('hiadv_cliente_criar', 'clientes', 'criar'), ('hiadv_cliente_editar', 'clientes', 'editar'), ('hiadv_cliente_dados_salvar', 'clientes', 'editar'),
  ('hiadv_cliente_arquivar', 'clientes', 'excluir'), ('hiadv_clientes_importar', 'clientes', 'criar'),
  ('hiadv_caso_criar', 'casos', 'criar'), ('hiadv_caso_arquivar', 'casos', 'excluir'),
  ('hiadv_tarefa_arquivar', 'tarefas', 'excluir'),
  ('integracoes_listar', 'integracoes', 'ver'), ('integracao_salvar', 'integracoes', 'editar'), ('integracao_chave_salvar', 'integracoes', 'editar'), ('integracao_chave_remover', 'integracoes', 'editar'),
  ('hiadv_portal_gerar', 'portal', 'criar'), ('hiadv_portal_revogar', 'portal', 'editar'),
  ('biblioteca_salvar', 'documentos', 'criar'), ('biblioteca_retirar', 'documentos', 'excluir')
on conflict (funcao) do update set modulo = excluded.modulo, acao = excluded.acao;
revoke all on public.hiadv_guardas from anon, authenticated;

create or replace function public.hiadv_aplicar_guardas() returns int
language plpgsql security definer set search_path to 'public' as $fn$
declare g record; f record; base text; chamada text; corpo text; n int := 0;
begin
  for g in select * from public.hiadv_guardas loop
    for f in select p.oid, p.proname, p.proretset, pg_get_function_arguments(p.oid) args, pg_get_function_identity_arguments(p.oid) ident,
                    pg_get_function_result(p.oid) res, p.proargnames, p.proargmodes, p.pronargs, p.provariadic
             from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = g.funcao loop
      if coalesce(obj_description(f.oid, 'pg_proc'), '') = 'hiadv26-guarda' then continue; end if;
      base := g.funcao || '__base';
      -- a função com guarda só é chamada por quem está logado (anon não recebe execução): nenhuma da lista serve o site público
      execute format('drop function if exists public.%I(%s)', base, f.ident);
      execute format('alter function public.%I(%s) rename to %I', g.funcao, f.ident, base);
      execute format('revoke all on function public.%I(%s) from public, anon, authenticated', base, f.ident);
      -- argumentos de entrada, pela posição ($1, $2…): funciona com ou sem nome
      select coalesce(string_agg(case when f.provariadic <> 0 and i = f.pronargs then 'variadic $' || i else '$' || i end, ', ' order by i), '')
        into chamada from generate_series(1, f.pronargs) i;
      corpo := case
        when f.res = 'void' then format('perform public.%I(%s); return;', base, chamada)
        when f.proretset then format('return query select * from public.%I(%s);', base, chamada)
        else format('return public.%I(%s);', base, chamada) end;
      execute format($w$create function public.%I(%s) returns %s language plpgsql security definer set search_path to 'public' as $b$
        begin perform public.hiadv_exigir(%L, %L); %s end $b$ $w$, g.funcao, f.args, f.res, g.modulo, g.acao, corpo);
      execute format('comment on function public.%I(%s) is %L', g.funcao, f.ident, 'hiadv26-guarda');
      execute format('grant execute on function public.%I(%s) to authenticated', g.funcao, f.ident);
      n := n + 1;
    end loop;
  end loop;
  return n;
end $fn$;
revoke all on function public.hiadv_aplicar_guardas() from public, anon, authenticated;
select public.hiadv_aplicar_guardas() as guardas_aplicadas;

-- 10) Conferência --------------------------------------------------------------------------------------
create or replace function public.hiadv26_conferir() returns table (item text, situacao text)
language sql stable security definer set search_path to 'public' as $$
  select 'Felipe com acesso de fundador', case when exists (select 1 from public.equipe where email = 'felipe@lanhiadvogados.com.br' and acesso_code) then 'ok' else 'FALTA (e-mail não está na equipe?)' end
  union all select 'is_equipe exige ativo', case when pg_get_functiondef('public.is_equipe()'::regprocedure) ~ 'ativo' then 'ok' else 'FALTA' end
  union all select 'meu_escritorio exige ativo', case when pg_get_functiondef('public.meu_escritorio()'::regprocedure) ~ 'ativo' then 'ok' else 'FALTA' end
  union all select 'guarda: ' || g.funcao, case when exists (select 1 from pg_proc p where p.proname = g.funcao and p.pronamespace = 'public'::regnamespace and obj_description(p.oid, 'pg_proc') = 'hiadv26-guarda') then 'ok'
                                               when not exists (select 1 from pg_proc p where p.proname = g.funcao and p.pronamespace = 'public'::regnamespace) then 'função não existe neste banco'
                                               else 'FALTA' end
    from public.hiadv_guardas g
  union all select 'colaboradores sem matriz', (select count(*)::text from public.equipe e where e.papel in ('colaborador', 'parceiro') and not exists (select 1 from public.equipe_permissoes p where p.email = e.email))
$$;
revoke all on function public.hiadv26_conferir() from public, anon, authenticated;

-- =====================================================================================================
-- REVERTER (descomente e rode tudo de uma vez)
-- =====================================================================================================
-- do $$
-- declare f record;
-- begin
--   for f in select p.oid, p.proname, pg_get_function_identity_arguments(p.oid) ident from pg_proc p
--            where p.pronamespace = 'public'::regnamespace and obj_description(p.oid, 'pg_proc') = 'hiadv26-guarda' loop
--     execute format('drop function public.%I(%s)', f.proname, f.ident);
--     execute format('alter function public.%I(%s) rename to %I', f.proname || '__base', f.ident, f.proname);
--     execute format('grant execute on function public.%I(%s) to authenticated', f.proname, f.ident);
--   end loop;
-- end $$;
-- drop trigger if exists equipe_proteger_papel on public.equipe;
-- drop function if exists public.hiadv_proteger_papel();
-- drop function if exists public.hiadv_aplicar_guardas();
-- drop function if exists public.hiadv26_conferir();
-- drop table if exists public.hiadv_guardas;
-- drop function if exists public.hiadv_acesso_ativo(text, boolean, uuid);
-- drop function if exists public.hiadv_acesso_salvar(text, text, text, jsonb, uuid);
-- drop function if exists public.hiadv_acesso_convidar(text, text, text, text, jsonb, uuid);
-- drop function if exists public.hiadv_outros_adm(uuid, text);
-- drop function if exists public.hiadv_acessos_equipe(uuid);
-- drop function if exists public.hiadv_escritorio_gerido(uuid);
-- drop function if exists public.hiadv_minhas_permissoes();   -- o app volta sozinho ao acesso de antes
-- drop function if exists public.hiadv_exigir(text, text);
-- drop function if exists public.hiadv_escopo(text);
-- drop function if exists public.hiadv_pode(text, text);
-- drop function if exists public.hiadv_gravar_matriz(uuid, text, text, jsonb, text);
-- drop table if exists public.equipe_permissoes;
-- drop function if exists public.hiadv_preset_matriz(text);
-- drop function if exists public.hiadv_limitar_matriz(text, jsonb);
-- drop function if exists public.hiadv_modulos();
-- drop function if exists public.hiadv_sou_fundador();
-- update auth.users u set banned_until = null from public.equipe e where lower(u.email) = e.email and not e.ativo;
-- update public.equipe set ativo = true where not ativo;
-- -- is_equipe/meu_escritorio: tire o trecho "and coalesce(e.ativo, true)" / "and coalesce(ativo, true)" à mão, se quiser.
-- -- Felipe: o acesso_code fica ligado (era decisão de hiadv5). Para desligar: update public.equipe set acesso_code = false where email = 'felipe@lanhiadvogados.com.br';
