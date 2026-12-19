import { test, expect, type Page } from '@playwright/test'

// Modo demonstração (dados fictícios): fila "Fatais a conferir" em Tarefas.
async function entrarDemo(page: Page) {
  await page.goto('/login?demo')
  await page.locator('[data-estatico]').waitFor({ state: 'detached' })
  await page.getByLabel('E-mail').fill('ana@silvaprado.exemplo.br')
  await page.getByLabel('Senha', { exact: true }).fill('demo')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/seu-dia$/)
}

test('Tarefas: "Fatais a conferir" junta os prazos fatais sem conferência e confere na própria linha', async ({ page }, info) => {
  await entrarDemo(page)
  await page.evaluate(() => { history.pushState({}, '', '/tarefas'); dispatchEvent(new PopStateEvent('popstate')) })
  const kpi = page.getByRole('button', { name: /Fatais a conferir/ })
  await expect(kpi).toBeVisible()
  const antes = Number(await kpi.locator('strong').innerText())
  expect(antes).toBeGreaterThan(0)
  await kpi.click()
  await expect(kpi).toHaveAttribute('aria-pressed', 'true')
  const lista = page.locator('.seu-dia-lista .hv-row.tarefa')
  await expect(lista).toHaveCount(antes)
  await expect(page.getByText('De toda a equipe, seja qual for o filtro acima.')).toBeVisible()
  if (process.env.HIADV_FOTOS) await page.screenshot({ path: `${process.env.HIADV_FOTOS}/conferir-${info.project.name}.png`, fullPage: true })
  const primeira = lista.first()
  const titulo = (await primeira.locator('.titulo').innerText()).split('Prazo fatal')[0].trim()
  await primeira.getByRole('button', { name: /Marcar como conferido/ }).click()
  await expect(page.getByText('Prazo conferido.')).toBeVisible()
  await expect(kpi.locator('strong')).toHaveText(String(antes - 1))
  await expect(lista.filter({ hasText: titulo })).toHaveCount(0)
  await page.getByRole('button', { name: 'Desfazer' }).last().click()
  await expect(kpi.locator('strong')).toHaveText(String(antes))
  // voltar à lista normal
  await kpi.click()
  await expect(page.getByText('De toda a equipe, seja qual for o filtro acima.')).toHaveCount(0)
})
