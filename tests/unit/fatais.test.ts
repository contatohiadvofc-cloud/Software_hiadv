import { describe, expect, it } from 'vitest'
import { diaDe, lerTarefaFatal, percentualNoPrazo, resumirFatais } from '../../src/data/fatais'

describe('fatais cumpridos no prazo', () => {
  it('lê a data de conclusão pelo nome que existir', () => {
    expect(lerTarefaFatal({ prazo_fatal: '2026-12-10', status: 'feita', concluida_em: '2026-12-09T20:00:00Z', responsavel: 'Ana@X' })).toEqual({ responsavel: 'ana@x', prazoFatal: '2026-12-10', status: 'feita', concluidaEm: '2026-12-09T20:00:00Z' })
    expect(lerTarefaFatal({ prazo_fatal: '2026-12-10', status: 'feita', concluido_em: '2026-12-11' })?.concluidaEm).toBe('2026-12-11')
    expect(lerTarefaFatal({ prazo_fatal: '2026-12-10', status: 'feita', atualizado_em: '2026-12-12T10:00:00Z' })?.concluidaEm).toBe('2026-12-12T10:00:00Z')
    expect(lerTarefaFatal({ prazo_fatal: '2026-12-10', status: 'aberta', atualizado_em: '2026-12-12T10:00:00Z' })?.concluidaEm).toBeNull()
    expect(lerTarefaFatal({ prazo_fatal: null, status: 'feita' })).toBeNull()
  })

  it('dia em Brasília: 23h de Brasília ainda é o mesmo dia', () => {
    expect(diaDe('2026-12-11T02:00:00Z')).toBe('2026-12-10')
  })

  it('no prazo, com atraso, vencido sem baixa e sem data; futuro e arquivado ficam de fora', () => {
    const r = resumirFatais([
      { responsavel: 'a', prazoFatal: '2026-12-10', status: 'feita', concluidaEm: '2026-12-11T02:00:00Z' }, // 23h do dia 10: no prazo
      { responsavel: 'a', prazoFatal: '2026-12-10', status: 'feita', concluidaEm: '2026-12-11T15:00:00Z' }, // dia 11: atraso
      { responsavel: 'b', prazoFatal: '2026-12-15', status: 'aberta', concluidaEm: null }, // vencido
      { responsavel: 'b', prazoFatal: '2026-12-18', status: 'aberta', concluidaEm: null }, // vence hoje: ainda não conta
      { responsavel: 'b', prazoFatal: '2026-12-12', status: 'feita', concluidaEm: null }, // sem data
      { responsavel: 'b', prazoFatal: '2026-12-12', status: 'arquivada', concluidaEm: null },
      { responsavel: 'b', prazoFatal: '2026-11-01', status: 'feita', concluidaEm: '2026-10-30' }, // antes do período
    ], '2026-12-01', '2026-12-18')
    expect(r.total).toEqual({ noPrazo: 1, atrasados: 1, vencidos: 1, semData: 1 })
    expect(percentualNoPrazo(r.total)).toBe(33)
    expect(r.pessoas.get('a')).toEqual({ noPrazo: 1, atrasados: 1, vencidos: 0, semData: 0 })
    expect(percentualNoPrazo({ noPrazo: 0, atrasados: 0, vencidos: 0, semData: 3 })).toBeNull()
  })
})
