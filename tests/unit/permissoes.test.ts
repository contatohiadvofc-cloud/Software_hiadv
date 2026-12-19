import {
  ACOES, IDS_MODULO, IDS_PRESET, MATRIZ_PADRAO, MODULOS, PRESETS, alternarAcao, itensPermitidos, limitarMatriz, moduloDaRota, pode,
  podeAbrirRota, podeGerirEscritorio, presetDaMatriz, resumoSensivel, validarConvite, validarMudanca,
  type MembroAcesso, type PerfilAcesso,
} from '../../src/data/permissoes'

const ESC = 'esc-lanhi'
const OUTRO = 'esc-outro'
const base = { escritorioId: ESC, ativo: true, permissoes: {} }
const fundador: PerfilAcesso = { ...base, email: 'felipe@exemplo.br', papel: 'master', fundador: true }
const code: PerfilAcesso = { ...base, email: 'deividy@exemplo.br', papel: 'code', fundador: true }
const adm: PerfilAcesso = { ...base, email: 'ana@exemplo.br', papel: 'master', fundador: false }
const equipe = (permissoes = {}): PerfilAcesso => ({ ...base, email: 'bia@exemplo.br', papel: 'colaborador', fundador: false, permissoes })
const parceiro = (permissoes = {}): PerfilAcesso => ({ ...base, email: 'par@exemplo.br', papel: 'parceiro', fundador: false, permissoes })

describe('pode: fundador', () => {
  it('pode tudo, em qualquer escritório (Felipe com acesso_code igual ao Deividy)', () => {
    for (const pf of [fundador, code]) for (const m of MODULOS) for (const a of m.acoes) {
      expect(pode(pf, m.id, a)).toBe(true)
      expect(pode(pf, m.id, a, { escritorioId: OUTRO })).toBe(true)
    }
  })
  it('fundador desativado não pode nada', () => {
    expect(pode({ ...fundador, ativo: false }, 'clientes', 'ver')).toBe(false)
  })
})

describe('pode: ADM do escritório', () => {
  it('tudo no próprio escritório', () => {
    for (const m of MODULOS) for (const a of m.acoes) expect(pode(adm, m.id, a, { escritorioId: ESC })).toBe(true)
  })
  it('nada em outro escritório', () => {
    for (const m of MODULOS) for (const a of m.acoes) expect(pode(adm, m.id, a, { escritorioId: OUTRO })).toBe(false)
  })
  it('sem escritório definido, nada', () => {
    expect(pode({ ...adm, escritorioId: null }, 'clientes', 'ver')).toBe(false)
  })
})

describe('pode: equipe', () => {
  it('padrão negar: sem nada liberado só vê o Seu dia', () => {
    const pf = equipe()
    for (const m of MODULOS) for (const a of m.acoes) expect(pode(pf, m.id, a)).toBe(m.id === 'seu_dia' && a === 'ver')
  })
  it('vê só o que foi liberado, na ação liberada', () => {
    const pf = equipe({ clientes: { acoes: ['ver'], escopo: 'todos' } })
    expect(pode(pf, 'clientes', 'ver')).toBe(true)
    expect(pode(pf, 'clientes', 'editar')).toBe(false)
    expect(pode(pf, 'financeiro', 'ver')).toBe(false)
  })
  it('nunca o módulo Equipe e acessos, mesmo se gravado', () => {
    expect(pode(equipe({ equipe: { acoes: ['ver', 'editar'], escopo: 'todos' } }), 'equipe', 'ver')).toBe(false)
  })
  it('escopo "só os meus" confere o dono do registro', () => {
    const pf = equipe({ casos: { acoes: ['ver', 'editar'], escopo: 'meus' } })
    expect(pode(pf, 'casos', 'ver')).toBe(true) // lista: o servidor filtra
    expect(pode(pf, 'casos', 'editar', { responsavel: 'BIA@exemplo.br' })).toBe(true)
    expect(pode(pf, 'casos', 'editar', { responsaveis: ['x@y.br', 'bia@exemplo.br'] })).toBe(true)
    expect(pode(pf, 'casos', 'editar', { criadoPor: 'bia@exemplo.br' })).toBe(true)
    expect(pode(pf, 'casos', 'editar', { responsavel: 'outra@exemplo.br' })).toBe(false)
  })
  it('liberado não vale em registro de outro escritório', () => {
    const pf = equipe({ clientes: { acoes: ['ver'], escopo: 'todos' } })
    expect(pode(pf, 'clientes', 'ver', { escritorioId: OUTRO })).toBe(false)
  })
  it('ação que o módulo não tem é sempre não', () => {
    expect(pode(adm, 'seu_dia', 'excluir')).toBe(false)
    expect(pode(fundador, 'relatorios', 'criar')).toBe(false)
  })
  it('desativado ou sem papel não pode nada', () => {
    expect(pode({ ...equipe(PRESETS.advogado.matriz), ativo: false }, 'clientes', 'ver')).toBe(false)
    expect(pode({ ...equipe(PRESETS.advogado.matriz), papel: null }, 'clientes', 'ver')).toBe(false)
    expect(pode(null, 'seu_dia', 'ver')).toBe(false)
  })
})

describe('pode: parceiro (mais restrito)', () => {
  const tudo = Object.fromEntries(IDS_MODULO.map((m) => [m, { acoes: [...ACOES], escopo: 'todos' as const }]))
  it('mesmo com tudo gravado, nunca financeiro, relatórios, configurações, integrações, exportar, atendimentos', () => {
    const pf = parceiro(tudo)
    for (const m of ['financeiro', 'relatorios', 'configuracoes', 'integracoes', 'exportar', 'equipe', 'atendimentos', 'horas', 'ia'] as const) {
      expect(pode(pf, m, 'ver')).toBe(false)
    }
  })
  it('nunca exclui nem exporta, e sempre só os próprios registros', () => {
    const pf = parceiro(tudo)
    expect(pode(pf, 'clientes', 'excluir')).toBe(false)
    expect(pode(pf, 'clientes', 'exportar')).toBe(false)
    expect(pode(pf, 'clientes', 'ver', { responsavel: 'par@exemplo.br' })).toBe(true)
    expect(pode(pf, 'clientes', 'ver', { responsavel: 'outra@exemplo.br' })).toBe(false)
  })
})

describe('presets', () => {
  it('nenhum preset libera Equipe e acessos; o padrão de convite não libera nada sensível', () => {
    for (const id of IDS_PRESET) expect(PRESETS[id].matriz.equipe).toBeUndefined()
    expect(resumoSensivel(MATRIZ_PADRAO)).toBe('Não libera nada sensível.')
  })
  it('só o Financeiro libera o financeiro', () => {
    for (const id of IDS_PRESET) expect(!!PRESETS[id].matriz.financeiro).toBe(id === 'financeiro')
  })
  it('Somente leitura só tem "ver"', () => {
    for (const perm of Object.values(PRESETS.leitura.matriz)) expect(perm!.acoes).toEqual(['ver'])
  })
  it('presetDaMatriz reconhece cada preset e cai em personalizado', () => {
    for (const id of IDS_PRESET.filter((x) => x !== 'personalizado')) expect(presetDaMatriz('colaborador', PRESETS[id].matriz)).toBe(id)
    expect(presetDaMatriz('colaborador', { clientes: { acoes: ['ver'], escopo: 'meus' } })).toBe('personalizado')
  })
  it('resumo aponta o que é sensível', () => {
    expect(resumoSensivel(PRESETS.financeiro.matriz)).toMatch(/Financeiro\/Honorários/)
  })
})

describe('matriz', () => {
  it('ligar uma ação liga "ver"; desligar "ver" tira o módulo', () => {
    let m = alternarAcao({}, 'clientes', 'editar', true)
    expect(m.clientes).toEqual({ acoes: ['ver', 'editar'], escopo: 'todos' })
    m = alternarAcao(m, 'clientes', 'ver', false)
    expect(m.clientes).toBeUndefined()
  })
  it('limitarMatriz remove ações que o módulo não tem', () => {
    expect(limitarMatriz('colaborador', { seu_dia: { acoes: ['ver', 'excluir'], escopo: 'meus' } })).toEqual({ seu_dia: { acoes: ['ver'], escopo: 'todos' } })
  })
})

describe('rotas e navegação', () => {
  it('rota → módulo', () => {
    expect(moduloDaRota('/financeiro')).toBe('financeiro')
    expect(moduloDaRota('/clientes/abc')).toBe('clientes')
    expect(moduloDaRota('/area/previdenciario')).toBe('casos')
    expect(moduloDaRota('/biblioteca')).toBe('documentos')
    expect(moduloDaRota('/wiki')).toBe('documentos')
    expect(moduloDaRota('/configuracoes')).toBeNull()
    expect(moduloDaRota('/areas')).toBeNull()
    expect(moduloDaRota('/financeiros')).toBeNull()
  })
  it('Central e Adesões só para fundador', () => {
    expect(podeAbrirRota(fundador, '/central')).toBe(true)
    expect(podeAbrirRota(adm, '/central')).toBe(false)
    expect(podeAbrirRota(adm, '/adesoes')).toBe(false)
    expect(podeAbrirRota(equipe(), '/central/manuais')).toBe(false)
  })
  it('itensPermitidos esconde o que não foi liberado e mantém a ordem', () => {
    const itens = [{ to: '/seu-dia' }, { to: '/tarefas' }, { to: '/conversas' }, { to: '/clientes' }, { to: '/areas' }, { to: '/financeiro' }, { to: '/indicar' }]
    expect(itensPermitidos(equipe({ clientes: { acoes: ['ver'], escopo: 'todos' } }), itens).map((i) => i.to)).toEqual(['/seu-dia', '/clientes', '/areas', '/indicar'])
    expect(itensPermitidos(adm, itens)).toHaveLength(itens.length)
    expect(itensPermitidos(null, itens)).toEqual([])
    expect(itensPermitidos(equipe(), [{ modulo: 'financeiro' as const }, { modulo: null }])).toEqual([{ modulo: null }])
  })
})

describe('gestão', () => {
  const membros: MembroAcesso[] = [
    { email: 'ana@exemplo.br', nome: 'Ana', papel: 'master', fundador: false, ativo: true, preset: 'personalizado', permissoes: {}, ultimoAcesso: null },
    { email: 'bia@exemplo.br', nome: 'Bia', papel: 'colaborador', fundador: false, ativo: true, preset: 'advogado', permissoes: {}, ultimoAcesso: null },
    { email: 'felipe@exemplo.br', nome: 'Felipe', papel: 'master', fundador: true, ativo: true, preset: 'personalizado', permissoes: {}, ultimoAcesso: null },
  ]
  it('ADM gere só o próprio escritório; fundador, qualquer um', () => {
    expect(podeGerirEscritorio(adm, ESC)).toBe(true)
    expect(podeGerirEscritorio(adm, OUTRO)).toBe(false)
    expect(podeGerirEscritorio(fundador, OUTRO)).toBe(true)
    expect(podeGerirEscritorio(equipe(), ESC)).toBe(false)
  })
  it('último ADM não se rebaixa nem se desativa', () => {
    const so = membros.filter((m) => m.email !== 'felipe@exemplo.br')
    expect(validarMudanca(so[0]!, so, adm, { papel: 'colaborador' })).toMatch(/pelo menos um ADM/)
    expect(validarMudanca(so[0]!, so, adm, { ativo: false })).toMatch(/pelo menos um ADM/)
    expect(validarMudanca(membros[0]!, membros, adm, { papel: 'colaborador' })).toBeNull()
  })
  it('ADM não altera fundador nem dá papel de fundador', () => {
    expect(validarMudanca(membros[2]!, membros, adm, { ativo: false })).toMatch(/administração do HiAdv/)
    expect(validarMudanca(membros[1]!, membros, adm, { papel: 'code' })).toMatch(/fundador/)
    expect(validarMudanca(membros[2]!, membros, fundador, { papel: 'master' })).toBeNull()
  })
  it('convite valida e-mail, nome e repetido', () => {
    const c = { email: 'nova@exemplo.br', nome: 'Nova', papel: 'colaborador' as const, preset: 'estagiario' as const, permissoes: {} }
    expect(validarConvite(c, membros)).toBeNull()
    expect(validarConvite({ ...c, email: 'x' }, membros)).toMatch(/e-mail/)
    expect(validarConvite({ ...c, nome: ' ' }, membros)).toMatch(/nome/)
    expect(validarConvite({ ...c, email: 'BIA@exemplo.br ' }, membros)).toMatch(/já está/)
  })
})
