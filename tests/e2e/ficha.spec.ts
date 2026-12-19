import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const etapas = [{ status: 'pendente', ordem: 1, final: false, pede_motivo: false }, { status: 'protocolado', ordem: 5, final: false, pede_motivo: false }]
const casos = [{ id: 'k1', cliente: 'Bruno Teixeira', status: 'pendente', dias: 3, produto: 'Reclamação trabalhista', gate_ok: 1, gate_total: 2 }]
const camposArea = [
  { chave: 'reclamadas', rotulo: 'Reclamada(s)', tipo: 'texto', opcoes: null, ordem: 10, no_cartao: true },
  { chave: 'salario', rotulo: 'Último salário', tipo: 'moeda', opcoes: null, ordem: 50, no_cartao: false },
  { chave: 'fase', rotulo: 'Fase', tipo: 'lista', opcoes: ['Conhecimento', 'Recurso'], ordem: 120, no_cartao: true },
]
const detalhe = {
  caso: { id: 'k1', via: 'trabalhista', status: 'pendente', produto: 'Reclamação trabalhista', cliente: 'Bruno Teixeira', campos: { reclamadas: 'Metalúrgica Alfa Ltda.', salario: 3150 } },
  checklist: [{ item: 'procuracao', rotulo: 'Procuração assinada', data: '2026-11-01' }, { item: 'ctps', rotulo: 'CTPS digital', data: null }],
  historico: [{ evento: 'status', de: null, para: 'pendente', detalhe: null, quem: 'ana@silvaprado.exemplo.br', em: '2026-11-18T13:00:00Z' }],
  pericias: [], status: etapas,
}

async function abrirFicha(page: import('@playwright/test').Page) {
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/area/trabalhista')
  await page.getByRole('button', { name: 'Bruno Teixeira', exact: true }).click()
  return page.getByRole('dialog', { name: 'Bruno Teixeira' })
}

test('ficha mostra campos da área, checklist e histórico', async ({ page }) => {
  await simularSupabase(page, { etapas, casos, detalhe, camposArea })
  const f = await abrirFicha(page)
  await expect(f.getByText('Metalúrgica Alfa Ltda.')).toBeVisible()
  await expect(f.getByText('R$ 3.150,00')).toBeVisible()
  await expect(f.getByText('1 de 2')).toBeVisible()
  await expect(f.getByText('Entrou em “pendente”')).toBeVisible()
})

test('linha do tempo: próximos compromissos em cima e o mais recente primeiro (hiadv51)', async ({ page }) => {
  const amanha = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  const linhaDoTempo = { caso: 'k1', processo: 'p1', eventos: [
    { id: 't:1', tarefa_id: 'ta1', tipo: 'prazo', titulo: 'Réplica · Bruno Teixeira', situacao: 'aberta', prazo: amanha, criada_em: '2026-11-10T12:00:00Z', tipo_nome: 'Manifestação' },
    { id: 'm:1', tipo: 'publicacao', quando: '2026-11-12T12:00:00Z', titulo: 'Intimação', detalhe: 'Fica a parte intimada.', processo_id: 'p1', fonte: 'DJEN' },
    { id: 'h:1', tipo: 'caso', quando: '2026-11-01T12:00:00Z', evento: 'status', de: null, para: 'pendente', quem: 'Ana' },
  ] }
  await simularSupabase(page, { etapas, casos, detalhe, camposArea, linhaDoTempo })
  const f = await abrirFicha(page)
  const proximos = f.getByRole('list', { name: 'Próximos compromissos' })
  await expect(proximos.getByText('Réplica · Bruno Teixeira')).toBeVisible()
  await expect(proximos.getByText('Prazo fatal')).toBeVisible()
  const itens = f.locator('.linha-tempo .linha-titulo')
  await expect(itens.first()).toHaveText('Intimação')
  await expect(itens.last()).toHaveText('Entrou em “pendente”')
  await f.getByRole('button', { name: 'Publicações' }).click()
  await expect(itens).toHaveCount(1)
})

test('aplicar workflow: prévia com datas a partir da referência e só cria o que ficou marcado (hiadv62)', async ({ page }) => {
  const linhaDoTempo = { caso: 'k1', processo: null, eventos: [] }
  const tiposTarefa = [{ id: 'tt1', nome: 'Conferir', prazo_dias: 1, ativo: true, ordem: 10 }, { id: 'tt8', nome: 'Preparar perícia', prazo_dias: 5, modelo: 'Quesitos.', ativo: true, ordem: 80 }]
  const sequencias = [{ id: 'sq1', nome: 'Perícia', referencia: 'Data da perícia', ativo: true, ordem: 10, passos: [
    { tipo_id: 'tt8', titulo: null, dias: -5, prioridade: 'alta' },
    { tipo_id: 'tt1', titulo: 'Conferir como foi a perícia', dias: 1, prioridade: 'normal', responsavel: 'rafael@silvaprado.exemplo.br' },
  ] }]
  const est = await simularSupabase(page, { etapas, casos, detalhe, camposArea, linhaDoTempo, tiposTarefa, sequencias })
  const f = await abrirFicha(page)
  await f.getByRole('button', { name: 'Aplicar workflow' }).click()
  const d = page.getByRole('dialog', { name: 'Aplicar workflow' })
  await d.getByRole('button', { name: /Perícia/ }).click()
  const s = page.getByRole('dialog', { name: 'Workflow: Perícia' })
  await s.getByLabel('Data da perícia').fill('20/01/2027')
  const previa = s.getByRole('list', { name: 'Tarefas que serão criadas' })
  await expect(previa.getByText('Preparar perícia · Bruno Teixeira')).toBeVisible()
  await expect(previa.getByText('5 dias antes')).toBeVisible()
  await expect(s.getByLabel('Prazo').first()).toHaveValue('15/01/2027')
  await previa.getByRole('checkbox').nth(1).uncheck()
  await s.getByRole('button', { name: 'Criar 1 tarefa' }).click()
  await expect(page.getByText('1 tarefa criada neste caso.')).toBeVisible()
  const ap = est.rpcs.find((x) => x.nome === 'caso_aplicar_sequencia')!.corpo as { p_caso: string; p_sequencia: string; p_data_base: string; p_passos: Array<Record<string, unknown>> }
  expect(ap).toMatchObject({ p_caso: 'k1', p_sequencia: 'sq1', p_data_base: '2027-01-20' })
  expect(ap.p_passos).toEqual([{ n: 1, tipo_id: 'tt8', titulo: 'Preparar perícia', dias: -5, prioridade: 'alta', responsavel: 'ana@silvaprado.exemplo.br', detalhe: 'Quesitos.', prazo: '2027-01-15' }])
})

test('clicar em qualquer parte do cartão abre o caso; "Mover para" não abre', async ({ page }) => {
  await simularSupabase(page, { etapas, casos, detalhe, camposArea })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/area/trabalhista')
  await page.getByRole('button', { name: 'Mover para: Bruno Teixeira' }).click()
  await expect(page.getByRole('menu')).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Bruno Teixeira' })).toBeHidden()
  await page.keyboard.press('Escape')
  // clica sobre a linha "Checklist", longe do nome
  const caixa = await page.locator('.cartao').filter({ hasText: 'Bruno Teixeira' }).getByText('Checklist 1/2').boundingBox()
  await page.mouse.click(caixa!.x + caixa!.width / 2, caixa!.y + caixa!.height / 2)
  await expect(page.getByRole('dialog', { name: 'Bruno Teixeira' })).toBeVisible()
})

test('campo vazio mostra "Não informado" e um toque abre a edição', async ({ page }) => {
  await simularSupabase(page, { etapas, casos, detalhe, camposArea })
  const f = await abrirFicha(page)
  const vazio = f.getByRole('button', { name: 'Fase: não informado' })
  await expect(vazio).toHaveText('Não informado')
  await vazio.click()
  await expect(f.getByRole('button', { name: 'Salvar', exact: true })).toBeVisible()
})

test('editar manda só o que mudou e confere o valor antes', async ({ page }) => {
  const est = await simularSupabase(page, { etapas, casos, detalhe, camposArea })
  const f = await abrirFicha(page)
  await f.getByRole('button', { name: 'Editar dados da área' }).click()
  await f.getByLabel('Último salário').fill('abc')
  await f.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(f.getByText('Informe um valor em reais em "Último salário".')).toBeVisible()
  expect(est.salvos).toHaveLength(0)
  await f.getByLabel('Último salário').fill('3.200,50')
  await f.getByLabel('Fase').selectOption('Recurso')
  await f.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText('2 campos salvos.')).toBeVisible()
  expect(est.salvos[0]).toEqual({ p_caso: 'k1', p_campos: { salario: '3200.50', fase: 'Recurso' } })
})

test('recusa do servidor aparece e mantém a edição aberta', async ({ page }) => {
  await simularSupabase(page, { etapas, casos, detalhe, camposArea, recusarCampos: 'Valor não permitido em "Fase".' })
  const f = await abrirFicha(page)
  await f.getByRole('button', { name: 'Editar dados da área' }).click()
  await f.getByLabel('Fase').selectOption('Recurso')
  await f.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText('Não foi possível salvar: Valor não permitido em "Fase".')).toBeVisible()
  await expect(f.getByRole('button', { name: 'Salvar', exact: true })).toBeVisible()
})

test('cartão mostra os campos marcados para o quadro', async ({ page }) => {
  await simularSupabase(page, { etapas, casos, detalhe, camposArea: camposArea.filter((c) => c.no_cartao), camposCasos: [{ id: 'k1', campos: { reclamadas: 'Metalúrgica Alfa Ltda.', fase: 'Conhecimento', salario: 3150 } }] })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/area/trabalhista')
  const cartao = page.locator('.cartao', { hasText: 'Bruno Teixeira' })
  await expect(cartao).toContainText('Reclamada(s)Metalúrgica Alfa Ltda.')
  await expect(cartao).toContainText('FaseConhecimento')
  await expect(cartao).not.toContainText('3.150')
})

const detalhePrev = {
  caso: { id: 'k9', via: 'judicial', status: 'pendente', produto: 'auxilio_acidente', cliente: 'Rita Moura', cliente_id: 'c9', campos: {}, nb: '712.345.678-9', dib: null, sequela: 'Limitação do punho' },
  checklist: [{ item: 'procuracao', rotulo: 'Procuração assinada', data: null }],
  historico: [], pericias: [], status: etapas,
}
const casosPrev = [{ id: 'k9', cliente: 'Rita Moura', status: 'pendente', dias: 1, produto: 'Auxílio-acidente', gate_ok: 0, gate_total: 1 }]

test('previdenciário: dados do benefício editáveis e checklist com data do documento', async ({ page }) => {
  const est = await simularSupabase(page, { etapas, casos: casosPrev, detalhe: detalhePrev, camposArea: [], areas: [{ area: 'judicial', nome: 'Previdenciário judicial', ordem: 1 }] })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/area/judicial')
  await page.getByRole('button', { name: 'Rita Moura', exact: true }).click()
  const f = page.getByRole('dialog', { name: 'Rita Moura' })
  await expect(f.getByText('712.345.678-9')).toBeVisible()
  await expect(f.getByText('Limitação do punho')).toBeVisible()
  await expect(f.getByText('Auxílio-acidente', { exact: true })).toBeVisible()
  await expect(f.getByRole('link', { name: 'Editar cliente' })).toHaveAttribute('href', '/clientes/c9')
  await expect(f.getByRole('heading', { name: 'Dados da área' })).toHaveCount(0)
  await f.getByRole('button', { name: 'Editar dados do benefício' }).click()
  // Um clique no campo abre o calendário; a data é escolhida sem digitar.
  await f.getByLabel('DIB').click()
  const cal = f.getByRole('dialog', { name: 'Escolher data' })
  await cal.getByLabel('Ano', { exact: true }).selectOption('2024')
  await cal.getByLabel('Mês', { exact: true }).selectOption({ label: 'março' })
  await cal.getByRole('button', { name: '1 de março de 2024', exact: true }).click()
  await expect(cal).toHaveCount(0)
  await expect(f.getByLabel('DIB')).toHaveValue('01/03/2024')
  await f.getByLabel('UF').selectOption('SC')
  await f.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText('2 campos salvos.')).toBeVisible()
  expect(est.beneficios[0]).toEqual({ p_caso: 'k9', p: { dib: '2024-03-01', uf: 'SC' } })

  await f.getByRole('button', { name: 'Marcar Procuração assinada' }).click()
  await f.getByLabel('Data do documento').fill('10/11/2026')
  await f.getByRole('button', { name: 'Confirmar' }).click()
  await expect(page.getByText('Item marcado.')).toBeVisible()
  expect(est.gates[0]).toEqual({ p_caso: 'k9', p_item: 'procuracao', p_data: '2026-11-10' })
})

test('relato do cliente: escreve e salva no caso', async ({ page }) => {
  const est = await simularSupabase(page, { etapas, casos, detalhe, camposArea })
  const f = await abrirFicha(page)
  await expect(f.getByText(/Conte aqui, com as palavras do cliente/)).toBeVisible()
  await f.getByRole('button', { name: 'Escrever relato' }).click()
  await f.getByRole('textbox', { name: 'Relato do cliente' }).fill('Foi dispensado sem receber as verbas rescisórias.')
  await f.getByRole('button', { name: 'Salvar relato' }).click()
  await expect(page.getByText('Relato salvo.')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'caso_relato_salvar')!.corpo).toEqual({ p_caso: 'k1', p_relato: 'Foi dispensado sem receber as verbas rescisórias.' })
})

test('andamento: registrar protocolo confere a data e manda número e data', async ({ page }) => {
  const est = await simularSupabase(page, { etapas, casos, detalhe, camposArea })
  const f = await abrirFicha(page)
  await expect(f.getByText('Sem protocolo registrado.')).toBeVisible()
  await f.getByRole('button', { name: 'Registrar protocolo' }).click()
  await f.getByLabel('Número do protocolo').fill('')
  await f.getByRole('button', { name: 'Confirmar' }).click()
  await expect(f.getByRole('alert')).toContainText('número')
  await f.getByLabel('Número do protocolo').fill('ATOrd 0001234')
  await f.getByLabel('Data do protocolo').fill('20/11/2026')
  await f.getByRole('button', { name: 'Confirmar' }).click()
  await expect(page.getByText('Protocolo registrado. O caso foi para Protocolado.')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'caso_protocolar')?.corpo).toEqual({ p_caso: 'k1', p_numero: 'ATOrd 0001234', p_data: '2026-11-20' })
})

test('andamento: exigência cria a tarefa com folga e mostra o prazo interno', async ({ page }) => {
  const est = await simularSupabase(page, { etapas, casos, detalhe, camposArea })
  const f = await abrirFicha(page)
  await f.getByRole('button', { name: 'Registrar exigência' }).click()
  await f.getByLabel('O que foi exigido').fill('Juntar comprovante de endereço atualizado.')
  await f.getByLabel('Prazo fatal').fill('01/12/2099')
  await expect(f.getByText(/Prazo interno previsto: 27\/11\/2099/)).toBeVisible()
  await f.getByRole('button', { name: 'Confirmar' }).click()
  await expect(page.getByText(/Exigência registrada\. Tarefa criada com prazo interno 27\/11\/2026/)).toBeVisible()
  const corpo = est.rpcs.find((x) => x.nome === 'caso_exigencia')?.corpo
  expect(corpo).toMatchObject({ p_caso: 'k1', p_prazo_fatal: '2099-12-01', p_folga: 2 })
})

test('andamento: mudar de via abre o caso novo ligado ao de origem', async ({ page }) => {
  const est = await simularSupabase(page, {
    etapas, casos, detalhe, camposArea,
    areas: [{ area: 'trabalhista', nome: 'Trabalhista', ordem: 10 }, { area: 'civel', nome: 'Cível', ordem: 20 }],
  })
  const f = await abrirFicha(page)
  await f.getByRole('button', { name: 'Mudar de via' }).click()
  await expect(f.getByLabel('Nova via')).toHaveValue('civel')
  await f.getByLabel('Motivo (opcional)').fill('Cobrança de verbas fora da CLT')
  await f.getByRole('button', { name: 'Abrir caso na nova via' }).click()
  await expect(page.getByText('Caso aberto em Cível. O caso de origem continua onde está.')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'caso_mudar_via')?.corpo).toEqual({ p_caso: 'k1', p_via: 'civel', p_motivo: 'Cobrança de verbas fora da CLT' })
})

test('andamento: sem outra via ativa, não oferece mudar de via', async ({ page }) => {
  await simularSupabase(page, { etapas, casos, detalhe, camposArea })
  const f = await abrirFicha(page)
  await expect(f.getByRole('button', { name: 'Registrar exigência' })).toBeVisible()
  await expect(f.getByRole('button', { name: 'Mudar de via' })).toHaveCount(0)
})

test('Fechar contrato: os três passos na ficha e o registro da data no caso (hiadv69)', async ({ page }) => {
  const comCliente = { ...detalhe, caso: { ...detalhe.caso, cliente_id: 'c1' } }
  const estado = await simularSupabase(page, { etapas, casos, detalhe: comCliente, camposArea })
  const f = await abrirFicha(page)
  await f.getByRole('button', { name: 'Fechar contrato' }).click()
  const secao = f.getByRole('region', { name: 'Fechar contrato' })
  await expect(secao.getByText('Gerar o contrato')).toBeVisible()
  await expect(secao.getByText('Lançar o honorário')).toBeVisible()
  await secao.getByRole('button', { name: 'Gerar contrato' }).click()
  await expect(page.getByRole('dialog', { name: 'Gerar contrato' })).toBeVisible()
  await page.getByRole('dialog', { name: 'Gerar contrato' }).getByRole('button', { name: 'Fechar', exact: true }).last().click()
  await secao.getByRole('button', { name: 'Contrato fechado' }).click()
  await expect.poll(() => estado.rpcs.find((x) => x.nome === 'hiadv_caso_contrato_fechar')?.corpo).toMatchObject({ p_caso: 'k1' })
  expect(String(estado.rpcs.find((x) => x.nome === 'hiadv_caso_contrato_fechar')?.corpo.p_data)).toMatch(/^\d{4}-\d{2}-\d{2}$/)
})

test('caso com contrato fechado mostra a data no topo da ficha (hiadv69)', async ({ page }) => {
  const fechado = { ...detalhe, historico: [...detalhe.historico, { evento: 'contrato', de: 'fechado', para: '2026-12-10', detalhe: 'Contrato fechado em 10/12/2026', quem: 'ana@silvaprado.exemplo.br', em: '2026-12-10T15:00:00Z' }] }
  await simularSupabase(page, { etapas, casos, detalhe: fechado, camposArea })
  const f = await abrirFicha(page)
  await expect(f.getByRole('button', { name: 'Contrato fechado em 10/12/2026' })).toBeVisible()
  await expect(f.getByRole('button', { name: 'Fechar contrato' })).toHaveCount(0)
})
