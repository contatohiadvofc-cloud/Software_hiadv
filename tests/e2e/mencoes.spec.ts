import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const TAREFA = { id: 't1', titulo: 'Contestação', detalhe: 'Bruno Teixeira x Metalúrgica Alfa', prazo: '2026-12-22', prazo_fatal: null, responsavel: 'ana@silvaprado.exemplo.br', cliente_id: null }

test('digitar @ na tarefa sugere a equipe, completa o nome e avisa quem foi mencionado', async ({ page }) => {
  const estado = await simularSupabase(page, { tarefas: [TAREFA] })
  await entrar(page); await expect(page).toHaveURL(/\/seu-dia$/); await page.goto('/tarefas')
  await page.getByRole('button', { name: 'Abrir tarefa: Contestação' }).click()
  const campo = page.getByRole('textbox', { name: 'Detalhe e anotações' })
  await campo.fill('Revisar com @raf')
  const lista = page.getByRole('listbox', { name: 'Pessoas da equipe' })
  await expect(lista.getByRole('option')).toHaveCount(1)
  await expect(lista).toContainText('@rafaelsouza')
  await campo.press('Enter')
  await expect(campo).toHaveValue('Revisar com @rafaelsouza ')
  await expect(lista).toBeHidden()
  await page.getByRole('button', { name: 'Salvar' }).click()
  await expect.poll(() => estado.rpcs.find((x) => x.nome === 'mencao_registrar')?.corpo).toMatchObject({ p_origem: 'tarefa', p_origem_id: 't1', p_texto: 'Revisar com @rafaelsouza ' })
  await expect(page.getByText('A pessoa mencionada foi avisada.')).toBeVisible()
})

test('menção chega na Caixa de entrada com contador, filtro e abre a tarefa', async ({ page }) => {
  const estado = await simularSupabase(page, {
    tarefas: [TAREFA],
    mencoes: [
      { id: 'm1', origem: 'tarefa', origem_id: 't1', de: 'rafael@silvaprado.exemplo.br', de_nome: 'Rafael Souza', titulo: 'Contestação', trecho: '@anaprado revisa as horas extras', criado_em: '2026-12-18T01:00:00Z', lida_em: null },
      { id: 'm2', origem: 'caso', origem_id: 'k9', de: 'rafael@silvaprado.exemplo.br', de_nome: 'Rafael Souza', titulo: '', trecho: '', criado_em: '2026-12-17T01:00:00Z', lida_em: '2026-12-17T02:00:00Z' },
    ],
  })
  await entrar(page); await expect(page).toHaveURL(/\/seu-dia$/)
  if ((page.viewportSize()?.width ?? 0) > 900) await expect(page.locator('.lateral-item', { hasText: 'Caixa de entrada' }).locator('.lateral-badge')).toHaveText('1')
  await page.goto('/caixa')
  const itens = page.locator('.caixa-lista li')
  await expect(itens.first()).toContainText('Rafael mencionou você')
  await expect(itens.first()).toContainText('Tarefa · Contestação: “@anaprado revisa as horas extras”')
  await page.getByRole('group', { name: 'Filtrar a caixa' }).getByRole('button', { name: /Menções/ }).click()
  await expect(itens).toHaveCount(2)
  // sem acesso ao lugar, só a frase, sem o trecho
  await expect(itens.nth(1)).toContainText('Rafael mencionou você num caso')
  await itens.first().getByRole('button').click()
  await expect(page).toHaveURL(/\/tarefas/)
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByLabel('O que precisa ser feito')).toHaveValue('Contestação')
  expect(estado.rpcs.some((x) => x.nome === 'mencao_lida' && x.corpo.p_id === 'm1')).toBe(true)
})

test('prévia: @ na conversa da equipe sugere os colegas', async ({ page }) => {
  await page.goto('/experimentar')
  await page.getByRole('link', { name: /^Conversas/ }).first().click()
  await page.getByText(/Equipe Silva/).first().click()
  const campo = page.getByRole('textbox', { name: 'Escrever mensagem' })
  await campo.fill('Quem pega a perícia, @jul')
  const lista = page.getByRole('listbox', { name: 'Pessoas da equipe' })
  await expect(lista).toContainText('Júlia Reis')
  await lista.getByRole('option').first().click()
  await expect(campo).toHaveValue('Quem pega a perícia, @juliareis ')
  await campo.press('Enter')
})
