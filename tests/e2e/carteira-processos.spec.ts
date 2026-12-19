import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const FOTOS = process.env.HIADV_FOTOS
const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const diasAtras = (n: number) => new Date(Date.now() - n * 864e5).toISOString()
const proc = (id: string, o: Record<string, unknown>) => ({
  id, numero_cnj: null, apelido: null, classe: 'Procedimento do Juizado Especial Cível', tribunal: 'TRF4', orgao: '1ª Vara Federal de Joaçaba',
  fase: null, ativo: true, concluido: false, resultado: null, ultima_novidade: diasAtras(2), cliente: null, casos: [], responsaveis: [], proximo_prazo: null, ...o,
})

test('processos: carteira em tabela com situação, busca e prazo', async ({ page }, info) => {
  const est = await simularSupabase(page, {
    carteira: [
      proc('p1', { numero_cnj: '50012345620264047212', cliente: { id: 'c1', nome: 'Rita Moura' }, casos: [{ id: 'k6', area: 'judicial', produto: 'Auxílio-acidente', status: 'ag. perícia', final: false, responsavel: 'ana@silvaprado.exemplo.br', valor_causa: null }], responsaveis: [{ email: 'ana@silvaprado.exemplo.br', nome: 'Ana Prado' }], proximo_prazo: { id: 't3', titulo: 'Manifestação sobre o laudo', prazo: hoje, fatal: true } }),
      proc('p2', { numero_cnj: '00004567820265120001', classe: 'Ação trabalhista', orgao: '2ª Vara do Trabalho', cliente: { id: 'c2', nome: 'Bruno Teixeira' }, casos: [{ id: 'k1', area: 'trabalhista', produto: 'Reclamação trabalhista', status: 'protocolado', final: false, responsavel: null, valor_causa: '45000' }], ultima_novidade: diasAtras(90) }),
      proc('p3', { numero_cnj: '00007891220245120002', cliente: { id: 'c5', nome: 'Ana Ribeiro' }, ativo: false, resultado: 'Acordo homologado' }),
    ],
  })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/processos')
  await expect(page.getByRole('heading', { name: 'Processos', level: 1 })).toBeVisible()
  const linhas = page.locator('.cart-tabela tbody tr')
  await expect(linhas).toHaveCount(2) // em andamento (inclui o parado)
  expect(est.rpcs.some((x) => x.nome === 'hiadv_carteira_processos')).toBe(true)
  await expect(page.getByText('R$ 45.000,00', { exact: false }).first()).toBeVisible()
  await expect(linhas.filter({ hasText: 'Rita Moura' })).toContainText('fatal')
  await expect(linhas.filter({ hasText: 'Bruno Teixeira' })).toContainText('Parado')
  if (FOTOS) { await page.waitForTimeout(400); await page.screenshot({ path: `${FOTOS}/carteira-${info.project.name}.png`, fullPage: true }) }

  await page.getByRole('button', { name: /Encerrados/ }).click()
  await expect(linhas).toHaveCount(1)
  await expect(linhas.first()).toContainText('Encerrado: Acordo homologado')
  await page.getByRole('button', { name: /Todos/ }).click()
  await expect(linhas).toHaveCount(3)

  await page.getByLabel('Buscar processo por cliente, número, vara, área ou responsável').fill('0000456-78')
  await expect(linhas).toHaveCount(1)
  await expect(linhas.first()).toContainText('Bruno Teixeira')

  await linhas.first().getByRole('link', { name: /0000456/ }).click()
  await expect(page).toHaveURL(/\/processos\/p2$/)
})

test('processos: sem o SQL a tela avisa sem quebrar', async ({ page }) => {
  await simularSupabase(page, {})
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/processos')
  await expect(page.getByText('A carteira ainda não está ligada neste escritório.')).toBeVisible()
})
