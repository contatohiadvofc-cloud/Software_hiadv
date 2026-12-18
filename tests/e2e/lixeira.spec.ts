import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const ha = (d: number) => new Date(Date.now() - d * 864e5).toISOString()
const lixeira = [
  { tipo: 'cliente', id: '11111111-1111-4111-8111-111111111111', titulo: 'Sérgio Ramos', detalhe: null, quem: 'rafael@silvaprado.exemplo.br', em: ha(20) },
  { tipo: 'tarefa', id: '22222222-2222-4222-8222-222222222222', titulo: 'Juntar substabelecimento', detalhe: 'Bruno Teixeira', quem: 'ana@silvaprado.exemplo.br', em: ha(2) },
]
const auditoria = {
  ok: true,
  pessoas: ['ana@silvaprado.exemplo.br', 'rafael@silvaprado.exemplo.br'],
  tipos: ['cliente', 'tarefa'],
  itens: [
    { em: ha(2), quem: 'ana@silvaprado.exemplo.br', nome: 'Ana Prado', tipo: 'tarefa', acao: 'excluiu (arquivou)', alvo: '22222222-2222-4222-8222-222222222222', alvo_nome: 'Juntar substabelecimento' },
    { em: ha(20), quem: 'rafael@silvaprado.exemplo.br', nome: 'Rafael Souza', tipo: 'cliente', acao: 'arquivou', alvo: '11111111-1111-4111-8111-111111111111', alvo_nome: 'Sérgio Ramos' },
  ],
}

async function abrir(page: import('@playwright/test').Page, hash: string) {
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto(`/configuracoes#${hash}`)
}

test('lixeira: mostra quem excluiu e quanto falta; Restaurar chama o servidor e tira da lista', async ({ page }) => {
  const est = await simularSupabase(page, { lixeira: [...lixeira], auditoria })
  await abrir(page, 'lixeira')
  const lista = page.getByRole('list', { name: 'Itens na lixeira' })
  await expect(lista.getByText('Sérgio Ramos')).toBeVisible()
  await expect(lista.getByText(/Excluído por Rafael Souza/)).toBeVisible()
  await expect(lista.getByText(/Excluído por você/)).toBeVisible()
  await expect(lista.getByText('Faltam 70 dias')).toBeVisible()
  await page.getByRole('button', { name: 'Tarefas', exact: true }).click()
  await expect(lista.getByText('Sérgio Ramos')).toHaveCount(0)
  await page.getByRole('button', { name: 'Tudo', exact: true }).click()
  await page.getByRole('button', { name: 'Restaurar Sérgio Ramos' }).click()
  await expect(page.getByText('Cliente restaurado: Sérgio Ramos.')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'hiadv_lixeira_restaurar')!.corpo).toEqual({ p_tipo: 'cliente', p_id: '11111111-1111-4111-8111-111111111111' })
  await expect(lista.getByText('Sérgio Ramos')).toHaveCount(0)
})

test('auditoria: gestor vê quem fez o quê e filtra por pessoa', async ({ page }) => {
  const est = await simularSupabase(page, { lixeira: [...lixeira], auditoria })
  await abrir(page, 'auditoria')
  const lista = page.getByRole('list', { name: 'Registros da auditoria' })
  await expect(lista.getByText(/excluiu \(arquivou\)/)).toBeVisible()
  await expect(lista.getByText(/Cliente: Sérgio Ramos/)).toBeVisible()
  await page.getByLabel('Pessoa').selectOption('rafael@silvaprado.exemplo.br')
  await expect.poll(() => est.rpcs.filter((x) => x.nome === 'hiadv_auditoria').at(-1)?.corpo.p_quem).toBe('rafael@silvaprado.exemplo.br')
  await expect(page.getByRole('button', { name: 'Limpar filtros' })).toBeVisible()
})

test('sem o hiadv64 no servidor, a tela diz o que falta em vez de quebrar', async ({ page }) => {
  await simularSupabase(page, {})
  await abrir(page, 'lixeira')
  await expect(page.getByText(/ainda não estão ligadas neste servidor/).first()).toBeVisible()
})

test('equipe vê a própria lixeira e não vê a auditoria', async ({ page }) => {
  await simularSupabase(page, { papel: 'colaborador', lixeira: [lixeira[1]!] })
  await abrir(page, 'lixeira')
  await expect(page.getByText('Juntar substabelecimento')).toBeVisible()
  await expect(page.getByText('O que você excluiu', { exact: false })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Registros da auditoria' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Auditoria' })).toHaveCount(0)
})
