import { describe, expect, it } from 'vitest'
import { baseAsaas, corpoCliente, corpoCobranca, erroAsaas, lerPagamento } from '../../supabase/functions/cobranca/nucleo'

describe('cobrança Asaas', () => {
  it('ambiente', () => {
    expect(baseAsaas('producao')).toBe('https://api.asaas.com/v3')
    expect(baseAsaas(null)).toBe('https://api-sandbox.asaas.com/v3')
  })
  it('cliente e cobrança', () => {
    const c = corpoCliente({ nome: 'Silva & Prado (teste)', documento: '11.222.333/0001-81', email: 'f@x.br', telefone: '5549999990000', cep: '89665-000', numero: '100' }, 'esc-1')
    expect(c).toMatchObject({ cpfCnpj: '11222333000181', mobilePhone: '49999990000', postalCode: '89665000', externalReference: 'esc-1' })
    const p = corpoCobranca({ id: 'c1', escritorio: 'e', descricao: 'HiAdv Sênior · mensalidade de 12/2026', valor: 328.79, vencimento: '2026-12-10', status: 'rascunho' }, 'cus_abc123', 'Silva & Prado')
    expect(p).toMatchObject({ customer: 'cus_abc123', billingType: 'UNDEFINED', value: 328.79, dueDate: '2026-12-10', externalReference: 'c1' })
    expect(() => corpoCobranca({ id: 'c', escritorio: 'e', descricao: 'x', valor: 1, vencimento: '2026-12-10', status: 'r' }, 'cus_abc123', 'X')).toThrow()
  })
  it('lê o pagamento e os erros', () => {
    expect(lerPagamento({ id: 'pay_123456789', invoiceUrl: 'https://www.asaas.com/i/1', bankSlipUrl: 'javascript:x' })).toEqual({ asaas_id: 'pay_123456789', link_fatura: 'https://www.asaas.com/i/1', link_boleto: null })
    expect(lerPagamento({ id: 'x' })).toBeNull()
    expect(erroAsaas({ errors: [{ description: 'CPF inválido' }] }, 400)).toBe('Asaas: CPF inválido')
    expect(erroAsaas({}, 401)).toMatch(/recusou a chave/)
  })
})
