/**
 * Horário de acesso da equipe (SQL hiadv65). O ADM define os dias e as horas em que a equipe e os parceiros
 * podem usar o HiAdv; o ADM, os fundadores e quem tem a exceção "Pode entrar fora do horário" ficam livres.
 * A trava de verdade é do servidor (hiadv_horario_liberado, dentro de meu_escritorio/is_equipe); aqui só
 * calculamos o aviso e a hora de desconectar. Mesma regra de hiadv_no_expediente: mudou lá, mude aqui.
 */

/** 1 = segunda ... 7 = domingo (ISO, igual ao isodow do Postgres). */
export type DiaSemana = 1 | 2 | 3 | 4 | 5 | 6 | 7

export type Expediente = {
  ligado: boolean
  dias: DiaSemana[]
  /** 'HH:MM', hora de Brasília. Se fim <= inicio, o expediente vira a meia-noite (turno da noite). */
  inicio: string
  fim: string
  fuso: string
}

/** O que a pessoa logada recebe do servidor. sujeito = false: ADM, fundador ou exceção. */
export type MeuHorario = { sujeito: boolean; expediente: Expediente | null }

/** Configuração do escritório, para a tela do ADM. */
export type HorarioEscritorio = { expediente: Expediente; livres: string[] }

export const FUSO_PADRAO = 'America/Sao_Paulo'
export const EXPEDIENTE_PADRAO: Expediente = { ligado: false, dias: [1, 2, 3, 4, 5], inicio: '08:00', fim: '18:00', fuso: FUSO_PADRAO }
export const DIAS: { id: DiaSemana; curto: string; nome: string }[] = [
  { id: 1, curto: 'Seg', nome: 'segunda' }, { id: 2, curto: 'Ter', nome: 'terça' }, { id: 3, curto: 'Qua', nome: 'quarta' },
  { id: 4, curto: 'Qui', nome: 'quinta' }, { id: 5, curto: 'Sex', nome: 'sexta' }, { id: 6, curto: 'Sáb', nome: 'sábado' },
  { id: 7, curto: 'Dom', nome: 'domingo' },
]
/** Minutos antes do fim em que a pessoa recebe o aviso. */
export const AVISO_ANTES_MIN = 10

const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/
const minutos = (hhmm: string) => { const m = HORA.exec(hhmm); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN }

/** Dia da semana (ISO) e minuto do dia na hora local do fuso. */
const formatos = new Map<string, Intl.DateTimeFormat>()
export function horaLocal(quando: Date, fuso = FUSO_PADRAO): { dia: DiaSemana; min: number } {
  let f = formatos.get(fuso)
  if (!f) { f = new Intl.DateTimeFormat('en-US', { timeZone: fuso, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); formatos.set(fuso, f) }
  const p = Object.fromEntries(f.formatToParts(quando).map((x) => [x.type, x.value]))
  const dia = (['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday!) + 1) as DiaSemana
  return { dia, min: Number(p.hour) * 60 + Number(p.minute) }
}

const anterior = (d: DiaSemana) => (d === 1 ? 7 : d - 1) as DiaSemana

/** Está dentro do expediente? (Ignora o "ligado": quem decide se trava é estaLiberado.) */
export function noExpediente(e: Expediente, quando: Date): boolean {
  const ini = minutos(e.inicio), fim = minutos(e.fim)
  if (Number.isNaN(ini) || Number.isNaN(fim) || e.dias.length === 0) return false
  const { dia, min } = horaLocal(quando, e.fuso)
  if (fim > ini) return e.dias.includes(dia) && min >= ini && min < fim
  // vira a meia-noite: começa num dia marcado e termina no seguinte
  return (e.dias.includes(dia) && min >= ini) || (e.dias.includes(anterior(dia)) && min < fim)
}

/** A pessoa pode usar o sistema agora? */
export function estaLiberado(h: MeuHorario | null, quando: Date): boolean {
  if (!h || !h.sujeito || !h.expediente || !h.expediente.ligado) return true
  return noExpediente(h.expediente, quando)
}

/** Procura, minuto a minuto em passos de 1 min a partir de agora, a próxima virada (no máximo 8 dias). */
function proximaVirada(e: Expediente, quando: Date, dentro: boolean): Date | null {
  const t0 = Math.floor(quando.getTime() / 60_000) * 60_000
  for (let i = 1; i <= 8 * 24 * 60; i++) {
    const t = new Date(t0 + i * 60_000)
    if (noExpediente(e, t) === dentro) return t
  }
  return null
}

/** Quando o expediente atual termina (null se não está dentro ou se nunca termina). */
export const fimDoExpediente = (e: Expediente, quando: Date) => (noExpediente(e, quando) ? proximaVirada(e, quando, false) : null)
/** Quando o expediente volta (null se já está dentro ou se nenhum dia está marcado). */
export const voltaDoExpediente = (e: Expediente, quando: Date) => (noExpediente(e, quando) ? null : proximaVirada(e, quando, true))

const horaCurta = (d: Date, fuso: string) => {
  const { min } = horaLocal(d, fuso)
  const h = Math.floor(min / 60), m = min % 60
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`
}

/** "hoje, às 8h", "amanhã, às 8h" ou "segunda, às 8h". */
export function quandoVolta(volta: Date, agora: Date, fuso = FUSO_PADRAO): string {
  const dv = horaLocal(volta, fuso).dia, da = horaLocal(agora, fuso).dia
  const longe = volta.getTime() - agora.getTime() > 6 * 24 * 3600_000
  const dia = !longe && dv === da && volta.getTime() - agora.getTime() < 24 * 3600_000 ? 'hoje'
    : !longe && dv === (da === 7 ? 1 : da + 1) ? 'amanhã' : DIAS[dv - 1]!.nome
  return `${dia}, às ${horaCurta(volta, fuso)}`
}

/** Mensagem do login e da desconexão. */
export function mensagemFora(e: Expediente, agora: Date): string {
  const v = voltaDoExpediente(e, agora)
  return v ? `Fora do horário de acesso do escritório. Volta ${quandoVolta(v, agora, e.fuso)}.` : 'Fora do horário de acesso do escritório. Fale com o ADM.'
}

/** Mensagem do aviso de 10 minutos. */
export const mensagemAviso = (fim: Date, fuso = FUSO_PADRAO) => `O horário de acesso do escritório termina às ${horaCurta(fim, fuso)}. Salve o que estiver fazendo.`

/** Resumo para a tela do ADM: "Seg a sex, das 8h às 18h". */
export function resumoExpediente(e: Expediente): string {
  if (!e.ligado) return 'Desligado: a equipe entra a qualquer hora.'
  const ds = [...e.dias].sort()
  const seq = ds.length > 2 && ds.every((d, i) => i === 0 || d === ds[i - 1]! + 1)
  const nomes = seq ? `${DIAS[ds[0]! - 1]!.curto} a ${DIAS[ds[ds.length - 1]! - 1]!.curto.toLowerCase()}` : ds.map((d) => DIAS[d - 1]!.curto).join(', ')
  const h = (s: string) => { const m = minutos(s); return m % 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m / 60}h` }
  return `${nomes}, das ${h(e.inicio)} às ${h(e.fim)}`
}

/** Validação do formulário do ADM (o servidor confere de novo). */
export function validarExpediente(e: Expediente): string | null {
  if (!HORA.test(e.inicio) || !HORA.test(e.fim)) return 'Escreva as horas no formato 08:00.'
  if (e.inicio === e.fim) return 'O início e o fim não podem ser iguais.'
  if (e.ligado && e.dias.length === 0) return 'Marque pelo menos um dia.'
  if (e.dias.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) return 'Dia da semana inválido.'
  return null
}
