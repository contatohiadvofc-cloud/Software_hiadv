import { RECURSO_RECRUTAMENTO } from '../lib/recursos'
/**
 * Lista única das telas do HiAdv usada pela lateral (computador), pela barra inferior e pela tela "Mais" (celular).
 * Quem vê cada item por papel NÃO é decidido aqui: todo filtro passa por `filtrarNavegacao`, o ponto único
 * onde entra o `itensPermitidos` de src/data/permissoes.ts quando ele existir.
 */
export type Grupo = 'principal' | 'escritorio' | 'ferramentas' | 'conta'

export type ItemNav = {
  id: string
  rota: string
  rotulo: string
  /** Texto mais longo para a lista "Mais" do celular. */
  descricao?: string
  grupo: Grupo
  /** Caminho SVG (viewBox 24). */
  icone: string
  /** Regra já existente (plano contratado, Coder): mantida só para não mostrar o que a pessoa não pode abrir. */
  exige?: 'gestor' | 'code' | { recurso: string; gestor?: boolean }
}

export const ICONES = {
  dia: 'M12 3v2M12 19v2M5 12H3M21 12h-2M6.3 6.3 4.9 4.9M19.1 19.1l-1.4-1.4M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  atendimentos: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM8 9h8M8 13h5',
  tarefas: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9',
  agenda: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  clientes: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  conversas: 'M21 11.5a8.4 8.4 0 0 1-9 8.4 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.2A8.4 8.4 0 1 1 21 11.5z',
  publicacoes: 'M4 4h12l4 4v12H4zM8 10h8M8 14h8M8 18h5',
  financeiro: 'M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
  relatorios: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  suporte: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM8 9h8M8 13h5',
  recrutamento: 'M20 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2zM16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2',
  central: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z',
  adesoes: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6',
  indicar: 'M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7H8a2.5 2.5 0 0 1 0-5c3 0 4 5 4 5zM12 7h4a2.5 2.5 0 0 0 0-5c-3 0-4 5-4 5z',
  integracoes: 'M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4',
  biblioteca: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5A2.5 2.5 0 0 0 6.5 22H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15z',
  manual: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
  config: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  mais: 'M4 6h16M4 12h16M4 18h16',
  caixa: 'M22 12h-6l-2 3h-4l-2-3H2M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z',
  pecas: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5',
  processos: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM7 12h10M7 16h6',
  inss: 'M3 21h18M5 21V10M9 21V10M15 21V10M19 21V10M2 10l10-6 10 6z',
} as const

const TODOS_ITENS: ItemNav[] = [
  { id: 'seu-dia', rota: '/seu-dia', rotulo: 'Seu dia', grupo: 'principal', icone: ICONES.dia },
  { id: 'atendimentos', rota: '/atendimentos', rotulo: 'Atendimentos', descricao: 'Atendimentos (novos contatos)', grupo: 'principal', icone: ICONES.atendimentos, exige: { recurso: 'atendimentos' } },
  { id: 'tarefas', rota: '/tarefas', rotulo: 'Tarefas', grupo: 'principal', icone: ICONES.tarefas },
  { id: 'agenda', rota: '/agenda', rotulo: 'Agenda', descricao: 'Agenda e prazos', grupo: 'principal', icone: ICONES.agenda },
  { id: 'clientes', rota: '/clientes', rotulo: 'Clientes', grupo: 'principal', icone: ICONES.clientes },
  { id: 'conversas', rota: '/conversas', rotulo: 'Conversas', grupo: 'principal', icone: ICONES.conversas },
  { id: 'caixa', rota: '/caixa', rotulo: 'Caixa de entrada', descricao: 'Caixa de entrada (tudo o que chegou)', grupo: 'escritorio', icone: ICONES.caixa },
  { id: 'processos', rota: '/processos', rotulo: 'Processos', descricao: 'Carteira de processos (todos numa tabela)', grupo: 'escritorio', icone: ICONES.processos },
  { id: 'publicacoes', rota: '/publicacoes', rotulo: 'Publicações', descricao: 'Publicações e intimações', grupo: 'escritorio', icone: ICONES.publicacoes, exige: { recurso: 'publicacoes' } },
  { id: 'pecas', rota: '/pecas', rotulo: 'Peças', descricao: 'Peças para revisar e protocolar', grupo: 'escritorio', icone: ICONES.pecas, exige: { recurso: 'redatora' } },
  { id: 'inss', rota: '/inss', rotulo: 'Painel do INSS', grupo: 'escritorio', icone: ICONES.inss, exige: { recurso: 'leitor_inss' } },
  { id: 'financeiro', rota: '/financeiro', rotulo: 'Financeiro', grupo: 'escritorio', icone: ICONES.financeiro, exige: { recurso: 'financeiro', gestor: true } },
  { id: 'relatorios', rota: '/relatorios', rotulo: 'Relatórios', grupo: 'escritorio', icone: ICONES.relatorios, exige: { recurso: 'relatorios', gestor: true } },
  { id: 'suporte', rota: '/suporte', rotulo: 'Suporte ao cliente', grupo: 'escritorio', icone: ICONES.suporte },
  { id: 'recrutamento', rota: '/recrutamento', rotulo: 'Recrutamento', grupo: 'escritorio', icone: ICONES.recrutamento },
  { id: 'central', rota: '/central', rotulo: 'Central HiAdv', grupo: 'escritorio', icone: ICONES.central, exige: 'code' },
  { id: 'adesoes', rota: '/adesoes', rotulo: 'Adesões', grupo: 'escritorio', icone: ICONES.adesoes, exige: 'code' },
  { id: 'biblioteca', rota: '/wiki', rotulo: 'Wiki', descricao: 'Teses, modelos e procedimentos', grupo: 'ferramentas', icone: ICONES.biblioteca },
  { id: 'integracoes', rota: '/integracoes', rotulo: 'Integrações', grupo: 'ferramentas', icone: ICONES.integracoes },
  { id: 'indicar', rota: '/indicar', rotulo: 'Indique o HiAdv', grupo: 'ferramentas', icone: ICONES.indicar },
  { id: 'seu-hiadv', rota: '/seu-hiadv', rotulo: 'Seu HiAdv', descricao: 'Suporte, implantação e pagamentos do plano', grupo: 'conta', icone: ICONES.manual, exige: 'gestor' },
  { id: 'manual', rota: '/manual', rotulo: 'Ajuda e manual', grupo: 'conta', icone: ICONES.manual },
  { id: 'configuracoes', rota: '/configuracoes', rotulo: 'Configurações', grupo: 'conta', icone: ICONES.config },
]

/** Itens do menu (sem os recursos congelados em src/lib/recursos.ts). */
export const ITENS_NAV: ItemNav[] = TODOS_ITENS.filter((it) => RECURSO_RECRUTAMENTO || it.id !== 'recrutamento')

export const TITULO_GRUPO: Record<Grupo, string> = { principal: 'Principal', escritorio: 'Escritório', ferramentas: 'Ferramentas', conta: 'Conta e ajuda' }

/** Itens fixos da barra inferior do celular (o último botão é sempre "Mais"). */
export const BARRA_INFERIOR = ['seu-dia', 'tarefas', 'conversas', 'clientes'] as const

export type ContextoNav = { gestor: boolean; code: boolean; pode: (recurso: string) => boolean; papel?: string }

/** Filtro que já existia (plano e Coder). */
function passaRegra(it: ItemNav, c: ContextoNav) {
  const e = it.exige
  if (!e) return true
  if (e === 'code') return c.code
  if (e === 'gestor') return c.gestor
  return c.pode(e.recurso) && (!e.gestor || c.gestor)
}

/**
 * PONTO ÚNICO DE FILTRO POR PAPEL. Quando src/data/permissoes.ts exportar `itensPermitidos`,
 * troque `filtroDoPapel` por ele (ex.: `registrarFiltroDoPapel((ids) => itensPermitidos(papel, ids))`).
 */
type FiltroPapel = (ids: string[], c: ContextoNav) => string[]
let filtroDoPapel: FiltroPapel = (ids) => ids
export function registrarFiltroDoPapel(f: FiltroPapel) { filtroDoPapel = f }

export function filtrarNavegacao(c: ContextoNav, itens: ItemNav[] = ITENS_NAV): ItemNav[] {
  const base = itens.filter((it) => passaRegra(it, c))
  const ok = new Set(filtroDoPapel(base.map((it) => it.id), c))
  return base.filter((it) => ok.has(it.id))
}

/** Tela atual pertence a qual item da barra inferior? (as telas fora da barra marcam "Mais"). */
export function itemDaBarra(caminho: string): string {
  for (const id of BARRA_INFERIOR) {
    const it = ITENS_NAV.find((i) => i.id === id)!
    if (caminho === it.rota || caminho.startsWith(it.rota + '/')) return id
  }
  return 'mais'
}
