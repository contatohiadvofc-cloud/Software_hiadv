import { describe, expect, it } from 'vitest'
import {
  baseAsaas, corpoClienteEscritorio, corpoCobrancaEscritorio, erroAsaasEscritorio, lerEventoAsaas, lerPagamento, testarAsaas, tokenAsaasConfere, type Busca,
} from '../../supabase/functions/conectores/nucleo'
import { cobrancaViva, mensagemCobranca, motivoSemBoleto, vencimentoBoleto, type CobrancaParcela, type Lancamento } from '../../src/data/financeiro'

// Dados fictícios. Nenhum teste chama a internet.
const parcela: Lancamento = { id: 'l1', sentido: 'entrada', etiqueta: 'Honorários', titulo: 'Parcela 1/3 · Bruno Teixeira', descricao: null, valor: 800, vencimento: '2026-12-10', pagoEm: null, clienteId: 'c1', cliente: 'Bruno Teixeira', telefone: '49999110002', honorarioId: 'h1' }
const cob = (status: CobrancaParcela['status']): CobrancaParcela => ({ id: 'cob1', lancamentoId: 'l1', ambiente: 'sandbox', status, valor: 800, vencimento: '2026-12-10', linkFatura: 'https://sandbox.asaas.com/i/x1', linhaDigitavel: null, pixCopia: null, erro: null })

describe('Asaas do escritório: núcleo da função', () => {
  it('cliente sem aviso automático do Asaas e com CPF/CNPJ obrigatório', () => {
    expect(corpoClienteEscritorio({ id: 'c1', nome: 'Bruno Teixeira', documento: '123.456.789-09', email: 'bruno@exemplo.br', telefone: '5549999110002' }))
      .toEqual({ name: 'Bruno Teixeira', cpfCnpj: '12345678909', email: 'bruno@exemplo.br', mobilePhone: '49999110002', externalReference: 'c1', notificationDisabled: true })
    expect(corpoClienteEscritorio({ id: 'c1', nome: 'X', documento: '11222333000181', email: 'sem-arroba', telefone: '12' })).not.toHaveProperty('email')
    expect(() => corpoClienteEscritorio({ id: 'c1', nome: 'X', documento: '123' })).toThrow(/CPF ou CNPJ/)
  })
  it('cobrança da parcela: boleto + Pix, mínimo de R$ 5 e cliente válido', () => {
    const p = corpoCobrancaEscritorio({ cobranca: 'k1', valor: 800.004, vencimento: '2026-12-18', titulo: 'Parcela 1/3 · Bruno', escritorio_nome: 'Silva & Prado' }, 'cus_abc1234')
    expect(p).toEqual({ customer: 'cus_abc1234', billingType: 'UNDEFINED', value: 800, dueDate: '2026-12-18', description: 'Parcela 1/3 · Bruno · Silva & Prado', externalReference: 'k1' })
    expect(() => corpoCobrancaEscritorio({ cobranca: 'k', valor: 4, vencimento: '2026-12-18', titulo: 'x', escritorio_nome: 'y' }, 'cus_abc1234')).toThrow(/R\$ 5,00/)
    expect(() => corpoCobrancaEscritorio({ cobranca: 'k', valor: 10, vencimento: '18/12/2026', titulo: 'x', escritorio_nome: 'y' }, 'cus_abc1234')).toThrow(/Vencimento/)
    expect(() => corpoCobrancaEscritorio({ cobranca: 'k', valor: 10, vencimento: '2026-12-18', titulo: 'x', escritorio_nome: 'y' }, 'cliente')).toThrow()
  })
  it('lê pagamento, evento do webhook e erros', () => {
    expect(baseAsaas('producao')).toBe('https://api.asaas.com/v3')
    expect(baseAsaas('sandbox')).toBe('https://api-sandbox.asaas.com/v3')
    expect(lerPagamento({ id: 'pay_123456789', invoiceUrl: 'https://www.asaas.com/i/1', bankSlipUrl: 'http://x' })).toEqual({ asaas_id: 'pay_123456789', link_fatura: 'https://www.asaas.com/i/1', link_boleto: null })
    expect(lerEventoAsaas({ event: 'PAYMENT_RECEIVED', payment: { id: 'pay_123456789', paymentDate: '2026-12-17' } })).toEqual({ evento: 'PAYMENT_RECEIVED', asaas_id: 'pay_123456789', data: '2026-12-17' })
    expect(lerEventoAsaas({ event: 'PAYMENT_OVERDUE', payment: { id: 'pay_123456789' } })?.data).toBeNull()
    expect(lerEventoAsaas({ event: 'PAYMENT_CREATED', payment: { id: 'pay_123456789' } })).toBeNull()
    expect(lerEventoAsaas({ event: 'PAYMENT_RECEIVED', payment: { id: "pay_1'; drop" } })).toBeNull()
    expect(erroAsaasEscritorio({}, 401)).toMatch(/Integrações/)
    expect(erroAsaasEscritorio(null, 0)).toMatch(/não respondeu/)
    expect(erroAsaasEscritorio({ errors: [{ description: 'CPF inválido' }] }, 400)).toBe('Asaas: CPF inválido')
  })
  it('token do aviso precisa ser idêntico', () => {
    const t = 'a'.repeat(48)
    expect(tokenAsaasConfere(t, t)).toBe(true)
    expect(tokenAsaasConfere(t, 'a'.repeat(47) + 'b')).toBe(false)
    expect(tokenAsaasConfere(t, null)).toBe(false)
    expect(tokenAsaasConfere('', '')).toBe(false)
  })
  it('teste da chave consulta o saldo no ambiente certo', async () => {
    const urls: string[] = []
    const ok: Busca = async (u) => { urls.push(u); return new Response('{"balance":0}', { status: 200 }) }
    expect(await testarAsaas(ok, '$aact_ficticia', 'producao')).toEqual({ ok: true, mensagem: 'Chave aceita pelo Asaas (produção).' })
    expect(urls[0]).toBe('https://api.asaas.com/v3/finance/balance')
    const recusa: Busca = async () => new Response('{}', { status: 401 })
    expect((await testarAsaas(recusa, '$aact_ficticia', 'sandbox')).mensagem).toMatch(/sandbox/)
    expect((await testarAsaas(ok, 'chave-sem-prefixo', 'sandbox')).ok).toBe(false)
  })
})

describe('Asaas do escritório: tela do Financeiro', () => {
  it('quando a parcela pode virar boleto', () => {
    expect(motivoSemBoleto(parcela, undefined)).toBeNull()
    expect(motivoSemBoleto(parcela, cob('cancelada'))).toBeNull()
    expect(motivoSemBoleto(parcela, cob('erro'))).toBeNull()
    expect(motivoSemBoleto(parcela, cob('emitida'))).toMatch(/já tem boleto/)
    expect(motivoSemBoleto({ ...parcela, pagoEm: '2026-12-10' }, undefined)).toMatch(/em aberto/)
    expect(motivoSemBoleto({ ...parcela, sentido: 'saida' }, undefined)).toMatch(/em aberto/)
    expect(motivoSemBoleto({ ...parcela, clienteId: null }, undefined)).toMatch(/cliente/)
    expect(motivoSemBoleto({ ...parcela, valor: 4.99 }, undefined)).toMatch(/R\$ 5,00/)
    expect(cobrancaViva(cob('vencida'))?.id).toBe('cob1')
    expect(cobrancaViva(cob('cancelada'))).toBeNull()
  })
  it('vencimento do boleto nunca no passado', () => {
    expect(vencimentoBoleto('2026-12-10', '2026-12-18')).toBe('2026-12-18')
    expect(vencimentoBoleto('2027-01-10', '2026-12-18')).toBe('2027-01-10')
  })
  it('lembrete leva o link só quando é https', () => {
    expect(mensagemCobranca(parcela, 'Silva & Prado', 'https://www.asaas.com/i/abc')).toContain('Boleto e Pix: https://www.asaas.com/i/abc')
    expect(mensagemCobranca(parcela, 'Silva & Prado', 'javascript:alert(1)')).not.toContain('Boleto')
    expect(mensagemCobranca(parcela, 'Silva & Prado')).toMatch(/^Olá, Bruno! Aqui é do Silva & Prado\. Passando para lembrar da parcela de R\$\s800,00 com vencimento em 10\/12\. Se já pagou/)
  })
})
