import { describe, expect, it } from 'vitest'
import { corValida, estaSilenciada, ordenarConversas, silencioTela, validarContato, validarDadosGrupo, LIMITE_DESC_GRUPO, LIMITE_NOME_GRUPO } from '../../src/data/conversas'

describe('validarDadosGrupo', () => {
  it('exige nome e respeita limites', () => {
    expect(validarDadosGrupo('   ', '')).toMatch(/nome/i)
    expect(validarDadosGrupo('A', '')).toMatch(/entre 2 e 80/)
    expect(validarDadosGrupo('x'.repeat(LIMITE_NOME_GRUPO + 1), '')).toMatch(/entre 2 e 80/)
    expect(validarDadosGrupo('Previdenciário', 'y'.repeat(LIMITE_DESC_GRUPO + 1))).toMatch(/descrição/i)
    expect(validarDadosGrupo(' Previdenciário ', 'Casos da equipe')).toBeNull()
  })
})

describe('validarContato', () => {
  it('apelido, telefone, e-mail e observação', () => {
    expect(validarContato({ nome: ' ' }, false)).toMatch(/nome/i)
    expect(validarContato({ nome: 'Júlia' }, false)).toBeNull()
    expect(validarContato({ nome: 'Perito' }, true)).toMatch(/número/i)
    expect(validarContato({ nome: 'Perito', telefone: '(49) 99999-0000' }, true)).toBeNull()
    expect(validarContato({ nome: 'Júlia', telefone: '123' }, false)).toMatch(/número/i)
    expect(validarContato({ nome: 'Júlia', emailContato: 'sem-arroba' }, false)).toMatch(/e-mail/i)
    expect(validarContato({ nome: 'Júlia', emailContato: 'julia@exemplo.br' }, false)).toBeNull()
    expect(validarContato({ nome: 'Júlia', obs: 'o'.repeat(201) }, false)).toMatch(/observação/i)
    expect(validarContato({ nome: 'n'.repeat(61) }, false)).toMatch(/nome/i)
  })
})

describe('silenciar e fixar', () => {
  const agora = new Date('2026-11-27T12:00:00-03:00')
  it('estaSilenciada', () => {
    expect(estaSilenciada(null)).toBe(false)
    expect(estaSilenciada('sempre')).toBe(true)
    expect(estaSilenciada('infinity')).toBe(true)
    expect(estaSilenciada('2026-11-27T20:00:00-03:00', agora.getTime())).toBe(true)
    expect(estaSilenciada('2026-11-27T08:00:00-03:00', agora.getTime())).toBe(false)
  })
  it('silencioTela', () => {
    expect(silencioTela(null, agora)).toBe('Notificações ligadas')
    expect(silencioTela('sempre', agora)).toBe('Silenciada sempre')
    expect(silencioTela('2026-11-27T20:00:00-03:00', agora)).toBe('Silenciada até hoje às 20:00')
  })
  it('ordenarConversas põe fixadas primeiro', () => {
    const l = [
      { id: 'a', ultimaEm: '2026-11-27T10:00:00Z', fixadaEm: null },
      { id: 'b', ultimaEm: '2026-11-26T10:00:00Z', fixadaEm: '2026-11-20T00:00:00Z' },
      { id: 'c', ultimaEm: '2026-11-25T10:00:00Z', fixadaEm: '2026-11-21T00:00:00Z' },
      { id: 'd', ultimaEm: '2026-11-27T11:00:00Z' },
    ]
    expect(ordenarConversas(l).map((x) => x.id)).toEqual(['c', 'b', 'd', 'a'])
  })
  it('corValida', () => { expect(corValida('#2563eb')).toBe(true); expect(corValida('azul')).toBe(false); expect(corValida(null)).toBe(false) })
})
