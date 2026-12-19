import { describe, expect, it } from 'vitest'
import { buscar, contarAbas, lerCarteira, lerValor, naAba, ordenar, situacaoDe, valorEmDisputa, type ProcessoCarteira } from '../../src/data/carteira'

const AGORA = new Date('2026-12-18T15:00:00Z').getTime()
const diasAtras = (n: number) => new Date(AGORA - n * 864e5).toISOString()
const proc = (o: Partial<ProcessoCarteira> = {}): ProcessoCarteira => ({
  id: 'p', numeroCnj: '50012345620264047212', apelido: null, classe: 'Procedimento do Juizado Especial Cível', tribunal: 'TRF4', orgao: '1ª Vara Federal de Joaçaba',
  fase: null, ativo: true, concluido: false, resultado: null, ultimaNovidade: diasAtras(3), cliente: { id: 'c1', nome: 'Rita Moura' },
  casos: [], responsaveis: [], proximoPrazo: null, ...o,
})

describe('carteira de processos', () => {
  it('situação: encerrado, parado e em andamento', () => {
    expect(situacaoDe(proc({ ativo: false }), AGORA)).toBe('encerrado')
    expect(situacaoDe(proc({ concluido: true }), AGORA)).toBe('encerrado')
    expect(situacaoDe(proc({ casos: [{ id: 'k', area: 'judicial', produto: null, status: 'improcedente', final: true, responsavel: null, valorCausa: null }] }), AGORA)).toBe('encerrado')
    expect(situacaoDe(proc({ ultimaNovidade: diasAtras(60) }), AGORA)).toBe('parado')
    expect(situacaoDe(proc({ ultimaNovidade: diasAtras(59) }), AGORA)).toBe('andamento')
    expect(situacaoDe(proc({ ultimaNovidade: null }), AGORA)).toBe('andamento')
  })

  it('abas: parados contam também em andamento; todos soma tudo', () => {
    const l = [proc({ id: 'a' }), proc({ id: 'b', ultimaNovidade: diasAtras(90) }), proc({ id: 'c', ativo: false })]
    expect(contarAbas(l, AGORA)).toEqual({ andamento: 2, parados: 1, encerrados: 1, todos: 3 })
    expect(l.filter((p) => naAba(p, 'andamento', AGORA)).map((p) => p.id)).toEqual(['a', 'b'])
    expect(l.filter((p) => naAba(p, 'parados', AGORA)).map((p) => p.id)).toEqual(['b'])
  })

  it('busca por número sem pontuação, cliente sem acento e responsável', () => {
    const l = [proc({ id: 'a' }), proc({ id: 'b', numeroCnj: '00004567820265120001', cliente: { id: 'c2', nome: 'José Lima' }, responsaveis: [{ email: 'm@x', nome: 'Marcos Lima' }] })]
    expect(buscar(l, '5001234-56.2026').map((p) => p.id)).toEqual(['a'])
    expect(buscar(l, 'jose').map((p) => p.id)).toEqual(['b'])
    expect(buscar(l, 'marcos').map((p) => p.id)).toEqual(['b'])
    expect(buscar(l, '  ')).toHaveLength(2)
  })

  it('ordena por prazo (sem prazo no fim), movimento e cliente', () => {
    const l = [proc({ id: 'a', cliente: { id: '1', nome: 'Zeca' } }), proc({ id: 'b', cliente: { id: '2', nome: 'Ana' }, ultimaNovidade: diasAtras(1), proximoPrazo: { id: 't', titulo: 'x', prazo: '2026-12-20', fatal: true } })]
    expect(ordenar(l, 'prazo').map((p) => p.id)).toEqual(['b', 'a'])
    expect(ordenar(l, 'movimento').map((p) => p.id)).toEqual(['b', 'a'])
    expect(ordenar(l, 'cliente').map((p) => p.id)).toEqual(['b', 'a'])
  })

  it('valor da causa: lê número ou texto e soma só os em andamento', () => {
    expect(lerValor('R$ 12.345,67')).toBe(12345.67)
    expect(lerValor(3150)).toBe(3150)
    expect(lerValor('')).toBeNull()
    const caso = (v: number | null) => ({ id: 'k', area: 'trabalhista', produto: null, status: 'protocolado', final: false, responsavel: null, valorCausa: v })
    expect(valorEmDisputa([proc({ casos: [caso(1000)] }), proc({ ativo: false, casos: [caso(5000)] })], AGORA)).toBe(1000)
    expect(valorEmDisputa([proc()], AGORA)).toBeNull()
  })

  it('converte a resposta do servidor', () => {
    const [p] = lerCarteira([{ id: 1, numero_cnj: '1', ativo: true, cliente: { id: 'c', nome: 'Rita' }, casos: [{ id: 'k', area: 'judicial', status: 'protocolado', final: false, valor_causa: '2500' }], responsaveis: [{ email: 'a@x', nome: 'Ana' }], proximo_prazo: { id: 't', titulo: 'Laudo', prazo: '2026-12-20', fatal: true } }])
    expect(p).toMatchObject({ id: '1', cliente: { nome: 'Rita' }, casos: [{ valorCausa: 2500, final: false }], proximoPrazo: { fatal: true } })
    expect(lerCarteira(null)).toEqual([])
  })
})
