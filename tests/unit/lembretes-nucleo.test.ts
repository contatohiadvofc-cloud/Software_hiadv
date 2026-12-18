import { describe, expect, test } from 'vitest'
import { canalDoNumero, ehIdDeCanal, envioConversapp, envioModelo, erroDaMeta, erroDoConversapp, lerModelosConversapp, listaModelosConversapp, limparParametro, MODELO_LEMBRETE, PARAMETROS, telefoneComDdi, type Pendente } from '../../supabase/functions/lembretes/nucleo'
import { TEXTO_MODELO } from '../../src/data/lembretes'

// Dados fictícios. Nenhum teste chama a internet.
const p: Pendente = {
  escritorio_id: 'e1', cliente_id: 'c1', origem: 'pericia', ref: 'r1', data_hora: '2026-12-19T17:30:00Z', marco: '1d',
  telefone: '49999990000', nome: 'Rita', tipo: 'perícia', quando: 'amanhã', dia: '19/12/2026', hora: '14:30',
  local: 'Agência do INSS de Joaçaba,\nRua Getúlio Vargas, 100', escritorio: 'Silva & Prado Advocacia', modelo: 'lembrete_compromisso', idioma: 'pt_BR',
  provedor: 'meta', canal: null,
}

describe('lembretes pelo WhatsApp: modelo aprovado da Meta', () => {
  test('manda type=template com os parâmetros nomeados, nunca texto livre', () => {
    const ch = envioModelo('123456789', 'tok', p)
    expect(ch.url).toBe('https://graph.facebook.com/v21.0/123456789/messages')
    const corpo = JSON.parse(String(ch.init.body))
    expect(corpo).toMatchObject({ messaging_product: 'whatsapp', to: '5549999990000', type: 'template', template: { name: 'lembrete_compromisso', language: { code: 'pt_BR' } } })
    expect(corpo.text).toBeUndefined()
    const params = corpo.template.components[0].parameters
    expect(params.map((x: { parameter_name: string }) => x.parameter_name)).toEqual([...PARAMETROS])
    expect(params.find((x: { parameter_name: string }) => x.parameter_name === 'local').text).toBe('Agência do INSS de Joaçaba, Rua Getúlio Vargas, 100')
  })
  test('cada parâmetro do envio está no texto do modelo, e o texto da tela é o mesmo', () => {
    const texto = MODELO_LEMBRETE.components[0].text
    for (const n of PARAMETROS) expect(texto).toContain(`{{${n}}}`)
    expect(TEXTO_MODELO).toBe(texto)
    expect(MODELO_LEMBRETE.category).toBe('utility')
  })
  test('recusa telefone, número e modelo inválidos', () => {
    expect(() => envioModelo('123456789', 'tok', { ...p, telefone: '1234' })).toThrow(/Telefone/)
    expect(() => envioModelo('abc', 'tok', p)).toThrow(/ID do número/)
    expect(() => envioModelo('123456789', 'tok', { ...p, modelo: 'Texto livre' })).toThrow(/modelo/)
    expect(() => envioModelo('123456789', '', p)).toThrow(/token/)
  })
  test('telefone ganha o 55; parâmetro vazio vira "-"', () => {
    expect(telefoneComDdi('(49) 3555-0000')).toBe('554935550000')
    expect(telefoneComDdi('+55 49 99999-0000')).toBe('5549999990000')
    expect(limparParametro('   ')).toBe('-')
    expect(limparParametro('a\t\tb    c')).toBe('a b c')
  })
  test('erro da Meta em poucas palavras', () => {
    expect(erroDaMeta({ error: { code: 132001 } }, 400)).toMatch(/não aprovado/)
    expect(erroDaMeta(null, 500)).toBe('A Meta recusou (500).')
  })
})

describe('lembretes pelo Conversapp (WTS Chat)', () => {
  const canal = 'bdfc75a9-0000-0000-0000-000000000000'
  test('acha o id do modelo pelo nome, página a página', () => {
    expect(listaModelosConversapp('chave-ficticia-123456', canal, 2).url).toBe(`https://api.wts.chat/chat/v1/template?ChannelId=${canal}&pageNumber=2`)
    expect(lerModelosConversapp({ items: [{ id: 't1', name: 'outro' }, { id: 't2', name: 'lembrete_compromisso' }], hasMorePages: false }, 'lembrete_compromisso')).toEqual({ id: 't2', mais: false })
    expect(lerModelosConversapp({ items: [], hasMorePages: true }, 'lembrete_compromisso')).toEqual({ id: null, mais: true })
  })
  test('manda o modelo (templateId + parâmetros), do canal do escritório, sem robô e sem texto livre', () => {
    const ch = envioConversapp('chave-ficticia-123456', canal, 't2', { ...p, provedor: 'conversapp', canal })
    expect(ch.url).toBe('https://api.wts.chat/chat/v1/message/send')
    expect((ch.init.headers as Record<string, string>).Authorization).toBe('Bearer chave-ficticia-123456')
    const corpo = JSON.parse(String(ch.init.body))
    expect(corpo).toMatchObject({ from: canal, to: '+5549999990000', body: { templateId: 't2' }, options: { enableBot: false } })
    expect(corpo.body.text).toBeUndefined()
    expect(Object.keys(corpo.body.parameters)).toEqual([...PARAMETROS])
    expect(corpo.body.parameters.local).toBe('Agência do INSS de Joaçaba, Rua Getúlio Vargas, 100')
  })
  test('o escritório informa o número: acha o id do canal na conta', () => {
    expect(ehIdDeCanal(canal)).toBe(true)
    expect(ehIdDeCanal('+5549988170000')).toBe(false)
    const canais = [{ id: 'c-insta', identity: { humanId: 'lanhi', platform: 'Instagram' } }, { id: 'c-whats', identity: { humanId: '(49) 98817-0000', platform: 'WhatsApp' } }]
    expect(canalDoNumero(canais, '+55 49 98817-0000')).toBe('c-whats')
    expect(canalDoNumero({ items: canais }, '4998817-0000')).toBe('c-whats')
    expect(canalDoNumero(canais, '(49) 3555-6767')).toBeNull()
  })
  test('recusa sem modelo, canal inválido ou sem chave; erro curto', () => {
    expect(() => envioConversapp('chave-ficticia-123456', canal, '', p)).toThrow(/Modelo/)
    expect(() => envioConversapp('chave-ficticia-123456', 'x y', 't2', p)).toThrow(/Canal/)
    expect(() => envioConversapp('', canal, 't2', p)).toThrow(/chave/)
    expect(erroDoConversapp(null, 401)).toMatch(/chave/)
    expect(erroDoConversapp({ text: 'Contato inválido' }, 400)).toBe('O Conversapp recusou (400): Contato inválido.')
  })
})
