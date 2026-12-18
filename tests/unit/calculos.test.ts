// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { calcularAtrasados, proximoMes, taxaLegal, type EntradaAtrasados, type Serie, type Tabelas } from '../../src/data/calculos'

// Índices fictícios (constantes) para as contas poderem ser conferidas à mão.
function serie(de: string, ate: string, valor: number): Serie {
  const s: Serie = {}
  for (let c = de; c <= ate; c = proximoMes(c)) s[c] = valor
  return s
}
const tabelas = (extra: Partial<Tabelas> = {}): Tabelas => ({
  inpc: serie('2000-01', '2026-11', 0.5), selic: serie('2000-01', '2026-11', 1), jurosPoupanca: serie('2012-05', '2021-11', 0.5),
  salarioMinimo: serie('2000-01', '2026-12', 1000), ...extra,
})
const base: EntradaAtrasados = { dib: '2025-10-01', fim: '2025-10-31', rmi: 1000, piso: false, abono: false, citacao: '2025-10-01', mesConta: '2026-01' }
const ok = (e: Partial<EntradaAtrasados>, t = tabelas()) => {
  const r = calcularAtrasados({ ...base, ...e }, t)
  if (!r.ok) throw new Error(r.erro + ' ' + (r.faltam ?? []).join(', '))
  return r
}

describe('atrasados previdenciários (Manual CJF 2026)', () => {
  it('fase 3: INPC mais taxa legal (Selic deduzido o INPC) desde o vencimento', () => {
    const r = ok({})
    const l = r.linhas[0]
    // vence em nov/2025; meses nov e dez: 1000 × 1,005² = 1010,025; taxa legal 2 × (1,01/1,005 − 1)
    const corrigido = 1000 * 1.005 ** 2
    const juros = corrigido * 2 * (1.01 / 1.005 - 1)
    expect(l.correcao).toBe(10.03)
    expect(l.juros).toBeCloseTo(Math.round(juros * 100) / 100, 2)
    expect(l.total).toBeCloseTo(Math.round((corrigido + juros) * 100) / 100, 2)
    expect(l.selic).toBe(0)
  })
  it('fase 2: só a Selic simples, sem correção nem juros', () => {
    const r = ok({ dib: '2022-03-01', fim: '2022-03-31', citacao: '2022-01-10', mesConta: '2022-06' })
    expect(r.linhas[0]).toMatchObject({ diferenca: 1000, correcao: 0, juros: 0, selic: 20, total: 1020 })
  })
  it('fase 1 consolidada em nov/2021 e depois a Selic sobre o valor inteiro', () => {
    const r = ok({ dib: '2021-09-01', fim: '2021-09-30', citacao: '2021-01-10', mesConta: '2022-02' })
    // out e nov/2021: INPC 1,005² e juros da poupança 2 × 0,5%; dez/2021 e jan/2022: Selic 2%
    const v1 = 1000 * 1.005 ** 2 * 1.01
    expect(r.linhas[0].total).toBeCloseTo(Math.round(v1 * 1.02 * 100) / 100, 2)
    expect(r.linhas[0].selic).toBeCloseTo(Math.round(v1 * 0.02 * 100) / 100, 2)
  })
  it('juros só a partir do mês da citação', () => {
    const r = ok({ dib: '2021-09-01', fim: '2021-09-30', citacao: '2021-11-20', mesConta: '2021-12' })
    expect(r.linhas[0].juros).toBeCloseTo(1010.03 * 0.005, 1)
  })
  it('juros de 1% até jun/2009 e 0,5% de jul/2009 a abr/2012', () => {
    const r = ok({ dib: '2009-05-01', fim: '2009-05-31', citacao: '2009-01-05', mesConta: '2009-08', piso: false })
    // vence jun/2009: jun 1% + jul 0,5% = 1,5% sobre o corrigido (1,005²)
    expect(r.linhas[0].juros).toBeCloseTo(1000 * 1.005 ** 2 * 0.015, 2)
  })
  it('pagamento administrativo abate mês a mês, sem compensar um mês com outro (Tema 1.207/STJ)', () => {
    const r = ok({ dib: '2025-09-01', fim: '2025-10-31', recebidos: { '2025-09': 400, '2025-10': 1500 } })
    expect(r.linhas.map((l) => l.diferenca)).toEqual([600, 0])
    expect(r.linhas[1].total).toBe(0)
  })
  it('reajuste em janeiro pelo INPC proporcional desde a DIB e piso do salário mínimo', () => {
    const r = ok({ dib: '2024-11-01', fim: '2025-01-31', mesConta: '2025-03' })
    expect(r.linhas.map((l) => l.renda)).toEqual([1000, 1000, 1010.03])
    const p = ok({ dib: '2024-11-01', fim: '2024-11-30', rmi: 800, piso: true, mesConta: '2025-01' })
    expect(p.linhas[0].renda).toBe(1000)
    const sem = ok({ dib: '2024-11-01', fim: '2024-11-30', rmi: 500, piso: false, mesConta: '2025-01' })
    expect(sem.linhas[0].renda).toBe(500)
  })
  it('mês quebrado por dias sobre 30 e abono proporcional aos meses com 15 dias ou mais', () => {
    const r = ok({ dib: '2024-03-10', fim: '2024-12-31', abono: true, mesConta: '2025-02', citacao: '2024-06-01' })
    expect(r.linhas[0].devido).toBeCloseTo(1000 * 22 / 30, 2)
    const abono = r.linhas.find((l) => l.tipo === 'abono')
    expect(abono?.competencia).toBe('2024-13')
    expect(abono?.devido).toBeCloseTo(1000 * 10 / 12, 2)
  })
  it('abono do ano da cessação sai no mês da DCB', () => {
    const r = ok({ dib: '2025-01-01', fim: '2025-06-20', abono: true, mesConta: '2025-12', citacao: '2025-01-01' })
    const abono = r.linhas.find((l) => l.tipo === 'abono')
    expect(abono?.devido).toBeCloseTo(1000 * 6 / 12, 2)
  })
  it('para e lista os índices que faltam, sem projetar', () => {
    const t = tabelas({ inpc: serie('2000-01', '2025-11', 0.5) })
    const r = calcularAtrasados(base, t)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.faltam).toContain('INPC 2025-12')
  })
  it('recusa o que não cobre', () => {
    expect(calcularAtrasados({ ...base, dib: '2006-08-01' }, tabelas())).toMatchObject({ ok: false, erro: expect.stringMatching(/setembro de 2006/) })
    expect(calcularAtrasados({ ...base, mesConta: '2025-10' }, tabelas())).toMatchObject({ ok: false })
    expect(calcularAtrasados({ ...base, rmi: 0 }, tabelas())).toMatchObject({ ok: false })
    expect(calcularAtrasados({ ...base, fim: '2025-09-01' }, tabelas())).toMatchObject({ ok: false })
  })
  it('honorários só sobre as parcelas até a sentença (Súmula 111/STJ) e limite da RPV', () => {
    const r = ok({ dib: '2025-09-01', fim: '2025-12-31', mesConta: '2026-02', honorarios: { percentual: 10, sentenca: '2025-10-15' } })
    const ate = r.linhas.filter((l) => l.competencia <= '2025-10').reduce((s, l) => s + l.total, 0)
    expect(r.honorarios).toBeCloseTo(ate * 0.1, 2)
    expect(r.rpv).toEqual({ limite: 60000, cabe: true })
    expect(r.versao).toMatch(/cjf-990-2026/)
  })
  it('taxa legal: usa o quadro quando houver e nunca fica negativa', () => {
    expect(taxaLegal(tabelas({ taxaLegal: { '2025-09': 1.377047 } }), '2025-09')).toBe(1.377047)
    expect(taxaLegal(tabelas({ inpc: { '2025-09': 2 }, selic: { '2025-09': 1 } }), '2025-09')).toBe(0)
  })
})

describe('índices do Banco Central', async () => {
  const { lerSgs, urlSgs, SERIES_SGS } = await import('../../supabase/functions/indices/nucleo')
  it('lê os meses do SGS e ignora lixo', () => {
    expect(lerSgs([{ data: '01/10/2025', valor: '0.03' }, { data: '01/09/2025', valor: '0,52' }, { data: 'x', valor: '1' }, { data: '01/13/2025', valor: '1' }, { data: '01/08/2025', valor: '999' }]))
      .toEqual([{ competencia: '2025-09', valor: 0.52 }, { competencia: '2025-10', valor: 0.03 }])
    expect(lerSgs(null)).toEqual([])
  })
  it('monta o endereço da série', () => {
    expect(urlSgs(SERIES_SGS.inpc, new Date(Date.UTC(2025, 0, 1)), new Date(Date.UTC(2025, 11, 31)))).toBe('https://api.bcb.gov.br/dados/serie/bcdata.sgs.188/dados?formato=json&dataInicial=01/01/2025&dataFinal=31/12/2025')
  })
})
