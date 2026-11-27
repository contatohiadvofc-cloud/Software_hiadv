import { linkWhatsapp, telefoneTela, termoBusca } from '../../src/data/clientes'

describe('clientes', () => {
  it('termo de busca sem curingas', () => expect(termoBusca(' Ana%, (Silva)_ ')).toBe('Ana Silva'))
  it('telefone formatado', () => {
    expect(telefoneTela('49999112233')).toBe('(49) 99911-2233')
    expect(telefoneTela('+55 49 3555-1234')).toBe('(49) 3555-1234')
  })
  it('link de WhatsApp com DDI', () => {
    expect(linkWhatsapp('(49) 99911-2233')).toBe('https://wa.me/5549999112233')
    expect(linkWhatsapp('123')).toBeNull()
  })
})

import { inicialDoNome, nomeLimpo, separarCodigoNome } from '../../src/data/clientes'

describe('separarCodigoNome (códigos fictícios)', () => {
  it('tira o código do começo', () => {
    expect(separarCodigoNome('02739 MARIA SOUZA FICTICIA')).toEqual({ codigo: '02739', nome: 'MARIA SOUZA FICTICIA' })
    expect(separarCodigoNome('02739 - Maria Souza')).toEqual({ codigo: '02739', nome: 'Maria Souza' })
    expect(separarCodigoNome('  1234.  João  Teste ')).toEqual({ codigo: '1234', nome: 'João Teste' })
    expect(separarCodigoNome('Nº 00815 Ana Teste')).toEqual({ codigo: '00815', nome: 'Ana Teste' })
  })
  it('tira o código do fim', () => {
    expect(separarCodigoNome('Maria Souza (02739)')).toEqual({ codigo: '02739', nome: 'Maria Souza' })
    expect(separarCodigoNome('Maria Souza - 02739')).toEqual({ codigo: '02739', nome: 'Maria Souza' })
  })
  it('não mexe em nome sem código nem em nome que começa com número curto', () => {
    expect(separarCodigoNome('Maria Souza')).toEqual({ codigo: null, nome: 'Maria Souza' })
    expect(separarCodigoNome('3M do Brasil')).toEqual({ codigo: null, nome: '3M do Brasil' })
    expect(separarCodigoNome('2 Irmãos Ltda')).toEqual({ codigo: null, nome: '2 Irmãos Ltda' })
    expect(separarCodigoNome('02739')).toEqual({ codigo: null, nome: '02739' })
  })
  it('aceita vazio', () => {
    expect(separarCodigoNome(null)).toEqual({ codigo: null, nome: '' })
    expect(nomeLimpo(undefined)).toBe('')
  })
  it('inicial nunca é dígito do código', () => {
    expect(inicialDoNome('02739 maria souza')).toBe('M')
    expect(inicialDoNome('Bruno')).toBe('B')
  })
})

import { casaBuscaCliente, rotuloPasta } from '../../src/data/clientes'
import { mensagemPortal } from '../../src/data/portal'

describe('busca de cliente por nome e por código (dados fictícios)', () => {
  it('acha pelo nome, sem acento e sem diferenciar maiúscula', () => {
    expect(casaBuscaCliente('02739 JOÃO TESTE DA SILVA', 'joao silva')).toBe(true)
    expect(casaBuscaCliente('02739 - Maria Souza', 'souza')).toBe(true)
    expect(casaBuscaCliente('Maria Souza', 'pedro')).toBe(false)
  })
  it('acha pelo código, colado no nome salvo ou no fim', () => {
    expect(casaBuscaCliente('02739 Maria Souza', '02739')).toBe(true)
    expect(casaBuscaCliente('Maria Souza (02739)', '2739')).toBe(true)
    expect(casaBuscaCliente('Maria Souza (02739)', '99999')).toBe(false)
  })
  it('nome e código juntos', () => {
    expect(casaBuscaCliente('02739 - Maria Souza', '02739 maria')).toBe(true)
    expect(casaBuscaCliente('02739 - Maria Souza', '00001 maria')).toBe(false)
  })
  it('termo vazio casa com tudo', () => expect(casaBuscaCliente('Qualquer', '  ')).toBe(true))
  it('selo da pasta só quando há código', () => {
    expect(rotuloPasta('02739 Maria Souza')).toBe('Pasta 02739')
    expect(rotuloPasta('Maria Souza')).toBeNull()
    expect(rotuloPasta(null)).toBeNull()
  })
  it('a saudação do portal não usa o código como primeiro nome', () => {
    expect(mensagemPortal('02739 Maria Souza', 'Escritório Exemplo', 'https://exemplo.test/mp/x')).toMatch(/^Olá, Maria!/)
  })
})
