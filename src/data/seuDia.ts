import type { ItemAtencao } from './atencao'
import { nomeLimpo } from './clientes'

export type TipoItem = 'prazo' | 'tarefa' | 'pericia' | 'audiencia'

export type ItemDia = {
  id: string
  tipo: TipoItem
  titulo: string
  sub: string
  /** dia no fuso de Brasília, AAAA-MM-DD; null quando não tem data */
  dia: string | null
  /** HH:MM em Brasília, quando houver horário */
  hora: string | null
  quem: string
  clienteId?: string | null
}

export type Grupos = { atrasados: ItemDia[]; hoje: ItemDia[]; proximos7: ItemDia[]; semPrazo: ItemDia[] }

const FUSO = 'America/Sao_Paulo'

export function diaSP(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

export function horaSP(d: Date): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit', hour12: false }).format(d)
}

function somaDias(dia: string, n: number): string {
  const [a, m, d] = dia.split('-').map(Number)
  const x = new Date(Date.UTC(a, m - 1, d + n))
  return x.toISOString().slice(0, 10)
}

const ordem = (a: ItemDia, b: ItemDia) =>
  (a.dia ?? '').localeCompare(b.dia ?? '') || (a.hora ?? '99:99').localeCompare(b.hora ?? '99:99') || a.titulo.localeCompare(b.titulo)

/** Agrupa os itens do dia. Itens além de 7 dias ficam de fora. */
export function agruparSeuDia(itens: ItemDia[], agora: Date = new Date()): Grupos {
  const hoje = diaSP(agora)
  const limite = somaDias(hoje, 7)
  const g: Grupos = { atrasados: [], hoje: [], proximos7: [], semPrazo: [] }
  for (const it of itens) {
    if (!it.dia) g.semPrazo.push(it)
    else if (it.dia < hoje) g.atrasados.push(it)
    else if (it.dia === hoje) g.hoje.push(it)
    else if (it.dia <= limite) g.proximos7.push(it)
  }
  g.atrasados.sort(ordem); g.hoje.sort(ordem); g.proximos7.sort(ordem); g.semPrazo.sort(ordem)
  return g
}

/** Texto curto de quando: "Venceu ontem", "Há 3 dias", "Hoje", "09:30", "Ter, 24/11". */
export function quandoTexto(it: ItemDia, agora: Date = new Date()): string {
  if (!it.dia) return 'Sem data'
  const hoje = diaSP(agora)
  if (it.dia === hoje) return it.hora ?? 'Hoje'
  if (it.dia < hoje) {
    const [a1, m1, d1] = it.dia.split('-').map(Number)
    const [a2, m2, d2] = hoje.split('-').map(Number)
    const dias = Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86400000)
    return dias === 1 ? 'Venceu ontem' : `Há ${dias} dias`
  }
  const [a, m, d] = it.dia.split('-').map(Number)
  const dt = new Date(Date.UTC(a, m - 1, d, 12))
  const sem = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' }).format(dt).replace('.', '')
  return `${sem.charAt(0).toUpperCase()}${sem.slice(1)}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`
}

/** Para onde um item do "Seu dia" aponta. O id do item é "t:<id>", "p:<id>" ou "a:<id>" (tarefa, perícia, audiência). */
export type AlvoDia = {
  origem: 'tarefa' | 'pericia' | 'audiencia' | 'atencao'
  /** id da tarefa/perícia/audiência no servidor, quando dá para saber */
  refId: string | null
  titulo: string
  sub: string
  dia: string | null
  hora: string | null
  quem: string
  tipoRotulo: string
  clienteId?: string | null
  casoId?: string | null
}

export function refDoItem(id: string): { prefixo: 't' | 'p' | 'a' | null; id: string } {
  const m = id.match(/^([tpa]):(.+)$/)
  return m ? { prefixo: m[1] as 't' | 'p' | 'a', id: m[2] } : { prefixo: null, id }
}

const ROTULO_TIPO: Record<TipoItem, string> = { prazo: 'Prazo', tarefa: 'Tarefa', pericia: 'Perícia', audiencia: 'Audiência' }

/** Na perícia o texto de apoio começa pelo nome do cliente ("02739 Rita Moura · Fórum"): tira o código só desse primeiro trecho. */
export function subSemCodigo(it: Pick<ItemDia, 'tipo' | 'sub'>): string {
  if (it.tipo !== 'pericia') return it.sub
  const [primeiro, ...resto] = it.sub.split(' · ')
  return [nomeLimpo(primeiro), ...resto].join(' · ')
}

export function alvoDeItem(it: ItemDia): AlvoDia {
  const r = refDoItem(it.id)
  const origem: AlvoDia['origem'] = r.prefixo === 'p' || it.tipo === 'pericia' ? 'pericia' : r.prefixo === 'a' || it.tipo === 'audiencia' ? 'audiencia' : 'tarefa'
  return { origem, refId: r.prefixo ? r.id : null, titulo: it.titulo, sub: subSemCodigo(it), dia: it.dia, hora: it.hora, quem: it.quem, tipoRotulo: ROTULO_TIPO[it.tipo], clienteId: it.clienteId ?? null }
}

/** dd/mm/aaaa a partir de AAAA-MM-DD. */
export function dataBR(dia: string | null): string {
  return dia && /^\d{4}-\d{2}-\d{2}/.test(dia) ? `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}` : 'Sem data'
}


export function alvoDeAtencao(a: ItemAtencao, rotulo: string): AlvoDia {
  const origem: AlvoDia['origem'] = a.tipo === 'prazo' ? 'tarefa' : a.tipo === 'preparo' ? (a.evento === 'audiencia' ? 'audiencia' : 'pericia') : 'atencao'
  return {
    origem, refId: a.tipo === 'parado' ? null : a.id, titulo: a.tipo === 'prazo' ? a.titulo : nomeLimpo(a.titulo), sub: a.detalhe, dia: a.dia, hora: null,
    quem: a.responsavel ?? '', tipoRotulo: rotulo, clienteId: a.clienteId, casoId: a.casoId,
  }
}

/** Número do menu ao lado de Tarefas: prazos e tarefas atrasados ou de hoje (perícias e audiências ficam na Agenda). */
export function contarTarefasParaHoje(itens: ItemDia[], agora: Date = new Date()): number {
  const hoje = diaSP(agora)
  return itens.filter((it) => (it.tipo === 'tarefa' || it.tipo === 'prazo') && !!it.dia && it.dia <= hoje).length
}
