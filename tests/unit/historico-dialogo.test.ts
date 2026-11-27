import { afterEach, describe, expect, it, vi } from 'vitest'
import { _pilha, _usarJanela, abrirNoHistorico, aoVoltar, fecharNoHistorico } from '../../src/lib/historicoDialogo'

function janelaFalsa() {
  const entradas: Array<Record<string, unknown> | null> = [{ __TSR_index: 3 }]
  let pos = 0
  const j = {
    addEventListener: vi.fn(),
    location: { href: 'http://x/seu-dia' },
    history: {
      get state() { return entradas[pos] },
      pushState(st: Record<string, unknown>) { entradas.splice(pos + 1); entradas.push(st); pos++ },
      back: vi.fn(() => { if (pos > 0) pos--; queueMicrotask(aoVoltar) }),
    },
  }
  return { j, entradas, pos: () => pos }
}

afterEach(() => _usarJanela(typeof window !== 'undefined' ? window : null))

describe('Voltar fecha a janela aberta', () => {
  it('abrir empilha uma entrada com o mesmo endereço e índice seguinte', () => {
    const f = janelaFalsa(); _usarJanela(f.j as never)
    const id = abrirNoHistorico(() => {})
    expect(f.entradas[1]).toMatchObject({ hvDialogo: id, __TSR_index: 4 })
    expect(f.j.addEventListener).toHaveBeenCalledWith('popstate', aoVoltar)
  })

  it('Voltar do aparelho fecha só a janela do topo', async () => {
    const f = janelaFalsa(); _usarJanela(f.j as never)
    const fora = vi.fn(), dentro = vi.fn()
    abrirNoHistorico(fora); abrirNoHistorico(dentro)
    f.j.history.back.mockImplementationOnce(() => {})
    // simula o sistema voltando uma entrada
    ;(f.j.history as unknown as { back: () => void })
    const entradas = f.entradas; entradas.pop()
    // posição agora aponta para a janela de fora
    Object.defineProperty(f.j.history, 'state', { get: () => entradas[entradas.length - 1], configurable: true })
    aoVoltar()
    expect(dentro).toHaveBeenCalledTimes(1)
    expect(fora).not.toHaveBeenCalled()
    expect(_pilha()).toHaveLength(1)
  })

  it('fechar pelo X tira a entrada do histórico sem fechar de novo', async () => {
    const f = janelaFalsa(); _usarJanela(f.j as never)
    const fechar = vi.fn()
    const id = abrirNoHistorico(fechar)
    fecharNoHistorico(id)
    expect(f.j.history.back).toHaveBeenCalledTimes(1)
    await Promise.resolve()
    expect(fechar).not.toHaveBeenCalled()
    expect(f.pos()).toBe(0)
  })

  it('janela que levou a outra tela não tira a tela nova do histórico', () => {
    const f = janelaFalsa(); _usarJanela(f.j as never)
    const id = abrirNoHistorico(() => {})
    f.j.history.pushState({ __TSR_index: 5 }) // o app navegou
    fecharNoHistorico(id)
    expect(f.j.history.back).not.toHaveBeenCalled()
  })

  it('ao voltar para uma entrada de janela que já fechou, pula para a tela de verdade', () => {
    const f = janelaFalsa(); _usarJanela(f.j as never)
    const id = abrirNoHistorico(() => {})
    f.j.history.pushState({ __TSR_index: 5 })
    fecharNoHistorico(id)
    f.entradas.pop() // Voltar do aparelho: cai na entrada órfã da janela
    Object.defineProperty(f.j.history, 'state', { get: () => f.entradas[f.entradas.length - 1], configurable: true })
    aoVoltar()
    expect(f.j.history.back).toHaveBeenCalledTimes(1)
  })
})
