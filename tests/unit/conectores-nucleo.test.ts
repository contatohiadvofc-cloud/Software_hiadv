import { describe, expect, test } from 'vitest'
import {
  buscarDjen, buscarJudit, chamadaIA, contextoSeguro, deduplicar, extrairCnjs, lerCsv, lerOab, limparRespostaIA, mensagemConversa,
  normalizarDjen, normalizarEmail, normalizarEscavador, normalizarJudit, normalizarWebhook, testarEscavador, testarIA, testarJudit,
  textoDaIA, urlBaseSegura, type Busca,
} from '../../supabase/functions/conectores/nucleo'

// Respostas simuladas (dados fictícios). Nenhum teste aqui chama a internet.
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json' } })
const CNJ = '50001234520264047203'
const CNJ_MASC = '5000123-45.2026.4.04.7203'

describe('normalização e deduplicação', () => {
  test('DJEN: campos reais da API pública viram publicação com hash pela id', () => {
    const i = normalizarDjen({ id: 99, numero_processo: CNJ_MASC, data_disponibilizacao: '2026-11-25', tipoComunicacao: 'Intimação', texto: '<p>Prazo de 15 dias</p>', siglaTribunal: 'TRF4' })!
    expect(i).toMatchObject({ fonte: 'djen', hash: 'djen:99', numeroCnj: CNJ, tipo: 'Intimação', texto: 'Prazo de 15 dias', tribunal: 'TRF4' })
  })
  test('item sem data é descartado; repetido sai uma vez', () => {
    expect(normalizarDjen({ id: 1, texto: 'x' })).toBeNull()
    const a = normalizarDjen({ id: 5, numero_processo: CNJ, data_disponibilizacao: '2026-11-25', texto: 'a' })
    expect(deduplicar([a, a, null])).toHaveLength(1)
  })
  test('JUDIT (schema communication) e Escavador', () => {
    expect(normalizarJudit({ communication_id: 'c1', lawsuit_code: CNJ, date_availability: '2026-11-20T10:00:00Z', communication_type: 'Intimação', text: 't', tribunal_acronym: 'TJSC', active: true })?.hash).toBe('judit:c1')
    expect(normalizarJudit({ communication_id: 'c2', active: false, date_availability: '2026-11-20', text: 't' })).toBeNull()
    expect(normalizarEscavador({ numero_cnj: CNJ_MASC, ultima_movimentacao: { id: 7, data: '2026-11-21', tipo: 'Despacho', conteudo: 'Cite-se' } })).toMatchObject({ hash: 'escavador:7', numeroCnj: CNJ })
  })
  test('e-mail encaminhado: um item por CNJ achado no texto', () => {
    const itens = normalizarEmail({ id: 'm1', assunto: 'Intimação eletrônica', texto: `Processo ${CNJ_MASC} e 0001111-22.2025.8.24.0019`, data: '2026-11-26' })
    expect(itens.map((i) => i.numeroCnj)).toEqual([CNJ, '00011112220258240019'])
    expect(normalizarEmail({ texto: 'sem número', data: '2026-11-26' })[0].numeroCnj).toBeNull()
  })
  test('webhook genérico aceita lista e limita a 500', () => {
    const itens = normalizarWebhook({ itens: [{ id: 'a', numero_processo: CNJ, data: '26/11/2026', texto: 'x' }, { id: 'a', numero_processo: CNJ, data: '26/11/2026', texto: 'x' }] })
    expect(itens).toHaveLength(1)
    expect(itens[0].dataHora.slice(0, 10)).toBe('2026-11-26')
  })
  test('CSV com ; aspas e linha ruim', () => {
    const r = lerCsv(`numero_processo;data;tipo;texto\n${CNJ_MASC};25/11/2026;Intimação;"texto; com ponto e vírgula"\n;sem data;;\n`)
    expect(r.itens).toHaveLength(1)
    expect(r.itens[0].texto).toBe('texto; com ponto e vírgula')
    expect(r.erros).toEqual(['Linha 3: data ou texto inválido.'])
    expect(lerCsv('a,b\n1,2').erros[0]).toMatch(/Faltam colunas/)
  })
  test('CNJ e OAB', () => {
    expect(extrairCnjs(`x ${CNJ_MASC} y ${CNJ}`)).toEqual([CNJ])
    expect(lerOab('12.345/SC')).toEqual({ numero: '12345', uf: 'SC' })
    expect(lerOab('OAB/SP 560.808')).toEqual({ numero: '560808', uf: 'SP' })
    expect(lerOab('123')).toBeNull()
  })
})

describe('buscadores com respostas simuladas', () => {
  test('DJEN pagina e manda numeroOab/ufOab/datas', async () => {
    const urls: string[] = []
    const buscar: Busca = async (u) => { urls.push(String(u)); return json({ items: [{ id: 1, numero_processo: CNJ, data_disponibilizacao: '2026-11-25', texto: 'a' }] }) }
    const r = await buscarDjen(buscar, { numero: '12345', uf: 'SC' }, 7, new Date('2026-11-30T12:00:00Z'))
    expect(r).toMatchObject({ falhou: false })
    expect(r.itens).toHaveLength(1)
    expect(urls[0]).toContain('numeroOab=12345'); expect(urls[0]).toContain('ufOab=SC'); expect(urls[0]).toContain('dataDisponibilizacaoInicio=2026-11-23')
  })
  test('DJEN fora do ar marca falha', async () => {
    expect((await buscarDjen(async () => json({}, 503), { numero: '1234', uf: 'SC' })).falhou).toBe(true)
  })
  test('Escavador: token recusado e sem créditos', async () => {
    expect((await testarEscavador(async () => json({}, 401), 't'.repeat(20), '12.345/SC')).mensagem).toMatch(/recusou/)
    expect((await testarEscavador(async () => json({}, 402), 't'.repeat(20), '12.345/SC')).mensagem).toMatch(/créditos/)
    let cab: HeadersInit | undefined
    await testarEscavador(async (_u, i) => { cab = i?.headers; return json({}) }, 'tok-ficticio-123456', '12.345/SC')
    expect(cab).toMatchObject({ Authorization: 'Bearer tok-ficticio-123456' })
  })
  test('JUDIT: fluxo assíncrono pedido → status → respostas', async () => {
    const buscar: Busca = async (u, i) => {
      const s = String(u)
      if (i?.method === 'POST') return json({ request_id: 'r1' })
      if (s.includes('/requests/r1')) return json({ status: 'completed' })
      if (s.includes('/responses')) return json({ page_data: [{ response_data: { communications: [{ communication_id: 'x', lawsuit_code: CNJ, date_availability: '2026-11-20', text: 'oi' }] } }] })
      return json({}, 404)
    }
    const r = await buscarJudit(buscar, 'k'.repeat(20), '12.345/SC', async () => {})
    expect(r.itens.map((x) => x.hash)).toEqual(['judit:x'])
    expect((await testarJudit(async () => json({}, 403), 'k')).ok).toBe(false)
  })
})

describe('IA do escritório', () => {
  test('monta chamada de cada provedor sem expor a chave na URL', () => {
    const a = chamadaIA({ provedor: 'anthropic', chave: 'sk-ant-x' }, 'S', 'M')
    expect(a.url).toBe('https://api.anthropic.com/v1/messages')
    expect(a.init.headers).toMatchObject({ 'x-api-key': 'sk-ant-x' })
    const g = chamadaIA({ provedor: 'gemini', chave: 'g' }, 'S', 'M')
    expect(g.url).not.toContain('key=')
    expect(chamadaIA({ provedor: 'openai', chave: 'o' }, 'S', 'M').url).toBe('https://api.openai.com/v1/chat/completions')
    expect(chamadaIA({ provedor: 'openai_compat', chave: 'o', baseUrl: 'https://api.groq.com/openai/v1/', modelo: 'llama' }, 'S', 'M').url).toBe('https://api.groq.com/openai/v1/chat/completions')
  })
  test('endereço compatível: só https público (sem SSRF)', () => {
    for (const ruim of ['http://api.x.com', 'https://localhost/v1', 'https://127.0.0.1/v1', 'https://10.0.0.5', 'https://192.168.0.1', 'https://169.254.169.254', 'https://abc.supabase.co', 'https://user:pw@api.x.com', 'https://[::1]/'])
      expect(urlBaseSegura(ruim), ruim).toBeNull()
    expect(urlBaseSegura('https://openrouter.ai/api/v1')).toBe('https://openrouter.ai/api/v1')
    expect(() => chamadaIA({ provedor: 'openai_compat', chave: 'o', baseUrl: 'http://x', modelo: 'm' }, 'S', 'M')).toThrow(/https/)
  })
  test('lê a resposta de cada formato e remove código', () => {
    expect(textoDaIA('openai', { choices: [{ message: { content: 'Oi ```js\nrm()\n```' } }], usage: { prompt_tokens: 3, completion_tokens: 4 } })).toEqual({ texto: 'Oi [trecho removido]', entrada: 3, saida: 4 })
    expect(textoDaIA('anthropic', { content: [{ type: 'text', text: 'A' }] }).texto).toBe('A')
    expect(textoDaIA('gemini', { candidates: [{ content: { parts: [{ text: 'G' }] } }] }).texto).toBe('G')
    expect(limparRespostaIA('<script>x</script>ok')).toBe('[trecho removido]ok')
  })
  test('teste da chave usa a lista de modelos e trata recusa', async () => {
    const urls: string[] = []
    expect((await testarIA(async (u) => { urls.push(String(u)); return json({}) }, { provedor: 'gemini', chave: 'g' })).ok).toBe(true)
    expect(urls[0]).toContain('/v1beta/models')
    expect((await testarIA(async () => json({}, 401), { provedor: 'openai', chave: 'o' })).mensagem).toMatch(/recusada/)
  })
  test('contexto: padrão negar (CPF, saúde e chaves desconhecidas não saem)', () => {
    const c = contextoSeguro({ tarefas: [{ titulo: 'Prazo réplica', prazo: '2026-12-01', cpf: '000', cid: 'M54' }], clientes: [{ nome: 'X' }], resumo: { publicacoes_7_dias: 3, segredo: 'x' } })
    expect(c).toEqual({ tarefas: [{ titulo: 'Prazo réplica', prazo: '2026-12-01' }], resumo: { publicacoes_7_dias: 3 } })
    expect(() => mensagemConversa('  ', {})).toThrow()
  })
})

import { assinaturaMetaValida, normalizarWhatsapp } from '../../supabase/functions/conectores/nucleo'
describe('WhatsApp (Cloud API)', () => {
  const corpo = {
    object: 'whatsapp_business_account',
    entry: [{ changes: [{ field: 'messages', value: {
      contacts: [{ wa_id: '5549988776655', profile: { name: 'Joana Exemplo' } }],
      messages: [
        { from: '5549988776655', id: 'wamid.A1', timestamp: '1764600000', type: 'text', text: { body: 'Sofri um acidente de moto' } },
        { from: '5549988776655', id: 'wamid.A2', timestamp: '1764600060', type: 'image', image: { caption: 'meu laudo' } },
        { from: '123', id: 'wamid.X', type: 'text', text: { body: 'número inválido' } },
      ],
      statuses: [{ id: 'wamid.S', status: 'delivered' }],
    } }] }],
  }
  test('lê texto e mídia com legenda; ignora número inválido e status', () => {
    expect(normalizarWhatsapp(corpo)).toEqual([
      { id: 'wamid.A1', telefone: '5549988776655', nome: 'Joana Exemplo', tipo: 'texto', texto: 'Sofri um acidente de moto', quando: '1764600000' },
      { id: 'wamid.A2', telefone: '5549988776655', nome: 'Joana Exemplo', tipo: 'image', texto: '[foto] meu laudo', quando: '1764600060' },
    ])
  })
  test('corpo de outro tipo não gera nada', () => {
    expect(normalizarWhatsapp({ object: 'page', entry: [] })).toEqual([])
    expect(normalizarWhatsapp(null)).toEqual([])
  })
  test('assinatura da Meta', async () => {
    const texto = JSON.stringify(corpo)
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode('segredo-de-teste-123'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    const hex = [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(texto)))].map((x) => x.toString(16).padStart(2, '0')).join('')
    expect(await assinaturaMetaValida('segredo-de-teste-123', texto, `sha256=${hex}`)).toBe(true)
    expect(await assinaturaMetaValida('outro-segredo-qualquer', texto, `sha256=${hex}`)).toBe(false)
    expect(await assinaturaMetaValida('segredo-de-teste-123', texto + ' ', `sha256=${hex}`)).toBe(false)
    expect(await assinaturaMetaValida('segredo-de-teste-123', texto, null)).toBe(false)
  })
})

import { normalizarCaptacao } from '../../supabase/functions/conectores/nucleo'
describe('captação', () => {
  test('formulário do site e nomes em inglês', () => {
    expect(normalizarCaptacao({ nome: 'Joana Exemplo', telefone: '+55 (49) 98877-6655', origem: 'site', mensagem: 'Acidente em 2024' }))
      .toEqual({ nome: 'Joana Exemplo', telefone: '49988776655', origem: 'Site', campanha: null, assunto: 'Acidente em 2024' })
    expect(normalizarCaptacao({ full_name: 'João Teste', phone_number: '49999990000', utm_source: 'Instagram', utm_campaign: 'auxilio-acidente-sc' }))
      .toMatchObject({ origem: 'Instagram', campanha: 'auxilio-acidente-sc' })
  })
  test('Lead Ads da Meta (field_data) vira Anúncio Meta', () => {
    expect(normalizarCaptacao({ campaign_name: 'Campanha SC', field_data: [{ name: 'full_name', values: ['Ana Teste'] }, { name: 'phone_number', values: ['+5549911112222'] }] }))
      .toEqual({ nome: 'Ana Teste', telefone: '49911112222', origem: 'Anúncio Meta', campanha: 'Campanha SC', assunto: null })
  })
  test('sem nome ou telefone válido é recusado', () => {
    expect(normalizarCaptacao({ nome: 'A', telefone: '49999990000' })).toBeNull()
    expect(normalizarCaptacao({ nome: 'Ana', telefone: '123' })).toBeNull()
    expect(normalizarCaptacao('texto')).toBeNull()
  })
})

import { CHATBOT_ABERTURA, CHATBOT_FINAL, CHATBOT_REPASSE, envioWhatsapp, idEnviado, passoChatbot } from '../../supabase/functions/conectores/nucleo'
import { FRASE_ABERTURA, FRASE_FINAL, ROTEIRO_PADRAO } from '../../src/data/chatbot'
describe('chatbot no WhatsApp', () => {
  test('frases fixas iguais às da tela', () => {
    expect(CHATBOT_ABERTURA).toBe(FRASE_ABERTURA)
    expect(CHATBOT_FINAL).toBe(FRASE_FINAL)
  })
  test('conversa completa, passo a passo', () => {
    const rot = ROTEIRO_PADRAO as never
    let s = passoChatbot(rot, { passo: null, respostas: {}, tentativas: 0 }, 'Oi')
    expect(s.enviar).toEqual([CHATBOT_ABERTURA, 'Para começar, qual é o seu nome completo?'])
    s = passoChatbot(rot, s.estado, 'Joana Exemplo')
    expect(s.enviar[0]).toMatch(/^Sobre o que você quer falar\?\n1\. Acidente ou doença/)
    s = passoChatbot(rot, s.estado, 'x')
    expect(s.enviar[0]).toBe('Não entendi. Responda com o número de uma das opções.')
    s = passoChatbot(rot, s.estado, '1')
    s = passoChatbot(rot, s.estado, 'Caí da moto em 2024')
    s = passoChatbot(rot, s.estado, '2')
    expect(s.terminou).toBe(true)
    expect(s.enviar.at(-1)).toBe(CHATBOT_FINAL)
    expect(s.resumo).toBe('Nome: Joana Exemplo\nAssunto: Acidente ou doença\nRelato: Caí da moto em 2024')
  })
  test('três respostas inválidas passam para a equipe', () => {
    const rot = ROTEIRO_PADRAO as never
    let s = passoChatbot(rot, { passo: 'assunto', respostas: {}, tentativas: 0 }, 'a')
    s = passoChatbot(rot, s.estado, 'b')
    s = passoChatbot(rot, s.estado, 'c')
    expect(s.terminou).toBe(true)
    expect(s.enviar).toEqual([CHATBOT_REPASSE])
  })
  test('envio pela Cloud API e leitura do id', () => {
    const c = envioWhatsapp('109876543210', 'tok-xyz', '5549988776655', ' Olá ')
    expect(c.url).toBe('https://graph.facebook.com/v21.0/109876543210/messages')
    expect(JSON.parse(String(c.init.body))).toMatchObject({ to: '5549988776655', type: 'text', text: { body: 'Olá' } })
    expect(() => envioWhatsapp('109876543210', '', '5549988776655', 'x')).toThrow(/token/)
    expect(() => envioWhatsapp('109876543210', 't', '49988776655', 'x')).toThrow(/Telefone/)
    expect(idEnviado({ messages: [{ id: 'wamid.Z' }] })).toBe('wamid.Z')
    expect(idEnviado({})).toBeNull()
  })
})

import { assinarCorpo, mensagemRedatora, numeroProtocolo, REGRAS_REDATORA } from '../../supabase/functions/conectores/nucleo'
describe('Redatora e protocolo', () => {
  test('mensagem leva modelo, dados e teses; sem teses pede [completar]', () => {
    const m = mensagemRedatora({ modelo: { titulo: 'Resposta à acusação', conteudo: 'MERITÍSSIMO JUÍZO {{cliente}} ...' }, cliente: { nome: 'João (fictício)' }, teses: [{ tipo: 'tese', titulo: 'Insignificância', conteudo: 'Bem de pequeno valor.' }] })
    expect(m).toContain('Resposta à acusação'); expect(m).toContain('João (fictício)'); expect(m).toContain('Insignificância')
    expect(mensagemRedatora({ modelo: { conteudo: 'Modelo com texto suficiente aqui.' } })).toContain('[completar: tese]')
    expect(() => mensagemRedatora({ modelo: { conteudo: '' } })).toThrow()
    expect(REGRAS_REDATORA).toContain('Nunca invente')
  })
  test('assinatura do envio confere com a da Meta (mesmo HMAC)', async () => {
    const corpo = '{"evento":"protocolo"}'
    const h = await assinarCorpo('chave-de-teste-123456', corpo)
    expect(h).toMatch(/^[a-f0-9]{64}$/)
    expect(await assinaturaMetaValida('chave-de-teste-123456', corpo, 'sha256=' + h)).toBe(true)
  })
  test('número do protocolo devolvido pela automação', () => {
    expect(numeroProtocolo({ protocolo: '5001234-56.2026.8.24.0019' })).toBe('5001234-56.2026.8.24.0019')
    expect(numeroProtocolo({ numero: 12345 })).toBe('12345')
    expect(numeroProtocolo({ ok: true })).toBeNull()
    expect(numeroProtocolo({ protocolo: '<script>' })).toBeNull()
  })
})

import { normalizarEmail as normalizarEmail2, semHtml as semHtml2, trechosPorProcesso } from '../../supabase/functions/conectores/nucleo'
describe('e-mail com várias publicações', () => {
  const email = [
    'Olá, ESCRITÓRIO. Você tem 2 novas publicações!',
    'Diário da Justiça de Santa Catarina',
    'Processo: 5010453-92.2025.8.24.0019',
    'DESPACHO Homologo o cálculo. Expeça-se RPV.',
    'Diário da Justiça de Santa Catarina',
    'Processo: 5010462-20.2026.8.24.0019',
    'Procedimento Comum Nº 5010462-20.2026.8.24.0019/SC AUTOR : FULANA ADVOGADO(A) : ADV DESPACHO/DECISÃO Determino a produção antecipada de prova pericial.',
  ].join('\n')
  test('cada processo fica só com o próprio trecho', () => {
    const t = trechosPorProcesso(email)
    expect(t.get('50104539220258240019')).toContain('Homologo o cálculo')
    expect(t.get('50104622020268240019')).toContain('prova pericial')
    expect(t.get('50104622020268240019')).not.toContain('Homologo')
    const itens = normalizarEmail2({ assunto: 'Publicações', texto: email, id: 'm1', data: '2026-11-23' })
    const it = itens.find((i) => i.numeroCnj === '50104622020268240019')!
    expect(it.texto).toContain('prova pericial'); expect(it.texto).not.toContain('Homologo')
  })
  test('decodifica acentos do diário', () => {
    expect(semHtml2('Monit&oacute;ria N&ordm; 1 &ndash; dilig&ecirc;ncias')).toBe('Monitória Nº 1 – diligências')
  })
})

import { ordemJuntada, ordenarJuntada, preferenciasProtocolo } from '../../supabase/functions/conectores/nucleo'
describe('juntada do protocolo', () => {
  it('segue a ordem do escritório e deixa o cálculo por último', () => {
    const docs = ['memoria_de_calculo.pdf', 'CNIS.pdf', 'laudo ortopedico.pdf', 'RG e CPF.pdf', 'Processo administrativo.pdf', 'declaracao de pobreza.pdf', 'Procuracao.pdf'].map((nome) => ({ nome }))
    expect(ordenarJuntada(docs).map((d) => d.nome)).toEqual(['Procuracao.pdf', 'declaracao de pobreza.pdf', 'RG e CPF.pdf', 'Processo administrativo.pdf', 'CNIS.pdf', 'laudo ortopedico.pdf', 'memoria_de_calculo.pdf'])
    expect(ordemJuntada('qualquer.pdf')).toBe(6)
  })
  it('preferências padrão do escritório', () => {
    expect(preferenciasProtocolo({})).toEqual({ audiencia_conciliacao: false, juizo_100_digital: true, tramitacao_agil: false })
    expect(preferenciasProtocolo({ conciliacao: 'sim' }).audiencia_conciliacao).toBe(true)
  })
})
