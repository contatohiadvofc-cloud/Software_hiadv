// Prepara as fotos no próprio celular antes do envio: reduz o tamanho e tira os dados escondidos da foto
// (localização, modelo do aparelho), redesenhando a imagem. PDF e HEIC seguem como estão.

export const LADO_MAX = 2400
export const MAX_ARQUIVOS = 10
export const MAX_BYTES = 15 * 1024 * 1024

/** Medidas finais mantendo a proporção, sem passar de LADO_MAX no lado maior. */
export function medidas(l: number, a: number, max = LADO_MAX): { l: number; a: number } {
  const maior = Math.max(l, a)
  if (maior <= max || maior <= 0) return { l, a }
  const f = max / maior
  return { l: Math.round(l * f), a: Math.round(a * f) }
}

/** Confere a lista antes de enviar; devolve a mensagem para o cliente ou null. */
export function conferirLista(arquivos: { size: number; type: string }[]): string | null {
  if (!arquivos.length) return 'Escolha ao menos uma foto ou arquivo.'
  if (arquivos.length > MAX_ARQUIVOS) return `Envie até ${MAX_ARQUIVOS} páginas de cada vez.`
  for (const [i, a] of arquivos.entries()) {
    if (!/^image\/|^application\/pdf$/.test(a.type) && a.type !== '') return `A página ${i + 1} não é foto nem PDF.`
    if (a.size > MAX_BYTES) return `A página ${i + 1} passou de 15 MB. Tire a foto de novo, um pouco mais longe.`
  }
  return null
}

/** Redesenha JPG/PNG/WEBP como JPG (sem EXIF). Se o navegador não conseguir abrir, envia o original. */
export async function prepararFoto(f: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type) || typeof createImageBitmap !== 'function') return f
  try {
    const img = await createImageBitmap(f, { imageOrientation: 'from-image' } as ImageBitmapOptions)
    const { l, a } = medidas(img.width, img.height)
    const c = document.createElement('canvas'); c.width = l; c.height = a
    const ctx = c.getContext('2d'); if (!ctx) return f
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, l, a); ctx.drawImage(img, 0, 0, l, a); img.close()
    const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.85))
    return b && b.size > 0 ? new File([b], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : f
  } catch { return f }
}

/** Nome do PDF entregue à equipe: data invertida (aaaa_mm_dd) e o nome do documento pedido. */
export function nomeArquivoPdf(titulo: string, quando = new Date()): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(quando).split('-')
  // eslint-disable-next-line no-control-regex -- remove caracteres de controle do nome do arquivo
  const nome = titulo.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Documento'
  return `${p[0]}_${p[1]}_${p[2]} - ${nome}.pdf`
}

export type ProblemaFoto = 'escura' | 'clara' | 'tremida'
export const AVISOS_FOTO: Record<ProblemaFoto, string> = {
  escura: 'A foto ficou escura. Procure um lugar com mais luz e tire de novo.',
  clara: 'A foto ficou clara demais (reflexo ou flash). Tire de novo sem o reflexo.',
  tremida: 'A foto ficou tremida ou fora de foco. Apoie o celular, espere focar e tire de novo.',
}

/**
 * Confere a qualidade numa versão pequena da foto em tons de cinza (0 a 255).
 * Brilho médio indica escura/clara; a variação das bordas (laplaciano) indica tremida.
 */
export function avaliarFoto(cinza: ArrayLike<number>, largura: number, altura: number): ProblemaFoto | null {
  const n = largura * altura; if (!n || cinza.length < n) return null
  let soma = 0; for (let i = 0; i < n; i++) soma += cinza[i]
  const media = soma / n
  if (media < 55) return 'escura'
  if (media > 235) return 'clara'
  let s = 0, s2 = 0, k = 0
  for (let y = 1; y < altura - 1; y++) for (let x = 1; x < largura - 1; x++) {
    const i = y * largura + x
    const v = 4 * cinza[i] - cinza[i - 1] - cinza[i + 1] - cinza[i - largura] - cinza[i + largura]
    s += v; s2 += v * v; k++
  }
  if (!k) return null
  const variancia = s2 / k - (s / k) ** 2
  return variancia < 40 ? 'tremida' : null
}

/** Lê a foto no navegador e devolve o problema encontrado (ou null). Em caso de dúvida, não avisa. */
export async function conferirFoto(f: Blob): Promise<ProblemaFoto | null> {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type) || typeof createImageBitmap !== 'function') return null
  try {
    const img = await createImageBitmap(f, { imageOrientation: 'from-image' } as ImageBitmapOptions)
    const { l, a } = medidas(img.width, img.height, 320)
    const c = document.createElement('canvas'); c.width = l; c.height = a
    const ctx = c.getContext('2d', { willReadFrequently: true }); if (!ctx) return null
    ctx.drawImage(img, 0, 0, l, a); img.close()
    const d = ctx.getImageData(0, 0, l, a).data
    const cinza = new Uint8ClampedArray(l * a)
    for (let i = 0; i < l * a; i++) cinza[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]
    return avaliarFoto(cinza, l, a)
  } catch { return null }
}

/** Junta fotos (JPG/PNG) e PDFs num único PDF A4, na ordem escolhida. */
export async function montarPdf(partes: Blob[]): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib')
  const doc = await PDFDocument.create()
  const A4 = { l: 595.28, a: 841.89 }, margem = 18
  for (const p of partes) {
    const bytes = new Uint8Array(await p.arrayBuffer())
    if (p.type === 'application/pdf') {
      const outro = await PDFDocument.load(bytes, { ignoreEncryption: true })
      for (const pg of await doc.copyPages(outro, outro.getPageIndices())) doc.addPage(pg)
      continue
    }
    const img = p.type === 'image/png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes)
    const paisagem = img.width > img.height
    const pag = doc.addPage(paisagem ? [A4.a, A4.l] : [A4.l, A4.a])
    const { width: W, height: H } = pag.getSize()
    const f = Math.min((W - 2 * margem) / img.width, (H - 2 * margem) / img.height)
    const w = img.width * f, h = img.height * f
    pag.drawImage(img, { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h })
  }
  doc.setTitle('Documento enviado pelo Meu Processo'); doc.setProducer('HiAdv'); doc.setCreator('HiAdv')
  return new Blob([(await doc.save()) as Uint8Array<ArrayBuffer>], { type: 'application/pdf' })
}
