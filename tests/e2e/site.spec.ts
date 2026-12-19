import { test, expect } from '@playwright/test'

test('o site de apresentação abre em hiadv.com.br e leva ao questionário e ao acesso', async ({ page }) => {
  await page.goto('/?ref=ABC2345')
  await expect(page.getByRole('heading', { level: 1, name: 'Intimação vira prazo. Prazo vira tarefa.' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Testar grátis por 30 dias' })).toHaveAttribute('href', '/aderir?ref=ABC2345')
  await expect(page.getByRole('link', { name: 'Calcular um prazo agora' })).toHaveAttribute('href', '#prazo')
  await expect(page.getByRole('link', { name: 'Falar com o HiAdv no WhatsApp' })).toHaveAttribute('href', /wa\.me\/5549999730572/)
  await page.getByRole('link', { name: 'Entrar', exact: true }).first().click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { name: 'Entrar no HiAdv' })).toBeVisible()
})

test('calculadora de prazo, mesa arrastável, avisos do Meu Processo e tema', async ({ page }) => {
  await page.goto('/')
  await page.locator('#dDisp').fill('2026-03-02')
  await page.getByRole('button', { name: 'Contar o prazo' }).click()
  await expect(page.locator('#resPrazo')).toContainText('Vence em', { timeout: 5000 })
  await page.getByRole('button', { name: 'Avançar etapa' }).click()
  await page.getByRole('button', { name: 'Avançar etapa' }).click()
  await expect(page.locator('#estado')).toContainText('virou tarefa')
  await page.getByRole('button', { name: 'Avisar audiência' }).click()
  await expect(page.locator('#notif')).toContainText('Audiência de conciliação')
  const antes = await page.evaluate(() => document.documentElement.dataset.tema)
  await page.locator('#tema').click()
  expect(await page.evaluate(() => document.documentElement.dataset.tema)).not.toBe(antes)
})

test('quem já entrou vê "Abrir o HiAdv"', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sb-teste-auth-token', '{}'))
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Abrir o HiAdv' }).first()).toHaveAttribute('href', '/seu-dia')
})

test('site acessível (axe)', async ({ page }) => {
  // contraste medido no estado final: as entradas do site (.surge, legendas) esmaecem por 0,7 s e o axe pegava o meio da transição
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const { default: AxeBuilder } = await import('@axe-core/playwright')
  const r = await new AxeBuilder({ page }).analyze()
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([])
})

test('login e questionário têm caminho de volta ao site', async ({ page }) => {
  await page.goto('/aderir')
  await expect(page.getByRole('link', { name: 'Voltar ao site' })).toHaveAttribute('href', '/')
  await page.goto('/login')
  await page.locator('[data-estatico]').waitFor({ state: 'detached' })
  await page.getByRole('link', { name: 'Voltar ao site' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Intimação vira prazo. Prazo vira tarefa.' })).toBeVisible()
})

test('núcleo honesto: Júnior, Pleno e Sênior, sem promessa de recurso futuro', async ({ page }) => {
  await page.goto('/')
  for (const t of ['Intimações e prazos', 'Clientes e casos', 'Tarefas e agenda', 'Financeiro']) await expect(page.getByRole('heading', { level: 3, name: t })).toBeVisible()
  const texto = await page.locator('body').innerText()
  for (const proibido of [/em breve/i, /Master/, /quando forem lançad/i, /recrutamento/i, /chamadas? de (voz|vídeo)/i, /lista de espera/i, /preço de 10/, /Sara Integrada já/i]) expect(texto).not.toMatch(proibido)
  await expect(page.locator('#planos .face.frente h3')).toHaveText(['Júnior', 'Pleno', 'Sênior'])
  await expect(page.locator('#planos .face.frente a').first()).toHaveAttribute('href', '/aderir')
})

test('links e imagens do site são válidos', async ({ page, request }) => {
  await page.goto('/')
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''))
  expect(hrefs.filter((h) => h.startsWith('http://'))).toEqual([])
  for (const h of hrefs.filter((h) => h.startsWith('#') && h.length > 1)) expect(await page.locator(h).count(), h).toBe(1)
  for (const h of [...new Set(hrefs.filter((h) => h.startsWith('/') && !h.startsWith('//')))]) {
    const r = await request.get(h.split('#')[0]); expect(r.status(), h).toBeLessThan(400)
  }
  for (const img of await page.locator('img').all()) {
    expect(await img.getAttribute('src')).toBeTruthy()
    expect(await img.getAttribute('alt')).not.toBeNull()
  }
})

test('por dentro do HiAdv: faixa de telas reais com legenda', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 2, name: 'Por dentro do HiAdv' })).toBeAttached()
  expect(await page.locator('.faixa figure.quadro figcaption').count()).toBeGreaterThanOrEqual(8)
})

test('palco de telas: setas e pontos trocam a tela da frente', async ({ page }) => {
  await page.goto('/')
  const palco = page.locator('#palcoTelas')
  await palco.scrollIntoViewIfNeeded()
  await expect(palco.locator('.quadro.ativo figcaption')).toHaveText('Seu dia: o que vence hoje e o que está atrasado')
  await page.getByRole('button', { name: 'Próxima tela' }).click()
  await expect(palco.locator('.quadro.ativo figcaption')).toHaveText('Publicações que viram prazo')
  await page.getByRole('button', { name: /Tela 7: Honorários/ }).click()
  await expect(palco.locator('.quadro.ativo figcaption')).toHaveText('Honorários e parcelas')
  await page.getByRole('button', { name: 'Tela anterior' }).click()
  await expect(palco.locator('.quadro.ativo figcaption')).toHaveText('Do contato até virar cliente')
})

test('aviso de cookies aparece uma vez, leva à política e some ao confirmar', async ({ page }) => {
  await page.goto('/')
  const aviso = page.getByRole('region', { name: 'Aviso de cookies' })
  await expect(aviso).toBeVisible()
  await expect(aviso.getByRole('link', { name: 'Saiba mais' })).toHaveAttribute('href', '/privacidade/#pp-10')
  await aviso.getByRole('button', { name: 'Entendi' }).click()
  await expect(aviso).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('region', { name: 'Aviso de cookies' })).toHaveCount(0)
  await page.goto('/privacidade/')
  await expect(page.getByRole('heading', { level: 1, name: 'Política de Privacidade e Cookies' })).toBeVisible()
  await expect(page.getByText(/Felipe Schena Lanhi e Deividy Ryan de Jesus Batista/).first()).toBeVisible()
})

test('site enxuto: testar e abrir no topo, instalar nas dúvidas à mão em qualquer aparelho', async ({ page }, info) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Testar grátis', exact: true }).first()).toHaveAttribute('href', /\/aderir/)
  await expect(page.getByRole('link', { name: 'Entrar', exact: true }).first()).toHaveAttribute('href', '/login')
  // a instalação fica nas Dúvidas, não no primeiro bloco
  await page.locator('#duvidas summary', { hasText: 'Como instalo o app' }).click()
  await page.locator('#duvidas [data-instalar-guia]').click()
  const d = page.getByRole('dialog', { name: 'Instalar o HiAdv' })
  await expect(d).toBeVisible()
  const esperado = info.project.name === 'iphone' ? /Safari/ : info.project.name === 'celular' ? /três pontinhos/ : /barra de endereço/
  await expect(d.locator('p:visible').first()).toContainText(esperado)
  await d.getByRole('button', { name: 'Fechar' }).click()
  await expect(d).toBeHidden()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
  for (const t of ['Algum destes é o seu dia hoje?', 'O que muda no seu escritório', 'Como aderir']) await expect(page.getByRole('heading', { name: t })).toHaveCount(0)
})

test('seção Baixe os apps: HiAdv para o escritório, Meu Processo para o cliente', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Baixar os apps' }).first().click()
  const apps = page.locator('#apps')
  await expect(apps.getByRole('heading', { name: 'HiAdv', exact: true })).toBeVisible()
  await expect(apps.getByRole('heading', { name: 'Meu Processo', exact: true })).toBeVisible()
  await apps.getByRole('button', { name: 'Instalar o HiAdv' }).click()
  await expect(page.getByRole('dialog', { name: 'Instalar o HiAdv' })).toBeVisible()
  await page.getByRole('button', { name: 'Fechar' }).click()
  await apps.getByRole('button', { name: 'Abrir' }).click()
  await expect(apps.getByRole('alert')).toHaveText('Cole aqui o link que o escritório enviou.')
  await apps.getByLabel('Cole o link que o escritório enviou').fill('https://hiadv.com.br/mp/123')
  await apps.getByRole('button', { name: 'Abrir' }).click()
  await expect(apps.getByRole('alert')).toContainText('não parece o link')
  await apps.getByRole('link', { name: 'Ver um exemplo do app' }).click()
  await expect(page).toHaveURL(/\/mp#demo$/)
})
