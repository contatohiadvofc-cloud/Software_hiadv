import { useEffect, useId, useRef, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useSessao } from '../lib/contexto'
import { Button } from '../design/components/Button'
import { Dialog } from '../design/components/Dialog'
import { aparelhoEscuro, aplicarPreferencia, lerPreferencia, type PreferenciaTema } from '../lib/tema'
import { useVoltarFecha } from '../lib/historicoDialogo'
import { ICONES } from './navItens'
import { Icone } from './Sidebar'

export function iniciais(nome: string) {
  return nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?'
}

/** Mantido para o catálogo e para quem já importava. */
export function aplicarTema(t: 'light' | 'dark') { aplicarPreferencia(t) }

const OPCOES_TEMA: Array<[PreferenciaTema, string]> = [['light', 'Claro'], ['dark', 'Escuro'], ['auto', 'Automático']]

/** Avatar no topo: abre o menu da conta (tema, Configurações, Ajuda e Sair com confirmação). */
export function MenuConta() {
  const sessao = useSessao()
  const nav = useNavigate()
  const [tema, setTema] = useState<PreferenciaTema>(lerPreferencia)
  const [aberto, setAberto] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const [saindo, setSaindo] = useState(false)
  const botao = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    aplicarPreferencia(tema)
    if (tema !== 'auto') return
    let mq: MediaQueryList | null = null
    try { mq = window.matchMedia('(prefers-color-scheme: dark)') } catch { return }
    const mudar = () => aplicarPreferencia('auto', false)
    mq.addEventListener?.('change', mudar)
    return () => mq?.removeEventListener?.('change', mudar)
  }, [tema])

  const fechar = (devolverFoco = true) => { setAberto(false); if (devolverFoco) botao.current?.focus() }
  useVoltarFecha(aberto, () => fechar(false))

  // Fecha ao tocar fora ou com Esc; leva o foco ao primeiro item ao abrir.
  useEffect(() => {
    if (!aberto) return
    menu.current?.querySelector<HTMLElement>('[role="menuitem"], [role="menuitemradio"]')?.focus()
    const fora = (e: PointerEvent) => { if (!menu.current?.contains(e.target as Node) && !botao.current?.contains(e.target as Node)) fechar(false) }
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); fechar() }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const itens = [...(menu.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])]
        const i = itens.indexOf(document.activeElement as HTMLElement)
        const j = e.key === 'ArrowDown' ? (i + 1) % itens.length : (i - 1 + itens.length) % itens.length
        itens[j]?.focus(); e.preventDefault()
      }
    }
    document.addEventListener('pointerdown', fora)
    document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', tecla) }
  }, [aberto])

  const nome = sessao.perfil?.nome ?? ''
  const escritorio = sessao.perfil?.escritorioNome ?? ''
  const efetivo = tema === 'auto' ? (aparelhoEscuro() ? 'dark' : 'light') : tema

  async function sair() {
    setSaindo(true)
    try { await sessao.sair() } finally { setSaindo(false); setConfirmar(false) }
    nav({ to: '/login', replace: true })
  }

  return (
    <div className="conta">
      <button ref={botao} type="button" className="conta-avatar-bt" aria-haspopup="menu" aria-expanded={aberto} aria-controls={aberto ? id : undefined}
        title={nome} onClick={() => setAberto((v) => !v)}>
        <span className="conta-avatar" aria-hidden="true">{iniciais(nome)}</span>
        <span className="sr-only">{`Conta de ${nome || 'usuário'}: tema, configurações e sair`}</span>
      </button>
      {aberto && (
        <div ref={menu} id={id} className="conta-menu" role="menu" aria-label="Conta">
          <div className="conta-menu-quem">
            <span className="conta-avatar" aria-hidden="true">{iniciais(nome)}</span>
            <span><b>{nome}</b>{escritorio && <small>{escritorio}</small>}{sessao.perfil?.email && <small>{sessao.perfil.email}</small>}</span>
          </div>
          <div className="conta-menu-tema" role="group" aria-label="Tema">
            <span className="conta-menu-rotulo">Tema</span>
            <div className="conta-menu-opcoes">
              {OPCOES_TEMA.map(([v, r]) => (
                <button key={v} type="button" role="menuitemradio" aria-checked={tema === v} onClick={() => setTema(v)}>{r}</button>
              ))}
            </div>
            <small className="conta-menu-nota">{tema === 'auto' ? `Segue o aparelho (agora ${efetivo === 'dark' ? 'escuro' : 'claro'}).` : ' '}</small>
          </div>
          <Link to="/configuracoes" role="menuitem" className="conta-menu-item" onClick={() => fechar(false)}><Icone d={ICONES.config} />Configurações</Link>
          <Link to="/manual" role="menuitem" className="conta-menu-item" onClick={() => fechar(false)}><Icone d={ICONES.manual} />Ajuda e manual</Link>
          <button type="button" role="menuitem" className="conta-menu-item conta-menu-sair" onClick={() => { fechar(false); setConfirmar(true) }}>
            <Icone d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />Sair
          </button>
        </div>
      )}
      <Dialog open={confirmar} onOpenChange={setConfirmar} title="Sair do HiAdv?">
        <div className="hv-dialog-body conta-sair">
          <p>Você vai precisar do e-mail e da senha para entrar de novo neste aparelho. O que estava guardado para usar sem internet é apagado.</p>
          <div className="conta-sair-acoes">
            <Button variant="secondary" onClick={() => setConfirmar(false)}>Cancelar</Button>
            <Button variant="danger" loading={saindo} onClick={sair}>Sair</Button>
          </div>
        </div>
      </Dialog>
    </div>
  )
}
