/**
 * Controladoria de acessos do HiAdv (modelo declarativo, sem efeitos).
 *
 * Hierarquia:
 * - FUNDADOR (papel 'code' ou acesso_code: Deividy e Felipe): tudo, em qualquer escritório.
 * - ADM do escritório (papel 'master'): tudo, mas só no próprio escritório.
 * - EQUIPE ('colaborador'): só o que o ADM liberou. Padrão: negar.
 * - PARCEIRO ('parceiro'): como a equipe, porém com teto menor (nunca vê áreas sensíveis do escritório,
 *   nunca exclui nem exporta, e sempre só os próprios registros).
 *
 * A trava de verdade fica no servidor (docs/sql/hiadv26-acessos.sql, função hiadv_pode). Aqui o app
 * só esconde o que a pessoa não pode usar, para não mostrar tela quebrada.
 */
import type { Papel } from './api'

export const ACOES = ['ver', 'criar', 'editar', 'excluir', 'exportar'] as const
export type Acao = (typeof ACOES)[number]
export type Escopo = 'todos' | 'meus'
export const NOMES_ACAO: Record<Acao, string> = { ver: 'Ver', criar: 'Criar', editar: 'Editar', excluir: 'Excluir/arquivar', exportar: 'Exportar' }
export const NOMES_ESCOPO: Record<Escopo, string> = { todos: 'Todos do escritório', meus: 'Só os meus/atribuídos' }

export type Modulo =
  | 'seu_dia' | 'atendimentos' | 'clientes' | 'casos' | 'tarefas' | 'agenda' | 'publicacoes' | 'conversas' | 'chamadas'
  | 'documentos' | 'financeiro' | 'relatorios' | 'horas' | 'configuracoes' | 'equipe' | 'integracoes' | 'ia' | 'exportar' | 'portal'

export type InfoModulo = {
  id: Modulo
  nome: string
  /** Uma linha do que o módulo libera (aparece na matriz). */
  dica: string
  /** Ações que fazem sentido neste módulo. */
  acoes: readonly Acao[]
  /** Dados sensíveis (laudos, dinheiro, chaves, exportação): nunca vêm ligados por padrão. */
  sensivel: boolean
  /** Só o ADM e o fundador, nunca liberável para a equipe. */
  soAdm?: boolean
  /** Parceiro pode receber este módulo (sempre limitado aos próprios registros). */
  parceiro: boolean
  /** Aceita "só os meus/atribuídos". */
  temEscopo: boolean
}

const VCEX: readonly Acao[] = ['ver', 'criar', 'editar', 'excluir']
export const MODULOS: readonly InfoModulo[] = [
  { id: 'seu_dia', nome: 'Seu dia', dica: 'A tela inicial com o que é da pessoa hoje.', acoes: ['ver'], sensivel: false, parceiro: true, temEscopo: false },
  { id: 'atendimentos', nome: 'Atendimentos/Leads', dica: 'Contatos novos, triagem comercial e conversão em cliente.', acoes: [...VCEX, 'exportar'], sensivel: false, parceiro: false, temEscopo: true },
  { id: 'clientes', nome: 'Clientes', dica: 'Ficha do cliente, dados pessoais e contatos.', acoes: [...VCEX, 'exportar'], sensivel: true, parceiro: true, temEscopo: true },
  { id: 'casos', nome: 'Casos/Quadro', dica: 'Casos por área, fases, laudos, CNIS e perícias.', acoes: [...VCEX, 'exportar'], sensivel: true, parceiro: true, temEscopo: true },
  { id: 'tarefas', nome: 'Tarefas', dica: 'Tarefas da equipe e passagem de bastão.', acoes: VCEX, sensivel: false, parceiro: true, temEscopo: true },
  { id: 'agenda', nome: 'Agenda', dica: 'Compromissos, perícias e audiências.', acoes: VCEX, sensivel: false, parceiro: true, temEscopo: true },
  { id: 'publicacoes', nome: 'Publicações/Prazos', dica: 'Intimações das OABs e contagem de prazos.', acoes: ['ver', 'criar', 'editar'], sensivel: false, parceiro: false, temEscopo: false },
  { id: 'conversas', nome: 'Conversas', dica: 'Chat interno da equipe e grupos.', acoes: VCEX, sensivel: false, parceiro: true, temEscopo: false },
  { id: 'chamadas', nome: 'Chamadas', dica: 'Chamadas de voz e vídeo e reuniões transcritas.', acoes: ['ver', 'criar'], sensivel: false, parceiro: true, temEscopo: false },
  { id: 'documentos', nome: 'Documentos/Wiki', dica: 'Wiki (teses e modelos) e documentos gerados.', acoes: [...VCEX, 'exportar'], sensivel: true, parceiro: true, temEscopo: true },
  { id: 'financeiro', nome: 'Financeiro/Honorários', dica: 'Honorários, parcelas, entradas e saídas.', acoes: [...VCEX, 'exportar'], sensivel: true, parceiro: false, temEscopo: true },
  { id: 'relatorios', nome: 'Relatórios', dica: 'Funil, gargalos, tempo por área e carga por pessoa.', acoes: ['ver', 'exportar'], sensivel: true, parceiro: false, temEscopo: false },
  { id: 'horas', nome: 'Horas', dica: 'Horas trabalhadas por cliente.', acoes: VCEX, sensivel: false, parceiro: false, temEscopo: true },
  { id: 'configuracoes', nome: 'Configurações do escritório', dica: 'Contato, OABs, áreas e regras de atenção.', acoes: ['ver', 'editar'], sensivel: true, parceiro: false, temEscopo: false },
  { id: 'equipe', nome: 'Equipe e acessos', dica: 'Convidar, mudar papel, liberar e desativar pessoas.', acoes: VCEX, sensivel: true, soAdm: true, parceiro: false, temEscopo: false },
  { id: 'integracoes', nome: 'Integrações', dica: 'Chaves e contas ligadas (Google, IA, assinatura).', acoes: ['ver', 'editar'], sensivel: true, parceiro: false, temEscopo: false },
  { id: 'ia', nome: 'IA/Sara', dica: 'Pedir ações e textos à IA do escritório.', acoes: ['ver', 'criar'], sensivel: false, parceiro: false, temEscopo: false },
  { id: 'exportar', nome: 'Exportar dados', dica: 'Baixar tabelas inteiras do escritório.', acoes: ['ver', 'exportar'], sensivel: true, parceiro: false, temEscopo: false },
  { id: 'portal', nome: 'Meu Processo/portal', dica: 'Suporte ao cliente e link de acompanhamento.', acoes: ['ver', 'criar', 'editar'], sensivel: false, parceiro: false, temEscopo: true },
]
export const IDS_MODULO = MODULOS.map((m) => m.id)
export const infoModulo = (id: Modulo) => MODULOS.find((m) => m.id === id)!

export type Permissao = { acoes: Acao[]; escopo: Escopo }
export type Matriz = Partial<Record<Modulo, Permissao>>

export type PresetId = 'advogado' | 'estagiario' | 'atendimento' | 'financeiro' | 'leitura' | 'personalizado'

const p = (acoes: Acao[], escopo: Escopo = 'todos'): Permissao => ({ acoes, escopo })
export const PRESETS: Record<PresetId, { nome: string; resumo: string; matriz: Matriz }> = {
  advogado: {
    nome: 'Advogado(a)', resumo: 'Trabalha todos os casos e clientes. Não vê financeiro, relatórios, integrações nem exportação.',
    matriz: {
      seu_dia: p(['ver']), atendimentos: p(['ver', 'criar', 'editar']), clientes: p(['ver', 'criar', 'editar']), casos: p(['ver', 'criar', 'editar']),
      tarefas: p(['ver', 'criar', 'editar', 'excluir']), agenda: p(['ver', 'criar', 'editar', 'excluir']), publicacoes: p(['ver', 'criar', 'editar']),
      conversas: p(['ver', 'criar', 'editar']), chamadas: p(['ver', 'criar']), documentos: p(['ver', 'criar', 'editar']),
      horas: p(['ver', 'criar', 'editar'], 'meus'), ia: p(['ver', 'criar']), portal: p(['ver', 'criar', 'editar']),
    },
  },
  estagiario: {
    nome: 'Estagiário(a)', resumo: 'Vê clientes e trabalha só nos casos e tarefas atribuídos a ele. Nada de excluir.',
    matriz: {
      seu_dia: p(['ver']), clientes: p(['ver'], 'meus'), casos: p(['ver', 'editar'], 'meus'), tarefas: p(['ver', 'criar', 'editar'], 'meus'),
      agenda: p(['ver', 'criar'], 'meus'), publicacoes: p(['ver']), conversas: p(['ver', 'criar']), chamadas: p(['ver', 'criar']),
      documentos: p(['ver', 'criar'], 'meus'), horas: p(['ver', 'criar'], 'meus'),
    },
  },
  atendimento: {
    nome: 'Atendimento/Comercial', resumo: 'Atende leads, cadastra clientes e agenda. Não vê casos nem dinheiro.',
    matriz: {
      seu_dia: p(['ver']), atendimentos: p(['ver', 'criar', 'editar']), clientes: p(['ver', 'criar', 'editar']), agenda: p(['ver', 'criar', 'editar']),
      tarefas: p(['ver', 'criar', 'editar'], 'meus'), conversas: p(['ver', 'criar']), chamadas: p(['ver', 'criar']), documentos: p(['ver']),
      portal: p(['ver', 'criar']),
    },
  },
  financeiro: {
    nome: 'Financeiro', resumo: 'Cuida de honorários, parcelas e relatórios. Vê clientes, não mexe em casos.',
    matriz: {
      seu_dia: p(['ver']), clientes: p(['ver']), financeiro: p(['ver', 'criar', 'editar', 'exportar']), relatorios: p(['ver', 'exportar']),
      horas: p(['ver']), tarefas: p(['ver', 'criar', 'editar'], 'meus'), conversas: p(['ver', 'criar']), chamadas: p(['ver', 'criar']),
    },
  },
  leitura: {
    nome: 'Somente leitura', resumo: 'Vê clientes, casos, tarefas e agenda, sem alterar nada.',
    matriz: {
      seu_dia: p(['ver']), clientes: p(['ver']), casos: p(['ver']), tarefas: p(['ver']), agenda: p(['ver']), publicacoes: p(['ver']),
      conversas: p(['ver']), documentos: p(['ver']),
    },
  },
  personalizado: { nome: 'Personalizado', resumo: 'O ADM liga e desliga cada módulo e ação.', matriz: {} },
}
export const IDS_PRESET = Object.keys(PRESETS) as PresetId[]

/** O que uma pessoa nova da equipe recebe se o ADM não escolher nada: o mínimo, sem nada sensível. */
export const MATRIZ_PADRAO: Matriz = { seu_dia: p(['ver']), tarefas: p(['ver', 'criar', 'editar'], 'meus'), conversas: p(['ver', 'criar']), chamadas: p(['ver', 'criar']) }

/**
 * Enquanto o SQL de acessos não estiver aplicado no servidor (ou para quem já trabalhava antes dele),
 * a equipe mantém o que já via: tudo menos as áreas de gestor.
 */
export const MATRIZ_LEGADO: Matriz = {
  ...PRESETS.advogado.matriz,
  horas: p(['ver', 'criar', 'editar']),
  integracoes: p(['ver']), // a tela já era aberta; mexer nas chaves continua só com o ADM
}

export type PerfilAcesso = {
  email: string
  papel: Papel | null
  /** Papel 'code' ou acesso_code ligado (Deividy e Felipe). */
  fundador: boolean
  escritorioId: string | null
  ativo: boolean
  /** Só vale para colaborador e parceiro. */
  permissoes: Matriz
}

/** Dono do registro, para o escopo "só os meus". */
export type Registro = { escritorioId?: string | null; responsavel?: string | null; responsaveis?: (string | null | undefined)[]; criadoPor?: string | null }

export const ehAdm = (pf: Pick<PerfilAcesso, 'papel' | 'fundador'> | null | undefined) => !!pf && (pf.fundador || pf.papel === 'master')

/** Limita uma matriz ao que o papel pode receber (parceiro tem teto menor; ninguém da equipe recebe módulo "só ADM"). */
export function limitarMatriz(papel: Papel | null, m: Matriz): Matriz {
  const out: Matriz = {}
  for (const info of MODULOS) {
    const atual = m[info.id]
    if (!atual || info.soAdm) continue
    if (papel === 'parceiro' && !info.parceiro) continue
    let acoes = atual.acoes.filter((a) => info.acoes.includes(a))
    if (papel === 'parceiro') acoes = acoes.filter((a) => a !== 'excluir' && a !== 'exportar')
    if (acoes.length && !acoes.includes('ver')) acoes = ['ver', ...acoes] // sem "ver" as outras ações não fazem sentido
    if (!acoes.length) continue
    const escopo: Escopo = !info.temEscopo ? 'todos' : papel === 'parceiro' ? 'meus' : atual.escopo === 'meus' ? 'meus' : 'todos'
    out[info.id] = { acoes: ACOES.filter((a) => acoes.includes(a)), escopo }
  }
  return out
}

function ehDono(email: string, r: Registro): boolean {
  const eu = email.toLowerCase()
  const donos = [r.responsavel, r.criadoPor, ...(r.responsaveis ?? [])].filter(Boolean).map((x) => String(x).toLowerCase())
  return donos.includes(eu)
}

/**
 * Pode `perfil` fazer `acao` em `modulo`? Com `registro`, confere também escritório e dono.
 * Sem perfil, sem papel ou desativado: não.
 */
export function pode(perfil: PerfilAcesso | null | undefined, modulo: Modulo, acao: Acao, registro?: Registro): boolean {
  if (!perfil || !perfil.ativo) return false
  const info = MODULOS.find((m) => m.id === modulo)
  if (!info || !info.acoes.includes(acao)) return false
  if (perfil.fundador) return true
  if (!perfil.escritorioId) return false
  if (registro?.escritorioId && registro.escritorioId !== perfil.escritorioId) return false
  if (perfil.papel === 'master') return true
  if (perfil.papel !== 'colaborador' && perfil.papel !== 'parceiro') return false
  if (modulo === 'seu_dia') return true // a tela inicial é de todos (mostra só o que é da pessoa)
  const perm = limitarMatriz(perfil.papel, perfil.permissoes)[modulo]
  if (!perm || !perm.acoes.includes(acao)) return false
  if (perm.escopo === 'meus' && registro && !ehDono(perfil.email, registro)) return false
  return true
}

/** Fundador pode ajustar acessos de qualquer escritório; ADM só do próprio. */
export function podeGerirEscritorio(perfil: PerfilAcesso | null | undefined, escritorioId: string | null | undefined): boolean {
  if (!perfil || !perfil.ativo || !escritorioId) return false
  if (perfil.fundador) return true
  return perfil.papel === 'master' && perfil.escritorioId === escritorioId
}

/** Qual módulo cada tela usa (null = sempre aberta para quem está logado). */
export function moduloDaRota(caminho: string): Modulo | null {
  const c = caminho.split(/[?#]/)[0]!
  const em = (r: string) => c === r || c.startsWith(r + '/')
  if (em('/seu-dia')) return 'seu_dia'
  if (em('/atendimentos')) return 'atendimentos'
  if (em('/clientes')) return 'clientes'
  if (c === '/processos') return 'casos' // carteira; a ficha /processos/$id continua como antes
  if (c.startsWith('/area/')) return 'casos' // "/areas" é a tela "Mais" do celular: aberta, só a lista de áreas some
  if (em('/tarefas')) return 'tarefas'
  if (em('/agenda')) return 'agenda'
  if (em('/publicacoes')) return 'publicacoes'
  if (em('/conversas')) return 'conversas'
  if (em('/wiki') || em('/biblioteca')) return 'documentos'
  if (em('/financeiro')) return 'financeiro'
  if (em('/relatorios')) return 'relatorios'
  if (em('/integracoes')) return 'integracoes'
  if (em('/suporte')) return 'portal'
  if (em('/inss')) return 'casos'
  if (em('/pecas')) return 'casos'
  return null
}

/** Telas da administração do HiAdv: só fundador. */
export const rotaSoFundador = (caminho: string) => /^\/(central|adesoes)(\/|$)/.test(caminho)

/** A pessoa pode abrir esta tela? */
export function podeAbrirRota(perfil: PerfilAcesso | null | undefined, caminho: string): boolean {
  if (!perfil || !perfil.ativo) return false
  if (rotaSoFundador(caminho)) return perfil.fundador
  const m = moduloDaRota(caminho)
  return m ? pode(perfil, m, 'ver') : true
}

/**
 * Filtro dos itens de menu, barra inferior e atalhos: devolve só os que a pessoa pode abrir.
 * Não muda ordem nem layout. Cada item precisa de `to` (rota) ou `modulo`.
 */
export function itensPermitidos<T extends { to?: string; rota?: string; modulo?: Modulo | null }>(perfil: PerfilAcesso | null | undefined, itens: readonly T[]): T[] {
  if (!perfil || !perfil.ativo) return []
  return itens.filter((it) => {
    if (it.modulo) return pode(perfil, it.modulo, 'ver')
    const r = it.to ?? it.rota
    return r ? podeAbrirRota(perfil, r) : true
  })
}

/** Qual preset bate exatamente com a matriz (ou "personalizado"). */
export function presetDaMatriz(papel: Papel | null, m: Matriz): PresetId {
  const alvo = JSON.stringify(limitarMatriz(papel, m))
  for (const id of IDS_PRESET) {
    if (id === 'personalizado') continue
    if (JSON.stringify(limitarMatriz(papel, PRESETS[id].matriz)) === alvo) return id
  }
  return 'personalizado'
}

/** Liga ou desliga uma ação na matriz (desligar "ver" tira o módulo todo; ligar outra ação liga "ver"). */
export function alternarAcao(m: Matriz, modulo: Modulo, acao: Acao, ligar: boolean): Matriz {
  const atual = m[modulo] ?? { acoes: [], escopo: 'todos' as Escopo }
  let acoes = ligar ? [...new Set([...atual.acoes, acao])] : atual.acoes.filter((a) => a !== acao)
  if (!ligar && acao === 'ver') acoes = []
  if (ligar && acao !== 'ver' && !acoes.includes('ver')) acoes.push('ver')
  const out = { ...m }
  if (acoes.length) out[modulo] = { acoes: ACOES.filter((a) => acoes.includes(a)), escopo: atual.escopo }
  else delete out[modulo]
  return out
}

/** Frase curta para o aviso do preset: o que libera de sensível. */
export function resumoSensivel(m: Matriz): string {
  const s = MODULOS.filter((x) => x.sensivel && m[x.id]?.acoes.length).map((x) => x.nome)
  return s.length ? `Libera dados sensíveis: ${s.join(', ')}.` : 'Não libera nada sensível.'
}

/** Membro da equipe na tela "Equipe e acessos". */
export type MembroAcesso = {
  email: string
  nome: string
  papel: Papel
  fundador: boolean
  ativo: boolean
  preset: PresetId
  permissoes: Matriz
  ultimoAcesso: string | null
}
export type ConviteMembro = { email: string; nome: string; papel: 'master' | 'colaborador' | 'parceiro'; preset: PresetId; permissoes: Matriz }
export type AjusteMembro = { papel: 'master' | 'colaborador' | 'parceiro'; preset: PresetId; permissoes: Matriz }

export const NOMES_PAPEL: Record<Papel, string> = { code: 'Fundador', master: 'ADM do escritório', colaborador: 'Equipe', parceiro: 'Parceiro' }

/** Regras que a tela confere antes de mandar ao servidor (o servidor confere de novo). */
export function validarMudanca(alvo: MembroAcesso, membros: MembroAcesso[], quem: PerfilAcesso, nova: { papel?: Papel; ativo?: boolean }): string | null {
  if (alvo.fundador && !quem.fundador) return 'O acesso de fundador só é alterado pela administração do HiAdv.'
  if (nova.papel === 'code') return 'O papel de fundador não é dado por aqui.'
  const deixaDeSerAdm = alvo.papel === 'master' && ((nova.papel && nova.papel !== 'master') || nova.ativo === false)
  if (deixaDeSerAdm) {
    const outros = membros.filter((m) => m.email !== alvo.email && m.papel === 'master' && m.ativo).length
    if (outros === 0) return 'O escritório precisa de pelo menos um ADM ativo. Promova outra pessoa antes.'
  }
  return null
}

export function validarConvite(c: ConviteMembro, membros: MembroAcesso[]): string | null {
  const email = c.email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Escreva um e-mail válido.'
  if (c.nome.trim().length < 2) return 'Escreva o nome da pessoa.'
  if (membros.some((m) => m.email === email)) return 'Essa pessoa já está na equipe.'
  return null
}
