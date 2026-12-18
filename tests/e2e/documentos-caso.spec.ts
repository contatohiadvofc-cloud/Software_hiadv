import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

// Dados fictícios.
const TUDO = ['casos', 'clientes', 'prazos', 'publicacoes', 'atendimentos', 'agenda', 'acompanhamento', 'documentos', 'celular', 'financeiro', 'relatorios', 'horas', 'atencao', 'ia']
const etapas = [{ status: 'pendente', ordem: 1, final: false, pede_motivo: false }, { status: 'protocolado', ordem: 5, final: false, pede_motivo: false }]
const casos = [{ id: 'k1', cliente: 'Bruno Teixeira', status: 'pendente', dias: 3, produto: 'Reclamação trabalhista', gate_ok: 1, gate_total: 2 }]
const detalhe = {
  caso: { id: 'k1', via: 'trabalhista', status: 'pendente', produto: 'Reclamação trabalhista', cliente: 'Bruno Teixeira', campos: {} },
  checklist: [], historico: [], pericias: [], status: etapas,
}
const U1 = '11111111-1111-4111-8111-111111111111'
const U2 = '22222222-2222-4222-8222-222222222222'
const documentosCaso = {
  anexos: [{ id: U1, nome: 'Laudo do ortopedista.pdf', tipo: 'application/pdf', tamanho: 480000, categoria: 'laudo', saude: true, por: 'ana@silvaprado.exemplo.br', em: '2026-12-08T17:30:00Z' }],
  cliente: [{ id: U2, nome: 'Página 1.jpg', tipo: 'image/jpeg', tamanho: 120000, pedido: 'Exames do joelho', em: '2026-12-10T13:00:00Z' }],
  autos: [], ia_autorizacao: null,
}

async function abrirFicha(page: import('@playwright/test').Page) {
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/area/trabalhista')
  await page.getByRole('button', { name: 'Bruno Teixeira', exact: true }).click()
  return page.getByRole('dialog', { name: 'Bruno Teixeira' })
}

test('aba Documentos: lista tudo do caso, mostra o espaço e guarda um anexo com a categoria', async ({ page }) => {
  const estado = await simularSupabase(page, { etapas, casos, detalhe, documentosCaso, espaco: { usado: 4.2 * 1073741824, limite: 5 * 1073741824 }, meusRecursos: { plano: 'pro', situacao: 'ativo', recursos: TUDO } })
  const f = await abrirFicha(page)
  const docs = f.getByRole('region', { name: 'Documentos' })
  await expect(docs.getByText('Laudo do ortopedista.pdf')).toBeVisible()
  await expect(docs.getByText(/Enviado pelo cliente · Exames do joelho/)).toBeVisible()
  await expect(docs.getByText('Saúde')).toBeVisible()
  await expect(docs.getByText(/Espaço do escritório: 4,2 GB de 5,0 GB \(84%\)\. Está acabando\./)).toBeVisible()

  await docs.getByLabel('Escolher documento').setInputFiles({ name: 'Atestado médico.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 ficticio') })
  const novo = docs.getByRole('form', { name: 'Enviar documento' })
  await expect(novo.getByLabel('Tipo de documento')).toHaveValue('atestado')
  await expect(novo.getByLabel(/Tem dado de saúde/)).toBeChecked()
  await novo.getByRole('button', { name: 'Guardar no caso' }).click()
  await expect(page.getByText('Documento guardado no caso.')).toBeVisible()
  expect(estado.rpcs.find((x) => x.nome === 'hiadv_anexo_reservar')?.corpo).toMatchObject({ p_caso: 'k1', p_tipo: 'application/pdf' })
  expect(estado.uploads.some((u) => u.startsWith('anexos/esc-1/k1/'))).toBe(true)
  expect(estado.rpcs.find((x) => x.nome === 'hiadv_anexo_registrar')?.corpo).toMatchObject({ p_categoria: 'atestado', p_saude: true })
})

test('abrir passa pelo servidor e a IA recebe os documentos do caso', async ({ page }) => {
  const estado = await simularSupabase(page, { etapas, casos, detalhe, documentosCaso, meusRecursos: { plano: 'supremo', situacao: 'ativo', recursos: TUDO }, ia: { ok: true, texto: 'Resumo dos documentos (rascunho).' } })
  const f = await abrirFicha(page)
  const docs = f.getByRole('region', { name: 'Documentos' })
  const aba = page.waitForEvent('popup')
  await docs.getByRole('listitem').filter({ hasText: 'Laudo do ortopedista.pdf' }).getByRole('button', { name: 'Abrir' }).click()
  await (await aba).close()
  await expect.poll(() => estado.rpcs.find((x) => x.nome === 'fn:anexos')?.corpo).toMatchObject({ origem: 'anexo', id: U1 })

  await docs.getByRole('button', { name: 'Pedir à IA com todos' }).click()
  const d = page.getByRole('dialog', { name: 'Assistente de IA' })
  await expect(d.getByText('Vão junto 2 documento(s) do caso.', { exact: false })).toBeVisible()
  await d.getByRole('button', { name: 'Gerar rascunho' }).click()
  await expect(d.getByRole('textbox', { name: 'Rascunho para revisar' })).toHaveValue('Resumo dos documentos (rascunho).')
  const corpo = estado.rpcs.find((x) => x.nome === 'funcao_ia')?.corpo
  expect(corpo).toMatchObject({ acao: 'resumo_documento', documentos: [{ origem: 'cliente', id: U2 }, { origem: 'anexo', id: U1 }] })
})

test('cliente que não autorizou: a IA fica bloqueada para os documentos dele', async ({ page }) => {
  await simularSupabase(page, { etapas, casos, detalhe, documentosCaso: { ...documentosCaso, ia_autorizacao: 'nao' }, meusRecursos: { plano: 'supremo', situacao: 'ativo', recursos: TUDO } })
  const f = await abrirFicha(page)
  const docs = f.getByRole('region', { name: 'Documentos' })
  await expect(docs.getByText('O cliente não autorizou. Os documentos dele não vão à IA.')).toBeVisible()
  await expect(docs.getByRole('button', { name: 'Pedir à IA com todos' })).toHaveCount(0)
})
