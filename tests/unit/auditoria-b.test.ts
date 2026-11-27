import { criarArrasto, PARADO, TEMPO_TOQUE_MS, type EstadoArrasto } from '../../src/lib/arrastarCartao'
import { dataBR, lerDataBR, mascaraData, semanasDoMes, somarDias, mesBR, diaSemanaBR } from '../../src/data/datas'
import { casaClienteCompleto, codigoDoCliente, dadosParaComparar, erroCampoCliente, linkLigar, mascaraCpf, mascaraTelefone, ordenarClientes, type ClienteResumo } from '../../src/data/clientes'
import { cpfValido, lerPlanilha, validarCliente } from '../../src/data/cadastro'
import { cnjValido, mascaraCnj } from '../../src/data/processos'
import { filtrarTarefas, prazoAdiado, tarefasPorDia, validarTarefaCampo, type Tarefa } from '../../src/data/tarefas'
import { proximaEtapa, resumoPassagem } from '../../src/data/ficha'
import { filtrarLeads, type Lead } from '../../src/data/atendimentos'
import { criarApiDemo } from '../../src/data/apiDemo'

/** Agendador manual para testar o "segurar" sem relógio. */
function relogio() {
  let f: (() => void) | null = null
  return { agendar: (fn: () => void) => { f = fn; return 1 }, limpar: () => { f = null }, disparar: () => { const x = f; f = null; x?.() } }
}

describe('arrastar cartão por toque e mouse', () => {
  function montar() {
    const r = relogio(); const estados: EstadoArrasto[] = []; const soltos: [string, string][] = []
    const a = criarArrasto((e) => estados.push(e), (id, d) => soltos.push([id, d]), r.agendar, r.limpar)
    return { a, r, estados, soltos }
  }
  it('toque: segurar pega, mover marca a coluna, soltar move', () => {
    const { a, r, soltos } = montar()
    a.baixar('k1', 'novo', 'touch', 100, 100)
    expect(a.estado().fase).toBe('esperando')
    r.disparar()
    expect(a.estado().fase).toBe('arrastando')
    a.mover(300, 120, 'analise')
    expect(a.estado().alvo).toBe('analise')
    a.soltar()
    expect(soltos).toEqual([['k1', 'analise']])
    expect(a.estado()).toEqual(PARADO)
    expect(a.engolirClique()).toBe(true)
    expect(a.engolirClique()).toBe(false)
  })
  it('toque: mexer antes do tempo é rolagem e não pega o cartão', () => {
    const { a, r, soltos } = montar()
    a.baixar('k1', 'novo', 'touch', 100, 100)
    a.mover(100, 140, null)
    expect(a.estado().fase).toBe('parado')
    r.disparar(); a.soltar()
    expect(soltos).toEqual([])
    expect(TEMPO_TOQUE_MS).toBeGreaterThan(200)
  })
  it('mouse: mover alguns pixels já pega; soltar na mesma coluna não move', () => {
    const { a, soltos } = montar()
    a.baixar('k1', 'novo', 'mouse', 0, 0)
    a.mover(3, 0, 'novo'); expect(a.estado().fase).toBe('esperando')
    a.mover(20, 0, 'novo'); expect(a.estado().fase).toBe('arrastando')
    expect(a.estado().alvo).toBeNull()
    a.soltar()
    expect(soltos).toEqual([])
  })
  it('clique simples não é engolido', () => {
    const { a } = montar()
    a.baixar('k1', 'novo', 'mouse', 0, 0); a.soltar()
    expect(a.engolirClique()).toBe(false)
  })
  it('cancelar (Esc ou sistema) solta sem mover', () => {
    const { a, r, soltos } = montar()
    a.baixar('k1', 'novo', 'touch', 0, 0); r.disparar(); a.mover(50, 0, 'fim'); a.cancelar(); a.soltar()
    expect(soltos).toEqual([])
  })
})

describe('datas em pt-BR', () => {
  it('formata dia e instante no fuso de Brasília', () => {
    expect(dataBR('2026-11-27')).toBe('27/11/2026')
    expect(dataBR('2026-11-28T01:30:00Z')).toBe('27/11/2026')
    expect(dataBR(null)).toBe('')
  })
  it('máscara e leitura dd/mm/aaaa', () => {
    expect(mascaraData('27112026')).toBe('27/11/2026')
    expect(mascaraData('2711')).toBe('27/11')
    expect(lerDataBR('27/11/2026')).toBe('2026-11-27')
    expect(lerDataBR('31/02/2026')).toBeNull()
    expect(lerDataBR('27/11/26')).toBeNull()
  })
  it('nomes de mês e dia em português', () => {
    expect(mesBR(2026, 11)).toBe('novembro de 2026')
    expect(diaSemanaBR('2026-11-27')).toMatch(/^sexta-feira/)
  })
  it('semanas do mês começam no domingo e cobrem o mês', () => {
    const s = semanasDoMes(2026, 11)
    expect(s[0][0].iso).toBe('2026-11-01') // 01/11/2026 é domingo
    const dias = s.flat().filter((d) => !d.fora).map((d) => d.iso)
    expect(dias).toHaveLength(30)
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01')
  })
})

describe('clientes: busca, máscaras e validação', () => {
  const c: ClienteResumo = { id: 'x', nome: 'José Antônio Lima', telefone: '49999110005', origem: null, desde: '2026-01-01', codigo: '02739', cpf: '52998224725', email: 'jose@exemplo.br' }
  it('acha por nome sem acento, código, CPF e telefone', () => {
    expect(casaClienteCompleto(c, 'jose antonio')).toBe(true)
    expect(casaClienteCompleto(c, '02739')).toBe(true)
    expect(casaClienteCompleto(c, '529.982.247-25')).toBe(true)
    expect(casaClienteCompleto(c, '99911-0005')).toBe(true)
    expect(casaClienteCompleto(c, '+55 49 99911')).toBe(true)
    expect(casaClienteCompleto(c, 'maria')).toBe(false)
  })
  it('código antigo colado no nome continua valendo', () => {
    expect(codigoDoCliente({ nome: '02811 - Rita Moura', codigo: null })).toBe('02811')
    expect(codigoDoCliente({ nome: 'Rita', codigo: ' 77 ' })).toBe('77')
  })
  it('máscaras de CPF e telefone', () => {
    expect(mascaraCpf('52998224725')).toBe('529.982.247-25')
    expect(mascaraCpf('5299')).toBe('529.9')
    expect(mascaraTelefone('49999110005')).toBe('(49) 99911-0005')
    expect(mascaraTelefone('4933221100')).toBe('(49) 3322-1100')
    expect(mascaraTelefone('5549999110005')).toBe('(49) 99911-0005')
  })
  it('erro por campo', () => {
    expect(erroCampoCliente('cpf', '111.111.111-11', cpfValido)).toMatch(/CPF/)
    expect(erroCampoCliente('cpf', '529.982.247-25', cpfValido)).toBeNull()
    expect(erroCampoCliente('telefone', '9999', cpfValido)).toMatch(/DDD/)
    expect(erroCampoCliente('codigo', 'com espaço', cpfValido)).toMatch(/20/)
    expect(erroCampoCliente('nome', ' ', cpfValido)).toMatch(/nome/)
    expect(validarCliente({ nome: 'Ana', codigo: 'a b' })).toMatch(/Código/)
  })
  it('ordena por nome (sem o código) ou por data', () => {
    const l = [{ ...c, id: '1', nome: '009 Zélia', desde: '2026-01-02' }, { ...c, id: '2', nome: 'Ana', desde: '2026-03-01' }]
    expect(ordenarClientes(l, 'nome').map((x) => x.id)).toEqual(['2', '1'])
    expect(ordenarClientes(l, 'recentes').map((x) => x.id)).toEqual(['2', '1'])
    expect(ordenarClientes(l, 'antigos').map((x) => x.id)).toEqual(['1', '2'])
  })
  it('duplicados mostram o que diferencia', () => {
    const d = dadosParaComparar(c, () => 'jan 2026')
    expect(d).toEqual(['Pasta 02739', 'CPF 529.***.***-25', '(49) 99911-0005', 'Desde jan 2026'])
    expect(dadosParaComparar({ nome: 'X', telefone: null }, () => '')).toEqual(['Sem telefone'])
  })
  it('link de ligar com DDI', () => {
    expect(linkLigar('(49) 99911-0005')).toBe('tel:+5549999110005')
    expect(linkLigar('123')).toBeNull()
  })
  it('planilha com coluna de código da pasta', () => {
    const p = lerPlanilha('Nome;Pasta;CPF\nAna;02739;')
    expect(p.clientes[0].codigo).toBe('02739')
  })
})

describe('CNJ', () => {
  // DV válido calculado pela regra do CNJ (módulo 97).
  function comDv(base: string) { // base = NNNNNNN + AAAAJTROOOO (18 dígitos)
    const n = base.slice(0, 7), r = base.slice(7)
    const dv = 98n - (BigInt(n + r + '00') % 97n)
    return `${n}${String(dv).padStart(2, '0')}${r}`
  }
  it('confere o dígito verificador', () => {
    const ok = comDv('500123420264047212')
    expect(cnjValido(ok)).toBe(true)
    expect(cnjValido(mascaraCnj(ok))).toBe(true)
    const errado = ok.slice(0, 7) + (ok.slice(7, 9) === '00' ? '01' : '00') + ok.slice(9)
    expect(cnjValido(errado)).toBe(false)
    expect(cnjValido('123')).toBe(false)
  })
  it('máscara ao digitar', () => {
    expect(mascaraCnj('50012345620264047212')).toBe('5001234-56.2026.4.04.7212')
    expect(mascaraCnj('500123456')).toBe('5001234-56')
  })
})

describe('tarefas', () => {
  const t = (id: string, titulo: string, prazo: string | null, extra: Partial<Tarefa> = {}): Tarefa => ({ id, titulo, detalhe: null, prazo, fatal: false, responsavel: null, ...extra })
  it('adiar parte do prazo, ou de hoje se atrasada/sem data', () => {
    expect(prazoAdiado('2026-12-01', 1, '2026-11-27')).toBe('2026-12-02')
    expect(prazoAdiado('2026-11-20', 7, '2026-11-27')).toBe('2026-12-04')
    expect(prazoAdiado(null, 1, '2026-11-27')).toBe('2026-11-28')
  })
  it('busca sem acento e filtro por responsável', () => {
    const l = [t('1', 'Petição', null, { detalhe: 'José Lima' }), t('2', 'Ligar', null, { responsavel: 'a@x' })]
    expect(filtrarTarefas(l, 'peticao jose').map((x) => x.id)).toEqual(['1'])
    expect(filtrarTarefas(l, '', 'a@x').map((x) => x.id)).toEqual(['2'])
    expect(filtrarTarefas(l, '', '').map((x) => x.id)).toEqual(['1'])
  })
  it('agrupa por dia para o calendário', () => {
    const m = tarefasPorDia([t('1', 'b', '2026-11-27'), t('2', 'a', '2026-11-27'), t('3', 'c', null)])
    expect(m.get('2026-11-27')?.map((x) => x.id)).toEqual(['2', '1'])
    expect(m.size).toBe(1)
  })
  it('validação aponta o campo', () => {
    expect(validarTarefaCampo({ titulo: '', responsavel: '', prazo: '', detalhe: '' })?.campo).toBe('titulo')
    expect(validarTarefaCampo({ titulo: 'Ok', responsavel: '', prazo: '2020-01-01', detalhe: '' }, '2026-11-27')?.campo).toBe('prazo')
    expect(validarTarefaCampo({ titulo: 'Ok', responsavel: '', prazo: '', detalhe: '' })).toBeNull()
  })
})

describe('passagem de bastão', () => {
  const etapas = [{ status: 'triagem', ordem: 1, final: false }, { status: 'analise', ordem: 2, final: false }, { status: 'arquivado', ordem: 9, final: true }]
  it('próxima etapa não pula para encerramento', () => {
    expect(proximaEtapa(etapas, 'triagem')).toBe('analise')
    expect(proximaEtapa(etapas, 'analise')).toBeNull()
  })
  it('resumo diz o que falta', () => {
    const r = resumoPassagem({ status: 'triagem', produto: null, relato: '', checklist: [{ item: 'cnis', rotulo: 'CNIS', feito: true, data: null }, { item: 'laudo', rotulo: 'Laudo', feito: false, data: null }] }, 'analise', 'ligar amanhã', (s) => s.toUpperCase())
    expect(r).toBe('Passagem de bastão: TRIAGEM → ANALISE. Checklist 1/2. Falta: Laudo. Sem relato do cliente. Nota: ligar amanhã')
  })
})

describe('atendimentos: busca e origem', () => {
  const l = (id: string, nome: string, extra: Partial<Lead> = {}): Lead => ({ id, nome, telefone: null, origem: null, area: null, assunto: null, etapa: 'novo', motivoPerda: null, responsavel: null, proximoContato: null, clienteId: null, criadoEm: '', ...extra })
  it('acha por nome, assunto ou telefone e filtra origem', () => {
    const lista = [l('1', 'João', { telefone: '49999110001', origem: 'Site' }), l('2', 'Maria', { assunto: 'auxílio-acidente', origem: 'WhatsApp' })]
    expect(filtrarLeads(lista, 'joao').map((x) => x.id)).toEqual(['1'])
    expect(filtrarLeads(lista, 'auxilio').map((x) => x.id)).toEqual(['2'])
    expect(filtrarLeads(lista, '99911').map((x) => x.id)).toEqual(['1'])
    expect(filtrarLeads(lista, '', 'WhatsApp').map((x) => x.id)).toEqual(['2'])
  })
})

describe('demo: arquivar, excluir e editar com desfazer', () => {
  it('tarefa excluída some e volta', async () => {
    const api = criarApiDemo()
    const antes = await api.tarefas(null)
    await api.excluirTarefa(antes[0].id)
    expect((await api.tarefas(null)).some((x) => x.id === antes[0].id)).toBe(false)
    await api.excluirTarefa(antes[0].id, true)
    expect((await api.tarefas(null)).some((x) => x.id === antes[0].id)).toBe(true)
  })
  it('cliente arquivado sai da busca e volta; editar grava código e confere CPF repetido', async () => {
    const api = criarApiDemo()
    await api.arquivarCliente('c3')
    expect((await api.clientes('')).some((c) => c.id === 'c3')).toBe(false)
    await api.arquivarCliente('c3', true)
    expect((await api.clientes('')).some((c) => c.id === 'c3')).toBe(true)
    await api.editarCliente('c3', { nome: 'José Lima', codigo: '03001', cpf: '', telefone: '(49) 99911-0003', email: '' })
    expect((await api.clientes('03001'))[0]?.id).toBe('c3')
    await expect(api.editarCliente('c4', { nome: 'Carla', codigo: '', cpf: '529.982.247-25', telefone: '', email: '' })).rejects.toThrow(/outro cliente/)
  })
})
