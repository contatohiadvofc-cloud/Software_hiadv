import { useEffect, useId, useRef, useState } from 'react'

export type OpcaoMover = { id: string; rotulo: string; tom?: 'final' }

/** "Mover para": menu próprio (no lugar da lista do navegador), com teclado e fechamento por Esc ou toque fora. */
export function MenuMover({ rotulo, opcoes, aoEscolher }: { rotulo: string; opcoes: OpcaoMover[]; aoEscolher: (id: string) => void }) {
  const [aberto, setAberto] = useState(false)
  const [paraCima, setParaCima] = useState(false)
  const caixa = useRef<HTMLDivElement>(null)
  const botao = useRef<HTMLButtonElement>(null)
  const idMenu = useId()
  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false) }
    document.addEventListener('pointerdown', fora)
    // sem espaço embaixo (barra do celular, fim da tela): abre para cima
    const lista = caixa.current?.querySelector<HTMLElement>('[role=menu]')
    const r = botao.current?.getBoundingClientRect()
    if (lista && r) setParaCima(r.bottom + lista.offsetHeight + 96 > innerHeight && r.top > lista.offsetHeight + 16)
    caixa.current?.querySelector<HTMLButtonElement>('[role=menuitem]')?.focus()
    return () => document.removeEventListener('pointerdown', fora)
  }, [aberto])
  function tecla(e: React.KeyboardEvent) {
    const itens = Array.from(caixa.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]') ?? [])
    const i = itens.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setAberto(false); botao.current?.focus() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); itens[(i + 1) % itens.length]?.focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); itens[(i - 1 + itens.length) % itens.length]?.focus() }
  }
  return (
    <div className="menu-mover" ref={caixa}>
      <button ref={botao} type="button" className="menu-mover-bt" aria-haspopup="menu" aria-expanded={aberto} aria-controls={idMenu} aria-label={rotulo} onKeyDown={(e) => { if (e.key === 'Escape') setAberto(false) }} onClick={() => setAberto((a) => !a)}>
        Mover para<span aria-hidden="true" className="menu-mover-seta" />
      </button>
      {aberto && (
        <div className="menu-mover-lista" data-cima={paraCima || undefined} role="menu" id={idMenu} aria-label={rotulo} tabIndex={-1} onKeyDown={tecla}>
          {opcoes.map((o) => (
            <button key={o.id} type="button" role="menuitem" data-tom={o.tom} onClick={() => { setAberto(false); aoEscolher(o.id) }}>{o.rotulo}</button>
          ))}
        </div>
      )}
    </div>
  )
}
