import { test, expect, type Page } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const distribuicao = {
  configurado: false, modo: 'carga', retorno_dias: 90, ultimo: null, agora: null,
  expediente: { dias: [1, 2, 3, 4, 5], inicio: '08:00', fim: '18:00' },
  pessoas: [
    { email: 'ana@silvaprado.exemplo.br', nome: 'Ana Prado', incluida: true, ordem: 0, dias: null, inicio: null, fim: null, abertas: 2 },
    { email: 'rafael@silvaprado.exemplo.br', nome: 'Rafael Souza', incluida: true, ordem: 0, dias: null, inicio: null, fim: null, abertas: 0 },
    { email: 'julia@silvaprado.exemplo.br', nome: 'Júlia Reis', incluida: true, ordem: 0, dias: null, inicio: null, fim: null, abertas: 1 },
  ],
}

async function ir(page: Page, rota: string) {
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto(rota)
}

test('conversas do WhatsApp: o gestor escolhe quem recebe, a ordem e o horário de cada um', async ({ page }) => {
  const est = await simularSupabase(page, { papel: 'master', distribuicao })
  await ir(page, '/configuracoes#conversas-whatsapp')
  const s = page.getByRole('region', { name: 'Conversas do WhatsApp' })
  await expect(s.getByText('Ainda vale o padrão: quem tem menos conversas abertas, a qualquer hora.')).toBeVisible()

  await s.getByRole('button', { name: 'Um de cada vez' }).click()
  await s.getByRole('button', { name: 'Descer Ana Prado' }).click()
  await s.getByRole('checkbox', { name: /Júlia Reis/ }).uncheck()
  // Rafael só à tarde, de segunda a quarta
  const rafael = s.locator('.dist-pessoa', { hasText: 'Rafael Souza' })
  await rafael.getByRole('button', { name: 'Expediente do escritório' }).click()
  await rafael.getByLabel('Horário próprio').check()
  await rafael.getByLabel('Quinta: Rafael Souza').uncheck()
  await rafael.getByLabel('Sexta: Rafael Souza').uncheck()
  await rafael.getByLabel('Começa: Rafael Souza').fill('18:00')
  await rafael.getByLabel('Termina: Rafael Souza').fill('18:00')
  await s.getByRole('button', { name: 'Salvar distribuição' }).click()
  await expect(s.getByRole('alert')).toContainText('Rafael Souza: o começo e o fim precisam ser diferentes.')
  await rafael.getByLabel('Começa: Rafael Souza').fill('13:00')
  await rafael.getByLabel('Termina: Rafael Souza').fill('18:00')
  await expect(rafael.getByRole('button', { name: 'Seg a Qua, 13:00–18:00' })).toBeVisible()
  await s.getByLabel('Dias para o cliente que volta').fill('60')
  await s.getByRole('button', { name: 'Salvar distribuição' }).click()
  await expect(page.getByText('Distribuição salva.')).toBeVisible()

  expect(est.rpcs.find((x) => x.nome === 'distribuicao_salvar')?.corpo).toEqual({ p: {
    modo: 'vez', retorno_dias: 60, expediente: { dias: [1, 2, 3, 4, 5], inicio: '08:00', fim: '18:00' },
    pessoas: [{ email: 'rafael@silvaprado.exemplo.br', dias: [1, 2, 3], inicio: '13:00', fim: '18:00' }, { email: 'ana@silvaprado.exemplo.br' }],
  } })
  await expect(s.getByText(/Conversa nova agora vai para/)).toContainText('Ana Prado · na vez do rodízio')
})

test('conversas do WhatsApp: só o gestor vê; o card do atendimento diz por que foi para a pessoa', async ({ page }) => {
  await simularSupabase(page, {
    papel: 'colaborador', distribuicao,
    leads: [{ id: 'ld1', nome: 'Marcos Antunes', telefone: '49999220001', origem: 'WhatsApp', area: null, assunto: 'Voltei a sentir dor.', etapa: 'novo', responsavel: 'ana@silvaprado.exemplo.br', proximo_contato: null, criado_em: '2026-12-01T12:00:00Z' }],
    leadsDistribuicao: [{ id: 'ld1', distribuicao: 'retorno:40' }],
  })
  await ir(page, '/configuracoes')
  await expect(page.getByText('As configurações do escritório ficam com o Gestor.')).toBeVisible()
  await expect(page.getByText('Conversas do WhatsApp')).toHaveCount(0)
  await page.goto('/atendimentos')
  const card = page.locator('.cartao', { hasText: 'Marcos Antunes' })
  await expect(card.getByText('Voltou em 40 dias, mesmo atendente')).toBeVisible()
})
