// Autos completos (PDF) do processo: o advogado baixa no sistema do tribunal, com o login dele, e anexa no HiAdv.
import type { Api } from './api'

export type VersaoAutos = { id: string; caminho: string; nome: string; tamanho: number; paginas: number | null; enviadoPor: string; criadoEm: string }
export type SistemaTribunal = { nome: string; url: string }

export const LIMITE_AUTOS = 200 * 1024 * 1024

/**
 * Qual sistema abrir para baixar os autos, pelo número CNJ (NNNNNNN-DD.AAAA.J.TR.OOOO).
 * Só os sistemas com endereço conhecido; para os outros, o advogado copia o número e abre o sistema dele.
 */
export function sistemaDoProcesso(cnj: string | null): SistemaTribunal | null {
  const d = (cnj ?? '').replace(/\D/g, '')
  if (d.length !== 20) return null
  const jtr = d.slice(13, 16), origem = d.slice(16, 20)
  if (jtr === '404') {
    if (origem.startsWith('72')) return { nome: 'eproc da Justiça Federal de SC', url: 'https://eproc.jfsc.jus.br/eprocV2/' }
    if (origem.startsWith('71')) return { nome: 'eproc da Justiça Federal do RS', url: 'https://eproc.jfrs.jus.br/eprocV2/' }
    if (origem.startsWith('70')) return { nome: 'eproc da Justiça Federal do PR', url: 'https://eproc.jfpr.jus.br/eprocV2/' }
    if (origem === '0000') return { nome: 'eproc do TRF4', url: 'https://eproc.trf4.jus.br/eproc2trf4/' }
  }
  const mapa: Record<string, SistemaTribunal> = {
    '824': { nome: 'eproc do TJSC', url: 'https://eproc1g.tjsc.jus.br/eproc/' },
    '821': { nome: 'eproc do TJRS', url: 'https://eproc1g.tjrs.jus.br/eproc/' },
    '816': { nome: 'Projudi do TJPR', url: 'https://projudi.tjpr.jus.br/projudi/' },
    '826': { nome: 'e-SAJ do TJSP', url: 'https://esaj.tjsp.jus.br/esaj/portal.do' },
    '512': { nome: 'PJe do TRT12 (SC)', url: 'https://pje.trt12.jus.br/primeirograu/login.seam' },
    '504': { nome: 'PJe do TRT4 (RS)', url: 'https://pje.trt4.jus.br/primeirograu/login.seam' },
    '509': { nome: 'PJe do TRT9 (PR)', url: 'https://pje.trt9.jus.br/primeirograu/login.seam' },
  }
  return mapa[jtr] ?? null
}

/** Autos desatualizados: chegou andamento depois da versão mais nova. */
export function autosDesatualizados(versoes: VersaoAutos[], ultimoAndamento: string | null): boolean {
  if (!versoes.length || !ultimoAndamento) return false
  return new Date(ultimoAndamento).getTime() > new Date(versoes[0].criadoEm).getTime()
}

/** Confere o arquivo antes de enviar; devolve a mensagem ou null. */
export function conferirAutos(f: { name: string; size: number; type: string }): string | null {
  if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) return 'Envie o PDF dos autos (o arquivo baixado do tribunal).'
  if (f.size <= 0) return 'O arquivo está vazio.'
  if (f.size > LIMITE_AUTOS) return 'O PDF passou de 200 MB. Baixe os autos em partes no tribunal e envie cada parte.'
  return null
}

/** Conta as páginas do PDF lendo o próprio arquivo (sem enviar a ninguém). */
export async function contarPaginas(bytes: Uint8Array): Promise<number | null> {
  try {
    const { PDFDocument } = await import('pdf-lib')
    return (await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })).getPageCount()
  } catch { return null }
}

export function tamanhoTela(b: number): string {
  return b >= 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} KB`
}

export function lerAutos(v: unknown): VersaoAutos[] {
  if (!Array.isArray(v)) return []
  const t = (x: unknown) => (typeof x === 'string' ? x : '')
  return v.filter((a) => a && typeof a === 'object').map((a: Record<string, unknown>) => ({
    id: t(a.id), caminho: t(a.caminho), nome: t(a.nome), tamanho: Number(a.tamanho) || 0,
    paginas: Number.isFinite(Number(a.paginas)) && a.paginas !== null ? Number(a.paginas) : null,
    enviadoPor: t(a.enviado_por ?? a.enviadoPor), criadoEm: t(a.criado_em ?? a.criadoEm),
  }))
}

export type AutosApi = Pick<Api, 'autos' | 'autosEnviar' | 'autosRemover' | 'autosLink'>

/** Prévia: guarda o PDF na memória do navegador para abrir de verdade. */
export function autosDemo(): AutosApi {
  const dados = new Map<string, VersaoAutos[]>()
  const blobs = new Map<string, Blob>()
  return {
    async autos(processo) { return [...(dados.get(processo) ?? [])] },
    async autosEnviar(processo, arquivo) {
      const erro = conferirAutos(arquivo); if (erro) throw new Error(erro)
      const caminho = `demo/${processo}/${Date.now()}.pdf`
      blobs.set(caminho, arquivo)
      const paginas = await contarPaginas(new Uint8Array(await arquivo.arrayBuffer()))
      const v: VersaoAutos = { id: `au${Date.now()}`, caminho, nome: arquivo.name, tamanho: arquivo.size, paginas, enviadoPor: 'ana@silvaprado.exemplo.br', criadoEm: new Date().toISOString() }
      dados.set(processo, [v, ...(dados.get(processo) ?? [])])
    },
    async autosRemover(id) { for (const [k, l] of dados) dados.set(k, l.filter((x) => x.id !== id)) },
    async autosLink(caminho) { const b = blobs.get(caminho); return b ? URL.createObjectURL(b) : null },
  }
}
