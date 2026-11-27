import { describe, expect, it } from 'vitest'
import { filtrarNavegacao, itemDaBarra, ITENS_NAV, registrarFiltroDoPapel } from '../../src/shell/navItens'
import { juntarRecente, lerRecentes, MAX_RECENTES } from '../../src/lib/buscasRecentes'
import { temaEfetivo } from '../../src/lib/tema'
import { errosAdesao, mascaraWhatsapp, type FormAdesao } from '../../src/data/adesao'
import { distanciaPuxada } from '../../src/shell/PuxarParaAtualizar'
import { faltaNoLogin } from '../../src/routes/Login'
import { tituloDasTelas } from '../../src/app'

const ctx = (o: Partial<{ gestor: boolean; code: boolean; recursos: string[] }> = {}) => ({
  gestor: !!o.gestor, code: !!o.code, pode: (r: string) => (o.recursos ?? ['financeiro', 'relatorios', 'publicacoes', 'atendimentos']).includes(r),
})

describe('navegação única (lateral, barra inferior e Mais)', () => {
  it('Financeiro e Relatórios ficam no grupo Escritório, não em "Sara"', () => {
    expect(ITENS_NAV.find((i) => i.id === 'financeiro')!.grupo).toBe('escritorio')
    expect(ITENS_NAV.find((i) => i.id === 'relatorios')!.grupo).toBe('escritorio')
  })
  it('mantém as regras de plano e Coder', () => {
    const ids = (c: ReturnType<typeof ctx>) => filtrarNavegacao(c).map((i) => i.id)
    expect(ids(ctx())).not.toContain('financeiro')
    expect(ids(ctx({ gestor: true }))).toContain('financeiro')
    expect(ids(ctx({ gestor: true, recursos: [] }))).not.toContain('financeiro')
    expect(ids(ctx())).not.toContain('central')
    expect(ids(ctx({ code: true }))).toContain('central')
    expect(ids(ctx())).toEqual(expect.arrayContaining(['agenda', 'configuracoes', 'manual', 'suporte']))
  })
  it('o filtro por papel é um ponto único e plugável', () => {
    registrarFiltroDoPapel((ids) => ids.filter((i) => i !== 'recrutamento'))
    expect(filtrarNavegacao(ctx()).map((i) => i.id)).not.toContain('recrutamento')
    registrarFiltroDoPapel((ids) => ids)
  })
  it('telas fora da barra marcam "Mais"', () => {
    expect(itemDaBarra('/seu-dia')).toBe('seu-dia')
    expect(itemDaBarra('/clientes/abc')).toBe('clientes')
    expect(itemDaBarra('/agenda')).toBe('mais')
    expect(itemDaBarra('/configuracoes')).toBe('mais')
  })
})

describe('busca: recentes', () => {
  it('põe no topo, sem repetir e com limite', () => {
    let l: string[] = []
    for (const t of ['ana', 'bruno', 'ANA', 'c', 'carla', 'd1', 'e1', 'f1', 'g1']) l = juntarRecente(l, t)
    expect(l[0]).toBe('g1')
    expect(l.filter((x) => x.toLowerCase() === 'ana')).toHaveLength(1)
    expect(l).not.toContain('c')
    expect(l).toHaveLength(MAX_RECENTES)
  })
  it('ignora lixo no armazenamento', () => {
    expect(lerRecentes({ getItem: () => '{"x":1}' })).toEqual([])
    expect(lerRecentes({ getItem: () => 'não é json' })).toEqual([])
  })
})

describe('tema', () => {
  it('automático segue o aparelho', () => {
    expect(temaEfetivo('auto', true)).toBe('dark')
    expect(temaEfetivo('auto', false)).toBe('light')
    expect(temaEfetivo('light', true)).toBe('light')
  })
})

describe('aderir: erros por campo', () => {
  const vazio: FormAdesao = { nome: '', email: '', whatsapp: '', oab: '', escritorio: '', cidade: '', uf: '', consentimento: false }
  it('mostra todos os erros de uma vez', () => {
    expect(Object.keys(errosAdesao(vazio))).toEqual(['nome', 'email', 'whatsapp', 'consentimento'])
    expect(errosAdesao({ ...vazio, email: 'x@y' }).email).toMatch(/E-mail inválido/)
  })
  it('formulário certo não tem erro', () => {
    expect(errosAdesao({ ...vazio, nome: 'Carla', email: 'c@ex.com', whatsapp: '(49) 98888-1111', consentimento: true })).toEqual({})
  })
  it('máscara do WhatsApp', () => {
    expect(mascaraWhatsapp('49988881111')).toBe('(49) 98888-1111')
    expect(mascaraWhatsapp('4933331111')).toBe('(49) 3333-1111')
    expect(mascaraWhatsapp('49')).toBe('(49')
    expect(mascaraWhatsapp('')).toBe('')
  })
})

describe('login', () => {
  it('erro vai para o primeiro campo vazio', () => {
    expect(faltaNoLogin('', '')!.campo).toBe('email')
    expect(faltaNoLogin('a@b.c', '')!.campo).toBe('senha')
    expect(faltaNoLogin('a@b.c', 'x')).toBeNull()
  })
})

describe('título da aba e puxar para atualizar', () => {
  it('o título da tela mais interna vence', () => {
    expect(tituloDasTelas([[{ title: 'HiAdv' }], undefined, [{ title: 'Tarefas · HiAdv' }, { name: 'robots' }]])).toBe('Tarefas · HiAdv')
    expect(tituloDasTelas([])).toBe('HiAdv')
  })
  it('o puxão tem resistência e limite', () => {
    expect(distanciaPuxada(-10)).toBe(0)
    expect(distanciaPuxada(100)).toBe(50)
    expect(distanciaPuxada(1000)).toBe(110)
  })
})
