import { afterEach, describe, expect, it } from 'vitest'
import { DIAS_LIXEIRA, diasRestantes, expirado, filtrarAuditoria, rotuloTipo, separarLixeira, textoRestante, type ItemLixeira, type RegistroAuditoria } from '../../src/data/lixeira'
import { criarApiDemo } from '../../src/data/apiDemo'
import { CHAVE_VER_COMO } from '../../src/lib/verComo'

const agora = Date.parse('2026-12-18T12:00:00Z')
const ha = (d: number) => new Date(agora - d * 864e5).toISOString()

describe('lixeira: prazo de 90 dias', () => {
  it('conta os dias que faltam e marca o que passou', () => {
    expect(DIAS_LIXEIRA).toBe(90)
    expect(diasRestantes(ha(0), agora)).toBe(90)
    expect(diasRestantes(ha(30), agora)).toBe(60)
    expect(diasRestantes(ha(89.5), agora)).toBe(1)
    expect(diasRestantes(ha(120), agora)).toBe(0)
    expect(expirado(ha(89.9), agora)).toBe(false)
    expect(expirado(ha(90), agora)).toBe(true)
  })
  it('texto curto para a tela', () => {
    expect(textoRestante(ha(10), agora)).toBe('Faltam 80 dias')
    expect(textoRestante(ha(89.5), agora)).toBe('Último dia')
    expect(textoRestante(ha(95), agora)).toBe('Fora da lixeira')
  })
  it('separa o que está dentro dos 90 dias, do mais recente ao mais antigo', () => {
    const i = (id: string, d: number): ItemLixeira => ({ tipo: 'tarefa', id, titulo: id, detalhe: null, quem: null, em: ha(d) })
    const r = separarLixeira([i('a', 40), i('b', 2), i('c', 100)], agora)
    expect(r.dentro.map((x) => x.id)).toEqual(['b', 'a'])
    expect(r.fora.map((x) => x.id)).toEqual(['c'])
  })
})

describe('auditoria: filtros e rótulos', () => {
  const reg = (em: string, quem: string, tipo: string): RegistroAuditoria => ({ em, quem, nome: quem, tipo, acao: 'x', alvo: null, alvoNome: null })
  const lista = [
    reg('2026-12-10T15:00:00Z', 'ana@x.br', 'cliente'),
    reg('2026-12-12T02:00:00Z', 'marcos@x.br', 'tarefa'), // 11/12 às 23h em São Paulo
    reg('2026-12-15T12:00:00Z', 'ana@x.br', 'tarefa'),
  ]
  it('filtra por pessoa, tipo e período no fuso de São Paulo', () => {
    expect(filtrarAuditoria(lista, { quem: 'ANA@x.br' }).map((r) => r.em)).toEqual(['2026-12-15T12:00:00Z', '2026-12-10T15:00:00Z'])
    expect(filtrarAuditoria(lista, { tipo: 'tarefa' })).toHaveLength(2)
    expect(filtrarAuditoria(lista, { de: '2026-12-11', ate: '2026-12-11' }).map((r) => r.quem)).toEqual(['marcos@x.br'])
    expect(filtrarAuditoria(lista, { antes: '2026-12-15T12:00:00Z' })).toHaveLength(2)
    expect(filtrarAuditoria(lista, {}, 1)).toHaveLength(1)
  })
  it('nomes dos tipos', () => {
    expect(rotuloTipo('conector')).toBe('Integração')
    expect(rotuloTipo('tarefa')).toBe('Tarefa')
    expect(rotuloTipo('nova_coisa')).toBe('Nova coisa')
  })
})

describe('lixeira na demonstração', () => {
  afterEach(() => sessionStorage.removeItem(CHAVE_VER_COMO))

  it('ADM vê os itens dos últimos 90 dias e restaura; a restauração fica na auditoria', async () => {
    const api = criarApiDemo()
    const itens = await api.lixeira()
    expect(itens.map((i) => i.id)).toEqual(expect.arrayContaining(['c9', 't11', 't12']))
    expect(itens.some((i) => i.id === 't13')).toBe(false) // mais de 90 dias
    expect((await api.clientes('')).some((c) => c.id === 'c9')).toBe(false)
    await api.lixeiraRestaurar('cliente', 'c9')
    expect((await api.clientes('')).some((c) => c.id === 'c9')).toBe(true)
    expect((await api.lixeira()).some((i) => i.id === 'c9')).toBe(false)
    const aud = await api.auditoria({ tipo: 'cliente' })
    expect(aud.itens[0]).toMatchObject({ acao: 'restaurou da lixeira', alvo: 'c9', alvoNome: 'Sérgio Ramos' })
  })

  it('excluir uma tarefa manda para a lixeira com quem excluiu', async () => {
    const api = criarApiDemo()
    await api.excluirTarefa('t6')
    const t = (await api.lixeira()).find((i) => i.id === 't6')
    expect(t).toMatchObject({ tipo: 'tarefa', quem: 'ana@silvaprado.exemplo.br' })
    await api.lixeiraRestaurar('tarefa', 't6')
    expect((await api.tarefas(null)).some((x) => x.id === 't6')).toBe(true)
  })

  it('equipe vê só o que ela excluiu e não abre a auditoria', async () => {
    sessionStorage.setItem(CHAVE_VER_COMO, 'colaborador')
    const api = criarApiDemo()
    const itens = await api.lixeira()
    expect(itens.length).toBeGreaterThan(0)
    expect(itens.every((i) => i.quem === 'marcos@silvaprado.exemplo.br')).toBe(true)
    await expect(api.auditoria({})).rejects.toThrow(/gestor/)
  })

  it('depois de 90 dias só o fundador vê e restaura', async () => {
    sessionStorage.setItem(CHAVE_VER_COMO, 'fundador')
    const api = criarApiDemo()
    expect((await api.lixeira()).some((i) => i.id === 't13')).toBe(false)
    expect((await api.lixeira(true)).some((i) => i.id === 't13')).toBe(true)
    await api.lixeiraRestaurar('tarefa', 't13')
    sessionStorage.removeItem(CHAVE_VER_COMO)
    await api.excluirTarefa('t13')
    await api.lixeiraRestaurar('tarefa', 't13') // excluída de novo agora: volta para os 90 dias
  })
})
