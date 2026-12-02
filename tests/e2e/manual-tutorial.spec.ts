import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

test('Central > Manuais: "Como funciona" com fluxo ilustrado e pesquisa', async ({ page }, info) => {
  await simularSupabase(page, { papel: 'code', central: [] })
  await entrar(page); await page.waitForURL(/seu-dia/)
  await page.goto('/central/manuais')
  await expect(page.getByRole('heading', { level: 1, name: 'Manuais do HiAdv' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Como funciona' })).toHaveAttribute('aria-pressed', 'true')
  const busca = page.getByLabel('Pesquisar como funciona')
  await busca.fill('juntada')
  await expect(page.getByRole('heading', { level: 2, name: 'Protocolo da peça aprovada' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Leitor do INSS (extensão do Gerid)' })).toHaveCount(0)
  await expect(page.getByLabel('Fluxo: Protocolo da peça aprovada').locator('li')).toHaveCount(5)
  await busca.fill('exigencia crps')
  await expect(page.getByRole('heading', { level: 2, name: 'Leitor do INSS (extensão do Gerid)' })).toBeVisible()
  await busca.fill('zzzz')
  await expect(page.getByText('Nada encontrado. Tente outra palavra.')).toBeVisible()
  await busca.fill('')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
  await busca.fill('protocolo'); await page.getByLabel('Fluxo: Protocolo da peça aprovada').scrollIntoViewIfNeeded()
  await page.screenshot({ path: `test-results/manual-tutorial-${info.project.name}.png`, fullPage: false })
})
