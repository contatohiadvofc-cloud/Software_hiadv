import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

// Horários em UTC que caem às 12:30 e 17:00 em Brasília, daqui a 2 dias
const em2 = (h: number) => { const d = new Date(Date.now() + 2 * 86400000); d.setUTCHours(h, 30, 0, 0); return d.toISOString() }

test('agenda: perícias e audiências por dia, com filtro e link para o cliente', async ({ page }) => {
  await simularSupabase(page, {
    pericias: [
      { id: 'p1', tipo: 'medica', status: 'agendada', data_hora: em2(15), local: 'Central de Perícias', cliente: 'Rita Moura', cliente_id: 'c1', responsavel: 'Ana' },
      { id: 'p2', tipo: 'medica', status: 'cancelada', data_hora: em2(16), local: '', cliente: 'Cancelado', cliente_id: 'c9', responsavel: '' },
    ],
    audienciasLista: [{ id: 'a1', tipo: 'inicial', modo: 'virtual', status: 'marcada', data_hora: em2(19), local: '1ª Vara', cliente: 'Bruno Teixeira', cliente_id: 'c2', responsavel: 'Rafael' }],
    clientes: [{ id: 'c1', nome: 'Rita Moura', telefone: null, origem: null, criado_em: null }],
  })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/agenda')
  await page.getByRole('button', { name: 'Lista' }).click()
  await expect(page.getByText('Perícia médica · Rita Moura')).toBeVisible()
  await expect(page.getByText('Audiência inicial · Bruno Teixeira')).toBeVisible()
  await expect(page.getByText('Virtual · 1ª Vara')).toBeVisible()
  await expect(page.getByText(/Cancelado/)).toHaveCount(0)
  await expect(page.getByText('12:30')).toBeVisible()
  // tipos marcáveis: desmarcar Perícias tira as perícias e deixa o resto
  await page.getByRole('group', { name: 'Mostrar' }).getByLabel('Perícias').click()
  await expect(page.getByText('Perícia médica · Rita Moura')).toBeHidden()
  await expect(page.getByText('Audiência inicial · Bruno Teixeira')).toBeVisible()
  await page.getByRole('group', { name: 'Mostrar' }).getByLabel('Perícias').click()
  // filtro por pessoa
  await page.getByLabel('Pessoa').selectOption({ label: 'Rafael' })
  await expect(page.getByText('Perícia médica · Rita Moura')).toBeHidden()
  await expect(page.getByText('Audiência inicial · Bruno Teixeira')).toBeVisible()
  await page.getByLabel('Pessoa').selectOption({ label: 'Todas as pessoas' })
  // tocar no compromisso abre o detalhe do dia; o nome do cliente leva à ficha dele
  await page.getByText('Perícia médica · Rita Moura').click()
  await page.getByRole('dialog').getByRole('link', { name: 'Rita Moura' }).click()
  await expect(page).toHaveURL(/\/clientes\/c1$/)
})

test('agenda: calendário do mês e da semana, com prazos', async ({ page }) => {
  // dia de hoje em Brasília (às 21h de Brasília já é amanhã em UTC), 12:30 de Brasília
  const daqui = (n: number) => { const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(Date.now() + n * 86400000)); return new Date(`${dia}T15:30:00Z`) }
  const diaBR = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d)
  await simularSupabase(page, {
    pericias: [{ id: 'p1', tipo: 'medica', status: 'agendada', data_hora: daqui(0).toISOString(), local: 'Central de Perícias', cliente: 'Rita Moura', cliente_id: 'c1', responsavel: 'Ana' }],
    audienciasLista: [],
    tarefas: [{ id: 't1', titulo: 'Prazo: réplica', detalhe: '1ª Vara', prazo_fatal: diaBR(daqui(0)), responsavel: 'ana@exemplo.br', status: 'aberta', cliente_id: null }],
  })
  await entrar(page)
  await page.goto('/agenda')
  // abre no mês, com o dia de hoje escolhido e a lista dele embaixo
  await expect(page.getByRole('grid')).toBeVisible()
  await expect(page.getByRole('button', { name: /Perícia médica · Rita Moura/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Prazo: réplica/ })).toBeVisible()
  const mostrar = page.getByRole('group', { name: 'Mostrar' })
  await mostrar.getByLabel('Perícias').click()
  await mostrar.getByLabel('Audiências').click()
  await expect(page.getByRole('button', { name: /Perícia médica · Rita Moura/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Prazo: réplica/ })).toBeVisible()
  await mostrar.getByLabel('Perícias').click()
  await mostrar.getByLabel('Audiências').click()
  await page.getByRole('button', { name: 'Semana', exact: true }).click()
  await expect(page.getByRole('button', { name: /Perícia médica · Rita Moura/ })).toBeVisible()
  await page.getByRole('button', { name: 'Próxima semana' }).click()
  await expect(page.getByRole('button', { name: /Perícia médica · Rita Moura/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Hoje' }).click()
  await expect(page.getByRole('button', { name: /Perícia médica · Rita Moura/ })).toBeVisible()
  // sem rolagem lateral no celular
  await page.setViewportSize({ width: 375, height: 800 })
  await page.getByRole('button', { name: 'Mês', exact: true }).click()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('agenda: tocar no dia e lançar perícia ou tarefa já ligada ao caso', async ({ page }) => {
  const estado = await simularSupabase(page, {
    pericias: [], audienciasLista: [],
    clientes: [{ id: 'c1', nome: 'Rita Moura', telefone: null, origem: null, criado_em: null }],
    casosCliente: [{ id: 'k1', via: 'previdenciario_judicial', status: 'Perícia', produto: 'Auxílio-acidente' }],
  })
  await entrar(page)
  await page.goto('/agenda')
  await page.getByRole('button', { name: /^\+ Novo em/ }).click()
  const dlg = page.getByRole('dialog')
  await dlg.getByRole('button', { name: 'Perícia' }).click()
  await dlg.getByLabel(/Cliente/).fill('Rita')
  await dlg.getByRole('button', { name: 'Rita Moura' }).click()
  // um caso só: já vem escolhido
  await expect(dlg.getByText('Rita Moura · Auxílio-acidente')).toBeVisible()
  await dlg.getByRole('button', { name: 'Marcar perícia' }).click()
  await expect(dlg.getByRole('alert')).toHaveText('Escolha o tipo da perícia.')
  await dlg.getByRole('button', { name: 'Médica' }).click()
  await dlg.getByLabel('Hora').fill('14:30')
  await dlg.getByLabel('Local (opcional)').fill('Central de Perícias')
  await dlg.getByRole('button', { name: 'Marcar perícia' }).click()
  await expect.poll(() => estado.rpcs.find((x) => x.nome === 'agenda_compromisso_criar')?.corpo).toMatchObject({ p_origem: 'pericia', p_caso: 'k1', p_tipo: 'medica', p_local: 'Central de Perícias' })
  const corpo = estado.rpcs.find((x) => x.nome === 'agenda_compromisso_criar')!.corpo
  expect(new Date(String(corpo.p_data_hora)).toISOString().slice(11, 16)).toBe('17:30') // 14:30 em Brasília
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // tarefa com a data do dia, ligada ao caso
  await page.getByRole('button', { name: 'Semana', exact: true }).click()
  await page.getByRole('button', { name: /^Novo em \d{2}\/\d{2}\/\d{4}$/ }).first().click()
  await page.getByRole('dialog').getByLabel(/Cliente/).fill('Rita')
  await page.getByRole('dialog').getByRole('button', { name: 'Rita Moura' }).click()
  await page.getByRole('dialog').getByLabel('O que precisa ser feito').fill('Diligência no fórum')
  await page.getByRole('dialog').getByRole('button', { name: 'Criar tarefa' }).click()
  await expect.poll(() => estado.tarefasCriadas[0]?.p_titulo).toBe('Diligência no fórum')
  expect(estado.tarefasCriadas[0].p_prazo).toMatch(/^\d{4}-\d{2}-\d{2}$/)
})

test('agenda: concluídos aparecem apagados e somem com o filtro; feriado e recesso no calendário', async ({ page }, info) => {
  const ontem = new Date(Date.now() - 86400000); ontem.setUTCHours(15, 0, 0, 0)
  const diaBR = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d)
  await simularSupabase(page, {
    pericias: [{ id: 'p1', tipo: 'medica', status: 'realizada', data_hora: ontem.toISOString(), local: '', cliente: 'Rita Moura', cliente_id: 'c1', responsavel: 'Ana' }],
    audienciasLista: [],
    tarefas: [{ id: 't1', titulo: 'Prazo: réplica', detalhe: '', prazo_fatal: diaBR(ontem), responsavel: 'ana@exemplo.br', status: 'feita', cliente_id: null }],
  })
  await entrar(page)
  await page.goto('/agenda')
  await page.getByRole('button', { name: 'Semana', exact: true }).click()
  await expect(page.getByRole('button', { name: /Prazo: réplica/ })).toHaveAttribute('data-feito', 'true')
  await expect(page.getByRole('button', { name: /Perícia médica · Rita Moura/ })).toHaveAttribute('data-feito', 'true')
  await page.getByLabel('Mostrar concluídos').uncheck()
  await expect(page.getByRole('button', { name: /Prazo: réplica/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Perícia médica · Rita Moura/ })).toHaveCount(0)
  // Natal de 2026 no mês de dezembro: nome do feriado no dia e recesso marcado
  await page.getByRole('button', { name: 'Mês', exact: true }).click()
  const alvo = '2026-12-25'
  const hoje = diaBR(new Date())
  const meses = (Number(alvo.slice(0, 4)) - Number(hoje.slice(0, 4))) * 12 + Number(alvo.slice(5, 7)) - Number(hoje.slice(5, 7))
  for (let i = 0; i < Math.abs(meses); i++) await page.getByRole('button', { name: meses > 0 ? 'Próximo mês' : 'Mês anterior' }).click()
  const natal = page.getByRole('gridcell', { name: /^25, Natal/ })
  await expect(natal).toHaveAttribute('data-feriado', 'true')
  await expect(natal).toHaveAttribute('data-recesso', 'true')
  await natal.click()
  await expect(page.locator('.ag-dia-cabeca')).toContainText('Natal · recesso')
  if (process.env.HIADV_FOTOS) { await page.getByLabel('Mostrar concluídos').check(); await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.HIADV_FOTOS}/agenda-${info.project.name}.png`, fullPage: true }) }
})
