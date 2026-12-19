import { describe, it, expect } from 'vitest'
import { casaWiki, dadoRealNoTexto, etiquetasDe, lerEtiquetas, naAba, pastasDe, type ItemBiblioteca } from '../../src/data/escritorio'
import { lerTextoWiki, resumoWiki, trechos } from '../../src/data/textoWiki'
import { deModelos } from '../../src/data/buscaGeral'

const item = (x: Partial<ItemBiblioteca>): ItemBiblioteca => ({
  id: 'b1', tipo: 'tese', titulo: 'Tese', area: null, peca: null, conteudo: null, link: null, arquivo: null, arquivoNome: null, tamanho: null,
  criadoPor: null, criadoEm: '2026-12-01T12:00:00Z', pasta: null, etiquetas: [], atualizadoEm: null, ...x,
})

describe('Wiki: organizar e achar', () => {
  it('etiquetas: separa por vírgula, tira espaço e repetida, até 10 de até 30 letras', () => {
    expect(lerEtiquetas(' INSS, perícia ,inss,, ')).toEqual(['INSS', 'perícia'])
    expect(lerEtiquetas(Array.from({ length: 12 }, (_, i) => `e${i}`).join(','))).toHaveLength(10)
    expect(lerEtiquetas('x'.repeat(40))[0]).toHaveLength(30)
  })
  it('busca sem acento em título, texto, pasta e etiquetas; todas as palavras precisam aparecer', () => {
    const b = item({ titulo: 'Sequela', conteudo: 'Redução da capacidade', pasta: 'Auxílio-acidente', etiquetas: ['perícia'] })
    expect(casaWiki(b, 'reducao')).toBe(true)
    expect(casaWiki(b, 'auxilio pericia')).toBe(true)
    expect(casaWiki(b, 'auxilio doenca')).toBe(false)
    expect(casaWiki(b, '  ')).toBe(true)
  })
  it('aba Arquivos junta tudo o que tem arquivo, de qualquer tipo', () => {
    expect(naAba(item({ tipo: 'modelo', arquivoNome: 'kit.docx' }), 'arquivos')).toBe(true)
    expect(naAba(item({ tipo: 'modelo', arquivoNome: 'kit.docx' }), 'modelo')).toBe(true)
    expect(naAba(item({ tipo: 'tese' }), 'arquivos')).toBe(false)
  })
  it('pastas em ordem alfabética e etiquetas mais usadas primeiro', () => {
    const l = [item({ pasta: 'Rotina', etiquetas: ['INSS'] }), item({ pasta: 'Auxílio', etiquetas: ['INSS', 'JEF'] }), item({ pasta: 'Rotina' })]
    expect(pastasDe(l)).toEqual(['Auxílio', 'Rotina'])
    expect(etiquetasDe(l)).toEqual(['INSS', 'JEF'])
  })
  it('avisa quando o modelo tem CPF, número de processo ou NB escrito', () => {
    expect(dadoRealNoTexto('CPF 123.456.789-09')).toBe('um CPF')
    expect(dadoRealNoTexto('Processo 5001234-56.2026.4.04.7210')).toBe('um número de processo')
    expect(dadoRealNoTexto('NB 123.456.789-0')).toBe('um número de benefício')
    expect(dadoRealNoTexto('{{cliente.cpf}} e {{caso.nb}}')).toBeNull()
  })
  it('no Ctrl K casa pelo texto e pela etiqueta e abre a página do item', () => {
    const [r] = deModelos([item({ id: 'b9', titulo: 'Checklist', tipo: 'procedimento', conteudo: 'Separar exames', etiquetas: ['perícia'], pasta: 'Rotina' })], 'exames')
    expect(r).toMatchObject({ titulo: 'Checklist', trecho: 'Procedimento · Rotina', destino: { to: '/wiki', search: { item: 'b9' } } })
    expect(deModelos([item({ etiquetas: ['perícia'] })], 'pericia')).toHaveLength(1)
  })
})

describe('Wiki: texto formatado', () => {
  it('títulos, listas, numeradas e parágrafos com quebra de linha', () => {
    const b = lerTextoWiki('# Resumo\nLinha 1\nLinha 2\n\n- um\n- dois\n1. passo\n2. outro\n\n## Fim')
    expect(b.map((x) => x.t)).toEqual(['titulo', 'paragrafo', 'lista', 'lista', 'titulo'])
    expect(b[0]).toMatchObject({ nivel: 2 })
    expect(b[1]).toMatchObject({ linhas: [[{ t: 'texto', v: 'Linha 1' }], [{ t: 'texto', v: 'Linha 2' }]] })
    expect(b[2]).toMatchObject({ numerada: false, itens: [[{ v: 'um' }], [{ v: 'dois' }]] })
    expect(b[3]).toMatchObject({ numerada: true })
    expect(b[4]).toMatchObject({ nivel: 3 })
  })
  it('negrito, link e variável viram trechos; HTML fica como texto', () => {
    expect(trechos('Veja **Tema 416** em https://stj.jus.br/x. Use {{cliente.nome}} <b>')).toEqual([
      { t: 'texto', v: 'Veja ' }, { t: 'negrito', v: 'Tema 416' }, { t: 'texto', v: ' em ' },
      { t: 'link', v: 'https://stj.jus.br/x', href: 'https://stj.jus.br/x' }, { t: 'texto', v: '. Use ' },
      { t: 'variavel', v: '{{cliente.nome}}' }, { t: 'texto', v: ' <b>' },
    ])
    expect(trechos('javascript:alert(1)')).toEqual([{ t: 'texto', v: 'javascript:alert(1)' }])
  })
  it('resumo sem as marcas, cortado no tamanho', () => {
    expect(resumoWiki('## Resumo\n**Sequela** consolidada\n- item')).toBe('Sequela consolidada item')
    expect(resumoWiki('a'.repeat(200), 20)).toHaveLength(20)
    expect(resumoWiki(null)).toBe('')
  })
})
