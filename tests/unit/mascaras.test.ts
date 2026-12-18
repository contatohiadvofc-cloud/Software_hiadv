import { describe, expect, it } from 'vitest'
import { cnpjValido, mascaraCep, mascaraCnpj, mascaraDocumento, mascaraNb, tipoDocumento } from '../../src/data/mascaras'

describe('máscaras de código', () => {
  it('documento vira CPF até 11 dígitos e CNPJ depois disso', () => {
    expect(mascaraDocumento('12345678909')).toBe('123.456.789-09')
    expect(tipoDocumento('12345678909')).toBe('cpf')
    expect(mascaraDocumento('17414496000142')).toBe('17.414.496/0001-42')
    expect(tipoDocumento('174144960001')).toBe('cnpj')
    expect(tipoDocumento('')).toBeNull()
  })
  it('CNPJ alfanumérico mantém as letras e a máscara', () => {
    expect(tipoDocumento('12ab')).toBe('cnpj')
    expect(mascaraCnpj('12abc34501de35')).toBe('12.ABC.345/01DE-35')
    expect(cnpjValido('12.ABC.345/01DE-35')).toBe(true)
    expect(cnpjValido('11.222.333/0001-81')).toBe(true)
    expect(cnpjValido('11.222.333/0001-80')).toBe(false)
  })
  it('CEP e NB', () => {
    expect(mascaraCep('89665000')).toBe('89665-000')
    expect(mascaraNb('7123456789')).toBe('712.345.678-9')
    expect(mascaraNb('712')).toBe('712')
  })
})
