import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const camposPrazo = [{ campo: 'dias', rotulo: 'Dias úteis antes', tipo: 'numero', min: 1, max: 10, padrao: 2 }, { campo: 'para', rotulo: 'Quem confere', tipo: 'pessoa', padrao: 'gestor' }]
const item = (modelo: string, nome: string, extra: Record<string, unknown> = {}) => ({
  modelo, nome, quando: 'Quando o prazo fatal fica perto e a tarefa ainda está aberta', faz: 'cria uma tarefa de hoje para o gestor conferir',
  grupo: 'prazos', campos: camposPrazo, ativo: false, parametros: {}, criou_total: 0, ...extra,
})
const galeria = (itens: unknown[], limite: number | null = 3) => ({ limite, gestor: true, itens, etapas: ['Concedido'], equipe: [{ email: 'rafael@silvaprado.exemplo.br', nome: 'Rafael Souza' }] })

async function abrir(page: import('@playwright/test').Page) {
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/configuracoes#automacoes-prontas')
}

test('automação nasce pausada; Ligar só depois de simular e confirmar', async ({ page }) => {
  const est = await simularSupabase(page, {
    automacoes: galeria([item('prazo_fatal_perto', 'Prazo fatal chegando')]),
    simulacao: { ok: true, total: 2, parametros: { dias: 3, para: 'rafael@silvaprado.exemplo.br' }, itens: [
      { titulo: 'Conferir prazo fatal · Contestação', detalhe: 'O prazo fatal é amanhã.', responsavel: 'rafael@silvaprado.exemplo.br', prazo: '2026-12-18', quando: null, ja: false },
      { titulo: 'Conferir prazo fatal · Recurso', detalhe: 'O prazo fatal é em 2 dias.', responsavel: 'rafael@silvaprado.exemplo.br', prazo: '2026-12-18', quando: null, ja: true },
    ] },
  })
  await abrir(page)
  const cartao = page.getByTestId('automacao-prazo_fatal_perto')
  await expect(cartao.getByText('Pausada')).toBeVisible()
  await expect(page.getByTestId('automacoes-limite')).toHaveText('0 de 3 ligadas no seu plano')
  await cartao.getByRole('button', { name: 'Simular e ligar Prazo fatal chegando' }).click()
  const d = page.getByRole('dialog', { name: 'Prazo fatal chegando' })
  await expect(d.getByRole('button', { name: 'Ligar' })).toBeDisabled()
  await d.getByLabel('Dias úteis antes').fill('11')
  await d.getByRole('button', { name: 'Simular' }).click()
  await expect(d.getByRole('alert')).toHaveText('Dias úteis antes vai de 1 a 10.')
  expect(est.rpcs.some((x) => x.nome === 'automacao_simular')).toBe(false)
  await d.getByLabel('Dias úteis antes').fill('3')
  await d.getByLabel('Quem confere').selectOption('rafael@silvaprado.exemplo.br')
  await d.getByRole('button', { name: 'Simular' }).click()
  await expect(d.getByTestId('automacao-simulacao')).toContainText('2 tarefas seriam criadas nos últimos 30 dias. Nada foi gravado.')
  await expect(d.getByText('· já existe')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'automacao_simular')!.corpo).toEqual({ p_modelo: 'prazo_fatal_perto', p_parametros: { dias: 3, para: 'rafael@silvaprado.exemplo.br' } })
  await expect(d.getByRole('button', { name: 'Ligar' })).toBeDisabled()
  // Mudou o ajuste depois de simular: precisa simular de novo.
  await d.getByLabel('Dias úteis antes').fill('4')
  await expect(d.getByText(/Simule com estes ajustes/)).toBeVisible()
  await d.getByLabel('Dias úteis antes').fill('3')
  await d.getByLabel(/Confirmo: ligar agora/).check()
  await d.getByRole('button', { name: 'Ligar' }).click()
  await expect(page.getByText('Automação ligada.')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'automacao_salvar')!.corpo).toEqual({ p_modelo: 'prazo_fatal_perto', p_ativo: true, p_parametros: { dias: 3, para: 'rafael@silvaprado.exemplo.br' }, p_confirmo: true })
})

test('limite do plano: com 3 ligadas, a quarta não liga; pausar funciona; erro aparece no cartão', async ({ page }) => {
  const ligada = (m: string, n: string) => item(m, n, { ativo: true, ligada_em: '2026-12-10T12:00:00Z', parametros: { dias: 2, para: 'gestor' }, criou_total: 5 })
  const est = await simularSupabase(page, {
    automacoes: galeria([ligada('a1', 'Um'), ligada('a2', 'Dois'), item('a3', 'Três', { ativo: true, ultimo_erro: 'tabela travada' }), item('a4', 'Quatro', { simulada_em: new Date().toISOString(), simulada_parametros: { dias: 2, para: 'gestor' } })]),
  })
  await abrir(page)
  await expect(page.getByTestId('automacoes-limite')).toHaveText('3 de 3 ligadas no seu plano')
  await expect(page.getByTestId('automacao-a1')).toContainText('5 tarefas criadas')
  await expect(page.getByTestId('automacao-a3')).toContainText('Não concluiu da última vez: tabela travada')
  await page.getByTestId('automacao-a4').getByRole('button', { name: 'Simular e ligar Quatro' }).click()
  const d = page.getByRole('dialog', { name: 'Quatro' })
  await expect(d.getByText('Seu plano permite 3 automações ligadas. Pause uma para ligar esta.')).toBeVisible()
  await expect(d.getByRole('button', { name: 'Ligar' })).toBeDisabled()
  await d.getByRole('button', { name: 'Cancelar' }).click()
  await page.getByTestId('automacao-a1').getByRole('button', { name: 'Pausar' }).click()
  await expect(page.getByText('Automação pausada.')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'automacao_salvar')!.corpo).toMatchObject({ p_modelo: 'a1', p_ativo: false })
  await page.getByRole('button', { name: 'Rodar agora' }).click()
  await expect(page.getByText('Nada novo para fazer agora.')).toBeVisible()
  expect(est.rpcs.filter((x) => x.nome === 'automacoes_rodar').at(-1)!.corpo).toEqual({ p_agora: true })
})

test('quem não é gestor só vê', async ({ page }) => {
  await simularSupabase(page, { automacoes: { ...galeria([item('a1', 'Um', { ativo: true })]), gestor: false } })
  await abrir(page)
  await expect(page.getByTestId('automacao-a1').getByText('Ligada')).toBeVisible()
  await expect(page.getByTestId('automacao-a1').getByRole('button')).toHaveCount(0)
})

test('sem o hiadv72 no servidor, a seção avisa e o app abre normalmente', async ({ page }) => {
  const est = await simularSupabase(page, {})
  await abrir(page)
  await expect(page.getByText('As automações prontas aparecem aqui assim que a atualização do servidor for ativada.')).toBeVisible()
  expect(est.rpcs.some((x) => x.nome === 'automacoes_rodar')).toBe(true)
})
