import { describe, expect, test } from 'vitest'
import { envioModelo, erroDaMeta, limparParametro, MODELO_LEMBRETE, PARAMETROS, telefoneComDdi, type Pendente } from '../../supabase/functions/lembretes/nucleo'
import { TEXTO_MODELO } from '../../src/data/lembretes'

// Dados fictícios. Nenhum teste chama a internet.
const p: Pendente = {
  escritorio_id: 'e1', cliente_id: 'c1', origem: 'pericia', ref: 'r1', data_hora: '2026-12-19T17:30:00Z', marco: '1d',
  telefone: '49999990000', nome: 'Rita', tipo: 'perícia', quando: 'amanhã', dia: '19/12/2026', hora: '14:30',
  local: 'Agência do INSS de Joaçaba,\nRua Getúlio Vargas, 100', escritorio: 'Silva & Prado Advocacia', modelo: 'lembrete_compromisso', idioma: 'pt_BR',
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
