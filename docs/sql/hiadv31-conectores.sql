-- HiAdv 31 (30/11/2026): camada de Conectores (traga sua própria chave/conta).
-- APLICAR SÓ NO PROJETO DE TESTE. Produção só com autorização dos gestores.
-- Segredos: Supabase Vault (vault.create_secret). A tabela não é legível por anon/authenticated;
-- só as RPCs abaixo mexem nela. A credencial só sai do banco para a edge function `conectores` (service_role).
-- Depende de: meu_escritorio(), meu_papel(), is_equipe(), hiadv_pode(text,text), hiadv_sou_code(), tabelas auditoria, processos, movimentacoes.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.escritorio_conectores (
  escritorio_id   uuid not null references public.escritorios(id) on delete cascade,
  conector        text not null check (conector in ('ia_openai','ia_compat','ia_anthropic','ia_gemini','djen_oab','escavador','judit','email_intimacoes','webhook_intimacoes','csv_intimacoes')),
  ativo           boolean not null default false,
  config          jsonb not null default '{}'::jsonb,   -- só campos NÃO secretos (OAB, modelo, endereço base)
  segredo_id      uuid,                                 -- vault.secrets.id
  final           text,                                 -- 4 últimos caracteres, para conferência na tela
  webhook_hash    text unique,                          -- sha256 do token; o token só aparece uma vez
  configurado_por text, configurado_em timestamptz,
  ultimo_teste_em timestamptz, ultimo_teste_ok boolean, ultimo_teste_msg text,
  ultima_captura_em timestamptz, ultima_captura_msg text, ultima_captura_qtd int,
  primary key (escritorio_id, conector)
);
alter table public.escritorio_conectores enable row level security;
revoke all on public.escritorio_conectores from public, anon, authenticated;

-- Publicações que chegaram sem processo cadastrado: ficam numa caixa para ligar depois (nada se perde).
create table if not exists public.publicacoes_sem_processo (
  id bigint generated always as identity primary key,
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  fonte text not null, hash text not null, numero_cnj text, data_hora timestamptz not null,
  tipo text, texto text, criado_em timestamptz not null default now(),
  unique (escritorio_id, hash)
);
alter table public.publicacoes_sem_processo enable row level security;
revoke all on public.publicacoes_sem_processo from public, anon, authenticated;
grant select on public.publicacoes_sem_processo to authenticated;
drop policy if exists psp_ver on public.publicacoes_sem_processo;
create policy psp_ver on public.publicacoes_sem_processo for select to authenticated
  using (escritorio_id = public.meu_escritorio() and public.hiadv_pode('publicacoes', 'ver'));

create or replace function public.hiadv31_sou_adm() returns boolean language sql stable security definer set search_path to 'public' as
$$ select public.is_equipe() and (public.hiadv_sou_code() or coalesce(public.meu_papel(), '') in ('master', 'code')) $$;

-- Campos de configuração aceitos por conector (o resto é descartado).
create or replace function public.hiadv31_campos_config(p_conector text) returns text[] language sql immutable as $$
  select case p_conector
    when 'ia_openai' then array['modelo'] when 'ia_anthropic' then array['modelo'] when 'ia_gemini' then array['modelo']
    when 'ia_compat' then array['modelo', 'base_url']
    when 'djen_oab' then array['oab'] when 'escavador' then array['oab'] when 'judit' then array['oab']
    else array[]::text[] end $$;
create or replace function public.hiadv31_usa_segredo(p_conector text) returns boolean language sql immutable as
$$ select p_conector in ('ia_openai','ia_compat','ia_anthropic','ia_gemini','escavador','judit') $$;

-- Lista para a tela (só ADM/fundador). Nunca devolve o segredo.
create or replace function public.conectores_listar() returns json language sql stable security definer set search_path to 'public' as $$
  select case when not public.hiadv31_sou_adm() then '[]'::json else coalesce((
    select json_agg(json_build_object('conector', c.conector, 'ativo', c.ativo, 'config', c.config, 'tem_segredo', c.segredo_id is not null,
      'final', c.final, 'tem_webhook', c.webhook_hash is not null, 'configurado_em', c.configurado_em, 'configurado_por', c.configurado_por,
      'ultimo_teste_em', c.ultimo_teste_em, 'ultimo_teste_ok', c.ultimo_teste_ok, 'ultimo_teste_msg', c.ultimo_teste_msg,
      'ultima_captura_em', c.ultima_captura_em, 'ultima_captura_msg', c.ultima_captura_msg, 'ultima_captura_qtd', c.ultima_captura_qtd) order by c.conector)
    from public.escritorio_conectores c where c.escritorio_id = public.meu_escritorio()), '[]'::json) end $$;

-- Salva configuração e (opcional) segredo. p_segredo null = mantém o atual. Só uma IA própria ativa por vez é responsabilidade da tela.
create or replace function public.conector_salvar(p_conector text, p_config jsonb, p_segredo text default null)
returns json language plpgsql security definer set search_path to 'public', 'vault' as $$
declare v_email text := lower(auth.jwt() ->> 'email'); v_esc uuid := public.meu_escritorio(); v_seg uuid;
        v_cfg jsonb := '{}'::jsonb; k text; s text := btrim(coalesce(p_segredo, ''));
begin
  if not public.hiadv31_sou_adm() or v_esc is null then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório conecta ferramentas.'); end if;
  if p_conector not in ('ia_openai','ia_compat','ia_anthropic','ia_gemini','djen_oab','escavador','judit','email_intimacoes','webhook_intimacoes','csv_intimacoes') then
    return json_build_object('ok', false, 'erro', 'Conector desconhecido.'); end if;
  foreach k in array public.hiadv31_campos_config(p_conector) loop
    if p_config ? k then v_cfg := v_cfg || jsonb_build_object(k, left(btrim(p_config ->> k), 300)); end if;
  end loop;
  if v_cfg ? 'base_url' and (v_cfg ->> 'base_url') !~ '^https://[a-z0-9.-]+\.[a-z]{2,}(/[A-Za-z0-9._/-]*)?$' then
    return json_build_object('ok', false, 'erro', 'Endereço precisa começar com https:// e ser um domínio público.'); end if;
  if s <> '' then
    if not public.hiadv31_usa_segredo(p_conector) then return json_build_object('ok', false, 'erro', 'Este conector não usa chave.'); end if;
    if length(s) < 16 or length(s) > 600 or s ~ '\s' then return json_build_object('ok', false, 'erro', 'A chave não parece válida.'); end if;
    if p_conector = 'ia_anthropic' and s !~ '^sk-ant-' then return json_build_object('ok', false, 'erro', 'A chave da Anthropic começa com sk-ant-.'); end if;
    select segredo_id into v_seg from public.escritorio_conectores where escritorio_id = v_esc and conector = p_conector;
    if v_seg is null then v_seg := vault.create_secret(json_build_object('chave', s)::text, 'hiadv31_' || p_conector || '_' || v_esc::text, 'Conector ' || p_conector);
    else perform vault.update_secret(v_seg, json_build_object('chave', s)::text); end if;
  end if;
  insert into public.escritorio_conectores (escritorio_id, conector, config, segredo_id, final, configurado_por, configurado_em)
  values (v_esc, p_conector, v_cfg, v_seg, case when s <> '' then right(s, 4) end, v_email, now())
  on conflict (escritorio_id, conector) do update set config = excluded.config,
    segredo_id = coalesce(excluded.segredo_id, public.escritorio_conectores.segredo_id),
    final = coalesce(excluded.final, public.escritorio_conectores.final),
    configurado_por = v_email, configurado_em = now(), ultimo_teste_ok = case when s <> '' then null else public.escritorio_conectores.ultimo_teste_ok end;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'conector', case when s <> '' then 'salvou credencial' else 'salvou configuração' end, p_conector, v_esc);
  return json_build_object('ok', true, 'final', case when s <> '' then right(s, 4) end);
end $$;

create or replace function public.conector_ativar(p_conector text, p_ativo boolean)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_email text := lower(auth.jwt() ->> 'email'); v_esc uuid := public.meu_escritorio(); c record;
begin
  if not public.hiadv31_sou_adm() then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório liga conectores.'); end if;
  select * into c from public.escritorio_conectores where escritorio_id = v_esc and conector = p_conector;
  if c is null then return json_build_object('ok', false, 'erro', 'Configure o conector antes.'); end if;
  if p_ativo and public.hiadv31_usa_segredo(p_conector) and c.segredo_id is null then return json_build_object('ok', false, 'erro', 'Salve a chave antes de ligar.'); end if;
  if p_ativo and p_conector like 'ia\_%' then  -- uma IA própria por vez
    update public.escritorio_conectores set ativo = false where escritorio_id = v_esc and conector like 'ia\_%' and conector <> p_conector;
  end if;
  update public.escritorio_conectores set ativo = p_ativo where escritorio_id = v_esc and conector = p_conector;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'conector', case when p_ativo then 'ligou' else 'desligou' end, p_conector, v_esc);
  return json_build_object('ok', true);
end $$;

-- Desconectar: apaga o segredo do cofre e a linha.
create or replace function public.conector_remover(p_conector text)
returns json language plpgsql security definer set search_path to 'public', 'vault' as $$
declare v_email text := lower(auth.jwt() ->> 'email'); v_esc uuid := public.meu_escritorio(); v_seg uuid;
begin
  if not public.hiadv31_sou_adm() then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório desconecta.'); end if;
  delete from public.escritorio_conectores where escritorio_id = v_esc and conector = p_conector returning segredo_id into v_seg;
  if v_seg is not null then delete from vault.secrets where id = v_seg; end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'conector', 'desconectou', p_conector, v_esc);
  return json_build_object('ok', true);
end $$;

-- Gera (ou troca) o endereço de recebimento. O token aparece só nesta resposta.
create or replace function public.conector_webhook_gerar(p_conector text)
returns json language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare v_email text := lower(auth.jwt() ->> 'email'); v_esc uuid := public.meu_escritorio(); v_tok text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not public.hiadv31_sou_adm() then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório gera o endereço.'); end if;
  if p_conector not in ('email_intimacoes', 'webhook_intimacoes') then return json_build_object('ok', false, 'erro', 'Este conector não recebe envios.'); end if;
  insert into public.escritorio_conectores (escritorio_id, conector, ativo, webhook_hash, configurado_por, configurado_em)
  values (v_esc, p_conector, true, encode(extensions.digest(v_tok, 'sha256'), 'hex'), v_email, now())
  on conflict (escritorio_id, conector) do update set webhook_hash = excluded.webhook_hash, ativo = true, configurado_por = v_email, configurado_em = now();
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'conector', 'gerou endereço de recebimento', p_conector, v_esc);
  return json_build_object('ok', true, 'token', v_tok);
end $$;

-- Porta de entrada da edge function para quem está logado: confere papel/permissão por ação.
create or replace function public.conector_preparar(p_acao text, p_conector text)
returns json language plpgsql stable security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio();
begin
  if v_esc is null or not public.is_equipe() then return json_build_object('ok', false, 'erro', 'Entre no HiAdv.'); end if;
  if p_acao in ('testar', 'capturar') and not public.hiadv31_sou_adm() then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório.'); end if;
  if p_acao = 'importar_csv' and not public.hiadv_pode('publicacoes', 'criar') then return json_build_object('ok', false, 'erro', 'Sem acesso a Publicações.'); end if;
  if p_acao = 'conversar' then
    if not public.hiadv_pode('ia', 'criar') then return json_build_object('ok', false, 'erro', 'Sem acesso à IA.'); end if;
    if not exists (select 1 from public.escritorio_conectores where escritorio_id = v_esc and conector = p_conector and ativo) then
      return json_build_object('ok', false, 'erro', 'A IA própria do escritório não está ligada.'); end if;
  end if;
  if p_acao not in ('testar', 'capturar', 'importar_csv', 'conversar') then return json_build_object('ok', false, 'erro', 'Ação desconhecida.'); end if;
  return json_build_object('ok', true, 'escritorio', v_esc);
end $$;

-- Contexto da IA com o login de quem pergunta: padrão negar, só módulos liberados, nada de CPF/saúde.
create or replace function public.conector_ia_contexto() returns json language sql stable security definer set search_path to 'public' as $$
  select json_build_object(
    'tarefas', case when public.hiadv_pode('tarefas', 'ver') then coalesce((select json_agg(json_build_object('titulo', t.titulo, 'prazo', t.prazo, 'tipo', t.tipo, 'status', t.status) order by t.prazo nulls last)
        from (select t.* from public.tarefas t left join public.processos p on p.id = t.processo_id
              where t.status = 'aberta' and t.responsavel = lower(auth.jwt() ->> 'email') and (p.id is null or p.escritorio_id = public.meu_escritorio())
              order by t.prazo nulls last limit 20) t), '[]'::json) else '[]'::json end,
    'resumo', json_build_object(
      'publicacoes_7_dias', case when public.hiadv_pode('publicacoes', 'ver') then (select count(*) from public.movimentacoes m join public.processos p on p.id = m.processo_id
          where p.escritorio_id = public.meu_escritorio() and m.nome like 'Publica%' and m.data_hora > now() - interval '7 days') end))
  where public.is_equipe() $$;

-- ===== Só para a edge function (service_role) =====
create or replace function public.conector_credencial_servidor(p_escritorio uuid, p_conector text)
returns json language sql stable security definer set search_path to 'public', 'vault' as $$
  select json_build_object('config', c.config, 'segredo', (select d.decrypted_secret from vault.decrypted_secrets d where d.id = c.segredo_id))
    from public.escritorio_conectores c where c.escritorio_id = p_escritorio and c.conector = p_conector $$;
-- Sem filtro de `ativo` de propósito: o ADM testa antes de ligar. Captura e IA conferem `ativo`
-- (conectores_para_capturar e conector_preparar); a captura manual também exige ADM.

create or replace function public.conector_registrar_teste(p_escritorio uuid, p_conector text, p_ok boolean, p_msg text)
returns void language sql security definer set search_path to 'public' as $$
  update public.escritorio_conectores set ultimo_teste_em = now(), ultimo_teste_ok = p_ok, ultimo_teste_msg = left(p_msg, 300)
   where escritorio_id = p_escritorio and conector = p_conector;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values ('servidor', 'conector', case when p_ok then 'teste ok' else 'teste falhou' end, p_conector, p_escritorio) $$;

create or replace function public.conector_registrar_captura(p_escritorio uuid, p_conector text, p_ok boolean, p_msg text, p_qtd int)
returns void language sql security definer set search_path to 'public' as $$
  update public.escritorio_conectores set ultima_captura_em = now(), ultima_captura_msg = left(p_msg, 300), ultima_captura_qtd = p_qtd
   where escritorio_id = p_escritorio and conector = p_conector $$;

create or replace function public.conector_webhook_escritorio(p_hash text)
returns json language sql stable security definer set search_path to 'public' as $$
  select json_build_object('escritorio', escritorio_id, 'conector', conector) from public.escritorio_conectores
   where webhook_hash = p_hash and ativo limit 1 $$;

create or replace function public.conectores_para_capturar()
returns table (escritorio uuid, conector text) language sql stable security definer set search_path to 'public' as $$
  select escritorio_id, conector from public.escritorio_conectores where ativo and conector in ('djen_oab', 'escavador', 'judit') $$;

-- Grava publicações normalizadas: liga ao processo do escritório pelo CNJ; sem processo vai para a caixa.
-- Deduplica por (processo_id, hash) em movimentacoes e por (escritorio_id, hash) na caixa.
create or replace function public.conector_publicacoes_gravar(p_escritorio uuid, p_fonte text, p_itens jsonb)
returns json language plpgsql security definer set search_path to 'public' as $$
declare i jsonb; v_proc uuid; v_cnj text; ins int := 0; dup int := 0; sem int := 0; n int;
begin
  for i in select * from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) limit 2000 loop
    v_cnj := nullif(regexp_replace(coalesce(i ->> 'numeroCnj', ''), '\D', '', 'g'), '');
    v_proc := null;
    if v_cnj is not null then select id into v_proc from public.processos where escritorio_id = p_escritorio and numero_cnj = v_cnj limit 1; end if;
    if v_proc is not null then
      insert into public.movimentacoes (processo_id, data_hora, nome, complemento, hash)
      values (v_proc, (i ->> 'dataHora')::timestamptz, left('Publicação oficial: ' || coalesce(i ->> 'tipo', 'comunicação'), 500), left(i ->> 'texto', 4000), left(i ->> 'hash', 200))
      on conflict (processo_id, hash) do nothing;
      get diagnostics n = row_count; if n = 1 then ins := ins + 1; else dup := dup + 1; end if;
    else
      insert into public.publicacoes_sem_processo (escritorio_id, fonte, hash, numero_cnj, data_hora, tipo, texto)
      values (p_escritorio, left(p_fonte, 30), left(i ->> 'hash', 200), v_cnj, (i ->> 'dataHora')::timestamptz, left(i ->> 'tipo', 120), left(i ->> 'texto', 4000))
      on conflict (escritorio_id, hash) do nothing;
      get diagnostics n = row_count; if n = 1 then sem := sem + 1; else dup := dup + 1; end if;
    end if;
  end loop;
  return json_build_object('inseridas', ins, 'duplicadas', dup, 'sem_processo', sem);
end $$;

-- Permissões
do $$ declare f text; begin
  foreach f in array array['public.conectores_listar()', 'public.conector_salvar(text,jsonb,text)', 'public.conector_ativar(text,boolean)',
    'public.conector_remover(text)', 'public.conector_webhook_gerar(text)', 'public.conector_preparar(text,text)', 'public.conector_ia_contexto()'] loop
    execute 'revoke all on function ' || f || ' from public, anon'; execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
  foreach f in array array['public.conector_credencial_servidor(uuid,text)', 'public.conector_registrar_teste(uuid,text,boolean,text)',
    'public.conector_registrar_captura(uuid,text,boolean,text,int)', 'public.conector_webhook_escritorio(text)', 'public.conectores_para_capturar()',
    'public.conector_publicacoes_gravar(uuid,text,jsonb)', 'public.hiadv31_sou_adm()'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated'; execute 'grant execute on function ' || f || ' to service_role';
  end loop;
  grant execute on function public.hiadv31_sou_adm() to authenticated;
end $$;

-- Conferência rápida (rodar no TESTE depois de aplicar): tudo deve vir true.
create or replace function public.hiadv31_conferir() returns table (item text, ok boolean) language sql stable as $$
  select 'tabela fechada para authenticated', not has_table_privilege('authenticated', 'public.escritorio_conectores', 'select')
  union all select 'credencial só service_role', not has_function_privilege('authenticated', 'public.conector_credencial_servidor(uuid,text)', 'execute')
  union all select 'gravar só service_role', not has_function_privilege('authenticated', 'public.conector_publicacoes_gravar(uuid,text,jsonb)', 'execute')
  union all select 'anon sem listar', not has_function_privilege('anon', 'public.conectores_listar()', 'execute') $$;
