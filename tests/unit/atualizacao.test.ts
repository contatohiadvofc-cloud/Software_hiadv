import { afterEach, describe, expect, it, vi } from 'vitest'
import { ligarAtualizacao, podeRecarregar } from '../../src/lib/atualizacao'

class SwFalso extends EventTarget { controller: object | null; constructor(c: object | null) { super(); this.controller = c } }
const reg = { update: vi.fn(() => Promise.resolve()) } as unknown as ServiceWorkerRegistration

afterEach(() => { document.body.innerHTML = '' })

describe('atualização automática do app', () => {
  it('não recarrega com janela aberta ou campo em edição', () => {
    expect(podeRecarregar()).toBe(true)
    document.body.innerHTML = '<div role="dialog"></div>'
    expect(podeRecarregar()).toBe(false)
    document.body.innerHTML = '<input id="x">'
    ;(document.getElementById('x') as HTMLInputElement).focus()
    expect(podeRecarregar()).toBe(false)
  })
  it('versão nova recarrega quando é seguro; primeira instalação não', () => {
    const recarregar = vi.fn()
    const sw = new SwFalso({}) as unknown as ServiceWorkerContainer
    const desligar = ligarAtualizacao(sw, reg, recarregar)
    document.body.innerHTML = '<input id="x">'
    const campo = document.getElementById('x') as HTMLInputElement
    campo.focus()
    sw.dispatchEvent(new Event('controllerchange'))
    expect(recarregar).not.toHaveBeenCalled()
    campo.blur(); document.dispatchEvent(new FocusEvent('focusout'))
    expect(recarregar).toHaveBeenCalledTimes(1)
    desligar()

    const primeira = vi.fn()
    const sw2 = new SwFalso(null) as unknown as ServiceWorkerContainer
    const d2 = ligarAtualizacao(sw2, reg, primeira)
    sw2.dispatchEvent(new Event('controllerchange'))
    expect(primeira).not.toHaveBeenCalled()
    d2()
  })
})
