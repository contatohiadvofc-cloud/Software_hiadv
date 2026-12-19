import { describe, expect, it } from 'vitest'
import { calcularIndicadoresFunil, taxaDaEtapa, tempoNaEtapa, type PassagemEtapa } from '../../src/data/atendimentos'

const agora = new Date('2026-12-18T12:00:00Z')
const dia = (d: number) => new Date(agora.getTime() - d * 864e5).toISOString()

describe('indicadores do funil', () => {
  const leads = [
    { id: 'a', etapa: 'contratou' as const, criadoEm: dia(20) },
    { id: 'b', etapa: 'perdido' as const, criadoEm: dia(15) },
    { id: 'c', etapa: 'conversa' as const, criadoEm: dia(5) },
    { id: 'velho', etapa: 'contratou' as const, criadoEm: dia(200) },
  ]
  const hist: PassagemEtapa[] = [
    { leadId: 'a', etapa: 'novo', entrouEm: dia(20) }, { leadId: 'a', etapa: 'conversa', entrouEm: dia(18) }, { leadId: 'a', etapa: 'proposta', entrouEm: dia(14) }, { leadId: 'a', etapa: 'contratou', entrouEm: dia(10) },
    { leadId: 'b', etapa: 'novo', entrouEm: dia(15) }, { leadId: 'b', etapa: 'conversa', entrouEm: dia(14) }, { leadId: 'b', etapa: 'perdido', entrouEm: dia(10) },
    { leadId: 'c', etapa: 'novo', entrouEm: dia(5) }, { leadId: 'c', etapa: 'conversa', entrouEm: dia(4) },
    { leadId: 'velho', etapa: 'contratou', entrouEm: dia(190) },
  ]
  const r = calcularIndicadoresFunil(leads, hist, agora, 90)

  it('conta só quem foi criado no período', () => {
    expect(r.geral).toEqual({ entraram: 3, contratou: 1, perdido: 1, medianaDiasCliente: 10 })
  })
  it('avanço, perda e quem está parado em cada etapa', () => {
    const [novo, conversa, proposta] = r.etapas
    expect(novo).toMatchObject({ etapa: 'novo', passaram: 3, avancaram: 3, perderam: 0, aqui: 0 })
    expect(conversa).toMatchObject({ etapa: 'conversa', passaram: 3, avancaram: 1, perderam: 1, aqui: 1 })
    expect(proposta).toMatchObject({ etapa: 'proposta', passaram: 1, avancaram: 1, perderam: 0, aqui: 0 })
    expect(taxaDaEtapa(conversa)).toBe(50)
  })
  it('tempo típico só com passagens encerradas (mediana)', () => {
    expect(r.etapas[0].medianaDias).toBe(1) // 2, 1, 1 dias
    expect(r.etapas[1].medianaDias).toBe(4) // 4 e 4; a passagem aberta de "c" fica fora
    expect(r.etapas[2].medianaDias).toBe(4)
  })
  it('linha estimada não conta para o tempo até virar cliente', () => {
    const x = calcularIndicadoresFunil([{ id: 'e', etapa: 'contratou', criadoEm: dia(30) }], [{ leadId: 'e', etapa: 'contratou', entrouEm: dia(2), estimado: true }], agora, 90)
    expect(x.geral.medianaDiasCliente).toBeNull()
    expect(x.desde).toBeNull()
    expect(x.etapas[0]).toMatchObject({ passaram: 1, avancaram: 1 })
  })
  it('sem base devolve vazio, não zero', () => {
    const x = calcularIndicadoresFunil([], [], agora, 30)
    expect(x.etapas.every((e) => e.medianaDias === null && taxaDaEtapa(e) === null)).toBe(true)
  })
  it('texto do tempo', () => {
    expect(tempoNaEtapa(null)).toBeNull()
    expect(tempoNaEtapa(0.4)).toBe('menos de 1 dia')
    expect(tempoNaEtapa(1)).toBe('1 dia')
    expect(tempoNaEtapa(2.54)).toBe('2,5 dias')
  })
})
