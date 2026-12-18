import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const conectado = { conectado: true, google_email: 'ana@gmail.com', ultimo_envio_em: '2026-12-18T12:00:00Z', ultimo_erro: null, nivel: 'iniciais', equipe_tudo: false, sou_adm: true }

async function abrir(page: import('@playwright/test').Page) {
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/configuracoes')
  await page.getByRole('navigation', { name: 'Grupos de configuração' }).getByRole('button', { name: /Seu acesso/ }).click()
}

test('google agenda: conectado mostra a conta, o que vai, o ajuste do ADM e desconecta', async ({ page }) => {
  const estado = await simularSupabase(page, { googleAgenda: conectado })
  await abrir(page)
  await expect(page.getByText('ana@gmail.com')).toBeVisible()
  await expect(page.getByText(/Laudo, CID, CPF e anotações nunca vão/)).toBeVisible()
  await page.getByLabel('Mostrar o nome completo do cliente no Google').check()
  await expect.poll(() => estado.rpcs.find((x) => x.nome === 'google_agenda_ajustar')?.corpo.p_nivel).toBe('nome')
  await page.getByRole('button', { name: 'Desconectar', exact: true }).click()
  await page.getByRole('button', { name: 'Desconectar e manter a agenda' }).click()
  await expect.poll(() => estado.rpcs.find((x) => x.nome === 'fn:google-agenda')?.corpo).toEqual({ acao: 'desligar', remover: false })
  // o link de assinatura continua como alternativa
  await page.getByText('Outra forma: link de assinatura, sem entrar no Google').click()
  await expect(page.getByRole('button', { name: 'Ligar agenda no Google' })).toBeVisible()
})

test('google agenda: colaborador conecta, mas não vê o ajuste do escritório', async ({ page }) => {
  await simularSupabase(page, { papel: 'colaborador', googleAgenda: { ...conectado, conectado: false, google_email: null, sou_adm: false } })
  await abrir(page)
  await expect(page.getByRole('button', { name: 'Conectar Google Agenda' })).toBeVisible()
  await expect(page.getByText('Para o escritório (só ADM)')).toHaveCount(0)
})
