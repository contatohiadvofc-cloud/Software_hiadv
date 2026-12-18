// Núcleo da função "lembretes": monta a chamada da Cloud API da Meta para o MODELO aprovado (template).
// Fica separado do index.ts para ser testado no Vitest sem Deno e sem internet.

/** Uma linha de lembretes_whatsapp_pendentes (docs/sql/hiadv63-lembretes-cliente.sql). */
export type Pendente = {
  escritorio_id: string; cliente_id: string; origem: 'pericia' | 'audiencia'; ref: string; data_hora: string; marco: '7d' | '1d' | '0d'
  telefone: string; nome: string; tipo: string; quando: string; dia: string; hora: string; local: string; escritorio: string; modelo: string; idioma: string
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
