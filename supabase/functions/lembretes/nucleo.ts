// Núcleo da função "lembretes": monta a chamada da Cloud API da Meta para o MODELO aprovado (template).
// Fica separado do index.ts para ser testado no Vitest sem Deno e sem internet.

/** Uma linha de lembretes_whatsapp_pendentes (docs/sql/hiadv63-lembretes-cliente.sql). */
export type Pendente = {
  escritorio_id: string; cliente_id: string; origem: 'pericia' | 'audiencia'; ref: string; data_hora: string; marco: '7d' | '1d' | '0d'
  telefone: string; nome: string; tipo: string; quando: string; dia: string; hora: string; local: string; escritorio: string; modelo: string; idioma: string
  provedor: 'meta' | 'conversapp'; canal: string | null
}

/** Parâmetros do modelo, na ordem do texto que vai para aprovação da Meta (MODELO_LEMBRETE). */
export const PARAMETROS = ['nome', 'tipo', 'quando', 'dia', 'hora', 'local', 'escritorio'] as const

/**
 * Texto para cadastrar na Meta (categoria Utilidade, idioma pt_BR, parâmetros nomeados).
 * Lembrete de compromisso marcado é exemplo de Utilidade na própria regra da Meta.
 */
export const MODELO_LEMBRETE = {
  name: 'lembrete_compromisso',
  language: 'pt_BR',
  category: 'utility',
  parameter_format: 'named',
  components: [{
    type: 'body',
    text: 'Olá, {{nome}}! Lembrete do escritório {{escritorio}}: a sua {{tipo}} é {{quando}}, dia {{dia}}, às {{hora}}. Local: {{local}}. Leve documento com foto. Dúvidas? Fale com a equipe pelo Meu Processo.',
    example: { body_text_named_params: [
      { param_name: 'nome', example: 'Rita' }, { param_name: 'escritorio', example: 'Silva & Prado Advocacia' },
      { param_name: 'tipo', example: 'perícia' }, { param_name: 'quando', example: 'amanhã' }, { param_name: 'dia', example: '19/12/2026' },
      { param_name: 'hora', example: '14:30' }, { param_name: 'local', example: 'Agência do INSS de Joaçaba' },
    ] },
  }],
} as const

/** Telefone do Brasil com DDI: 10 ou 11 dígitos ganham o 55 na frente. */
export function telefoneComDdi(t: string): string | null {
  let d = (t ?? '').replace(/\D/g, '')
  if (d.length === 10 || d.length === 11) d = '55' + d
  return /^55\d{10,11}$/.test(d) ? d : null
}

/** Texto curto e sem quebra de linha (a Meta recusa parâmetro com \n, tab ou 4+ espaços seguidos). */
export function limparParametro(v: string, max = 200): string {
  const t = (v ?? '').replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, max)
  return t || '-'
}

/** Chamada da Cloud API para mandar o modelo aprovado a um cliente. */
export function envioModelo(phoneNumberId: string, token: string, p: Pendente): { url: string; init: RequestInit } {
  if (!/^\d{6,20}$/.test(phoneNumberId)) throw new Error('ID do número inválido.')
  if (!token) throw new Error('Sem token do WhatsApp.')
  const para = telefoneComDdi(p.telefone)
  if (!para) throw new Error('Telefone do cliente inválido.')
  if (!/^[a-z0-9_]{1,512}$/.test(p.modelo)) throw new Error('Nome do modelo inválido.')
  const parameters = PARAMETROS.map((n) => ({ type: 'text', parameter_name: n, text: limparParametro(String(p[n] ?? '')) }))
  return {
    url: `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
    init: {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', recipient_type: 'individual', to: para, type: 'template',
        template: { name: p.modelo, language: { code: p.idioma || 'pt_BR' }, components: [{ type: 'body', parameters }] },
      }),
    },
  }
}

/** Erro da Meta em poucas palavras, sem repetir dados do cliente. */
export function erroDaMeta(d: unknown, status: number): string {
  const e = (d as { error?: { code?: number; message?: string } } | null)?.error
  if (e?.code === 132001) return 'Modelo não encontrado ou ainda não aprovado pela Meta.'
  if (e?.code === 131026) return 'O número do cliente não recebe WhatsApp.'
  if (e?.code === 131047) return 'Fora da janela de 24 horas sem modelo.'
  return `A Meta recusou (${e?.code ?? status}).`
}

// ---------------------------------------------------------------- Conversapp (WTS Chat, api.wts.chat)
// Para o escritório que já atende pelo Conversapp: o lembrete sai pelo mesmo número, com o modelo aprovado
// cadastrado lá, e fica no histórico da conversa. Mesmo formato do conector oficial do WTS Chat para n8n.

export const CONVERSAPP_API = 'https://api.wts.chat'

/** O escritório informa o número ("+55 49 3555-6767") ou o id do canal. Com letras, já é o id. */
export const ehIdDeCanal = (canal: string) => /[A-Za-z]/.test(canal) && /^[A-Za-z0-9-]{8,64}$/.test(canal)

/** Lista os canais (números) da conta do Conversapp, para achar o id pelo número. */
export function listaCanaisConversapp(chave: string): { url: string; init: RequestInit } {
  if (!chave) throw new Error('Sem chave do Conversapp.')
  return { url: `${CONVERSAPP_API}/chat/v1/channel`, init: { method: 'GET', headers: { Accept: 'application/json', Authorization: `Bearer ${chave}` } } }
}

/** Id do canal cujo número bate com o informado (compara os últimos 10 dígitos, com ou sem 55 e o 9). */
export function canalDoNumero(d: unknown, numero: string): string | null {
  const alvo = numero.replace(/\D/g, '')
  if (alvo.length < 10) return null
  const fim = (t: string) => t.replace(/\D/g, '').slice(-8)
  const lista = (Array.isArray(d) ? d : ((d as { items?: unknown[] } | null)?.items ?? [])) as { id?: unknown; identity?: { humanId?: unknown; platform?: unknown } }[]
  const achado = lista.find((c) => typeof c?.id === 'string' && typeof c.identity?.humanId === 'string' && fim(c.identity.humanId) === fim(alvo)
    && (!c.identity.platform || /whats/i.test(String(c.identity.platform))))
  return (achado?.id as string) ?? null
}

/** Lista uma página dos modelos do canal (para achar o id do modelo pelo nome). */
export function listaModelosConversapp(chave: string, canal: string, pagina: number): { url: string; init: RequestInit } {
  if (!chave) throw new Error('Sem chave do Conversapp.')
  if (!/^[A-Za-z0-9-]{8,64}$/.test(canal)) throw new Error('Canal do Conversapp inválido.')
  return {
    url: `${CONVERSAPP_API}/chat/v1/template?ChannelId=${encodeURIComponent(canal)}&pageNumber=${pagina}`,
    init: { method: 'GET', headers: { Accept: 'application/json', Authorization: `Bearer ${chave}` } },
  }
}

/** Da página de modelos: o id do modelo com esse nome, e se há mais páginas. */
export function lerModelosConversapp(d: unknown, nome: string): { id: string | null; mais: boolean } {
  const r = (d ?? {}) as { items?: { id?: unknown; name?: unknown }[]; hasMorePages?: unknown }
  const achado = (r.items ?? []).find((t) => t && t.name === nome && typeof t.id === 'string')
  return { id: (achado?.id as string) ?? null, mais: r.hasMorePages === true }
}

/** Envio do modelo aprovado pelo Conversapp. Nunca manda texto livre. */
export function envioConversapp(chave: string, canal: string, modeloId: string, p: Pendente): { url: string; init: RequestInit } {
  if (!chave) throw new Error('Sem chave do Conversapp.')
  if (!/^[A-Za-z0-9-]{8,64}$/.test(canal)) throw new Error('Canal do Conversapp inválido.')
  if (!modeloId) throw new Error('Modelo não encontrado no Conversapp.')
  const para = telefoneComDdi(p.telefone)
  if (!para) throw new Error('Telefone do cliente inválido.')
  const parameters = Object.fromEntries(PARAMETROS.map((n) => [n, limparParametro(String(p[n] ?? ''))]))
  return {
    url: `${CONVERSAPP_API}/chat/v1/message/send`,
    init: {
      method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
      body: JSON.stringify({
        from: canal, to: `+${para}`, body: { templateId: modeloId, parameters },
        options: { enableBot: false, hiddenSession: false, forceStartSession: false },
      }),
    },
  }
}

/** Erro do Conversapp em poucas palavras. */
export function erroDoConversapp(d: unknown, status: number): string {
  if (status === 401 || status === 403) return 'O Conversapp recusou a chave da API.'
  const t = (d as { text?: unknown; message?: unknown } | null)
  const msg = typeof t?.text === 'string' ? t.text : typeof t?.message === 'string' ? t.message : ''
  return `O Conversapp recusou (${status})${msg ? `: ${msg.slice(0, 120)}` : ''}.`
}
