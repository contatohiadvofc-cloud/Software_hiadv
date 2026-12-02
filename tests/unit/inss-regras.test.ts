import { describe, expect, it } from 'vitest'
import { nbDoTexto, nomePdfInss, tarefaDoEventoInss } from '../../src/data/inss'

describe('regras do Leitor do INSS', () => {
  it('decisão favorável vira "Conferir decisão" em 2 dias úteis', () => {
    const t = tarefaDoEventoInss({ tipo: 'decisao', quando: '2026-12-01', texto: 'Concluída. Benefício concedido NB 712.345.678-9' }, 'Paulo Dias', '2026-12-01')
    expect(t).toEqual({ titulo: 'Conferir decisão do INSS: Paulo Dias', fatal: null, prazo: '2026-12-03' })
  })
  it('indeferimento continua indo para recurso', () => {
    expect(tarefaDoEventoInss({ tipo: 'decisao', quando: '2026-12-01', texto: 'Indeferido' }, 'X', '2026-12-01')?.titulo).toBe('Avaliar recurso ao CRPS: X')
  })
  it('nome do PDF no padrão NOME - NB', () => {
    expect(nbDoTexto('benefício nº 7123456789')).toBe('712.345.678-9')
    expect(nomePdfInss('Paulo Dias', 'NB 712.345.678-9')).toBe('PAULO DIAS - NB 712.345.678-9')
    expect(nomePdfInss('Ana', 'sem número')).toBe('ANA - NB [número do benefício]')
  })
})
