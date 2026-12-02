import { describe, expect, it } from 'vitest'
import { decodificarEntidades, limparTextoPublicacao, prazoNoTexto, resumoDaPublicacao, teorDaPublicacao } from '../../src/data/publicacoes'

// Textos reais de formato (dados de processo trocados por fictícios).
const COM_ENTIDADES = 'Monit&oacute;ria N&ordm; 0000000-00.2018.8.24.0037/SC AUTOR : FULANA DE TAL ADVOGADO(A) : ADV UM (OAB SC000001) ADVOGADO(A) : ADV DOIS ATO ORDINAT&Oacute;RIO Fica intimado o autor para, no prazo de 15 (quinze) dias efetuar o pagamento das dilig&ecirc;ncias do oficial de justi&ccedil;a, ficando ciente que as instru&ccedil;&otilde;es est&atilde;o dispon&iacute;veis no link.'
const COM_CSS = 'body{ padding: 10px; font-family: Times New Roman; font-size:13pt }; #divHeader{ line-height:25px; margin-bottom:30px }; #divBody{ max-width:90%; text-align:justify } MONITÓRIA Nº 0000000-00.2018.8.24.0037/SC RELATOR : JUIZ X AUTOR : FULANA ADVOGADO(A) : ADV UM ATO ORDINATÓRIO Intimação realizada no sistema eproc. O ato refere-se ao seguinte evento: Evento 206 - 18/06/2026 - Relatório de pesquisa de endereço'

describe('teor da publicação (o resumo fala do ato, não do cabeçalho)', () => {
  it('decodifica entidades e tira o CSS colado', () => {
    expect(decodificarEntidades('Monit&oacute;ria N&ordm; &#231;')).toBe('Monitória Nº ç')
    expect(limparTextoPublicacao(COM_CSS).startsWith('MONITÓRIA')).toBe(true)
  })
  it('começa no ato, depois dos advogados', () => {
    expect(teorDaPublicacao(COM_ENTIDADES).startsWith('ATO ORDINATÓRIO Fica intimado o autor')).toBe(true)
    expect(teorDaPublicacao(COM_CSS).startsWith('ATO ORDINATÓRIO Intimação realizada')).toBe(true)
  })
  it('resume com a frase da intimação e mantém o prazo', () => {
    expect(resumoDaPublicacao(COM_ENTIDADES)).toMatch(/^Fica intimado o autor para, no prazo de 15 \(quinze\) dias efetuar o pagamento das diligências/)
    expect(prazoNoTexto(teorDaPublicacao(COM_ENTIDADES))).toBe(15)
    expect(resumoDaPublicacao('Sem cabeçalho nenhum. Só um texto.')).toBe('Sem cabeçalho nenhum.')
  })
})

import { juntarDetalhe } from '../../src/data/publicacoes'
describe('juntarDetalhe', () => {
  it('soma a nova intimação sem repetir', () => {
    expect(juntarDetalhe('Intimação A', 'Intimação B')).toContain('Outra intimação com o mesmo prazo:\nIntimação B')
    expect(juntarDetalhe('Intimação A', 'Intimação A')).toBe('Intimação A')
    expect(juntarDetalhe(null, 'X')).toBe('X')
  })
})

describe('prazoNoTexto', () => {
  it('lê as formas comuns de prazo na intimação', () => {
    expect(prazoNoTexto('Intime-se a parte autora para, no prazo de 05 (cinco) dias, juntar o documento.')).toBe(5)
    expect(prazoNoTexto('Concedo o prazo de quinze (15) dias para manifestação.')).toBe(15)
    expect(prazoNoTexto('Manifeste-se em 10 (dez) dias úteis.')).toBe(10)
    expect(prazoNoTexto('Vista às partes.')).toBeNull()
  })
})
