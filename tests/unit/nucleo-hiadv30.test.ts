import { readFileSync } from 'node:fs'
import { totaisPorCliente, totalHonorarios, validarHonorario, validarLancamento, type Honorario, type Lancamento } from '../../src/data/financeiro'
import { quandoConferido } from '../../src/routes/ConferenciaPrazo'
import { criarApiDemo } from '../../src/data/apiDemo'

const l = (p: Partial<Lancamento>): Lancamento => ({ id: 'x', sentido: 'entrada', etiqueta: 'Honorários', titulo: 't', descricao: null, valor: 100, vencimento: '2026-11-10', pagoEm: null, clienteId: 'c', cliente: 'Rita Moura', telefone: null, honorarioId: null, ...p })

describe('financeiro: total por cliente', () => {
  it('separa recebido, a receber e atrasado e põe o maior atraso primeiro', () => {
    const t = totaisPorCliente([
      l({ id: '1', valor: 100.1, pagoEm: '2026-11-05' }),
      l({ id: '2', valor: 200.2, vencimento: '2026-11-01' }),
      l({ id: '3', valor: 50, vencimento: '2026-12-01' }),
      l({ id: '4', clienteId: 'd', cliente: 'Bruno', valor: 999, vencimento: '2026-11-02' }),
      l({ id: '5', sentido: 'saida', valor: 10 }),
      l({ id: '6', clienteId: null, valor: 7 }),
    ], '2026-11-20')
    expect(t.map((x) => x.cliente)).toEqual(['Bruno', 'Rita Moura'])
    expect(t[1]).toMatchObject({ recebido: 100.1, atrasado: 200.2, aReceber: 50 })
  })
  it('soma os contratos do cliente sem erro de centavos', () => {
    const h = (r: number, a: number, x: number): Honorario => ({ id: 'h', tipo: 'fixo', descricao: null, valorFixo: 1, parcelas: 1, percentualExito: null, status: 'ativo', criadoEm: '', recebido: r, aReceber: a, atrasado: x })
    expect(totalHonorarios([h(0.1, 0.2, 0), h(0.2, 0.1, 0.3)])).toEqual({ recebido: 0.3, aReceber: 0.3, atrasado: 0.3 })
  })
  it('recusa valor acima do teto do banco', () => {
    expect(validarLancamento({ sentido: 'entrada', titulo: 'Consulta', valor: '99.999.999.999,00', vencimento: '2026-11-10', etiqueta: '', cliente: null, pago: false })).toMatch(/alto demais/)
    expect(validarHonorario({ cliente: 'c', caso: null, tipo: 'fixo', descricao: '', valorFixo: '99999999999', parcelas: '1', primeiroVencimento: '2026-11-10', percentualExito: '' })).toMatch(/alto demais/)
  })
})

describe('prazo: intimação -> tarefa -> conferência -> Seu dia', () => {
  it('mostra quando foi conferido no fuso de Brasília', () => {
    expect(quandoConferido('2026-11-29T13:20:00Z')).toBe('29/11 às 10:20')
  })
  it('no demo, o prazo criado é fatal, aparece no Seu dia, é conferido, concluído e volta com o desfazer', async () => {
    const api = criarApiDemo()
    const pub = (await api.publicacoes(30, true)).find((p) => p.publicacao && !p.tarefa)!
    await api.criarTarefa({ titulo: 'Manifestar sobre o despacho', responsavel: '', prazo: '2026-12-15', detalhe: '', processoId: pub.processoId, fatal: true })
    const t = (await api.tarefas(null)).find((x) => x.titulo === 'Manifestar sobre o despacho')!
    expect(t.fatal).toBe(true)
    expect(t.conferidoPor ?? null).toBeNull()
    expect((await api.itensDoDia('')).find((i) => i.id === `t:${t.id}`)).toMatchObject({ tipo: 'prazo', dia: '2026-12-15' })
    await api.conferirPrazo(t.id)
    expect((await api.tarefas(null)).find((x) => x.id === t.id)!.conferidoPor).toBeTruthy()
    await api.conferirPrazo(t.id, true)
    expect((await api.tarefas(null)).find((x) => x.id === t.id)!.conferidoPor).toBeNull()
    await api.mudarTarefa(t.id, 'feita')
    expect((await api.itensDoDia('')).some((i) => i.id === `t:${t.id}`)).toBe(false)
    expect((await api.publicacoes(30, true)).find((p) => p.id === pub.id)!.tarefa).toMatchObject({ feita: true })
    await api.mudarTarefa(t.id, 'aberta')
    expect((await api.itensDoDia('')).some((i) => i.id === `t:${t.id}`)).toBe(true)
  })
  it('prazo comum não é conferido', async () => {
    const api = criarApiDemo()
    const comum = (await api.tarefas(null)).find((x) => !x.fatal)!
    await expect(api.conferirPrazo(comum.id)).rejects.toThrow(/fatal/)
  })
})

describe('hiadv30 (SQL)', () => {
  const sql = readFileSync('docs/sql/hiadv30-escopo-permissoes.sql', 'utf8')
  it('usa hiadv_pode de 2 argumentos e nunca to_regproc sem assinatura', () => {
    expect(sql).not.toMatch(/to_regproc\('public\.hiadv_pode'\)/)
    expect(sql).toMatch(/to_regprocedure\('public\.hiadv_pode\(text,text\)'\)/)
    expect(sql).not.toMatch(/hiadv_pode\('[a-z_]+'\)/)
  })
  it('toda função nova é security definer com search_path fixo e tem bloco de reverter', () => {
    const funcs = sql.match(/create or replace function[\s\S]*?\$(\$|fn\$)/g) ?? []
    expect(funcs.length).toBeGreaterThan(8)
    for (const f of funcs) expect(f).toMatch(/security definer set search_path to 'public'/)
    expect(sql).toMatch(/-- REVERTER/)
    const paraAnon = (sql.match(/^grant execute[^;]*\banon\b[^;]*;/gim) ?? [])
    expect(paraAnon.length).toBe(1)
    expect(paraAnon[0]).toMatch(/hiadv_pre_request/)
  })
})

describe('Meu Processo: nada interno vaza', () => {
  it('copia só os campos do cliente e descarta o resto', async () => {
    const { limparInicio, limparMensagens } = await import('../../src/mp/dados')
    const d = limparInicio({
      ok: true, escritorio: { nome: 'Silva', whatsapp: '49999990000', cidade: null, chave_api: 'x' }, cliente: 'Rita',
      casos: [{ area: 'Previdenciário', fase: 'Perícia', etapa: 2, etapas: 5, desde: null, concluido: false, responsavel: 'ana@x', nota_interna: 'segredo' }],
      compromissos: [{ tipo: 'Perícia', quando: '2026-12-10T12:00:00Z', local: 'INSS', perito: 'Dr. X' }],
      atualizacoes: [], pendencias: [{ id: 'p', titulo: 'RG', detalhe: null, status: 'qualquer', motivo: null, conferido_por: 'ana@x' }], nao_lidas: 2, expira_em: '2027-01-01',
    })
    const s = JSON.stringify(d)
    for (const proibido of ['chave_api', 'responsavel', 'segredo', 'perito', 'conferido_por', 'ana@x']) expect(s).not.toContain(proibido)
    expect(d.pendencias[0].status).toBe('aberta')
    expect(d.naoLidas).toBe(2)
    expect(limparMensagens([{ id: '1', autor: 'interna', texto: 'nota da equipe', em: '' }, { id: '2', autor: 'equipe', texto: 'Oi', em: '', email: 'ana@x' }]))
      .toEqual([{ id: '2', autor: 'equipe', texto: 'Oi', em: '' }])
  })
})
