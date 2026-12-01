import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

test('Leitor do INSS: baixa a extensão e gera o código pessoal (com a chave publicável, nunca a secreta)', async ({ page }) => {
  const est = await simularSupabase(page, {})
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/integracoes')
  const c = page.locator('.leitor-inss')
  await expect(c.getByRole('heading', { name: 'Leitor do INSS' })).toBeVisible()
  await expect(c.getByRole('link', { name: 'Baixar a extensão' })).toHaveAttribute('href', '/extensao/hiadv-leitor-inss.zip')
  await c.getByRole('button', { name: 'Gerar meu código' }).click()
  const campo = c.getByLabel('Código da extensão')
  await expect(campo).toHaveValue(/^HIADV1\./)
  const dados = JSON.parse(Buffer.from((await campo.inputValue()).slice(7), 'base64').toString())
  expect(dados.t).toBe('f'.repeat(64))
  expect(dados.k).not.toMatch(/secret|service_role/i)
  expect(est.rpcs.some((x) => x.nome === 'hiadv_inss_chave_gerar')).toBe(true)
})

test('o arquivo da extensão existe no site', async ({ request }) => {
  const r = await request.get('/extensao/hiadv-leitor-inss.zip')
  expect(r.status()).toBe(200)
  expect((await r.body()).subarray(0, 2).toString()).toBe('PK')
})

test('painel do INSS: filtra, mostra parados e liga um requerimento sem caso', async ({ page }) => {
  await simularSupabase(page, {
    inssPainel: [
      { protocolo: '1234567890', servico: 'Auxílio-Acidente', situacao: 'Exigência', caso: 'c1', cliente: 'Paulo Dias', ultimo_tipo: 'exigencia', ultimo_texto: 'Apresentar a CAT em 30 dias.', parado_dias: 5, exigencias: 1 },
      { protocolo: '9876543210', servico: 'Aposentadoria por Idade Rural', situacao: 'Em análise', caso: null, cliente: null, ultimo_tipo: 'situacao', ultimo_texto: 'Em análise', parado_dias: 61, exigencias: 0 },
    ],
  })
  await entrar(page); await expect(page).toHaveURL(/\/seu-dia$/); await page.goto('/inss')
  await expect(page.getByRole('heading', { level: 1, name: 'Painel do INSS' })).toBeVisible()
  await page.getByRole('button', { name: /Parados há 45\+ dias/ }).click()
  await expect(page.getByText('Paulo Dias')).toHaveCount(0)
  await expect(page.getByText(/61\s*dias sem andamento/)).toBeVisible()
  await page.getByRole('button', { name: /Sem caso/ }).click()
  await page.getByRole('button', { name: 'Ligar ao caso' }).click()
  await expect(page.getByRole('dialog', { name: 'Ligar o requerimento 9876543210' })).toBeVisible()
})
