// Leitor do INSS: o que a extensão do Chrome registrou (requerimentos, situações e comentários), em linha do tempo.
export type TipoEventoInss = 'situacao' | 'comentario' | 'exigencia' | 'decisao' | 'agendamento'
export type EventoInss = { tipo: TipoEventoInss; quando: string | null; texto: string; capturado: string; por: string }
export type RequerimentoInss = { protocolo: string; servico: string | null; situacao: string | null; atualizado: string; eventos: EventoInss[] }
export type ChaveInss = { ativa: boolean; criada?: string; ultimoUso?: string | null }

export const ROTULO_EVENTO_INSS: Record<TipoEventoInss, string> = {
  situacao: 'Situação', comentario: 'Comentário', exigencia: 'Exigência', decisao: 'Decisão', agendamento: 'Agendamento',
}

const TIPOS = new Set<TipoEventoInss>(['situacao', 'comentario', 'exigencia', 'decisao', 'agendamento'])

export function lerLinhaInss(v: unknown): RequerimentoInss[] {
  if (!Array.isArray(v)) return []
  return v.filter((r) => r && typeof r.protocolo === 'string').map((r) => ({
    protocolo: r.protocolo, servico: r.servico ?? null, situacao: r.situacao ?? null, atualizado: String(r.atualizado ?? ''),
    eventos: (Array.isArray(r.eventos) ? r.eventos : []).filter((e: { tipo: TipoEventoInss; texto: unknown }) => TIPOS.has(e.tipo) && typeof e.texto === 'string')
      .map((e: EventoInss) => ({ tipo: e.tipo, quando: e.quando ?? null, texto: e.texto, capturado: String(e.capturado ?? ''), por: String(e.por ?? '') })),
  }))
}

/** Código que a pessoa cola na extensão: o endereço do banco, a chave publicável e o token pessoal (nunca a chave secreta). */
export function codigoExtensao(url: string, chavePublica: string, token: string): string {
  if (!/^[0-9a-f]{64}$/.test(token)) throw new Error('Token inválido.')
  return 'HIADV1.' + btoa(JSON.stringify({ u: url.replace(/\/$/, ''), k: chavePublica, t: token }))
}

/** Dias desde a última leitura: para o aviso "lido há 12 dias". */
export function diasDesde(iso: string, agora = new Date()): number {
  return Math.max(0, Math.floor((agora.getTime() - new Date(iso).getTime()) / 864e5))
}

export function inssDemo(): RequerimentoInss[] {
  const d = (n: number) => { const x = new Date(); x.setDate(x.getDate() - n); return x.toISOString() }
  const dia = (n: number) => d(n).slice(0, 10)
  return [{
    protocolo: '1234567890', servico: 'Auxílio-Acidente', situacao: 'Exigência', atualizado: d(1),
    eventos: [
      { tipo: 'agendamento', quando: dia(2), texto: 'Perícia agendada na APS Joaçaba.', capturado: d(1), por: 'ana@exemplo.test' },
      { tipo: 'exigencia', quando: dia(5), texto: 'Apresentar a CAT e o laudo do acidente no prazo de 30 dias.', capturado: d(1), por: 'ana@exemplo.test' },
      { tipo: 'situacao', quando: dia(5), texto: 'Exigência', capturado: d(1), por: 'ana@exemplo.test' },
      { tipo: 'comentario', quando: dia(10), texto: 'Tarefa encaminhada para avaliação médica.', capturado: d(8), por: 'ana@exemplo.test' },
      { tipo: 'situacao', quando: dia(12), texto: 'Em análise', capturado: d(8), por: 'ana@exemplo.test' },
    ],
  }]
}

/** Tarefa que o banco cria para cada andamento (mesma regra de hiadv_inss_evento_tarefa). null = não cria. */
export type TarefaInss = { titulo: string; prazo: string; fatal: string | null }
const iso = (d: Date) => d.toISOString().slice(0, 10)
function somaDias(dia: string, n: number): Date { const d = new Date(`${dia}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d }
function diaUtil(d: Date): Date { const w = d.getUTCDay(); if (w === 6) d.setUTCDate(d.getUTCDate() + 2); else if (w === 0) d.setUTCDate(d.getUTCDate() + 1); return d }
export function tarefaDoEventoInss(e: Pick<EventoInss, 'tipo' | 'quando' | 'texto'>, cliente: string, hoje: string): TarefaInss | null {
  const base = e.quando ?? hoje
  const comHoje = (d: string) => (d < hoje ? hoje : d)
  if (e.tipo === 'exigencia') {
    const m = e.texto.match(/(\d{1,3})\s*\(?[a-zà-ú ]*\)?\s*dias/i)
    const dias = Math.max(5, Math.min(Number(m?.[1] ?? 30), 120))
    const fatal = iso(diaUtil(somaDias(base, dias)))
    return { titulo: `Cumprir exigência do INSS: ${cliente}`, fatal, prazo: comHoje(iso(somaDias(fatal, -5))) }
  }
  if (e.tipo === 'decisao' && /indefer|negad|improced/i.test(e.texto)) {
    const fatal = iso(diaUtil(somaDias(base, 30)))
    return { titulo: `Avaliar recurso ao CRPS: ${cliente}`, fatal, prazo: comHoje(iso(somaDias(fatal, -5))) }
  }
  if (e.tipo === 'decisao') return { titulo: `Conferir decisão do INSS: ${cliente}`, fatal: null, prazo: iso(diaUtil(somaDias(hoje, 2))) }
  if (e.tipo === 'agendamento' && e.quando && e.quando >= hoje) return { titulo: `Preparar o cliente: ${cliente}`, fatal: null, prazo: comHoje(iso(somaDias(e.quando, -2))) }
  return null
}

/** Uma linha do painel do INSS. */
export type ItemPainelInss = {
  protocolo: string; servico: string | null; situacao: string | null; caso: string | null; cliente: string | null
  ultimoTipo: TipoEventoInss | null; ultimoTexto: string | null; ultimoQuando: string | null; paradoDias: number; exigencias: number
}
export function lerPainelInss(v: unknown): ItemPainelInss[] {
  if (!Array.isArray(v)) return []
  return v.filter((x) => x && typeof x.protocolo === 'string').map((x) => ({
    protocolo: x.protocolo, servico: x.servico ?? null, situacao: x.situacao ?? null, caso: x.caso ?? null, cliente: x.cliente ?? null,
    ultimoTipo: TIPOS.has(x.ultimo_tipo) ? x.ultimo_tipo : null, ultimoTexto: x.ultimo_texto ?? null, ultimoQuando: x.ultimo_quando ?? null,
    paradoDias: Math.max(0, Number(x.parado_dias) || 0), exigencias: Number(x.exigencias) || 0,
  }))
}
export type FiltroPainelInss = 'todos' | 'exigencia' | 'parados' | 'sem_caso'
/** Parado: sem andamento há 45 dias ou mais (prazo de análise que o escritório costuma cobrar). */
export const DIAS_PARADO_INSS = 45
export function filtrarPainelInss(itens: ItemPainelInss[], f: FiltroPainelInss): ItemPainelInss[] {
  if (f === 'exigencia') return itens.filter((i) => i.ultimoTipo === 'exigencia' || /exig/i.test(i.situacao ?? ''))
  if (f === 'parados') return itens.filter((i) => i.paradoDias >= DIAS_PARADO_INSS)
  if (f === 'sem_caso') return itens.filter((i) => !i.caso)
  return itens
}

/** NB citado no andamento, no formato 000.000.000-0 (mesma regra de hiadv_inss_nb). */
export function nbDoTexto(texto: string): string | null {
  const m = texto.match(/(?:NB|benef[ií]cio)[^0-9]{0,20}(\d{3}\.?\d{3}\.?\d{3}-?\d)/i)
  if (!m) return null
  const d = m[1].replace(/\D/g, '')
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}
/** Nome do PDF do processo administrativo, no padrão do escritório. */
export function nomePdfInss(cliente: string, texto: string): string {
  return `${cliente.trim().toUpperCase()} - NB ${nbDoTexto(texto) ?? '[número do benefício]'}`
}

/** Monitor GERID: cota de protocolos ativos do escritório (hiadv88). cota null = escritório antigo, sem limite. */
export type CotaGerid = { cota: number | null; usados: number; faixa: number; base: number | null; cheiaDesde: string | null; bloqueiaNovos: boolean }
export function lerCotaGerid(v: unknown): CotaGerid | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const x = v as Record<string, unknown>
  const n = (y: unknown) => (y == null ? null : Number(y))
  return { cota: n(x.cota), usados: Number(x.usados ?? 0), faixa: Number(x.faixa ?? 0), base: n(x.base), cheiaDesde: (x.cheia_desde as string) ?? null, bloqueiaNovos: !!x.bloqueia_novos }
}
