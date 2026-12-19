-- HiAdv 85 (19/12/2026): excluir pessoa da equipe e excluir escritório de teste que não contratou.
-- Rodar primeiro no projeto de TESTE e conferir com  select * from public.hiadv85_conferir();
--
-- PESSOA (Configurações › Equipe e acessos, ADM do escritório ou fundador):
--   * Só quem já está DESATIVADO pode ser excluído. Ninguém exclui a si mesmo nem um fundador.
--   * Antes, as tarefas abertas da pessoa passam para outra pessoa ativa do escritório.
--   * O login dela é apagado do Supabase Auth. A linha em equipe fica guardada com excluido_em, para que o nome
--     continue aparecendo no histórico (tarefas, conversas, auditoria). Ela some da tela Equipe e acessos.
--   * O e-mail fica livre: um convite novo (neste ou em outro escritório) tira a linha antiga da equipe e guarda
--     nome e e-mail em equipe_excluidos.
--
-- ESCRITÓRIO DE TESTE (Central do HiAdv, só papel Code):
--   * Só se nunca pagou (nenhum pagamento registrado e nenhuma cobrança paga) e está com o teste vencido ou suspenso.
--   * Pede o nome do escritório digitado igual. Na hora: todos da equipe perdem o acesso, as cobranças em rascunho
--     viram canceladas (as já emitidas no Asaas são canceladas pela função "cobranca", acao cancelar_escritorio)
--     e o escritório vai para "Excluídos" na Central, com Restaurar por 90 dias.
--   * Decisão do Felipe (19/12): passados os 90 dias, tudo é APAGADO DE VEZ (dados, arquivos e logins só daquele
--     escritório). Quem apaga é a função "limpeza", chamada uma vez por dia pelo agendador (bloco no fim).
--     Fica só uma linha em escritorios_apagados (nome e datas) para saber que existiu.
--     É uma exceção à regra da Lixeira (hiadv64), só para escritório que nunca contratou.
--
-- Usa funções que já existem: hiadv_sou_code(), hiadv_escritorio_gerido(), hiadv_outros_adm(), hiadv_limites(),
-- hiadv_gravar_matriz(), hiadv_preset_matriz(), hiadv_oab_normalizar(), meu_escritorio().
-- O app funciona antes deste SQL: os botões avisam que a exclusão ainda não foi ligada no servidor.

-- 1) Colunas e tabelas ---------------------------------------------------------------------------------------
alter table public.equipe add column if not exists excluido_em timestamptz;
alter table public.equipe add column if not exists excluido_por text;
grant select (excluido_em) on public.equipe to authenticated; -- a tabela tem leitura por coluna (ver hiadv55)

create table if not exists public.equipe_excluidos (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  email text not null,
  nome text not null,
  excluido_em timestamptz not null default now(),
  excluido_por text
);
create index if not exists equipe_excluidos_esc on public.equipe_excluidos (escritorio_id);
alter table public.equipe_excluidos enable row level security;
revoke all on public.equipe_excluidos from anon, authenticated;
drop policy if exists "equipe_excluidos leitura" on public.equipe_excluidos;
create policy "equipe_excluidos leitura" on public.equipe_excluidos for select to authenticated using (escritorio_id = public.meu_escritorio());
grant select on public.equipe_excluidos to authenticated;

alter table public.escritorios add column if not exists excluido_em timestamptz;
alter table public.escritorios add column if not exists excluido_por text;
alter table public.escritorios add column if not exists apagar_em date;
alter table public.escritorios add column if not exists excluido_ativos text[];        -- quem estava ativo, para o Restaurar
alter table public.escritorios add column if not exists excluido_situacao text;        -- situação da assinatura antes

create table if not exists public.escritorios_apagados (
  id uuid primary key,
  nome text not null,
  excluido_em timestamptz,
  excluido_por text,
  apagado_em timestamptz not null default now()
);
alter table public.escritorios_apagados enable row level security;
revoke all on public.escritorios_apagados from anon, authenticated;

-- 2) Pessoa: o que ela tem em aberto e a exclusão ---------------------------------------------------------------
create or replace function public.hiadv_acesso_exclusao_previa(p_email text, p_escritorio uuid default null)
returns json language plpgsql stable security definer set search_path to 'public' as $$
declare esc uuid := public.hiadv_escritorio_gerido(p_escritorio); em text := lower(btrim(coalesce(p_email, '')));
begin
  if esc is null then raise exception 'Só o ADM do escritório e os fundadores excluem pessoas.' using errcode = '42501'; end if;
  return json_build_object(
    'tarefas', (select count(*) from public.tarefas where escritorio_id = esc and status = 'aberta' and lower(responsavel) = em));
end $$;
revoke all on function public.hiadv_acesso_exclusao_previa(text, uuid) from public, anon;
grant execute on function public.hiadv_acesso_exclusao_previa(text, uuid) to authenticated;

create or replace function public.hiadv_acesso_excluir(p_email text, p_passar_para text default null, p_escritorio uuid default null)
returns json language plpgsql security definer set search_path to 'public', 'auth' as $$
declare esc uuid := public.hiadv_escritorio_gerido(p_escritorio); eu text := lower(auth.jwt() ->> 'email');
        em text := lower(btrim(coalesce(p_email, ''))); para text := lower(btrim(coalesce(p_passar_para, ''))); a record; n int := 0;
begin
  if esc is null then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório e os fundadores excluem pessoas.'); end if;
  select * into a from public.equipe where email = em and escritorio_id = esc;
  if not found or a.excluido_em is not null then return json_build_object('ok', false, 'erro', 'Pessoa não encontrada neste escritório.'); end if;
  if a.papel = 'code' or coalesce(a.acesso_code, false) then return json_build_object('ok', false, 'erro', 'Fundador não é excluído por aqui.'); end if;
  if a.email = eu then return json_build_object('ok', false, 'erro', 'Você não pode excluir a si mesmo.'); end if;
  if coalesce(a.ativo, true) then return json_build_object('ok', false, 'erro', 'Desative a pessoa antes de excluir.'); end if;
  if exists (select 1 from public.tarefas where escritorio_id = esc and status = 'aberta' and lower(responsavel) = em) then
    if para = '' then return json_build_object('ok', false, 'erro', 'Escolha para quem passar as tarefas abertas.'); end if;
    if para = em or not exists (select 1 from public.equipe where email = para and escritorio_id = esc and coalesce(ativo, true) and excluido_em is null) then
      return json_build_object('ok', false, 'erro', 'Escolha uma pessoa ativa deste escritório para receber as tarefas.'); end if;
    update public.tarefas set responsavel = para where escritorio_id = esc and status = 'aberta' and lower(responsavel) = em;
    get diagnostics n = row_count;
  end if;
  delete from public.equipe_permissoes where email = em and escritorio_id = esc;
  update public.equipe set excluido_em = now(), excluido_por = eu, ativo = false where email = em;
  -- apaga o login. Se algo no banco ainda apontar para ele, o login fica só bloqueado (desativar já bloqueou).
  begin
    delete from auth.users where lower(email) = em;
  exception when others then
    raise notice 'Login mantido bloqueado: %', sqlerrm;
    update auth.users set banned_until = 'infinity'::timestamptz where lower(email) = em;
  end;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (eu, 'equipe', 'membro excluído' || case when n > 0 then format(' (%s tarefa(s) passada(s) para %s)', n, para) else '' end, em, esc);
  return json_build_object('ok', true, 'tarefas', n);
end $$;
revoke all on function public.hiadv_acesso_excluir(text, text, uuid) from public, anon;
grant execute on function public.hiadv_acesso_excluir(text, text, uuid) to authenticated;

-- Convite e escritório novo: um e-mail de pessoa excluída volta a ficar livre.
create or replace function public.hiadv_liberar_email_excluido(p_email text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare a record;
begin
  select * into a from public.equipe where email = lower(btrim(p_email)) and excluido_em is not null;
  if not found then return; end if;
  insert into public.equipe_excluidos (escritorio_id, email, nome, excluido_em, excluido_por) values (a.escritorio_id, a.email, a.nome, a.excluido_em, a.excluido_por);
  delete from public.equipe where email = a.email;
end $$;
revoke all on function public.hiadv_liberar_email_excluido(text) from public, anon, authenticated;

-- Mesmo corpo do hiadv36, com a liberação do e-mail excluído no começo.
create or replace function public.hiadv_acesso_convidar(p_email text, p_nome text, p_papel text, p_preset text, p_permissoes jsonb, p_escritorio uuid DEFAULT NULL::uuid)
returns json language plpgsql security definer set search_path to 'public' as $function$
declare esc uuid := public.hiadv_escritorio_gerido(p_escritorio); eu text := lower(auth.jwt() ->> 'email');
        em text := lower(btrim(coalesce(p_email, ''))); nm text := btrim(coalesce(p_nome, '')); outro uuid; lim jsonb; n_total int; n_gest int;
begin
  if esc is null then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório e os fundadores convidam pessoas.'); end if;
  if em !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then return json_build_object('ok', false, 'erro', 'Escreva um e-mail válido.'); end if;
  if length(nm) < 2 then return json_build_object('ok', false, 'erro', 'Escreva o nome da pessoa.'); end if;
  if p_papel not in ('master', 'colaborador', 'parceiro') then return json_build_object('ok', false, 'erro', 'Papel inválido.'); end if;
  perform public.hiadv_liberar_email_excluido(em);
  select escritorio_id into outro from public.equipe where email = em;
  if found then
    return json_build_object('ok', false, 'erro', case when outro = esc then 'Essa pessoa já está na equipe.' else 'Esse e-mail já está em outro escritório do HiAdv.' end);
  end if;
  if not public.hiadv_sou_code() then
    lim := public.hiadv_limites(esc);
    select count(*), count(*) filter (where papel = 'master') into n_total, n_gest from public.equipe where escritorio_id = esc and coalesce(ativo, true) and papel in ('master', 'colaborador', 'parceiro');
    if p_papel = 'master' and (lim ->> 'gestores') is not null and n_gest >= (lim ->> 'gestores')::int then
      return json_build_object('ok', false, 'erro', format('O plano permite até %s gestor(es). Convide como colaborador ou mude de plano.', lim ->> 'gestores'));
    end if;
    if (lim ->> 'total') is not null and n_total >= (lim ->> 'total')::int then
      return json_build_object('ok', false, 'erro', format('O plano permite até %s acessos. Desative alguém ou mude de plano.', lim ->> 'total'));
    end if;
  end if;
  insert into public.equipe (email, nome, papel, escritorio_id, admin, ativo, preset, convidado_por)
  values (em, nm, p_papel, esc, false, true, case when p_papel = 'master' then null else coalesce(nullif(p_preset, ''), 'personalizado') end, eu);
  perform public.hiadv_gravar_matriz(esc, em, p_papel,
    case when p_permissoes is null or p_permissoes = '{}'::jsonb then public.hiadv_preset_matriz(coalesce(nullif(p_preset, 'personalizado'), 'padrao')) else p_permissoes end, eu);
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'equipe', 'convite: ' || nm || ' (' || p_papel || ', ' || coalesce(p_preset, '-') || ')', em, esc);
  return json_build_object('ok', true);
end $function$;

-- Mesmo corpo do hiadv36, com a liberação do e-mail excluído antes da conferência.
create or replace function public.hiadv_central_novo(p jsonb)
returns json language plpgsql security definer set search_path to 'public' as $function$
declare v_email text := lower(auth.jwt() ->> 'email'); v_nome text := btrim(coalesce(p ->> 'nome', ''));
  v_master text := lower(btrim(coalesce(p ->> 'master_email', ''))); v_mnome text := btrim(coalesce(p ->> 'master_nome', ''));
  v_plano text := coalesce(p ->> 'plano', 'senior'); v_id uuid;
begin
  if not public.hiadv_sou_code() then return json_build_object('ok', false, 'erro', 'Só o papel Code cria escritórios.'); end if;
  if length(v_nome) < 2 or length(v_nome) > 160 then return json_build_object('ok', false, 'erro', 'Informe o nome do escritório.'); end if;
  if v_master !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return json_build_object('ok', false, 'erro', 'E-mail do Gestor Master inválido.'); end if;
  if length(v_mnome) < 2 then return json_build_object('ok', false, 'erro', 'Informe o nome do Gestor Master.'); end if;
  if v_plano not in ('pro', 'premium', 'senior', 'supremo') then return json_build_object('ok', false, 'erro', 'Plano inválido.'); end if;
  perform public.hiadv_liberar_email_excluido(v_master);
  if exists (select 1 from public.equipe where email = v_master) then return json_build_object('ok', false, 'erro', 'Este e-mail já tem acesso a um escritório.'); end if;
  insert into public.escritorios (nome, cidade, oabs_master) values (v_nome, nullif(btrim(coalesce(p ->> 'cidade', '')), ''),
    case when nullif(btrim(coalesce(p ->> 'oab', '')), '') is null then '{}' else array[coalesce(public.hiadv_oab_normalizar(p ->> 'oab'), left(btrim(p ->> 'oab'), 20))] end)
  returning id into v_id;
  insert into public.equipe (email, nome, admin, papel, escritorio_id) values (v_master, v_mnome, true, 'master', v_id);
  insert into public.escritorio_assinatura (escritorio_id, plano, situacao, fundador, teste_ate, atualizado_por)
  values (v_id, v_plano, 'teste', coalesce((p ->> 'fundador')::boolean, false), current_date + 90, v_email);
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'central', 'criou o escritório com ' || v_master, v_id::text, v_id);
  return json_build_object('ok', true, 'id', v_id);
end $function$;

-- Mesmo corpo do hiadv26, sem as pessoas excluídas na lista.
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
    from public.equipe e where e.escritorio_id = esc and e.excluido_em is null), '[]'::json);
end $$;
grant execute on function public.hiadv_acessos_equipe(uuid) to authenticated;

-- Mesmo corpo do hiadv26, recusando reativar quem foi excluído (o login já foi apagado: precisa de convite novo).
create or replace function public.hiadv_acesso_ativo(p_email text, p_ativo boolean, p_escritorio uuid default null) returns json
language plpgsql security definer set search_path to 'public', 'auth' as $$
declare esc uuid := public.hiadv_escritorio_gerido(p_escritorio); eu text := lower(auth.jwt() ->> 'email'); a record;
begin
  if esc is null then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório e os fundadores desativam pessoas.'); end if;
  select * into a from public.equipe where email = lower(p_email) and escritorio_id = esc;
  if not found then return json_build_object('ok', false, 'erro', 'Pessoa não encontrada neste escritório.'); end if;
  if a.excluido_em is not null then return json_build_object('ok', false, 'erro', 'Esta pessoa foi excluída. Para ela voltar, faça um convite novo.'); end if;
  if (a.papel = 'code' or a.acesso_code) and not public.hiadv_sou_code() then
    return json_build_object('ok', false, 'erro', 'O acesso de fundador só é alterado pela administração do HiAdv.'); end if;
  if not p_ativo and a.email = eu then return json_build_object('ok', false, 'erro', 'Você não pode desativar a si mesmo.'); end if;
  if not p_ativo and a.papel = 'master' and public.hiadv_outros_adm(esc, a.email) = 0 then
    return json_build_object('ok', false, 'erro', 'O escritório precisa de pelo menos um ADM ativo. Promova outra pessoa antes.'); end if;
  update public.equipe set ativo = p_ativo,
         desativado_em = case when p_ativo then null else now() end,
         desativado_por = case when p_ativo then null else eu end
   where email = a.email;
  begin
    update auth.users set banned_until = case when p_ativo then null else 'infinity'::timestamptz end where lower(email) = a.email;
  exception when others then raise notice 'Não deu para bloquear o login no Auth: %', sqlerrm;
  end;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (eu, 'equipe', case when p_ativo then 'membro reativado' else 'membro desativado (histórico mantido)' end, a.email, esc);
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_acesso_ativo(text, boolean, uuid) to authenticated;

-- 3) Escritório de teste: quem pode sair, a exclusão e o Restaurar ---------------------------------------------
-- Pode excluir: nunca pagou e está com o teste vencido ou suspenso.
create or replace function public.hiadv_teste_excluivel(p_id uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.escritorio_assinatura a where a.escritorio_id = p_id
                   and (a.situacao = 'suspenso' or (a.situacao = 'teste' and a.teste_ate is not null and a.teste_ate < current_date)))
     and not exists (select 1 from public.escritorio_pagamentos where escritorio_id = p_id)
     and not exists (select 1 from public.hiadv_cobrancas where escritorio_id = p_id and status = 'paga')
$$;
revoke all on function public.hiadv_teste_excluivel(uuid) from public, anon, authenticated;

-- Testes parados (podem ser excluídos) e os excluídos que ainda dá para restaurar.
create or replace function public.hiadv_central_testes() returns json
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.hiadv_sou_code() then raise exception 'Só o papel Code abre a Central.' using errcode = 'P0403'; end if;
  return json_build_object(
    'parados', coalesce((select json_agg(json_build_object(
        'id', e.id, 'nome', e.nome, 'cidade', e.cidade, 'situacao', a.situacao, 'teste_ate', a.teste_ate,
        'ultimo_uso', (select max(em) from public.auditoria where escritorio_id = e.id),
        'pessoas', (select count(*) from public.equipe where escritorio_id = e.id and excluido_em is null),
        'clientes', (select count(*) from public.clientes where escritorio_id = e.id)) order by a.teste_ate nulls first, e.nome)
      from public.escritorios e join public.escritorio_assinatura a on a.escritorio_id = e.id
      where e.excluido_em is null and public.hiadv_teste_excluivel(e.id)), '[]'::json),
    'excluidos', coalesce((select json_agg(json_build_object(
        'id', e.id, 'nome', e.nome, 'cidade', e.cidade, 'excluido_em', e.excluido_em, 'excluido_por', e.excluido_por, 'apagar_em', e.apagar_em) order by e.apagar_em)
      from public.escritorios e where e.excluido_em is not null), '[]'::json));
end $$;
revoke all on function public.hiadv_central_testes() from public, anon;
grant execute on function public.hiadv_central_testes() to authenticated;

create or replace function public.hiadv_central_excluir_teste(p_id uuid, p_nome text)
returns json language plpgsql security definer set search_path to 'public', 'auth' as $$
declare eu text := lower(auth.jwt() ->> 'email'); e record; ativos text[]; sit text;
begin
  if not public.hiadv_sou_code() then return json_build_object('ok', false, 'erro', 'Só a administração do HiAdv exclui escritórios.'); end if;
  select * into e from public.escritorios where id = p_id for update;
  if not found or e.excluido_em is not null then return json_build_object('ok', false, 'erro', 'Escritório não encontrado.'); end if;
  if exists (select 1 from public.equipe where email = eu and escritorio_id = p_id) then
    return json_build_object('ok', false, 'erro', 'Você não pode excluir o escritório em que você está.'); end if;
  if not public.hiadv_teste_excluivel(p_id) then
    return json_build_object('ok', false, 'erro', 'Só dá para excluir escritório que nunca pagou e está com o teste vencido ou suspenso.'); end if;
  if lower(btrim(coalesce(p_nome, ''))) <> lower(btrim(e.nome)) then
    return json_build_object('ok', false, 'erro', 'Digite o nome do escritório exatamente como aparece.'); end if;
  select coalesce(array_agg(email), '{}') into ativos from public.equipe where escritorio_id = p_id and coalesce(ativo, true) and excluido_em is null;
  select situacao into sit from public.escritorio_assinatura where escritorio_id = p_id;
  update public.escritorios set excluido_em = now(), excluido_por = eu, apagar_em = current_date + 90, excluido_ativos = ativos, excluido_situacao = sit where id = p_id;
  update public.escritorio_assinatura set situacao = 'suspenso', atualizado_em = now(), atualizado_por = eu where escritorio_id = p_id;
  update public.equipe set ativo = false, desativado_em = now(), desativado_por = eu where escritorio_id = p_id and email = any(ativos);
  begin
    update auth.users set banned_until = 'infinity'::timestamptz where lower(email) = any(ativos);
  exception when others then raise notice 'Não deu para bloquear os logins: %', sqlerrm;
  end;
  update public.hiadv_cobrancas set status = 'cancelada', atualizado_em = now() where escritorio_id = p_id and status in ('rascunho', 'erro');
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (eu, 'central', 'escritório de teste excluído (apaga de vez em ' || to_char(current_date + 90, 'DD/MM/YYYY') || ')', p_id::text, p_id);
  return json_build_object('ok', true, 'apagar_em', current_date + 90,
    'cobrancas_asaas', (select count(*) from public.hiadv_cobrancas where escritorio_id = p_id and asaas_id is not null and status in ('emitida', 'vencida')));
end $$;
revoke all on function public.hiadv_central_excluir_teste(uuid, text) from public, anon;
grant execute on function public.hiadv_central_excluir_teste(uuid, text) to authenticated;

create or replace function public.hiadv_central_restaurar_teste(p_id uuid)
returns json language plpgsql security definer set search_path to 'public', 'auth' as $$
declare eu text := lower(auth.jwt() ->> 'email'); e record;
begin
  if not public.hiadv_sou_code() then return json_build_object('ok', false, 'erro', 'Só a administração do HiAdv restaura escritórios.'); end if;
  select * into e from public.escritorios where id = p_id for update;
  if not found or e.excluido_em is null then return json_build_object('ok', false, 'erro', 'Este escritório não está entre os excluídos.'); end if;
  if e.apagar_em <= current_date then return json_build_object('ok', false, 'erro', 'O prazo de 90 dias acabou.'); end if;
  update public.equipe set ativo = true, desativado_em = null, desativado_por = null
   where escritorio_id = p_id and email = any(coalesce(e.excluido_ativos, '{}')) and excluido_em is null;
  begin
    update auth.users set banned_until = null where lower(email) = any(coalesce(e.excluido_ativos, '{}'));
  exception when others then raise notice 'Não deu para liberar os logins: %', sqlerrm;
  end;
  update public.escritorio_assinatura set situacao = coalesce(e.excluido_situacao, 'teste'), atualizado_em = now(), atualizado_por = eu where escritorio_id = p_id;
  update public.escritorios set excluido_em = null, excluido_por = null, apagar_em = null, excluido_ativos = null, excluido_situacao = null where id = p_id;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'central', 'escritório de teste restaurado', p_id::text, p_id);
  return json_build_object('ok', true);
end $$;
revoke all on function public.hiadv_central_restaurar_teste(uuid) from public, anon;
grant execute on function public.hiadv_central_restaurar_teste(uuid) to authenticated;

-- 4) Asaas: cobranças já emitidas de um escritório excluído (só a função "cobranca", com service_role) -----------
create or replace function public.cobranca_abertas_excluido(p_esc uuid) returns json
language sql stable security definer set search_path to 'public' as $$
  select coalesce(json_agg(json_build_object('id', c.id, 'asaas_id', c.asaas_id)), '[]'::json)
    from public.hiadv_cobrancas c join public.escritorios e on e.id = c.escritorio_id
   where c.escritorio_id = p_esc and e.excluido_em is not null and c.asaas_id is not null and c.status in ('emitida', 'vencida')
$$;
create or replace function public.cobranca_marcar_cancelada(p_id uuid) returns void
language sql security definer set search_path to 'public' as $$
  update public.hiadv_cobrancas set status = 'cancelada', atualizado_em = now() where id = p_id and status in ('emitida', 'vencida')
$$;
revoke all on function public.cobranca_abertas_excluido(uuid), public.cobranca_marcar_cancelada(uuid) from public, anon, authenticated;
grant execute on function public.cobranca_abertas_excluido(uuid), public.cobranca_marcar_cancelada(uuid) to service_role;

-- 5) Apagar de vez depois dos 90 dias (só a função "limpeza", com service_role) ---------------------------------
create or replace function public.limpeza_escritorios_vencidos() returns json
language sql stable security definer set search_path to 'public' as $$
  select coalesce(json_agg(id), '[]'::json) from public.escritorios where excluido_em is not null and apagar_em <= current_date
$$;

-- Arquivos guardados com o id do escritório no começo do caminho (a função apaga pelo Storage, não por SQL).
create or replace function public.limpeza_arquivos(p_esc uuid) returns json
language sql stable security definer set search_path to 'public', 'storage' as $$
  select coalesce(json_agg(json_build_object('bucket', o.bucket_id, 'nome', o.name)), '[]'::json)
    from storage.objects o
   where o.name like p_esc::text || '/%'
     and exists (select 1 from public.escritorios where id = p_esc and excluido_em is not null and apagar_em <= current_date)
$$;

create or replace function public.limpeza_apagar_escritorio(p_esc uuid) returns json
language plpgsql security definer set search_path to 'public', 'auth' as $$
declare e record; t record; emails text[]; volta int; faltou boolean; apagados int := 0; n int;
begin
  select * into e from public.escritorios where id = p_esc for update;
  if not found or e.excluido_em is null or e.apagar_em > current_date then return json_build_object('ok', false, 'erro', 'Ainda não é hora de apagar.'); end if;
  if exists (select 1 from public.escritorio_pagamentos where escritorio_id = p_esc)
     or exists (select 1 from public.hiadv_cobrancas where escritorio_id = p_esc and status = 'paga') then
    return json_build_object('ok', false, 'erro', 'Este escritório tem pagamento registrado: não apaga.'); end if;
  select coalesce(array_agg(email), '{}') into emails from public.equipe where escritorio_id = p_esc;
  emails := emails || coalesce((select array_agg(email) from public.equipe_excluidos where escritorio_id = p_esc), '{}');
  -- logins só deste escritório (o e-mail de uma pessoa que hoje está em outro escritório fica)
  begin
    delete from auth.users u where lower(u.email) = any(emails)
       and not exists (select 1 from public.equipe q where q.email = lower(u.email) and q.escritorio_id <> p_esc);
  exception when others then raise notice 'Logins mantidos: %', sqlerrm;
  end;
  -- todas as tabelas com escritorio_id; em mais de uma volta, porque umas dependem das outras
  for volta in 1..8 loop
    faltou := false;
    for t in select c.table_name from information_schema.columns c join information_schema.tables b on b.table_schema = c.table_schema and b.table_name = c.table_name
              where c.table_schema = 'public' and c.column_name = 'escritorio_id' and b.table_type = 'BASE TABLE' and c.table_name <> 'escritorios_apagados' loop
      begin
        execute format('delete from public.%I where escritorio_id = $1', t.table_name) using p_esc;
        get diagnostics n = row_count; apagados := apagados + n;
      exception when foreign_key_violation then faltou := true;
      end;
    end loop;
    exit when not faltou;
  end loop;
  delete from public.escritorios where id = p_esc;
  insert into public.escritorios_apagados (id, nome, excluido_em, excluido_por) values (e.id, e.nome, e.excluido_em, e.excluido_por)
  on conflict (id) do nothing;
  return json_build_object('ok', true, 'linhas', apagados);
end $$;
revoke all on function public.limpeza_escritorios_vencidos(), public.limpeza_arquivos(uuid), public.limpeza_apagar_escritorio(uuid) from public, anon, authenticated;
grant execute on function public.limpeza_escritorios_vencidos(), public.limpeza_arquivos(uuid), public.limpeza_apagar_escritorio(uuid) to service_role;

-- 6) Agendador (rodar depois de publicar a função "limpeza") -----------------------------------------------------
-- Uma vez por dia, às 3h30 de Brasília (6h30 UTC). Usa o segredo do agendador (HIADV_AGENDA_SEGREDO), nunca o service_role.
-- Troque <PROJETO> e <SEGREDO> antes de rodar:
--
-- select cron.schedule('hiadv-limpeza-testes', '30 6 * * *', $c$
--   select net.http_post(url := 'https://<PROJETO>.supabase.co/functions/v1/limpeza',
--     headers := jsonb_build_object('Content-Type', 'application/json', 'x-hiadv-agenda', '<SEGREDO>'),
--     body := '{"agendado":true}'::jsonb) $c$);

-- 7) Conferência (rodar no TESTE depois de aplicar: tudo true) ----------------------------------------------------
create or replace function public.hiadv85_conferir() returns table (item text, ok boolean) language sql stable set search_path = public as $$
  select 'coluna equipe.excluido_em', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'equipe' and column_name = 'excluido_em')
  union all select 'coluna escritorios.apagar_em', exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'escritorios' and column_name = 'apagar_em')
  union all select 'excluir pessoa liberado para a equipe', has_function_privilege('authenticated', 'public.hiadv_acesso_excluir(text,text,uuid)', 'execute')
  union all select 'liberar e-mail fechado', not has_function_privilege('authenticated', 'public.hiadv_liberar_email_excluido(text)', 'execute')
  union all select 'apagar de vez só service_role', not has_function_privilege('authenticated', 'public.limpeza_apagar_escritorio(uuid)', 'execute')
  union all select 'arquivos só service_role', not has_function_privilege('anon', 'public.limpeza_arquivos(uuid)', 'execute')
  union all select 'cancelar no Asaas só service_role', not has_function_privilege('authenticated', 'public.cobranca_abertas_excluido(uuid)', 'execute')
  union all select 'escritorios_apagados fechada', not has_table_privilege('authenticated', 'public.escritorios_apagados', 'select') $$;
-- select * from public.hiadv85_conferir();
