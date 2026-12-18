import { describe, expect, it } from 'vitest'
import { diasUteisDemo } from '../../src/data/apiDemo'

describe('prazos da prévia', () => {
  it('pula o recesso forense, os feriados e o Carnaval', () => {
    // 15 dias úteis a partir de 18/12/2026: recesso até 20/01, Carnaval em 08 e 09/02/2027
    expect(diasUteisDemo('2026-12-18', 15)).toBe('2027-02-12')
  })
  it('pula fim de semana e feriado fixo', () => {
    // sexta 13/11/2026 + 2 dias úteis: 15/11 é domingo e feriado; segunda 16 e terça 17
    expect(diasUteisDemo('2026-11-13', 2)).toBe('2026-11-17')
  })
})
