import { describe, expect, it } from 'vitest'
import { filtrarAgenda, pessoaDe, pessoasDaAgenda, type Compromisso } from '../../src/data/agenda'
import { emRecesso, feriadoNacional, marcaDoDia } from '../../src/data/feriados'

const c = (o: Partial<Compromisso>): Compromisso => ({ id: 'x', tipo: 'pericia', titulo: 'Perícia', cliente: '', clienteId: null, dia: '2026-12-22', hora: '09:00', local: '', quem: 'Ana', ...o })

describe('agenda: filtros', () => {
  it('pessoa: usa o e-mail quando existe e um nome bonito', () => {
    expect(pessoaDe(c({ responsavel: 'Ana@X.br' }))).toEqual({ chave: 'ana@x.br', nome: 'Ana' })
    expect(pessoaDe(c({ quem: 'rafael.souza@x.br' }))).toEqual({ chave: 'rafael.souza@x.br', nome: 'Rafael' })
    expect(pessoaDe(c({ quem: '' }))).toBeNull()
    expect(pessoasDaAgenda([c({ quem: 'Júlia' }), c({ quem: 'Ana' }), c({ quem: 'Ana' })]).map((p) => p.nome)).toEqual(['Ana', 'Júlia'])
  })

  it('tipos marcados, pessoa e concluídos', () => {
    const l = [c({ id: '1' }), c({ id: '2', tipo: 'prazo', quem: 'Rafael' }), c({ id: '3', tipo: 'audiencia', feito: true })]
    const todos = new Set<Compromisso['tipo']>(['prazo', 'pericia', 'audiencia'])
    expect(filtrarAgenda(l, { tipos: todos, pessoa: null, concluidos: true })).toHaveLength(3)
    expect(filtrarAgenda(l, { tipos: todos, pessoa: null, concluidos: false }).map((x) => x.id)).toEqual(['1', '2'])
    expect(filtrarAgenda(l, { tipos: new Set(['prazo', 'audiencia']), pessoa: null, concluidos: true }).map((x) => x.id)).toEqual(['2', '3'])
    expect(filtrarAgenda(l, { tipos: todos, pessoa: 'rafael', concluidos: true }).map((x) => x.id)).toEqual(['2'])
  })
})

describe('feriados para o calendário', () => {
  it('nacionais fixos e móveis', () => {
    expect(feriadoNacional('2026-12-25')).toBe('Natal')
    expect(feriadoNacional('2027-02-08')).toBe('Carnaval') // Páscoa de 2027: 28/03
    expect(feriadoNacional('2027-03-26')).toBe('Sexta-feira Santa')
    expect(feriadoNacional('2027-05-27')).toBe('Corpus Christi')
    expect(feriadoNacional('2026-12-18')).toBeNull()
  })
  it('recesso de 20/12 a 20/01 e feriado do escritório', () => {
    expect(emRecesso('2026-12-20')).toBe(true)
    expect(emRecesso('2027-01-20')).toBe(true)
    expect(emRecesso('2027-01-21')).toBe(false)
    expect(emRecesso('2026-12-19')).toBe(false)
    expect(marcaDoDia('2027-03-19', [{ dia: '2027-03-19', nome: 'São José (municipal)' }])).toEqual({ feriado: 'São José (municipal)', recesso: false })
  })
})
