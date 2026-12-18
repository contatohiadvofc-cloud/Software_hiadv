// Aba "Documentos" do caso: anexos da equipe, documentos enviados pelo cliente e autos, num lugar só.
// O arquivo fica no bucket privado "anexos"; o link temporário sai da função "anexos", que registra a abertura.
import type { Api } from './api'

export type OrigemDocumento = 'anexo' | 'cliente' | 'autos'
export type CategoriaAnexo = 'laudo' | 'exame' | 'atestado' | 'cnis' | 'decisao' | 'procuracao' | 'documento_pessoal' | 'outro'

export type DocumentoCaso = {
  id: string
  origem: OrigemDocumento
  nome: string
  tipo: string
  tamanho: number
  categoria: CategoriaAnexo | null
  saude: boolean
  /** Para os documentos do cliente: o pedido que ele respondeu. */
  pedido: string | null
  por: string | null
  em: string
}

export type DocumentosDoCaso = { documentos: DocumentoCaso[]; iaAutorizacao: 'sim' | 'nao' | null }
export type EspacoEscritorio = { usado: number; limite: number }
export type ItemDocumento = { origem: OrigemDocumento; id: string }

export const CATEGORIAS: { id: CategoriaAnexo; nome: string }[] = [
  { id: 'laudo', nome: 'Laudo' },
  { id: 'exame', nome: 'Exame' },
  { id: 'atestado', nome: 'Atestado' },
  { id: 'cnis', nome: 'CNIS' },
  { id: 'decisao', nome: 'Decisão' },
  { id: 'procuracao', nome: 'Procuração' },
  { id: 'documento_pessoal', nome: 'Documento pessoal' },
  { id: 'outro', nome: 'Outro' },
]
/** Categorias que já são dado de saúde. */
export const CATEGORIAS_SAUDE: CategoriaAnexo[] = ['laudo', 'exame', 'atestado']

export const LIMITE_ANEXO = 30 * 1024 * 1024
export const TIPOS_ANEXO: Record<string, string> = {
  'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heic',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
}
const POR_EXTENSAO: Record<string, string> = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}

/** Leitura pela IA: até 20 documentos e 20 MB por pedido (o arquivo vai inteiro, em PDF ou imagem). */
export const IA_MAX_DOCUMENTOS = 20
export const IA_MAX_BYTES = 20 * 1024 * 1024
/** Tipos que a IA lê direto (PDF e foto). Word e HEIC ficam guardados, mas não vão à IA. */
export const TIPOS_IA = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']

/** Tipo do arquivo pelo navegador ou, se vier vazio, pela extensão. */
export function tipoDoArquivo(f: { name: string; type: string }): string {
  if (f.type && TIPOS_ANEXO[f.type]) return f.type
  const ext = (f.name.split('.').pop() ?? '').toLowerCase()
  return POR_EXTENSAO[ext] ?? f.type ?? ''
}

/** Confere o arquivo antes de enviar; devolve a mensagem ou null. */
export function conferirAnexo(f: { name: string; size: number; type: string }, espaco?: EspacoEscritorio | null): string | null {
  if (!TIPOS_ANEXO[tipoDoArquivo(f)]) return 'Envie PDF, foto ou Word (.docx).'
  if (f.size <= 0) return 'O arquivo está vazio.'
  if (f.size > LIMITE_ANEXO) return 'O arquivo passou de 30 MB.'
  if (espaco && espaco.limite > 0 && espaco.usado + f.size > espaco.limite) return 'O espaço do escritório acabou. Libere espaço ou peça um pacote extra.'
  return null
}

/** Sugere a categoria pelo nome do arquivo (o advogado pode trocar antes de enviar). */
export function categoriaPeloNome(nome: string): CategoriaAnexo {
  const n = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  if (/laudo|pericia/.test(n)) return 'laudo'
  if (/exame|raio|ressonancia|tomografia|ultrassom|eletro|rx\b/.test(n)) return 'exame'
  if (/atestado/.test(n)) return 'atestado'
  if (/cnis/.test(n)) return 'cnis'
  if (/sentenca|decisao|acordao|despacho/.test(n)) return 'decisao'
  if (/procuracao/.test(n)) return 'procuracao'
  if (/\brg\b|cpf|identidade|cnh|comprovante/.test(n)) return 'documento_pessoal'
  return 'outro'
}

/** Quais documentos cabem num pedido à IA, na ordem da lista; o resto fica de fora com o motivo. */
export function planejarLeituraIA(docs: Pick<DocumentoCaso, 'id' | 'origem' | 'nome' | 'tipo' | 'tamanho'>[]): { vao: ItemDocumento[]; fora: { nome: string; motivo: string }[] } {
  const vao: ItemDocumento[] = []; const fora: { nome: string; motivo: string }[] = []
  let bytes = 0
  for (const d of docs) {
    if (!TIPOS_IA.includes(d.tipo)) { fora.push({ nome: d.nome, motivo: 'a IA lê só PDF e foto (JPG, PNG, WEBP)' }); continue }
    if (vao.length >= IA_MAX_DOCUMENTOS) { fora.push({ nome: d.nome, motivo: `passou de ${IA_MAX_DOCUMENTOS} documentos` }); continue }
    if (bytes + d.tamanho > IA_MAX_BYTES) { fora.push({ nome: d.nome, motivo: 'passou do tamanho que a IA lê de uma vez (20 MB)' }); continue }
    bytes += d.tamanho
    vao.push({ origem: d.origem, id: d.id })
  }
  return { vao, fora }
}

export function percentualEspaco(e: EspacoEscritorio | null | undefined): number {
  if (!e || e.limite <= 0) return 0
  return Math.min(100, Math.round((e.usado / e.limite) * 100))
}

export function tamanhoEspaco(b: number): string {
  if (b >= 1073741824) return `${(b / 1073741824).toFixed(1).replace('.', ',')} GB`
  if (b >= 1048576) return `${(b / 1048576).toFixed(1).replace('.', ',')} MB`
  return `${Math.max(1, Math.round(b / 1024))} KB`
}

/** Lê a resposta de hiadv_documentos_caso. */
export function lerDocumentosCaso(v: unknown): DocumentosDoCaso {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const t = (x: unknown) => (typeof x === 'string' ? x : '')
  const lista = (x: unknown) => (Array.isArray(x) ? x.filter((a) => a && typeof a === 'object') as Record<string, unknown>[] : [])
  const cats = CATEGORIAS.map((c) => c.id) as string[]
  const um = (a: Record<string, unknown>, origem: OrigemDocumento): DocumentoCaso => ({
    id: t(a.id), origem, nome: t(a.nome) || 'Documento', tipo: origem === 'autos' ? 'application/pdf' : t(a.tipo), tamanho: Number(a.tamanho) || 0,
    categoria: cats.includes(t(a.categoria)) ? t(a.categoria) as CategoriaAnexo : null,
    saude: a.saude === true, pedido: t(a.pedido) || null, por: t(a.por) || null, em: t(a.em),
  })
  const documentos = [...lista(o.anexos).map((a) => um(a, 'anexo')), ...lista(o.cliente).map((a) => um(a, 'cliente')), ...lista(o.autos).map((a) => um(a, 'autos'))]
    .sort((a, b) => (b.em > a.em ? 1 : b.em < a.em ? -1 : 0))
  const ia = t(o.ia_autorizacao)
  return { documentos, iaAutorizacao: ia === 'sim' || ia === 'nao' ? ia : null }
}

export type DocumentosApi = Pick<Api, 'documentosCaso' | 'anexoEnviar' | 'anexoRemover' | 'documentoLink' | 'espacoEscritorio' | 'clienteIaAutorizacao'>

/** Prévia: guarda os arquivos na memória do navegador para abrir de verdade. Dados fictícios. */
export function documentosDemo(): DocumentosApi {
  const dados = new Map<string, DocumentoCaso[]>()
  const blobs = new Map<string, Blob>()
  const autorizacao = new Map<string, 'sim' | 'nao' | null>()
  let usado = 812 * 1048576
  return {
    async documentosCaso(casoId) {
      if (!dados.has(casoId)) dados.set(casoId, [
        { id: `dm-${casoId}-1`, origem: 'cliente', nome: 'Exame de ressonância do joelho.pdf', tipo: 'application/pdf', tamanho: 1_250_000, categoria: null, saude: false, pedido: 'Exames do joelho', por: null, em: '2026-12-10T13:00:00Z' },
        { id: `dm-${casoId}-2`, origem: 'anexo', nome: 'Laudo do ortopedista (fictício).pdf', tipo: 'application/pdf', tamanho: 480_000, categoria: 'laudo', saude: true, pedido: null, por: 'ana@silvaprado.exemplo.br', em: '2026-12-08T17:30:00Z' },
      ])
      return { documentos: [...dados.get(casoId)!], iaAutorizacao: autorizacao.get(casoId) ?? null }
    },
    async anexoEnviar(casoId, arquivo, categoria, saude) {
      const erro = conferirAnexo(arquivo); if (erro) throw new Error(erro)
      const id = `dm${Date.now()}`
      blobs.set(id, arquivo); usado += arquivo.size
      const d: DocumentoCaso = { id, origem: 'anexo', nome: arquivo.name, tipo: tipoDoArquivo(arquivo), tamanho: arquivo.size, categoria, saude: saude || CATEGORIAS_SAUDE.includes(categoria), pedido: null, por: 'ana@silvaprado.exemplo.br', em: new Date().toISOString() }
      dados.set(casoId, [d, ...(dados.get(casoId) ?? [])])
    },
    async anexoRemover(id) { for (const [k, l] of dados) dados.set(k, l.filter((x) => x.id !== id)) },
    async documentoLink(item) { const b = blobs.get(item.id); return b ? URL.createObjectURL(b) : null },
    async espacoEscritorio() { return { usado, limite: 5 * 1073741824 } },
    async clienteIaAutorizacao(casoId, valor) { autorizacao.set(casoId, valor) },
  }
}
