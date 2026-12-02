import { describe, expect, it } from 'vitest'
import { TUTORIAIS, buscarTutoriais } from '../../src/data/manualTutorial'

describe('manual "Como funciona"', () => {
  it('cada tutorial tem fluxo, passo a passo e atenção, sem promessa futura', () => {
    for (const t of TUTORIAIS) {
      expect(t.fluxo.length).toBeGreaterThanOrEqual(3)
      expect(t.comoUsar.length && t.sozinho.length && t.cuidado.length).toBeTruthy()
      expect(JSON.stringify(t)).not.toMatch(/em breve|quando for lançad/i)
    }
    expect(new Set(TUTORIAIS.map((t) => t.id)).size).toBe(TUTORIAIS.length)
  })
  it('busca ignora acento e aceita várias palavras', () => {
    expect(buscarTutoriais(TUTORIAIS, 'juntada protocolo').map((t) => t.id)).toEqual(['protocolo'])
    expect(buscarTutoriais(TUTORIAIS, 'exigencia').some((t) => t.id === 'inss')).toBe(true)
    expect(buscarTutoriais(TUTORIAIS, 'xyzabc')).toEqual([])
    expect(buscarTutoriais(TUTORIAIS, '', 'INSS').map((t) => t.id)).toEqual(['inss'])
  })
})
