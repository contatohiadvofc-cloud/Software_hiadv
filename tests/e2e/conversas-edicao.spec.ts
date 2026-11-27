import { test, expect } from '@playwright/test'

test.use({ viewport: { width: 390, height: 800 } })

async function abrir(page: import('@playwright/test').Page, nome: RegExp) {
  await page.goto('/experimentar')
  await page.getByRole('link', { name: /^Conversas/ }).first().click()
  await page.locator('.cv-item').filter({ has: page.locator('.cv-item-nome').filter({ hasText: nome }) }).first().click()
}

test('prévia: editar nome, descrição e ícone do grupo gera aviso de sistema', async ({ page }) => {
  await abrir(page, /Previdenciário/)
  await page.getByRole('button', { name: 'Previdenciário: ver dados' }).click() // no celular os dados abrem tocando no título, como no WhatsApp
  await page.getByRole('button', { name: /Editar nome, descrição e ícone/ }).click()
  await page.getByLabel('Nome do grupo').fill('')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('alert')).toContainText('Dê um nome')
  await page.getByLabel('Nome do grupo').fill('Previdenciário Master')
  await page.getByRole('button', { name: 'Ícone ⚖️' }).click()
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('heading', { name: 'Previdenciário Master' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('note').filter({ hasText: 'mudou o nome do grupo para "Previdenciário Master"' })).toBeVisible()
  await expect(page.getByRole('note').filter({ hasText: 'mudou o ícone do grupo' })).toBeVisible()
})

test('prévia: fixar e silenciar uma conversa direta e editar o contato', async ({ page }) => {
  await abrir(page, /Júlia/)
  await page.getByRole('button', { name: /: ver dados$/ }).click() // no celular os dados abrem tocando no título
  await page.getByRole('switch', { name: /Fixar conversa/ }).check()
  await page.getByRole('button', { name: '8 horas' }).click()
  await expect(page.getByText(/Silenciada até/)).toBeVisible()
  await page.getByRole('button', { name: 'Editar contato' }).click()
  await page.getByLabel('Nome que a equipe vê').fill('Júlia (revisão)')
  await page.getByLabel('E-mail de contato (opcional)').fill('errado')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('alert')).toContainText('e-mail')
  await page.getByLabel('E-mail de contato (opcional)').fill('julia.contato@exemplo.br')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect(page.getByRole('heading', { name: 'Júlia (revisão)' })).toBeVisible()
})
