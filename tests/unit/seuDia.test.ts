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

describe('painel em três faixas', () => {
  it('monta o mês em semanas inteiras, começando no domingo', async () => {
    const { diasDoCalendario } = await import('../../src/routes/SeuDia')
    const dez = diasDoCalendario(2026, 11) // dezembro de 2026 começa numa terça
    expect(dez.length % 7).toBe(0)
    expect(dez[0]).toEqual({ iso: '2026-11-29', dia: 29, doMes: false })
    expect(dez.find((d) => d.doMes)?.iso).toBe('2026-12-01')
    expect(dez.filter((d) => d.doMes)).toHaveLength(31)
    expect(dez.at(-1)?.iso).toBe('2027-01-02')
  })

  it('soma casos por área e calcula o percentual de cada uma', async () => {
    const { casosPorArea } = await import('../../src/routes/SeuDia')
    const etapa = (area: string, casos: number) => ({ area, etapa: 'x', casos, media_dias: 0, maior_dias: 0 })
    expect(casosPorArea([etapa('trabalhista', 1), etapa('previdenciario', 2), etapa('trabalhista', 1), etapa('civel', 0)])).toEqual([
      { area: 'previdenciario', casos: 2, pct: 50 },
      { area: 'trabalhista', casos: 2, pct: 50 },
      { area: 'civel', casos: 0, pct: 0 },
    ])
    expect(casosPorArea([])).toEqual([])
  })

  it('calcula a conversão de atendimentos em contratos', async () => {
    const { taxaConversao } = await import('../../src/routes/SeuDia')
    expect(taxaConversao({ novos: 8, contratou: 3, perdido: 2, em_aberto: 3, motivos: [] })).toBe(38)
    expect(taxaConversao({ novos: 0, contratou: 0, perdido: 0, em_aberto: 0, motivos: [] })).toBeNull()
    expect(taxaConversao(undefined)).toBeNull()
  })
})
