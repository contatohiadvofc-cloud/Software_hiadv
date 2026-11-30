// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import { autosDemo, autosDesatualizados, conferirAutos, contarPaginas, lerAutos, sistemaDoProcesso } from '../../src/data/autos'

describe('autos do processo', () => {
  it('escolhe o sistema do tribunal pelo número CNJ', () => {
    expect(sistemaDoProcesso('5001234-56.2026.4.04.7212')?.nome).toMatch(/Federal de SC/)
    expect(sistemaDoProcesso('50012345620264047100')?.nome).toMatch(/RS/)
    expect(sistemaDoProcesso('0301234-56.2026.8.24.0019')?.nome).toMatch(/TJSC/)
    expect(sistemaDoProcesso('0000456-78.2026.5.12.0001')?.nome).toMatch(/TRT12/)
    expect(sistemaDoProcesso('0000456-78.2026.8.05.0001')).toBeNull()
    expect(sistemaDoProcesso(null)).toBeNull()
  })
  it('confere o arquivo', () => {
    expect(conferirAutos({ name: 'a.docx', size: 10, type: 'application/msword' })).toMatch(/PDF/)
    expect(conferirAutos({ name: 'a.pdf', size: 201 * 1024 * 1024, type: 'application/pdf' })).toMatch(/200 MB/)
    expect(conferirAutos({ name: 'autos.pdf', size: 10, type: '' })).toBeNull()
  })
  it('avisa quando chegou andamento depois da última versão', () => {
    const v = lerAutos([{ id: '1', caminho: 'x', nome: 'a.pdf', tamanho: '5', criado_em: '2026-11-20T10:00:00Z' }])
    expect(autosDesatualizados(v, '2026-11-25T10:00:00Z')).toBe(true)
    expect(autosDesatualizados(v, '2026-11-10T10:00:00Z')).toBe(false)
    expect(autosDesatualizados([], '2026-11-25T10:00:00Z')).toBe(false)
  })
  it('conta as páginas e a prévia guarda a versão', async () => {
    const d = await PDFDocument.create(); d.addPage(); d.addPage(); d.addPage()
    const bytes = await d.save()
    expect(await contarPaginas(bytes)).toBe(3)
    const api = autosDemo()
    await api.autosEnviar('p1', new File([bytes as Uint8Array<ArrayBuffer>], 'autos.pdf', { type: 'application/pdf' }))
    const [v] = await api.autos('p1')
    expect(v).toMatchObject({ nome: 'autos.pdf', paginas: 3 })
    await api.autosRemover(v.id); expect(await api.autos('p1')).toEqual([])
  })
})
