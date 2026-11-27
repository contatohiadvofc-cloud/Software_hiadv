import { test, expect } from '@playwright/test'

test('o site de apresentação abre em hiadv.com.br e leva ao questionário e ao acesso', async ({ page }) => {
  await page.goto('/?ref=ABC2345')
  await expect(page.getByRole('heading', { level: 1, name: 'Seu escritório no controle, direto do celular.' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Aderir ao HiAdv' }).first()).toHaveAttribute('href', '/aderir?ref=ABC2345')
  await expect(page.getByRole('link', { name: 'Ver o sistema por dentro' })).toHaveAttribute('href', '#experimentar')
  await expect(page.getByRole('link', { name: 'Falar com o HiAdv no WhatsApp' })).toHaveAttribute('href', /wa\.me\/5549999730572/)
  await page.getByRole('button', { name: /Assistir à apresentação/ }).click()
  await expect(page.locator('#video-apresentacao')).toHaveAttribute('src', /\/video\/hiadv-apresentacao/)
  await page.getByRole('button', { name: 'Fechar' }).click()
  // botão de instalar só aparece quando o navegador oferece
  for (const b of await page.locator('[data-instalar]').all()) await expect(b).toBeHidden()
  await page.getByRole('link', { name: 'Entrar', exact: true }).first().click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { name: 'Entrar no HiAdv' })).toBeVisible()
})

test('quem já entrou vê "Abrir o HiAdv"', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sb-teste-auth-token', '{}'))
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Abrir o HiAdv' }).first()).toHaveAttribute('href', '/seu-dia')
})

test('site acessível (axe)', async ({ page }) => {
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
  await expect(page.getByRole('heading', { level: 1, name: 'Seu escritório no controle, direto do celular.' })).toBeVisible()
})

test('o que faz: três blocos diretos, sem promessa de recurso futuro', async ({ page }) => {
  await page.goto('/')
  const secao = page.locator('#o-que-faz')
  await expect(secao.getByRole('heading', { level: 2 })).toBeVisible()
  for (const t of ['Captura automática de intimações', 'Controladoria sem perder prazos', 'Cliente informado sem precisar chamar no WhatsApp']) await expect(secao.getByRole('heading', { level: 3, name: t })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Para todas as áreas da advocacia' })).toHaveCount(0)
  const texto = await page.locator('body').innerText()
  for (const proibido of [/em breve/i, /Master/, /Sara/, /quando forem lançad/i, /recrutamento/i, /chamadas? de (voz|vídeo)/i, /lista de espera/i]) expect(texto).not.toMatch(proibido)
  await expect(page.locator('#planos .sv-plano h3')).toHaveText(['Júnior', 'Pleno', 'Sênior'])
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

test('por dentro do HiAdv: cada tela tem título e abre em tamanho grande', async ({ page }) => {
  await page.goto('/')
  const secao = page.locator('#por-dentro')
  await expect(secao.getByRole('heading', { level: 2, name: 'Por dentro do HiAdv' })).toBeVisible()
  const itens = secao.locator('.sv-gal > li')
  expect(await itens.count()).toBeGreaterThanOrEqual(15)
  for (const li of await itens.all()) {
    await expect(li.locator('h4')).not.toBeEmpty()
    await expect(li.locator('p')).not.toBeEmpty()
  }
  await secao.getByRole('button', { name: 'Ampliar a tela Financeiro' }).click()
  const dlg = page.getByRole('dialog', { name: 'Financeiro' })
  await expect(dlg).toBeVisible()
  await expect(dlg.locator('img')).toHaveAttribute('src', '/site/tela-financeiro.webp')
  await expect.poll(() => dlg.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(2560)
  await dlg.getByRole('button', { name: 'Fechar' }).click()
  await expect(dlg).toBeHidden()
  await expect(secao.getByRole('button', { name: 'Ampliar a tela Financeiro' })).toBeFocused()
})

test('experimente: cada parada do roteiro troca a tela e abre a mesma tela na prévia', async ({ page }) => {
  await page.goto('/')
  const lista = page.getByRole('tablist', { name: 'Roteiro da prévia' })
  await lista.getByRole('tab', { name: /Financeiro/ }).click()
  await expect(page.locator('#exp-img')).toHaveAttribute('src', '/site/tela-financeiro.webp')
  const abrir = page.getByRole('link', { name: 'Abrir esta tela na prévia' })
  await expect(abrir).toHaveAttribute('href', '/experimentar?ir=%2Ffinanceiro')
  await abrir.click()
  await expect(page).toHaveURL(/\/financeiro/)
  await expect(page.getByRole('region', { name: 'Prévia do HiAdv' })).toContainText('Financeiro')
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
  const testar = page.getByRole('link', { name: /Testar grátis/ })
  await expect(testar).toHaveAttribute('href', /\/aderir/)
  await expect(page.getByRole('link', { name: /Abrir o HiAdv/ })).toHaveAttribute('href', /\/login|\/seu-dia/)
  // a instalação fica nas Dúvidas, não no primeiro bloco
  await expect(page.locator('.sv-comecar [data-instalar-guia]')).toHaveCount(0)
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
