import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

test('abas: abrir, trocar mantendo a tela de cada uma, Ctrl+clique e fechar', async ({ page }, info) => {
  test.skip(info.project.name !== 'computador', 'abas só no computador')
  await simularSupabase(page, {})
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  const abas = page.getByRole('navigation', { name: 'Abas abertas' })
  await expect(abas.getByRole('listitem')).toHaveCount(1)

  // a aba ativa segue a navegação
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Clientes' }).click()
  await expect(page).toHaveURL(/\/clientes$/)
  await expect(abas.locator('[aria-current="page"]')).toContainText('Clientes')

  // nova aba começa no Seu dia; a primeira continua em Clientes
  await abas.getByRole('button', { name: 'Abrir nova aba' }).click()
  await expect(page).toHaveURL(/\/seu-dia$/)
  await expect(abas.getByRole('listitem')).toHaveCount(2)
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Agenda' }).click()
  await expect(page).toHaveURL(/\/agenda$/)
  await abas.getByRole('button', { name: 'Clientes', exact: true }).click()
  await expect(page).toHaveURL(/\/clientes$/)

  // Ctrl+clique abre em aba nova sem sair desta
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Tarefas' }).click({ modifiers: ['Control'] })
  await expect(abas.getByRole('listitem')).toHaveCount(3)
  await expect(page).toHaveURL(/\/clientes$/)

  // fechar a ativa passa para a vizinha
  await abas.getByRole('button', { name: /^Fechar a aba Clientes/ }).click()
  await expect(abas.getByRole('listitem')).toHaveCount(2)
  await expect(page).toHaveURL(/\/tarefas$/)

  // as abas voltam depois de recarregar
  await page.reload()
  await expect(abas.getByRole('listitem')).toHaveCount(2)
  await expect(page).toHaveURL(/\/tarefas$/)
})

test('abas ficam fora do celular', async ({ page }, info) => {
  test.skip(info.project.name !== 'computador', 'um projeto basta')
  await page.setViewportSize({ width: 375, height: 812 })
  await simularSupabase(page, {})
  await entrar(page)
  await expect(page.getByRole('navigation', { name: 'Abas abertas' })).toBeHidden()
})

const etapas = [{ status: 'pendente', ordem: 1, final: false, pede_motivo: false }]
const casos = [{ id: 'k1', cliente: 'Bruno Teixeira', status: 'pendente', dias: 3, produto: 'Reclamação trabalhista', gate_ok: 1, gate_total: 2 }]
const detalhe = {
  caso: { id: 'k1', via: 'trabalhista', status: 'pendente', produto: 'Reclamação trabalhista', cliente: 'Bruno Teixeira', campos: {} },
  checklist: [], historico: [], pericias: [], status: etapas,
}

test('ficha do caso: painel ao lado deixa usar o sistema, e dá para trocar para tela cheia e nova aba', async ({ page }, info) => {
  test.skip(info.project.name !== 'computador', 'modos da ficha só no computador')
  await simularSupabase(page, { etapas, casos, detalhe, camposArea: [] })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/area/trabalhista')
  await page.getByRole('button', { name: 'Bruno Teixeira', exact: true }).click()

  // padrão: painel ao lado, sem bloquear; trocar de tela mantém a ficha aberta
  const lado = page.getByRole('dialog', { name: 'Bruno Teixeira' })
  await expect(lado).toHaveAttribute('aria-modal', 'false')
  await expect(lado.getByRole('button', { name: 'Painel ao lado' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Tarefas' }).click()
  await expect(page).toHaveURL(/\/tarefas$/)
  await expect(lado).toBeVisible()

  // a divisória muda a largura (setas do teclado)
  const antes = (await lado.boundingBox())!.width
  await lado.getByRole('button', { name: /Largura da ficha/ }).focus()
  await page.keyboard.press('ArrowLeft')
  await expect.poll(async () => (await lado.boundingBox())!.width).toBeGreaterThan(antes)

  // tela cheia: janela grande por cima
  await lado.getByRole('button', { name: 'Tela cheia' }).click()
  const cheia = page.getByRole('dialog', { name: 'Bruno Teixeira' })
  await expect(cheia.getByRole('button', { name: 'Tela cheia' })).toHaveAttribute('aria-pressed', 'true')
  await expect(cheia).not.toHaveAttribute('aria-modal', 'false')

  // nova aba: a ficha vira uma página numa aba ao lado
  await cheia.getByRole('button', { name: 'Abrir em nova aba' }).click()
  await expect(page).toHaveURL(/\/area\/caso\/k1$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Bruno Teixeira' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Abas abertas' }).getByRole('listitem')).toHaveCount(2)

  // a escolha fica guardada: o próximo caso já abre em aba
  await page.goto('/area/trabalhista')
  await page.getByRole('button', { name: 'Bruno Teixeira', exact: true }).click()
  await expect(page).toHaveURL(/\/area\/caso\/k1$/)
})

test('menu da esquerda: a divisória muda a largura e ela fica guardada', async ({ page }, info) => {
  test.skip(info.project.name !== 'computador', 'só no computador')
  await simularSupabase(page, {})
  await entrar(page)
  const menu = page.getByRole('navigation', { name: 'Navegação principal' })
  const antes = (await menu.boundingBox())!.width
  await menu.getByRole('button', { name: /Largura do menu/ }).focus()
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await menu.boundingBox())!.width).toBe(antes + 72)
  await page.reload()
  await expect.poll(async () => (await menu.boundingBox())!.width).toBe(antes + 72)
})

test('menu da esquerda recolhe para só ícones e volta com ícone e texto', async ({ page }, info) => {
  test.skip(info.project.name !== 'computador', 'só no computador')
  await simularSupabase(page, {})
  await entrar(page)
  const menu = page.getByRole('navigation', { name: 'Navegação principal' })
  const aberto = (await menu.boundingBox())!.width
  await menu.getByRole('button', { name: 'Recolher o menu' }).click()
  await expect.poll(async () => (await menu.boundingBox())!.width).toBe(68)
  // o nome continua para quem usa leitor de tela, e o link funciona
  await menu.getByRole('link', { name: 'Clientes' }).click()
  await expect(page).toHaveURL(/\/clientes$/)
  await page.reload()
  await expect.poll(async () => (await menu.boundingBox())!.width).toBe(68)
  await menu.getByRole('button', { name: 'Abrir o menu' }).click()
  await expect.poll(async () => (await menu.boundingBox())!.width).toBe(aberto)
  await expect(menu.getByText('Clientes', { exact: true })).toBeVisible()
})

test('links: abrir o link de uma tarefa ou de uma perícia cai direto nela, e o botão copia o link', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'computador', 'um projeto basta')
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const em = new Date(Date.now() + 2 * 86400_000).toISOString()
  await simularSupabase(page, {
    tarefas: [{ id: 't1', titulo: 'Pedir CTPS ao cliente', detalhe: null, prazo: '2026-01-02', prazo_fatal: null, responsavel: 'rafael@silvaprado.exemplo.br' }],
    pericias: [{ id: 'p1', tipo: 'medica', status: 'agendada', data_hora: em, local: 'Central de Perícias', cliente: 'Rita Moura', cliente_id: 'c1', responsavel: 'Ana' }],
  })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/tarefas?abrir=t1')
  const t = page.getByRole('dialog', { name: 'Tarefa' })
  await expect(t.getByRole('textbox', { name: 'O que precisa ser feito' })).toHaveValue('Pedir CTPS ao cliente')
  await t.getByRole('button', { name: 'Copiar link da tarefa' }).click()
  await expect(page.getByText('Link copiado.')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/tarefas\?abrir=t1$/)
  await page.goto('/agenda?abrir=p:p1')
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Copiar link da perícia' })).toBeVisible()
})
