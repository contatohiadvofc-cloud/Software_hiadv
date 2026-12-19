import { describe, expect, it } from 'vitest'
import { diaDoPasso, lerPasso, ordenarPassos, prazosNoPassado, preverSequencia, textoPrazoRelativo, validarSequencia, type PassoSequencia, type Sequencia } from '../../src/data/sequencias'
import type { TipoTarefa } from '../../src/data/tarefas'

const tipos: TipoTarefa[] = [
  { id: 'conf', nome: 'Conferir', prazoDias: 1, responsavel: null, modelo: null, processual: false, ativo: true, ordem: 10 },
  { id: 'per', nome: 'Preparar perícia', prazoDias: 5, responsavel: 'rafael@x.br', modelo: 'Quesitos e documentos médicos.', processual: false, ativo: true, ordem: 80 },
]
const passo = (o: Partial<PassoSequencia>): PassoSequencia => ({ tipoId: 'conf', titulo: null, dias: 0, prioridade: 'normal', responsavel: null, detalhe: null, ...o })
const pericia: Sequencia = { id: 's1', nome: 'Perícia', referencia: 'Data da perícia', ativo: true, ordem: 10, passos: [
  passo({ tipoId: 'per', dias: -5, prioridade: 'alta' }),
  passo({ titulo: 'Conferir como foi a perícia', dias: 1, responsavel: 'ana@x.br' }),
] }

describe('diaDoPasso', () => {
  // 2027-01-20 é quarta-feira
  it('conta dias corridos a partir da referência', () => {
    expect(diaDoPasso('2027-01-20', 0)).toBe('2027-01-20')
    expect(diaDoPasso('2027-01-20', 1)).toBe('2027-01-21')
  })
  it('antes que cai no fim de semana volta para a sexta', () => {
    expect(diaDoPasso('2027-01-20', -4)).toBe('2027-01-15') // sábado 16 -> sexta 15
    expect(diaDoPasso('2027-01-20', -3)).toBe('2027-01-15') // domingo 17 -> sexta 15
  })
  it('depois que cai no fim de semana vai para a segunda', () => {
    expect(diaDoPasso('2027-01-20', 3)).toBe('2027-01-25') // sábado 23 -> segunda 25
    expect(diaDoPasso('2027-01-20', 4)).toBe('2027-01-25') // domingo 24 -> segunda 25
  })
})

describe('preverSequencia', () => {
  it('monta título com o cliente, data, responsável (passo → tipo → quem aplica) e o modelo do tipo', () => {
    const p = preverSequencia(pericia, '2027-01-20', tipos, 'Rita Moura', 'eu@x.br')
    expect(p).toEqual([
      { n: 1, incluir: true, tipoId: 'per', dias: -5, prioridade: 'alta', nome: 'Preparar perícia', titulo: 'Preparar perícia · Rita Moura', prazo: '2027-01-15', responsavel: 'rafael@x.br', detalhe: 'Quesitos e documentos médicos.' },
      { n: 2, incluir: true, tipoId: 'conf', dias: 1, prioridade: 'normal', nome: 'Conferir como foi a perícia', titulo: 'Conferir como foi a perícia · Rita Moura', prazo: '2027-01-21', responsavel: 'ana@x.br', detalhe: null },
    ])
  })
  it('sem tipo nem responsável, usa quem aplica', () => {
    const s = { ...pericia, passos: [passo({ tipoId: null, titulo: 'Redigir a inicial' })] }
    expect(preverSequencia(s, '2027-01-20', tipos, null, 'eu@x.br')[0]).toMatchObject({ titulo: 'Redigir a inicial', responsavel: 'eu@x.br' })
  })
  it('conta as datas que já passaram, só das marcadas', () => {
    const p = preverSequencia(pericia, '2027-01-20', tipos, null, 'eu@x.br')
    expect(prazosNoPassado(p, '2027-01-18')).toBe(1)
    expect(prazosNoPassado(p.map((t) => ({ ...t, incluir: t.n !== 1 })), '2027-01-18')).toBe(0)
  })
})

describe('validarSequencia', () => {
  const base = { nome: 'Perícia', referencia: 'Data da perícia', passos: pericia.passos }
  it('aceita um modelo certo', () => expect(validarSequencia(base, [])).toBeNull())
  it('nome repetido', () => expect(validarSequencia(base, [pericia])).toBe('Já existe um workflow com esse nome.'))
  it('editar o próprio não acusa repetido', () => expect(validarSequencia({ ...base, id: 's1' }, [pericia])).toBeNull())
  it('pede tipo ou título em cada tarefa', () => expect(validarSequencia({ ...base, passos: [passo({ tipoId: null, titulo: ' ' })] }, [])).toBe('Tarefa 1: escolha o tipo ou escreva o que fazer.'))
  it('pede pelo menos uma tarefa e a referência', () => {
    expect(validarSequencia({ ...base, passos: [] }, [])).toBe('Coloque pelo menos uma tarefa no workflow.')
    expect(validarSequencia({ ...base, referencia: '' }, [])).toMatch(/data de referência/)
  })
  it('prazo até 365 dias', () => expect(validarSequencia({ ...base, passos: [passo({ dias: -400 })] }, [])).toMatch(/365 dias/))
})

describe('apoio', () => {
  it('textoPrazoRelativo', () => {
    expect(textoPrazoRelativo(-10)).toBe('10 dias antes')
    expect(textoPrazoRelativo(1)).toBe('1 dia depois')
    expect(textoPrazoRelativo(0, 'Data da perícia')).toBe('No dia (data da perícia)')
  })
  it('ordenarPassos põe o que vem antes primeiro, mantendo a ordem dos empates', () => {
    const l = ordenarPassos([passo({ titulo: 'b', dias: 2 }), passo({ titulo: 'a', dias: -10 }), passo({ titulo: 'c', dias: 2 })])
    expect(l.map((p) => p.titulo)).toEqual(['a', 'b', 'c'])
  })
  it('lerPasso aceita o formato do servidor e corrige prioridade desconhecida', () => {
    expect(lerPasso({ tipo_id: 'conf', titulo: null, dias: -5, prioridade: 'urgente', responsavel: '', detalhe: null })).toEqual({ tipoId: 'conf', titulo: null, dias: -5, prioridade: 'normal', responsavel: null, detalhe: null })
  })
})
