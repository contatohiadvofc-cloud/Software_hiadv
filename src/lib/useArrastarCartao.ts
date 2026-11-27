import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { criarArrasto, PARADO, type EstadoArrasto } from './arrastarCartao'

/** Etapa debaixo do ponto: qualquer elemento com data-etapa (coluna ou aba de etapa). */
function etapaSob(x: number, y: number): string | null {
  const el = typeof document !== 'undefined' ? document.elementFromPoint(x, y) : null
  return (el?.closest('[data-etapa]') as HTMLElement | null)?.dataset.etapa ?? null
}

export function useArrastarCartao(aoSoltar: (id: string, destino: string) => void) {
  const fn = useRef(aoSoltar); fn.current = aoSoltar
  const [estado, setEstado] = useState<EstadoArrasto>(PARADO)
  const a = useMemo(() => criarArrasto(setEstado, (id, d) => fn.current(id, d)), [])

  // Com o cartão na mão, o dedo não rola a página.
  useEffect(() => {
    if (estado.fase !== 'arrastando') return
    navigator.vibrate?.(12)
    const bloquear = (ev: TouchEvent) => ev.preventDefault()
    const esc = (ev: KeyboardEvent) => { if (ev.key === 'Escape') a.cancelar() }
    document.addEventListener('touchmove', bloquear, { passive: false })
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('touchmove', bloquear); document.removeEventListener('keydown', esc) }
  }, [estado.fase, a])

  function props(id: string, origem: string) {
    return {
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return
        // Não pega o cartão a partir dos controles dele (botão de abrir funciona por clique; select tem menu próprio).
        if ((e.target as HTMLElement).closest('select, input, textarea')) return
        // A captura do ponteiro só entra quando o arrasto começa (em onPointerMove): capturar já no
        // "baixar" desvia o clique para o <li> e o botão com o nome do cliente deixava de abrir a ficha.
        a.baixar(id, origem, e.pointerType, e.clientX, e.clientY)
      },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        if (a.estado().fase === 'parado') return
        a.mover(e.clientX, e.clientY, etapaSob(e.clientX, e.clientY))
        if (a.estado().fase === 'arrastando' && !e.currentTarget.hasPointerCapture?.(e.pointerId)) {
          try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* jsdom */ }
        }
      },
      onPointerUp: () => a.soltar(),
      onPointerCancel: () => a.cancelar(),
      onContextMenu: (e: { preventDefault(): void }) => { if (a.estado().fase !== 'parado') e.preventDefault() },
      'data-arrastando': estado.fase === 'arrastando' && estado.id === id ? 'true' : undefined,
      style: estado.fase === 'arrastando' && estado.id === id ? { transform: `translate(${estado.dx}px, ${estado.dy}px) rotate(2deg)`, zIndex: 50, position: 'relative' as const } : undefined,
    }
  }
  return { estado, props, engolirClique: () => a.engolirClique() }
}
