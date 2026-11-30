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
