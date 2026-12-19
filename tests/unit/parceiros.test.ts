import { afterEach, describe, expect, it } from 'vitest'
import { criarApiDemo } from '../../src/data/apiDemo'
import { CHAVE_VER_COMO } from '../../src/lib/verComo'
import { diaSP } from '../../src/data/seuDia'
import {
  aRepassar, erroDoTermo, lerPercentual, navegadorCurto, mensagemRepasse, parceirosDaArea, percentualOutros, resumoCompartilhamento, textoTermo, totaisRateio,
  validarCompartilhamento, validarParceiro, validarRepasse, type Compartilhamento, type EdicaoParceiro, type Parceiro, type RateioParceiro,
} from '../../src/data/parceiros'

const base: EdicaoParceiro = { nome: 'Paulo Nunes', email: 'paulo@exemplo.br', oab: 'OAB/SC 1', telefone: '(49) 99999-0000', areas: ['judicial'], percentualPadrao: '30', observacao: '' }
const comp = (x: Partial<Compartilhamento>): Compartilhamento => ({
  id: 'c', parceiroId: 'p1', nome: 'Paulo', email: null, percentual: 30, veDocumentos: true, veFinanceiro: true, expiraEm: null,
  compartilhadoEm: '2026-12-01T00:00:00Z', compartilhadoPor: null, revogadoEm: null, situacao: 'ativo', temLogin: true, ultimoAcesso: null, ...x,
})
const parc = (x: Partial<Parceiro>): Parceiro => ({ id: 'p', nome: 'P', email: null, oab: null, telefone: null, areas: [], percentualPadrao: null, observacao: null, ativo: true, temLogin: false, aceitouEm: null, casosAtivos: 0, ...x })
const rat = (x: Partial<RateioParceiro>): RateioParceiro => ({ parceiroId: 'p', nome: 'Paulo Nunes', telefone: null, entrou: 1000, parte: 300, repassado: 0, casos: [], ...x })

describe('parceiros', () => {
  it('reconhece o erro do termo e resume o navegador', () => {
    expect(erroDoTermo(new Error('Aceite o termo de sigilo para entrar.'))).toBe(true)
    expect(erroDoTermo(new Error('Sem acesso.'))).toBe(false)
    expect(erroDoTermo('termo de sigilo')).toBe(false)
    expect(navegadorCurto('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36')).toBe('Chrome no Windows')
    expect(navegadorCurto('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1')).toBe('Safari no iPhone')
    expect(navegadorCurto(null)).toBeNull()
  })
  it('lê percentual com vírgula, ponto e %', () => {
    expect(lerPercentual('')).toBeNull()
    expect(lerPercentual('30')).toBe(30)
    expect(lerPercentual('12,5%')).toBe(12.5)
    expect(lerPercentual('101')).toBeNaN()
    expect(lerPercentual('abc')).toBeNaN()
  })
  it('valida o cadastro', () => {
    expect(validarParceiro(base)).toBeNull()
    expect(validarParceiro({ ...base, nome: 'P' })).toMatch(/nome/)
    expect(validarParceiro({ ...base, email: 'sem-arroba' })).toMatch(/e-mail/)
    expect(validarParceiro({ ...base, telefone: '123' })).toMatch(/WhatsApp/)
    expect(validarParceiro({ ...base, percentualPadrao: '150' })).toMatch(/0 a 100/)
    expect(validarParceiro({ ...base, email: '', telefone: '' })).toBeNull()
  })
  it('não deixa os percentuais do caso passarem de 100% nem a data ficar no passado', () => {
    const n = { caso: 'k', parceiro: 'p2', percentual: '50', veDocumentos: true, veFinanceiro: true, expiraEm: '' }
    expect(validarCompartilhamento(n, '2026-12-19', 40)).toBeNull()
    expect(validarCompartilhamento(n, '2026-12-19', 60)).toMatch(/100%/)
    expect(validarCompartilhamento({ ...n, parceiro: '' }, '2026-12-19', 0)).toMatch(/parceiro/)
    expect(validarCompartilhamento({ ...n, expiraEm: '2026-12-18' }, '2026-12-19', 0)).toMatch(/passado/)
    expect(validarCompartilhamento({ ...n, expiraEm: '2026-12-19' }, '2026-12-19', 0)).toBeNull()
  })
  it('soma só os outros parceiros que ainda têm acesso', () => {
    const lista = [comp({ parceiroId: 'p1', percentual: 30 }), comp({ parceiroId: 'p2', percentual: 20 }), comp({ parceiroId: 'p3', percentual: 50, situacao: 'revogado' })]
    expect(percentualOutros(lista, 'p1')).toBe(20)
    expect(percentualOutros(lista, 'novo')).toBe(50)
  })
  it('escolhe os parceiros ativos da área', () => {
    const lista = [parc({ id: 'a', areas: ['judicial'] }), parc({ id: 'b', areas: ['judicial'], ativo: false }), parc({ id: 'c', areas: ['trabalhista'] })]
    expect(parceirosDaArea(lista, 'judicial').map((p) => p.id)).toEqual(['a'])
  })
  it('calcula o que falta repassar sem ficar negativo', () => {
    expect(aRepassar(rat({ parte: 300, repassado: 100 }))).toBe(200)
    expect(aRepassar(rat({ parte: 300, repassado: 400 }))).toBe(0)
    expect(totaisRateio([rat({}), rat({ entrou: 500, parte: 200, repassado: 250 })])).toEqual({ entrou: 1500, parte: 500, repassado: 250, falta: 300 })
  })
  it('valida o repasse: valor, e data de hoje ou antes', () => {
    const r = { parceiro: 'p', valor: '300,00', data: '2026-12-19', descricao: '' }
    expect(validarRepasse(r, '2026-12-19')).toBeNull()
    expect(validarRepasse({ ...r, valor: '' }, '2026-12-19')).toMatch(/valor/)
    expect(validarRepasse({ ...r, data: '2026-12-20' }, '2026-12-19')).toMatch(/hoje ou antes/)
  })
  it('monta textos curtos para a ficha, o termo e o WhatsApp', () => {
    expect(resumoCompartilhamento(comp({ percentual: 12.5, veDocumentos: false, expiraEm: '2027-01-31' }))).toBe('12,5% · sem documentos · vê a parte dele · até 31/01/2027')
    expect(textoTermo('Lanhi Advogados')[0]).toContain('Lanhi Advogados')
    expect(textoTermo(null).join(' ')).toMatch(/LGPD/)
    expect(mensagemRepasse(rat({}), 300, 'Lanhi Advogados')).toMatch(/^Olá, Paulo! .*R\$\s?300,00/)
  })
})

describe('parceiros na demonstração', () => {
  afterEach(() => sessionStorage.removeItem(CHAVE_VER_COMO))
  it('compartilha, mostra no caso, tira o acesso e devolve', async () => {
    const api = criarApiDemo()
    const [paulo, marina] = await api.parceiros()
    expect(paulo.nome).toBe('Paulo Nunes')
    expect(marina.temLogin).toBe(false)
    const r = await api.casoCompartilhar({ caso: 'k1', parceiro: marina.id, percentual: '', veDocumentos: false, veFinanceiro: true, expiraEm: '' })
    expect(r.temLogin).toBe(false)
    const [c] = await api.casoParceiros('k1')
    expect(c).toMatchObject({ nome: 'Marina Costa', percentual: 40, veDocumentos: false, situacao: 'ativo' })
    await expect(api.casoCompartilhar({ caso: 'k1', parceiro: paulo.id, percentual: '70', veDocumentos: true, veFinanceiro: true, expiraEm: '' })).rejects.toThrow(/100%/)
    await api.casoTirarAcesso(c.id)
    expect((await api.casoParceiros('k1'))[0].situacao).toBe('revogado')
    await api.casoTirarAcesso(c.id, true)
    expect((await api.casoParceiros('k1'))[0].situacao).toBe('ativo')
  })
  it('o parceiro só vê o caso depois do termo de sigilo, e só a parte dele', async () => {
    const api = criarApiDemo()
    sessionStorage.setItem(CHAVE_VER_COMO, 'parceiro')
    const antes = await api.parceiroEstado()
    expect(antes).toMatchObject({ parceiro: true, aceitoEm: null, casos: 0 })
    expect(await api.casoParceiros('k6')).toEqual([])
    await api.parceiroAceitar()
    expect(await api.parceiroEstado()).toMatchObject({ parceiro: true, casos: 1 })
    expect((await api.casoParceiros('k6'))).toHaveLength(1)
    const parte = await api.parceiroMinhaParte('k6')
    expect(parte?.percentual).toBe(30)
    expect(parte!.recebido).toBeGreaterThan(0)
    expect(await api.parceiroMinhaParte('k1')).toBeNull()
    sessionStorage.removeItem(CHAVE_VER_COMO)
    const acessos = await api.parceiroAcessos('pa1')
    expect(acessos.some((x) => x.acao.startsWith('aceitou o termo') && x.ip)).toBe(true)
    sessionStorage.setItem(CHAVE_VER_COMO, 'parceiro')
    await expect(api.parceriasRateio('2026-01-01', '2026-12-31')).rejects.toThrow(/Sem acesso/)
  })
  it('rateio e repasse no Financeiro', async () => {
    const api = criarApiDemo()
    const mes = diaSP(new Date()).slice(0, 7)
    const ate = `${mes}-31`
    const antes = (await api.parceriasRateio(`${mes}-01`, ate))!
    const paulo = antes.find((r) => r.nome === 'Paulo Nunes')!
    expect(paulo.parte).toBe(Math.round(paulo.entrou * 30) / 100)
    const hoje = diaSP(new Date())
    await api.parceriaRepasse({ parceiro: paulo.parceiroId, valor: '100', data: hoje, descricao: '' })
    const depois = (await api.parceriasRateio(`${mes}-01`, ate))!.find((r) => r.nome === 'Paulo Nunes')!
    expect(depois.repassado).toBe(paulo.repassado + 100)
    const lanc = await api.finLista(`${mes}-01`, ate)
    expect(lanc.some((l) => l.etiqueta === 'Repasse a parceiro' && l.sentido === 'saida' && l.pagoEm === hoje)).toBe(true)
  })
})
