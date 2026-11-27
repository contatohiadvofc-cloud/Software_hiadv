import { useMemo, useRef, type PointerEvent, type MouseEvent } from 'react'
import { criarPressionar } from './pressionarSegurar'

/** Props para um item de lista que reage a "pressionar e segurar" (celular) e a clique direito (computador). */
export function usePressionar(aoSegurar: () => void) {
  const fn = useRef(aoSegurar); fn.current = aoSegurar
  const p = useMemo(() => criarPressionar(() => { navigator.vibrate?.(12); fn.current() }), [])
  return {
    props: {
      onPointerDown: (e: PointerEvent) => { if (e.pointerType === 'mouse' && e.button !== 0) return; p.baixar(e.clientX, e.clientY) },
      onPointerMove: (e: PointerEvent) => p.mover(e.clientX, e.clientY),
      onPointerUp: () => p.soltar(),
      onPointerLeave: () => p.soltar(),
      onPointerCancel: () => p.cancelar(),
      onContextMenu: (e: MouseEvent) => { e.preventDefault(); p.cancelar(); fn.current() },
    },
    /** Chame no onClick: devolve true se o clique é só o fim do "segurar" e deve ser ignorado. */
    engolirClique: () => p.engolirClique(),
  }
}
