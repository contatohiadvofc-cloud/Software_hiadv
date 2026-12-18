import { test, expect, type Page } from '@playwright/test'

// Modo demonstração (dados fictícios): o fluxo inteiro do núcleo, sem servidor.
async function entrarDemo(page: Page) {
  await page.goto('/login?demo')
  await page.locator('[data-estatico]').waitFor({ state: 'detached' })
  await page.getByLabel('E-mail').fill('ana@silvaprado.exemplo.br')
  await page.getByLabel('Senha', { exact: true }).fill('demo')
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL(/\/seu-dia$/)
}

test('intimação → prazo fatal → tarefa → conferência → Seu dia → concluir com desfazer', async ({ page }, info) => {
  // data fixa fora do recesso forense (20/12 a 20/01): ali o prazo de 5 dias cairia depois dos próximos 7 dias do Seu dia
  await page.clock.setFixedTime(new Date('2026-06-10T12:00:00-03:00'))
  await entrarDemo(page)
  // navega por dentro do app: os dados do demo vivem na memória da página
  await page.evaluate(() => { history.pushState({}, '', '/publicacoes'); dispatchEvent(new PopStateEvent('popstate')) })
  const item = page.locator('.pub-item', { hasText: 'Designo audiência de conciliação' })
  // fila de triagem: "Cumprir" registra a decisão e abre a calculadora
  await item.getByRole('button', { name: 'Cumprir' }).click()
  const d = page.getByRole('dialog', { name: 'Calcular prazo' })
  await d.getByLabel('Prazo (dias)').fill('5')
  await d.getByRole('button', { name: 'Calcular' }).click()
  await expect(d.getByText('Último dia:')).toBeVisible()
  await expect(d.getByRole('checkbox', { name: /Prazo fatal/ })).toBeChecked()
  await d.getByLabel('O que precisa ser feito').fill('Confirmar presença na audiência')
  await d.getByRole('button', { name: /Criar tarefa com prazo em/ }).click()
  // com prazo interno (N dias úteis antes, Regras de atenção) ou só o fatal, quando não sobra dia útil antes dele
  await expect(page.getByText(/Tarefa criada( com prazo fatal em|: interno .* fatal )/)).toBeVisible()
  // decidida, sai de "A triar" e aparece em "Decididas"
  await page.getByRole('button', { name: 'Decididas' }).click()
  await expect(item.getByRole('link', { name: /Virou tarefa/ })).toBeVisible()
  await expect(item.locator('.pub-decidida')).toContainText('Cumprir')
  await page.screenshot({ path: info.outputPath('publicacoes.png') })

  // Seu dia: aparece como prazo e abre o detalhe com a conferência
  await page.evaluate(() => { history.pushState({}, '', '/seu-dia'); dispatchEvent(new PopStateEvent('popstate')) })
  await page.getByRole('button', { name: /Confirmar presença na audiência/ }).first().click()
  const det = page.getByRole('dialog', { name: 'Confirmar presença na audiência' })
  await expect(det.getByText('Prazo ainda não conferido.')).toBeVisible()
  await det.getByRole('button', { name: 'Marcar como conferido' }).click()
  await expect(det.getByText(/Prazo conferido por/)).toBeVisible()
  await page.screenshot({ path: info.outputPath('conferido.png') })
  await det.getByRole('button', { name: 'Concluir tarefa' }).click()
  await expect(page.getByRole('button', { name: /Confirmar presença na audiência/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Desfazer' }).last().click()
  await expect(page.getByRole('button', { name: /Confirmar presença na audiência/ }).first()).toBeVisible()
})

test('financeiro do demo: total por cliente e valores tabulares', async ({ page }, info) => {
  await entrarDemo(page)
  await page.goto('/financeiro')
  await expect(page.getByRole('heading', { name: 'Financeiro' })).toBeVisible()
  const por = page.getByRole('region', { name: 'Por cliente' })
  if (await por.count()) {
    await expect(por.locator('.fin-valor').first()).toHaveCSS('font-variant-numeric', 'tabular-nums')
    await expect(por.locator('.fin-valor').first()).toHaveText(/R\$\s?[\d.]+,\d{2}/)
  }
  await page.screenshot({ path: info.outputPath('financeiro.png'), fullPage: true })
  const largura = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(largura).toBeLessThanOrEqual(0)
})
