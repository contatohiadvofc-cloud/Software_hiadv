import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const processo = {
  processo: { id: 'p1', numero_cnj: '50012345620264047212', ativo: true, classe: 'Procedimento do Juizado Especial Cível', orgao: '1ª Vara Federal de Joaçaba', tribunal: 'TRF4', concluido: false, oabs: ['SC30297'], fontes: { djen: 'falhou', em: '2026-11-30T14:07:00Z' } },
  cliente: { id: 'c1', nome: 'Rita Moura' },
  andamentos: [
    { id: 1, quando: '2026-11-30T13:00:00Z', publicacao: true, titulo: 'Intimação', texto: 'Fica a parte autora intimada para, no prazo de 15 (quinze) dias, manifestar-se sobre o laudo pericial.', grau: 'G1', fonte: 'DJEN', tarefa: null },
    { id: 2, quando: '2026-11-29T12:00:00Z', publicacao: false, titulo: 'Juntada de laudo pericial', texto: null, grau: 'G1', fonte: 'Tribunal', tarefa: null },
    { id: 3, quando: '2026-11-20T12:00:00Z', publicacao: true, titulo: 'Despacho', texto: 'Designo perícia médica.', grau: 'G1', fonte: 'DJEN', tarefa: { id: 't9', prazo: '2026-12-10', status: 'aberta' } },
  ],
  tarefas: [{ id: 't9', titulo: 'Preparar quesitos', prazo: '2026-12-10', prazo_fatal: null, status: 'aberta', responsavel: null, conferido: false }],
  casos: [{ id: 'k1', produto: 'Auxílio-acidente', status: 'pericia' }],
}

test('processo na íntegra: capa, aviso de falha da captura, filtros, busca e ações', async ({ page }) => {
  await simularSupabase(page, { processo })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/processos/p1')
  await expect(page.getByRole('heading', { level: 1, name: '5001234-56.2026.4.04.7212' })).toBeVisible()
  await expect(page.getByText('1ª Vara Federal de Joaçaba')).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Não conseguimos consultar o diário oficial')
  await expect(page.getByRole('link', { name: 'Rita Moura' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Andamentos (3)' })).toHaveAttribute('aria-selected', 'true')

  await page.getByRole('radio', { name: 'Sem tarefa' }).or(page.getByRole('button', { name: 'Sem tarefa' })).first().click()
  await expect(page.locator('.pub-item')).toHaveCount(1)
  await page.getByRole('radio', { name: 'Tudo' }).or(page.getByRole('button', { name: 'Tudo', exact: true })).first().click()
  await page.getByPlaceholder('Buscar no texto (ex.: laudo, perícia)').fill('laudo')
  await expect(page.locator('.pub-item')).toHaveCount(2)
  await page.getByPlaceholder('Buscar no texto (ex.: laudo, perícia)').fill('')

  await page.getByRole('button', { name: 'Calcular prazo e criar tarefa' }).first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Explicar ao cliente' }).first().click()
  const dlg = page.getByRole('dialog', { name: 'Explicar ao cliente' })
  await expect(dlg.getByText('Rita Moura')).toBeVisible()
  await expect(dlg.getByLabel('Título que o cliente vê')).toHaveValue('Novidade no seu processo')
  await dlg.getByRole('button', { name: 'Cancelar' }).click()
  await expect(dlg).toHaveCount(0)

  await page.getByRole('tab', { name: 'Prazos e tarefas (1)' }).click()
  await expect(page.getByRole('button', { name: /Preparar quesitos/ })).toBeVisible()
  await page.getByRole('tab', { name: 'Casos (1)' }).click()
  await expect(page.getByText('Auxílio-acidente')).toBeVisible()
})

test('processo de outro escritório ou inexistente mostra erro, sem dados', async ({ page }) => {
  await simularSupabase(page, {})
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/processos/xx')
  await expect(page.getByText('Não foi possível abrir este processo.')).toBeVisible()
})
