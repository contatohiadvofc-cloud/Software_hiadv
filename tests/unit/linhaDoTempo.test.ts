import { dataDoItem, filtrarLinha, filtrosComItens, montarLinha, porMes } from '../../src/data/linhaDoTempo'
import { rotuloCaso } from '../../src/data/tarefas'

// 18/12/2026, 10h em São Paulo
const agora = new Date('2026-12-18T13:00:00Z')

const eventos = [
  { id: 'h:1', tipo: 'caso', quando: '2026-11-02T12:00:00Z', evento: 'status', de: null, para: 'pendente', quem: 'Ana' },
  { id: 'h:2', tipo: 'caso', quando: '2026-12-10T12:00:00Z', evento: 'status', de: 'pendente', para: 'ag. perícia', quem: 'Ana' },
  { id: 't:a', tarefa_id: 'a', tipo: 'prazo', titulo: 'Manifestação sobre o laudo', situacao: 'aberta', prazo: '2026-12-28', criada_em: '2026-12-16T14:00:00Z', quem: 'ana@x.br' },
  { id: 't:b', tarefa_id: 'b', tipo: 'tarefa', titulo: 'Pedir exames', situacao: 'aberta', prazo: '2026-12-15', criada_em: '2026-12-01T14:00:00Z' },
  { id: 't:c', tarefa_id: 'c', tipo: 'tarefa', titulo: 'Organizar pasta', situacao: 'aberta', prazo: null, criada_em: '2026-12-02T14:00:00Z' },
  { id: 't:d', tarefa_id: 'd', tipo: 'tarefa', titulo: 'Conferir CNIS', situacao: 'feita', prazo: '2026-12-05', criada_em: '2026-11-20T14:00:00Z', concluida_em: '2026-12-04T19:00:00Z' },
  { id: 'm:1', tipo: 'publicacao', quando: '2026-12-16T03:00:00Z', titulo: 'Intimação', detalhe: 'Manifeste-se em 15 dias', processo_id: 'p1', fonte: 'DJEN' },
  { id: 'm:2', tipo: 'andamento', quando: '2026-12-13T03:00:00Z', titulo: 'Juntada de laudo', processo_id: 'p1', fonte: 'Tribunal' },
  { id: 'p:1', tipo: 'pericia', quando: '2026-12-27T12:30:00Z', titulo: 'Perícia médica', detalhe: 'Joaçaba' },
  { id: 'p:0', tipo: 'pericia', quando: '2026-10-01T12:30:00Z', titulo: 'Perícia administrativa' },
  { id: 'f:1', tipo: 'honorario', titulo: 'Parcela 2/6', valor: 500, prazo: '2026-12-05', pago_em: '2026-12-05', situacao: 'paga' },
  { id: 'f:2', tipo: 'honorario', titulo: 'Parcela 3/6', valor: '500', prazo: '2026-12-28', pago_em: null, situacao: 'aberta' },
]

describe('montarLinha', () => {
  const l = montarLinha(eventos, [], agora, 'p1')

  it('próximos: atrasado primeiro, depois por data, sem data no fim', () => {
    expect(l.proximos.map((i) => i.id)).toEqual(['t:b', 'p:1', 't:a', 'f:2', 't:c'])
    expect(l.proximos[0].atrasado).toBe(true)
    expect(l.proximos.find((i) => i.id === 't:a')?.rotulo).toBe('Prazo fatal')
    expect(l.proximos.find((i) => i.id === 't:c')?.rotulo).toBe('Tarefa sem data')
  })

  it('passado: o mais recente primeiro, com criação e conclusão das tarefas', () => {
    const ids = l.passado.map((i) => i.id)
    expect(ids[0]).toBe('t:a:c') // prazo cadastrado em 16/12 14h, depois da publicação das 3h
    expect(ids).toContain('t:d:f')
    expect(ids).toContain('t:d:c')
    expect(ids.indexOf('m:1')).toBeLessThan(ids.indexOf('m:2'))
    expect(ids.at(-1)).toBe('p:0')
    expect(l.passado.find((i) => i.id === 'h:2')?.titulo).toBe('Mudou de “pendente” para “ag. perícia”')
  })

  it('tarefa feita não aparece nos próximos; parcela paga vai para o passado', () => {
    expect(l.proximos.some((i) => i.tarefaId === 'd')).toBe(false)
    expect(l.passado.find((i) => i.id === 'f:1')?.rotulo).toBe('Parcela paga')
    expect(l.proximos.find((i) => i.id === 'f:2')?.valor).toBe(500)
  })

  it('guarda os dados das tarefas para abrir a janela', () => {
    expect(l.tarefas.a).toMatchObject({ titulo: 'Manifestação sobre o laudo', fatal: true, prazo: '2026-12-28', responsavel: 'ana@x.br' })
    expect(l.processoId).toBe('p1')
  })

  it('tarefa já lançada e ligada depois: aparece na data em que foi lançada, sem item da data da ligação', () => {
    const ligada = montarLinha([
      { id: 'h:9', tipo: 'caso', quando: '2026-12-18T12:00:00Z', evento: 'tarefa', de: 'vinculada', detalhe: 'Tarefa ligada a este caso: Analisar decisão' },
      { id: 't:z', tarefa_id: 'z', tipo: 'tarefa', titulo: 'Analisar decisão', situacao: 'aberta', prazo: '2026-12-28', criada_em: '2026-11-09T14:00:00Z' },
    ], [], agora)
    expect(ligada.passado.map((i) => [i.id, i.quando])).toEqual([['t:z:c', '2026-11-09T14:00:00Z']])
  })

  it('sem a função no servidor, mostra só o histórico da ficha', () => {
    const v = montarLinha(null, [{ evento: 'status', de: null, para: 'pendente', detalhe: null, quem: 'Ana', em: '2026-11-02T12:00:00Z' }], agora)
    expect(v.proximos).toEqual([])
    expect(v.passado).toHaveLength(1)
    expect(v.passado[0].titulo).toBe('Entrou em “pendente”')
  })
})

describe('filtros', () => {
  const l = montarLinha(eventos, [], agora)
  it('filtra por tipo', () => {
    expect(filtrarLinha(l.passado, 'publicacoes').map((i) => i.id)).toEqual(['m:1'])
    expect(filtrarLinha(l.passado, 'tudo')).toHaveLength(l.passado.length)
  })
  it('só oferece filtros com itens', () => {
    const so = montarLinha([{ id: 'm:1', tipo: 'andamento', quando: '2026-12-16T03:00:00Z', titulo: 'Juntada' }], [], agora)
    expect(filtrosComItens(so.passado).map((f) => f.id)).toEqual(['tudo', 'andamentos'])
  })
})

describe('datas', () => {
  const l = montarLinha(eventos, [], agora)
  it('dia inteiro e com hora no fuso de São Paulo', () => {
    expect(dataDoItem(l.proximos.find((i) => i.id === 't:a')!)).toBe('28/12/2026')
    expect(dataDoItem(l.proximos.find((i) => i.id === 't:a')!, true)).toBe('seg, 28/12/2026')
    expect(dataDoItem(l.proximos.find((i) => i.id === 'p:1')!)).toBe('27/12/2026 às 09:30')
    expect(dataDoItem(l.proximos.find((i) => i.id === 't:c')!)).toBe('Sem data')
  })
  it('agrupa o passado por mês', () => {
    expect(porMes(l.passado).map((g) => g.mes)).toEqual(['dezembro de 2026', 'novembro de 2026', 'outubro de 2026'])
  })
})

describe('rotuloCaso', () => {
  it('cliente e produto', () => {
    expect(rotuloCaso({ id: 'k', cliente: 'CELSO DALMEDICO', produto: 'Auxílio-acidente', status: 'x', area: 'judicial' })).toBe('CELSO DALMEDICO · Auxílio-acidente')
    expect(rotuloCaso({ id: 'k', cliente: 'Rita', produto: null, status: 'x', area: 'administrativo' })).toBe('Rita · administrativo')
  })
})
