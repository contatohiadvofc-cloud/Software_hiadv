import { test, expect, type Page, type Locator } from '@playwright/test'
import { RECURSO_CHAMADAS, RECURSO_VIDEO } from '../../src/lib/recursos'

// Auditoria C (conversas, contatos, chamadas). Tudo na prévia, com dados fictícios.
// a chamada (C-003/C-009) precisa de câmera e microfone falsos: sem eles o getUserMedia falha e o app sai da chamada com aviso
test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } })
async function abrirConversas(page: Page) {
  await page.goto('/experimentar')
  await page.getByRole('link', { name: /^Conversas/ }).first().click()
  await expect(page.getByRole('tab', { name: /Equipe/ })).toBeVisible()
}
/** Pressionar e segurar com o dedo (como no celular) e soltar: o navegador dispara o clique em seguida. */
async function segurar(page: Page, alvo: Locator) {
  const r = (await alvo.boundingBox())!
  const p = { clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }
  await alvo.dispatchEvent('pointerdown', { pointerType: 'touch', button: 0, isPrimary: true, ...p })
  await page.waitForTimeout(600)
  await alvo.dispatchEvent('pointerup', { pointerType: 'touch', ...p })
  await alvo.dispatchEvent('click', p)
}

test('C-001/C-002: o chat abre na última mensagem e a página não rola', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await abrirConversas(page)
  await page.getByText(/Equipe Silva/).first().click()
  await expect(page.getByRole('textbox', { name: 'Escrever mensagem' })).toBeVisible()
  await page.waitForTimeout(600)
  const m = await page.evaluate(() => { const el = document.querySelector('.cv-msgs')!; return { falta: el.scrollHeight - el.scrollTop - el.clientHeight, doc: document.documentElement.scrollHeight - innerHeight } })
  expect(m.falta).toBeLessThanOrEqual(2)
  expect(m.doc).toBeLessThanOrEqual(1)
  await expect(page.getByRole('textbox', { name: 'Escrever mensagem' })).toBeInViewport()
})

test('C-010: busca sem acento em conversas, contatos e comunidades', async ({ page }) => {
  await abrirConversas(page)
  await page.getByRole('textbox', { name: 'Buscar' }).fill('julia')
  await expect(page.locator('.cv-item-nome', { hasText: 'Júlia Reis' })).toBeVisible()
  await page.getByRole('tab', { name: 'Contatos' }).click()
  await page.getByRole('textbox', { name: 'Buscar' }).fill('julia')
  await expect(page.locator('.cv-item-nome', { hasText: 'Júlia Reis' })).toBeVisible()
  await page.getByRole('tab', { name: /Comunidades/ }).click()
  await page.getByRole('textbox', { name: 'Buscar' }).fill('previdenciario')
  await expect(page.locator('.cv-item-nome', { hasText: 'Mestres Previdenciários' })).toBeVisible()
})

test('C-012: apagar pede confirmação, deixa "Você apagou esta mensagem" e dá para desfazer', async ({ page }) => {
  await abrirConversas(page)
  await page.getByText(/Equipe Silva/).first().click()
  await page.getByRole('textbox', { name: 'Escrever mensagem' }).fill('mensagem para apagar')
  await page.getByRole('button', { name: 'Enviar', exact: true }).click()
  const minha = page.locator('.cv-linha[data-meu] .cv-balao', { hasText: 'mensagem para apagar' })
  await minha.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Apagar' }).click()
  await page.getByRole('button', { name: 'Apagar para todos' }).click()
  await expect(page.getByText('Você apagou esta mensagem')).toBeVisible()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.locator('.cv-balao', { hasText: 'mensagem para apagar' })).toBeVisible()
})

test('C-013/C-017: segurar a mensagem abre o menu, que continua aberto ao soltar; Esc fecha', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await abrirConversas(page)
  await page.getByText(/Equipe Silva/).first().click()
  await segurar(page, page.locator('.cv-linha:not([data-meu]) .cv-balao').last())
  await expect(page.getByRole('menu')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)
})

test('C-018: segurar seleciona conversas; arquivar com desfazer e filtro Arquivadas', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await abrirConversas(page)
  const julia = page.locator('.cv-item').filter({ has: page.locator('.cv-item-nome', { hasText: 'Júlia Reis' }) })
  await segurar(page, julia)
  await expect(page.getByRole('toolbar', { name: 'Ações para as conversas selecionadas' })).toBeVisible()
  await page.getByRole('button', { name: 'Arquivar' }).click()
  await expect(julia).toHaveCount(0)
  await page.getByRole('button', { name: /^Arquivadas/ }).click()
  await expect(julia).toBeVisible()
  await page.getByRole('button', { name: 'Todas' }).click()
  await page.getByRole('button', { name: 'Não lidas', exact: true }).click()
  await expect(page.locator('.cv-item-nome', { hasText: 'Previdenciário' })).toHaveCount(0)
})

test('C-018: a conversa da equipe toda não pode ser apagada', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await abrirConversas(page)
  await segurar(page, page.locator('.cv-item').filter({ has: page.locator('.cv-item-nome', { hasText: 'Equipe Silva' }) }))
  await expect(page.getByRole('button', { name: 'Apagar' })).toBeDisabled()
})

test('C-025: ficha do contato com etiquetas, notas, histórico e bloqueio com confirmação', async ({ page }) => {
  await abrirConversas(page)
  await page.getByRole('tab', { name: 'Contatos' }).click()
  await page.getByText(/Perito Dr/).first().click()
  await page.getByRole('textbox', { name: 'Nova etiqueta' }).fill('Perito')
  await page.getByRole('button', { name: 'Adicionar' }).click()
  await expect(page.locator('.cv-etiquetas-grandes li', { hasText: 'Perito' })).toBeVisible()
  await page.getByRole('tab', { name: 'Notas' }).click()
  await page.getByLabel('Nota interna (só a equipe vê)').fill('Atende perícias às terças')
  await page.getByRole('button', { name: 'Salvar nota' }).click()
  await expect(page.getByText('Atende perícias às terças')).toBeVisible()
  await page.getByRole('tab', { name: 'Histórico' }).click()
  await expect(page.getByText('escreveu uma nota interna')).toBeVisible()
  await page.getByRole('tab', { name: 'Detalhes' }).click()
  await page.getByRole('button', { name: 'Bloquear' }).click()
  await page.getByRole('dialog', { name: 'Bloquear contato' }).getByRole('button', { name: 'Bloquear' }).click()
  await expect(page.getByText(/Contato bloqueado/).first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'WhatsApp' })).toHaveCount(0)
})

test('C-026: tocar no campo abre a edição com o foco nele', async ({ page }) => {
  await abrirConversas(page)
  await page.getByRole('tab', { name: 'Contatos' }).click()
  await page.getByText(/APS Exemplo/).first().click()
  await page.getByRole('button', { name: 'Editar observação' }).click()
  await expect(page.getByLabel('Observação (opcional)')).toBeFocused()
})

test('C-034: arquivo .exe é recusado com o nome do arquivo', async ({ page }) => {
  await abrirConversas(page)
  await page.getByText(/Equipe Silva/).first().click()
  await page.locator('.cv-comp input[type=file]').setInputFiles({ name: 'instalar.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ') })
  await expect(page.getByText(/"instalar.exe" não pode ser enviado/)).toBeVisible()
})

test('C-003/C-009: sozinho na chamada o quadro fica inteiro; sair libera câmera e microfone', async ({ page, context }) => {
  test.skip(!RECURSO_CHAMADAS, 'congelado: chamadas de voz/vídeo fora do app (src/lib/recursos.ts)')
  await context.grantPermissions(['microphone', 'camera'])
  await page.setViewportSize({ width: 390, height: 844 })
  await abrirConversas(page)
  await page.getByText(/Equipe Silva/).first().click()
  await page.getByRole('button', { name: RECURSO_VIDEO ? 'Chamada de vídeo' : 'Chamada de voz' }).click()
  await expect(page.getByText(/Chamando…/)).toBeVisible({ timeout: 10_000 })
  const r = (await page.locator('.ch-tile').first().boundingBox())!
  expect(r.x).toBeGreaterThanOrEqual(0)
  expect(r.x + r.width).toBeLessThanOrEqual(391)
  await expect(page.getByRole('button', { name: 'Silenciar microfone' })).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Sair da chamada' }).click()
  await expect(page.locator('.ch')).toHaveCount(0)
})

test('C-042: na seleção de comunidades o botão diz "Sair da comunidade"', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await abrirConversas(page)
  await page.getByRole('tab', { name: /Comunidades/ }).click()
  await segurar(page, page.locator('.cv-item').first())
  await expect(page.getByRole('button', { name: 'Sair da comunidade' })).toBeVisible()
})
