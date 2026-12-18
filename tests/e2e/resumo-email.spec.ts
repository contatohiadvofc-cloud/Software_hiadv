import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

test('resumo por e-mail: liga o diário, vê a prévia, manda teste e define meta', async ({ page }) => {
  const est = await simularSupabase(page, { papel: 'master' })
  await entrar(page); await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/configuracoes#resumo-email')
  await page.getByLabel('Resumo do dia, às 7h dos dias úteis').check()
  await expect.poll(() => est.rpcs.find((x) => x.nome === 'hiadv_resumo_prefs_salvar')?.corpo).toEqual({ p_diario: true, p_semanal: false })

  await page.getByRole('button', { name: 'Ver prévia do dia' }).click()
  await expect(page.getByText('Seu dia 18/12: 1 prazo fatal, 1 compromisso')).toBeVisible()
  const quadro = page.frameLocator('iframe[title="Prévia do e-mail"]')
  await expect(quadro.getByText('14:30 · Perícia médica · M. S.')).toBeVisible()
  await page.getByRole('button', { name: 'Enviar teste para mim' }).click()
  await expect(page.getByText('Enviado. Confira a sua caixa de entrada.')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'fn:resumo-email')?.corpo).toEqual({ acao: 'teste', tipo: 'diario' })
  await page.getByRole('button', { name: 'Fechar' }).first().click()

  await page.goto('/configuracoes#metas')
  await page.getByLabel('Tarefas na semana').nth(1).fill('12')
  await page.getByLabel('% no prazo').nth(1).fill('150')
  await page.getByRole('button', { name: 'Salvar' }).nth(1).click()
  await expect(page.getByText('No prazo: Use um número de 0 a 100.')).toBeVisible()
  await page.getByLabel('% no prazo').nth(1).fill('90')
  await page.getByRole('button', { name: 'Salvar' }).nth(1).click()
  await expect.poll(() => est.rpcs.find((x) => x.nome === 'hiadv_meta_salvar')?.corpo).toEqual({ p_email: 'rafael@silvaprado.exemplo.br', p_tarefas_semana: 12, p_no_prazo_pct: 90 })
})

test('resumo por e-mail: sem o hiadv66 no banco, a tela avisa sem erro', async ({ page }) => {
  await simularSupabase(page, { papel: 'master' })
  await page.route('**/rest/v1/rpc/hiadv_resumo_config', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.hiadv_resumo_config' }) }))
  await entrar(page); await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/configuracoes#resumo-email')
  await expect(page.getByText('O envio por e-mail não está ligado neste servidor.')).toBeVisible()
})
