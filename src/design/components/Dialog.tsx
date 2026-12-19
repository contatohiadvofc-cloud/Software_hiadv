import * as D from '@radix-ui/react-dialog'
import { useLayoutEffect, useRef, type PointerEvent as PE, type ReactNode } from 'react'
import { useVoltarFecha } from '../../lib/historicoDialogo'

type Props = {
  open: boolean; onOpenChange: (v: boolean) => void; title: string; hideTitle?: boolean; variant?: 'centro' | 'painel' | 'cheia'
  /** Botões extras no cabeçalho, antes do fechar. */ acoes?: ReactNode
  /** No celular: folha inferior que fecha arrastando (padrão) ou tela cheia (busca). */
  celular?: 'folha' | 'tela'
  /** Esc: devolva true se já tratou (ex.: voltar da edição) e o diálogo deve continuar aberto. */ aoEsc?: () => boolean
  children: ReactNode
}

/** Quanto arrastar para baixo (px) para fechar a folha. */
export const ARRASTE_FECHA = 90

export function Dialog({ open, onOpenChange, title, hideTitle, variant = 'centro', celular = 'folha', aoEsc, acoes, children }: Props) {
  // Botão Voltar do aparelho fecha só esta janela.
  useVoltarFecha(open, () => onOpenChange(false))
  const conteudo = useRef<HTMLDivElement>(null)
  // Quem abriu a janela: ao fechar, o foco volta para ele (sem um Trigger do Radix, iria para o topo da página).
  const origem = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => { if (open && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) origem.current = document.activeElement }, [open])
  function devolverFoco(e: Event) {
    const el = origem.current
    origem.current = null
    if (el && el.isConnected) { e.preventDefault(); el.focus({ preventScroll: true }) }
  }
  const arraste = useRef<{ y0: number; dy: number; id: number } | null>(null)

  function inicio(e: PE<HTMLDivElement>) {
    if (e.pointerType === 'mouse' || celular !== 'folha') return
    if ((e.target as HTMLElement).closest('button, a, input, select, textarea')) return
    arraste.current = { y0: e.clientY, dy: 0, id: e.pointerId }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  function mover(e: PE<HTMLDivElement>) {
    const a = arraste.current
    if (!a || a.id !== e.pointerId || !conteudo.current) return
    a.dy = Math.max(0, e.clientY - a.y0)
    conteudo.current.style.transform = `translateY(${a.dy}px)`
    conteudo.current.style.transition = 'none'
  }
  function fim() {
    const a = arraste.current
    arraste.current = null
    const el = conteudo.current
    if (!a || !el) return
    el.style.transition = ''
    el.style.transform = ''
    if (a.dy > ARRASTE_FECHA) onOpenChange(false)
  }
  const alca = { onPointerDown: inicio, onPointerMove: mover, onPointerUp: fim, onPointerCancel: fim }

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="hv-overlay" />
        <D.Content ref={conteudo} className="hv-dialog" data-variant={variant} data-celular={celular} aria-describedby={undefined} onCloseAutoFocus={devolverFoco} onEscapeKeyDown={(e) => { if (conteudo.current?.querySelector('.hv-cal') || aoEsc?.()) e.preventDefault() }}>
          {celular === 'folha' && <div className="hv-dialog-alca" aria-hidden="true" {...alca}><i /></div>}
          {hideTitle ? <D.Title className="sr-only">{title}</D.Title> : (
            <div className="hv-dialog-head" {...alca}>
              <D.Title asChild><h2>{title}</h2></D.Title>
              {acoes}
              <D.Close className="hv-btn hv-dialog-x" data-variant="ghost" data-size="sm" aria-label="Fechar"><span aria-hidden="true">×</span></D.Close>
            </div>
          )}
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}
