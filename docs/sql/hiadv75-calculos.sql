-- HiAdv 75 (18/12/2026): cálculos judiciais (atrasados previdenciários) e quadro de índices mensais.
-- APLICAR SÓ NO PROJETO DE TESTE. Produção só com autorização dos gestores.
-- Depende de: meu_escritorio(), is_equipe(), hiadv_pode(text,text), hiadv_pode_escritorio(uuid,text), hiadv_sou_code(), auditoria, casos.
-- A conta é feita no app (src/data/calculos.ts). O banco guarda os índices, os parâmetros e o resultado congelado,
-- para o laudo poder ser reproduzido mesmo que o Manual mude (coluna versao_regras).

-- 1) Quadro de índices (o mesmo para todos os escritórios). Percentual do mês; no salário mínimo, valor em reais.
create table if not exists public.indices_mensais (
  serie text not null check (serie in ('inpc', 'selic', 'juros_poupanca', 'taxa_legal', 'salario_minimo')),
  competencia text not null check (competencia ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  valor numeric(14, 6) not null,
  fonte text not null check (length(fonte) between 2 and 120),
  obtido_em timestamptz not null default now(),
  conferido_por text,
  primary key (serie, competencia)
);
alter table public.indices_mensais enable row level security;
drop policy if exists indices_ler on public.indices_mensais;
create policy indices_ler on public.indices_mensais for select to authenticated using (true);
-- Sem política de escrita: só a função "indices" (service_role) e o fundador pela RPC abaixo gravam.

create or replace function public.indices_gravar(p_serie text, p_linhas jsonb, p_fonte text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare eu text := lower(auth.jwt() ->> 'email'); n int := 0; l jsonb;
begin
  if not public.hiadv_sou_code() then return jsonb_build_object('ok', false, 'erro', 'Só os fundadores gravam índices.'); end if;
  if p_serie not in ('inpc', 'selic', 'juros_poupanca', 'taxa_legal', 'salario_minimo') then return jsonb_build_object('ok', false, 'erro', 'Série desconhecida.'); end if;
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) > 600 then return jsonb_build_object('ok', false, 'erro', 'Envie até 600 meses.'); end if;
  for l in select * from jsonb_array_elements(p_linhas) loop
    if coalesce(l ->> 'competencia', '') !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or (l ->> 'valor') is null then continue; end if;
    insert into public.indices_mensais (serie, competencia, valor, fonte, conferido_por)
      values (p_serie, l ->> 'competencia', (l ->> 'valor')::numeric, left(coalesce(nullif(btrim(p_fonte), ''), 'conferência manual'), 120), eu)
      on conflict (serie, competencia) do update set valor = excluded.valor, fonte = excluded.fonte, obtido_em = now(), conferido_por = excluded.conferido_por;
    n := n + 1;
  end loop;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'indices', 'gravou ' || n || ' mês(es) de ' || p_serie, p_serie, null);
  return jsonb_build_object('ok', true, 'gravados', n);
end $$;
revoke all on function public.indices_gravar(text, jsonb, text) from public, anon;
grant execute on function public.indices_gravar(text, jsonb, text) to authenticated;

-- 2) Cálculos do caso. Nunca se apagam: uma versão nova aponta a anterior em "substitui".
create table if not exists public.calculos (
  id uuid primary key default gen_random_uuid(),
  escritorio_id uuid not null,
  caso_id uuid not null references public.casos (id),
  tipo text not null check (tipo in ('atrasados_previdenciarios')),
  mes_conta text not null check (mes_conta ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  parametros jsonb not null,
  resultado jsonb not null,
  versao_regras text not null check (length(versao_regras) between 3 and 60),
  total numeric(16, 2) not null check (total >= 0),
  laudo_caminho text,
  substitui uuid references public.calculos (id),
  criado_por text not null,
  criado_em timestamptz not null default now()
);
create index if not exists calculos_caso on public.calculos (escritorio_id, caso_id, criado_em desc);
alter table public.calculos enable row level security;
drop policy if exists calculos_ler on public.calculos;
create policy calculos_ler on public.calculos for select to authenticated
  using (escritorio_id = public.meu_escritorio() and public.is_equipe() and public.hiadv_pode('casos', 'ver'));
-- Escrita só pela RPC (confere plano, permissão e caso do próprio escritório, e registra na auditoria).

create or replace function public.calculo_salvar(
  p_caso uuid, p_tipo text, p_mes_conta text, p_parametros jsonb, p_resultado jsonb, p_versao text, p_total numeric, p_substitui uuid default null
) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email'); v_id uuid;
begin
  if not public.is_equipe() or esc is null or not public.hiadv_pode('casos', 'editar') then
    return jsonb_build_object('ok', false, 'erro', 'Sem acesso para salvar cálculos. Peça ao administrador do escritório.'); end if;
  if not public.hiadv_pode_escritorio(esc, 'calculadoras') then return jsonb_build_object('ok', false, 'erro', 'Os cálculos fazem parte do plano Pleno.'); end if;
  if not exists (select 1 from public.casos where id = p_caso and escritorio_id = esc) then return jsonb_build_object('ok', false, 'erro', 'Escolha o caso.'); end if;
  if p_substitui is not null and not exists (select 1 from public.calculos where id = p_substitui and escritorio_id = esc and caso_id = p_caso) then
    return jsonb_build_object('ok', false, 'erro', 'Cálculo anterior não encontrado.'); end if;
  if pg_column_size(p_parametros) > 64000 or pg_column_size(p_resultado) > 900000 then return jsonb_build_object('ok', false, 'erro', 'Cálculo grande demais.'); end if;
  insert into public.calculos (escritorio_id, caso_id, tipo, mes_conta, parametros, resultado, versao_regras, total, substitui, criado_por)
    values (esc, p_caso, p_tipo, p_mes_conta, p_parametros, p_resultado, p_versao, round(p_total, 2), p_substitui, eu) returning id into v_id;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'calculo', 'salvou cálculo de ' || p_tipo, v_id::text, esc);
  begin perform public.caso_log(p_caso, 'calculo', 'salvo', null, 'Cálculo de atrasados atualizado até ' || p_mes_conta);
  exception when undefined_function then null; end;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
revoke all on function public.calculo_salvar(uuid, text, text, jsonb, jsonb, text, numeric, uuid) from public, anon;
grant execute on function public.calculo_salvar(uuid, text, text, jsonb, jsonb, text, numeric, uuid) to authenticated;

-- Liga o laudo em PDF (já enviado ao Storage pela aba Documentos) ao cálculo. Só preenche uma vez.
create or replace function public.calculo_laudo(p_calculo uuid, p_caminho text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare esc uuid := public.meu_escritorio(); eu text := lower(auth.jwt() ->> 'email');
begin
  if not public.is_equipe() or esc is null or not public.hiadv_pode('casos', 'editar') then return jsonb_build_object('ok', false, 'erro', 'Sem acesso.'); end if;
  if coalesce(p_caminho, '') !~ ('^' || esc::text || '/') or length(p_caminho) > 400 then return jsonb_build_object('ok', false, 'erro', 'Arquivo inválido.'); end if;
  update public.calculos set laudo_caminho = p_caminho where id = p_calculo and escritorio_id = esc and laudo_caminho is null;
  if not found then return jsonb_build_object('ok', false, 'erro', 'Cálculo não encontrado ou já com laudo.'); end if;
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id) values (eu, 'calculo', 'gerou laudo', p_calculo::text, esc);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.calculo_laudo(uuid, text) from public, anon;
grant execute on function public.calculo_laudo(uuid, text) to authenticated;
