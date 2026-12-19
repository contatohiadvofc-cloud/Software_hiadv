import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const diaBR = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d)
const hoje = diaBR(new Date())
const ontem = diaBR(new Date(Date.now() - 86400000))
const FOTOS = process.env.HIADV_FOTOS

test('+ Criar no topo abre o formulário certo, e o menu mostra os números de Tarefas e Publicações', async ({ page }, info) => {
  await simularSupabase(page, {
    tarefas: [
      { id: 't1', titulo: 'Pedir CTPS ao cliente', detalhe: null, prazo: ontem, prazo_fatal: null, responsavel: 'ana@silvaprado.exemplo.br', status: 'aberta', cliente_id: null },
      { id: 't2', titulo: 'Prazo: réplica', detalhe: null, prazo_fatal: hoje, responsavel: 'ana@silvaprado.exemplo.br', status: 'aberta', cliente_id: null },
    ],
    publicacoes: [{ id: 1, data_hora: `${hoje}T13:00:00Z`, publicacao: true, titulo: 'Intimação', texto: 'Fica a parte autora intimada para manifestar-se sobre o laudo.', processo_id: 'p1', numero_cnj: '50012345620264047212', cliente_id: 'c1', cliente: 'Rita Moura', tarefa_id: null, tarefa_prazo: null, tarefa_status: null }],
  })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  const celular = (page.viewportSize()?.width ?? 1440) < 900
  if (!celular) {
    await expect(page.getByRole('link', { name: /Tarefas/ }).getByLabel('2 para hoje ou atrasadas')).toBeVisible()
    await expect(page.getByLabel('1 publicações sem tarefa nos últimos 7 dias')).toBeVisible()
  }
  await page.getByRole('button', { name: 'Criar' }).click()
  const menu = page.getByRole('menu', { name: 'Criar' })
  await expect(menu.getByRole('menuitem')).toHaveText(['Caso', 'Tarefa ou diligência', 'Prazo', 'Perícia', 'Audiência', 'Lançamento', 'Cliente'])
  if (FOTOS) { await page.waitForTimeout(400); await page.screenshot({ path: `${FOTOS}/menu-${info.project.name}.png` }) }
  await menu.getByRole('menuitem', { name: 'Prazo', exact: true }).click()
  const dialogo = page.getByRole('dialog', { name: 'Criar' })
  await expect(dialogo.getByRole('button', { name: 'Prazo', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(dialogo.getByRole('checkbox', { name: 'É prazo fatal' })).not.toBeChecked()
  await expect(dialogo.getByLabel('Vence em')).toHaveValue(hoje)
  if (FOTOS) { await page.waitForTimeout(400); await page.screenshot({ path: `${FOTOS}/prazo-${info.project.name}.png` }) }
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Criar' }).click()
  await page.getByRole('menuitem', { name: 'Cliente' }).click()
  await expect(page.getByRole('dialog')).toContainText(/cliente/i)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Criar' }).click()
  await page.getByRole('menuitem', { name: 'Caso' }).click()
  await expect(page.getByRole('dialog', { name: 'Novo caso' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Criar' }).click()
  await page.getByRole('menuitem', { name: 'Lançamento' }).click()
  const lanc = page.getByRole('dialog', { name: 'Nova entrada ou saída' })
  await expect(lanc.getByRole('button', { name: 'Entrada' })).toBeVisible()
  await expect(lanc.getByRole('button', { name: 'Saída' })).toBeVisible()
})
