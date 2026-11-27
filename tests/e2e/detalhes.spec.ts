import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const CNJ = '0000123-45.2026.5.12.0001'

test('seu dia: a tarefa abre o detalhe pelo teclado e pode ser concluída', async ({ page }) => {
  const est = await simularSupabase(page, {
    tarefas: [{ id: 't1', titulo: 'Pedir CTPS ao cliente', detalhe: 'Cliente de Concórdia, enviar lista por WhatsApp.', prazo: hoje, prazo_fatal: null, responsavel: 'ana@silvaprado.exemplo.br' }],
  })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  const linha = page.getByRole('button', { name: /Pedir CTPS ao cliente/ })
  await linha.focus()
  await page.keyboard.press('Enter')
  const dlg = page.getByRole('dialog', { name: 'Pedir CTPS ao cliente' })
  await expect(dlg).toBeVisible()
  await expect(dlg.getByText('Cliente de Concórdia, enviar lista por WhatsApp.')).toBeVisible()
  await dlg.getByRole('button', { name: 'Concluir tarefa' }).click()
  await expect(page.getByText('Tarefa concluída.')).toBeVisible()
  expect(est.tarefasMudadas).toEqual([{ p_id: 't1', p_status: 'feita' }])
})

test('seu dia: a perícia abre o detalhe e leva ao cliente e ao caso', async ({ page }) => {
  await simularSupabase(page, {
    pericias: [{ id: 'pe1', tipo: 'medica', data_hora: new Date().toISOString(), status: 'agendada', cliente: '02739 Rita Moura', cliente_id: 'c1', local: 'Central de Perícias', responsavel: 'ana@silvaprado.exemplo.br' }],
    clientes: [{ id: 'c1', nome: '02739 Rita Moura', telefone: null, origem: 'site', criado_em: '2026-09-10T12:00:00Z' }],
    casosCliente: [{ id: 'k1', via: 'previdenciario', status: 'pericia', produto: 'Auxílio-acidente' }],
  })
  await entrar(page)
  await page.getByRole('button', { name: /Rita Moura/ }).first().click()
  const dlg = page.getByRole('dialog')
  await expect(dlg.getByRole('link', { name: 'Rita Moura' })).toBeVisible()
  await expect(dlg.getByText('02739')).toHaveCount(0)
  await expect(dlg.getByRole('button', { name: /Abrir caso: Auxílio-acidente/ })).toBeVisible()
})

test('clientes: o nome aparece sem o código colado e o código vem rotulado', async ({ page }) => {
  await simularSupabase(page, { clientes: [{ id: 'c1', nome: '02739 Bruno Teixeira', telefone: null, origem: 'site', criado_em: '2026-09-10T12:00:00Z' }] })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/clientes')
  await expect(page.getByRole('link', { name: /Bruno Teixeira/ })).toContainText('Pasta 02739')
  await expect(page.getByRole('link', { name: /Bruno Teixeira/ }).locator('.titulo')).toHaveText('Bruno Teixeira')
  await page.getByRole('link', { name: /Bruno Teixeira/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Bruno Teixeira' })).toBeVisible()
  await expect(page.getByText(/Pasta 02739/)).toBeVisible()
})

test('cliente: o processo mostra o número completo e abre o detalhe com cópia e publicações', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {})
  await simularSupabase(page, {
    clientes: [{ id: 'c1', nome: 'Bruno Teixeira', telefone: null, origem: 'site', criado_em: '2026-09-10T12:00:00Z' }],
    processos: [{ id: 'p1', numero_cnj: '00001234520265120001', classe: 'Ação trabalhista', orgao_julgador: '2ª Vara do Trabalho', ativo: true }],
    publicacoes: [{ id: 7, data_hora: '2026-11-10T12:00:00Z', publicacao: true, titulo: 'Intimação para réplica', texto: 'Fica a parte intimada, prazo de 15 dias.', processo_id: 'p1', numero_cnj: CNJ, cliente_id: 'c1', cliente: 'Bruno Teixeira' }],
  })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/clientes/c1')
  await page.getByRole('tab', { name: /Processos/ }).click() // a ficha do cliente agora é dividida em abas
  const botao = page.getByRole('button', { name: new RegExp(CNJ.replace(/[.-]/g, '\\$&')) })
  await expect(botao).toBeVisible()
  await botao.click()
  const dlg = page.getByRole('dialog', { name: 'Processo' })
  await expect(dlg.getByText(CNJ, { exact: true })).toBeVisible()
  await expect(dlg.getByText('2ª Vara do Trabalho')).toBeVisible()
  await expect(dlg.getByText('Intimação para réplica')).toBeVisible()
  await dlg.getByRole('button', { name: /Copiar número/ }).click()
  await expect(page.getByText(/Número copiado|Não foi possível copiar/)).toBeVisible()
})
