import { describe, expect, it } from 'vitest'
import { nomeProduto } from '../../src/data/cadastro'

describe('nomeProduto', () => {
  it('troca o código do benefício pelo nome', () => {
    expect(nomeProduto('auxilio_acidente')).toBe('Auxílio-acidente')
    expect(nomeProduto('incapacidade_temporaria')).toBe('Auxílio-doença')
    expect(nomeProduto('bpc')).toBe('BPC/LOAS')
  })
  it('código desconhecido vira texto legível; texto livre passa como veio', () => {
    expect(nomeProduto('pensao_por_morte')).toBe('Pensao por morte')
    expect(nomeProduto('Reclamação trabalhista')).toBe('Reclamação trabalhista')
    expect(nomeProduto(null)).toBeNull()
  })
})
