import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('foco: contorno sólido no item ativo do menu e volta ao cartão ao fechar a ficha', async ({ page }, info) => {
  test.skip(info.project.name !== 'computador', 'teclado no computador')
  await page.goto('/experimentar')
  const ativo = page.locator('.lateral .lateral-item[aria-current="page"]')
  await ativo.focus()
  await expect(ativo).toHaveCSS('outline-style', 'solid')
  await expect(ativo).toHaveCSS('outline-color', 'rgb(111, 155, 255)') // Azul Claro sobre o Marinho

  await page.goto('/area/trabalhista')
  const cartao = page.getByRole('button', { name: 'Bruno Teixeira', exact: true }).first()
  await cartao.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Bruno Teixeira' })).toBeVisible()
  await expect(page.getByRole('dialog')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(cartao).toBeFocused()
})

test('calendário do Seu dia sem erro de acessibilidade', async ({ page }, info) => {
  test.skip(info.project.name !== 'computador', 'o calendário fica ao lado no computador')
  await page.goto('/experimentar')
  await expect(page.locator('.sd-cal-grade')).toBeVisible()
  const r = await new AxeBuilder({ page }).include('.sd-calendario').analyze()
  expect(r.violations.map((v) => v.id)).toEqual([])
})
