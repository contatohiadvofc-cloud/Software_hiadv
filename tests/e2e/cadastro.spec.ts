import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const clientes = [{ id: 'c1', nome: 'Bruno Teixeira', telefone: '49999110002', origem: 'whatsapp', criado_em: '2026-09-10T12:00:00Z' }]

async function abrir(page: import('@playwright/test').Page, rota: string) {
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto(rota)
}

test('novo cliente: confere o CPF antes de enviar e abre a página do cliente', async ({ page }) => {
  const estado = await simularSupabase(page, { clientes })
  await abrir(page, '/clientes')
  await page.getByRole('button', { name: 'Novo cliente' }).click()
  const d = page.getByRole('dialog', { name: 'Novo cliente' })
  await d.getByLabel('Nome completo').fill('Marta Ficticia')
  await d.getByLabel('CPF (opcional)').fill('123.456.789-00')
  await d.getByRole('button', { name: 'Cadastrar cliente' }).click()
  await expect(d.getByRole('alert')).toHaveText('CPF inválido: confira os números.')
  await expect(d.getByLabel('CPF (opcional)')).toHaveAttribute('aria-invalid', 'true')
  await expect(d.getByLabel('CPF (opcional)')).toBeFocused()
  expect(estado.rpcs.some((x) => x.nome === 'hiadv_cliente_criar')).toBe(false)
  await d.getByLabel('CPF (opcional)').fill('111.444.777-35')
  await d.getByRole('button', { name: 'Cadastrar cliente' }).click()
  await expect(page).toHaveURL(/\/clientes\/c-novo$/)
  expect(estado.rpcs.find((x) => x.nome === 'hiadv_cliente_criar')?.corpo).toMatchObject({ p: { nome: 'Marta Ficticia', cpf: '111.444.777-35' } })
})

test('novo caso pela página do cliente: área, responsável e relato; abre a ficha', async ({ page }) => {
  const estado = await simularSupabase(page, { clientes, areas: [{ area: 'trabalhista', nome: 'Trabalhista', ordem: 1 }, { area: 'administrativo', nome: 'Previdenciário administrativo', ordem: 2 }] })
  await abrir(page, '/clientes/c1')
  await page.getByRole('button', { name: 'Novo caso' }).click()
  const d = page.getByRole('dialog', { name: 'Novo caso' })
  await expect(d.getByText('Bruno Teixeira')).toBeVisible()
  await expect(d.getByLabel('Benefício')).toBeHidden()
  await d.getByLabel('Área').selectOption('administrativo')
  await d.getByLabel('Benefício').selectOption('bpc')
  await d.getByLabel('Responsável').selectOption('rafael@silvaprado.exemplo.br')
  await d.getByLabel('Relato do cliente (opcional)').fill('Relato fictício.')
  await d.getByRole('button', { name: 'Abrir caso' }).click()
  await expect(d).toBeHidden()
  expect(estado.rpcs.find((x) => x.nome === 'hiadv_caso_criar')?.corpo).toEqual({ p_cliente: 'c1', p_area: 'administrativo', p_produto: 'bpc', p_relato: 'Relato fictício.', p_responsavel: 'rafael@silvaprado.exemplo.br' })
})

test('novo caso pelo quadro com cliente novo', async ({ page }) => {
  const estado = await simularSupabase(page, { clientes })
  await abrir(page, '/area/trabalhista')
  await page.getByRole('button', { name: 'Novo caso' }).click()
  const d = page.getByRole('dialog', { name: 'Novo caso' })
  await d.getByLabel('Buscar pelo nome').fill('Zé Nin')
  await expect(d.getByText('Nenhum cliente com esse nome.')).toBeVisible()
  await d.getByRole('button', { name: 'Cadastrar cliente novo' }).click()
  await expect(d.getByLabel('Nome completo')).toHaveValue('Zé Nin')
  await d.getByLabel('Nome completo').fill('Zé Ninguém Fictício')
  await d.getByRole('button', { name: 'Abrir caso' }).click()
  await expect(d).toBeHidden()
  const nomes = estado.rpcs.map((x) => x.nome)
  expect(nomes).toEqual(expect.arrayContaining(['hiadv_cliente_criar', 'hiadv_caso_criar']))
  expect(estado.rpcs.find((x) => x.nome === 'hiadv_caso_criar')?.corpo).toMatchObject({ p_cliente: 'c-novo', p_area: 'trabalhista', p_produto: null })
})

test('importar planilha: confere antes e só então grava', async ({ page }) => {
  const estado = await simularSupabase(page, { clientes })
  await abrir(page, '/clientes')
  await page.getByRole('button', { name: 'Importar planilha' }).click()
  const d = page.getByRole('dialog', { name: 'Importar clientes' })
  await d.getByLabel('Ou cole as células aqui').fill('Nome\tCPF\tTelefone\nAna Fictícia\t529.982.247-25\t49999990000\nX\t\t\nCarlos Fictício\t\t')
  await expect(d.getByText('3 linhas encontradas.')).toBeVisible()
  // as colunas foram reconhecidas pelo cabeçalho e podem ser trocadas
  await expect(d.getByLabel('Coluna 2 (CPF)')).toHaveValue('cpf')
  await d.getByRole('button', { name: 'Conferir antes de importar' }).click()
  await expect(d.getByText('Linha 3 (X): Nome em branco ou curto demais.')).toBeVisible()
  expect(estado.rpcs.at(-1)).toMatchObject({ nome: 'hiadv_migracao_importar', corpo: { p_tipo: 'clientes', p_simular: true } })
  await expect(d.getByRole('button', { name: 'Baixar linhas com problema' })).toBeVisible()
  await d.getByRole('button', { name: 'Importar 2 clientes' }).click()
  await expect(d).toBeHidden()
  expect(estado.rpcs.at(-1)?.corpo).toMatchObject({ p_simular: false })
  await expect(page.getByText('2 clientes importados.')).toBeVisible()
})

test('colaborador não vê a importação', async ({ page }) => {
  await simularSupabase(page, { clientes, papel: 'colaborador' })
  await abrir(page, '/clientes')
  await expect(page.getByRole('button', { name: 'Novo cliente' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Importar planilha' })).toHaveCount(0)
})

test('diálogos de cadastro sem violações sérias de acessibilidade', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright')
  await simularSupabase(page, { clientes })
  await abrir(page, '/clientes')
  for (const nome of ['Novo cliente', 'Importar planilha']) {
    await page.getByRole('button', { name: nome }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    const r = await new AxeBuilder({ page }).include('[role="dialog"]').analyze()
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([])
    await page.keyboard.press('Escape')
  }
})

test('migração: casos com coluna escolhida à mão, conferência, importação e desfazer', async ({ page }) => {
  const estado = await simularSupabase(page, { clientes })
  await abrir(page, '/configuracoes#migracao')
  const sec = page.locator('.mig')
  await sec.getByRole('tab', { name: '2. Casos' }).click()
  await sec.getByLabel('Ou cole as células aqui').fill('CPF\tTipo de caso\tProcesso\tQuem\n529.982.247-25\tTrabalhista\t5001234-91.2026.4.04.7203\tRafael\n111.444.777-35\tTributário\t\t')
  await expect(sec.getByText('2 linhas encontradas.')).toBeVisible()
  // "Tipo de caso" não é reconhecido: a área é escolhida à mão
  await expect(sec.getByText('Escolha a coluna de: Área.')).toBeVisible()
  await expect(sec.getByRole('button', { name: 'Conferir antes de importar' })).toBeDisabled()
  await sec.getByLabel('Coluna 2 (Tipo de caso)').selectOption('area')
  await sec.getByLabel('Coluna 4 (Quem)').selectOption('responsavel')
  await sec.getByRole('button', { name: 'Conferir antes de importar' }).click()
  await expect(sec.getByText('Linha 3: Área "Tributário" não reconhecida.')).toBeVisible()
  const conf = estado.rpcs.at(-1)!
  expect(conf).toMatchObject({ nome: 'hiadv_migracao_importar', corpo: { p_tipo: 'casos', p_simular: true } })
  expect((conf.corpo.p_itens as unknown[])[0]).toMatchObject({ linha: '2', cpf: '52998224725', area: 'trabalhista', processo: '50012349120264047203', responsavel: 'rafael@silvaprado.exemplo.br' })
  await sec.getByRole('button', { name: 'Importar 1 caso' }).click()
  await expect(page.getByText('1 caso importado.')).toBeVisible()
  expect(estado.rpcs.at(-1)?.corpo).toMatchObject({ p_simular: false })
  // depois dos casos, o passo seguinte são os prazos
  await expect(sec.getByRole('tab', { name: '3. Prazos' })).toHaveAttribute('aria-selected', 'true')
  await sec.getByRole('button', { name: 'Desfazer' }).click()
  const d = page.getByRole('dialog', { name: 'Desfazer esta importação?' })
  await d.getByRole('button', { name: 'Desfazer importação' }).click()
  await expect(d).toBeHidden()
  expect(estado.rpcs.at(-1)).toMatchObject({ nome: 'hiadv_migracao_desfazer', corpo: { p_lote: 'lote-1' } })
  await expect(sec.getByText(/desfeita/)).toBeVisible()
})

test('migração sem violações sérias de acessibilidade', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright')
  await simularSupabase(page, { clientes })
  await abrir(page, '/configuracoes#migracao')
  const sec = page.locator('.mig')
  await sec.getByLabel('Ou cole as células aqui').fill('Nome\tCPF\nAna Fictícia\t529.982.247-25')
  await expect(sec.getByRole('region', { name: 'Prévia da planilha' })).toBeVisible()
  const r = await new AxeBuilder({ page }).include('.mig').analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([])
})
