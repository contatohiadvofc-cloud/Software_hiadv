import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

const integracoes = [
  { servico: 'claude', ativo: false, modo: null, limite_mensal: null, tem_chave: false, chave_final: null, configurado_em: null },
  { servico: 'zapsign', ativo: false, modo: 'um_clique', limite_mensal: null, tem_chave: false, chave_final: null, configurado_em: null },
  { servico: 'google_drive', ativo: false, modo: null, limite_mensal: null, tem_chave: false, chave_final: null, configurado_em: null },
]
const agentes = [{ agente: 'redatora', nome: 'Redatora', descricao: 'Escreve a minuta.', areas: null, precisa: ['claude', 'relato', 'modelo'], usa_modelo: true, ativo: false, etapas: [], modelo_id: null, modelo_titulo: null }]

async function abrir(page: import('@playwright/test').Page) {
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/configuracoes#agentes')
}

test('integrações: chave vai ao servidor e só o final aparece; ativar exige chave', async ({ page }) => {
  const est = await simularSupabase(page, { integracoes, agentes })
  await entrar(page); await expect(page).toHaveURL(/\/seu-dia$/); await page.goto('/integracoes')
  await page.getByRole('button', { name: /^Claude/ }).click()
  const claude = page.locator('.integracao', { hasText: 'IA própria do escritório (Claude)' })
  await expect(claude.getByRole('button', { name: 'Ativar' })).toBeDisabled()
  await claude.getByRole('button', { name: 'Cadastrar chave' }).click()
  const d = page.getByRole('dialog', { name: /Chave: IA própria/ })
  await expect(d.getByLabel(/Chave da API Anthropic/)).toHaveAttribute('type', 'password')
  await d.getByLabel(/Chave da API Anthropic/).fill('sk-ant-FICTICIA-0000000000WXYZ')
  await d.getByRole('button', { name: 'Salvar chave' }).click()
  await expect(page.getByText('Chave cadastrada (final WXYZ).')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'integracao_chave_salvar')!.corpo).toEqual({ p_servico: 'claude', p_chave: 'sk-ant-FICTICIA-0000000000WXYZ' })
  await expect(page.getByText('sk-ant-FICTICIA-0000000000WXYZ')).toHaveCount(0)
})

test('agentes: recusa do servidor aparece; quem não é gestor não entra', async ({ page }) => {
  await simularSupabase(page, { integracoes, agentes, etapas: [{ status: 'fazendo inicial', ordem: 3, final: false, pede_motivo: false }], recusarAgente: 'Ative a Claude em Integrações antes de ligar este agente.' })
  await abrir(page)
  const r = page.locator('.agente', { hasText: 'Redatora' })
  await expect(r.getByText(/Para ligar: Conectar a IA própria em Integrações · Escolher o modelo da Biblioteca/)).toBeVisible()
  await r.getByRole('button', { name: 'Configurar Redatora', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Configurar: Redatora' })
  await d.getByLabel('Fazendo inicial').check()
  await d.getByRole('button', { name: 'Salvar e ligar' }).click()
  await expect(d.getByText('Ative a Claude em Integrações antes de ligar este agente.')).toBeVisible()
})

test('colaborador vê só o próprio aparelho, não as configurações do escritório', async ({ page }) => {
  await simularSupabase(page, { papel: 'colaborador', integracoes, agentes })
  await abrir(page)
  await expect(page.getByText('As configurações do escritório ficam com o Gestor.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Integrações' })).toHaveCount(0)
})

test('agente sem IA: liga só com a etapa e manda a ordem e os dias do acompanhamento', async ({ page }) => {
  const est = await simularSupabase(page, {
    integracoes,
    agentes: [{ agente: 'acompanhamento', nome: 'Acompanhamento', descricao: 'Agenda retorno.', areas: null, precisa: [], usa_modelo: false, sem_custo: true, ativo: false, etapas: [], modelo_id: null, modelo_titulo: null, parametros: {} }],
    etapas: [{ status: 'protocolado', ordem: 5, final: false, pede_motivo: false }],
  })
  await abrir(page)
  const r = page.locator('.agente', { hasText: 'Acompanhamento' })
  await expect(r.getByText('Sem IA', { exact: true })).toBeVisible()
  await expect(r.getByText('Para ligar: Escolher em quais etapas entra')).toBeVisible()
  await r.getByRole('button', { name: 'Configurar Acompanhamento', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Configurar: Acompanhamento' })
  await d.getByLabel('Protocolado').check()
  await d.getByLabel('Ordem na etapa').fill('2')
  await d.getByLabel('Retorno em quantos dias úteis').fill('7')
  await d.getByRole('button', { name: 'Salvar e ligar' }).click()
  await expect(page.getByText('Acompanhamento: ligado.')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'agente_configurar')!.corpo).toEqual({ p_agente: 'acompanhamento', p_ativo: true, p_etapas: ['protocolado'], p_modelo: null, p_parametros: { modo: 'basico', ordem: 2, dias: 7 } })
})

test('Júnior: Triagem em modo básico, etapa cheia pelo limite e mensagem da etapa', async ({ page }) => {
  const base = { areas: null, usa_modelo: false, modelo_id: null, modelo_titulo: null, ordem: 0 }
  const est = await simularSupabase(page, {
    integracoes, limiteAgentes: 1,
    agentes: [
      { ...base, agente: 'acompanhamento', nome: 'Acompanhamento', descricao: 'Agenda retorno.', precisa: [], sem_custo: true, modo_basico: true, ativo: true, etapas: ['protocolado'], parametros: { modo: 'basico', dias: 5 }, ordem: 1 },
      { ...base, agente: 'triagem', nome: 'Triagem', descricao: 'Quadro tem/falta.', precisa: ['claude'], sem_custo: false, modo_basico: true, ativo: false, etapas: [], parametros: {},
        bloqueio_basico: null, bloqueio_completo: 'O modo completo usa a IA própria do escritório, disponível a partir do plano Pleno.' },
    ],
    etapas: [{ status: 'protocolado', ordem: 5, final: false, pede_motivo: false }, { status: 'documentacao', ordem: 2, final: false, pede_motivo: false }],
  })
  await abrir(page)
  const r = page.locator('.agente', { hasText: 'Quadro tem/falta.' })
  await r.getByRole('button', { name: 'Configurar Triagem', exact: true }).click()
  const d = page.getByRole('dialog', { name: 'Configurar: Triagem' })
  await expect(d.getByLabel('Modo completo, com a IA própria')).toBeDisabled()
  await expect(d.getByText(/disponível a partir do plano Pleno/)).toBeVisible()
  await expect(d.getByText('Seu plano permite 1 agente por etapa.')).toBeVisible()
  await expect(d.getByRole('checkbox', { name: /Protocolado/ })).toBeDisabled()
  await d.getByRole('checkbox', { name: /Documenta/ }).check()
  await d.getByRole('button', { name: 'Salvar e ligar' }).click()
  await expect(page.getByText('Triagem: ligado.')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'agente_configurar')!.corpo).toMatchObject({ p_agente: 'triagem', p_etapas: ['documentacao'], p_parametros: { modo: 'basico', ordem: 1 } })

  await page.getByRole('heading', { name: 'Mensagens por etapa' }).scrollIntoViewIfNeeded()
  await page.getByLabel('Etapa', { exact: true }).selectOption('documentacao')
  await page.getByLabel('Mensagem', { exact: true }).fill('Olá, {{cliente}}! Recebemos seus documentos.')
  await page.getByRole('button', { name: 'Salvar mensagem' }).click()
  await expect.poll(() => est.rpcs.find((x) => x.nome === 'hiadv_mensagem_etapa_salvar')?.corpo).toEqual({ p_etapa: 'documentacao', p_texto: 'Olá, {{cliente}}! Recebemos seus documentos.' })
})

test('integrações: catálogo filtra e mostra quem responde pela captura', async ({ page }) => {
  await simularSupabase(page, { integracoes, agentes })
  await entrar(page); await expect(page).toHaveURL(/\/seu-dia$/); await page.goto('/integracoes')
  await expect(page.getByRole('note')).toContainText('responde pela captura')
  await page.getByRole('button', { name: 'Intimações, prazos e processos' }).click()
  await expect(page.locator('.conector')).toHaveCount(7)
  await page.getByRole('button', { name: /^Escavador/ }).click()
  const d = page.getByRole('dialog', { name: 'Escavador' })
  await expect(d.getByText('Não testado com conta real')).toBeVisible()
  await expect(d.getByText(/A captura é do Escavador/)).toBeVisible()
})

test('conectores: ADM salva chave (vai ao cofre, só o final volta), testa, liga e desconecta', async ({ page }) => {
  const est = await simularSupabase(page, { integracoes, agentes, conectores: [] })
  await entrar(page); await expect(page).toHaveURL(/\/seu-dia$/); await page.goto('/integracoes')
  await page.getByRole('button', { name: /^Google Gemini/ }).click()
  const d = page.getByRole('dialog', { name: 'Google Gemini' })
  await expect(d.getByRole('textbox', { name: 'Chave da API' })).toHaveAttribute('type', 'password')
  await d.getByRole('button', { name: 'Salvar' }).click()
  await expect(d.getByText('Preencha: Chave da API.')).toBeVisible()
  await d.getByRole('textbox', { name: 'Chave da API' }).fill('AIza-FICTICIA-000000000WXYZ')
  await d.getByRole('button', { name: 'Salvar' }).click()
  await expect(d.getByText(/final WXYZ/).first()).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'conector_salvar')!.corpo).toEqual({ p_conector: 'ia_gemini', p_config: { modelo: '' }, p_segredo: 'AIza-FICTICIA-000000000WXYZ' })
  await expect(d.getByRole('textbox', { name: 'Chave da API' })).toHaveValue('')
  await d.getByRole('button', { name: 'Testar' }).click()
  await expect(d.getByText('A chave foi recusada pelo provedor.')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'fn:conectores')!.corpo).toEqual({ acao: 'testar', conector: 'ia_gemini' })
  await d.getByRole('button', { name: 'Ligar' }).click()
  await expect(d.getByRole('button', { name: 'Desligar' })).toBeVisible()
  await d.getByRole('button', { name: 'Desconectar' }).click()
  await d.getByRole('button', { name: 'Desconectar' }).click()
  await expect(d.getByText(/apagada do cofre/)).toBeVisible()
  expect(est.rpcs.some((x) => x.nome === 'conector_remover')).toBe(true)
})

test('conectores: WhatsApp oficial pede o App Secret, gera endereço com token de verificação e liga', async ({ page }) => {
  const est = await simularSupabase(page, { integracoes, agentes, conectores: [] })
  await entrar(page); await expect(page).toHaveURL(/\/seu-dia$/); await page.goto('/integracoes')
  await page.getByRole('button', { name: 'Atendimento e captação' }).click()
  await page.getByRole('button', { name: /^WhatsApp oficial/ }).click()
  const d = page.getByRole('dialog', { name: 'WhatsApp oficial (API da Meta)' })
  await expect(d.getByRole('textbox', { name: 'Chave secreta do app (App Secret)' })).toHaveAttribute('type', 'password')
  await d.getByRole('textbox', { name: 'ID do número de telefone' }).fill('abc')
  await d.getByRole('textbox', { name: 'Chave secreta do app (App Secret)' }).fill('0123456789abcdef0123')
  await d.getByRole('textbox', { name: 'Token de acesso permanente' }).fill('EAAtokenficticio0123456789')
  await d.getByRole('button', { name: 'Salvar' }).click()
  await expect(d.getByText('ID do número de telefone: formato inválido.')).toBeVisible()
  await d.getByRole('textbox', { name: 'ID do número de telefone' }).fill('109876543210')
  await d.getByRole('button', { name: 'Salvar' }).click()
  await expect.poll(() => est.rpcs.find((x) => x.nome === 'conector_salvar')?.corpo).toMatchObject({ p_conector: 'whatsapp', p_config: { phone_number_id: '109876543210' } })
  expect(JSON.parse(String(est.rpcs.find((x) => x.nome === 'conector_salvar')!.corpo.p_segredo))).toEqual({ chave: '0123456789abcdef0123', token: 'EAAtokenficticio0123456789' })
  await d.getByRole('button', { name: 'Gerar endereço' }).click()
  await expect(d.getByText('Token de verificação:')).toBeVisible()
  await expect(d.locator('code', { hasText: /^f{48}$/ })).toBeVisible()
})

test('conectores: webhook mostra o endereço uma vez', async ({ page }) => {
  await simularSupabase(page, { integracoes, agentes, conectores: [] })
  await entrar(page); await expect(page).toHaveURL(/\/seu-dia$/); await page.goto('/integracoes')
  await page.getByRole('button', { name: /^Webhook/ }).click()
  const d = page.getByRole('dialog', { name: /Webhook/ })
  await d.getByRole('button', { name: 'Gerar endereço' }).click()
  await expect(d.getByText(/functions\/v1\/conectores\?w=f{48}/)).toBeVisible()
})

test('conectores: colaborador vê o catálogo mas não conecta', async ({ page }) => {
  await simularSupabase(page, { papel: 'colaborador', integracoes, agentes, conectores: [] })
  await entrar(page); await expect(page).toHaveURL(/\/seu-dia$/); await page.goto('/integracoes')
  await page.getByRole('button', { name: /^OpenAI/ }).click()
  const d = page.getByRole('dialog', { name: /OpenAI/ })
  await expect(d.getByText('Só o ADM do escritório conecta ferramentas.')).toBeVisible()
  await expect(d.getByRole('textbox', { name: 'Chave da API' })).toHaveCount(0)
})

test('chatbot: edita o roteiro, mostra o erro de promessa, testa a conversa e salva', async ({ page }) => {
  const est = await simularSupabase(page, { integracoes, agentes, chatbot: null })
  await abrir(page)
  await page.getByRole('heading', { name: 'Chatbot de primeiro atendimento' }).scrollIntoViewIfNeeded()
  const pergunta = page.getByRole('textbox', { name: 'Pergunta' }).first()
  await pergunta.fill('Seu benefício é garantido! Qual é o seu nome?')
  await expect(page.getByText('"nome": tire a promessa de resultado.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Salvar roteiro' })).toBeDisabled()
  await pergunta.fill('Qual é o seu nome completo?')
  const resp = page.getByRole('textbox', { name: 'Sua resposta de teste' })
  for (const t of ['Joana Exemplo', '1', 'Caí da moto em 2024', '2']) { await resp.fill(t); await page.getByRole('button', { name: 'Responder' }).click() }
  await expect(page.getByText('Resumo para o responsável')).toBeVisible()
  await expect(page.getByText(/Relato: Caí da moto em 2024/)).toBeVisible()
  await page.getByRole('button', { name: 'Salvar roteiro' }).click()
  await expect(page.getByText('Roteiro salvo.')).toBeVisible()
  expect((est.rpcs.find((x) => x.nome === 'hiadv_chatbot_salvar')!.corpo.p_roteiro as { passos: Array<{ pergunta: string }> }).passos[0].pergunta).toBe('Qual é o seu nome completo?')
  await page.getByRole('button', { name: 'Ligar no WhatsApp' }).click()
  await expect(page.getByText('Chatbot ligado no WhatsApp.')).toBeVisible()
  await expect.poll(() => est.rpcs.find((x) => x.nome === 'hiadv_chatbot_ativar')?.corpo).toEqual({ p_ativo: true })
  await expect(page.getByRole('button', { name: 'Desligar no WhatsApp' })).toBeVisible()
})

test('workflows de tarefas: lista os modelos e cria um novo com prazo antes da referência (hiadv62)', async ({ page }) => {
  const tiposTarefa = [{ id: 'tt1', nome: 'Conferir', prazo_dias: 1, ativo: true, ordem: 10 }]
  const sequencias = [{ id: 'sq1', nome: 'Perícia', referencia: 'Data da perícia', ativo: true, ordem: 10, passos: [{ tipo_id: 'tt1', titulo: null, dias: -5, prioridade: 'alta' }] }]
  const est = await simularSupabase(page, { tiposTarefa, sequencias })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/configuracoes#workflows')
  const bloco = page.locator('#workflows')
  await expect(bloco.getByText('1 tarefa · a partir de: data da perícia')).toBeVisible()
  await bloco.getByRole('button', { name: 'Novo workflow' }).click()
  const form = bloco.getByRole('form', { name: 'Editar workflow' })
  await form.getByLabel('Nome do workflow').fill('Audiência')
  await form.getByLabel('Contar a partir de').fill('Data da audiência')
  await form.getByRole('button', { name: 'Criar workflow' }).click()
  await expect(form.getByText('Tarefa 1: escolha o tipo ou escreva o que fazer.')).toBeVisible()
  await form.getByLabel('O que fazer').fill('Orientar as testemunhas')
  await form.getByLabel('Quando').selectOption('antes')
  await form.getByLabel('Prazo (dias)').fill('3')
  await form.getByLabel('Prioridade').selectOption('alta')
  await form.getByRole('button', { name: 'Criar workflow' }).click()
  await expect(page.getByText('Workflow criado.')).toBeVisible()
  expect(est.rpcs.find((x) => x.nome === 'tarefa_sequencia_salvar')?.corpo).toEqual({ p: { id: null, nome: 'Audiência', referencia: 'Data da audiência', ativo: true,
    passos: [{ tipo_id: null, titulo: 'Orientar as testemunhas', dias: -3, prioridade: 'alta', responsavel: null, detalhe: null }] } })
})

test('conectores: Asaas do escritório pede chave $aact_ e ambiente, e gera endereço com token de autenticação', async ({ page }) => {
  const est = await simularSupabase(page, { integracoes, agentes, conectores: [] })
  await entrar(page); await expect(page).toHaveURL(/\/seu-dia$/); await page.goto('/integracoes')
  await page.getByRole('button', { name: 'Financeiro', exact: true }).click()
  await page.getByRole('button', { name: /^Asaas/ }).click()
  const d = page.getByRole('dialog', { name: 'Asaas' })
  await d.getByRole('textbox', { name: 'Chave da API do Asaas' }).fill('chave-errada-0123456789')
  await d.getByRole('textbox', { name: 'Ambiente' }).fill('sandbox')
  await d.getByRole('button', { name: 'Salvar' }).click()
  await expect(d.getByText('Chave da API do Asaas: formato inválido.')).toBeVisible()
  await d.getByRole('textbox', { name: 'Chave da API do Asaas' }).fill('$aact_ficticia0123456789')
  await d.getByRole('button', { name: 'Salvar' }).click()
  await expect.poll(() => est.rpcs.find((x) => x.nome === 'conector_salvar')?.corpo).toEqual({ p_conector: 'asaas', p_config: { ambiente: 'sandbox', nfse_servico_id: '', nfse_servico_codigo: '', nfse_servico_nome: '', nfse_iss: '', nfse_descricao: '', nfse_nbs: '' }, p_segredo: '$aact_ficticia0123456789' })
  await d.getByRole('button', { name: 'Gerar endereço' }).click()
  await expect(d.getByText('Token de autenticação:')).toBeVisible()
})
