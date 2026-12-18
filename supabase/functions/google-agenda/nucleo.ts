// Partes puras da função google-agenda (testadas em tests/unit/google-agenda-nucleo.test.ts).
// Regra de ouro (LGPD): o evento leva só tipo, iniciais (ou nome, se o ADM escolheu), data/hora, local e o link de volta.
// Nunca: CID, diagnóstico, laudo, CPF, telefone, número do benefício, detalhe da tarefa ou anotações.

export const ESCOPOS = ['openid', 'email', 'https://www.googleapis.com/auth/calendar.app.created']
export const FUSO = 'America/Sao_Paulo'

export type Origem = 'pericia' | 'audiencia' | 'prazo'
export type Nivel = 'iniciais' | 'nome'
export type Dado = {
  tipo?: string | null; titulo?: string | null; quando?: string | null; dia?: string | null
  local?: string | null; cliente?: string | null; cancelado?: boolean
}

export function urlConsentimento(clientId: string, redirect: string, estado: string): string {
  const q = new URLSearchParams({
    client_id: clientId, redirect_uri: redirect, response_type: 'code', scope: ESCOPOS.join(' '),
    access_type: 'offline', prompt: 'consent', include_granted_scopes: 'false', state: estado,
  })
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`
}

const LIGA = new Set(['da', 'de', 'do', 'das', 'dos', 'e', "d'"])
/** "Maria da Silva Souza" → "M. S. S."; vazio quando não há nome. */
export function iniciais(nome: string | null | undefined): string {
  return (nome ?? '').trim().split(/\s+/).filter((p) => p && !LIGA.has(p.toLowerCase()))
    .map((p) => `${p.charAt(0).toUpperCase()}.`).slice(0, 4).join(' ')
}

const CORR: Record<string, string> = { medica: 'médica', pericia: 'perícia', instrucao: 'instrução', conciliacao: 'conciliação' }
function tipoLegivel(t: string | null | undefined): string {
  return (t ?? '').replace(/_/g, ' ').trim().toLowerCase().split(' ').filter(Boolean).map((w) => CORR[w] ?? w).join(' ')
}

/** Só o título do compromisso, sem nada do cliente além do que o ADM liberou. */
export function tituloEvento(origem: Origem, d: Dado, nivel: Nivel): string {
  if (origem === 'prazo') return nivel === 'nome' && d.titulo ? `Prazo fatal · ${d.titulo.trim().slice(0, 120)}` : 'Prazo fatal'
  const base = `${origem === 'pericia' ? 'Perícia' : 'Audiência'} ${tipoLegivel(d.tipo)}`.trim()
  const quem = nivel === 'nome' ? (d.cliente ?? '').trim().slice(0, 80) : iniciais(d.cliente)
  return quem ? `${base} · ${quem}` : base
}

function somaUmDia(dia: string): string {
  const x = new Date(`${dia}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + 1)
  return x.toISOString().slice(0, 10)
}

/** Corpo do evento do Google, ou null quando o compromisso deve sair da agenda (cancelado, apagado, sem data). */
export function corpoEvento(origem: Origem, ref: string, d: Dado | null, nivel: Nivel, linkApp: string): Record<string, unknown> | null {
  if (!d || d.cancelado) return null
  const base: Record<string, unknown> = {
    summary: tituloEvento(origem, d, nivel),
    description: `Abrir no HiAdv (precisa entrar): ${linkApp}`,
    visibility: 'private',
    transparency: origem === 'prazo' ? 'transparent' : 'opaque',
    extendedProperties: { private: { hiadv: `${origem}:${ref}` } },
  }
  if (origem !== 'prazo' && d.local) base.location = d.local.slice(0, 200)
  if (origem === 'prazo') {
    const dia = (d.dia ?? '').slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return null
    return { ...base, start: { date: dia }, end: { date: somaUmDia(dia) }, reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 15 * 60 }] } }
  }
  const ini = new Date(d.quando ?? '')
  if (Number.isNaN(ini.getTime())) return null
  const fim = new Date(ini.getTime() + 3600e3)
  return {
    ...base,
    start: { dateTime: ini.toISOString(), timeZone: FUSO }, end: { dateTime: fim.toISOString(), timeZone: FUSO },
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 24 * 60 }, { method: 'popup', minutes: 120 }] },
  }
}

/** Texto estável para comparar com o último envio (mesma assinatura = nada a fazer). */
export function textoAssinatura(corpo: Record<string, unknown> | null): string {
  const ord = (v: unknown): unknown => Array.isArray(v) ? v.map(ord) : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, ord((v as Record<string, unknown>)[k])])) : v
  return JSON.stringify(ord(corpo))
}

/** O token deixou de valer (a pessoa revogou no Google ou trocou a senha): desligar a conexão e avisar na tela. */
export function tokenPerdido(status: number, corpo: string): boolean {
  return status === 400 && /invalid_grant/.test(corpo) || status === 401
}

/** E-mail da conta Google, lido do id_token que o próprio Google devolveu na troca do código. */
export function emailDoIdToken(idToken: string | undefined): string | null {
  try {
    const p = (idToken ?? '').split('.')[1]
    if (!p) return null
    const json = JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((p.length + 3) % 4)))
    return typeof json.email === 'string' ? json.email.toLowerCase() : null
  } catch { return null }
}
