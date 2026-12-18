// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  categoriaPeloNome, conferirAnexo, documentosDemo, IA_MAX_DOCUMENTOS, lerDocumentosCaso, percentualEspaco, planejarLeituraIA,
  tamanhoEspaco, tipoDoArquivo,
} from '../../src/data/anexos'
import { montarPedidoIA } from '../../src/data/iaPrompts'

const MB = 1048576

describe('documentos do caso', () => {
  it('confere tipo, tamanho e espaço antes de enviar', () => {
    expect(conferirAnexo({ name: 'laudo.pdf', size: 10, type: 'application/pdf' })).toBeNull()
    expect(conferirAnexo({ name: 'foto.HEIC', size: 10, type: '' })).toBeNull()
    expect(conferirAnexo({ name: 'peticao.docx', size: 10, type: '' })).toBeNull()
    expect(conferirAnexo({ name: 'planilha.xlsx', size: 10, type: 'application/vnd.ms-excel' })).toMatch(/PDF, foto ou Word/)
    expect(conferirAnexo({ name: 'script.js', size: 10, type: 'text/javascript' })).toMatch(/PDF, foto ou Word/)
    expect(conferirAnexo({ name: 'vazio.pdf', size: 0, type: 'application/pdf' })).toMatch(/vazio/)
    expect(conferirAnexo({ name: 'grande.pdf', size: 31 * MB, type: 'application/pdf' })).toMatch(/30 MB/)
    expect(conferirAnexo({ name: 'a.pdf', size: 2 * MB, type: 'application/pdf' }, { usado: 4 * MB, limite: 5 * MB })).toMatch(/espaço do escritório acabou/)
    expect(conferirAnexo({ name: 'a.pdf', size: 1 * MB, type: 'application/pdf' }, { usado: 3 * MB, limite: 5 * MB })).toBeNull()
  })

  it('descobre o tipo pela extensão quando o navegador não diz', () => {
    expect(tipoDoArquivo({ name: 'Exame.JPG', type: '' })).toBe('image/jpeg')
    expect(tipoDoArquivo({ name: 'x.pdf', type: 'application/pdf' })).toBe('application/pdf')
  })

  it('sugere a categoria pelo nome e marca saúde', () => {
    expect(categoriaPeloNome('Laudo pericial.pdf')).toBe('laudo')
    expect(categoriaPeloNome('Ressonância joelho.pdf')).toBe('exame')
    expect(categoriaPeloNome('CNIS atualizado.pdf')).toBe('cnis')
    expect(categoriaPeloNome('Sentença.pdf')).toBe('decisao')
    expect(categoriaPeloNome('foto qualquer.jpg')).toBe('outro')
  })

  it('a IA lê PDF e foto, até 20 documentos e 20 MB por pedido', () => {
    const doc = (i: number, tipo = 'application/pdf', tamanho = 1000) => ({ id: `d${i}`, origem: 'anexo' as const, nome: `Doc ${i}`, tipo, tamanho })
    const p1 = planejarLeituraIA([doc(1), doc(2, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'), doc(3, 'image/heic')])
    expect(p1.vao).toEqual([{ origem: 'anexo', id: 'd1' }])
    expect(p1.fora.map((f) => f.nome)).toEqual(['Doc 2', 'Doc 3'])
    const muitos = planejarLeituraIA(Array.from({ length: 25 }, (_, i) => doc(i)))
    expect(muitos.vao).toHaveLength(IA_MAX_DOCUMENTOS)
    expect(muitos.fora).toHaveLength(5)
    const pesados = planejarLeituraIA([doc(1, 'application/pdf', 15 * MB), doc(2, 'application/pdf', 10 * MB), doc(3, 'image/png', 4 * MB)])
    expect(pesados.vao.map((v) => v.id)).toEqual(['d1', 'd3'])
    expect(pesados.fora[0].motivo).toMatch(/20 MB/)
  })

  it('junta anexos, documentos do cliente e autos, do mais novo ao mais antigo', () => {
    const r = lerDocumentosCaso({
      anexos: [{ id: 'a1', nome: 'Laudo.pdf', tipo: 'application/pdf', tamanho: 10, categoria: 'laudo', saude: true, por: 'x@y', em: '2026-12-10T10:00:00Z' }],
      cliente: [{ id: 'c1', nome: 'Página 1.jpg', tipo: 'image/jpeg', tamanho: 5, pedido: 'RG', em: '2026-12-12T10:00:00Z' }],
      autos: [{ id: 'u1', nome: 'Autos.pdf', tamanho: 99, em: '2026-12-01T10:00:00Z' }],
      ia_autorizacao: 'nao',
    })
    expect(r.documentos.map((d) => d.origem)).toEqual(['cliente', 'anexo', 'autos'])
    expect(r.documentos[1]).toMatchObject({ categoria: 'laudo', saude: true })
    expect(r.documentos[2].tipo).toBe('application/pdf')
    expect(r.iaAutorizacao).toBe('nao')
    expect(lerDocumentosCaso(null)).toEqual({ documentos: [], iaAutorizacao: null })
    expect(lerDocumentosCaso({ anexos: [{ id: 'a', categoria: '<script>' }] }).documentos[0].categoria).toBeNull()
  })

  it('mostra o espaço em números', () => {
    expect(percentualEspaco({ usado: 4 * MB, limite: 5 * MB })).toBe(80)
    expect(percentualEspaco({ usado: 9 * MB, limite: 5 * MB })).toBe(100)
    expect(percentualEspaco(null)).toBe(0)
    expect(tamanhoEspaco(5 * 1073741824)).toBe('5,0 GB')
    expect(tamanhoEspaco(1.5 * MB)).toBe('1,5 MB')
  })

  it('o pedido à IA aceita documentos do caso sem texto colado', () => {
    const p = montarPedidoIA({ acao: 'resumo_documento', documentos: [{ origem: 'anexo', id: 'x' }] })
    expect(p.mensagem).toMatch(/DOCUMENTOS DO CASO: 1 documento/)
    expect(() => montarPedidoIA({ acao: 'resumo_documento' })).toThrow(/Cole o texto/)
    expect(() => montarPedidoIA({ acao: 'resumo_documento', documentos: Array.from({ length: 21 }, (_, i) => ({ origem: 'anexo' as const, id: String(i) })) })).toThrow(/até 20/)
  })

  it('a prévia guarda, lista e tira da lista', async () => {
    const api = documentosDemo()
    const antes = await api.documentosCaso('k1')
    expect(antes.documentos.length).toBeGreaterThan(0)
    const arquivo = new File([new Uint8Array([37, 80, 68, 70])], 'Atestado médico.pdf', { type: 'application/pdf' })
    await api.anexoEnviar('k1', arquivo, 'atestado', false)
    const depois = await api.documentosCaso('k1')
    expect(depois.documentos[0]).toMatchObject({ nome: 'Atestado médico.pdf', saude: true, origem: 'anexo' })
    await api.anexoRemover(depois.documentos[0].id)
    expect((await api.documentosCaso('k1')).documentos.length).toBe(antes.documentos.length)
    await api.clienteIaAutorizacao('k1', 'sim')
    expect((await api.documentosCaso('k1')).iaAutorizacao).toBe('sim')
  })
})
