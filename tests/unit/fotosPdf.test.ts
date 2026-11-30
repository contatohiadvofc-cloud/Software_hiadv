// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import { avaliarFoto, montarPdf, nomeArquivoPdf } from '../../src/mp/fotos'

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

describe('nome do PDF', () => {
  it('data invertida aaaa_mm_dd (horário de Brasília) e o nome do documento', () => {
    expect(nomeArquivoPdf('Laudo do ortopedista', new Date('2026-11-30T12:00:00Z'))).toBe('2026_11_30 - Laudo do ortopedista.pdf')
    expect(nomeArquivoPdf('RG', new Date('2026-12-01T02:00:00Z'))).toBe('2026_11_30 - RG.pdf')
  })
  it('tira caracteres proibidos em nome de arquivo', () => {
    expect(nomeArquivoPdf('CNIS / CTPS: "frente"', new Date('2026-11-30T12:00:00Z'))).toBe('2026_11_30 - CNIS CTPS frente.pdf')
    expect(nomeArquivoPdf('   ', new Date('2026-11-30T12:00:00Z'))).toBe('2026_11_30 - Documento.pdf')
  })
})

describe('qualidade da foto', () => {
  const L = 40, A = 40
  const imagem = (f: (x: number, y: number) => number) => Array.from({ length: L * A }, (_, i) => f(i % L, Math.floor(i / L)))
  it('escura, clara e tremida', () => {
    expect(avaliarFoto(imagem(() => 20), L, A)).toBe('escura')
    expect(avaliarFoto(imagem(() => 250), L, A)).toBe('clara')
    expect(avaliarFoto(imagem((x) => 100 + x), L, A)).toBe('tremida')
  })
  it('texto nítido passa', () => {
    expect(avaliarFoto(imagem((x, y) => ((x + y) % 4 < 2 ? 30 : 220)), L, A)).toBeNull()
  })
})

describe('PDF único', () => {
  it('junta foto e PDF na ordem, cada foto numa página', async () => {
    const outro = await PDFDocument.create(); outro.addPage(); outro.addPage()
    const pdf = await montarPdf([new Blob([PNG], { type: 'image/png' }), new Blob([(await outro.save()) as Uint8Array<ArrayBuffer>], { type: 'application/pdf' })])
    expect(pdf.type).toBe('application/pdf')
    const lido = await PDFDocument.load(new Uint8Array(await pdf.arrayBuffer()))
    expect(lido.getPageCount()).toBe(3)
  })
})
