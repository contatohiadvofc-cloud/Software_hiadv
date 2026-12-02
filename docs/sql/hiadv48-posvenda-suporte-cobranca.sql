-- HiAdv 48 (02/12/2026): pós-venda do HiAdv.
-- 1) Preços da tabela planos iguais aos do site (Júnior 99,90; Pleno 184,50; Sênior 328,79).
-- 2) Suporte aos ADM: chamados no app (com prazo de resposta de 6 h no horário do WhatsApp, 8h às 18h) e atalho do WhatsApp.
-- 3) Implantação em 7 dias: checklist por escritório, marcado pelo ADM e pelo fundador.
-- 4) Contratação do plano pelo ADM, com os dados de cobrança.
-- 5) Cobranças pelo Asaas do HiAdv (boleto + Pix): a chave fica no cofre, cadastrada pelo fundador na Central.
-- Tudo isolado por escritório; Central só para o papel code.

begin;

update public.planos set preco = 99.90, preco_fundador = 99.90 where id = 'pro';
update public.planos set preco = 184.50, preco_fundador = 184.50 where id = 'premium';
update public.planos set preco = 328.79, preco_fundador = 328.79 where id = 'senior';

-- ---------------------------------------------------------------- prazo de resposta: 6 h contadas das 8h às 18h (todos os dias)
create or replace function public.hiadv_prazo_suporte(p_de timestamptz, p_horas int default 6)
returns timestamptz language plpgsql immutable as $$
declare t timestamp := p_de at time zone 'America/Sao_Paulo'; resto interval := make_interval(hours => p_horas); fim_dia timestamp;
begin
  loop
    if t::time < time '08:00' then t := date_trunc('day', t) + time '08:00'; end if;
    if t::time >= time '18:00' then t := date_trunc('day', t) + interval '1 day' + time '08:00'; continue; end if;
    fim_dia := date_trunc('day', t) + time '18:00';
    if t + resto <= fim_dia then return (t + resto) at time zone 'America/Sao_Paulo'; end if;
    resto := resto - (fim_dia - t);
    t := date_trunc('day', t) + interval '1 day' + time '08:00';
  end loop;
end $$;

-- ---------------------------------------------------------------- 2) Chamados
create table if not exists public.hiadv_chamados (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  assunto text not null check (length(assunto) between 3 and 120),
  categoria text not null default 'duvida' check (categoria in ('duvida', 'problema', 'pedido', 'financeiro', 'implantacao')),
  status text not null default 'aberto' check (status in ('aberto', 'respondido', 'resolvido')),
  aberto_por text not null, criado_em timestamptz not null default now(),
  prazo_resposta timestamptz not null, respondido_em timestamptz, resolvido_em timestamptz, atualizado_em timestamptz not null default now()
);
create table if not exists public.hiadv_chamado_msgs (
  id uuid primary key default gen_random_uuid(),
  chamado_id uuid not null references public.hiadv_chamados(id) on delete cascade,
  autor text not null, do_hiadv boolean not null default false,
  texto text not null check (length(texto) between 1 and 4000),
  criado_em timestamptz not null default now()
);
create index if not exists hiadv_chamados_esc on public.hiadv_chamados (escritorio_id, status, criado_em desc);
alter table public.hiadv_chamados enable row level security;
alter table public.hiadv_chamado_msgs enable row level security;
revoke all on public.hiadv_chamados, public.hiadv_chamado_msgs from anon, authenticated;

create or replace function public.hiadv_eu_adm()
returns boolean language sql stable security definer set search_path to 'public' as $$ select public.hiadv_sou_gestor() or public.hiadv_sou_code() $$;

create or replace function public.hiadv_chamado_json(c public.hiadv_chamados)
returns json language sql stable security definer set search_path to 'public' as $$
  select json_build_object('id', c.id, 'escritorio', c.escritorio_id, 'escritorio_nome', (select nome from public.escritorios where id = c.escritorio_id),
    'assunto', c.assunto, 'categoria', c.categoria, 'status', c.status, 'aberto_por', c.aberto_por, 'criado_em', c.criado_em,
    'prazo_resposta', c.prazo_resposta, 'respondido_em', c.respondido_em, 'resolvido_em', c.resolvido_em,
    'mensagens', coalesce((select json_agg(json_build_object('autor', m.autor, 'hiadv', m.do_hiadv, 'texto', m.texto, 'em', m.criado_em) order by m.criado_em)
                           from public.hiadv_chamado_msgs m where m.chamado_id = c.id), '[]'::json))
$$;
revoke all on function public.hiadv_chamado_json(public.hiadv_chamados) from public, anon, authenticated;

create or replace function public.hiadv_chamado_abrir(p_assunto text, p_categoria text, p_texto text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_quem text := lower(auth.jwt() ->> 'email');
begin
  if not public.hiadv_sou_gestor() then return json_build_object('ok', false, 'erro', 'Só o Gestor do escritório abre chamados com o HiAdv.'); end if;
  if length(btrim(coalesce(p_assunto, ''))) < 3 or length(btrim(coalesce(p_texto, ''))) < 5 then return json_build_object('ok', false, 'erro', 'Escreva o assunto e conte o que aconteceu.'); end if;
  if (select count(*) from public.hiadv_chamados where escritorio_id = public.meu_escritorio() and criado_em > now() - interval '1 day') >= 10 then
    return json_build_object('ok', false, 'erro', 'Muitos chamados hoje. Fale pelo WhatsApp do HiAdv.'); end if;
  insert into public.hiadv_chamados (escritorio_id, assunto, categoria, aberto_por, prazo_resposta)
  values (public.meu_escritorio(), left(btrim(p_assunto), 120), case when p_categoria in ('duvida', 'problema', 'pedido', 'financeiro', 'implantacao') then p_categoria else 'duvida' end,
          v_quem, public.hiadv_prazo_suporte(now()))
  returning id into v_id;
  insert into public.hiadv_chamado_msgs (chamado_id, autor, texto) values (v_id, v_quem, left(btrim(p_texto), 4000));
  return json_build_object('ok', true, 'id', v_id);
end $$;
grant execute on function public.hiadv_chamado_abrir(text, text, text) to authenticated;

create or replace function public.hiadv_chamado_responder(p_id uuid, p_texto text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare c public.hiadv_chamados; v_code boolean := public.hiadv_sou_code(); v_quem text := lower(auth.jwt() ->> 'email');
begin
  select * into c from public.hiadv_chamados where id = p_id and (v_code or (escritorio_id = public.meu_escritorio() and public.hiadv_sou_gestor()));
  if c.id is null then return json_build_object('ok', false, 'erro', 'Chamado não encontrado.'); end if;
  if length(btrim(coalesce(p_texto, ''))) < 1 then return json_build_object('ok', false, 'erro', 'Escreva a mensagem.'); end if;
  insert into public.hiadv_chamado_msgs (chamado_id, autor, do_hiadv, texto) values (p_id, v_quem, v_code, left(btrim(p_texto), 4000));
  if v_code then
    update public.hiadv_chamados set status = 'respondido', respondido_em = coalesce(respondido_em, now()), atualizado_em = now() where id = p_id;
  else
    update public.hiadv_chamados set status = 'aberto', resolvido_em = null, atualizado_em = now(),
           prazo_resposta = case when status <> 'aberto' then public.hiadv_prazo_suporte(now()) else prazo_resposta end where id = p_id;
  end if;
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_chamado_responder(uuid, text) to authenticated;

create or replace function public.hiadv_chamado_resolver(p_id uuid)
returns json language plpgsql security definer set search_path to 'public' as $$
begin
  update public.hiadv_chamados set status = 'resolvido', resolvido_em = now(), atualizado_em = now()
   where id = p_id and (public.hiadv_sou_code() or (escritorio_id = public.meu_escritorio() and public.hiadv_sou_gestor()));
  if not found then return json_build_object('ok', false, 'erro', 'Chamado não encontrado.'); end if;
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_chamado_resolver(uuid) to authenticated;

create or replace function public.hiadv_chamados_lista()
returns json language sql stable security definer set search_path to 'public' as $$
  select coalesce(json_agg(public.hiadv_chamado_json(c) order by (c.status = 'resolvido'), c.prazo_resposta), '[]'::json)
    from public.hiadv_chamados c
   where (public.hiadv_sou_code() and c.criado_em > now() - interval '120 days')
      or (not public.hiadv_sou_code() and public.hiadv_sou_gestor() and c.escritorio_id = public.meu_escritorio())
$$;
grant execute on function public.hiadv_chamados_lista() to authenticated;

-- ---------------------------------------------------------------- 3) Implantação em 7 dias
create table if not exists public.hiadv_implantacao (
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  item text not null check (item ~ '^[a-z0-9-]{2,40}$'),
  feito_em timestamptz not null default now(), feito_por text not null,
  primary key (escritorio_id, item)
);
create table if not exists public.hiadv_implantacao_agenda (
  escritorio_id uuid primary key references public.escritorios(id) on delete cascade,
  inicio date, fundador text, obs text, concluida_em timestamptz, atualizado_em timestamptz not null default now()
);
alter table public.hiadv_implantacao enable row level security;
alter table public.hiadv_implantacao_agenda enable row level security;
revoke all on public.hiadv_implantacao, public.hiadv_implantacao_agenda from anon, authenticated;

create or replace function public.hiadv_implantacao_ver(p_escritorio uuid default null)
returns json language plpgsql stable security definer set search_path to 'public' as $$
declare v_esc uuid := case when public.hiadv_sou_code() and p_escritorio is not null then p_escritorio else public.meu_escritorio() end;
begin
  if not public.hiadv_eu_adm() then return json_build_object('ok', false); end if;
  return json_build_object('ok', true,
    'feitos', coalesce((select json_object_agg(item, json_build_object('em', feito_em, 'por', feito_por)) from public.hiadv_implantacao where escritorio_id = v_esc), '{}'::json),
    'agenda', (select json_build_object('inicio', inicio, 'fundador', fundador, 'obs', obs, 'concluida_em', concluida_em) from public.hiadv_implantacao_agenda where escritorio_id = v_esc));
end $$;
grant execute on function public.hiadv_implantacao_ver(uuid) to authenticated;

create or replace function public.hiadv_implantacao_marcar(p_item text, p_feito boolean, p_escritorio uuid default null)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := case when public.hiadv_sou_code() and p_escritorio is not null then p_escritorio else public.meu_escritorio() end;
begin
  if not public.hiadv_eu_adm() then return json_build_object('ok', false, 'erro', 'Só o Gestor marca a implantação.'); end if;
  if coalesce(p_item, '') !~ '^[a-z0-9-]{2,40}$' then return json_build_object('ok', false, 'erro', 'Item inválido.'); end if;
  if p_feito then
    insert into public.hiadv_implantacao (escritorio_id, item, feito_por) values (v_esc, p_item, lower(auth.jwt() ->> 'email')) on conflict do nothing;
  else
    delete from public.hiadv_implantacao where escritorio_id = v_esc and item = p_item;
  end if;
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_implantacao_marcar(text, boolean, uuid) to authenticated;

create or replace function public.hiadv_implantacao_agendar(p_escritorio uuid, p_inicio date, p_fundador text, p_obs text, p_concluida boolean)
returns json language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.hiadv_sou_code() then return json_build_object('ok', false, 'erro', 'Só os fundadores agendam a implantação.'); end if;
  insert into public.hiadv_implantacao_agenda (escritorio_id, inicio, fundador, obs, concluida_em)
  values (p_escritorio, p_inicio, left(p_fundador, 60), left(p_obs, 1000), case when p_concluida then now() end)
  on conflict (escritorio_id) do update set inicio = excluded.inicio, fundador = excluded.fundador, obs = excluded.obs,
    concluida_em = case when p_concluida then coalesce(hiadv_implantacao_agenda.concluida_em, now()) end, atualizado_em = now();
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (lower(auth.jwt() ->> 'email'), 'central', 'agendou a implantação', coalesce(p_inicio::text, '-'), p_escritorio);
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_implantacao_agendar(uuid, date, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------- 4) Contratação e dados de cobrança
create table if not exists public.escritorio_cobranca_dados (
  escritorio_id uuid primary key references public.escritorios(id) on delete cascade,
  nome text not null, documento text not null check (documento ~ '^(\d{11}|\d{14})$'),
  email text not null, telefone text, cep text, numero text,
  asaas_cliente text, atualizado_em timestamptz not null default now(), atualizado_por text
);
alter table public.escritorio_cobranca_dados enable row level security;
revoke all on public.escritorio_cobranca_dados from anon, authenticated;

create table if not exists public.hiadv_cobrancas (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  descricao text not null check (length(descricao) between 3 and 300),
  valor numeric(10,2) not null check (valor >= 5 and valor <= 50000),
  vencimento date not null,
  referencia text, -- 'plano:2027-01', 'implantacao', 'avulsa'
  status text not null default 'rascunho' check (status in ('rascunho', 'emitida', 'paga', 'vencida', 'cancelada', 'erro')),
  asaas_id text unique, link_fatura text, link_boleto text, linha_digitavel text, pix_copia text,
  erro text, criado_por text not null, criado_em timestamptz not null default now(), pago_em timestamptz, atualizado_em timestamptz not null default now()
);
create index if not exists hiadv_cobrancas_esc on public.hiadv_cobrancas (escritorio_id, vencimento desc);
alter table public.hiadv_cobrancas enable row level security;
revoke all on public.hiadv_cobrancas from anon, authenticated;

create or replace function public.hiadv_cobranca_dados_ver()
returns json language sql stable security definer set search_path to 'public' as $$
  select case when public.hiadv_sou_gestor() then (select json_build_object('nome', nome, 'documento', documento, 'email', email, 'telefone', telefone, 'cep', cep, 'numero', numero)
    from public.escritorio_cobranca_dados where escritorio_id = public.meu_escritorio()) end
$$;
grant execute on function public.hiadv_cobranca_dados_ver() to authenticated;

create or replace function public.hiadv_contratar(p_plano text, p_nome text, p_documento text, p_email text, p_telefone text, p_cep text, p_numero text, p_vencimento int)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_doc text := regexp_replace(coalesce(p_documento, ''), '\D', '', 'g'); v_preco numeric; v_nome_plano text;
  v_venc date; v_dia int := greatest(1, least(coalesce(p_vencimento, 10), 28)); v_quem text := lower(auth.jwt() ->> 'email'); v_id uuid;
begin
  if not public.hiadv_sou_gestor() then return json_build_object('ok', false, 'erro', 'Só o Gestor contrata o plano.'); end if;
  select preco, nome into v_preco, v_nome_plano from public.planos where id = p_plano and id in ('pro', 'premium', 'senior');
  if v_preco is null then return json_build_object('ok', false, 'erro', 'Escolha o Júnior, o Pleno ou o Sênior.'); end if;
  if length(v_doc) not in (11, 14) then return json_build_object('ok', false, 'erro', 'Informe o CPF ou o CNPJ de quem paga.'); end if;
  if coalesce(p_email, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return json_build_object('ok', false, 'erro', 'Informe um e-mail válido para receber o boleto.'); end if;
  if length(btrim(coalesce(p_nome, ''))) < 3 then return json_build_object('ok', false, 'erro', 'Informe o nome ou a razão social de quem paga.'); end if;
  insert into public.escritorio_cobranca_dados (escritorio_id, nome, documento, email, telefone, cep, numero, atualizado_por)
  values (v_esc, left(btrim(p_nome), 120), v_doc, lower(btrim(p_email)), left(regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g'), 13),
          left(regexp_replace(coalesce(p_cep, ''), '\D', '', 'g'), 8), left(btrim(coalesce(p_numero, '')), 10), v_quem)
  on conflict (escritorio_id) do update set nome = excluded.nome, documento = excluded.documento, email = excluded.email, telefone = excluded.telefone,
    cep = excluded.cep, numero = excluded.numero, atualizado_em = now(), atualizado_por = excluded.atualizado_por,
    asaas_cliente = case when escritorio_cobranca_dados.documento = excluded.documento then escritorio_cobranca_dados.asaas_cliente end;
  -- primeiro vencimento: no dia escolhido, depois do fim do teste (ou no próximo mês)
  v_venc := make_date(extract(year from greatest(current_date + 3, coalesce((select teste_ate from public.escritorio_assinatura where escritorio_id = v_esc), current_date)))::int,
                      extract(month from greatest(current_date + 3, coalesce((select teste_ate from public.escritorio_assinatura where escritorio_id = v_esc), current_date)))::int, v_dia);
  if v_venc < greatest(current_date + 3, coalesce((select teste_ate from public.escritorio_assinatura where escritorio_id = v_esc), current_date)) then v_venc := (v_venc + interval '1 month')::date; end if;
  insert into public.escritorio_assinatura (escritorio_id, plano, situacao, atualizado_por) values (v_esc, p_plano, 'teste', v_quem)
  on conflict (escritorio_id) do update set plano = excluded.plano, atualizado_em = now(), atualizado_por = excluded.atualizado_por;
  insert into public.hiadv_cobrancas (escritorio_id, descricao, valor, vencimento, referencia, criado_por)
  values (v_esc, 'HiAdv ' || v_nome_plano || ' · mensalidade de ' || to_char(v_venc, 'MM/YYYY'), v_preco, v_venc, 'plano:' || to_char(v_venc, 'YYYY-MM'), v_quem)
  returning id into v_id;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_quem, 'assinatura', 'contratou o plano', v_nome_plano, v_esc);
  return json_build_object('ok', true, 'cobranca', v_id, 'vencimento', v_venc, 'valor', v_preco);
end $$;
grant execute on function public.hiadv_contratar(text, text, text, text, text, text, text, int) to authenticated;

create or replace function public.hiadv_cobranca_json(c public.hiadv_cobrancas)
returns json language sql stable as $$
  select json_build_object('id', c.id, 'escritorio', c.escritorio_id, 'descricao', c.descricao, 'valor', c.valor, 'vencimento', c.vencimento,
    'referencia', c.referencia, 'status', c.status, 'link_fatura', c.link_fatura, 'link_boleto', c.link_boleto, 'linha_digitavel', c.linha_digitavel,
    'pix_copia', c.pix_copia, 'erro', c.erro, 'pago_em', c.pago_em, 'criado_em', c.criado_em)
$$;

create or replace function public.hiadv_minhas_cobrancas()
returns json language sql stable security definer set search_path to 'public' as $$
  select coalesce(json_agg(public.hiadv_cobranca_json(c) order by c.vencimento desc), '[]'::json)
    from public.hiadv_cobrancas c where public.hiadv_sou_gestor() and c.escritorio_id = public.meu_escritorio() and c.status <> 'cancelada'
$$;
grant execute on function public.hiadv_minhas_cobrancas() to authenticated;

-- ---------------------------------------------------------------- 5) Central: cobranças, chave do Asaas e pós-venda
create or replace function public.hiadv_central_cobrancas()
returns json language sql stable security definer set search_path to 'public' as $$
  select case when public.hiadv_sou_code() then coalesce((select json_agg(json_build_object('cobranca', public.hiadv_cobranca_json(c), 'escritorio_nome', e.nome) order by c.vencimento desc)
    from public.hiadv_cobrancas c join public.escritorios e on e.id = c.escritorio_id where c.criado_em > now() - interval '400 days'), '[]'::json) end
$$;
grant execute on function public.hiadv_central_cobrancas() to authenticated;

create or replace function public.hiadv_cobranca_criar(p_escritorio uuid, p_descricao text, p_valor numeric, p_vencimento date, p_referencia text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid;
begin
  if not public.hiadv_sou_code() then return json_build_object('ok', false, 'erro', 'Só os fundadores criam cobranças.'); end if;
  if p_vencimento is null or p_vencimento < current_date then return json_build_object('ok', false, 'erro', 'O vencimento precisa ser hoje ou depois.'); end if;
  if p_valor is null or p_valor < 5 then return json_build_object('ok', false, 'erro', 'Valor mínimo de R$ 5,00.'); end if;
  if length(btrim(coalesce(p_descricao, ''))) < 3 then return json_build_object('ok', false, 'erro', 'Descreva a cobrança (aparece no boleto).'); end if;
  insert into public.hiadv_cobrancas (escritorio_id, descricao, valor, vencimento, referencia, criado_por)
  values (p_escritorio, left(btrim(p_descricao), 300), round(p_valor, 2), p_vencimento, left(coalesce(p_referencia, 'avulsa'), 40), lower(auth.jwt() ->> 'email'))
  returning id into v_id;
  return json_build_object('ok', true, 'id', v_id);
end $$;
grant execute on function public.hiadv_cobranca_criar(uuid, text, numeric, date, text) to authenticated;

create or replace function public.hiadv_cobranca_cancelar(p_id uuid)
returns json language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.hiadv_sou_code() then return json_build_object('ok', false, 'erro', 'Só os fundadores cancelam cobranças.'); end if;
  update public.hiadv_cobrancas set status = 'cancelada', atualizado_em = now() where id = p_id and status in ('rascunho', 'erro');
  if not found then return json_build_object('ok', false, 'erro', 'Só rascunho ou cobrança com erro é cancelada aqui. Boleto emitido se cancela no Asaas.'); end if;
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_cobranca_cancelar(uuid) to authenticated;

create or replace function public.hiadv_cobranca_chave_salvar(p_chave text, p_ambiente text, p_webhook text)
returns json language plpgsql security definer set search_path to 'public', 'vault' as $$
declare v_id uuid; v_wh uuid;
begin
  if not public.hiadv_sou_code() then return json_build_object('ok', false, 'erro', 'Só os fundadores cadastram a conta do Asaas.'); end if;
  if p_ambiente not in ('sandbox', 'producao') then return json_build_object('ok', false, 'erro', 'Escolha sandbox (teste) ou produção.'); end if;
  if coalesce(p_chave, '') <> '' then
    if length(p_chave) < 20 then return json_build_object('ok', false, 'erro', 'A chave do Asaas parece incompleta.'); end if;
    select valor::uuid into v_id from public.hiadv_ambiente where chave = 'asaas_segredo_id';
    if v_id is null then v_id := vault.create_secret(p_chave, 'hiadv_asaas_chave_' || gen_random_uuid()::text);
    else perform vault.update_secret(v_id, p_chave); end if;
    insert into public.hiadv_ambiente values ('asaas_segredo_id', v_id::text) on conflict (chave) do update set valor = excluded.valor;
  end if;
  if coalesce(p_webhook, '') <> '' then
    if length(p_webhook) < 16 then return json_build_object('ok', false, 'erro', 'O token do webhook precisa de 16 caracteres ou mais.'); end if;
    select valor::uuid into v_wh from public.hiadv_ambiente where chave = 'asaas_webhook_id';
    if v_wh is null then v_wh := vault.create_secret(p_webhook, 'hiadv_asaas_webhook_' || gen_random_uuid()::text);
    else perform vault.update_secret(v_wh, p_webhook); end if;
    insert into public.hiadv_ambiente values ('asaas_webhook_id', v_wh::text) on conflict (chave) do update set valor = excluded.valor;
  end if;
  insert into public.hiadv_ambiente values ('asaas_ambiente', p_ambiente) on conflict (chave) do update set valor = excluded.valor;
  insert into public.auditoria (quem, tipo, acao, alvo) values (lower(auth.jwt() ->> 'email'), 'central', 'atualizou a conta do Asaas', p_ambiente);
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_cobranca_chave_salvar(text, text, text) to authenticated;

create or replace function public.hiadv_cobranca_config()
returns json language sql stable security definer set search_path to 'public' as $$
  select case when public.hiadv_sou_code() then json_build_object(
    'ambiente', (select valor from public.hiadv_ambiente where chave = 'asaas_ambiente'),
    'tem_chave', exists (select 1 from public.hiadv_ambiente where chave = 'asaas_segredo_id'),
    'tem_webhook', exists (select 1 from public.hiadv_ambiente where chave = 'asaas_webhook_id')) end
$$;
grant execute on function public.hiadv_cobranca_config() to authenticated;

-- Função "cobranca" (servidor): contexto para emitir, gravar o resultado e receber o aviso do Asaas.
create or replace function public.cobranca_contexto(p_id uuid)
returns json language sql stable security definer set search_path to 'public', 'vault' as $$
  select json_build_object('cobranca', public.hiadv_cobranca_json(c),
    'pagador', (select json_build_object('nome', d.nome, 'documento', d.documento, 'email', d.email, 'telefone', d.telefone, 'cep', d.cep, 'numero', d.numero, 'asaas_cliente', d.asaas_cliente)
                  from public.escritorio_cobranca_dados d where d.escritorio_id = c.escritorio_id),
    'escritorio_nome', (select nome from public.escritorios where id = c.escritorio_id),
    'ambiente', (select valor from public.hiadv_ambiente where chave = 'asaas_ambiente'),
    'chave', (select s.decrypted_secret from vault.decrypted_secrets s where s.id = (select valor::uuid from public.hiadv_ambiente where chave = 'asaas_segredo_id')))
  from public.hiadv_cobrancas c where c.id = p_id
$$;
revoke all on function public.cobranca_contexto(uuid) from public, anon, authenticated;
grant execute on function public.cobranca_contexto(uuid) to service_role;

create or replace function public.cobranca_gravar(p_id uuid, p_ok boolean, p_dados jsonb, p_erro text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare c public.hiadv_cobrancas;
begin
  select * into c from public.hiadv_cobrancas where id = p_id;
  if c.id is null then return; end if;
  if p_dados ? 'asaas_cliente' then update public.escritorio_cobranca_dados set asaas_cliente = p_dados ->> 'asaas_cliente' where escritorio_id = c.escritorio_id; end if;
  if p_ok then
    update public.hiadv_cobrancas set status = 'emitida', asaas_id = p_dados ->> 'asaas_id', link_fatura = p_dados ->> 'link_fatura', link_boleto = p_dados ->> 'link_boleto',
      linha_digitavel = p_dados ->> 'linha_digitavel', pix_copia = p_dados ->> 'pix_copia', erro = null, atualizado_em = now() where id = p_id;
  else
    update public.hiadv_cobrancas set status = 'erro', erro = left(p_erro, 300), atualizado_em = now() where id = p_id;
  end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values ('cobrança', 'cobranca', case when p_ok then 'boleto emitido' else 'boleto não emitido' end, left(coalesce(p_erro, c.descricao), 200), c.escritorio_id);
end $$;
revoke all on function public.cobranca_gravar(uuid, boolean, jsonb, text) from public, anon, authenticated;
grant execute on function public.cobranca_gravar(uuid, boolean, jsonb, text) to service_role;

create or replace function public.cobranca_webhook_token()
returns text language sql stable security definer set search_path to 'public', 'vault' as $$
  select s.decrypted_secret from vault.decrypted_secrets s where s.id = (select valor::uuid from public.hiadv_ambiente where chave = 'asaas_webhook_id')
$$;
revoke all on function public.cobranca_webhook_token() from public, anon, authenticated;
grant execute on function public.cobranca_webhook_token() to service_role;

-- Pago: marca a cobrança, estende o "pago até" (mensalidade: +1 mês a partir do vencimento) e reativa quem estava em atraso.
create or replace function public.cobranca_evento(p_asaas_id text, p_evento text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare c public.hiadv_cobrancas;
begin
  select * into c from public.hiadv_cobrancas where asaas_id = p_asaas_id;
  if c.id is null then return json_build_object('ok', true, 'ignorado', true); end if;
  if p_evento in ('PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED_IN_CASH') then
    if c.status <> 'paga' then
      update public.hiadv_cobrancas set status = 'paga', pago_em = now(), atualizado_em = now() where id = c.id;
      if c.referencia like 'plano:%' then
        update public.escritorio_assinatura set pago_ate = greatest(coalesce(pago_ate, c.vencimento), (c.vencimento + interval '1 month')::date),
               situacao = case when situacao in ('atraso', 'teste') then 'ativo' else situacao end, atualizado_em = now(), atualizado_por = 'asaas'
         where escritorio_id = c.escritorio_id;
      end if;
      insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values ('asaas', 'cobranca', 'pagamento recebido', c.descricao, c.escritorio_id);
    end if;
  elsif p_evento = 'PAYMENT_OVERDUE' then
    update public.hiadv_cobrancas set status = 'vencida', atualizado_em = now() where id = c.id and status = 'emitida';
    if c.referencia like 'plano:%' then
      update public.escritorio_assinatura set situacao = 'atraso', atualizado_em = now(), atualizado_por = 'asaas' where escritorio_id = c.escritorio_id and situacao = 'ativo';
    end if;
  elsif p_evento in ('PAYMENT_DELETED', 'PAYMENT_REFUNDED') then
    update public.hiadv_cobrancas set status = 'cancelada', atualizado_em = now() where id = c.id;
  end if;
  return json_build_object('ok', true);
end $$;
revoke all on function public.cobranca_evento(text, text) from public, anon, authenticated;
grant execute on function public.cobranca_evento(text, text) to service_role;

-- Pós-venda na Central: um retrato por escritório.
create or replace function public.hiadv_central_posvenda()
returns json language sql stable security definer set search_path to 'public' as $$
  select case when public.hiadv_sou_code() then coalesce((select json_agg(json_build_object(
      'id', e.id, 'nome', e.nome, 'plano', a.plano, 'situacao', a.situacao, 'teste_ate', a.teste_ate, 'pago_ate', a.pago_ate,
      'implantacao_feitos', (select count(*) from public.hiadv_implantacao i where i.escritorio_id = e.id),
      'implantacao_inicio', (select inicio from public.hiadv_implantacao_agenda g where g.escritorio_id = e.id),
      'implantacao_concluida', (select concluida_em from public.hiadv_implantacao_agenda g where g.escritorio_id = e.id),
      'chamados_abertos', (select count(*) from public.hiadv_chamados h where h.escritorio_id = e.id and h.status = 'aberto'),
      'chamados_atrasados', (select count(*) from public.hiadv_chamados h where h.escritorio_id = e.id and h.status = 'aberto' and h.prazo_resposta < now()),
      'cobranca_aberta', (select public.hiadv_cobranca_json(c) from public.hiadv_cobrancas c where c.escritorio_id = e.id and c.status in ('rascunho', 'emitida', 'vencida', 'erro') order by c.vencimento limit 1),
      'tem_dados_cobranca', exists (select 1 from public.escritorio_cobranca_dados d where d.escritorio_id = e.id),
      'ultimo_acesso', (select max(em) from public.auditoria u where u.escritorio_id = e.id)
    ) order by e.nome) from public.escritorios e left join public.escritorio_assinatura a on a.escritorio_id = e.id), '[]'::json) end
$$;
grant execute on function public.hiadv_central_posvenda() to authenticated;

commit;
