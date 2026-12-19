import { describe, it, expect } from 'vitest'
import {
  agrupar, casa, contarPorFiltro, deAchados, deAgenda, deConversas, deModelos, deTarefas, deTelas,
  juntarAberto, lerAbertos, guardarAbertos, MAX_ABERTOS, POR_GRUPO, type ItemBusca,
} from '../../src/data/buscaGeral'
import type { Tarefa } from '../../src/data/tarefas'
import type { Compromisso } from '../../src/data/agenda'
import type { ItemBiblioteca } from '../../src/data/escritorio'
import type { ResultadoBusca } from '../../src/data/conversas'

const tarefa = (x: Partial<Tarefa> & { id: string; titulo: string }): Tarefa => ({ detalhe: null, prazo: null, fatal: false, responsavel: null, ...x }) as Tarefa

describe('casa o termo', () => {
  it('ignora acento, maiúscula e ordem das palavras', () => {
    expect(casa('Manifestação sobre o laudo', 'manifestacao LAUDO')).toBe(true)
    expect(casa('Perícia médica', 'pericia')).toBe(true)
    expect(casa('Contestação', 'recurso')).toBe(false)
  })
  it('casa CPF e número do processo pelos dígitos', () => {
    expect(casa('CPF 123.456.789-09', '12345678909')).toBe(true)
    expect(casa('5001234-56.2026.4.04.7203', '50012345620264047203')).toBe(true)
    expect(casa('telefone 1234', '1-2')).toBe(false) // poucos dígitos não casam por número
  })
  it('termo vazio não casa nada', () => { expect(casa('qualquer', '  ')).toBe(false) })
})

describe('itens de cada fonte', () => {
  it('processo abre o próprio processo; sem processo, o cliente', () => {
    const r = deAchados([
      { tipo: 'processo', titulo: 'Rita x INSS', trecho: '', clienteId: 'c1', processoId: 'p1' },
      { tipo: 'processo', titulo: 'Sem número', trecho: '', clienteId: 'c2', processoId: null },
      { tipo: 'cliente', titulo: 'Rita Moura', trecho: 'Previdenciário', clienteId: 'c1', processoId: null },
    ])
    expect(r[0].destino).toEqual({ to: '/processos/$id', params: { id: 'p1' } })
    expect(r[1].destino).toEqual({ to: '/clientes/$id', params: { id: 'c2' } })
    expect(r[2]).toMatchObject({ tipo: 'cliente', titulo: 'Rita Moura', destino: { to: '/clientes/$id', params: { id: 'c1' } } })
  })
  it('fase 2: publicação abre o processo; caso e documento abrem o cliente', () => {
    const r = deAchados([
      { tipo: 'publicacao', titulo: 'Intimação · 5001234-56.2026.4.04.7203', trecho: '…sobre o laudo…', clienteId: 'c1', processoId: 'p1' },
      { tipo: 'caso', titulo: 'Auxílio-acidente · José', trecho: 'analise', clienteId: 'c2', processoId: null },
      { tipo: 'documento', titulo: 'Laudo.pdf', trecho: 'José', clienteId: 'c2', processoId: null },
    ])
    expect(r.map((x) => x.tipo)).toEqual(['publicacao', 'caso', 'documento'])
    expect(r[0].destino).toEqual({ to: '/processos/$id', params: { id: 'p1' } })
    expect(r[1].destino).toEqual({ to: '/clientes/$id', params: { id: 'c2' } })
    expect(agrupar(r, 'x').map((g) => g.rotulo)).toEqual(['Casos e processos', 'Publicações', 'Documentos'])
  })
  it('tarefa com prazo fatal vira prazo e abre na tela de tarefas', () => {
    const r = deTarefas([tarefa({ id: 't1', titulo: 'Contestação', detalhe: 'Bruno x Alfa', prazo: '2026-12-20', fatal: true }), tarefa({ id: 't2', titulo: 'Ligar', detalhe: 'Bruno' })], 'bruno')
    expect(r.map((x) => x.tipo)).toEqual(['prazo', 'tarefa'])
    expect(r[0].trecho).toBe('Prazo fatal 20/12 · Bruno x Alfa')
    expect(r[0].destino).toEqual({ to: '/tarefas', search: { t: 't1' } })
  })
  it('agenda traz perícia e audiência (o prazo já vem pelas tarefas)', () => {
    const c = (x: Partial<Compromisso>): Compromisso => ({ id: 'a', tipo: 'audiencia', titulo: 'Audiência', cliente: '', clienteId: null, dia: '2026-12-22', hora: '14:00', local: '', quem: '', ...x })
    const r = deAgenda([c({ id: 'p:1', tipo: 'pericia', titulo: 'Perícia médica', cliente: 'José Lima', clienteId: 'c3' }), c({ id: 't:1', tipo: 'prazo', titulo: 'Réplica', cliente: 'José Lima' })], 'jose')
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ tipo: 'pericia', trecho: '22/12 14:00 · José Lima', destino: { to: '/clientes/$id', params: { id: 'c3' } } })
  })
  it('mensagem abre a conversa certa, com o trecho do termo', () => {
    const m = { id: 'm1', conversaId: 'cv9', autor: 'a@x', texto: 'a perícia foi remarcada para terça', transcricao: null, anexo: null, criadoEm: '', tipo: 'direta', titulo: 'Rafael' } as ResultadoBusca
    const [r] = deConversas([m], 'remarcada')
    expect(r.destino).toEqual({ to: '/conversas', search: { c: 'cv9' } })
    expect(r.trecho).toContain('remarcada')
  })
  it('modelo da biblioteca casa pelo nome da peça', () => {
    const b = { id: 'b1', tipo: 'modelo', titulo: 'Inicial auxílio-acidente', area: 'Previdenciário', peca: 'Petição inicial' } as ItemBiblioteca
    expect(deModelos([b], 'peticao inicial')[0].destino).toEqual({ to: '/wiki', search: { item: 'b1' } })
  })
  it('telas e atalhos só aparecem se a pessoa vê a tela', () => {
    const telas = [{ id: 'tarefas', rota: '/tarefas', rotulo: 'Tarefas' }, { id: 'financeiro', rota: '/financeiro', rotulo: 'Financeiro' }]
    expect(deTelas(telas, 'finan').map((x) => x.titulo)).toEqual(['Financeiro'])
    expect(deTelas(telas, 'nova tarefa')[0]).toMatchObject({ tipo: 'atalho', destino: { to: '/tarefas', search: { nova: 'sim' } } })
    expect(deTelas([telas[1]], 'nova tarefa')).toEqual([])
  })
})

describe('grupos e filtros', () => {
  const it_ = (tipo: ItemBusca['tipo'], i: number, titulo = `${tipo} ${i}`): ItemBusca => ({ chave: `${tipo}:${i}`, tipo, titulo, trecho: '', destino: { to: '/x' } })
  it('em Tudo cada grupo mostra até 5 e guarda o total', () => {
    const itens = [...Array.from({ length: 8 }, (_, i) => it_('cliente', i)), it_('prazo', 1), it_('tarefa', 2)]
    const g = agrupar(itens, 'x')
    expect(g.map((x) => x.rotulo)).toEqual(['Clientes', 'Tarefas e prazos'])
    expect(g[0].itens).toHaveLength(POR_GRUPO)
    expect(g[0].total).toBe(8)
    expect(agrupar(itens, 'x', 'clientes')[0].itens).toHaveLength(8)
    expect(contarPorFiltro(itens)).toMatchObject({ tudo: 10, clientes: 8, tarefas: 2, agenda: 0 })
  })
  it('tela que começa pelo termo sobe para o topo', () => {
    const g = agrupar([it_('cliente', 1, 'Financeira Sul'), it_('tela', 1, 'Financeiro')], 'finan')
    expect(g[0].rotulo).toBe('Telas')
  })
})

describe('abertos por último', () => {
  it('guarda no máximo 6, sem repetir, e ignora lixo no armazenamento', () => {
    let l: ItemBusca[] = []
    for (let i = 0; i < 8; i++) l = juntarAberto(l, { chave: `c:${i}`, tipo: 'cliente', titulo: `C${i}`, trecho: '', destino: { to: '/clientes/$id', params: { id: String(i) } } })
    l = juntarAberto(l, l[3])
    expect(l).toHaveLength(MAX_ABERTOS)
    expect(l[0].chave).toBe('c:4')
    const mem = new Map<string, string>()
    const arm = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) } }
    guardarAbertos(l, arm)
    expect(lerAbertos(arm)).toEqual(l)
    mem.set('hiadv-abertos-recentes', JSON.stringify([{ chave: 'x', tipo: 'hack', titulo: 't', destino: { to: 'https://mal.exemplo' } }, l[0]]))
    expect(lerAbertos(arm)).toEqual([l[0]])
  })
})
