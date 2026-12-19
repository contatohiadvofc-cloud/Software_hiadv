import { diaSP } from './seuDia'

export type Compromisso = {
  id: string
  tipo: 'pericia' | 'audiencia' | 'prazo'
  titulo: string
  cliente: string
  clienteId: string | null
  /** AAAA-MM-DD e HH:MM em Brasília; hora vazia quando vale o dia todo (prazo) */
  dia: string
  hora: string
  local: string
  quem: string
  /** e-mail de quem responde, quando o servidor manda (filtro por pessoa) */
  responsavel?: string
  /** já aconteceu (perícia ou audiência realizada): aparece apagado no calendário */
  feito?: boolean
  /** prazo de tarefa: o dia é o do prazo interno ou o do fatal */
  marco?: 'interno' | 'fatal'
}
export type DiaAgenda = { dia: string; rotulo: string; itens: Compromisso[] }

function somaDias(dia: string, n: number): string {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10)
}

export function rotuloDia(dia: string, hoje: string): string {
  if (dia === hoje) return 'Hoje'
  if (dia === somaDias(hoje, 1)) return 'Amanhã'
  const [a, m, d] = dia.split('-').map(Number)
  const dt = new Date(Date.UTC(a, m - 1, d, 12))
  const sem = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' }).format(dt)
  return `${sem.charAt(0).toUpperCase()}${sem.slice(1)}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`
}

/** De hoje até "dias" à frente, um bloco por dia que tem compromisso, em ordem de horário. */
export function agruparAgenda(lista: Compromisso[], agora: Date = new Date(), dias = 30): DiaAgenda[] {
  const hoje = diaSP(agora)
  const fim = somaDias(hoje, dias)
  const mapa = new Map<string, Compromisso[]>()
  for (const c of lista) {
    if (c.dia < hoje || c.dia > fim) continue
    if (!mapa.has(c.dia)) mapa.set(c.dia, [])
    mapa.get(c.dia)!.push(c)
  }
  return [...mapa.keys()].sort().map((dia) => ({
    dia, rotulo: rotuloDia(dia, hoje),
    itens: mapa.get(dia)!.sort((a, b) => a.hora.localeCompare(b.hora) || a.cliente.localeCompare(b.cliente)),
  }))
}

/** "pericia_medica" → "Perícia médica" quando o servidor manda o código. */
export function nomeTipo(t: string | null | undefined, padrao: string): string {
  const s = (t ?? '').replace(/_/g, ' ').trim()
  if (!s) return padrao
  const corr: Record<string, string> = { medica: 'médica', 'pericia': 'perícia', social: 'social', instrucao: 'instrução', conciliacao: 'conciliação', una: 'una', inicial: 'inicial' }
  const p = s.toLowerCase().split(' ').map((w) => corr[w] ?? w).join(' ')
  return p.charAt(0).toUpperCase() + p.slice(1)
}

export type DiaCalendario = { iso: string; dia: number; doMes: boolean }
/** Dias da grade do mês (semana começando no domingo), com os dias vizinhos para completar as semanas. `mes` de 0 a 11. */
export function diasDoCalendario(ano: number, mes: number): DiaCalendario[] {
  const inicio = new Date(Date.UTC(ano, mes, 1)).getUTCDay()
  const noMes = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate()
  const total = Math.ceil((inicio + noMes) / 7) * 7
  return Array.from({ length: total }, (_, i) => {
    const d = new Date(Date.UTC(ano, mes, 1 - inicio + i))
    return { iso: d.toISOString().slice(0, 10), dia: d.getUTCDate(), doMes: d.getUTCMonth() === ((mes % 12) + 12) % 12 }
  })
}

/** Os 7 dias (domingo a sábado) da semana que contém "dia". */
export function semanaDe(dia: string): string[] {
  const [a, m, d] = dia.split('-').map(Number)
  const dom = d - new Date(Date.UTC(a, m - 1, d)).getUTCDay()
  return Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(a, m - 1, dom + i)).toISOString().slice(0, 10))
}

export { somaDias }

const curta = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

/** Prazo fatal com prazo interno vira dois itens: um no dia do interno e outro no do fatal, cada um citando o outro. */
export function marcosDoPrazo(fatal: Compromisso, interno: string | null): Compromisso[] {
  if (!interno || interno >= fatal.dia) return [{ ...fatal, marco: 'fatal' }]
  const junto = (x: string) => [x, fatal.local].filter(Boolean).join(' · ')
  return [
    { ...fatal, id: `${fatal.id}#interno`, dia: interno, marco: 'interno', local: junto(`Fatal ${curta(fatal.dia)}`) },
    { ...fatal, marco: 'fatal', local: junto(`Interno ${curta(interno)}`) },
  ]
}

/** Id da tarefa (ou do compromisso) por trás do item, sem o prefixo e sem o "#interno". */
export function refDoCompromisso(id: string): string {
  return id.replace(/^[pat]:/, '').replace(/#interno$/, '')
}

/** Compromissos por dia, cada dia em ordem: o que vale o dia todo (prazo) primeiro, depois por horário. */
export function porDia(lista: Compromisso[]): Map<string, Compromisso[]> {
  const mapa = new Map<string, Compromisso[]>()
  for (const c of lista) {
    if (!mapa.has(c.dia)) mapa.set(c.dia, [])
    mapa.get(c.dia)!.push(c)
  }
  for (const itens of mapa.values()) itens.sort((a, b) => a.hora.localeCompare(b.hora) || a.titulo.localeCompare(b.titulo))
  return mapa
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** "Dezembro de 2026". `mes` de 0 a 11. */
export function tituloMes(ano: number, mes: number): string {
  const n = MESES[mes]
  return `${n.charAt(0).toUpperCase()}${n.slice(1)} de ${ano}`
}

/** "14 a 20 de dezembro", "28 de dezembro a 3 de janeiro". */
export function tituloSemana(dias: string[]): string {
  const ini = dias[0], fim = dias[dias.length - 1]
  const d1 = Number(ini.slice(8)), m1 = Number(ini.slice(5, 7)) - 1
  const d2 = Number(fim.slice(8)), m2 = Number(fim.slice(5, 7)) - 1
  return m1 === m2 ? `${d1} a ${d2} de ${MESES[m2]}` : `${d1} de ${MESES[m1]} a ${d2} de ${MESES[m2]}`
}

/** Perícia ou audiência lançada direto da Agenda (hiadv56), sempre ligada a um caso. */
export type NovoCompromisso = {
  origem: 'pericia' | 'audiencia'; casoId: string; tipo: string
  /** AAAA-MM-DD e HH:MM em Brasília */
  dia: string; hora: string
  local: string; modo: 'presencial' | 'virtual'; responsavel: string
}
export const TIPOS_PERICIA = [{ id: 'medica', rotulo: 'Médica' }, { id: 'social', rotulo: 'Social' }] as const
export const TIPOS_AUDIENCIA = [{ id: 'inicial', rotulo: 'Inicial' }, { id: 'instrucao', rotulo: 'Instrução' }, { id: 'conciliacao', rotulo: 'Conciliação' }, { id: 'una', rotulo: 'Una' }] as const

/** "2026-12-22" + "09:30" em Brasília → ISO em UTC (Brasília não tem horário de verão desde 2019). */
export function isoDeBrasilia(dia: string, hora: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return null
  return new Date(`${dia}T${hora}:00-03:00`).toISOString()
}

/** Mensagem do que falta, ou null quando dá para enviar. */
export function validarCompromisso(c: NovoCompromisso): string | null {
  if (!c.casoId) return 'Escolha o caso.'
  if (!c.tipo) return c.origem === 'pericia' ? 'Escolha o tipo da perícia.' : 'Escolha o tipo da audiência.'
  if (!isoDeBrasilia(c.dia, c.hora)) return 'Confira a data e a hora.'
  return null
}

/** Pessoa do compromisso para o filtro: chave estável (e-mail, ou o nome quando não há e-mail) e nome para mostrar. */
export function pessoaDe(c: Compromisso): { chave: string; nome: string } | null {
  const email = (c.responsavel ?? '').trim().toLowerCase()
  const bruto = (c.quem ?? '').trim()
  if (!email && !bruto) return null
  const base = bruto && !bruto.includes('@') ? bruto : (bruto || email).split('@')[0].split(/[._-]/)[0]
  return { chave: email || bruto.toLowerCase(), nome: base.charAt(0).toUpperCase() + base.slice(1) }
}

/** Pessoas que aparecem na agenda, em ordem alfabética. */
export function pessoasDaAgenda(lista: Compromisso[]): { chave: string; nome: string }[] {
  const m = new Map<string, string>()
  for (const c of lista) { const p = pessoaDe(c); if (p && !m.has(p.chave)) m.set(p.chave, p.nome) }
  return [...m].map(([chave, nome]) => ({ chave, nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

export type FiltroAgenda = { tipos: ReadonlySet<Compromisso['tipo']>; pessoa: string | null; concluidos: boolean }
/** Tipos marcados, uma pessoa (chave de pessoaDe) ou todas, e se mostra o que já foi feito. */
export function filtrarAgenda(lista: Compromisso[], f: FiltroAgenda): Compromisso[] {
  return lista.filter((c) => f.tipos.has(c.tipo) && (f.concluidos || !c.feito) && (!f.pessoa || pessoaDe(c)?.chave === f.pessoa))
}
