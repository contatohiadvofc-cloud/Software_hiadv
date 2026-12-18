import { diaSP } from './seuDia'

export type Pessoa = { email: string; nome: string }
export type Tarefa = {
  id: string
  titulo: string
  detalhe: string | null
  /** AAAA-MM-DD; prazo fatal tem prioridade sobre o prazo comum */
  prazo: string | null
  fatal: boolean
  responsavel: string | null
  clienteId?: string | null
  /** Caso a que a tarefa pertence (hiadv51). */
  casoId?: string | null
  /** Conferência do prazo fatal: quem conferiu (e-mail) e quando (ISO). */
  conferidoPor?: string | null
  conferidoEm?: string | null
}
export type EdicaoTarefa = { titulo: string; detalhe: string; prazo: string; responsavel: string }
export type NovaTarefa = { titulo: string; responsavel: string; prazo: string; detalhe: string; processoId?: string | null; /** o prazo é fatal (vem de intimação) */ fatal?: boolean; /** liga a tarefa a este caso (hiadv51) */ casoId?: string | null }
export type GruposTarefas = { atrasadas: Tarefa[]; hoje: Tarefa[]; semana: Tarefa[]; depois: Tarefa[]; semData: Tarefa[] }

function somaDias(dia: string, n: number): string {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10)
}

const ordem = (a: Tarefa, b: Tarefa) => (a.prazo ?? '').localeCompare(b.prazo ?? '') || Number(b.fatal) - Number(a.fatal) || a.titulo.localeCompare(b.titulo)

/** Diferente do Seu dia, aqui nada some: o que passa de 7 dias vai para "Mais adiante". */
export function agruparTarefas(lista: Tarefa[], agora: Date = new Date()): GruposTarefas {
  const hoje = diaSP(agora)
  const limite = somaDias(hoje, 7)
  const g: GruposTarefas = { atrasadas: [], hoje: [], semana: [], depois: [], semData: [] }
  for (const t of lista) {
    if (!t.prazo) g.semData.push(t)
    else if (t.prazo < hoje) g.atrasadas.push(t)
    else if (t.prazo === hoje) g.hoje.push(t)
    else if (t.prazo <= limite) g.semana.push(t)
    else g.depois.push(t)
  }
  for (const k of Object.keys(g) as Array<keyof GruposTarefas>) g[k].sort(ordem)
  return g
}

export function nomeDe(email: string | null, equipe: Pessoa[]): string {
  if (!email) return 'Equipe'
  return equipe.find((p) => p.email === email)?.nome.split(' ')[0] ?? email.split('@')[0]
}

/** Confere antes de enviar; o servidor confere de novo. */
export function validarNovaTarefa(n: NovaTarefa, hoje: string = diaSP(new Date())): string | null {
  if (n.titulo.trim().length < 2) return 'Escreva o que precisa ser feito.'
  if (n.titulo.trim().length > 200) return 'O título passa de 200 caracteres. Use o detalhe para o resto.'
  if (n.prazo && !/^\d{4}-\d{2}-\d{2}$/.test(n.prazo)) return 'Informe uma data válida.'
  if (n.prazo && n.prazo < somaDias(hoje, -365)) return 'A data parece errada (mais de um ano atrás).'
  return null
}

/** Novo prazo ao adiar: a partir do prazo atual, ou de hoje se a tarefa está atrasada ou sem data. */
export function prazoAdiado(prazo: string | null, dias: number, hoje: string = diaSP(new Date())): string {
  const base = prazo && prazo >= hoje ? prazo : hoje
  return somaDias(base, dias)
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Busca por título ou detalhe (sem acento); responsável = e-mail, '' para "sem responsável", null para todos. */
export function filtrarTarefas(lista: Tarefa[], busca: string, responsavel: string | null = null): Tarefa[] {
  const partes = semAcento(busca.trim()).split(/\s+/).filter(Boolean)
  return lista.filter((t) => {
    if (responsavel !== null && (t.responsavel ?? '') !== responsavel) return false
    if (!partes.length) return true
    const alvo = semAcento(`${t.titulo} ${t.detalhe ?? ''}`)
    return partes.every((p) => alvo.includes(p))
  })
}

/** Tarefas por dia (AAAA-MM-DD) para a visão calendário. */
export function tarefasPorDia(lista: Tarefa[]): Map<string, Tarefa[]> {
  const m = new Map<string, Tarefa[]>()
  for (const t of lista) if (t.prazo) m.set(t.prazo, [...(m.get(t.prazo) ?? []), t].sort(ordem))
  return m
}

/** Mesma validação da edição, com o campo que está errado (para marcar e focar). */
export function validarTarefaCampo(n: NovaTarefa, hoje?: string): { campo: 'titulo' | 'prazo'; mensagem: string } | null {
  const m = validarNovaTarefa(n, hoje)
  if (!m) return null
  return { campo: /data/i.test(m) ? 'prazo' : 'titulo', mensagem: m }
}

/** Caso a que uma tarefa pode pertencer (hiadv51, tarefa_vinculo). */
export type CasoVinculo = { id: string; produto: string | null; status: string; area: string; cliente: string }
export type VinculoTarefa = { caso: CasoVinculo | null; opcoes: CasoVinculo[] }

/** "CELSO DALMEDICO · Auxílio-acidente" */
export function rotuloCaso(c: CasoVinculo): string {
  return [c.cliente, c.produto ?? c.area].filter(Boolean).join(' · ')
}
