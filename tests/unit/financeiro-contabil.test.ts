import { describe, expect, it } from 'vitest'
import { corpoNotaEscritorio, lerEventoNota, lerNota } from '../../supabase/functions/conectores/nucleo'
import {
  csvContador, descricaoNota, mesFechado, mesPodeFechar, montarDre, motivoSemNota, nomeArquivoContador, notaCancelavel, notaViva, opcoesCategoria, resultadoPorMes, resumoNota, validarCategoria,
  type CategoriaFin, type LinhaContador, type LinhaDre, type NotaParcela,
} from '../../src/data/financeiroContabil'

// Dados fictícios. Nenhum teste chama a internet.
const linhas: LinhaDre[] = [
  { mes: '2026-11', sentido: 'entrada', categoria: 'Honorários', grupo: 'receita', total: 1500, qtd: 2 },
  { mes: '2026-11', sentido: 'entrada', categoria: 'Sucumbência', grupo: 'receita', total: 1850.1, qtd: 1 },
  { mes: '2026-11', sentido: 'saida', categoria: 'Impostos e taxas', grupo: 'imposto', total: 142.3, qtd: 1 },
  { mes: '2026-11', sentido: 'saida', categoria: 'Aluguel', grupo: 'despesa', total: 900, qtd: 1 },
  { mes: '2026-12', sentido: 'entrada', categoria: 'Honorários', grupo: 'receita', total: 500, qtd: 1 },
  { mes: '2026-12', sentido: 'saida', categoria: 'Aluguel', grupo: 'despesa', total: 900, qtd: 1 },
]

describe('DRE em regime de caixa', () => {
  it('mês: receitas, impostos, receita líquida, despesas, resultado e margem', () => {
    const d = montarDre(linhas, '2026-11')
    expect(d.receitas.map((r) => r.categoria)).toEqual(['Sucumbência', 'Honorários'])
    expect(d.receitaBruta).toBe(3350.1)
    expect(d.totalImpostos).toBe(142.3)
    expect(d.receitaLiquida).toBe(3207.8)
    expect(d.totalDespesas).toBe(900)
    expect(d.resultado).toBe(2307.8)
    expect(d.margem).toBe(68.9)
  })
  it('ano soma os meses; mês sem receita não tem margem', () => {
    expect(montarDre(linhas, null).receitas.find((r) => r.categoria === 'Honorários')?.total).toBe(2000)
    expect(montarDre(linhas, '2027-01').margem).toBeNull()
    expect(montarDre([linhas[5]], '2026-12').resultado).toBe(-900)
  })
  it('resultado mês a mês em ordem', () => {
    expect(resultadoPorMes(linhas)).toEqual([
      { mes: '2026-11', entradas: 3350.1, saidas: 1042.3, resultado: 2307.8 },
      { mes: '2026-12', entradas: 500, saidas: 900, resultado: -400 },
    ])
  })
})

describe('categorias e fechamento', () => {
  const cats: CategoriaFin[] = [
    { id: '1', nome: 'Honorários', sentido: 'entrada', grupo: 'receita', ativo: true },
    { id: '2', nome: 'Aluguel', sentido: 'saida', grupo: 'despesa', ativo: true },
    { id: '3', nome: 'Antiga', sentido: 'saida', grupo: 'despesa', ativo: false },
  ]
  it('opções do formulário: só ativas do sentido, mais a etiqueta atual que não está na lista', () => {
    expect(opcoesCategoria(cats, 'saida')).toEqual(['Aluguel'])
    expect(opcoesCategoria(cats, 'saida', 'Despesas')).toEqual(['Aluguel', 'Despesas'])
    expect(opcoesCategoria(cats, 'entrada', 'honorários')).toEqual(['Honorários'])
  })
  it('nome de 2 a 40 letras', () => {
    expect(validarCategoria(' a ')).toMatch(/2 a 40/)
    expect(validarCategoria('x'.repeat(41))).toMatch(/2 a 40/)
    expect(validarCategoria('Perito assistente')).toBeNull()
  })
  it('só fecha mês que terminou', () => {
    expect(mesPodeFechar('2026-11', '2026-12-18')).toBe(true)
    expect(mesPodeFechar('2026-12', '2026-12-18')).toBe(false)
    expect(mesFechado([{ mes: '2026-11', fechadoPor: 'a', fechadoEm: '', recebido: 0, pago: 0, pendentes: 0 }], '2026-11')).toBe(true)
  })
})

describe('planilha do contador', () => {
  const l = (x: Partial<LinhaContador>): LinhaContador => ({ data: '2026-11-10', vencimento: '2026-11-10', sentido: 'entrada', categoria: 'Honorários', grupo: 'receita', descricao: 'Parcela 1/3', cliente: 'Maria Teste', documento: '11122233344', valor: 1000, forma: 'Asaas', nota: '42', ...x })
  it('BOM, ponto e vírgula, data e valor do Brasil, CPF formatado e saída negativa', () => {
    const csv = csvContador([l({}), l({ sentido: 'saida', grupo: 'despesa', categoria: 'Aluguel', descricao: 'Aluguel; sala 2', cliente: null, documento: null, valor: 800.5, forma: 'Baixa manual', nota: null })])
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    const [cab, a, b] = csv.slice(1).trim().split('\r\n')
    expect(cab).toBe('Data;Tipo;Grupo;Categoria;Descrição;Cliente;CPF/CNPJ;Valor;Forma;Nota fiscal;Vencimento')
    expect(a).toBe('10/11/2026;Entrada;Receitas;Honorários;Parcela 1/3;Maria Teste;111.222.333-44;1000,00;Asaas;42;10/11/2026')
    expect(b).toBe('10/11/2026;Saída;Despesas;Aluguel;"Aluguel; sala 2";;;-800,50;Baixa manual;;10/11/2026')
  })
  it('CNPJ formatado e fórmula vira texto', () => {
    const csv = csvContador([l({ documento: '11222333000181', descricao: '=HYPERLINK("x")' })])
    expect(csv).toContain('11.222.333/0001-81')
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
  })
  it('nome do arquivo sem acento', () => {
    expect(nomeArquivoContador('2026-11-01', '2026-11-30', 'Silva & Prado Advocacia')).toBe('financeiro-silva-prado-advocacia-2026-11-01-a-2026-11-30.csv')
  })
})

describe('NFS-e', () => {
  const nota = (status: NotaParcela['status']): NotaParcela => ({ id: 'n1', lancamentoId: 'l1', ambiente: 'sandbox', status, valor: 1000, descricao: 'Honorários', numero: status === 'emitida' ? '42' : null, linkPdf: null, linkXml: null, erro: status === 'erro' ? 'CPF inválido' : null })
  const paga = { sentido: 'entrada' as const, pagoEm: '2026-11-10', clienteId: 'c1' }
  it('só parcela de entrada recebida, com cliente e sem nota viva', () => {
    expect(motivoSemNota(paga, undefined)).toBeNull()
    expect(motivoSemNota({ ...paga, pagoEm: null }, undefined)).toMatch(/baixa/)
    expect(motivoSemNota({ ...paga, sentido: 'saida' }, undefined)).toMatch(/entrada/)
    expect(motivoSemNota({ ...paga, clienteId: null }, undefined)).toMatch(/cliente/)
    expect(motivoSemNota(paga, nota('emitida'))).toMatch(/já tem/)
    expect(motivoSemNota(paga, nota('erro'))).toBeNull()
    expect(motivoSemNota(paga, nota('cancelada'))).toBeNull()
  })
  it('situação, viva e cancelável', () => {
    expect(resumoNota(nota('emitida'))).toBe('Nota emitida nº 42 (teste)')
    expect(resumoNota(nota('erro'))).toBe('Nota não emitida (teste): CPF inválido')
    expect(notaViva(nota('cancelando'))).not.toBeNull()
    expect(notaCancelavel(nota('agendando'))).toBe(false)
    expect(notaCancelavel(nota('emitida'))).toBe(true)
    expect(descricaoNota('  ', 'Parcela 1/3')).toBe('Honorários advocatícios · Parcela 1/3')
    expect(descricaoNota('Serviços advocatícios', 'x')).toBe('Serviços advocatícios')
  })
  const base = { nota: 'n1', valor: 1000.004, descricao: 'Serviços advocatícios', iss: 5, titulo: 'Parcela 1/3', hoje: '2026-12-18', config: { nfse_servico_id: '123', nfse_servico_nome: 'Advocacia' } }
  it('corpo da nota: ligada à cobrança paga, ou ao cliente; serviço por ID ou código; NBS opcional', () => {
    expect(corpoNotaEscritorio({ ...base, pagamento: 'pay_123456789' }, null)).toEqual({
      payment: 'pay_123456789', serviceDescription: 'Serviços advocatícios', observations: 'Parcela 1/3', externalReference: 'n1', value: 1000, deductions: 0, effectiveDate: '2026-12-18',
      municipalServiceId: '123', municipalServiceName: 'Advocacia', updatePayment: false, taxes: { retainIss: false, iss: 5, cofins: 0, csll: 0, inss: 0, ir: 0, pis: 0 },
    })
    const c = corpoNotaEscritorio({ ...base, config: { nfse_servico_codigo: '17.14', nfse_servico_nome: 'Advocacia', nfse_nbs: '1.1301.10.00' } }, 'cus_abc1234')
    expect(c).toMatchObject({ customer: 'cus_abc1234', municipalServiceCode: '17.14', taxes: { nbsCode: '113011000' } })
    expect(c).not.toHaveProperty('payment')
    expect(c).not.toHaveProperty('municipalServiceId')
  })
  it('recusa sem serviço, sem cliente ou com descrição curta', () => {
    expect(() => corpoNotaEscritorio({ ...base, config: { nfse_servico_nome: 'Advocacia' } }, 'cus_abc1234')).toThrow(/serviço municipal/)
    expect(() => corpoNotaEscritorio(base, null)).toThrow(/Cliente/)
    expect(() => corpoNotaEscritorio({ ...base, descricao: 'abc' }, 'cus_abc1234')).toThrow(/Descreva/)
  })
  it('lê a nota agendada e os avisos de nota', () => {
    expect(lerNota({ id: 'inv_000000000232' })).toEqual({ asaas_id: 'inv_000000000232' })
    expect(lerNota({ id: 'pay_000000000232' })).toBeNull()
    expect(lerEventoNota({ event: 'INVOICE_AUTHORIZED', invoice: { id: 'inv_000000000232', number: 42, pdfUrl: 'https://x/nf.pdf', xmlUrl: 'javascript:1', novoCampo: true } }))
      .toEqual({ evento: 'INVOICE_AUTHORIZED', asaas_id: 'inv_000000000232', dados: { numero: '42', link_pdf: 'https://x/nf.pdf', link_xml: null, erro: null } })
    expect(lerEventoNota({ event: 'INVOICE_ERROR', invoice: { id: 'inv_000000000232', statusDescription: 'Código de serviço inválido' } })?.dados.erro).toBe('Código de serviço inválido')
    expect(lerEventoNota({ event: 'INVOICE_CREATED', invoice: { id: 'inv_000000000232' } })).toBeNull()
    expect(lerEventoNota({ event: 'PAYMENT_RECEIVED', payment: { id: 'pay_123456789' } })).toBeNull()
  })
})
