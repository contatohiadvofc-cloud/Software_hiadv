import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

test('Monitor GERID: o painel do INSS mostra a cota e o aviso de 80%', async ({ page }) => {
  await simularSupabase(page, { papel: 'master', geridCota: { cota: 15, usados: 13, faixa: 0, base: 15, cheia_desde: null, bloqueia_novos: false } })
  await entrar(page); await page.waitForURL(/seu-dia/)
  await page.goto('/inss')
  const barra = page.locator('.gerid-cota')
  await expect(barra).toContainText('13 de 15 protocolos ativos')
  await expect(barra).toContainText('Perto do limite do plano. Troque a faixa em Seu HiAdv, Plano e pagamentos.')
  await expect(page.getByRole('progressbar', { name: 'Protocolos ativos do Monitor GERID' })).toHaveAttribute('aria-valuenow', '13')
})

test('Monitor GERID: o Gestor troca a faixa e a cobrança sai com boleto e Pix', async ({ page }) => {
  const estado = await simularSupabase(page, { papel: 'master', geridCota: { cota: 15, usados: 13, faixa: 0, base: 15, cheia_desde: null, bloqueia_novos: false } })
  await entrar(page); await page.waitForURL(/seu-dia/)
  await page.goto('/seu-hiadv')
  await page.getByRole('button', { name: 'Plano e pagamentos' }).click()
  const painel = page.getByRole('region', { name: 'Monitor GERID' })
  await expect(painel.getByRole('button', { name: 'Trocar a faixa' })).toBeDisabled()
  await painel.locator('label.sh-plano', { hasText: '+100 protocolos' }).click()
  await painel.getByRole('button', { name: 'Trocar a faixa' }).click()
  await expect(page.getByText(/Faixa trocada\. Cobrança de R\$\s?29,90/)).toBeVisible()
  expect(estado.rpcs.some((x) => x.nome === 'hiadv_gerid_contratar' && x.corpo.p_faixa === 100)).toBe(true)
  await expect.poll(() => estado.rpcs.some((x) => x.nome === 'fn:cobranca' && x.corpo.acao === 'emitir')).toBe(true)
  await expect(painel).toContainText('13 de 115 protocolos ativos')
})

test('Monitor GERID: sem o SQL no servidor, nada aparece', async ({ page }) => {
  await simularSupabase(page, { papel: 'master' })
  await entrar(page); await page.waitForURL(/seu-dia/)
  await page.goto('/inss')
  await expect(page.getByRole('heading', { level: 1, name: 'Painel do INSS' })).toBeVisible()
  await expect(page.locator('.gerid-cota')).toHaveCount(0)
})
