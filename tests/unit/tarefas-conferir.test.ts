import { describe, expect, it } from 'vitest'
import { aConferir, type Tarefa } from '../../src/data/tarefas'

const t = (id: string, o: Partial<Tarefa>): Tarefa => ({ id, titulo: id, detalhe: null, prazo: null, fatal: false, responsavel: null, ...o })

describe('aConferir', () => {
  it('só prazos fatais sem conferência, do mais próximo ao mais distante', () => {
    const lista = [
      t('comum', { prazo: '2026-12-01' }),
      t('fatal-tarde', { fatal: true, prazo: '2026-12-20' }),
      t('conferido', { fatal: true, prazo: '2026-12-02', conferidoPor: 'ana@x' }),
      t('fatal-cedo', { fatal: true, prazo: '2026-12-05' }),
      t('fatal-sem-data', { fatal: true }),
    ]
    expect(aConferir(lista).map((x) => x.id)).toEqual(['fatal-cedo', 'fatal-tarde', 'fatal-sem-data'])
  })
})
