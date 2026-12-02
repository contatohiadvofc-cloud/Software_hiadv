import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

test('peça da Redatora: completa o trecho, aprova, vê o aviso sem conector e registra o protocolo à mão', async ({ page }) => {
  const minutas = [{ id: 'm1', caso: 'c1', cliente: 'João Pereira (fictício)', titulo: 'Resposta à acusação · João', status: 'rascunho', criado_em: '2026-12-01T12:00:00Z',
    texto: 'MERITÍSSIMO JUÍZO DA VARA CRIMINAL DE [completar: comarca]\n\nJOÃO PEREIRA vem apresentar RESPOSTA À ACUSAÇÃO.', faltas: ['comarca'] }]
  const estado = await simularSupabase(page, { minutas })
  await entrar(page); await expect(page).toHaveURL(/\/seu-dia$/); await page.goto('/pecas')
  await expect(page.getByRole('heading', { level: 1, name: 'Peças' })).toBeVisible()
  await expect(page.getByText('Complete antes de aprovar: comarca.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Aprovar peça' })).toBeDisabled()
  const texto = page.getByLabel('Texto da peça')
  await texto.fill((await texto.inputValue()).replace('[completar: comarca]', 'CHAPECÓ'))
  await page.getByRole('button', { name: 'Aprovar peça' }).click()
  await expect(page.getByText('Peça aprovada.')).toBeVisible()
  await page.getByRole('button', { name: /^Aprovadas/ }).click()
  await page.getByRole('button', { name: 'Encaminhar para protocolo' }).click()
  await expect(page.getByText('Conecte a automação de protocolo em Integrações, ou protocole à mão.')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Registrar protocolo manual' }).click()
  await page.getByLabel('Número do protocolo').fill('5009999-11.2026.8.24.0018')
  await page.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect(page.getByText('Protocolo registrado.')).toBeVisible()
  expect(estado.rpcs.map((x) => x.nome)).toEqual(expect.arrayContaining(['hiadv_minuta_salvar', 'hiadv_minuta_aprovar', 'hiadv_minuta_protocolo_manual']))
})

test('sem peças, a tela explica como ligar a Redatora', async ({ page }) => {
  await simularSupabase(page, {})
  await entrar(page); await expect(page).toHaveURL(/\/seu-dia$/); await page.goto('/pecas')
  await expect(page.getByText('Nenhuma peça ainda.')).toBeVisible()
})
