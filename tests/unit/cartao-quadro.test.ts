import { describe, expect, it } from 'vitest'
import { iniciais, itensDoCartao, opcoesDoCartao, ordenarItens, textoAgenda, textoPrazo } from '../../src/data/quadro'
import type { CampoDef } from '../../src/data/campos'

const campo = (chave: string, extra: Partial<CampoDef> = {}): CampoDef => ({ chave, rotulo: chave, tipo: 'texto', opcoes: null, ordem: 1, noCartao: false, ...extra })
const agora = new Date('2026-12-19T15:00:00Z')

describe('cartão do quadro (hiadv87)', () => {
  it('padrão: o que o cartão já mostrava vem antes do que é novo, até 7', () => {
    expect(itensDoCartao('trabalhista', null, [])).toEqual(['produto', 'processo', 'prazo', 'responsavel', 'dias', 'checklist'])
    expect(itensDoCartao('trabalhista', null, [campo('vara', { noCartao: true }), campo('fase', { noCartao: true })]))
      .toEqual(['produto', 'processo', 'campo:vara', 'campo:fase', 'prazo', 'dias', 'checklist'])
  })
  it('escolha salva vale e descarta o que a área não tem', () => {
    expect(itensDoCartao('trabalhista', ['nb', 'telefone', 'campo:sumiu'], [])).toEqual(['telefone'])
    expect(itensDoCartao('administrativo', ['nb', 'der'], [])).toEqual(['nb', 'der'])
  })
  it('NB e DER só nas áreas previdenciárias; texto longo não vai ao cartão', () => {
    const t = opcoesDoCartao('trabalhista', [campo('verbas', { tipo: 'texto_longo' }), campo('vara')]).map((o) => o.chave)
    expect(t).not.toContain('nb'); expect(t).not.toContain('campo:verbas'); expect(t).toContain('campo:vara')
    expect(opcoesDoCartao('judicial', []).map((o) => o.chave)).toContain('der')
  })
  it('ordena na ordem fixa do cartão', () => {
    expect(ordenarItens('trabalhista', [], ['telefone', 'dias', 'produto'])).toEqual(['produto', 'dias', 'telefone'])
  })
  it('prazo em alerta com 3 dias ou menos', () => {
    expect(textoPrazo('2026-12-19', true, agora)).toEqual({ texto: 'Fatal hoje', alerta: true, vencido: false })
    expect(textoPrazo('2026-12-20', false, agora).texto).toBe('Prazo amanhã')
    expect(textoPrazo('2026-12-22', false, agora)).toMatchObject({ texto: 'Prazo em 3 dias', alerta: true })
    expect(textoPrazo('2026-12-23', false, agora)).toMatchObject({ alerta: false })
    expect(textoPrazo('2026-12-17', false, agora)).toEqual({ texto: 'Prazo vencido há 2 dias', alerta: true, vencido: true })
    expect(textoPrazo('2027-01-15', false, agora).texto).toBe('Prazo 15/01/2027')
  })
  it('agenda no horário de Brasília e iniciais', () => {
    expect(textoAgenda('Perícia', '2026-12-22T12:30:00Z')).toBe('Perícia 22/12 às 09:30')
    expect(iniciais('Ana Prado')).toBe('AP'); expect(iniciais('Júlia')).toBe('J'); expect(iniciais('rafael.souza@x.br')).toBe('RS')
  })
})
