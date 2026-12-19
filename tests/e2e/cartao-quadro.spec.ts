import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const casos = [{ id: 'k1', cliente: 'Bruno Teixeira', status: 'pendente', dias: 3, produto: 'Reclamação trabalhista', gate_ok: 1, gate_total: 5, responsavel_proximo: 'ana@exemplo.br' }]
const etapas = [{ status: 'pendente', ordem: 1, final: false, pede_motivo: false }]

test('cartão mostra só o que o escritório escolheu, com o prazo de hoje em alerta', async ({ page }, info) => {
  test.skip(info.project.name !== 'computador', 'mesmo cartão no celular')
  await simularSupabase(page, { casos, etapas, cartaoQuadro: {
    itens: ['prazo', 'responsavel', 'dias', 'telefone'],
    casos: [{ id: 'k1', responsavel: 'ana@exemplo.br', responsavel_nome: 'Ana Prado', prazo: hoje, prazo_fatal: true, telefone: '(49) 99999-0000', tarefas: 2 }],
  } })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/area/trabalhista')
  const cartao = page.locator('.cartao').first()
  await expect(cartao.getByText('Fatal hoje')).toHaveAttribute('data-alerta', 'true')
  await expect(cartao.getByLabel('Responsável: Ana Prado')).toHaveText('AP')
  await expect(cartao.getByText('(49) 99999-0000')).toBeVisible()
  await expect(cartao.getByText('3 dias na etapa')).toBeVisible()
  await expect(cartao.getByText('Reclamação trabalhista')).toHaveCount(0)
  await expect(cartao.getByText('2 tarefas abertas')).toHaveCount(0)
})

test('sem a função no servidor, o cartão de sempre continua', async ({ page }, info) => {
  test.skip(info.project.name !== 'computador', 'mesmo cartão no celular')
  await simularSupabase(page, { casos, etapas })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/area/trabalhista')
  const cartao = page.locator('.cartao').first()
  await expect(cartao.getByText('Reclamação trabalhista')).toBeVisible()
  await expect(cartao.getByText('Checklist 1/5')).toBeVisible()
  await expect(cartao.getByLabel('Responsável: ana@exemplo.br')).toHaveText('A')
})

test('Gestor escolhe o que aparece no cartão em Configurações', async ({ page }) => {
  const est = await simularSupabase(page, { casos, etapas, cartaoSalvo: [], etapasLista: { gestor: true, areas: [{ area: 'trabalhista', nome: 'Trabalhista', etapas: [{ status: 'pendente', nome: 'pendente', ordem: 1, final: false, pede_motivo: false, inicial: true, propria: false, oculta: false, casos: 1, arquivados: 0 }] }] } })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/configuracoes#etapas-quadro')
  const grupo = page.getByRole('group', { name: 'O que aparece no cartão' })
  await expect(grupo.getByText('6 de 7')).toBeVisible()
  await grupo.getByLabel('Telefone do cliente').check()
  await expect(grupo.getByText('7 de 7')).toBeVisible()
  await expect(grupo.getByLabel('Data de entrada')).toBeDisabled()
  await grupo.getByLabel('Número do processo').uncheck()
  await grupo.getByRole('button', { name: 'Salvar cartão' }).click()
  await expect(page.getByText('Cartão salvo.')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'cartao_salvar')?.corpo).toEqual({ p_area: 'trabalhista', p_itens: ['produto', 'prazo', 'responsavel', 'dias', 'checklist', 'telefone'] })
})
