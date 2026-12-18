import { agruparAgenda, nomeTipo, rotuloDia, type Compromisso } from '../../src/data/agenda'

const c = (id: string, dia: string, hora: string): Compromisso => ({ id, tipo: 'pericia', titulo: 'Perícia', cliente: id, clienteId: null, dia, hora, local: '', quem: '' })
const agora = new Date('2026-11-21T15:00:00Z')

describe('agenda', () => {
  it('agrupa por dia a partir de hoje, em ordem de hora', () => {
    const g = agruparAgenda([c('b', '2026-11-21', '14:00'), c('a', '2026-11-21', '09:30'), c('velho', '2026-11-20', '10:00'), c('x', '2026-11-24', '08:00'), c('longe', '2027-02-01', '08:00')], agora)
    expect(g.map((d) => [d.rotulo, d.itens.map((i) => i.id)])).toEqual([['Hoje', ['a', 'b']], ['Terça-feira, 24/11', ['x']]])
  })
  it('amanhã', () => expect(rotuloDia('2026-11-22', '2026-11-21')).toBe('Amanhã'))
  it('nome do tipo legível', () => {
    expect(nomeTipo('medica', 'Perícia')).toBe('Médica')
    expect(nomeTipo('instrucao', 'Audiência')).toBe('Instrução')
    expect(nomeTipo(null, 'Audiência')).toBe('Audiência')
  })
})

describe('calendário da agenda', () => {
  it('semana de domingo a sábado, atravessando o mês', async () => {
    const { semanaDe } = await import('../../src/data/agenda')
    expect(semanaDe('2026-12-31')).toEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
    expect(semanaDe('2026-12-20')[0]).toBe('2026-12-20')
  })
  it('títulos de mês e semana', async () => {
    const { tituloMes, tituloSemana, semanaDe } = await import('../../src/data/agenda')
    expect(tituloMes(2026, 11)).toBe('Dezembro de 2026')
    expect(tituloSemana(semanaDe('2026-12-16'))).toBe('13 a 19 de dezembro')
    expect(tituloSemana(semanaDe('2026-12-31'))).toBe('27 de dezembro a 2 de janeiro')
  })
  it('por dia: prazo (dia todo) antes dos horários', async () => {
    const { porDia } = await import('../../src/data/agenda')
    const prazo: Compromisso = { ...c('pz', '2026-12-18', ''), tipo: 'prazo', titulo: 'Prazo: réplica' }
    const m = porDia([c('b', '2026-12-18', '14:00'), prazo, c('a', '2026-12-18', '09:00'), c('x', '2026-12-19', '08:00')])
    expect(m.get('2026-12-18')!.map((i) => i.id)).toEqual(['pz', 'a', 'b'])
    expect(m.get('2026-12-19')!.length).toBe(1)
  })
})

describe('novo compromisso pela agenda', () => {
  it('hora de Brasília vira UTC', async () => {
    const { isoDeBrasilia } = await import('../../src/data/agenda')
    expect(isoDeBrasilia('2026-12-22', '09:30')).toBe('2026-12-22T12:30:00.000Z')
    expect(isoDeBrasilia('2026-12-22', '25:00')).toBeNull()
    expect(isoDeBrasilia('22/12/2026', '09:30')).toBeNull()
  })
  it('pede caso, tipo e hora', async () => {
    const { validarCompromisso } = await import('../../src/data/agenda')
    const base = { origem: 'pericia' as const, casoId: 'k1', tipo: 'medica', dia: '2026-12-22', hora: '09:30', local: '', modo: 'presencial' as const, responsavel: '' }
    expect(validarCompromisso(base)).toBeNull()
    expect(validarCompromisso({ ...base, casoId: '' })).toBe('Escolha o caso.')
    expect(validarCompromisso({ ...base, origem: 'audiencia', tipo: '' })).toBe('Escolha o tipo da audiência.')
    expect(validarCompromisso({ ...base, hora: '' })).toBe('Confira a data e a hora.')
  })
})
