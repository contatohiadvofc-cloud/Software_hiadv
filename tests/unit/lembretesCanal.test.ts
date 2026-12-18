import { describe, expect, it } from 'vitest'
import { canalValido, mascaraCanal, validarLembretes } from '../../src/data/lembretes'

describe('número do WhatsApp no Conversapp', () => {
  it('formata o número do jeito que vier', () => {
    expect(mascaraCanal('+5549988170499')).toBe('(49) 98817-0499')
    expect(mascaraCanal('+55 (49) 3555-6767')).toBe('(49) 3555-6767')
    expect(mascaraCanal('49.3555.6767')).toBe('(49) 3555-6767')
    expect(mascaraCanal('4998')).toBe('(49) 98')
    expect(mascaraCanal('')).toBe('')
  })
  it('deixa o código do canal como está', () => {
    expect(mascaraCanal(' bdfc75a9-c741-4d2c-9f55-8ab03a3fd57b ')).toBe('bdfc75a9-c741-4d2c-9f55-8ab03a3fd57b')
  })
  it('valida DDD e número', () => {
    expect(canalValido('(49) 3555-6767')).toBe(true)
    expect(canalValido('(49) 98817-0499')).toBe(true)
    expect(canalValido('5549988170499')).toBe(true)
    expect(canalValido('(49) 3555-67')).toBe(false)
    expect(canalValido('bdfc75a9-c741-4d2c-9f55-8ab03a3fd57b')).toBe(true)
    const base = { whatsapp: true, modelo: 'lembrete_compromisso', idioma: 'pt_BR', confirmo: true, provedor: 'conversapp' as const }
    expect(validarLembretes({ ...base, canal: '(49) 3555-67' })).toMatch(/DDD/)
  })
})
