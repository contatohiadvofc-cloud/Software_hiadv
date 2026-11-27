import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const tarefas = [{ id: 't1', titulo: 'Pedir CTPS ao cliente', detalhe: 'Carla Mendes', prazo: hoje, prazo_fatal: null, responsavel: 'ana@silvaprado.exemplo.br' }]
const clientes = [{ id: 'c1', nome: 'Bruno Teixeira', telefone: '49999110002', origem: 'whatsapp', criado_em: '2026-09-10T12:00:00Z' }]

async function ir(page: import('@playwright/test').Page, rota: string) {
  await entrar(page); await expect(page).toHaveURL(/\/seu-dia$/); await page.goto(rota)
}

test('tarefa: tocar abre detalhe; adiar edita; excluir arquiva com desfazer', async ({ page }) => {
  const est = await simularSupabase(page, { tarefas })
  await ir(page, '/tarefas')
  await page.getByRole('button', { name: 'Abrir tarefa: Pedir CTPS ao cliente' }).click()
  const d = page.getByRole('dialog', { name: 'Tarefa' })
  await expect(d.getByLabel('O que precisa ser feito')).toHaveValue('Pedir CTPS ao cliente')
  await d.getByRole('button', { name: 'Adiar 1 dia' }).click()
  await expect.poll(() => est.rpcs.some((x) => x.nome === 'tarefa_editar')).toBe(true)
  await page.getByRole('button', { name: 'Abrir tarefa: Pedir CTPS ao cliente' }).click()
  await d.getByRole('button', { name: 'Excluir' }).click()
  await d.getByRole('button', { name: 'Excluir tarefa' }).click()
  await expect(page.getByText('Tarefa excluída.')).toBeVisible()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect.poll(() => est.rpcs.filter((x) => x.nome === 'hiadv_tarefa_arquivar').map((x) => x.corpo.p_desfazer)).toEqual([false, true])
})

test('tarefas: busca e visão calendário', async ({ page }) => {
  await simularSupabase(page, { tarefas })
  await ir(page, '/tarefas')
  await page.getByLabel('Buscar tarefa').fill('xyz')
  await expect(page.getByText('Nenhuma tarefa encontrada.')).toBeVisible()
  await page.getByLabel('Buscar tarefa').fill('ctps')
  await page.getByRole('button', { name: 'Calendário' }).click()
  await expect(page.getByRole('table', { name: /Tarefas de/ })).toBeVisible()
})

test('clientes: busca pelo telefone usa o RPC novo', async ({ page }) => {
  const est = await simularSupabase(page, { clientes, clientesBusca: [{ ...clientes[0], codigo: '02739', cpf: null, email: null, casos: 2, processos: 0 }] })
  await ir(page, '/clientes')
  await page.getByLabel(/Buscar cliente por nome/).fill('99911-0002')
  await expect(page.getByText(/Pasta 02739/)).toBeVisible()
  expect(est.rpcs.some((x) => x.nome === 'hiadv_clientes_buscar')).toBe(true)
})

test('cliente: editar contato e arquivar com desfazer', async ({ page }) => {
  const est = await simularSupabase(page, { clientes })
  await ir(page, '/clientes/c1')
  await page.getByRole('button', { name: 'Editar contato' }).click()
  const d = page.getByRole('dialog', { name: 'Editar contato do cliente' })
  await d.getByLabel('Código da pasta (opcional)').fill('02739')
  await d.getByRole('button', { name: 'Salvar' }).click()
  await expect.poll(() => est.rpcs.find((x) => x.nome === 'hiadv_cliente_editar')?.corpo).toMatchObject({ p_id: 'c1', p: { codigo: '02739' } })
  await page.getByRole('button', { name: 'Arquivar cliente' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Arquivar cliente' }).click()
  await expect(page).toHaveURL(/\/clientes$/)
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect.poll(() => est.rpcs.filter((x) => x.nome === 'hiadv_cliente_arquivar').length).toBe(2)
})
