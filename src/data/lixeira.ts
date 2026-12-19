/** Lixeira (90 dias) e Auditoria visível (hiadv64). Nada é apagado: clientes, casos e tarefas excluídos ficam guardados. */

export const DIAS_LIXEIRA = 90

export type TipoLixeira = 'cliente' | 'caso' | 'tarefa'

export type ItemLixeira = {
  tipo: TipoLixeira
  id: string
  /** Nome do cliente, cliente do caso ou título da tarefa. */
  titulo: string
  /** Área/serviço do caso ou cliente da tarefa. */
  detalhe: string | null
  /** E-mail de quem excluiu. */
  quem: string | null
  /** Quando foi excluído (ISO). */
  em: string
}

export type RegistroAuditoria = {
  em: string
  quem: string
  nome: string
  tipo: string
  acao: string
  alvo: string | null
  /** Nome do cliente, caso ou tarefa quando o alvo é um deles. */
  alvoNome: string | null
}

export type FiltroAuditoria = { quem?: string | null; tipo?: string | null; de?: string | null; ate?: string | null; antes?: string | null }

export type PaginaAuditoria = { itens: RegistroAuditoria[]; pessoas: string[]; tipos: string[] }

/** Quantos registros a Auditoria traz por vez. */
export const POR_PAGINA_AUDITORIA = 50

const DIA = 864e5

/** Dias que faltam para o item sair da Lixeira (0 = sai hoje ou já saiu). */
export function diasRestantes(em: string, agora = Date.now()): number {
  const fim = new Date(em).getTime() + DIAS_LIXEIRA * DIA
  return Math.max(0, Math.ceil((fim - agora) / DIA))
}

/** Passou dos 90 dias: só o fundador ainda vê e restaura. */
export function expirado(em: string, agora = Date.now()): boolean {
  return agora - new Date(em).getTime() >= DIAS_LIXEIRA * DIA
}

export function textoRestante(em: string, agora = Date.now()): string {
  if (expirado(em, agora)) return 'Fora da lixeira'
  const d = diasRestantes(em, agora)
  if (d <= 1) return 'Último dia'
  return `Faltam ${d} dias`
}

const ROTULOS: Record<string, string> = {
  cliente: 'Cliente', caso: 'Caso', tarefa: 'Tarefa', horas: 'Horas', exportacao: 'Exportação', conector: 'Integração',
  minuta: 'Peça', acesso: 'Acesso', equipe: 'Equipe', documento: 'Documento', financeiro: 'Financeiro', honorario: 'Honorários',
}

/** Nome do tipo para a tela ("conector" vira "Integração"). Tipos novos aparecem com a primeira letra maiúscula. */
export function rotuloTipo(tipo: string): string {
  return ROTULOS[tipo] ?? (tipo ? tipo.charAt(0).toUpperCase() + tipo.slice(1).replace(/_/g, ' ') : 'Outro')
}

/** Ordena a Lixeira do mais recente para o mais antigo e separa os que já passaram dos 90 dias. */
export function separarLixeira(itens: ItemLixeira[], agora = Date.now()): { dentro: ItemLixeira[]; fora: ItemLixeira[] } {
  const ord = [...itens].sort((a, b) => b.em.localeCompare(a.em))
  return { dentro: ord.filter((i) => !expirado(i.em, agora)), fora: ord.filter((i) => expirado(i.em, agora)) }
}

/** Mesmo filtro do servidor (hiadv_auditoria), para a demonstração. Datas "de" e "ate" no formato AAAA-MM-DD, inclusivas. */
export function filtrarAuditoria(lista: RegistroAuditoria[], f: FiltroAuditoria, limite = POR_PAGINA_AUDITORIA): RegistroAuditoria[] {
  const dia = (iso: string) => new Date(new Date(iso).getTime() - 3 * 3600e3).toISOString().slice(0, 10) // São Paulo
  return [...lista]
    .sort((a, b) => b.em.localeCompare(a.em))
    .filter((r) => (!f.quem || r.quem.toLowerCase() === f.quem.toLowerCase())
      && (!f.tipo || r.tipo === f.tipo)
      && (!f.de || dia(r.em) >= f.de)
      && (!f.ate || dia(r.em) <= f.ate)
      && (!f.antes || r.em < f.antes))
    .slice(0, limite)
}
