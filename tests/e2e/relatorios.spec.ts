import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const relatorio = {
  dias: 90, casos: { abertos: 17, novos: 18, encerrados: 1 },
  etapas: [{ area: 'administrativo', etapa: 'ag. docs do(a) cliente', casos: 3, media_dias: 14.5, maior_dias: 31 }, { area: 'judicial', etapa: 'protocolado', casos: 2, media_dias: 4.2, maior_dias: 5 }],
  ciclo: [{ area: 'administrativo', casos: 1, media_dias: 35 }],
  pessoas: [{ email: 'ana@x', nome: 'Ana', abertas: 3, atrasadas: 1, feitas: 4, no_prazo: 3, minutos: 150, casos: 5 }],
  atendimentos: { novos: 12, contratou: 3, perdido: 1, em_aberto: 5, motivos: [{ motivo: 'Achou caro', n: 1 }] },
  clientes: { total: 40, novos: 4, origens: [{ origem: 'whatsapp', n: 3 }] },
  prazos: { publicacoes: 12, cumpridos: 9, em_aberto: 3, vencidos: 1 },
  financeiro: { meses: [{ mes: '2026-11', recebido: 1500, pago: 200 }], em_atraso: 800, a_receber: 1300, clientes_em_atraso: 1 },
}

test('relatórios: indicadores, gargalo destacado, equipe e dinheiro; período muda a consulta', async ({ page }) => {
  const estado = await simularSupabase(page, { relatorio })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/relatorios')
  await expect(page.locator('.hv-kpi', { hasText: 'Casos abertos' }).locator('strong')).toHaveText('17')
  await expect(page.getByText('Gargalo: Ag. docs do(a) cliente (Previdenciário administrativo, 14,5 dias em média).', { exact: false })).toBeVisible()
  await page.getByRole('tab', { name: 'Equipe' }).click()
  await expect(page.getByRole('row', { name: /Ana/ })).toContainText('1')
  await expect(page.getByRole('row', { name: /Ana/ })).toContainText('75%')
  await expect(page.getByRole('row', { name: /Ana/ })).toContainText('2h30')
  await page.getByRole('tab', { name: 'Contratos' }).click()
  await expect(page.getByText('3 (75% dos encerrados)')).toBeVisible()
  await expect(page.getByText('Por que não fecharam: Achou caro (1).')).toBeVisible()
  await page.getByRole('tab', { name: 'Financeiro' }).click()
  await expect(page.getByText('R$ 800,00')).toBeVisible()
  await page.getByRole('button', { name: '12 meses' }).click()
  await expect.poll(() => estado.rpcs.filter((x) => x.nome === 'hiadv_relatorio').map((x) => x.corpo.p_dias)).toContain(365)
  const { default: AxeBuilder } = await import('@axe-core/playwright')
  const r = await new AxeBuilder({ page }).include('main').analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([])
})

test('colaborador não vê relatórios', async ({ page }) => {
  await simularSupabase(page, { papel: 'colaborador', relatorio })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/relatorios')
  await expect(page.getByText('Sem acesso a esta área. Peça ao administrador do escritório.')).toBeVisible()
})

test('relatórios: % de prazos fatais cumpridos no prazo, no topo e por pessoa', async ({ page }) => {
  const dia = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(Date.now() + n * 86400000))
  await simularSupabase(page, {
    relatorio,
    tarefas: [
      { id: 'f1', titulo: 'Réplica', prazo_fatal: dia(-10), status: 'feita', concluida_em: `${dia(-11)}T18:00:00Z`, responsavel: 'ana@x' },
      { id: 'f2', titulo: 'Recurso', prazo_fatal: dia(-20), status: 'feita', concluida_em: `${dia(-20)}T15:00:00Z`, responsavel: 'ana@x' },
      { id: 'f3', titulo: 'Manifestação', prazo_fatal: dia(-5), status: 'feita', concluida_em: `${dia(-3)}T15:00:00Z`, responsavel: 'ana@x' },
      { id: 'f4', titulo: 'Contrarrazões', prazo_fatal: dia(-2), status: 'aberta', responsavel: 'ana@x' },
      { id: 'f5', titulo: 'Futuro', prazo_fatal: dia(5), status: 'aberta', responsavel: 'ana@x' },
    ],
  })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/relatorios')
  // 2 no prazo de 4 que já venceram (1 com atraso, 1 sem baixa): 50%
  await expect(page.locator('.hv-kpi', { hasText: 'Fatais cumpridos no prazo' }).locator('strong')).toHaveText('50%')
  await expect(page.locator('.rel-linha', { hasText: 'Cumpridos depois do fatal' })).toContainText('1')
  await expect(page.locator('.rel-linha', { hasText: 'Venceram sem baixa' })).toContainText('1')
  if (process.env.HIADV_FOTOS) await page.screenshot({ path: `${process.env.HIADV_FOTOS}/fatais-${test.info().project.name}.png`, fullPage: true })
  await page.getByRole('tab', { name: 'Equipe' }).click()
  await expect(page.getByRole('columnheader', { name: 'Fatais no prazo' })).toBeVisible()
  await expect(page.getByRole('row', { name: /Ana/ })).toContainText('50%')
})
