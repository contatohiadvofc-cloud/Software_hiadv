import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const biblioteca = [
  { id: 'b1', tipo: 'modelo', titulo: 'Inicial de auxílio-acidente', area: 'trabalhista', peca: 'Petição inicial', conteudo: 'x', link: null, arquivo: null, arquivo_nome: 'inicial.docx', tamanho: 48000, criado_por: 'a', criado_em: '2026-11-10T12:00:00Z' },
  { id: 'b2', tipo: 'jurisprudencia', titulo: 'Precedente exemplo', area: null, peca: null, conteudo: 'ementa', link: 'https://exemplo.br/p', arquivo: null, arquivo_nome: null, tamanho: null, criado_por: 'a', criado_em: '2026-11-10T12:00:00Z' },
]

test('biblioteca: lista por tipo, confere e inclui item com arquivo na pasta do escritório', async ({ page }) => {
  const est = await simularSupabase(page, { biblioteca })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/biblioteca')
  await expect(page.getByText('Inicial de auxílio-acidente')).toBeVisible()
  await expect(page.getByText('Precedente exemplo')).toBeHidden()
  await page.getByRole('tab', { name: /Jurisprudência/ }).click()
  await expect(page.getByText('Precedente exemplo')).toBeVisible()

  await page.getByRole('button', { name: 'Incluir' }).click()
  const d = page.getByRole('dialog', { name: 'Incluir na Wiki' })
  await d.getByRole('button', { name: 'Salvar' }).click()
  await expect(d.getByText('Dê um título.')).toBeVisible()
  await d.getByLabel('Tipo').selectOption('modelo')
  await d.getByLabel('Título').fill('Quesitos de auxílio-acidente')
  await d.getByLabel('Pasta').fill('Auxílio-acidente')
  await d.getByLabel('Etiquetas').fill('INSS, perícia, inss')
  await d.getByLabel(/^Arquivo/).setInputFiles({ name: 'Quesitos (versão 2).docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('teste') })
  await d.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Incluído na Wiki.')).toBeVisible()
  expect(est.uploads[0]).toMatch(/^esc-1\/[0-9a-f-]{36}-Quesitos_versao_2_\.docx$/)
  const salvo = est.rpcs.find((x) => x.nome === 'biblioteca_salvar')!.corpo as { p_id: null; p: Record<string, unknown> }
  expect(salvo.p).toMatchObject({ tipo: 'modelo', titulo: 'Quesitos de auxílio-acidente', arquivo_nome: 'Quesitos (versão 2).docx' })
  expect(String(salvo.p.arquivo)).toMatch(/^esc-1\//)
  expect(salvo.p).not.toHaveProperty('pasta')
  expect(est.rpcs.find((x) => x.nome === 'wiki_organizar')?.corpo).toEqual({ p_id: 'novo', p_pasta: 'Auxílio-acidente', p_etiquetas: ['INSS', 'perícia'] })
})

test('biblioteca: arquivo de tipo não aceito é recusado antes de enviar', async ({ page }) => {
  const est = await simularSupabase(page, { biblioteca })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/biblioteca')
  await page.getByRole('button', { name: 'Incluir' }).click()
  const d = page.getByRole('dialog', { name: 'Incluir na Wiki' })
  await d.getByLabel('Título').fill('Programa')
  await d.getByLabel(/^Arquivo/).setInputFiles({ name: 'programa.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('x') })
  await d.getByRole('button', { name: 'Salvar' }).click()
  await expect(d.getByText('Envie Word, PDF, ODT, RTF ou texto.')).toBeVisible()
  expect(est.uploads).toHaveLength(0)
})

const pacotes = [
  { slug: 'previdenciario', nome: 'Previdenciário', descricao: 'Roteiros previdenciários.', areas: ['judicial'], itens: 14, adicionados: 0, titulos: ['Petição inicial de auxílio-acidente', 'Quesitos médicos de auxílio-acidente'] },
  { slug: 'trabalhista', nome: 'Trabalhista', descricao: 'Roteiros trabalhistas.', areas: ['trabalhista'], itens: 8, adicionados: 8, titulos: ['Recurso ordinário'] },
]

test('biblioteca: gestor adiciona um pacote de roteiros prontos', async ({ page }) => {
  const est = await simularSupabase(page, { papel: 'master', biblioteca, pacotes })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/biblioteca')
  const painel = page.getByRole('region', { name: 'Roteiros prontos do HiAdv' })
  await expect(painel.getByRole('button', { name: 'Já está na sua Wiki' })).toBeDisabled()
  await painel.getByText('Ver a lista').first().click()
  await expect(painel.getByText('Quesitos médicos de auxílio-acidente')).toBeVisible()
  await painel.getByRole('button', { name: 'Adicionar 14 roteiros' }).click()
  await expect(page.getByText(/14 roteiros adicionados à sua Wiki/)).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'pacote_adicionar')?.corpo).toEqual({ p_slug: 'previdenciario' })
})

test('biblioteca: colaborador não vê os pacotes', async ({ page }) => {
  await simularSupabase(page, { papel: 'colaborador', biblioteca, pacotes })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/biblioteca')
  await expect(page.getByText('Inicial de auxílio-acidente')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Roteiros prontos do HiAdv' })).toHaveCount(0)
})

const wiki = [
  { id: 'w1', tipo: 'tese', titulo: 'Sequela com maior esforço', area: null, peca: null, conteudo: '## Quando usar\n- Sequela consolidada\n- Mesma função com **maior esforço**\n\nVeja https://exemplo.br/tema', link: null, arquivo: null, arquivo_nome: null, tamanho: null, criado_por: 'a', criado_em: '2026-11-10T12:00:00Z', pasta: 'Auxílio-acidente', etiquetas: ['INSS', 'perícia'], atualizado_em: '2026-12-15T17:20:00Z' },
  { id: 'w2', tipo: 'tese', titulo: 'Tese de outra pasta', area: null, peca: null, conteudo: 'Outro texto', link: null, arquivo: null, arquivo_nome: null, tamanho: null, criado_por: 'a', criado_em: '2026-11-10T12:00:00Z', pasta: 'Trabalhista', etiquetas: [], atualizado_em: null },
  { id: 'w3', tipo: 'procedimento', titulo: 'Checklist da perícia', area: null, peca: null, conteudo: '1. Avisar o cliente\n2. Separar exames', link: null, arquivo: null, arquivo_nome: null, tamanho: null, criado_por: 'a', criado_em: '2026-11-10T12:00:00Z', pasta: null, etiquetas: ['perícia'], atualizado_em: null },
  { id: 'w4', tipo: 'referencia', titulo: 'Nota técnica em PDF', area: null, peca: null, conteudo: null, link: null, arquivo: 'esc-1/nota.pdf', arquivo_nome: 'nota.pdf', tamanho: 12000, criado_por: 'a', criado_em: '2026-11-10T12:00:00Z', pasta: null, etiquetas: [], atualizado_em: null },
]
const versoesWiki = [{ id: 'v1', titulo: 'Sequela com maior esforço', tipo: 'tese', conteudo: 'Primeira versão da tese', arquivo_nome: null, salvo_por: 'rafael@silvaprado.exemplo.br', salvo_em: '2026-12-01T13:00:00Z' }]

test('wiki: abre na aba Teses, filtra por pasta e etiqueta, lê a página e restaura uma versão', async ({ page }) => {
  const est = await simularSupabase(page, { biblioteca: wiki, versoesWiki })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/wiki')
  await expect(page.getByRole('heading', { level: 1, name: 'Wiki' })).toBeVisible()
  await expect(page.getByRole('tab', { name: /Teses/ })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('button', { name: 'Tese de outra pasta', exact: true })).toBeVisible()
  await page.getByLabel('Pasta', { exact: true }).selectOption('Auxílio-acidente')
  await expect(page.getByRole('button', { name: 'Tese de outra pasta', exact: true })).toBeHidden()
  await page.getByLabel('Pasta', { exact: true }).selectOption('')
  await page.getByRole('group', { name: 'Etiquetas' }).getByRole('button', { name: 'INSS' }).click()
  await expect(page.getByRole('button', { name: 'Tese de outra pasta', exact: true })).toBeHidden()
  await page.getByRole('group', { name: 'Etiquetas' }).getByRole('button', { name: 'INSS' }).click()
  await page.getByLabel('Buscar na Wiki').fill('esforco')
  await expect(page.getByRole('button', { name: 'Tese de outra pasta', exact: true })).toBeHidden()

  await page.getByRole('button', { name: 'Sequela com maior esforço', exact: true }).click()
  const p = page.getByRole('dialog', { name: 'Sequela com maior esforço' })
  await expect(p.getByRole('heading', { name: 'Quando usar' })).toBeVisible()
  await expect(p.getByText('maior esforço', { exact: true })).toHaveJSProperty('tagName', 'STRONG')
  await expect(p.getByRole('link', { name: 'https://exemplo.br/tema' })).toHaveAttribute('rel', /noopener/)
  await expect(p.getByText(/atualizado em 15\/12\/2026/)).toBeVisible()
  await p.getByRole('button', { name: 'Histórico' }).click()
  const h = page.getByRole('dialog', { name: 'Histórico' })
  await h.getByRole('button', { name: 'Ver', exact: true }).click()
  await expect(h.getByText('Primeira versão da tese')).toBeVisible()
  await h.getByRole('button', { name: /Restaurar a versão de 01\/12\/2026/ }).click()
  await expect(page.getByText('Versão restaurada. A anterior ficou no histórico.')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'wiki_versoes')?.corpo).toEqual({ p_id: 'w1' })
  expect(est.rpcs.find((x) => x.nome === 'wiki_restaurar')?.corpo).toEqual({ p_versao: 'v1' })
})

test('wiki: Procedimentos e Arquivos têm aba própria e o Ctrl K abre a página certa', async ({ page }) => {
  await simularSupabase(page, { biblioteca: wiki })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/wiki')
  await page.getByRole('tab', { name: /Procedimentos/ }).click()
  await expect(page.getByRole('button', { name: 'Checklist da perícia', exact: true })).toBeVisible()
  await page.getByRole('tab', { name: /Arquivos/ }).click()
  await expect(page.getByRole('button', { name: 'Nota técnica em PDF', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Checklist da perícia', exact: true })).toBeHidden()
  await page.goto('/wiki?item=w3')
  const d = page.getByRole('dialog', { name: 'Checklist da perícia' })
  await expect(d.getByRole('listitem').filter({ hasText: 'Separar exames' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('tab', { name: /Procedimentos/ })).toHaveAttribute('aria-selected', 'true')
})

test('wiki: o modelo com CPF escrito pede confirmação antes de salvar', async ({ page }) => {
  const est = await simularSupabase(page, { biblioteca: wiki })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/wiki')
  await page.getByRole('button', { name: 'Incluir' }).click()
  const d = page.getByRole('dialog', { name: 'Incluir na Wiki' })
  await d.getByLabel('Tipo').selectOption('modelo')
  await d.getByLabel('Título').fill('Procuração')
  await d.getByLabel(/^Texto/).fill('OUTORGANTE: Fulano, CPF 123.456.789-09')
  await d.getByRole('button', { name: 'Salvar' }).click()
  await expect(d.getByText(/O texto tem um CPF/)).toBeVisible()
  expect(est.rpcs.some((x) => x.nome === 'biblioteca_salvar')).toBe(false)
  await d.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByText('Incluído na Wiki.')).toBeVisible()
})

test('wiki: quem só lê não vê Incluir nem Editar, mas lê e vê o histórico', async ({ page }) => {
  await simularSupabase(page, { papel: 'colaborador', permissoes: { documentos: { acoes: ['ver'], escopo: 'todos' } }, biblioteca: wiki, versoesWiki })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/wiki')
  await expect(page.getByRole('button', { name: 'Sequela com maior esforço', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Incluir' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Editar/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Sequela com maior esforço', exact: true }).click()
  await page.getByRole('dialog', { name: 'Sequela com maior esforço' }).getByRole('button', { name: 'Histórico' }).click()
  const h = page.getByRole('dialog', { name: 'Histórico' })
  await expect(h.getByText(/01\/12\/2026/)).toBeVisible()
  await expect(h.getByRole('button', { name: /Restaurar/ })).toHaveCount(0)
})
