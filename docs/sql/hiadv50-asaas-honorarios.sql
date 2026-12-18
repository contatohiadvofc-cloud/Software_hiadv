-- HiAdv 50 (18/12/2026): Asaas do PRÓPRIO escritório para cobrar as parcelas de honorários (boleto + Pix).
-- Liberado a partir do Júnior (recurso "financeiro"), decisão do Felipe em 18/12/2026.
-- 1) Conector "asaas" em escritorio_conectores: chave da API no cofre, ambiente sandbox ou produção, endereço do aviso de pagamento.
-- 2) fin_cobrancas_asaas: uma cobrança por parcela (fin_lancamentos), com link, linha digitável, Pix e situação.
-- 3) Emissão: o banco confere permissão, plano, conector ligado, parcela em aberto e CPF/CNPJ; a função "conectores" fala com o Asaas.
-- 4) Aviso do Asaas: pago dá baixa na parcela ("baixa automática pelo Asaas"); vencida e cancelada só mudam a situação.
-- O Asaas não avisa o cliente sozinho (notificationDisabled): o link vai pelo lembrete que a equipe revisa e envia.
-- Depende do hiadv45. Aplicar primeiro no TESTE (select * from hiadv50_conferir();).

begin;

-- ---------------------------------------------------------------- 1) Conector
alter table public.escritorio_conectores drop constraint if exists escritorio_conectores_conector_check;
alter table public.escritorio_conectores add constraint escritorio_conectores_conector_check check (conector in ('ia_openai','ia_compat','ia_anthropic','ia_gemini','djen_oab','escavador','judit','email_intimacoes','webhook_intimacoes','csv_intimacoes','whatsapp','captacao','protocolo','asaas'));

create or replace function public.hiadv31_campos_config(p_conector text)
returns text[] language sql immutable as $$
  select case p_conector
    when 'ia_openai' then array['modelo'] when 'ia_anthropic' then array['modelo'] when 'ia_gemini' then array['modelo']
    when 'ia_compat' then array['modelo', 'base_url']
    when 'djen_oab' then array['oab'] when 'escavador' then array['oab'] when 'judit' then array['oab']
    when 'whatsapp' then array['phone_number_id', 'numero']
    when 'protocolo' then array['base_url', 'sistema', 'conciliacao', 'juizo_digital', 'tramitacao_agil']
    when 'asaas' then array['ambiente']
    else array[]::text[] end $$;

create or replace function public.hiadv31_usa_segredo(p_conector text)
returns boolean language sql immutable as $$ select p_conector in ('ia_openai','ia_compat','ia_anthropic','ia_gemini','escavador','judit','whatsapp','protocolo','asaas') $$;

do $$
declare def text; novo text;
begin
  -- conector_salvar: aceita "asaas", só com o financeiro no plano e com ambiente sandbox ou producao.
  def := pg_get_functiondef('public.conector_salvar(text, jsonb, text)'::regprocedure);
  novo := replace(def, '''csv_intimacoes'',''whatsapp'',''protocolo'') then', '''csv_intimacoes'',''whatsapp'',''protocolo'',''asaas'') then');
  if novo = def then raise exception 'hiadv50: lista de conectores do conector_salvar não encontrada'; end if;
  def := novo;
  novo := replace(def, '  if s <> '''' then
    if not public.hiadv31_usa_segredo(p_conector)',
  '  if p_conector = ''asaas'' then
    if not public.hiadv_pode(''financeiro'') then return json_build_object(''ok'', false, ''erro'', ''O financeiro não faz parte do plano do escritório.''); end if;
    if coalesce(v_cfg ->> ''ambiente'', '''') not in (''sandbox'', ''producao'') then return json_build_object(''ok'', false, ''erro'', ''Escolha o ambiente: sandbox (teste) ou producao.''); end if;
    if s <> '''' and s !~ ''^\$aact_'' then return json_build_object(''ok'', false, ''erro'', ''A chave da API do Asaas começa com $aact_.''); end if;
  end if;
  if s <> '''' then
    if not public.hiadv31_usa_segredo(p_conector)');
  if novo = def then raise exception 'hiadv50: trecho do segredo no conector_salvar não encontrado'; end if;
  execute novo;

  -- conector_webhook_gerar: o Asaas também recebe endereço (aviso de pagamento).
  def := pg_get_functiondef('public.conector_webhook_gerar(text)'::regprocedure);
  novo := replace(def, '(''email_intimacoes'', ''webhook_intimacoes'', ''whatsapp'', ''captacao'')', '(''email_intimacoes'', ''webhook_intimacoes'', ''whatsapp'', ''captacao'', ''asaas'')');
  if novo = def then raise exception 'hiadv50: lista do conector_webhook_gerar não encontrada'; end if;
  def := novo;
  -- Gerar o endereço do Asaas não liga o conector (quem liga é o ADM, depois de salvar e testar a chave), como no WhatsApp.
  novo := replace(def, 'p_conector <> ''whatsapp'', encode', 'p_conector not in (''whatsapp'', ''asaas''), encode');
  novo := replace(novo, 'ativo = case when p_conector = ''whatsapp'' then', 'ativo = case when p_conector in (''whatsapp'', ''asaas'') then');
  execute novo;
end $$;

-- O aviso do Asaas chega mesmo com o conector desligado (para não perder um pagamento); só o hash é comparado.
create or replace function public.conector_webhook_escritorio(p_hash text)
returns json language sql stable security definer set search_path to 'public' as $function$
  select json_build_object('escritorio', escritorio_id, 'conector', conector, 'ativo', ativo) from public.escritorio_conectores
   where webhook_hash = p_hash and (ativo or conector in ('whatsapp', 'asaas')) limit 1 $function$;

-- ---------------------------------------------------------------- 2) Cobranças das parcelas
create table if not exists public.fin_cobrancas_asaas (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  lancamento_id uuid not null references public.fin_lancamentos(id) on delete cascade,
  ambiente text not null check (ambiente in ('sandbox', 'producao')),
  status text not null default 'emitindo' check (status in ('emitindo', 'emitida', 'paga', 'vencida', 'cancelada', 'erro')),
  valor numeric(12,2) not null, vencimento date not null,
  asaas_id text unique, link_fatura text, link_boleto text, linha_digitavel text, pix_copia text,
  erro text, criado_por text not null, criado_em timestamptz not null default now(), pago_em date, atualizado_em timestamptz not null default now()
);
-- Uma cobrança viva por parcela; cancelada ou com erro libera emitir de novo.
create unique index if not exists fin_cobrancas_asaas_viva on public.fin_cobrancas_asaas (lancamento_id) where status in ('emitindo', 'emitida', 'paga', 'vencida');
create index if not exists fin_cobrancas_asaas_esc on public.fin_cobrancas_asaas (escritorio_id, criado_em desc);
alter table public.fin_cobrancas_asaas enable row level security;
revoke all on public.fin_cobrancas_asaas from anon, authenticated;

-- Cliente do escritório no Asaas (um por ambiente), para não criar o mesmo pagador duas vezes.
create table if not exists public.cliente_asaas (
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  ambiente text not null check (ambiente in ('sandbox', 'producao')),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  asaas_cliente text not null check (asaas_cliente ~ '^cus_[A-Za-z0-9]{6,60}$'),
  criado_em timestamptz not null default now(),
  primary key (cliente_id, ambiente)
);
alter table public.cliente_asaas enable row level security;
revoke all on public.cliente_asaas from anon, authenticated;

create or replace function public.hiadv_fin_cobranca_json(c public.fin_cobrancas_asaas)
returns json language sql stable as $$
  select json_build_object('id', c.id, 'lancamento', c.lancamento_id, 'ambiente', c.ambiente, 'status', c.status, 'valor', c.valor, 'vencimento', c.vencimento,
    'link_fatura', c.link_fatura, 'link_boleto', c.link_boleto, 'linha_digitavel', c.linha_digitavel, 'pix_copia', c.pix_copia, 'erro', c.erro,
    'criado_por', c.criado_por, 'criado_em', c.criado_em, 'pago_em', c.pago_em) $$;

-- Tela do Financeiro: se o Asaas está ligado e a última cobrança de cada parcela do período (ou atrasada).
create or replace function public.hiadv_fin_cobrancas(p_de date, p_ate date)
returns json language plpgsql stable security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio();
begin
  perform public.hiadv_exigir('financeiro', 'ver');
  return json_build_object(
    'ligado', public.hiadv_pode('financeiro') and exists (select 1 from public.escritorio_conectores where escritorio_id = v_esc and conector = 'asaas' and ativo and segredo_id is not null),
    'ambiente', (select config ->> 'ambiente' from public.escritorio_conectores where escritorio_id = v_esc and conector = 'asaas'),
    'itens', coalesce((select json_agg(public.hiadv_fin_cobranca_json(x)) from (
       select distinct on (c.lancamento_id) c.* from public.fin_cobrancas_asaas c join public.fin_lancamentos l on l.id = c.lancamento_id
        where c.escritorio_id = v_esc and ((l.vencimento between p_de and p_ate) or (l.pago_em is null and l.vencimento < p_de))
        order by c.lancamento_id, c.criado_em desc) x), '[]'::json));
end $$;
grant execute on function public.hiadv_fin_cobrancas(date, date) to authenticated;

-- ---------------------------------------------------------------- 3) Emissão (chamada pela função com o login de quem pede)
create or replace function public.hiadv_fin_asaas_preparar(p_lancamento uuid)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_email text := lower(auth.jwt() ->> 'email'); l public.fin_lancamentos; v_cpf text; v_amb text; v_id uuid;
begin
  perform public.hiadv_exigir('financeiro', 'editar');
  if not public.hiadv_pode('financeiro') then return json_build_object('ok', false, 'erro', 'O financeiro não faz parte do plano do escritório.'); end if;
  select config ->> 'ambiente' into v_amb from public.escritorio_conectores where escritorio_id = v_esc and conector = 'asaas' and ativo and segredo_id is not null;
  if v_amb is null then return json_build_object('ok', false, 'erro', 'Ligue o Asaas do escritório em Integrações.'); end if;
  select * into l from public.fin_lancamentos where id = p_lancamento and escritorio_id = v_esc;
  if l.id is null then return json_build_object('ok', false, 'erro', 'Parcela não encontrada.'); end if;
  if l.sentido <> 'entrada' then return json_build_object('ok', false, 'erro', 'Só entradas viram boleto.'); end if;
  if l.pago_em is not null then return json_build_object('ok', false, 'erro', 'Esta parcela já foi recebida.'); end if;
  if l.valor < 5 then return json_build_object('ok', false, 'erro', 'O Asaas só emite a partir de R$ 5,00.'); end if;
  if l.cliente_id is null then return json_build_object('ok', false, 'erro', 'Ligue a parcela a um cliente antes de gerar o boleto.'); end if;
  select regexp_replace(coalesce(cpf, ''), '\D', '', 'g') into v_cpf from public.clientes where id = l.cliente_id and escritorio_id = v_esc;
  if coalesce(v_cpf, '') !~ '^(\d{11}|\d{14})$' then return json_build_object('ok', false, 'erro', 'Cadastre o CPF ou CNPJ do cliente para gerar o boleto.'); end if;
  if exists (select 1 from public.fin_cobrancas_asaas where lancamento_id = l.id and status in ('emitindo', 'emitida', 'paga', 'vencida')) then
    return json_build_object('ok', false, 'erro', 'Esta parcela já tem boleto. Cancele o anterior para gerar outro.'); end if;
  insert into public.fin_cobrancas_asaas (escritorio_id, lancamento_id, ambiente, valor, vencimento, criado_por)
  values (v_esc, l.id, v_amb, l.valor, greatest(l.vencimento, (now() at time zone 'America/Sao_Paulo')::date), v_email) returning id into v_id;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'financeiro', 'pediu boleto no Asaas', left(l.titulo, 200), v_esc);
  return json_build_object('ok', true, 'cobranca', v_id, 'escritorio', v_esc);
exception when unique_violation then
  return json_build_object('ok', false, 'erro', 'Esta parcela já tem boleto. Cancele o anterior para gerar outro.');
end $$;
grant execute on function public.hiadv_fin_asaas_preparar(uuid) to authenticated;

-- Cancelar: só cobrança emitida ou vencida, de parcela do próprio escritório. A função cancela no Asaas antes.
create or replace function public.hiadv_fin_asaas_cancelar_preparar(p_cobranca uuid)
returns json language plpgsql stable security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); c public.fin_cobrancas_asaas;
begin
  perform public.hiadv_exigir('financeiro', 'editar');
  select * into c from public.fin_cobrancas_asaas where id = p_cobranca and escritorio_id = v_esc;
  if c.id is null then return json_build_object('ok', false, 'erro', 'Boleto não encontrado.'); end if;
  if c.status not in ('emitida', 'vencida') or c.asaas_id is null then return json_build_object('ok', false, 'erro', 'Só boleto em aberto pode ser cancelado.'); end if;
  return json_build_object('ok', true, 'escritorio', v_esc, 'asaas_id', c.asaas_id, 'ambiente', c.ambiente);
end $$;
grant execute on function public.hiadv_fin_asaas_cancelar_preparar(uuid) to authenticated;

-- Servidor: dados da parcela e do pagador (CPF só aqui, nunca na tela do Financeiro).
create or replace function public.conector_asaas_contexto(p_cobranca uuid)
returns json language sql stable security definer set search_path to 'public' as $$
  select json_build_object('cobranca', c.id, 'escritorio', c.escritorio_id, 'ambiente', c.ambiente, 'status', c.status, 'valor', c.valor, 'vencimento', c.vencimento,
    'titulo', l.titulo, 'escritorio_nome', (select nome from public.escritorios where id = c.escritorio_id),
    'pagador', json_build_object('id', cl.id, 'nome', cl.nome, 'documento', regexp_replace(coalesce(cl.cpf, ''), '\D', '', 'g'), 'email', cl.email, 'telefone', cl.telefone,
       'asaas_cliente', (select a.asaas_cliente from public.cliente_asaas a where a.cliente_id = cl.id and a.ambiente = c.ambiente)))
    from public.fin_cobrancas_asaas c join public.fin_lancamentos l on l.id = c.lancamento_id join public.clientes cl on cl.id = l.cliente_id
   where c.id = p_cobranca $$;

create or replace function public.conector_asaas_gravar(p_cobranca uuid, p_ok boolean, p_dados jsonb, p_erro text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare c public.fin_cobrancas_asaas; v_cli uuid;
begin
  select * into c from public.fin_cobrancas_asaas where id = p_cobranca;
  if c.id is null or c.status <> 'emitindo' then return; end if;
  if coalesce(p_dados ->> 'asaas_cliente', '') ~ '^cus_[A-Za-z0-9]{6,60}$' then
    select l.cliente_id into v_cli from public.fin_lancamentos l where l.id = c.lancamento_id;
    insert into public.cliente_asaas (cliente_id, ambiente, escritorio_id, asaas_cliente) values (v_cli, c.ambiente, c.escritorio_id, p_dados ->> 'asaas_cliente')
    on conflict (cliente_id, ambiente) do update set asaas_cliente = excluded.asaas_cliente;
  end if;
  if p_ok then
    update public.fin_cobrancas_asaas set status = 'emitida', asaas_id = p_dados ->> 'asaas_id', link_fatura = p_dados ->> 'link_fatura', link_boleto = p_dados ->> 'link_boleto',
      linha_digitavel = p_dados ->> 'linha_digitavel', pix_copia = p_dados ->> 'pix_copia', erro = null, atualizado_em = now() where id = c.id;
  else
    update public.fin_cobrancas_asaas set status = 'erro', erro = left(coalesce(p_erro, 'Falha ao emitir.'), 300), atualizado_em = now() where id = c.id;
  end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values ('asaas', 'financeiro', case when p_ok then 'boleto emitido no Asaas' else 'boleto não emitido' end, left(coalesce(p_erro, c.asaas_id, p_dados ->> 'asaas_id', ''), 200), c.escritorio_id);
end $$;

-- ---------------------------------------------------------------- 4) Aviso do Asaas (webhook) e cancelamento
create or replace function public.conector_asaas_evento(p_escritorio uuid, p_asaas_id text, p_evento text, p_data date)
returns json language plpgsql security definer set search_path to 'public' as $$
declare c public.fin_cobrancas_asaas; v_dia date := coalesce(p_data, (now() at time zone 'America/Sao_Paulo')::date);
begin
  select * into c from public.fin_cobrancas_asaas where asaas_id = p_asaas_id and escritorio_id = p_escritorio;
  if c.id is null then return json_build_object('ok', true, 'ignorado', true); end if;
  if p_evento in ('PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED_IN_CASH') then
    if c.status <> 'paga' then
      update public.fin_cobrancas_asaas set status = 'paga', pago_em = v_dia, atualizado_em = now() where id = c.id;
      -- Baixa na parcela só se ainda estiver em aberto (a baixa manual do escritório prevalece).
      update public.fin_lancamentos set pago_em = v_dia where id = c.lancamento_id and escritorio_id = p_escritorio and pago_em is null;
      insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values ('asaas', 'financeiro', 'baixa automática pelo Asaas', c.asaas_id, p_escritorio);
    end if;
  elsif p_evento = 'PAYMENT_OVERDUE' then
    update public.fin_cobrancas_asaas set status = 'vencida', atualizado_em = now() where id = c.id and status = 'emitida';
  elsif p_evento in ('PAYMENT_DELETED', 'PAYMENT_REFUNDED') then
    -- Estorno de parcela paga: a cobrança fica cancelada, mas a baixa no Financeiro continua para o escritório conferir e desfazer.
    update public.fin_cobrancas_asaas set status = 'cancelada', atualizado_em = now() where id = c.id and (status <> 'paga' or p_evento = 'PAYMENT_REFUNDED');
    insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values ('asaas', 'financeiro', case when p_evento = 'PAYMENT_REFUNDED' then 'boleto estornado no Asaas' else 'boleto cancelado no Asaas' end, c.asaas_id, p_escritorio);
  end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.conector_asaas_cancelado(p_escritorio uuid, p_asaas_id text, p_quem text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  update public.fin_cobrancas_asaas set status = 'cancelada', atualizado_em = now() where asaas_id = p_asaas_id and escritorio_id = p_escritorio and status in ('emitida', 'vencida');
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (coalesce(p_quem, 'equipe'), 'financeiro', 'cancelou boleto no Asaas', p_asaas_id, p_escritorio);
end $$;

do $$
declare f text;
begin
  foreach f in array array['public.conector_asaas_contexto(uuid)', 'public.conector_asaas_gravar(uuid,boolean,jsonb,text)',
    'public.conector_asaas_evento(uuid,text,text,date)', 'public.conector_asaas_cancelado(uuid,text,text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- ---------------------------------------------------------------- Conferência
create or replace function public.hiadv50_conferir()
returns table (item text, ok boolean) language sql stable security definer set search_path to 'public' as $$
  select 'conector asaas aceito', pg_get_constraintdef((select oid from pg_constraint where conname = 'escritorio_conectores_conector_check')) like '%asaas%'
  union all select 'conector_salvar com asaas', pg_get_functiondef('public.conector_salvar(text, jsonb, text)'::regprocedure) like '%$aact_%'
  union all select 'webhook do asaas', pg_get_functiondef('public.conector_webhook_gerar(text)'::regprocedure) like '%''captacao'', ''asaas''%'
  union all select 'tabela de cobranças', to_regclass('public.fin_cobrancas_asaas') is not null
  union all select 'funções do servidor fechadas', not has_function_privilege('authenticated', 'public.conector_asaas_evento(uuid,text,text,date)', 'execute')
$$;
revoke all on function public.hiadv50_conferir() from public, anon, authenticated;

commit;
