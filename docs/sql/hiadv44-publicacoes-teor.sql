-- HiAdv 44 (01/12/2026): a lista de Publicações recebe o teor inteiro (até 6.000 caracteres) em vez de 1.500.
-- Com cabeçalho longo (muitos advogados, CSS colado), o corte de 1.500 podia deixar de fora justamente o ato,
-- e a tela mostrava um resumo que não batia com a intimação. A tela limpa e começa no ato (src/data/publicacoes.ts).
do $$
declare def text;
begin
  def := pg_get_functiondef('public.hiadv_publicacoes(integer, boolean)'::regprocedure);
  def := replace(def, 'left(m.complemento, 1500)', 'left(m.complemento, 6000)');
  execute def;
end $$;
