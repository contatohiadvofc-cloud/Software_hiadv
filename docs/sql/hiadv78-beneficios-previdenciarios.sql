-- HiAdv 78 (18/12/2026): novos tipos de benefício previdenciário nos casos.
-- Acrescenta seis valores à lista de "produto" (casos e gates_produto) e o checklist de cada um:
--   aposentadoria_idade (B41), aposentadoria_tempo (B42), aposentadoria_especial (B46),
--   pensao_morte (B21), auxilio_reclusao (B25), salario_maternidade (B80).
-- Os valores que já existem continuam iguais; nenhum caso muda.
-- O checklist organiza o que conferir. Quem decide se o requisito está cumprido é o advogado.
-- APLICAR PRIMEIRO NO PROJETO DE TESTE. Produção só com autorização dos gestores.
-- Depende de: casos (casos_produto_check), gates_produto (gates_produto_produto_check).

begin;

alter table public.casos drop constraint if exists casos_produto_check;
alter table public.casos add constraint casos_produto_check check (produto = any (array[
  'incapacidade_temporaria', 'incapacidade_permanente', 'auxilio_acidente', 'bpc',
  'aposentadoria_idade', 'aposentadoria_tempo', 'aposentadoria_especial',
  'pensao_morte', 'auxilio_reclusao', 'salario_maternidade',
  'outro', 'trabalhista', 'civel', 'bancario', 'penal', 'extrajudicial'
]::text[]));

alter table public.gates_produto drop constraint if exists gates_produto_produto_check;
alter table public.gates_produto add constraint gates_produto_produto_check check (produto = any (array[
  'incapacidade_temporaria', 'incapacidade_permanente', 'auxilio_acidente', 'bpc',
  'aposentadoria_idade', 'aposentadoria_tempo', 'aposentadoria_especial',
  'pensao_morte', 'auxilio_reclusao', 'salario_maternidade',
  'outro', 'trabalhista', 'civel', 'bancario', 'penal', 'extrajudicial'
]::text[]));

insert into public.gates_produto (produto, item, rotulo, ordem, ativo) values
  ('aposentadoria_idade', 'idade_minima', 'Idade mínima (regra permanente ou de transição)', 1, true),
  ('aposentadoria_idade', 'carencia', 'Carência de 180 contribuições', 2, true),
  ('aposentadoria_idade', 'cnis_conferido', 'CNIS conferido, com vínculos e salários acertados', 3, true),
  ('aposentadoria_idade', 'periodos_extras', 'Períodos rurais, especiais ou de outros regimes, se houver', 4, true),

  ('aposentadoria_tempo', 'regra_aplicavel', 'Regra aplicável (direito adquirido até 13/11/2019 ou transição)', 1, true),
  ('aposentadoria_tempo', 'tempo_contribuicao', 'Tempo de contribuição apurado', 2, true),
  ('aposentadoria_tempo', 'carencia', 'Carência de 180 contribuições', 3, true),
  ('aposentadoria_tempo', 'cnis_conferido', 'CNIS conferido, com vínculos e salários acertados', 4, true),
  ('aposentadoria_tempo', 'periodos_extras', 'Períodos especiais, rurais ou de outros regimes a computar', 5, true),

  ('aposentadoria_especial', 'ppp_ltcat', 'PPP e LTCAT de cada período', 1, true),
  ('aposentadoria_especial', 'tempo_especial', 'Tempo especial (15, 20 ou 25 anos)', 2, true),
  ('aposentadoria_especial', 'regra_aplicavel', 'Regra aplicável (direito adquirido, idade mínima ou pontos)', 3, true),
  ('aposentadoria_especial', 'carencia', 'Carência de 180 contribuições', 4, true),
  ('aposentadoria_especial', 'cnis_conferido', 'CNIS conferido, com vínculos e salários acertados', 5, true),

  ('pensao_morte', 'obito', 'Certidão de óbito', 1, true),
  ('pensao_morte', 'qualidade_segurado', 'Qualidade de segurado do instituidor na data do óbito', 2, true),
  ('pensao_morte', 'dependencia', 'Condição de dependente comprovada', 3, true),
  ('pensao_morte', 'uniao_ou_casamento', 'Casamento ou união estável e tempo de convivência, se cônjuge ou companheiro', 4, true),
  ('pensao_morte', 'outros_dependentes', 'Outros dependentes e benefícios já concedidos', 5, true),

  ('auxilio_reclusao', 'certidao_prisao', 'Certidão de recolhimento à prisão em regime fechado', 1, true),
  ('auxilio_reclusao', 'qualidade_segurado', 'Qualidade de segurado na data da prisão', 2, true),
  ('auxilio_reclusao', 'carencia', 'Carência de 24 contribuições', 3, true),
  ('auxilio_reclusao', 'baixa_renda', 'Baixa renda do segurado recluso', 4, true),
  ('auxilio_reclusao', 'dependencia', 'Condição de dependente comprovada', 5, true),

  ('salario_maternidade', 'fato_gerador', 'Parto, adoção, guarda judicial ou aborto não criminoso comprovado', 1, true),
  ('salario_maternidade', 'qualidade_segurado', 'Qualidade de segurada na data do fato', 2, true),
  ('salario_maternidade', 'categoria', 'Categoria de segurada (CNIS)', 3, true),
  ('salario_maternidade', 'carencia', 'Carência, quando exigida para a categoria', 4, true),
  ('salario_maternidade', 'afastamento', 'Data do afastamento ou do parto', 5, true)
on conflict (produto, item) do nothing;

commit;
