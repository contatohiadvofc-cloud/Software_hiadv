import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

// API do escritório (src/routes/ApiPublica.tsx + docs/sql/hiadv73-api-publica.sql). Dados fictícios.
const CHAVE_MAKE = {
  id: 'k1', nome: 'Make', prefixo: 'hiadv_live_b2c3', escopos: ['casos:ler', 'prazos:ler'], criado_por: 'gestor@exemplo.br',
  criado_em: '2026-12-10T12:00:00Z', expira_em: null, revogada_em: null, ultimo_uso_em: '2026-12-18T15:00:00Z', chamadas_30d: 42,
}

test('ADM cria a chave, vê uma vez só e revoga com confirmação', async ({ page }) => {
  const est = await simularSupabase(page, { apiChaves: [{ ...CHAVE_MAKE }] })
  await entrar(page)
  await page.goto('/integracoes')
  const s = page.locator('section.api-publica')
  await expect(s.getByRole('heading', { name: 'API do escritório' })).toBeVisible()
  await expect(s.getByText(/\/functions\/v1\/api\/v1$/)).toBeVisible()
  await expect(s.getByRole('listitem', { name: 'Chave Make' })).toContainText('42 chamada(s) em 30 dias')

  await s.getByRole('button', { name: 'Criar chave' }).click()
  const d = page.getByRole('dialog', { name: 'Nova chave de API' })
  await d.getByRole('button', { name: 'Criar chave' }).click()
  await expect(d.getByRole('alert')).toContainText('Dê um nome')
  await d.getByLabel('Nome da chave').fill('n8n')
  await d.getByRole('checkbox', { name: 'Criar tarefas e anotar no caso' }).check()
  await d.getByRole('checkbox', { name: /Dados sensíveis/ }).check()
  await expect(d.getByRole('note')).toContainText('LGPD')
  await d.getByLabel('Validade').selectOption({ label: '90 dias' })
  await d.getByRole('button', { name: 'Criar chave' }).click()
  await expect.poll(() => est.rpcs.find((x) => x.nome === 'api_chave_criar')?.corpo).toMatchObject({
    p_nome: 'n8n', p_validade_dias: 90,
    p_escopos: ['casos:ler', 'prazos:ler', 'publicacoes:ler', 'agenda:ler', 'tarefas:ler', 'tarefas:escrever', 'dados_sensiveis'],
  })
  const criada = page.getByRole('dialog', { name: 'Chave criada' })
  await expect(criada.getByLabel('Chave de API')).toHaveText('hiadv_live_' + 'a1'.repeat(24))
  await expect(criada.getByText('Ela não aparece de novo.', { exact: false })).toBeVisible()
  await criada.getByRole('button', { name: 'Já copiei' }).click()
  await expect(page.getByText('hiadv_live_' + 'a1'.repeat(24))).toHaveCount(0)
  await expect(s.getByRole('listitem', { name: 'Chave n8n' })).toBeVisible()

  await s.getByRole('button', { name: 'Revogar a chave Make' }).click()
  const conf = page.getByRole('dialog', { name: 'Revogar a chave?' })
  await expect(conf).toContainText('não tem volta')
  await conf.getByRole('button', { name: 'Revogar chave' }).click()
  await expect.poll(() => est.rpcs.find((x) => x.nome === 'api_chave_revogar')?.corpo).toMatchObject({ p_id: 'k1' })
  await expect(s.getByText('Revogadas e vencidas (1)')).toBeVisible()
})

test('sem o SQL hiadv73 a seção não aparece', async ({ page }) => {
  await simularSupabase(page, {})
  await entrar(page)
  await page.goto('/integracoes')
  await expect(page.getByRole('heading', { name: 'Leitor do INSS' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'API do escritório' })).toHaveCount(0)
})

test('equipe sem papel de ADM não vê as chaves', async ({ page }) => {
  const est = await simularSupabase(page, { papel: 'colaborador', permissoes: { configuracoes: { acoes: ['ver'], escopo: 'todos' } }, apiChaves: [{ ...CHAVE_MAKE }] })
  await entrar(page)
  await page.goto('/integracoes')
  await expect(page.getByRole('heading', { name: 'API do escritório' })).toHaveCount(0)
  expect(est.rpcs.some((x) => x.nome.startsWith('api_'))).toBe(false)
})
