// Arrastar um cartão do quadro com mouse, caneta ou dedo (pointer events), sem o drag-and-drop do HTML5,
// que não funciona com toque no Android/iOS.
// Toque: segurar o dedo parado (TEMPO_TOQUE_MS) "pega" o cartão; mexer antes disso é rolagem normal.
// Mouse/caneta: apertar e mover mais que LIMIAR_MOUSE_PX já pega o cartão.
// Ao soltar sobre uma coluna (ou aba de etapa) diferente da de origem, chama aoSoltar.

export const TEMPO_TOQUE_MS = 350
export const LIMIAR_MOUSE_PX = 6
export const TOLERANCIA_TOQUE_PX = 10

export type FaseArrasto = 'parado' | 'esperando' | 'arrastando'
export type EstadoArrasto = { fase: FaseArrasto; id: string | null; origem: string | null; alvo: string | null; dx: number; dy: number }

export type Arrasto = {
  estado(): EstadoArrasto
  baixar(id: string, origem: string, tipo: string, x: number, y: number): void
  /** alvoSob = etapa debaixo do ponteiro (ou null). */
  mover(x: number, y: number, alvoSob: string | null): void
  soltar(): void
  cancelar(): void
  /** true uma vez depois de um arrasto: o clique que vem em seguida não deve abrir o cartão. */
  engolirClique(): boolean
}

export const PARADO: EstadoArrasto = { fase: 'parado', id: null, origem: null, alvo: null, dx: 0, dy: 0 }

export function criarArrasto(
  aoMudar: (e: EstadoArrasto) => void,
  aoSoltar: (id: string, destino: string) => void,
  agendar: (f: () => void, ms: number) => unknown = setTimeout,
  limpar: (t: unknown) => void = (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
): Arrasto {
  let e: EstadoArrasto = PARADO
  let inicio = { x: 0, y: 0 }
  let toque = false
  let timer: unknown = null
  let arrastou = false
  const set = (n: EstadoArrasto) => { e = n; aoMudar(e) }
  const pararTimer = () => { if (timer !== null) limpar(timer); timer = null }
  const comecar = () => { arrastou = true; set({ ...e, fase: 'arrastando', alvo: null }) }

  return {
    estado: () => e,
    baixar(id, origem, tipo, x, y) {
      pararTimer(); arrastou = false
      inicio = { x, y }; toque = tipo === 'touch'
      set({ fase: 'esperando', id, origem, alvo: null, dx: 0, dy: 0 })
      if (toque) timer = agendar(() => { timer = null; if (e.fase === 'esperando') comecar() }, TEMPO_TOQUE_MS)
    },
    mover(x, y, alvoSob) {
      const dx = x - inicio.x, dy = y - inicio.y
      if (e.fase === 'esperando') {
        const d = Math.hypot(dx, dy)
        if (toque) { if (d > TOLERANCIA_TOQUE_PX) { pararTimer(); set(PARADO) } return }
        if (d <= LIMIAR_MOUSE_PX) return
        comecar()
      }
      if (e.fase === 'arrastando') set({ ...e, dx, dy, alvo: alvoSob && alvoSob !== e.origem ? alvoSob : null })
    },
    soltar() {
      pararTimer()
      const { fase, id, alvo } = e
      set(PARADO)
      if (fase === 'arrastando' && id && alvo) aoSoltar(id, alvo)
    },
    cancelar() { pararTimer(); set(PARADO) },
    engolirClique() { const v = arrastou; arrastou = false; return v },
  }
}
