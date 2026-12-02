/** Peças geradas pela Redatora: rascunho → revisão → aprovação → protocolo (automático com dupla confirmação, ou à mão). */

export type StatusMinuta = 'rascunho' | 'aprovada' | 'enviando' | 'enviada' | 'protocolada' | 'erro_envio' | 'descartada'

export type Minuta = {
  id: string
  casoId: string
  cliente: string | null
  titulo: string
  texto: string
  faltas: string[]
  status: StatusMinuta
  criadoEm: string
  aprovadoPor: string | null
  aprovadoEm: string | null
  protocoloNumero: string | null
  protocoloEm: string | null
  protocoloMsg: string | null
}

export type ResumoProtocolo = { titulo: string; cliente: string | null; processo: string | null; destino: string; sistema: string | null }
export type ResultadoProtocolo = { ok: boolean; numero: string | null; mensagem: string }

export const ROTULO_MINUTA: Record<StatusMinuta, string> = {
  rascunho: 'Para revisar', aprovada: 'Aprovada', enviando: 'Enviando', enviada: 'Enviada para protocolo',
  protocolada: 'Protocolada', erro_envio: 'Envio falhou', descartada: 'Descartada',
}
export const TOM_MINUTA: Record<StatusMinuta, 'neutral' | 'info' | 'success' | 'warning' | 'danger'> = {
  rascunho: 'warning', aprovada: 'info', enviando: 'neutral', enviada: 'neutral', protocolada: 'success', erro_envio: 'danger', descartada: 'neutral',
}

/** Trechos "[completar: …]" que a IA (ou o modelo) deixou: a peça só é aprovada sem nenhum. */
export function faltasDoTexto(texto: string): string[] {
  const achados = [...String(texto ?? '').matchAll(/\[completar:\s*([^\]]{1,160})\]/gi)].map((m) => m[1].trim())
  return [...new Set(achados)]
}

export const podeEditar = (s: StatusMinuta) => s === 'rascunho' || s === 'aprovada' || s === 'erro_envio'
export const podeAprovar = (m: Pick<Minuta, 'status' | 'texto'>) => (m.status === 'rascunho' || m.status === 'erro_envio') && faltasDoTexto(m.texto).length === 0
export const podeProtocolar = (s: StatusMinuta) => s === 'aprovada' || s === 'erro_envio'

export function lerMinuta(m: Record<string, unknown>): Minuta {
  return {
    id: String(m.id), casoId: String(m.caso), cliente: (m.cliente as string) ?? null, titulo: String(m.titulo ?? 'Peça'), texto: String(m.texto ?? ''),
    faltas: Array.isArray(m.faltas) ? (m.faltas as string[]) : [], status: (m.status as StatusMinuta) ?? 'rascunho', criadoEm: String(m.criado_em ?? ''),
    aprovadoPor: (m.aprovado_por as string) ?? null, aprovadoEm: (m.aprovado_em as string) ?? null,
    protocoloNumero: (m.protocolo_numero as string) ?? null, protocoloEm: (m.protocolo_em as string) ?? null, protocoloMsg: (m.protocolo_msg as string) ?? null,
  }
}

/** Nome de arquivo no padrão do escritório (data invertida). */
export function nomeArquivoMinuta(m: Pick<Minuta, 'titulo'>, hoje = new Date()): string {
  const d = `${hoje.getFullYear()}_${String(hoje.getMonth() + 1).padStart(2, '0')}_${String(hoje.getDate()).padStart(2, '0')}`
  const base = m.titulo.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase().slice(0, 80)
  return `${d}-${base || 'peca'}.txt`
}
