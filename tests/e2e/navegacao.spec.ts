import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

// Auditorias A e D (27/11/2026): voltar do aparelho, login, 404, sair, fluxo site → aderir → app e Meu Processo.

test('Voltar do aparelho fecha só a janela aberta e fica na tela', async ({ page }) => {
  await simularSupabase(page, {})
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  // busca
  await page.getByRole('button', { name: 'Buscar cliente, caso, processo ou CPF' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  // fechar pelo X/Cancelar não deixa entrada sobrando: Voltar depois sai do Seu dia normalmente
  await page.getByRole('button', { name: 'Buscar cliente, caso, processo ou CPF' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(/\/seu-dia$/)
})

test('Voltar fecha o Modo foco sem sair do Seu dia', async ({ page }) => {
  await simularSupabase(page, {})
  await entrar(page)
  await page.getByRole('button', { name: 'Modo foco' }).click()
  await expect(page.getByRole('dialog', { name: 'Modo foco' })).toBeVisible()
  await expect(page).toHaveURL(/\/seu-dia$/) // login terminou de navegar
  // a janela só "pertence" ao Voltar depois de ganhar a entrada no histórico (pushState no efeito)
  await page.waitForFunction(() => typeof (history.state as { hvDialogo?: number } | null)?.hvDialogo === 'number')
  await page.goBack()
  await expect(page.getByRole('dialog', { name: 'Modo foco' })).toHaveCount(0)
  await expect(page).toHaveURL(/\/seu-dia$/)
})

test('login: quem já está logado vai direto ao app e o login sai do histórico', async ({ page }) => {
  await simularSupabase(page, {})
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await expect(page).toHaveTitle('Seu dia · HiAdv')
  // o login foi trocado (replace): voltar não mostra o login com a sessão aberta
  await page.goBack()
  await expect(page).not.toHaveURL(/\/login/)
  await page.goto('/login')
  await expect(page).toHaveURL(/\/seu-dia$/)
})

test('login: erro junto do campo que falta, com foco nele', async ({ page }) => {
  await simularSupabase(page, {})
  await page.goto('/login')
  await page.locator('[data-estatico]').waitFor({ state: 'detached' })
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByLabel('E-mail')).toBeFocused()
  await expect(page.getByLabel('E-mail')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText('Informe o seu e-mail.')).toBeVisible()
  await expect(page.getByLabel('E-mail')).toHaveAttribute('inputmode', 'email')
  await expect(page.getByLabel('E-mail')).toHaveAttribute('autocapitalize', 'none')
})

test('endereço inexistente mostra página 404 com caminhos', async ({ page }) => {
  await page.goto('/nao-existe-mesmo')
  await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible()
  await expect(page).toHaveTitle(/Página não encontrada/)
  await expect(page.getByRole('link', { name: 'Ir para o site' })).toHaveAttribute('href', '/')
  await expect(page.getByRole('link', { name: 'Abrir o HiAdv' })).toBeVisible()
})

test('Sair fica no menu da conta e pede confirmação', async ({ page }) => {
  await simularSupabase(page, {})
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await expect(page.getByRole('button', { name: 'Sair', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: /^Conta de/ }).click()
  const menu = page.getByRole('menu', { name: 'Conta' })
  await expect(menu.getByRole('menuitem', { name: 'Configurações' })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: 'Ajuda e manual' })).toBeVisible()
  await expect(menu.getByRole('menuitemradio', { name: 'Automático' })).toBeVisible()
  await menu.getByRole('menuitem', { name: 'Sair' }).click()
  const conf = page.getByRole('dialog', { name: 'Sair do HiAdv?' })
  await expect(conf).toBeVisible()
  await conf.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.getByRole('button', { name: /^Conta de/ }).click()
  await page.getByRole('menuitem', { name: 'Sair' }).click()
  await page.getByRole('dialog', { name: 'Sair do HiAdv?' }).getByRole('button', { name: 'Sair' }).click()
  await expect(page).toHaveURL(/\/login/)
})

test('tema: a barra de status acompanha o tema escolhido', async ({ page }) => {
  await simularSupabase(page, {})
  await entrar(page)
  await page.getByRole('button', { name: /^Conta de/ }).click()
  await page.getByRole('menuitemradio', { name: 'Claro' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#f5f2ed')
  await page.getByRole('menuitemradio', { name: 'Escuro' }).click()
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#1c1c1e')
})

test('celular: "Mais" dá acesso a Agenda, Financeiro e Configurações', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'só no celular')
  await simularSupabase(page, {})
  await entrar(page)
  const barra = page.getByRole('navigation', { name: 'Navegação do celular' })
  await barra.getByRole('link', { name: 'Mais' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Mais' })).toBeVisible()
  await expect(page).toHaveTitle('Mais · HiAdv')
  for (const n of [/Agenda/, /Configurações/, /Ajuda e manual/]) await expect(page.getByRole('link', { name: n })).toBeVisible()
  await page.getByRole('link', { name: /Agenda/ }).click()
  await expect(page).toHaveURL(/\/agenda$/)
  await expect(barra.getByRole('link', { name: 'Mais' })).toHaveAttribute('aria-current', 'page')
})

test('celular: Configurações sem rolagem lateral', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'só no celular')
  await simularSupabase(page, {})
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/configuracoes')
  await expect(page.getByRole('navigation', { name: 'Grupos de configuração' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
})

test('site → aderir → app: botões do topo levam ao lugar certo', async ({ page }) => {
  await simularSupabase(page, { vagas: 10 })
  await page.goto('/')
  await expect(page.locator('nav [data-entrar]')).toHaveAttribute('href', '/login')
  await page.locator('nav [data-aderir]').click()
  await expect(page).toHaveURL(/\/aderir/)
  await expect(page.getByRole('heading', { level: 1, name: 'Qual HiAdv combina com o seu escritório?' })).toBeVisible()
  await page.getByRole('link', { name: /Voltar ao site/ }).click()
  await expect(page).toHaveURL(/\/$/)
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'Entrar no HiAdv' })).toBeVisible()
  await expect(page).toHaveTitle('Entrar · HiAdv')
})

test('aderir: erro junto do campo, com foco no primeiro inválido', async ({ page }) => {
  await simularSupabase(page, { vagas: 10 })
  await page.goto('/aderir')
  await page.getByRole('button', { name: 'Começar' }).click()
  for (const grupo of [['Sozinho(a)'], ['Até 100'], ['Uma'], ['Previdenciário'], ['Não perder prazos e intimações']]) {
    for (const r of grupo) await page.getByRole('button', { name: r, exact: true }).click()
    if (['Previdenciário', 'Não perder prazos e intimações'].includes(grupo[0])) await page.getByRole('button', { name: /Continuar|Ver meu plano/ }).click()
  }
  await page.getByLabel('Nome completo').fill('Carla Souza')
  await page.getByLabel('E-mail').fill('x@y')
  await page.getByLabel('WhatsApp').fill('49988881111')
  await expect(page.getByLabel('WhatsApp')).toHaveValue('(49) 98888-1111')
  await page.getByRole('button', { name: 'Pedir adesão' }).click()
  await expect(page.getByLabel('E-mail')).toBeFocused()
  await expect(page.getByLabel('E-mail')).toHaveAttribute('aria-invalid', 'true')
  await expect(page.getByText(/E-mail inválido/)).toBeVisible()
  await expect(page.getByText('Marque que concorda com o uso dos dados para o contato.')).toBeVisible()
})

test('Meu Processo: Voltar na conversa volta ao caso, sem fechar o app', async ({ page }) => {
  await page.goto('/mp/demo')
  await expect(page.getByRole('heading', { name: 'Olá, Rita' })).toBeVisible()
  await page.getByRole('button', { name: /Conversa/ }).click()
  await expect(page.getByRole('heading', { name: 'Conversa com o escritório' })).toBeVisible()
  await expect(page).toHaveTitle('Conversa · Meu Processo')
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Olá, Rita' })).toBeVisible()
  await expect(page).toHaveURL(/\/mp#demo$/)
})

test('Meu Processo sem link: colar o link recebido abre o processo', async ({ page }) => {
  await page.goto('/mp')
  await expect(page.getByRole('heading', { name: 'Seu processo, sem precisar perguntar' })).toBeVisible()
  await page.getByLabel('Já tem o link? Cole aqui').fill('isto não é link')
  await page.getByRole('button', { name: 'Abrir meu processo' }).click()
  await expect(page.getByRole('alert')).toContainText('não parece o link')
  await page.getByLabel('Já tem o link? Cole aqui').fill('Olá! Acompanhe aqui: https://hiadv.com.br/mp/demo')
  await page.getByRole('button', { name: 'Abrir meu processo' }).click()
  await expect(page.getByRole('heading', { name: 'Olá, Rita' })).toBeVisible()
})
