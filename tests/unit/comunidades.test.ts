import {
  acoesSelecao, alternarSelecao, comunidadeRegras, listaComunidades, naoLidasComunidades, validarDadosComunidade, type Comunidade,
} from '../../src/data/conversas'
import { conversasDemo } from '../../src/data/conversasDemo'

const base = (o: Partial<Comunidade> = {}): Comunidade => ({
  id: 'x', nome: 'Comunidade de teste', descricao: null, areas: null, soMasters: false, quemPosta: 'todos', anexos: true, audios: true, ativa: true, ordem: 0,
  ultima: null, naoLidas: 0, ultimaEm: '2026-11-01T00:00:00Z', podePostar: true, moderador: false, intervaloSeg: 0, links: true, aprovacao: false, participo: true, entrada: null, pedidos: 0, ...o,
})

describe('permissões da comunidade', () => {
  it('oficial: só o code edita e remove', () => {
    const c = base({ oficial: true })
    expect(comunidadeRegras(c, 'master')).toMatchObject({ editar: false, remover: false, gerirMembros: false })
    expect(comunidadeRegras(c, 'colaborador')).toMatchObject({ editar: false, remover: false })
    expect(comunidadeRegras(c, 'master', true)).toMatchObject({ editar: true, remover: true, gerirMembros: true })
  })
  it('não oficial: master edita e remove; colaborador só sai, silencia e fixa', () => {
    const c = base({ oficial: false })
    expect(comunidadeRegras(c, 'master')).toMatchObject({ editar: true, remover: true })
    expect(comunidadeRegras(c, 'colaborador')).toMatchObject({ editar: false, remover: false, sair: true, silenciar: true, fixar: true })
  })
  it('o que o servidor informa vale sobre a regra local', () => {
    expect(comunidadeRegras(base({ podeEditar: false, podeRemover: false }), 'master')).toMatchObject({ editar: false, remover: false })
    expect(comunidadeRegras(base({ podeEditar: true }), 'colaborador').editar).toBe(true)
  })
})

describe('lista e avisos', () => {
  it('fixadas primeiro; saí e arquivadas ficam fora', () => {
    const l = [base({ id: 'a', nome: 'B', ordem: 1 }), base({ id: 'b', nome: 'A', ordem: 2, fixadaEm: '2026-11-02T00:00:00Z' }), base({ id: 'c', ocultaEm: '2026-11-02T00:00:00Z' }), base({ id: 'd', arquivadaEm: '2026-11-02T00:00:00Z' })]
    expect(listaComunidades(l).map((c) => c.id)).toEqual(['b', 'a'])
    expect(listaComunidades(l, { arquivadas: true, ocultas: true }).map((c) => c.id)).toEqual(['d'])
  })
  it('silenciadas, que saí e arquivadas não entram no selo de não lidas', () => {
    expect(naoLidasComunidades([base({ naoLidas: 2 }), base({ naoLidas: 3, silenciadaAte: 'sempre' }), base({ naoLidas: 4, ocultaEm: '2026-11-01T00:00:00Z' }), base({ naoLidas: 5, arquivadaEm: '2026-11-01T00:00:00Z' })])).toBe(2)
  })
})

describe('seleção em massa', () => {
  it('alterna sem alterar o conjunto original', () => {
    const a = new Set(['1']); const b = alternarSelecao(a, '2'); const c = alternarSelecao(b, '1')
    expect([...a]).toEqual(['1']); expect([...b].sort()).toEqual(['1', '2']); expect([...c]).toEqual(['2'])
  })
  it('remover só se todas puderem ser removidas', () => {
    const itens = [base({ id: '1', oficial: false }), base({ id: '2', oficial: true })]
    expect(acoesSelecao(itens, 'master').remover).toBe(false)
    expect(acoesSelecao([itens[0]!], 'master').remover).toBe(true)
    expect(acoesSelecao(itens, 'master', true).remover).toBe(true)
    expect(acoesSelecao([], 'master').sair).toBe(false)
  })
})

describe('validação dos dados', () => {
  it('nome de 2 a 60 e descrição até 200', () => {
    expect(validarDadosComunidade('A', '')).toMatch(/entre 2 e 60/)
    expect(validarDadosComunidade('Mestres', 'x'.repeat(201))).toMatch(/200/)
    expect(validarDadosComunidade('Mestres', 'ok')).toBeNull()
  })
})

describe('comunidades na prévia (dados fictícios)', () => {
  it('edita, fixa, silencia, sai e arquiva com desfazer', async () => {
    const api = conversasDemo()
    const lista = await api.comLista()
    const nov = lista.find((c) => c.nome === 'Novidades do HiAdv')!
    expect(nov.oficial).toBe(true)
    await api.comEditar(nov.id, { nome: 'Novidades do HiAdv', descricao: 'Nova descrição', icone: '🔔', cor: '#2563eb' })
    expect((await api.comLista()).find((c) => c.id === nov.id)).toMatchObject({ descricao: 'Nova descrição', icone: '🔔', cor: '#2563eb' })
    await expect(api.comEditar(nov.id, { nome: 'x', descricao: '', icone: '', cor: '' })).rejects.toThrow(/entre 2 e 60/)
    await api.comPreferencia(nov.id, { fixada: true, silenciar: '8h' })
    const p = (await api.comLista()).find((c) => c.id === nov.id)!
    expect(p.fixadaEm).toBeTruthy(); expect(p.silenciadaAte).toBeTruthy()
    await api.comPreferencia(nov.id, { ocultar: true })
    expect(listaComunidades(await api.comLista()).some((c) => c.id === nov.id)).toBe(false)
    await api.comPreferencia(nov.id, { ocultar: false })
    expect(listaComunidades(await api.comLista()).some((c) => c.id === nov.id)).toBe(true)
    await expect(api.comArquivar(nov.id, true)).rejects.toThrow(/oficiais/)
    const livre = lista.find((c) => !c.oficial)!
    await api.comArquivar(livre.id, true)
    expect(listaComunidades(await api.comLista()).some((c) => c.id === livre.id)).toBe(false)
    await api.comArquivar(livre.id, false)
    expect(listaComunidades(await api.comLista()).some((c) => c.id === livre.id)).toBe(true)
    expect((await api.comMembros(nov.id)).length).toBeGreaterThan(0)
  })
})
