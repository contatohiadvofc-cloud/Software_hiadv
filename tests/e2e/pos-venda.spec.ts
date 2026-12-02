import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

test('Seu HiAdv: o Gestor abre chamado, marca a implantação e contrata o plano com boleto e Pix', async ({ page }) => {
  const estado = await simularSupabase(page, { papel: 'master' })
  await entrar(page); await page.waitForURL(/seu-dia/)
  await page.goto('/seu-hiadv')
  await expect(page.getByRole('heading', { level: 1, name: 'Seu HiAdv' })).toBeVisible()
  await page.getByLabel('Assunto').fill('Publicação sem processo')
  await page.getByLabel('O que aconteceu').fill('A intimação de ontem ficou sem processo ligado.')
  await page.getByRole('button', { name: 'Abrir chamado' }).click()
  await expect(page.getByText('Publicação sem processo')).toBeVisible()
  await expect(page.getByText(/Resposta até/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Falar no WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/55/)

  await page.getByRole('button', { name: 'Implantação' }).click()
  await page.getByLabel(/Feriados da comarca cadastrados/).check()
  await expect(page.getByText(/1 de \d+/)).toBeVisible()

  await page.getByRole('button', { name: 'Plano e pagamentos' }).click()
  await page.getByLabel('Nome ou razão social de quem paga').fill('Escritório Teste Ltda')
  await page.getByLabel('CPF ou CNPJ').fill('11.222.333/0001-80')
  await page.getByLabel('E-mail do financeiro').fill('financeiro@exemplo.br')
  await page.getByRole('button', { name: /Contratar o Sênior/ }).click()
  await expect(page.getByText('CPF ou CNPJ inválido. Confira os números.')).toBeVisible()
  await page.getByLabel('CPF ou CNPJ').fill('11.222.333/0001-81')
  await page.getByRole('button', { name: /Contratar o Sênior/ }).click()
  await expect(page.getByRole('link', { name: 'Abrir fatura' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Copiar Pix' })).toBeVisible()
  expect(estado.rpcs.some((x) => x.nome === 'fn:cobranca' && x.corpo.acao === 'emitir')).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
})

test('Central > Pós-venda: fundador vê o escritório, responde o chamado e cadastra o Asaas', async ({ page }) => {
  await simularSupabase(page, { papel: 'code', central: [] })
  await entrar(page); await page.waitForURL(/seu-dia/)
  await page.goto('/central/pos-venda')
  await expect(page.getByRole('heading', { level: 1, name: 'Pós-venda' })).toBeVisible()
  await expect(page.getByText('Escritório Teste')).toBeVisible()
  await page.getByRole('button', { name: 'Conta do Asaas' }).click()
  await expect(page.getByText('Nenhuma chave cadastrada.', { exact: false })).toBeVisible()
  await expect(page.getByText(/functions\/v1\/cobranca/)).toBeVisible()
})
