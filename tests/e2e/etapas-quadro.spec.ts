import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const etapa = (status: string, ordem: number, extra: Record<string, unknown> = {}) => ({ status, nome: status, ordem, final: false, pede_motivo: false, inicial: false, propria: false, oculta: false, casos: 0, arquivados: 0, ...extra })
const etapasLista = {
  gestor: true,
  areas: [{ area: 'trabalhista', nome: 'Trabalhista', etapas: [
    etapa('pendente', 1, { nome: 'Triagem', casos: 1 }),
    etapa('fazendo pp', 2, { nome: 'Fazendo PP', propria: true }),
    etapa('protocolado', 3, { oculta: true }),
    etapa('improcedente', 4, { final: true, pede_motivo: true }),
  ] }],
}
const casos = [{ id: 'k1', cliente: 'Bruno Teixeira', status: 'pendente', dias: 3, produto: 'Reclamação trabalhista', gate_ok: 1, gate_total: 5 }]

test('quadro usa os nomes e a ordem do escritório e esconde a etapa oculta', async ({ page }, info) => {
  test.skip(info.project.name !== 'computador', 'no celular as etapas viram abas')
  await simularSupabase(page, { etapasLista, casos })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/area/trabalhista')
  const quadro = page.getByRole('region', { name: 'Quadro de casos' })
  await expect(quadro.getByRole('heading', { level: 2 })).toHaveText([/Triagem/, /Fazendo PP/])
  await expect(page.getByRole('link', { name: 'Editar etapas' })).toBeVisible()
})

test('Gestor cria, renomeia, reordena e oculta etapas em Configurações', async ({ page }) => {
  const est = await simularSupabase(page, { etapasLista, casos })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/configuracoes#etapas-quadro')
  const lista = page.getByRole('list', { name: 'Etapas de Trabalhista' })
  await expect(lista.getByRole('listitem')).toHaveCount(4)
  await expect(lista.getByText('Do escritório')).toBeVisible()

  await page.getByRole('button', { name: 'Nova etapa' }).click()
  await page.getByLabel('Nome da etapa').fill('Ag. perícia')
  await page.getByLabel('Pede o motivo ao mover').check()
  await page.getByRole('button', { name: 'Criar etapa' }).click()
  await expect(page.getByText('Etapa criada.')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'etapa_salvar')?.corpo).toEqual({ p: { area: 'trabalhista', status: null, nome: 'Ag. perícia', final: false, pede_motivo: true } })

  await page.getByRole('button', { name: 'Editar Triagem' }).click()
  await page.getByLabel('Nome da etapa').fill('fazendo pp')
  await page.getByRole('button', { name: 'Salvar etapa' }).click()
  await expect(page.getByText('Já existe uma etapa com esse nome nesta área.')).toBeVisible()
  await page.getByRole('button', { name: 'Cancelar' }).click()

  await page.getByRole('button', { name: 'Subir Fazendo PP' }).click()
  await expect.poll(() => est.rpcs.find((x) => x.nome === 'etapas_ordenar')?.corpo).toEqual({ p_area: 'trabalhista', p_ordem: ['fazendo pp', 'pendente', 'protocolado', 'improcedente'] })

  await page.getByRole('button', { name: 'Ocultar Triagem' }).click()
  await expect(page.getByText('1 caso está nesta etapa. Mova antes de ocultar.')).toBeVisible()
  expect(est.rpcs.some((x) => x.nome === 'etapa_ocultar')).toBe(false)

  await page.getByRole('button', { name: 'Excluir Fazendo PP' }).click()
  const d = page.getByRole('dialog', { name: 'Excluir etapa' })
  await d.getByRole('button', { name: 'Excluir etapa' }).click()
  await expect.poll(() => est.rpcs.find((x) => x.nome === 'etapa_excluir')?.corpo).toEqual({ p_area: 'trabalhista', p_status: 'fazendo pp' })
})
