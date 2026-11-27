import { criarPressionar, TEMPO_SEGURAR_MS, TOLERANCIA_PX } from '../../src/lib/pressionarSegurar'

function relogio() {
  const tarefas = new Map<number, { f: () => void; em: number }>()
  let agora = 0, id = 0
  return {
    agendar: (f: () => void, ms: number) => { tarefas.set(++id, { f, em: agora + ms }); return id },
    limpar: (t: unknown) => { tarefas.delete(t as number) },
    avancar(ms: number) { agora += ms; for (const [k, t] of [...tarefas]) if (t.em <= agora) { tarefas.delete(k); t.f() } },
  }
}

describe('pressionar e segurar', () => {
  it('chama depois do tempo e engole o clique seguinte uma única vez', () => {
    const r = relogio(); let n = 0
    const p = criarPressionar(() => n++, TEMPO_SEGURAR_MS, r.agendar, r.limpar)
    p.baixar(10, 10); r.avancar(TEMPO_SEGURAR_MS - 1); expect(n).toBe(0)
    r.avancar(1); expect(n).toBe(1)
    p.soltar()
    expect(p.engolirClique()).toBe(true)
    expect(p.engolirClique()).toBe(false)
  })
  it('toque curto não segura e o clique passa', () => {
    const r = relogio(); let n = 0
    const p = criarPressionar(() => n++, TEMPO_SEGURAR_MS, r.agendar, r.limpar)
    p.baixar(0, 0); r.avancar(100); p.soltar(); r.avancar(1000)
    expect(n).toBe(0); expect(p.engolirClique()).toBe(false)
  })
  it('mexer o dedo além da tolerância cancela (rolagem não seleciona)', () => {
    const r = relogio(); let n = 0
    const p = criarPressionar(() => n++, TEMPO_SEGURAR_MS, r.agendar, r.limpar)
    p.baixar(0, 0); p.mover(0, TOLERANCIA_PX + 5); r.avancar(2000)
    expect(n).toBe(0)
  })
  it('tremida pequena não cancela', () => {
    const r = relogio(); let n = 0
    const p = criarPressionar(() => n++, TEMPO_SEGURAR_MS, r.agendar, r.limpar)
    p.baixar(0, 0); p.mover(3, 3); r.avancar(TEMPO_SEGURAR_MS)
    expect(n).toBe(1)
  })
})
