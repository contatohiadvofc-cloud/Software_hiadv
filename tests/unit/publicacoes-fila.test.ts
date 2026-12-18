import { describe, expect, it } from 'vitest'
import { contarATriar, proximaATriar, situacaoDe, trechoDoPrazo, type DecisaoPublicacao, type Publicacao } from '../../src/data/publicacoes'

const pub = (id: number, over: Partial<Publicacao> = {}): Publicacao => ({ id, quando: '2026-12-18T12:00:00Z', publicacao: true, titulo: `P${id}`, texto: null, processoId: 'p', numeroCnj: null, clienteId: null, cliente: null, tarefa: null, ...over })
const dec = (id: number): DecisaoPublicacao => ({ id, decisao: 'ciencia', motivo: null, porEmail: 'a@x', porNome: 'Ana', em: '2026-12-18T13:00:00Z' })

describe('situação na fila de triagem', () => {
  it('publicação sem decisão e sem tarefa fica a triar; com uma das duas, decidida; andamento fica fora', () => {
    expect(situacaoDe(pub(1), undefined)).toBe('triar')
    expect(situacaoDe(pub(2), dec(2))).toBe('decidida')
    expect(situacaoDe(pub(3, { tarefa: { id: 't', prazo: null, feita: false } }), undefined)).toBe('decidida')
    expect(situacaoDe(pub(4, { publicacao: false }), undefined)).toBeNull()
  })
  it('conta só as que faltam decidir', () => {
    expect(contarATriar([pub(1), pub(2), pub(3, { publicacao: false })], new Map([[2, dec(2)]]))).toBe(1)
  })
})

describe('próxima da fila', () => {
  const lista = [pub(1), pub(2), pub(3), pub(4)]
  it('segue a ordem da lista, pulando as decididas, e volta ao começo', () => {
    const d = new Map([[2, dec(2)]])
    expect(proximaATriar(lista, d, null)?.id).toBe(1)
    expect(proximaATriar(lista, d, 1)?.id).toBe(3)
    expect(proximaATriar(lista, d, 4)?.id).toBe(1)
  })
  it('não devolve as puladas nem a atual; acaba com null', () => {
    expect(proximaATriar(lista, new Map(), 3, new Set([4, 1]))?.id).toBe(2)
    expect(proximaATriar([pub(1)], new Map(), 1)).toBeNull()
  })
})

describe('prazo grifado no texto', () => {
  it('acha o prazo por extenso com acento, nas posições do texto original', () => {
    const t = 'Juntado o laudo pericial, intimem-se as partes para manifestação no prazo comum de 5 (cinco) dias úteis. Após, conclusos.'
    const r = trechoDoPrazo(t)!
    expect(t.slice(r[0], r[1])).toBe('prazo comum de 5 (cinco) dias úteis')
  })
  it('acha "em 15 dias" e devolve null sem prazo', () => {
    const t = 'Manifeste-se a parte autora em 15 dias.'
    const r = trechoDoPrazo(t)!
    expect(t.slice(r[0], r[1])).toBe('em 15 dias')
    expect(trechoDoPrazo('Vista ao Ministério Público.')).toBeNull()
    expect(trechoDoPrazo(null)).toBeNull()
  })
})
