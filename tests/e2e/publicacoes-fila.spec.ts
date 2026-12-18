import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const FOTOS = process.env.HIADV_FOTOS
const pub = (id: number, titulo: string, texto: string, cliente: string) => ({ id, data_hora: `${hoje}T13:0${id}:00Z`, publicacao: true, titulo, texto, processo_id: `p${id}`, numero_cnj: `5001234562026404721${id}`, cliente_id: `c${id}`, cliente, tarefa_id: null, tarefa_prazo: null, tarefa_status: null })

test('publicações: fila de triagem com decisão registrada, descarte com motivo e triagem em sequência', async ({ page }, info) => {
  const est = await simularSupabase(page, {
    oabs: ['SC30297'],
    decisoesPub: [],
    publicacoes: [
      pub(1, 'Intimação', 'Juntado o laudo pericial, intimem-se as partes para manifestação no prazo comum de 5 (cinco) dias úteis.', 'Rita Moura'),
      pub(2, 'Sentença', 'Julgo improcedente o pedido. Intimem-se.', 'Bruno Teixeira'),
      pub(3, 'Intimação', 'Fica a parte intimada para juntar documentos em 15 dias.', 'Carla Nunes'),
      { ...pub(4, 'Ato ordinatório', 'Vista às partes.', 'Davi Lima'), publicacao: false },
    ],
  })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/publicacoes')
  await expect(page.getByText('3 a triar', { exact: false })).toBeVisible()
  await expect(page.locator('.pub-item')).toHaveCount(3)
  await expect(page.locator('mark.pub-prazo').first()).toHaveText('prazo comum de 5 (cinco) dias úteis')
  if (FOTOS) { await page.waitForTimeout(300); await page.screenshot({ path: `${FOTOS}/lista-${info.project.name}.png`, fullPage: true }) }

  // "Não recorrer" grava a decisão e tira a publicação da fila
  await page.getByRole('group', { name: 'Decisão sobre Sentença' }).getByRole('button', { name: 'Não recorrer' }).click()
  await expect(page.locator('.pub-item')).toHaveCount(2)
  expect(est.rpcs.find((x) => x.nome === 'hiadv_publicacao_decidir')?.corpo).toMatchObject({ p_id: 2, p_decisao: 'nao_recorrer' })
  // o número do menu passa a contar as publicações a triar
  if ((page.viewportSize()?.width ?? 1440) >= 900) await expect(page.getByLabel('2 publicações a triar nos últimos 7 dias')).toBeVisible()
  await page.getByRole('button', { name: 'Decididas' }).click()
  await expect(page.locator('.pub-decidida')).toContainText('Não recorrer')
  await expect(page.locator('.pub-decidida')).toContainText('Ana Prado')
  if (FOTOS) { await page.waitForTimeout(300); await page.screenshot({ path: `${FOTOS}/decididas-${info.project.name}.png` }) }
  await page.getByRole('button', { name: /A triar/ }).click()

  // descartar pede motivo
  const grupo3 = page.getByRole('group', { name: 'Decisão sobre Intimação' }).last()
  await grupo3.getByRole('button', { name: 'Descartar…' }).click()
  const descarte = page.getByRole('group', { name: 'Motivo do descarte' })
  await expect(descarte.getByRole('button', { name: 'Descartar' })).toBeDisabled()
  await descarte.getByLabel('Motivo do descarte').selectOption('Duplicada')
  await descarte.getByRole('button', { name: 'Descartar' }).click()
  await expect(page.locator('.pub-item')).toHaveCount(1)
  expect(est.rpcs.filter((x) => x.nome === 'hiadv_publicacao_decidir').at(-1)?.corpo).toMatchObject({ p_id: 3, p_decisao: 'descartar', p_motivo: 'Duplicada' })

  // em sequência: "Cumprir" grava e abre a calculadora com o prazo achado no texto
  await page.getByRole('button', { name: 'Triar em sequência' }).click()
  const fila = page.getByRole('dialog', { name: /Triar publicações/ })
  await expect(fila).toContainText('Rita Moura')
  if (FOTOS) { await page.waitForTimeout(400); await page.screenshot({ path: `${FOTOS}/fila-${info.project.name}.png` }) }
  await fila.getByRole('button', { name: 'Cumprir' }).click()
  await expect(page.getByRole('dialog', { name: /prazo/i })).toBeVisible()
  expect(est.rpcs.filter((x) => x.nome === 'hiadv_publicacao_decidir').at(-1)?.corpo).toMatchObject({ p_id: 1, p_decisao: 'cumprir' })
})

test('publicações: sem o script da triagem no banco, a tela continua a lista simples', async ({ page }) => {
  await simularSupabase(page, { oabs: ['SC30297'], publicacoes: [pub(1, 'Intimação', 'Prazo de 15 dias.', 'Rita Moura')] })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/publicacoes')
  await expect(page.getByRole('button', { name: 'Calcular prazo e criar tarefa' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Triar em sequência' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Não recorrer' })).toHaveCount(0)
})
