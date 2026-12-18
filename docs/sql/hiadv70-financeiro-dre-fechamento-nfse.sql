-- HiAdv 70 (18/12/2026): DRE, fechamento mensal, CSV para o contador e NFS-e pelo Asaas do escritório.
-- Plano aprovado pelo Felipe em 18/12/2026. Tudo a partir do Júnior (recurso "financeiro").
-- 1) fin_categorias: lista de categorias do escritório (a "etiqueta" do lançamento passa a ser escolhida dela).
--    Cada categoria tem um grupo do DRE: receita, imposto ou despesa. O escritório ganha uma lista sugerida no primeiro uso.
-- 2) DRE em regime de caixa: soma do que foi recebido e pago (pago_em), por mês e categoria.
-- 3) fin_fechamentos: "Fechar o mês" trava os lançamentos recebidos ou pagos naquele mês. Só o ADM reabre, com motivo.
--    O gatilho vale para qualquer caminho (RPCs antigas incluídas). O servidor (aviso do Asaas) passa e fica registrado.
-- 4) Exportação para o contador (CSV montado na tela), com CPF/CNPJ só para quem pode exportar, e registro na auditoria.
-- 5) fin_notas: NFS-e da parcela recebida pelo Asaas do escritório, sempre com confirmação; situação pelo aviso do Asaas.
-- Depende do hiadv50 (conector asaas, fin_cobrancas_asaas). Aplicar primeiro no TESTE (select * from hiadv70_conferir();).

begin;

-- ---------------------------------------------------------------- 1) Categorias
create table if not exists public.fin_categorias (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  nome text not null check (length(btrim(nome)) between 2 and 40),
  sentido text not null check (sentido in ('entrada', 'saida')),
  grupo text not null check (grupo in ('receita', 'imposto', 'despesa')),
  ordem int not null default 100,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  check ((sentido = 'entrada' and grupo = 'receita') or (sentido = 'saida' and grupo in ('imposto', 'despesa')))
);
create unique index if not exists fin_categorias_nome on public.fin_categorias (escritorio_id, sentido, lower(nome));
alter table public.fin_categorias enable row level security;
revoke all on public.fin_categorias from anon, authenticated;

-- Lista sugerida. "Honorários" casa com o que os contratos já lançam.
create or replace function public.hiadv70_categorias_padrao(p_esc uuid)
returns void language sql security definer set search_path to 'public' as $$
  insert into public.fin_categorias (escritorio_id, nome, sentido, grupo, ordem)
  select p_esc, v.n, v.s, v.g, v.o from (values
    ('Honorários', 'entrada', 'receita', 10), ('Honorários de êxito', 'entrada', 'receita', 20), ('Sucumbência', 'entrada', 'receita', 30),
    ('Reembolso de custas', 'entrada', 'receita', 40), ('Outras receitas', 'entrada', 'receita', 90),
    ('Impostos e taxas', 'saida', 'imposto', 10),
    ('Aluguel e condomínio', 'saida', 'despesa', 20), ('Pessoal e pró-labore', 'saida', 'despesa', 30), ('Sistemas e assinaturas', 'saida', 'despesa', 40),
    ('Custas e diligências', 'saida', 'despesa', 50), ('Anuidade da OAB', 'saida', 'despesa', 60), ('Marketing', 'saida', 'despesa', 70), ('Outras despesas', 'saida', 'despesa', 90)
  ) v(n, s, g, o)
  where not exists (select 1 from public.fin_categorias where escritorio_id = p_esc)
$$;
revoke all on function public.hiadv70_categorias_padrao(uuid) from public, anon, authenticated;

create or replace function public.hiadv_fin_categorias()
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio();
begin
  perform public.hiadv_exigir('financeiro', 'ver');
  perform public.hiadv70_categorias_padrao(v_esc);
  return coalesce((select json_agg(json_build_object('id', c.id, 'nome', c.nome, 'sentido', c.sentido, 'grupo', c.grupo, 'ativo', c.ativo) order by c.sentido, c.grupo desc, c.ordem, c.nome)
    from public.fin_categorias c where c.escritorio_id = v_esc), '[]'::json);
end $$;
grant execute on function public.hiadv_fin_categorias() to authenticated;

-- Criar (sem id), renomear, mudar o grupo ou arquivar. Renomear leva junto os lançamentos que usavam o nome antigo.
create or replace function public.hiadv_fin_categoria_salvar(p jsonb)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_email text := lower(auth.jwt() ->> 'email'); c public.fin_categorias;
        v_nome text := btrim(coalesce(p ->> 'nome', '')); v_sentido text := p ->> 'sentido'; v_grupo text := p ->> 'grupo'; v_id uuid;
begin
  perform public.hiadv_exigir('financeiro', 'editar');
  if length(v_nome) < 2 or length(v_nome) > 40 then return json_build_object('ok', false, 'erro', 'Nome com 2 a 40 letras.'); end if;
  if nullif(p ->> 'id', '') is null then
    if v_sentido not in ('entrada', 'saida') then return json_build_object('ok', false, 'erro', 'Escolha entrada ou saída.'); end if;
    v_grupo := case when v_sentido = 'entrada' then 'receita' else coalesce(nullif(v_grupo, 'receita'), 'despesa') end;
    if v_grupo not in ('receita', 'imposto', 'despesa') then return json_build_object('ok', false, 'erro', 'Grupo inválido.'); end if;
    insert into public.fin_categorias (escritorio_id, nome, sentido, grupo) values (v_esc, v_nome, v_sentido, v_grupo) returning id into v_id;
    insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'financeiro', 'criou categoria', v_nome, v_esc);
    return json_build_object('ok', true, 'id', v_id);
  end if;
  select * into c from public.fin_categorias where id = (p ->> 'id')::uuid and escritorio_id = v_esc;
  if c.id is null then return json_build_object('ok', false, 'erro', 'Categoria não encontrada.'); end if;
  v_grupo := case when c.sentido = 'entrada' then 'receita' when v_grupo in ('imposto', 'despesa') then v_grupo else c.grupo end;
  update public.fin_categorias set nome = v_nome, grupo = v_grupo, ativo = coalesce((p ->> 'ativo')::boolean, ativo) where id = c.id;
  if lower(v_nome) <> lower(c.nome) then
    -- Renomear não muda valor nem data: passa também nos meses fechados.
    perform set_config('hiadv.fin_livre', '1', true);
    update public.fin_lancamentos set etiqueta = v_nome where escritorio_id = v_esc and sentido = c.sentido and lower(btrim(etiqueta)) = lower(c.nome);
    perform set_config('hiadv.fin_livre', '', true);
  end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'financeiro', 'alterou categoria', left(c.nome || ' → ' || v_nome, 200), v_esc);
  return json_build_object('ok', true, 'id', c.id);
exception when unique_violation then
  return json_build_object('ok', false, 'erro', 'Já existe uma categoria com esse nome.');
end $$;
grant execute on function public.hiadv_fin_categoria_salvar(jsonb) to authenticated;

-- ---------------------------------------------------------------- 2) DRE (regime de caixa)
-- Uma linha por mês, sentido e categoria. Etiqueta que não está na lista entra como receita (entrada) ou despesa (saída).
create or replace function public.hiadv_fin_dre(p_de date, p_ate date)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio();
begin
  perform public.hiadv_exigir('financeiro', 'ver');
  if p_ate < p_de or p_ate - p_de > 400 then raise exception 'Período de até 13 meses.'; end if;
  perform public.hiadv70_categorias_padrao(v_esc);
  return coalesce((select json_agg(json_build_object('mes', x.mes, 'sentido', x.sentido, 'categoria', x.categoria, 'grupo', x.grupo, 'total', x.total, 'qtd', x.qtd) order by x.mes, x.sentido, x.categoria)
    from (
      select to_char(l.pago_em, 'YYYY-MM') mes, l.sentido, coalesce(c.nome, nullif(btrim(l.etiqueta), ''), 'Sem categoria') categoria,
             coalesce(c.grupo, case when l.sentido = 'entrada' then 'receita' else 'despesa' end) grupo, sum(l.valor) total, count(*) qtd
        from public.fin_lancamentos l
        left join public.fin_categorias c on c.escritorio_id = l.escritorio_id and c.sentido = l.sentido and lower(c.nome) = lower(btrim(l.etiqueta))
       where l.escritorio_id = v_esc and l.pago_em between p_de and p_ate
       group by 1, 2, 3, 4) x), '[]'::json);
end $$;
grant execute on function public.hiadv_fin_dre(date, date) to authenticated;

-- ---------------------------------------------------------------- 3) Fechamento mensal
create table if not exists public.fin_fechamentos (
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  mes date not null check (extract(day from mes) = 1),
  fechado_por text not null, fechado_em timestamptz not null default now(),
  recebido numeric(14,2) not null default 0, pago numeric(14,2) not null default 0, pendentes int not null default 0,
  primary key (escritorio_id, mes)
);
alter table public.fin_fechamentos enable row level security;
revoke all on public.fin_fechamentos from anon, authenticated;

create or replace function public.hiadv70_mes_fechado(p_esc uuid, p_dia date)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select p_dia is not null and exists (select 1 from public.fin_fechamentos where escritorio_id = p_esc and mes = date_trunc('month', p_dia)::date)
$$;

-- Trava: nada recebido ou pago num mês fechado entra, muda ou sai. Lançamento em aberto continua livre (regime de caixa).
create or replace function public.hiadv70_trava_mes()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_dia date;
begin
  if coalesce(current_setting('hiadv.fin_livre', true), '') = '1' then return coalesce(new, old); end if;
  if tg_op in ('UPDATE', 'DELETE') and public.hiadv70_mes_fechado(old.escritorio_id, old.pago_em) then
    -- Mudança que não mexe em valor, data nem sentido (ex.: descrição) também é recusada: o que foi ao contador não muda.
    v_dia := old.pago_em;
  elsif tg_op in ('INSERT', 'UPDATE') and public.hiadv70_mes_fechado(new.escritorio_id, new.pago_em) then
    v_dia := new.pago_em;
  end if;
  if v_dia is null then return coalesce(new, old); end if;
  if public.hiadv_servidor() then
    -- Aviso do Asaas ou SQL Editor: passa, mas fica registrado para o escritório conferir.
    insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
    values ('servidor', 'financeiro', 'mudou lançamento de mês fechado', left(coalesce(new.titulo, old.titulo, ''), 200), coalesce(new.escritorio_id, old.escritorio_id));
    return coalesce(new, old);
  end if;
  raise exception 'O mês de % está fechado. Peça ao ADM para reabrir.', to_char(v_dia, 'MM/YYYY') using errcode = 'P0001';
end $$;
drop trigger if exists hiadv70_trava_mes on public.fin_lancamentos;
create trigger hiadv70_trava_mes before insert or update or delete on public.fin_lancamentos for each row execute function public.hiadv70_trava_mes();

create or replace function public.hiadv70_resumo_mes(p_esc uuid, p_mes date)
returns json language sql stable security definer set search_path to 'public' as $$
  select json_build_object(
    'recebido', coalesce((select sum(valor) from public.fin_lancamentos where escritorio_id = p_esc and sentido = 'entrada' and date_trunc('month', pago_em) = p_mes), 0),
    'pago', coalesce((select sum(valor) from public.fin_lancamentos where escritorio_id = p_esc and sentido = 'saida' and date_trunc('month', pago_em) = p_mes), 0),
    'pendentes', (select count(*) from public.fin_lancamentos where escritorio_id = p_esc and pago_em is null and date_trunc('month', vencimento) = p_mes))
$$;
revoke all on function public.hiadv70_resumo_mes(uuid, date) from public, anon, authenticated;

-- Meses fechados do período, para a tela mostrar o cadeado.
create or replace function public.hiadv_fin_fechamentos(p_de date, p_ate date)
returns json language plpgsql stable security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio();
begin
  perform public.hiadv_exigir('financeiro', 'ver');
  return coalesce((select json_agg(json_build_object('mes', to_char(f.mes, 'YYYY-MM'), 'fechado_por', f.fechado_por, 'fechado_em', f.fechado_em,
      'recebido', f.recebido, 'pago', f.pago, 'pendentes', f.pendentes) order by f.mes)
    from public.fin_fechamentos f where f.escritorio_id = v_esc and f.mes between date_trunc('month', p_de)::date and p_ate), '[]'::json);
end $$;
grant execute on function public.hiadv_fin_fechamentos(date, date) to authenticated;

-- Antes de fechar: o que entrou, o que saiu e quantos lançamentos do mês ficaram sem baixa.
create or replace function public.hiadv_fin_fechar_previa(p_mes date)
returns json language plpgsql stable security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_mes date := date_trunc('month', p_mes)::date;
begin
  perform public.hiadv_exigir('financeiro', 'editar');
  return (public.hiadv70_resumo_mes(v_esc, v_mes)::jsonb || jsonb_build_object('fechado', public.hiadv70_mes_fechado(v_esc, v_mes),
    'pode', v_mes < date_trunc('month', (now() at time zone 'America/Sao_Paulo'))::date))::json;
end $$;
grant execute on function public.hiadv_fin_fechar_previa(date) to authenticated;

create or replace function public.hiadv_fin_fechar(p_mes date)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_email text := lower(auth.jwt() ->> 'email'); v_mes date := date_trunc('month', p_mes)::date; r json;
begin
  perform public.hiadv_exigir('financeiro', 'editar');
  if not public.hiadv_pode('financeiro') then return json_build_object('ok', false, 'erro', 'O financeiro não faz parte do plano do escritório.'); end if;
  if v_mes >= date_trunc('month', (now() at time zone 'America/Sao_Paulo'))::date then return json_build_object('ok', false, 'erro', 'Só dá para fechar um mês que já terminou.'); end if;
  if public.hiadv70_mes_fechado(v_esc, v_mes) then return json_build_object('ok', false, 'erro', 'Este mês já está fechado.'); end if;
  r := public.hiadv70_resumo_mes(v_esc, v_mes);
  insert into public.fin_fechamentos (escritorio_id, mes, fechado_por, recebido, pago, pendentes)
  values (v_esc, v_mes, v_email, (r ->> 'recebido')::numeric, (r ->> 'pago')::numeric, (r ->> 'pendentes')::int);
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'financeiro', 'fechou o mês', to_char(v_mes, 'MM/YYYY'), v_esc);
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_fin_fechar(date) to authenticated;

-- Reabrir: só o ADM (ou fundador), com motivo. O registro de quem fechou vai para a auditoria junto.
create or replace function public.hiadv_fin_reabrir(p_mes date, p_motivo text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_email text := lower(auth.jwt() ->> 'email'); v_mes date := date_trunc('month', p_mes)::date; f public.fin_fechamentos;
begin
  if not public.hiadv_eu_adm() then return json_build_object('ok', false, 'erro', 'Só o ADM do escritório reabre um mês.'); end if;
  if length(btrim(coalesce(p_motivo, ''))) < 5 then return json_build_object('ok', false, 'erro', 'Escreva o motivo (pelo menos 5 letras).'); end if;
  delete from public.fin_fechamentos where escritorio_id = v_esc and mes = v_mes returning * into f;
  if f.mes is null then return json_build_object('ok', false, 'erro', 'Este mês não está fechado.'); end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (v_email, 'financeiro', 'reabriu o mês', left(to_char(v_mes, 'MM/YYYY') || ' (fechado por ' || f.fechado_por || ') · ' || btrim(p_motivo), 200), v_esc);
  return json_build_object('ok', true);
end $$;
grant execute on function public.hiadv_fin_reabrir(date, text) to authenticated;

-- ---------------------------------------------------------------- 4) Exportação para o contador
-- Movimento do período (recebido ou pago), com CPF/CNPJ do cliente e número da nota. Só quem pode exportar o Financeiro.
create or replace function public.hiadv_fin_exportar(p_de date, p_ate date)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_email text := lower(auth.jwt() ->> 'email'); v json;
begin
  perform public.hiadv_exigir('financeiro', 'exportar');
  if p_ate < p_de or p_ate - p_de > 400 then raise exception 'Período de até 13 meses.'; end if;
  select coalesce(json_agg(json_build_object('data', l.pago_em, 'vencimento', l.vencimento, 'sentido', l.sentido,
      'categoria', coalesce(c.nome, nullif(btrim(l.etiqueta), ''), 'Sem categoria'),
      'grupo', coalesce(c.grupo, case when l.sentido = 'entrada' then 'receita' else 'despesa' end),
      'descricao', l.titulo, 'cliente', cl.nome, 'documento', nullif(regexp_replace(coalesce(cl.cpf, ''), '\D', '', 'g'), ''), 'valor', l.valor,
      'forma', case when exists (select 1 from public.fin_cobrancas_asaas a where a.lancamento_id = l.id and a.status = 'paga') then 'Asaas' else 'Baixa manual' end,
      'nota', (select n.numero from public.fin_notas n where n.lancamento_id = l.id and n.status = 'emitida' order by n.criado_em desc limit 1))
      order by l.pago_em, l.sentido, l.titulo), '[]'::json) into v
    from public.fin_lancamentos l
    left join public.clientes cl on cl.id = l.cliente_id and cl.escritorio_id = l.escritorio_id
    left join public.fin_categorias c on c.escritorio_id = l.escritorio_id and c.sentido = l.sentido and lower(c.nome) = lower(btrim(l.etiqueta))
   where l.escritorio_id = v_esc and l.pago_em between p_de and p_ate;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'financeiro', 'exportou para o contador', to_char(p_de, 'DD/MM/YYYY') || ' a ' || to_char(p_ate, 'DD/MM/YYYY'), v_esc);
  return v;
end $$;

-- ---------------------------------------------------------------- 5) NFS-e pelo Asaas do escritório
-- Dados fiscais ficam no conector asaas (config, à vista do ADM): serviço municipal, alíquota do ISS, descrição padrão e NBS.
create or replace function public.hiadv31_campos_config(p_conector text)
returns text[] language sql immutable as $$
  select case p_conector
    when 'ia_openai' then array['modelo'] when 'ia_anthropic' then array['modelo'] when 'ia_gemini' then array['modelo']
    when 'ia_compat' then array['modelo', 'base_url']
    when 'djen_oab' then array['oab'] when 'escavador' then array['oab'] when 'judit' then array['oab']
    when 'whatsapp' then array['phone_number_id', 'numero']
    when 'protocolo' then array['base_url', 'sistema', 'conciliacao', 'juizo_digital', 'tramitacao_agil']
    when 'asaas' then array['ambiente', 'nfse_servico_id', 'nfse_servico_codigo', 'nfse_servico_nome', 'nfse_iss', 'nfse_descricao', 'nfse_nbs']
    else array[]::text[] end $$;

create table if not exists public.fin_notas (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null references public.escritorios(id) on delete cascade,
  lancamento_id uuid not null references public.fin_lancamentos(id) on delete restrict,
  ambiente text not null check (ambiente in ('sandbox', 'producao')),
  status text not null default 'agendando' check (status in ('agendando', 'agendada', 'enviada', 'emitida', 'erro', 'cancelando', 'cancelada', 'cancelamento_negado')),
  valor numeric(12,2) not null, descricao text not null, iss numeric(5,2) not null default 0,
  asaas_id text unique, numero text, link_pdf text, link_xml text,
  erro text, criado_por text not null, criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now()
);
-- Uma nota viva por parcela; erro ou cancelada libera emitir de novo.
create unique index if not exists fin_notas_viva on public.fin_notas (lancamento_id) where status in ('agendando', 'agendada', 'enviada', 'emitida', 'cancelando', 'cancelamento_negado');
create index if not exists fin_notas_esc on public.fin_notas (escritorio_id, criado_em desc);
alter table public.fin_notas enable row level security;
revoke all on public.fin_notas from anon, authenticated;

create or replace function public.hiadv_fin_nota_json(n public.fin_notas)
returns json language sql stable as $$
  select json_build_object('id', n.id, 'lancamento', n.lancamento_id, 'ambiente', n.ambiente, 'status', n.status, 'valor', n.valor, 'descricao', n.descricao,
    'numero', n.numero, 'link_pdf', n.link_pdf, 'link_xml', n.link_xml, 'erro', n.erro, 'criado_por', n.criado_por, 'criado_em', n.criado_em) $$;

create or replace function public.hiadv70_nota_config(p_esc uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select config from public.escritorio_conectores where escritorio_id = p_esc and conector = 'asaas' and ativo and segredo_id is not null
$$;
revoke all on function public.hiadv70_nota_config(uuid) from public, anon, authenticated;

-- Tela: se dá para emitir (Asaas ligado com o serviço municipal preenchido), a descrição padrão e a última nota de cada parcela.
create or replace function public.hiadv_fin_notas(p_de date, p_ate date)
returns json language plpgsql stable security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_cfg jsonb := public.hiadv70_nota_config(v_esc);
begin
  perform public.hiadv_exigir('financeiro', 'ver');
  return json_build_object(
    'ligado', public.hiadv_pode('financeiro') and v_cfg is not null and coalesce(v_cfg ->> 'nfse_servico_nome', '') <> ''
              and (coalesce(v_cfg ->> 'nfse_servico_id', '') <> '' or coalesce(v_cfg ->> 'nfse_servico_codigo', '') <> ''),
    'servico', v_cfg ->> 'nfse_servico_nome', 'descricao', v_cfg ->> 'nfse_descricao', 'iss', v_cfg ->> 'nfse_iss', 'ambiente', v_cfg ->> 'ambiente',
    'itens', coalesce((select json_agg(public.hiadv_fin_nota_json(x)) from (
       select distinct on (n.lancamento_id) n.* from public.fin_notas n join public.fin_lancamentos l on l.id = n.lancamento_id
        where n.escritorio_id = v_esc and ((l.vencimento between p_de and p_ate) or (l.pago_em between p_de and p_ate) or (l.pago_em is null and l.vencimento < p_de))
        order by n.lancamento_id, n.criado_em desc) x), '[]'::json));
end $$;
grant execute on function public.hiadv_fin_notas(date, date) to authenticated;

-- Pedido de nota (a função "conectores" chama com o login de quem confirmou): só parcela de entrada já recebida, com cliente e CPF/CNPJ.
create or replace function public.hiadv_fin_nota_preparar(p_lancamento uuid, p_descricao text)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_email text := lower(auth.jwt() ->> 'email'); l public.fin_lancamentos; v_cpf text; v_cfg jsonb; v_iss numeric; v_id uuid;
        v_desc text := btrim(coalesce(p_descricao, ''));
begin
  perform public.hiadv_exigir('financeiro', 'editar');
  if not public.hiadv_pode('financeiro') then return json_build_object('ok', false, 'erro', 'O financeiro não faz parte do plano do escritório.'); end if;
  v_cfg := public.hiadv70_nota_config(v_esc);
  if v_cfg is null then return json_build_object('ok', false, 'erro', 'Ligue o Asaas do escritório em Integrações.'); end if;
  if coalesce(v_cfg ->> 'nfse_servico_nome', '') = '' or (coalesce(v_cfg ->> 'nfse_servico_id', '') = '' and coalesce(v_cfg ->> 'nfse_servico_codigo', '') = '') then
    return json_build_object('ok', false, 'erro', 'Preencha o serviço municipal da nota no Asaas, em Integrações.'); end if;
  v_iss := case when coalesce(v_cfg ->> 'nfse_iss', '') ~ '^\d{1,2}([.,]\d{1,2})?$' then replace(v_cfg ->> 'nfse_iss', ',', '.')::numeric else 0 end;
  if length(v_desc) < 5 or length(v_desc) > 1000 then return json_build_object('ok', false, 'erro', 'Descreva o serviço (5 a 1000 letras).'); end if;
  select * into l from public.fin_lancamentos where id = p_lancamento and escritorio_id = v_esc;
  if l.id is null then return json_build_object('ok', false, 'erro', 'Parcela não encontrada.'); end if;
  if l.sentido <> 'entrada' then return json_build_object('ok', false, 'erro', 'Nota só de entrada.'); end if;
  if l.pago_em is null then return json_build_object('ok', false, 'erro', 'Dê baixa na parcela antes de emitir a nota.'); end if;
  if l.cliente_id is null then return json_build_object('ok', false, 'erro', 'Ligue a parcela a um cliente antes de emitir a nota.'); end if;
  select regexp_replace(coalesce(cpf, ''), '\D', '', 'g') into v_cpf from public.clientes where id = l.cliente_id and escritorio_id = v_esc;
  if coalesce(v_cpf, '') !~ '^(\d{11}|\d{14})$' then return json_build_object('ok', false, 'erro', 'Cadastre o CPF ou CNPJ do cliente para emitir a nota.'); end if;
  insert into public.fin_notas (escritorio_id, lancamento_id, ambiente, valor, descricao, iss, criado_por)
  values (v_esc, l.id, v_cfg ->> 'ambiente', l.valor, v_desc, v_iss, v_email) returning id into v_id;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (v_email, 'financeiro', 'pediu nota fiscal no Asaas', left(l.titulo, 200), v_esc);
  return json_build_object('ok', true, 'nota', v_id, 'escritorio', v_esc);
exception when unique_violation then
  return json_build_object('ok', false, 'erro', 'Esta parcela já tem nota. Cancele a anterior para emitir outra.');
end $$;
grant execute on function public.hiadv_fin_nota_preparar(uuid, text) to authenticated;

-- Cancelar: nota agendada, enviada ou emitida. A função pede o cancelamento ao Asaas antes.
create or replace function public.hiadv_fin_nota_cancelar_preparar(p_nota uuid)
returns json language plpgsql stable security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); n public.fin_notas;
begin
  perform public.hiadv_exigir('financeiro', 'editar');
  select * into n from public.fin_notas where id = p_nota and escritorio_id = v_esc;
  if n.id is null then return json_build_object('ok', false, 'erro', 'Nota não encontrada.'); end if;
  if n.status not in ('agendada', 'enviada', 'emitida', 'cancelamento_negado') or n.asaas_id is null then return json_build_object('ok', false, 'erro', 'Esta nota não pode ser cancelada agora.'); end if;
  return json_build_object('ok', true, 'escritorio', v_esc, 'asaas_id', n.asaas_id, 'ambiente', n.ambiente);
end $$;
grant execute on function public.hiadv_fin_nota_cancelar_preparar(uuid) to authenticated;

-- Servidor: dados da nota, do tomador e da cobrança paga no Asaas (quando houver). CPF só aqui.
create or replace function public.conector_nota_contexto(p_nota uuid)
returns json language sql stable security definer set search_path to 'public' as $$
  select json_build_object('nota', n.id, 'escritorio', n.escritorio_id, 'ambiente', n.ambiente, 'status', n.status, 'valor', n.valor, 'descricao', n.descricao, 'iss', n.iss,
    'data', l.pago_em, 'titulo', l.titulo,
    'config', (select ec.config from public.escritorio_conectores ec where ec.escritorio_id = n.escritorio_id and ec.conector = 'asaas'),
    'pagamento', (select a.asaas_id from public.fin_cobrancas_asaas a where a.lancamento_id = l.id and a.status = 'paga' and a.ambiente = n.ambiente order by a.criado_em desc limit 1),
    'tomador', json_build_object('id', cl.id, 'nome', cl.nome, 'documento', regexp_replace(coalesce(cl.cpf, ''), '\D', '', 'g'), 'email', cl.email, 'telefone', cl.telefone,
       'asaas_cliente', (select a.asaas_cliente from public.cliente_asaas a where a.cliente_id = cl.id and a.ambiente = n.ambiente)))
    from public.fin_notas n join public.fin_lancamentos l on l.id = n.lancamento_id join public.clientes cl on cl.id = l.cliente_id
   where n.id = p_nota $$;

create or replace function public.conector_nota_gravar(p_nota uuid, p_ok boolean, p_dados jsonb, p_erro text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare n public.fin_notas; v_cli uuid;
begin
  select * into n from public.fin_notas where id = p_nota;
  if n.id is null or n.status <> 'agendando' then return; end if;
  if coalesce(p_dados ->> 'asaas_cliente', '') ~ '^cus_[A-Za-z0-9]{6,60}$' then
    select l.cliente_id into v_cli from public.fin_lancamentos l where l.id = n.lancamento_id;
    insert into public.cliente_asaas (cliente_id, ambiente, escritorio_id, asaas_cliente) values (v_cli, n.ambiente, n.escritorio_id, p_dados ->> 'asaas_cliente')
    on conflict (cliente_id, ambiente) do update set asaas_cliente = excluded.asaas_cliente;
  end if;
  if p_ok and coalesce(p_dados ->> 'asaas_id', '') ~ '^inv_[A-Za-z0-9]{6,60}$' then
    update public.fin_notas set status = 'agendada', asaas_id = p_dados ->> 'asaas_id', erro = null, atualizado_em = now() where id = n.id;
  else
    update public.fin_notas set status = 'erro', erro = left(coalesce(p_erro, 'Falha ao agendar a nota.'), 300), atualizado_em = now() where id = n.id;
  end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values ('asaas', 'financeiro', case when p_ok then 'nota agendada no Asaas' else 'nota não agendada' end, left(coalesce(p_erro, p_dados ->> 'asaas_id', ''), 200), n.escritorio_id);
end $$;

-- Aviso do Asaas (INVOICE_*): situação, número, PDF e XML. Eventos repetidos não fazem mal.
create or replace function public.conector_nota_evento(p_escritorio uuid, p_asaas_id text, p_evento text, p_dados jsonb)
returns json language plpgsql security definer set search_path to 'public' as $$
declare n public.fin_notas; v_status text;
begin
  select * into n from public.fin_notas where asaas_id = p_asaas_id and escritorio_id = p_escritorio;
  if n.id is null then return json_build_object('ok', true, 'ignorado', true); end if;
  v_status := case p_evento
    when 'INVOICE_SYNCHRONIZED' then 'enviada' when 'INVOICE_AUTHORIZED' then 'emitida' when 'INVOICE_ERROR' then 'erro'
    when 'INVOICE_PROCESSING_CANCELLATION' then 'cancelando' when 'INVOICE_CANCELED' then 'cancelada' when 'INVOICE_CANCELLATION_DENIED' then 'cancelamento_negado'
    else null end;
  -- Nota cancelada não volta; emitida não regride para "enviada" (avisos podem chegar fora de ordem).
  if v_status is null or n.status = 'cancelada' or (n.status = 'emitida' and v_status = 'enviada') then return json_build_object('ok', true); end if;
  update public.fin_notas set status = v_status,
    numero = coalesce(nullif(left(p_dados ->> 'numero', 40), ''), numero),
    link_pdf = coalesce(case when p_dados ->> 'link_pdf' ~ '^https://' then left(p_dados ->> 'link_pdf', 500) end, link_pdf),
    link_xml = coalesce(case when p_dados ->> 'link_xml' ~ '^https://' then left(p_dados ->> 'link_xml', 500) end, link_xml),
    erro = case when v_status = 'erro' then left(coalesce(nullif(p_dados ->> 'erro', ''), 'A prefeitura recusou a nota. Confira os dados fiscais no Asaas.'), 300) else null end,
    atualizado_em = now() where id = n.id;
  if v_status in ('emitida', 'erro', 'cancelada') then
    insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
    values ('asaas', 'financeiro', case v_status when 'emitida' then 'nota fiscal emitida' when 'erro' then 'nota fiscal com erro' else 'nota fiscal cancelada' end, left(coalesce(p_dados ->> 'numero', p_asaas_id), 200), p_escritorio);
  end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.conector_nota_cancelando(p_escritorio uuid, p_asaas_id text, p_quem text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  update public.fin_notas set status = 'cancelando', atualizado_em = now()
   where asaas_id = p_asaas_id and escritorio_id = p_escritorio and status in ('agendada', 'enviada', 'emitida', 'cancelamento_negado');
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (coalesce(p_quem, 'equipe'), 'financeiro', 'pediu cancelamento da nota fiscal', p_asaas_id, p_escritorio);
end $$;

do $$
declare f text;
begin
  foreach f in array array['public.conector_nota_contexto(uuid)', 'public.conector_nota_gravar(uuid,boolean,jsonb,text)',
    'public.conector_nota_evento(uuid,text,text,jsonb)', 'public.conector_nota_cancelando(uuid,text,text)', 'public.hiadv70_mes_fechado(uuid,date)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
-- A exportação depende de fin_notas: o grant vem depois de a tabela existir.
grant execute on function public.hiadv_fin_exportar(date, date) to authenticated;

-- ---------------------------------------------------------------- Conferência
create or replace function public.hiadv70_conferir()
returns table (item text, ok boolean) language sql stable security definer set search_path to 'public' as $$
  select 'tabela de categorias', to_regclass('public.fin_categorias') is not null
  union all select 'tabela de fechamentos', to_regclass('public.fin_fechamentos') is not null
  union all select 'tabela de notas', to_regclass('public.fin_notas') is not null
  union all select 'trava do mês fechado', exists (select 1 from pg_trigger where tgname = 'hiadv70_trava_mes' and tgrelid = 'public.fin_lancamentos'::regclass)
  union all select 'campos da nota no conector asaas', 'nfse_servico_nome' = any (public.hiadv31_campos_config('asaas'))
  union all select 'funções do servidor fechadas', not has_function_privilege('authenticated', 'public.conector_nota_evento(uuid,text,text,jsonb)', 'execute')
$$;
revoke all on function public.hiadv70_conferir() from public, anon, authenticated;

commit;
