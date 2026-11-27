import { agruparSeuDia, diaSP, type ItemDia } from '../../src/data/seuDia'

const base = (over: Partial<ItemDia>): ItemDia => ({ id: Math.random().toString(), tipo: 'tarefa', titulo: 't', sub: '', dia: null, hora: null, quem: '', ...over })

describe('diaSP', () => {
  it('usa o fuso de Brasília', () => {
    // 02:30 UTC de 21/11 ainda é 20/11 em São Paulo (UTC-3)
    expect(diaSP(new Date('2026-11-21T02:30:00Z'))).toBe('2026-11-20')
  })
})

describe('agruparSeuDia', () => {
  const hoje = new Date('2026-11-20T15:00:00Z') // 12:00 em SP
  it('separa atrasados, hoje, próximos 7 dias e sem prazo', () => {
    const g = agruparSeuDia([
      base({ id: 'ontem', dia: '2026-11-19' }),
      base({ id: 'hoje-noite', dia: '2026-11-20', hora: '23:00' }),
      base({ id: 'mais7', dia: '2026-11-27' }),
      base({ id: 'mais8', dia: '2026-11-28' }),
      base({ id: 'sem', dia: null }),
    ], hoje)
    expect(g.atrasados.map((i) => i.id)).toEqual(['ontem'])
    expect(g.hoje.map((i) => i.id)).toEqual(['hoje-noite'])
    expect(g.proximos7.map((i) => i.id)).toEqual(['mais7'])
    expect(g.semPrazo.map((i) => i.id)).toEqual(['sem'])
  })
  it('ordena por dia e hora dentro do grupo', () => {
    const g = agruparSeuDia([
      base({ id: 'b', dia: '2026-11-20', hora: '14:00' }),
      base({ id: 'a', dia: '2026-11-20', hora: '09:30' }),
      base({ id: 'c', dia: '2026-11-20', hora: null }),
    ], hoje)
    expect(g.hoje.map((i) => i.id)).toEqual(['a', 'b', 'c'])
  })
})

import { alvoDeAtencao, alvoDeItem, dataBR, refDoItem } from '../../src/data/seuDia'

describe('alvo dos itens do Seu dia', () => {
  it('lê o prefixo do id', () => {
    expect(refDoItem('t:abc')).toEqual({ prefixo: 't', id: 'abc' })
    expect(refDoItem('p:9')).toEqual({ prefixo: 'p', id: '9' })
    expect(refDoItem('d1')).toEqual({ prefixo: null, id: 'd1' })
  })
  it('tarefa, perícia e audiência', () => {
    expect(alvoDeItem(base({ id: 't:1', tipo: 'prazo' }))).toMatchObject({ origem: 'tarefa', refId: '1', tipoRotulo: 'Prazo' })
    expect(alvoDeItem(base({ id: 'p:2', tipo: 'pericia' }))).toMatchObject({ origem: 'pericia', refId: '2' })
    expect(alvoDeItem(base({ id: 'a:3', tipo: 'audiencia' }))).toMatchObject({ origem: 'audiencia', refId: '3' })
    expect(alvoDeItem(base({ id: 'd1', tipo: 'tarefa' }))).toMatchObject({ origem: 'tarefa', refId: null })
  })
  it('atenção', () => {
    const a = { tipo: 'parado' as const, id: 'k1', evento: null, titulo: 'x', detalhe: 'd', dia: null, responsavel: null, clienteId: 'c1', casoId: 'k1', gravidade: 'alta' as const, escalado: false }
    expect(alvoDeAtencao(a, 'Caso parado')).toMatchObject({ origem: 'atencao', refId: null, casoId: 'k1', clienteId: 'c1' })
    expect(alvoDeAtencao({ ...a, tipo: 'preparo', evento: 'audiencia' }, 'Preparar audiência')).toMatchObject({ origem: 'audiencia', refId: 'k1' })
    expect(alvoDeAtencao({ ...a, tipo: 'prazo' }, 'Prazo fatal').origem).toBe('tarefa')
  })
  it('data em dd/mm/aaaa', () => { expect(dataBR('2026-11-05')).toBe('05/11/2026'); expect(dataBR(null)).toBe('Sem data') })
})

import { subSemCodigo } from '../../src/data/seuDia'
describe('subSemCodigo', () => {
  it('limpa só o cliente da perícia', () => {
    expect(subSemCodigo({ tipo: 'pericia', sub: '02739 Rita Moura · 1234 Rua Fictícia' })).toBe('Rita Moura · 1234 Rua Fictícia')
    expect(subSemCodigo({ tipo: 'audiencia', sub: '02739 Vara' })).toBe('02739 Vara')
  })
})
