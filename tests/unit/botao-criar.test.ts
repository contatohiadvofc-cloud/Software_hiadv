import { describe, expect, it } from 'vitest'
import { opcoesCriar } from '../../src/shell/BotaoCriar'
import { contarTarefasParaHoje, type ItemDia } from '../../src/data/seuDia'

const item = (id: string, tipo: ItemDia['tipo'], dia: string | null): ItemDia => ({ id, tipo, titulo: id, sub: '', dia, hora: null, quem: '' })

describe('+ Criar do topo', () => {
  it('mostra tudo para quem pode tudo, na ordem do dia a dia', () => {
    expect(opcoesCriar({ casos: true, tarefas: true, agenda: true, financeiro: true, clientes: true }).map((o) => o.id))
      .toEqual(['caso', 'tarefa', 'prazo', 'pericia', 'audiencia', 'lancamento', 'cliente'])
  })
  it('esconde o que a pessoa não pode criar', () => {
    expect(opcoesCriar({ tarefas: true, agenda: false, financeiro: false, clientes: false }).map((o) => o.id)).toEqual(['tarefa', 'prazo'])
    expect(opcoesCriar({ tarefas: false, agenda: false, financeiro: false, clientes: false })).toEqual([])
  })
})

describe('número de Tarefas no menu', () => {
  const agora = new Date('2026-12-18T15:00:00Z')
  it('conta prazos e tarefas atrasados ou de hoje, sem perícia, audiência, futuro ou sem data', () => {
    const itens = [
      item('a', 'tarefa', '2026-12-10'), item('b', 'prazo', '2026-12-18'), item('c', 'pericia', '2026-12-18'),
      item('d', 'audiencia', '2026-12-01'), item('e', 'tarefa', '2026-12-19'), item('f', 'tarefa', null),
    ]
    expect(contarTarefasParaHoje(itens, agora)).toBe(2)
  })
})
