-- Verificações do hiadv88. Qualquer falha interrompe (ON_ERROR_STOP).
do $$
declare c jsonb; r jsonb; esc uuid := 'aaaaaaaa-0000-0000-0000-000000000001';
begin
  assert exists (select 1 from public.plano_recursos where plano = 'pro' and recurso = 'leitor_inss'), 'leitor_inss no Júnior';
  assert (select count(*) from public.plano_recursos where recurso = 'leitor_inss') = 4, 'sem duplicar ao rodar duas vezes';

  c := public.hiadv_gerid_cota_de(esc);
  assert (c ->> 'cota')::int = 15 and (c ->> 'usados')::int = 14, 'Júnior: 14 de 15 (concluídos parados não contam): ' || c;

  -- 2 novos: passa de 15, mas ainda na tolerância: entram os dois
  r := public.hiadv_inss_receber(repeat('a', 64), '{"requerimentos":[{"protocolo":"300001","situacao":"Em análise"},{"protocolo":"300002","situacao":"Exigência"}]}');
  assert (r ->> 'fora_da_cota')::int = 0 and (r ->> 'usados')::int = 16, 'tolerância: entram os dois: ' || r;
  assert (select gerid_cheia_desde from public.escritorio_assinatura where escritorio_id = esc) = current_date, 'marca o dia em que encheu';

  -- 31 dias depois da cota cheia: novo fica de fora, antigo continua
  update public.escritorio_assinatura set gerid_cheia_desde = current_date - 31 where escritorio_id = esc;
  r := public.hiadv_inss_receber(repeat('a', 64), '{"requerimentos":[{"protocolo":"300003","situacao":"Em análise"},{"protocolo":"100001","situacao":"Exigência"}]}');
  assert (r ->> 'fora_da_cota')::int = 1, 'novo fica de fora: ' || r;
  assert (select situacao from public.inss_requerimentos where escritorio_id = esc and protocolo = '100001') = 'Exigência', 'protocolo antigo continua sendo lido';
  assert not exists (select 1 from public.inss_requerimentos where protocolo = '300003'), 'novo não gravado';

  -- escritório sem assinatura: sem limite
  r := public.hiadv_inss_receber(repeat('b', 64), '{"requerimentos":[{"protocolo":"400001","situacao":"Em análise"}]}');
  assert (r ->> 'fora_da_cota')::int = 0 and r -> 'cota' = 'null'::jsonb, 'sem assinatura: sem limite: ' || r;

  -- chave inválida: a mensagem de sempre
  begin
    perform public.hiadv_inss_receber(repeat('c', 64), '{"requerimentos":[]}');
    assert false, 'chave inválida devia falhar';
  exception when raise_exception then
    assert sqlerrm like 'Chave da extensão inválida%', sqlerrm;
  end;

  -- colaboradora não troca a faixa
  perform set_config('teste.jwt', '{"email":"bia@silvaprado.exemplo.br"}', true);
  assert (public.hiadv_gerid_contratar(100) ->> 'ok')::boolean = false, 'só o Gestor';

  -- Gestora contrata +100: cota 115, cobrança de 29,90 depois do "pago até"
  perform set_config('teste.jwt', '{"email":"ana@silvaprado.exemplo.br"}', true);
  r := public.hiadv_gerid_contratar(100)::jsonb;
  assert (r ->> 'ok')::boolean and (r ->> 'valor')::numeric = 29.90 and (r ->> 'vencimento')::date = current_date + 10, 'contratou +100: ' || r;
  c := public.hiadv_gerid_cota(null);
  assert (c ->> 'cota')::int = 115 and c -> 'cheia_desde' = 'null'::jsonb and not (c ->> 'bloqueia_novos')::boolean, 'cota 115 e destrava: ' || c;
  assert exists (select 1 from public.auditoria where alvo = 'monitor_gerid' and escritorio_id = esc), 'auditoria';

  -- não reduz abaixo do que já usa: Pleno sem faixa (50) cobre; Júnior sem faixa (15) não
  r := public.hiadv_gerid_contratar(0)::jsonb;
  assert (r ->> 'ok')::boolean = false and r ->> 'erro' like 'Hoje são 16 protocolos ativos%', 'não volta para 15 com 16 ativos: ' || r;

  -- Central: só fundador; ajusta sem cobrança
  assert (public.hiadv_central_gerid_faixa(esc, 300) ->> 'ok')::boolean = false, 'Central só fundador';
  perform set_config('teste.jwt', '{"email":"felipe@hiadv.exemplo.br","code":true}', true);
  assert (public.hiadv_central_gerid_faixa(esc, 300) ->> 'ok')::boolean, 'fundador ajusta';
  assert (public.hiadv_gerid_cota(esc) ->> 'cota')::int = 315, 'fundador lê a cota de outro escritório';
  assert (select count(*) from public.hiadv_cobrancas) = 1, 'Central não gera cobrança';

  -- teste grátis vale 60
  update public.escritorio_assinatura set situacao = 'teste', teste_ate = current_date + 5, gerid_faixa = 0 where escritorio_id = esc;
  assert (public.hiadv_gerid_cota_de(esc) ->> 'cota')::int = 60, 'teste: 60';
  assert public.hiadv_gerid_preco(1000) = 119.90, 'preço da faixa 1.000';
end $$;
