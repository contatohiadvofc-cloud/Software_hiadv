// Pressionar e segurar (como no WhatsApp): chama aoSegurar depois de um tempo com o dedo parado, e
// avisa quando o toque seguinte (o "clique" que o navegador dispara ao soltar) deve ser ignorado.

export const TEMPO_SEGURAR_MS = 450
export const TOLERANCIA_PX = 10

export type Pressionar = {
  baixar(x: number, y: number): void
  mover(x: number, y: number): void
  soltar(): void
  cancelar(): void
  /** true uma única vez logo depois de um "segurar": o clique que vem em seguida não deve abrir o item. */
  engolirClique(): boolean
  /** O "segurar" já disparou neste toque? (o menu do sistema que chega depois não deve repetir a ação). */
  jaSegurou(): boolean
}

export function criarPressionar(aoSegurar: () => void, ms = TEMPO_SEGURAR_MS, agendar: (f: () => void, ms: number) => unknown = setTimeout, limpar: (t: unknown) => void = (t) => clearTimeout(t as ReturnType<typeof setTimeout>)): Pressionar {
  let timer: unknown = null
  let origem: { x: number; y: number } | null = null
  let segurou = false
  const parar = () => { if (timer !== null) limpar(timer); timer = null; origem = null }
  return {
    baixar(x, y) { segurou = false; parar(); origem = { x, y }; timer = agendar(() => { timer = null; origem = null; segurou = true; aoSegurar() }, ms) },
    mover(x, y) { if (origem && Math.hypot(x - origem.x, y - origem.y) > TOLERANCIA_PX) parar() },
    soltar() { parar() },
    cancelar() { parar(); segurou = false },
    engolirClique() { const v = segurou; segurou = false; return v },
    jaSegurou() { return segurou },
  }
}
