import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }) // mesmo fuso do app
const mes = hoje.slice(0, 7)
const passado = new Date(Date.now() - 40 * 864e5).toISOString().slice(0, 10)
const lancamentos = [
  { id: 'a', sentido: 'entrada', etiqueta: 'Honorários', titulo: 'Parcela 1/3 · Bruno Teixeira', descricao: null, valor: 800, vencimento: passado, pago_em: null, cliente_id: 'c1', cliente: 'Bruno Teixeira', telefone: '49999110002', honorario_id: 'h' },
  { id: 'b', sentido: 'entrada', etiqueta: 'Honorários', titulo: 'Parcela 2/3 · Bruno Teixeira', descricao: null, valor: 800, vencimento: hoje, pago_em: null, cliente_id: 'c1', cliente: 'Bruno Teixeira', telefone: '49999110002', honorario_id: 'h' },
  { id: 'c', sentido: 'saida', etiqueta: 'Despesas', titulo: 'Internet', descricao: null, valor: 120, vencimento: `${mes}-01`, pago_em: `${mes}-01`, cliente_id: null, cliente: null, telefone: null, honorario_id: null },
]
const clientes = [{ id: 'c1', nome: 'Bruno Teixeira', telefone: '49999110002', origem: 'whatsapp', criado_em: '2026-09-10T12:00:00Z' }]

async function abrir(page: import('@playwright/test').Page, rota: string) {
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto(rota)
}

test('financeiro: resumo do mês, atraso com lembrete cordial e baixa com desfazer', async ({ page }) => {
  const estado = await simularSupabase(page, { lancamentos, clientes })
  await abrir(page, '/financeiro')
  const cartao = (rot: string) => page.locator('.hv-kpi', { hasText: rot }).locator('strong')
  await expect(cartao('Em atraso')).toHaveText(/800,00/)
  await expect(cartao('Despesas do mês')).toHaveText(/120,00/)
  const atraso = page.getByRole('region', { name: /Em atraso/ })
  const wa = atraso.getByRole('link', { name: 'Lembrete no WhatsApp' })
  await expect(wa).toHaveAttribute('href', /^https:\/\/wa\.me\/5549999110002\?text=Ol%C3%A1%2C%20Bruno!/)
  await atraso.getByRole('button', { name: 'Recebido: Parcela 1/3 · Bruno Teixeira' }).click()
  await expect(page.getByText('Recebimento registrado.')).toBeVisible()
  expect(estado.rpcs.find((x) => x.nome === 'hiadv_fin_baixar')?.corpo).toEqual({ p_id: 'a', p_pago_em: hoje })
})

test('novo contrato fixo + êxito mostra a prévia das parcelas e envia os valores lidos', async ({ page }) => {
  const estado = await simularSupabase(page, { lancamentos: [], clientes })
  await abrir(page, '/financeiro')
  await page.getByRole('button', { name: 'Novo contrato' }).click()
  const d = page.getByRole('dialog', { name: 'Novo contrato de honorários' })
  await d.getByLabel('Cliente', { exact: true }).fill('Bru')
  await d.getByRole('button', { name: 'Bruno Teixeira', exact: true }).click()
  await d.getByLabel('Valor fixo (R$)').fill('3.000,00')
  await d.getByLabel('Parcelas').fill('6')
  await d.getByLabel('Primeiro vencimento').fill('2026-12-10')
  await expect(d.getByText('6 parcelas de R$', { exact: false })).toContainText('10/12/2026 a 10/05/2027')
  await d.getByRole('button', { name: 'Lançar contrato' }).click()
  await expect(d).toBeHidden()
  expect(estado.rpcs.find((x) => x.nome === 'hiadv_honorario_criar')?.corpo).toEqual({ p: { cliente: 'c1', caso: null, tipo: 'misto', descricao: null, valor_fixo: 3000, parcelas: 6, primeiro_vencimento: '2026-12-10', percentual_exito: 30 } })
})

test('saída avulsa já paga', async ({ page }) => {
  const estado = await simularSupabase(page, { lancamentos: [] })
  await abrir(page, '/financeiro')
  await page.getByRole('button', { name: 'Nova entrada ou saída' }).click()
  const d = page.getByRole('dialog', { name: 'Nova entrada ou saída' })
  await d.getByLabel('Descrição').fill('Conta de luz de novembro')
  await d.getByLabel('Valor (R$)').fill('150,50')
  await d.getByRole('button', { name: 'Lançar' }).click()
  await expect(d).toBeHidden()
  expect(estado.rpcs.find((x) => x.nome === 'hiadv_fin_lancar')?.corpo).toMatchObject({ p: { sentido: 'saida', titulo: 'Conta de luz de novembro', valor: 150.5, pago: true } })
})

test('no cliente: êxito calculado sobre o valor recebido', async ({ page }) => {
  const estado = await simularSupabase(page, { clientes, honorarios: [{ id: 'h', tipo: 'misto', descricao: null, valor_fixo: 3000, parcelas: 6, percentual_exito: 30, status: 'ativo', criado_em: '2026-09-01T12:00:00Z', recebido: 1000, a_receber: 2000, atrasado: 0 }] })
  await abrir(page, '/clientes/c1')
  const p = page.getByRole('region', { name: 'Honorários' })
  await expect(p.getByText('Fixo + êxito · R$ 3.000,00 em 6x · 30% de êxito')).toBeVisible()
  await p.getByRole('button', { name: 'Lançar êxito' }).click()
  const d = page.getByRole('dialog', { name: 'Lançar êxito' })
  await d.getByLabel('Quanto o cliente recebeu (R$)').fill('12.000,00')
  await expect(d.getByText('Honorário de 30%: R$ 3.600,00.')).toBeVisible()
  await d.getByRole('button', { name: 'Lançar no financeiro' }).click()
  await expect(page.getByText('Êxito de R$ 3.600,00 lançado no financeiro.')).toBeVisible()
  expect(estado.rpcs.find((x) => x.nome === 'hiadv_honorario_exito')?.corpo).toEqual({ p_honorario: 'h', p_valor_recebido: 12000 })
})

test('colaborador não vê o financeiro nem os honorários do cliente', async ({ page }) => {
  await simularSupabase(page, { clientes, papel: 'colaborador' })
  await abrir(page, '/financeiro')
  await expect(page.getByText('Sem acesso a esta área. Peça ao administrador do escritório.')).toBeVisible()
  await page.goto('/clientes/c1')
  await expect(page.getByRole('heading', { name: 'Bruno Teixeira' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Honorários' })).toHaveCount(0)
})

test('financeiro sem violações sérias de acessibilidade', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright')
  await simularSupabase(page, { lancamentos, clientes })
  await abrir(page, '/financeiro')
  await expect(page.locator('.hv-kpi').first()).toBeVisible()
  const r = await new AxeBuilder({ page }).include('main').analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([])
})

test('Asaas do escritório: gera boleto/Pix com confirmação e mostra o boleto em aberto com o link no lembrete', async ({ page }) => {
  const estado = await simularSupabase(page, { lancamentos, clientes, finCobrancas: { ligado: true, ambiente: 'sandbox', itens: [] } })
  await abrir(page, '/financeiro')
  const atraso = page.getByRole('region', { name: /Em atraso/ })
  await atraso.getByRole('button', { name: 'Gerar boleto/Pix: Parcela 1/3 · Bruno Teixeira' }).click()
  const d = page.getByRole('dialog', { name: 'Gerar boleto e Pix no Asaas' })
  await expect(d.getByText('Asaas sandbox (teste, não cobra de verdade)')).toBeVisible()
  const [a, m, dd] = hoje.split('-')
  await expect(d.getByText(`${dd}/${m}/${a}`)).toBeVisible() // parcela vencida: o boleto sai com vencimento hoje
  await expect(d.getByText('O Asaas não avisa o cliente.', { exact: false })).toBeVisible()
  await d.getByRole('button', { name: 'Gerar boleto/Pix' }).click()
  await expect(d).toBeHidden()
  await expect(page.getByText('Boleto e Pix gerados no Asaas.')).toBeVisible()
  expect(estado.rpcs.find((x) => x.nome === 'fn:conectores')?.corpo).toEqual({ acao: 'asaas_cobrar', lancamento: 'a', confirmo: true })
})

test('Asaas do escritório: boleto em aberto leva o link ao lembrete e pode ser cancelado', async ({ page }) => {
  const cob = { id: 'cob1', lancamento: 'a', ambiente: 'producao', status: 'emitida', valor: 800, vencimento: hoje, link_fatura: 'https://www.asaas.com/i/abc123', linha_digitavel: '0019', pix_copia: '000201pix', erro: null }
  const estado = await simularSupabase(page, { lancamentos, clientes, finCobrancas: { ligado: true, ambiente: 'producao', itens: [cob] } })
  await abrir(page, '/financeiro')
  const atraso = page.getByRole('region', { name: /Em atraso/ })
  await expect(atraso.getByText('Boleto em aberto')).toBeVisible()
  await expect(atraso.getByRole('link', { name: 'Abrir boleto' })).toHaveAttribute('href', 'https://www.asaas.com/i/abc123')
  await expect(atraso.getByRole('link', { name: 'Lembrete no WhatsApp' })).toHaveAttribute('href', /Boleto%20e%20Pix%3A%20https%3A%2F%2Fwww\.asaas\.com%2Fi%2Fabc123/)
  await expect(atraso.getByRole('button', { name: 'Gerar boleto/Pix: Parcela 1/3 · Bruno Teixeira' })).toHaveCount(0)
  await atraso.getByRole('button', { name: 'Cancelar boleto: Parcela 1/3 · Bruno Teixeira' }).click()
  const d = page.getByRole('dialog', { name: 'Cancelar o boleto?' })
  await d.getByRole('button', { name: 'Cancelar boleto' }).click()
  await expect(d).toBeHidden()
  expect(estado.rpcs.find((x) => x.nome === 'fn:conectores')?.corpo).toEqual({ acao: 'asaas_cancelar', cobranca: 'cob1', confirmo: true })
})

test('Asaas desligado: sem botão de boleto', async ({ page }) => {
  await simularSupabase(page, { lancamentos, clientes })
  await abrir(page, '/financeiro')
  await expect(page.getByRole('button', { name: /^Gerar boleto\/Pix/ })).toHaveCount(0)
})

// ---------------------------------------------------------------- hiadv70: DRE, fechamento, contador e nota fiscal
const anterior = (() => { const d = new Date(`${mes}-15T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7) })()
const categorias = [
  { id: 'k1', nome: 'Honorários', sentido: 'entrada', grupo: 'receita', ativo: true },
  { id: 'k2', nome: 'Aluguel', sentido: 'saida', grupo: 'despesa', ativo: true },
  { id: 'k3', nome: 'Impostos e taxas', sentido: 'saida', grupo: 'imposto', ativo: true },
]
const dre = [
  { mes, sentido: 'entrada', categoria: 'Honorários', grupo: 'receita', total: 2000, qtd: 2 },
  { mes, sentido: 'saida', categoria: 'Impostos e taxas', grupo: 'imposto', total: 120, qtd: 1 },
  { mes, sentido: 'saida', categoria: 'Aluguel', grupo: 'despesa', total: 800, qtd: 1 },
]

test('DRE do mês: receitas, impostos, despesas e resultado', async ({ page }) => {
  await simularSupabase(page, { lancamentos, finCategorias: categorias, finDre: dre })
  await abrir(page, '/financeiro')
  await page.getByRole('button', { name: 'DRE e fechamento' }).click()
  const t = page.getByRole('table', { name: /DRE de/ })
  await expect(t.getByRole('row', { name: /Receitas/ })).toContainText('2.000,00')
  await expect(t.getByRole('row', { name: /Receita líquida/ })).toContainText('1.880,00')
  await expect(t.getByRole('row', { name: /Resultado/ })).toContainText('1.080,00')
  await expect(t.getByRole('row', { name: /Resultado/ })).toContainText('54% da receita')
  await expect(page.getByRole('button', { name: 'Fechar o mês' })).toHaveCount(0) // mês corrente ainda não terminou
})

test('fechar o mês anterior mostra a conferência e envia o mês', async ({ page }) => {
  const estado = await simularSupabase(page, { lancamentos, finCategorias: categorias })
  await abrir(page, '/financeiro')
  await page.getByRole('button', { name: 'Mês anterior' }).click()
  await page.getByRole('button', { name: 'DRE e fechamento' }).click()
  await page.getByRole('button', { name: 'Fechar o mês' }).click()
  const d = page.getByRole('dialog', { name: /^Fechar / })
  await expect(d.getByText('1 lançamento do mês ficou sem baixa.', { exact: false })).toBeVisible()
  await expect(d.getByText('R$ 580,00')).toBeVisible()
  await d.getByRole('button', { name: 'Fechar o mês' }).click()
  await expect(d).toBeHidden()
  expect(estado.rpcs.find((x) => x.nome === 'hiadv_fin_fechar')?.corpo).toEqual({ p_mes: `${anterior}-01` })
})

test('mês fechado: selo, sem baixa nos lançamentos pagos e ADM reabre com motivo', async ({ page }) => {
  const estado = await simularSupabase(page, { lancamentos, finFechamentos: [{ mes, fechado_por: 'ana@silvaprado.exemplo.br', fechado_em: `${mes}-02T12:00:00Z`, recebido: 0, pago: 120, pendentes: 0 }] })
  await abrir(page, '/financeiro')
  await expect(page.locator('.fin-selo')).toHaveText('Fechado')
  await expect(page.getByRole('button', { name: 'Desfazer baixa: Internet' })).toHaveCount(0)
  await page.getByRole('button', { name: 'DRE e fechamento' }).click()
  await page.getByRole('button', { name: 'Reabrir' }).click()
  const d = page.getByRole('dialog', { name: /^Reabrir / })
  await d.getByLabel('Motivo').fill('corrigir o valor da internet')
  await d.getByRole('button', { name: 'Reabrir' }).click()
  await expect(d).toBeHidden()
  expect(estado.rpcs.find((x) => x.nome === 'hiadv_fin_reabrir')?.corpo).toEqual({ p_mes: `${mes}-01`, p_motivo: 'corrigir o valor da internet' })
})

test('planilha do contador baixa CSV com CPF e valor brasileiro', async ({ page }) => {
  await simularSupabase(page, { lancamentos, finExportar: [{ data: `${mes}-01`, vencimento: `${mes}-01`, sentido: 'entrada', categoria: 'Honorários', grupo: 'receita', descricao: 'Parcela 1/3', cliente: 'Bruno Teixeira', documento: '12345678909', valor: 800, forma: 'Asaas', nota: '42' }] })
  await abrir(page, '/financeiro')
  await page.getByRole('button', { name: 'DRE e fechamento' }).click()
  const baixa = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Planilha do contador (mês)' }).click()
  const arq = await baixa
  expect(arq.suggestedFilename()).toMatch(/^financeiro-silva-prado-advocacia-.*\.csv$/)
  const texto = (await import('node:fs')).readFileSync((await arq.path())!, 'utf8')
  expect(texto).toContain('Entrada;Receitas;Honorários;Parcela 1/3;Bruno Teixeira;123.456.789-09;800,00;Asaas;42')
  await expect(page.getByText('Planilha baixada com 1 lançamento.')).toBeVisible()
})

test('nova saída escolhe a categoria da lista', async ({ page }) => {
  const estado = await simularSupabase(page, { lancamentos: [], finCategorias: categorias })
  await abrir(page, '/financeiro')
  await page.getByRole('button', { name: 'Nova entrada ou saída' }).click()
  const d = page.getByRole('dialog', { name: 'Nova entrada ou saída' })
  await d.getByLabel('Descrição').fill('Aluguel de dezembro')
  await d.getByLabel('Valor (R$)').fill('800')
  await d.getByLabel('Categoria').selectOption('Aluguel')
  await d.getByRole('button', { name: 'Lançar' }).click()
  await expect(d).toBeHidden()
  expect(estado.rpcs.find((x) => x.nome === 'hiadv_fin_lancar')?.corpo).toMatchObject({ p: { etiqueta: 'Aluguel', sentido: 'saida' } })
})

test('nota fiscal: parcela recebida, confirmação com serviço e ISS, descrição enviada', async ({ page }) => {
  const recebida = [{ ...lancamentos[1], id: 'b', pago_em: hoje }]
  const estado = await simularSupabase(page, { lancamentos: recebida, clientes, finNotas: { ligado: true, servico: 'Advocacia', descricao: 'Serviços advocatícios', iss: '5', ambiente: 'sandbox', itens: [] } })
  await abrir(page, '/financeiro')
  await page.getByRole('button', { name: 'Emitir nota: Parcela 2/3 · Bruno Teixeira' }).click()
  const d = page.getByRole('dialog', { name: 'Emitir nota fiscal no Asaas' })
  await expect(d.getByText('Advocacia')).toBeVisible()
  await expect(d.getByText('5%')).toBeVisible()
  await expect(d.getByText('Asaas sandbox (teste, não vale como nota)')).toBeVisible()
  await expect(d.getByLabel('Descrição do serviço')).toHaveValue('Serviços advocatícios')
  await d.getByRole('button', { name: 'Emitir nota' }).click()
  await expect(page.getByText('Nota agendada no Asaas.', { exact: false })).toBeVisible()
  expect(estado.rpcs.find((x) => x.nome === 'fn:conectores')?.corpo).toEqual({ acao: 'asaas_nota', lancamento: 'b', descricao: 'Serviços advocatícios', confirmo: true })
})

test('nota emitida mostra número e PDF; parcela em aberto não tem botão de nota', async ({ page }) => {
  const recebida = [{ ...lancamentos[1], id: 'b', pago_em: hoje }, lancamentos[0]]
  await simularSupabase(page, { lancamentos: recebida, clientes, finNotas: { ligado: true, servico: 'Advocacia', descricao: null, iss: null, ambiente: 'producao',
    itens: [{ id: 'n1', lancamento: 'b', ambiente: 'producao', status: 'emitida', valor: 800, descricao: 'x', numero: '1234', link_pdf: 'https://www.asaas.com/nf/1.pdf', link_xml: null, erro: null }] } })
  await abrir(page, '/financeiro')
  await expect(page.getByText('Nota emitida nº 1234')).toBeVisible()
  await expect(page.getByRole('link', { name: 'PDF da nota' })).toHaveAttribute('href', 'https://www.asaas.com/nf/1.pdf')
  await expect(page.getByRole('button', { name: /^Emitir nota/ })).toHaveCount(0)
})

test('DRE e fechamento sem violações sérias de acessibilidade', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright')
  await simularSupabase(page, { lancamentos, finCategorias: categorias, finDre: dre })
  await abrir(page, '/financeiro')
  await page.getByRole('button', { name: 'DRE e fechamento' }).click()
  await expect(page.getByRole('table', { name: /DRE de/ })).toBeVisible()
  const r = await new AxeBuilder({ page }).include('main').analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([])
})

test('banco sem o hiadv70: sem a aba do DRE e com a etiqueta livre', async ({ page }) => {
  await simularSupabase(page, { lancamentos, finCategorias: 'sem-funcao' })
  await abrir(page, '/financeiro')
  await expect(page.locator('.hv-kpi').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'DRE e fechamento' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Nova entrada ou saída' }).click()
  await expect(page.getByRole('dialog', { name: 'Nova entrada ou saída' }).getByLabel('Etiqueta (opcional)')).toBeVisible()
})
