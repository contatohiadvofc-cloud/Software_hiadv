import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'

/** Quanto puxar (px, já com resistência) para atualizar. */
export const PUXAR_LIMITE = 70

/** Resistência do puxão: o indicador anda menos que o dedo. */
export function distanciaPuxada(dedo: number) { return dedo <= 0 ? 0 : Math.min(110, dedo * 0.5) }

/** Algum elemento entre o alvo e a página ainda pode rolar para cima? Então o gesto é dele. */
function rolavelAcima(alvo: EventTarget | null) {
  let el = alvo instanceof Element ? alvo : null
  while (el && el !== document.body) {
    if (el.scrollTop > 0) return true
    el = el.parentElement
  }
  return false
}

/** Puxar para atualizar no celular (como no WhatsApp/ClickUp): no topo da tela, puxe para baixo e solte. */
export function PuxarParaAtualizar() {
  const qc = useQueryClient()
  const [d, setD] = useState(0)
  const [girando, setGirando] = useState(false)
  const g = useRef<{ y0: number; ativo: boolean } | null>(null)
  const dRef = useRef(0)

  useEffect(() => {
    let coarse = false
    try { coarse = window.matchMedia('(pointer: coarse)').matches } catch { /* sem matchMedia */ }
    if (!coarse) return
    const inicio = (e: TouchEvent) => {
      if (e.touches.length !== 1 || window.scrollY > 0 || document.querySelector('[role="dialog"], .conta-menu') || rolavelAcima(e.target)) { g.current = null; return }
      g.current = { y0: e.touches[0]!.clientY, ativo: true }
    }
    const mover = (e: TouchEvent) => {
      if (!g.current?.ativo) return
      const nd = distanciaPuxada(e.touches[0]!.clientY - g.current.y0)
      if (window.scrollY > 0) { g.current = null; dRef.current = 0; setD(0); return }
      dRef.current = nd
      setD(nd)
    }
    const fim = async () => {
      const puxou = dRef.current >= PUXAR_LIMITE
      g.current = null; dRef.current = 0; setD(0)
      if (!puxou) return
      setGirando(true)
      try { await qc.refetchQueries({ type: 'active' }) } finally { setGirando(false) }
    }
    addEventListener('touchstart', inicio, { passive: true })
    addEventListener('touchmove', mover, { passive: true })
    addEventListener('touchend', fim)
    addEventListener('touchcancel', fim)
    return () => { removeEventListener('touchstart', inicio); removeEventListener('touchmove', mover); removeEventListener('touchend', fim); removeEventListener('touchcancel', fim) }
  }, [qc])

  if (!girando && d < 8) return null
  return (
    <div className="puxar" role="status" aria-label={girando ? 'Atualizando' : d >= PUXAR_LIMITE ? 'Solte para atualizar' : 'Puxe para atualizar'}
      data-pronto={d >= PUXAR_LIMITE || undefined} data-girando={girando || undefined}
      style={{ transform: `translateY(${girando ? 40 : d * 0.8}px)`, opacity: girando ? 1 : Math.min(1, d / PUXAR_LIMITE) }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" style={girando ? undefined : { transform: `rotate(${d * 3}deg)` }}>
        <path d="M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6" />
      </svg>
    </div>
  )
}
