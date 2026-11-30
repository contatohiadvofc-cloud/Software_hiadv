// Documentos pedidos ao cliente: a equipe pede, o cliente envia pelo Meu Processo, a equipe confere.
import type { Api } from './api'

export type StatusPedido = 'aberta' | 'enviada' | 'reenviar' | 'conferida'
export type ArquivoPedido = { id: string; caminho: string; nome: string; tipo: string; tamanho: number; em: string }
export type PedidoDocumento = {
  id: string; titulo: string; detalhe: string | null; status: StatusPedido; motivo: string | null; prazo: string | null
  criadoEm: string; enviadoEm: string | null; conferidoEm: string | null; arquivos: ArquivoPedido[]
}

export const LIMITE_TITULO_PEDIDO = 120
export const LIMITE_DETALHE_PEDIDO = 600

export const NOMES_STATUS_PEDIDO: Record<StatusPedido, string> = {
  aberta: 'Aguardando o cliente', enviada: 'Chegou: conferir', reenviar: 'Pedido de novo', conferida: 'Conferido',
}

/** Confere o pedido antes de criar; devolve a mensagem para a equipe ou null. */
export function validarPedido(titulo: string, detalhe: string, prazo: string, hoje = new Date().toISOString().slice(0, 10)): string | null {
  const t = titulo.trim()
  if (!t) return 'Diga qual documento o cliente precisa enviar.'
  if (t.length > LIMITE_TITULO_PEDIDO) return `O nome do documento precisa ter até ${LIMITE_TITULO_PEDIDO} caracteres.`
  if (detalhe.trim().length > LIMITE_DETALHE_PEDIDO) return `A explicação precisa ter até ${LIMITE_DETALHE_PEDIDO} caracteres.`
  if (prazo && !/^\d{4}-\d{2}-\d{2}$/.test(prazo)) return 'Data inválida.'
  if (prazo && prazo < hoje) return 'O prazo não pode ser no passado.'
  return null
}

export function lerPedidos(v: unknown): PedidoDocumento[] {
  if (!Array.isArray(v)) return []
  const st = (s: unknown): StatusPedido => (s === 'enviada' || s === 'reenviar' || s === 'conferida' ? s : 'aberta')
  const t = (x: unknown) => (typeof x === 'string' ? x : '')
  const tn = (x: unknown) => (typeof x === 'string' && x ? x : null)
  return v.filter((p) => p && typeof p === 'object').map((p: Record<string, unknown>) => ({
    id: t(p.id), titulo: t(p.titulo), detalhe: tn(p.detalhe), status: st(p.status), motivo: tn(p.motivo), prazo: tn(p.prazo),
    criadoEm: t(p.criado_em ?? p.criadoEm), enviadoEm: tn(p.enviado_em ?? p.enviadoEm), conferidoEm: tn(p.conferido_em ?? p.conferidoEm),
    arquivos: (Array.isArray(p.arquivos) ? p.arquivos : []).map((a: Record<string, unknown>) => ({ id: t(a.id), caminho: t(a.caminho), nome: t(a.nome), tipo: t(a.tipo), tamanho: Number(a.tamanho) || 0, em: t(a.em) })),
  }))
}

export type PedidosApi = Pick<Api, 'pedidos' | 'pedidoCriar' | 'pedidoConferir' | 'pedidoCancelar' | 'pedidoArquivoLink'>

/** Prévia: tudo em memória, com um pedido já respondido para mostrar a conferência. */
export function pedidosDemo(): PedidosApi {
  const hoje = new Date().toISOString()
  const dados = new Map<string, PedidoDocumento[]>([['c1', [
    { id: 'pd1', titulo: 'Laudo do ortopedista', detalhe: 'Foto legível, todas as páginas.', status: 'enviada', motivo: null, prazo: null, criadoEm: hoje, enviadoEm: hoje, conferidoEm: null,
      arquivos: [{ id: 'pa1', caminho: 'demo/laudo-1.jpg', nome: 'Página 1.jpg', tipo: 'image/jpeg', tamanho: 412000, em: hoje }] },
  ]]])
  const achar = (id: string) => { for (const l of dados.values()) { const p = l.find((x) => x.id === id); if (p) return p } throw new Error('Pedido não encontrado.') }
  return {
    async pedidos(cliente) { return structuredClone(dados.get(cliente) ?? []) },
    async pedidoCriar(cliente, titulo, detalhe, prazo) {
      const erro = validarPedido(titulo, detalhe ?? '', prazo ?? ''); if (erro) throw new Error(erro)
      const id = `pd${Date.now()}`
      dados.set(cliente, [{ id, titulo: titulo.trim(), detalhe: detalhe?.trim() || null, status: 'aberta', motivo: null, prazo: prazo || null, criadoEm: new Date().toISOString(), enviadoEm: null, conferidoEm: null, arquivos: [] }, ...(dados.get(cliente) ?? [])])
      return id
    },
    async pedidoConferir(id, ok, motivo) {
      const p = achar(id); if (!ok && !motivo?.trim()) throw new Error('Explique ao cliente o que precisa mudar.')
      p.status = ok ? 'conferida' : 'reenviar'; p.motivo = ok ? null : motivo!.trim(); p.conferidoEm = ok ? new Date().toISOString() : null
    },
    async pedidoCancelar(id) { for (const [k, l] of dados) dados.set(k, l.filter((x) => x.id !== id)) },
    async pedidoArquivoLink() { return null },
  }
}
