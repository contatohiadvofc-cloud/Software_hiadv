import { describe, expect, it } from 'vitest'
import { deveAvisarMensagem } from '../../src/lib/avisos'

describe('avisos de conversa silenciada', () => {
  const agora = new Date('2026-11-27T12:00:00Z').getTime()
  it('avisa quando não está silenciada ou a data já passou', () => {
    expect(deveAvisarMensagem(null, agora)).toBe(true)
    expect(deveAvisarMensagem('2026-11-27T11:00:00Z', agora)).toBe(true)
  })
  it('não avisa quando silenciada até o futuro ou para sempre', () => {
    expect(deveAvisarMensagem('2026-11-27T20:00:00Z', agora)).toBe(false)
    expect(deveAvisarMensagem('sempre', agora)).toBe(false)
  })
})
