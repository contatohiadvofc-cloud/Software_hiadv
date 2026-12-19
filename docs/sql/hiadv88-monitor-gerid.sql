-- HiAdv 88 (19/12/2026): Monitor GERID como complemento pago (decisão do Felipe, 18/12/2026).
-- 1) O Leitor/Painel do INSS (recurso leitor_inss) passa a valer desde o Júnior.
-- 2) Cota de protocolos ativos por plano: Júnior 15, Pleno 50, Sênior e Master 150, teste 60. Faixas extras: +100, +300, +1.000.
--    Protocolo ativo = situação não concluída, ou com andamento nos últimos 60 dias. Concluído e parado não conta e continua visível.
-- 3) Ao chegar a 100%, a leitura segue normal por 30 dias. Depois disso só protocolos NOVOS esperam a troca de faixa;
--    os que já eram acompanhados continuam e nenhuma tarefa de exigência ou indeferimento deixa de ser criada.
-- 4) O Gestor troca a faixa em Seu HiAdv > Plano e pagamentos (gera a cobrança da faixa); os fundadores ajustam pela Central.
-- A leitura continua sempre disparada por um clique da pessoa na tela do INSS: o HiAdv nunca pede a senha do gov.br.
-- Mesmos números de src/data/planos.ts (COTA_GERID, COMPLEMENTO_GERID). Rodar primeiro no projeto de TESTE. Pode rodar de novo.
-- Depende de: hiadv35 e hiadv40/46 (INSS), hiadv36 (assinatura), hiadv48 (hiadv_cobrancas), meu_escritorio(), hiadv_sou_gestor(), hiadv_sou_code().

begin;

-- ---------------------------------------------------------------- 1) recurso desde o Júnior
insert into public.plano_recursos (plano, recurso)
select v.p, 'leitor_inss' from (values ('pro'), ('premium'), ('senior'), ('supremo')) v(p)
where exists (select 1 from public.planos where id = v.p)
  and not exists (select 1 from public.plano_recursos x where x.plano = v.p and x.recurso = 'leitor_inss');

-- ---------------------------------------------------------------- 2) faixa contratada e marca de quando a cota encheu
alter table public.escritorio_assinatura add column if not exists gerid_faixa int not null default 0;
alter table public.escritorio_assinatura add column if not exists gerid_cheia_desde date;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'escritorio_assinatura_gerid_faixa_ok') then
    alter table public.escritorio_assinatura add constraint escritorio_assinatura_gerid_faixa_ok check (gerid_faixa in (0, 100, 300, 1000));
  end if;
end $$;

create or replace function public.hiadv_gerid_preco(p_faixa int)
returns numeric language sql immutable as $$
  select case p_faixa when 100 then 29.90 when 300 then 59.90 when 1000 then 119.90 else 0 end::numeric
$$;

create or replace function public.hiadv_gerid_ativos(p_escritorio uuid)
returns int language sql stable security definer set search_path to 'public' as $$
  select count(*)::int from public.inss_requerimentos r
   where r.escritorio_id = p_escritorio
     and (coalesce(r.situacao, '') !~* '(conclu|cancelad|arquivad|desist)'
          or exists (select 1 from public.inss_eventos e where e.requerimento_id = r.id
                      and coalesce(e.quando, e.capturado_em::date) >= current_date - 60))
$$;

-- Cota do escritório agora. cota null = escritório antigo, sem assinatura na Central: sem limite.
create or replace function public.hiadv_gerid_cota_de(p_escritorio uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare a record; v_base int; v_cota int; v_usados int; v_desde date;
begin
  v_usados := public.hiadv_gerid_ativos(p_escritorio);
  select * into a from public.escritorio_assinatura where escritorio_id = p_escritorio;
  if not found then
    return jsonb_build_object('cota', null, 'usados', v_usados, 'faixa', 0, 'base', null, 'cheia_desde', null, 'bloqueia_novos', false);
  end if;
  v_base := case when a.situacao = 'teste' and coalesce(a.teste_ate, current_date) >= current_date then 60
                 else case a.plano when 'pro' then 15 when 'premium' then 50 else 150 end end;
  v_cota := v_base + coalesce(a.gerid_faixa, 0);
  v_desde := a.gerid_cheia_desde;
  if v_usados >= v_cota and v_desde is null then
    v_desde := current_date;
    update public.escritorio_assinatura set gerid_cheia_desde = v_desde where escritorio_id = p_escritorio;
  elsif v_usados < v_cota and v_desde is not null then
    v_desde := null;
    update public.escritorio_assinatura set gerid_cheia_desde = null where escritorio_id = p_escritorio;
  end if;
  return jsonb_build_object('cota', v_cota, 'usados', v_usados, 'faixa', coalesce(a.gerid_faixa, 0), 'base', v_base,
    'cheia_desde', v_desde, 'bloqueia_novos', v_desde is not null and v_desde <= current_date - 30);
end $$;
revoke all on function public.hiadv_gerid_ativos(uuid), public.hiadv_gerid_cota_de(uuid) from public, anon, authenticated;

-- Para a tela: o escritório de quem está logado; os fundadores podem pedir o de qualquer escritório.
create or replace function public.hiadv_gerid_cota(p_escritorio uuid default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid;
begin
  if p_escritorio is not null and public.hiadv_sou_code() then v_esc := p_escritorio; else v_esc := public.meu_escritorio(); end if;
  if v_esc is null then return null; end if;
  return public.hiadv_gerid_cota_de(v_esc);
end $$;
revoke all on function public.hiadv_gerid_cota(uuid) from public, anon;
grant execute on function public.hiadv_gerid_cota(uuid) to authenticated;

-- ---------------------------------------------------------------- 3) a extensão respeita a cota
-- A função de antes vira hiadv_inss_receber__base (só na primeira vez) e esta filtra os protocolos novos quando a tolerância acabou.
do $$ begin
  if to_regprocedure('public.hiadv_inss_receber__base(text, jsonb)') is null and to_regprocedure('public.hiadv_inss_receber(text, jsonb)') is not null then
    alter function public.hiadv_inss_receber(text, jsonb) rename to hiadv_inss_receber__base;
  end if;
end $$;
revoke all on function public.hiadv_inss_receber__base(text, jsonb) from public, anon, authenticated;

create or replace function public.hiadv_inss_receber(p_chave text, p_dados jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare v_esc uuid; c jsonb; r jsonb; v_prot text; v_lista jsonb := '[]'::jsonb; v_fora int := 0; v_res jsonb;
begin
  if p_chave is not null and p_chave ~ '^[0-9a-f]{64}$' then
    select escritorio_id into v_esc from public.inss_chaves where hash = encode(digest(p_chave, 'sha256'), 'hex') and revogado_em is null;
  end if;
  -- chave ou leitura inválida: a função de base responde com a mensagem de sempre
  if v_esc is null or jsonb_typeof(p_dados -> 'requerimentos') is distinct from 'array' then
    return public.hiadv_inss_receber__base(p_chave, p_dados);
  end if;
  c := public.hiadv_gerid_cota_de(v_esc);
  if coalesce((c ->> 'bloqueia_novos')::boolean, false) then
    for r in select * from jsonb_array_elements(p_dados -> 'requerimentos') loop
      v_prot := regexp_replace(coalesce(r ->> 'protocolo', ''), '\D', '', 'g');
      if exists (select 1 from public.inss_requerimentos where escritorio_id = v_esc and protocolo = v_prot) then
        v_lista := v_lista || jsonb_build_array(r);
      elsif v_prot ~ '^[0-9]{6,20}$' then
        v_fora := v_fora + 1;
      end if;
    end loop;
    p_dados := jsonb_set(p_dados, '{requerimentos}', v_lista);
  end if;
  v_res := public.hiadv_inss_receber__base(p_chave, p_dados);
  c := public.hiadv_gerid_cota_de(v_esc);
  return v_res || jsonb_build_object('fora_da_cota', v_fora, 'cota', c -> 'cota', 'usados', c -> 'usados');
end $$;
revoke all on function public.hiadv_inss_receber(text, jsonb) from public;
grant execute on function public.hiadv_inss_receber(text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------- 4) trocar a faixa
-- Gestor: troca a faixa do próprio escritório. Faixa paga gera a cobrança (vence depois do teste ou do "pago até").
create or replace function public.hiadv_gerid_contratar(p_faixa int)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_esc uuid := public.meu_escritorio(); v_quem text := lower(auth.jwt() ->> 'email'); a record; c jsonb; v_nova int;
  v_venc date; v_valor numeric; v_id uuid;
begin
  if not public.hiadv_sou_gestor() then return json_build_object('ok', false, 'erro', 'Só o Gestor troca a faixa do Monitor GERID.'); end if;
  if p_faixa is null or p_faixa not in (0, 100, 300, 1000) then return json_build_object('ok', false, 'erro', 'Escolha uma das faixas.'); end if;
  select * into a from public.escritorio_assinatura where escritorio_id = v_esc;
  if not found then return json_build_object('ok', false, 'erro', 'Contrate um plano antes de escolher a faixa.'); end if;
  if a.gerid_faixa = p_faixa then return json_build_object('ok', false, 'erro', 'Essa já é a faixa do escritório.'); end if;
  c := public.hiadv_gerid_cota_de(v_esc);
  v_nova := (c ->> 'base')::int + p_faixa;
  if (c ->> 'usados')::int > v_nova then
    return json_build_object('ok', false, 'erro', format('Hoje são %s protocolos ativos e essa faixa cobre %s. Escolha uma faixa maior.', c ->> 'usados', v_nova));
  end if;
  update public.escritorio_assinatura set gerid_faixa = p_faixa, atualizado_em = now(), atualizado_por = v_quem where escritorio_id = v_esc;
  perform public.hiadv_gerid_cota_de(v_esc);
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (v_quem, 'assinatura', 'Monitor GERID: faixa ' || a.gerid_faixa || ' → ' || p_faixa, 'monitor_gerid', v_esc);
  if p_faixa = 0 then return json_build_object('ok', true, 'cobranca', null); end if;
  v_valor := public.hiadv_gerid_preco(p_faixa);
  v_venc := greatest(current_date + 3, coalesce(a.pago_ate, current_date), case when a.situacao = 'teste' then coalesce(a.teste_ate, current_date) else current_date end);
  insert into public.hiadv_cobrancas (escritorio_id, descricao, valor, vencimento, referencia, criado_por)
  values (v_esc, 'HiAdv Monitor GERID +' || p_faixa || ' protocolos · ' || to_char(v_venc, 'MM/YYYY'), v_valor, v_venc, 'gerid:' || to_char(v_venc, 'YYYY-MM'), v_quem)
  returning id into v_id;
  return json_build_object('ok', true, 'cobranca', v_id, 'valor', v_valor, 'vencimento', v_venc);
end $$;
revoke all on function public.hiadv_gerid_contratar(int) from public, anon;
grant execute on function public.hiadv_gerid_contratar(int) to authenticated;

-- Fundadores: ajustam a faixa de qualquer escritório pela Central, sem gerar cobrança (a cobrança avulsa continua na aba de cobranças).
create or replace function public.hiadv_central_gerid_faixa(p_escritorio uuid, p_faixa int)
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_quem text := lower(auth.jwt() ->> 'email'); v_antes int;
begin
  if not public.hiadv_sou_code() then return json_build_object('ok', false, 'erro', 'Só os fundadores ajustam a faixa pela Central.'); end if;
  if p_faixa is null or p_faixa not in (0, 100, 300, 1000) then return json_build_object('ok', false, 'erro', 'Escolha uma das faixas.'); end if;
  select gerid_faixa into v_antes from public.escritorio_assinatura where escritorio_id = p_escritorio;
  if not found then return json_build_object('ok', false, 'erro', 'Este escritório não tem assinatura na Central.'); end if;
  update public.escritorio_assinatura set gerid_faixa = p_faixa, atualizado_em = now(), atualizado_por = v_quem where escritorio_id = p_escritorio;
  perform public.hiadv_gerid_cota_de(p_escritorio);
  insert into public.auditoria (quem, tipo, acao, alvo, escritorio_id)
  values (v_quem, 'central', 'Monitor GERID: faixa ' || v_antes || ' → ' || p_faixa, 'monitor_gerid', p_escritorio);
  return json_build_object('ok', true);
end $$;
revoke all on function public.hiadv_central_gerid_faixa(uuid, int) from public, anon;
grant execute on function public.hiadv_central_gerid_faixa(uuid, int) to authenticated;

commit;

-- Conferência (rode depois e veja "ok" em todas as linhas):
select 'leitor_inss no Júnior' item, case when exists (select 1 from public.plano_recursos where plano = 'pro' and recurso = 'leitor_inss') then 'ok' else 'falta' end situacao
union all select 'coluna gerid_faixa', case when exists (select 1 from information_schema.columns where table_name = 'escritorio_assinatura' and column_name = 'gerid_faixa') then 'ok' else 'falta' end
union all select 'função de base guardada', case when to_regprocedure('public.hiadv_inss_receber__base(text, jsonb)') is not null then 'ok' else 'falta' end
union all select 'receber com cota', case when to_regprocedure('public.hiadv_inss_receber(text, jsonb)') is not null then 'ok' else 'falta' end
union all select 'cota para a tela', case when to_regprocedure('public.hiadv_gerid_cota(uuid)') is not null then 'ok' else 'falta' end;
