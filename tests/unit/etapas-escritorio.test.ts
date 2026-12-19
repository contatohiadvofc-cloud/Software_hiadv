import { describe, expect, it, beforeEach } from 'vitest'
import { bloqueioEtapa, limparRotulos, montarColunas, moverNaOrdem, nomeDaEtapa, registrarRotulos, rotuloEtapa, validarNomeEtapa, type Etapa } from '../../src/data/quadro'

const etapas: Etapa[] = [
  { status: 'novo cliente', ordem: 1, final: false, pedeMotivo: false, nome: 'Entrada', casos: 2 },
  { status: 'ag. prontuário', ordem: 2, final: false, pedeMotivo: false, casos: 0 },
  { status: 'fazendo pp', ordem: 3, final: false, pedeMotivo: false, nome: 'Fazendo PP', propria: true, casos: 0, arquivados: 1 },
  { status: 'caso arquivado', ordem: 4, final: true, pedeMotivo: true, oculta: true, casos: 0 },
]

describe('etapas do escritório (hiadv81)', () => {
  beforeEach(() => limparRotulos())

  it('mostra o nome do escritório ou, sem ele, a chave capitalizada', () => {
    expect(nomeDaEtapa(etapas[0])).toBe('Entrada')
    expect(nomeDaEtapa(etapas[1])).toBe('Ag. prontuário')
    expect(nomeDaEtapa({ status: 'pendente', nome: 'pendente' })).toBe('Pendente')
  })

  it('guarda os nomes por área e só usa o nome sem área quando não há dúvida', () => {
    registrarRotulos('administrativo', [{ status: 'pendente', nome: 'Triagem' }])
    expect(rotuloEtapa('pendente', 'administrativo')).toBe('Triagem')
    expect(rotuloEtapa('pendente')).toBe('Triagem')
    registrarRotulos('judicial', [{ status: 'pendente', nome: 'Inicial' }])
    expect(rotuloEtapa('pendente', 'judicial')).toBe('Inicial')
    expect(rotuloEtapa('pendente')).toBe('Pendente')
    expect(rotuloEtapa('outra coisa')).toBe('Outra coisa')
  })

  it('não aceita nome curto, longo ou repetido na área', () => {
    expect(validarNomeEtapa(' a ', etapas)).toMatch(/2 a 40/)
    expect(validarNomeEtapa('x'.repeat(41), etapas)).toMatch(/2 a 40/)
    expect(validarNomeEtapa('entrada', etapas)).toMatch(/Já existe/)
    expect(validarNomeEtapa('Entrada', etapas, 'novo cliente')).toBeNull()
    expect(validarNomeEtapa('Ag. docs', etapas)).toBeNull()
  })

  it('sobe e desce na ordem sem passar das pontas', () => {
    expect(moverNaOrdem(etapas, 'fazendo pp', -1)).toEqual(['novo cliente', 'fazendo pp', 'ag. prontuário', 'caso arquivado'])
    expect(moverNaOrdem(etapas, 'novo cliente', -1)).toBeNull()
    expect(moverNaOrdem(etapas, 'caso arquivado', 1)).toBeNull()
  })

  it('bloqueia ocultar com caso, excluir etapa padrão ou com arquivado, e deixar a área sem etapa aberta', () => {
    expect(bloqueioEtapa(etapas[0], etapas, 'ocultar')).toMatch(/2 casos estão/)
    expect(bloqueioEtapa(etapas[1], etapas, 'ocultar')).toBeNull()
    expect(bloqueioEtapa(etapas[1], etapas, 'excluir')).toMatch(/padrão/)
    expect(bloqueioEtapa(etapas[2], etapas, 'excluir')).toMatch(/1 caso está/)
    const so = [etapas[1], etapas[3]]
    expect(bloqueioEtapa(etapas[1], so, 'ocultar')).toMatch(/ao menos uma etapa aberta/)
  })

  it('etapa oculta sai do quadro, a não ser que ainda tenha caso', () => {
    const caso = { id: 'k1', cliente: 'Rita', status: 'caso arquivado', dias: 1, produto: null, numeroCnj: null, gateOk: 0, gateTotal: 0 }
    expect(montarColunas(etapas, [], true).map((c) => c.etapa.status)).not.toContain('caso arquivado')
    expect(montarColunas(etapas, [caso], true).map((c) => c.etapa.status)).toContain('caso arquivado')
  })
})
