import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

test('caixa de entrada: junta contato novo e INSS em exigência, filtra e leva à tela certa', async ({ page }) => {
  await simularSupabase(page, {
    leads: [{ id: 'l1', nome: 'Joana Exemplo', telefone: '49988776655', origem: 'WhatsApp', area: null, assunto: 'Sofri um acidente', etapa: 'novo', responsavel: null, proximo_contato: null, criado_em: '2026-11-30T12:00:00Z' }],
    inssPainel: [{ protocolo: '1234567890', servico: 'Auxílio-Acidente', situacao: 'Exigência', caso: 'c1', cliente: 'Paulo Dias', ultimo_tipo: 'exigencia', ultimo_texto: 'CAT', ultimo_quando: '2026-11-29', parado_dias: 2, exigencias: 1 }],
  })
  await entrar(page); await expect(page).toHaveURL(/\/seu-dia$/); await page.goto('/caixa')
  await expect(page.getByRole('heading', { level: 1, name: 'Caixa de entrada' })).toBeVisible()
  const itens = page.locator('.caixa-lista li')
  await expect(itens.first()).toContainText('Paulo Dias · 1234567890')
  await expect(page.getByText('WhatsApp · Sofri um acidente')).toBeVisible()
  await page.getByRole('button', { name: /Contatos novos/ }).click()
  await expect(itens).toHaveCount(1)
  await itens.first().getByRole('link').click()
  await expect(page).toHaveURL(/\/atendimentos$/)
})

test('caixa de entrada vazia diz que está tudo em dia', async ({ page }) => {
  await simularSupabase(page, {})
  await entrar(page); await expect(page).toHaveURL(/\/seu-dia$/); await page.goto('/caixa')
  await expect(page.getByText('Nada esperando por você. Tudo em dia.')).toBeVisible()
})
