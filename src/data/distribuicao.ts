/** Distribuição das conversas novas (WhatsApp, formulário do site e Lead Ads) por rodízio e expediente.
 *  Quem decide é o servidor (hiadv68_escolher); aqui ficam os tipos, a validação da tela e a simulação da demonstração. */

/** carga: quem tem menos conversas abertas. vez: um de cada vez, na ordem da lista. */
export type ModoDistribuicao = 'carga' | 'vez'
/** dias: 1 = segunda ... 7 = domingo. inicio/fim: 'HH:MM'. */
export type Horario = { dias: number[]; inicio: string; fim: string }
export type PessoaDistribuicao = {
  email: string; nome: string; incluida: boolean
  /** Horário próprio; null = segue o expediente do escritório. */
  horario: Horario | null
  abertas: number
}
export type Escolha = { email: string | null; motivo: string | null }
export type Distribuicao = {
  /** false enquanto o ADM não salvou: vale o jeito de antes (menos conversas, toda a equipe, a qualquer hora). */
  configurado: boolean
  modo: ModoDistribuicao
  retornoDias: number
  expediente: Horario
  /** Na ordem da vez. */
  pessoas: PessoaDistribuicao[]
  ultimo: string | null
  /** Quem receberia uma conversa nova agora. */
  agora: Escolha | null
}

export const DIAS_SEMANA: { dia: number; curto: string; nome: string }[] = [
  { dia: 1, curto: 'Seg', nome: 'Segunda' }, { dia: 2, curto: 'Ter', nome: 'Terça' }, { dia: 3, curto: 'Qua', nome: 'Quarta' },
  { dia: 4, curto: 'Qui', nome: 'Quinta' }, { dia: 5, curto: 'Sex', nome: 'Sexta' }, { dia: 6, curto: 'Sáb', nome: 'Sábado' }, { dia: 7, curto: 'Dom', nome: 'Domingo' },
]
export const EXPEDIENTE_PADRAO: Horario = { dias: [1, 2, 3, 4, 5], inicio: '08:00', fim: '18:00' }

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/

function validarHorario(h: Horario, quem: string): string | null {
  if (!h.dias.length) return `${quem}: marque ao menos um dia.`
  if (h.dias.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) return `${quem}: dia inválido.`
  if (!HORA.test(h.inicio) || !HORA.test(h.fim)) return `${quem}: use horas como 08:00.`
  if (h.inicio === h.fim) return `${quem}: o começo e o fim precisam ser diferentes.`
  return null
}

export function validarDistribuicao(d: Distribuicao): string | null {
  if (d.modo !== 'carga' && d.modo !== 'vez') return 'Escolha como dividir as conversas.'
  if (!Number.isInteger(d.retornoDias) || d.retornoDias < 0 || d.retornoDias > 365) return 'Cliente que volta: use de 0 a 365 dias.'
  const e = validarHorario(d.expediente, 'Expediente')
  if (e) return e
  const dentro = d.pessoas.filter((p) => p.incluida)
  if (!dentro.length) return 'Escolha ao menos uma pessoa.'
  for (const p of dentro) {
    if (p.horario) { const v = validarHorario(p.horario, p.nome); if (v) return v }
  }
  return null
}

/** Corpo do distribuicao_salvar: só as pessoas incluídas, na ordem da vez. */
export function paraSalvar(d: Distribuicao) {
  const ord = (h: Horario) => ({ dias: [...new Set(h.dias)].sort((a, b) => a - b), inicio: h.inicio, fim: h.fim })
  return {
    modo: d.modo, retorno_dias: d.retornoDias, expediente: ord(d.expediente),
    pessoas: d.pessoas.filter((p) => p.incluida).map((p) => (p.horario ? { email: p.email, ...ord(p.horario) } : { email: p.email })),
  }
}

/** Texto curto do motivo, para o card de Atendimentos. */
export function rotuloMotivo(m: string | null | undefined): string | null {
  if (!m) return null
  if (m === 'vez') return 'Na vez do rodízio'
  if (m === 'carga') return 'Menos conversas abertas'
  if (m === 'fora') return 'Fora do expediente'
  const r = /^retorno:(\d+)$/.exec(m)
  if (r) { const n = Number(r[1]); return n === 0 ? 'Voltou hoje, mesmo atendente' : `Voltou em ${n} ${n === 1 ? 'dia' : 'dias'}, mesmo atendente` }
  return null
}

/** "Seg a Sex, 08:00–18:00" */
export function resumoHorario(h: Horario): string {
  const ds = [...new Set(h.dias)].sort((a, b) => a - b)
  const curto = (d: number) => DIAS_SEMANA[d - 1]?.curto ?? String(d)
  const seguidos = ds.length > 2 && ds.every((d, i) => i === 0 || d === ds[i - 1] + 1)
  const dias = !ds.length ? 'Nenhum dia' : ds.length === 7 ? 'Todos os dias' : seguidos ? `${curto(ds[0])} a ${curto(ds[ds.length - 1])}` : ds.map(curto).join(', ')
  return `${dias}, ${h.inicio}–${h.fim}`
}

function partesSP(agora: Date): { dia: number; hora: string; data: string } {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' })
  const p = Object.fromEntries(f.formatToParts(agora).map((x) => [x.type, x.value]))
  const dia = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) + 1
  return { dia, hora: `${p.hour}:${p.minute}`, data: `${p.year}-${p.month}-${p.day}` }
}

export function noHorario(h: Horario, agora: Date): boolean {
  const { dia, hora } = partesSP(agora)
  if (h.inicio < h.fim) return h.dias.includes(dia) && hora >= h.inicio && hora < h.fim
  // Turno que vira a meia-noite: a parte da madrugada conta para o dia anterior.
  const ontem = ((dia + 5) % 7) + 1
  return (h.dias.includes(dia) && hora >= h.inicio) || (h.dias.includes(ontem) && hora < h.fim)
}

/** Minutos até o próximo começo de expediente (nos próximos 7 dias); null se não houver dia marcado. */
export function minutosAteInicio(h: Horario, agora: Date): number | null {
  const { dia, hora } = partesSP(agora)
  const min = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5))
  const agoraMin = min(hora)
  let melhor: number | null = null
  for (let d = 0; d <= 7; d++) {
    const dSemana = ((dia - 1 + d) % 7) + 1
    if (!h.dias.includes(dSemana)) continue
    const falta = d * 1440 + min(h.inicio) - agoraMin
    if (falta > 0 && (melhor === null || falta < melhor)) melhor = falta
  }
  return melhor
}

/** Mesma regra do servidor (sem o retorno, que depende do histórico). Usada na demonstração e nos testes. */
export function escolher(d: Pick<Distribuicao, 'modo' | 'expediente' | 'pessoas' | 'ultimo'>, agora: Date): Escolha {
  const lista = d.pessoas.filter((p) => p.incluida)
  if (!lista.length) return { email: null, motivo: null }
  const hor = (p: PessoaDistribuicao) => p.horario ?? d.expediente
  let cand = lista.filter((p) => noHorario(hor(p), agora))
  let fora = false
  if (!cand.length) {
    fora = true
    const faltas = lista.map((p) => ({ p, f: minutosAteInicio(hor(p), agora) }))
    const menor = Math.min(...faltas.map((x) => x.f ?? Infinity))
    cand = Number.isFinite(menor) ? faltas.filter((x) => x.f === menor).map((x) => x.p) : lista
  }
  let e: PessoaDistribuicao
  if (d.modo === 'vez') {
    const pos = (p: PessoaDistribuicao) => lista.indexOf(p)
    const ult = d.ultimo ? lista.findIndex((p) => p.email === d.ultimo) : -1
    e = cand.find((p) => pos(p) > ult) ?? cand[0]
  } else {
    e = [...cand].sort((a, b) => a.abertas - b.abertas || lista.indexOf(a) - lista.indexOf(b))[0]
  }
  return { email: e.email, motivo: fora ? 'fora' : d.modo }
}

const hhmm = (v: unknown, padrao: string) => (typeof v === 'string' && HORA.test(v) ? v : padrao)
const lerDias = (v: unknown) => (Array.isArray(v) ? v.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 7) : null)

/** Resposta do distribuicao_obter. */
export function lerDistribuicao(x: Record<string, unknown>): Distribuicao {
  const ex = (x.expediente ?? {}) as Record<string, unknown>
  const agora = x.agora && typeof x.agora === 'object' ? x.agora as Record<string, unknown> : null
  return {
    configurado: x.configurado === true,
    modo: x.modo === 'vez' ? 'vez' : 'carga',
    retornoDias: Number.isInteger(Number(x.retorno_dias)) ? Number(x.retorno_dias) : 90,
    expediente: { dias: lerDias(ex.dias) ?? [...EXPEDIENTE_PADRAO.dias], inicio: hhmm(ex.inicio, EXPEDIENTE_PADRAO.inicio), fim: hhmm(ex.fim, EXPEDIENTE_PADRAO.fim) },
    pessoas: ((x.pessoas as Record<string, unknown>[] | null) ?? []).map((p) => {
      const dias = lerDias(p.dias)
      return {
        email: String(p.email), nome: String(p.nome ?? p.email), incluida: p.incluida === true,
        horario: dias && dias.length ? { dias, inicio: hhmm(p.inicio, '08:00'), fim: hhmm(p.fim, '18:00') } : null,
        abertas: Number(p.abertas ?? 0) || 0,
      }
    }),
    ultimo: typeof x.ultimo === 'string' ? x.ultimo : null,
    agora: agora ? { email: typeof agora.email === 'string' ? agora.email : null, motivo: typeof agora.motivo === 'string' ? agora.motivo : null } : null,
  }
}
