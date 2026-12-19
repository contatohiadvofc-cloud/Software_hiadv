import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

// Dados fictícios.
const painel = (regras: unknown[] = []) => ({
  gestor: true,
  regras,
  areas: [{ area: 'Previdenciário', etapas: ['Ag. documentos', 'Fazendo inicial', 'Protocolado'], campos: [{ chave: 'nb', rotulo: 'Número do benefício', tipo: 'texto' }] }],
  equipe: [{ email: 'rafael@silvaprado.exemplo.br', nome: 'Rafael Souza' }],
  tipos: [{ id: 't1', nome: 'Documento' }],
  workflows: [{ id: 'w1', nome: 'Perícia' }],
})

async function abrir(page: import('@playwright/test').Page) {
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/configuracoes#automacoes')
}

test('motor: cria regra Quando/Se/Então, salva pausada, simula e liga com confirmação', async ({ page }) => {
  const est = await simularSupabase(page, {
    motor: painel(),
    simulacaoMotor: { total: 2, itens: [
      { quando: '2026-12-10T13:00:00Z', cliente: 'Maria Teste', etapa: 'Ag. documentos', texto: 'criaria a tarefa' },
      { quando: '2026-12-12T13:00:00Z', cliente: 'João Exemplo', etapa: 'Ag. documentos', texto: 'criaria a tarefa' },
    ] },
  })
  await abrir(page)
  await expect(page.getByTestId('motor-total')).toHaveText('Nenhuma automação ainda.')
  await page.getByRole('button', { name: 'Nova automação' }).click()
  const d = page.getByRole('dialog', { name: 'Nova automação' })
  await d.getByLabel('Nome').fill('Pedir documentos')
  await d.getByLabel('Vale para').selectOption('Previdenciário')
  await d.getByLabel('Entrou em').selectOption('Ag. documentos')
  // Salvar sem o texto da tarefa: a validação local barra e nada vai ao servidor.
  await d.getByRole('button', { name: 'Salvar' }).click()
  await expect(d.getByRole('alert')).toBeVisible()
  expect(est.rpcs.some((x) => x.nome === 'motor_salvar')).toBe(false)
  await d.getByLabel('O que fazer').fill('Pedir documentos ao cliente')
  await d.getByLabel('Adicionar ação').selectOption('mover_etapa')
  await d.getByLabel('Para a etapa').selectOption('Fazendo inicial')
  await expect(d.getByTestId('motor-frase')).toContainText('Ag. documentos')
  await expect(d.getByTestId('motor-frase')).toContainText('Fazendo inicial')
  await d.getByRole('button', { name: 'Salvar' }).click()
  const salvo = est.rpcs.find((x) => x.nome === 'motor_salvar')!.corpo as { p: Record<string, unknown> }
  expect(salvo.p).toMatchObject({ nome: 'Pedir documentos', area: 'Previdenciário', gatilho: { tipo: 'caso_etapa', para: 'Ag. documentos' } })
  expect((salvo.p.acoes as Array<{ tipo: string }>).map((a) => a.tipo)).toEqual(['criar_tarefa', 'mover_etapa'])

  // Depois de salvar abre a janela de ligar: Ligar só depois de simular e confirmar.
  const j = page.getByRole('dialog', { name: 'Pedir documentos' })
  await expect(j.getByRole('button', { name: 'Ligar' })).toBeDisabled()
  await j.getByRole('button', { name: 'Simular' }).click()
  await expect(j.getByTestId('motor-simulacao')).toContainText('2 vezes nos últimos 30 dias. Nada foi gravado.')
  await expect(j.getByText('Maria Teste')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'motor_simular')!.corpo).toEqual({ p_id: 'r-nova' })
  await expect(j.getByRole('button', { name: 'Ligar' })).toBeDisabled()
  await j.getByLabel(/Confirmo: ligar agora\. Esta automação muda o caso/).check()
  await j.getByRole('button', { name: 'Ligar' }).click()
  await expect(page.getByText('Automação ligada.')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'motor_ligar')!.corpo).toEqual({ p_id: 'r-nova', p_ativo: true, p_confirmo: true })
  await expect(page.getByTestId('motor-total')).toHaveText('1 de 1 ligadas, sem limite')
})

test('motor: escrever o que quer monta a regra com as opções do escritório', async ({ page }) => {
  const est = await simularSupabase(page, { motor: painel() })
  await abrir(page)
  await page.getByLabel('Escreva o que você quer').fill('Quando o caso entrar em aguardando documentos, quero que o caso vá para Fazendo inicial e avise o Rafael')
  await page.getByRole('button', { name: 'Montar automação' }).click()
  const d = page.getByRole('dialog', { name: 'Nova automação' })
  await expect(d.getByTestId('motor-montada')).toContainText('Confira antes de salvar.')
  await expect(d.getByLabel('Entrou em')).toHaveValue('Ag. documentos')
  await expect(d.getByLabel('Para a etapa')).toHaveValue('Fazendo inicial')
  await expect(d.getByTestId('motor-frase')).toContainText('Fazendo inicial')
  await d.getByRole('button', { name: 'Salvar' }).click()
  const salvo = est.rpcs.find((x) => x.nome === 'motor_salvar')!.corpo as { p: Record<string, unknown> }
  expect(salvo.p.gatilho).toEqual({ tipo: 'caso_etapa', para: 'Ag. documentos' })
  expect(salvo.p.acoes).toEqual([{ tipo: 'mover_etapa', etapa: 'Fazendo inicial' }, expect.objectContaining({ tipo: 'avisar', para: 'rafael@silvaprado.exemplo.br' })])
  await expect(page.getByRole('dialog', { name: /^O caso entrar em aguardando/ })).toBeVisible()
})

test('motor: o que não achou no texto aparece para escolher', async ({ page }) => {
  const est = await simularSupabase(page, { motor: painel() })
  await abrir(page)
  await page.getByLabel('Escreva o que você quer').fill('quando chegar uma publicação, mova o caso de etapa')
  await page.getByRole('button', { name: 'Montar automação' }).click()
  const d = page.getByRole('dialog', { name: 'Nova automação' })
  await expect(d.getByTestId('motor-montada')).toContainText('Não achei: para qual etapa mover o caso')
  await d.getByRole('button', { name: 'Salvar' }).click()
  await expect(d.getByRole('alert')).toBeVisible()
  expect(est.rpcs.some((x) => x.nome === 'motor_salvar')).toBe(false)
})

test('motor: regra ligada pausa; pausada pode ser apagada', async ({ page }) => {
  const regra = (id: string, nome: string, ativo: boolean) => ({
    id, nome, area: null, ativo, gatilho: { tipo: 'tarefa_feita' }, condicoes: { modo: 'todas', itens: [] },
    acoes: [{ tipo: 'avisar', texto: 'Tarefa concluída', para: 'gestor' }], execucoes_total: 3,
  })
  const est = await simularSupabase(page, { motor: painel([regra('r1', 'Avisar gestor', true), regra('r2', 'Rascunho', false)]) })
  await abrir(page)
  await expect(page.getByTestId('motor-total')).toHaveText('1 de 2 ligadas, sem limite')
  await page.getByTestId('regra-r1').getByRole('button', { name: 'Pausar' }).click()
  await expect(page.getByText('Automação pausada.')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'motor_ligar')!.corpo).toEqual({ p_id: 'r1', p_ativo: false, p_confirmo: false })
  await page.getByRole('button', { name: 'Apagar Rascunho' }).click()
  await expect(page.getByText('Automação apagada.')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'motor_apagar')!.corpo).toEqual({ p_id: 'r2' })
})

test('motor: sem o SQL no servidor, a seção avisa e não quebra', async ({ page }) => {
  await simularSupabase(page, {})
  await abrir(page)
  await expect(page.getByText('As automações aparecem aqui assim que a atualização do servidor for ativada.')).toBeVisible()
})
