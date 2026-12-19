import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { NovoNoDia, type TipoNovo } from '../routes/NovoNoDia'
import { NovoCasoDialog, NovoClienteDialog } from '../routes/Cadastro'
import { NovoLancamentoDialog } from '../routes/Financeiro'
import { diaSP } from '../data/seuDia'
import { usePermissoes } from '../lib/acessos'
import { useRecursos } from '../data/consultas'

export type OpcaoCriar = { id: Exclude<TipoNovo, 'honorario'> | 'cliente' | 'caso' | 'lancamento'; rotulo: string }

/** O que o "+ Criar" oferece para esta pessoa (puro, para testar). */
export function opcoesCriar(pode: { casos?: boolean; tarefas: boolean; agenda: boolean; financeiro: boolean; clientes: boolean }): OpcaoCriar[] {
  return [
    ...(pode.casos ? [{ id: 'caso', rotulo: 'Caso' }] as OpcaoCriar[] : []),
    ...(pode.tarefas ? [{ id: 'tarefa', rotulo: 'Tarefa ou diligência' }, { id: 'prazo', rotulo: 'Prazo' }] as OpcaoCriar[] : []),
    ...(pode.agenda ? [{ id: 'pericia', rotulo: 'Perícia' }, { id: 'audiencia', rotulo: 'Audiência' }] as OpcaoCriar[] : []),
    ...(pode.financeiro ? [{ id: 'lancamento', rotulo: 'Lançamento' }] as OpcaoCriar[] : []),
    ...(pode.clientes ? [{ id: 'cliente', rotulo: 'Cliente' }] as OpcaoCriar[] : []),
  ]
}

/** Botão único "+ Criar" do topo: abre o formulário certo de qualquer tela, com a data de hoje já preenchida. */
export function BotaoCriar() {
  const nav = useNavigate()
  const permissoes = usePermissoes()
  const recursos = useRecursos()
  const [aberto, setAberto] = useState(false)
  const [novo, setNovo] = useState<TipoNovo | null>(null)
  const [cliente, setCliente] = useState(false)
  const [caso, setCaso] = useState(false)
  const [lancamento, setLancamento] = useState(false)
  const caixa = useRef<HTMLDivElement>(null)
  const botao = useRef<HTMLButtonElement>(null)
  const idMenu = useId()
  const opcoes = opcoesCriar({
    casos: permissoes.pode('casos', 'criar'),
    tarefas: permissoes.pode('tarefas', 'criar'),
    agenda: permissoes.pode('agenda', 'criar') && permissoes.pode('casos'),
    financeiro: permissoes.pode('financeiro', 'criar') && recursos.pode('financeiro'),
    clientes: permissoes.pode('clientes', 'criar'),
  })

  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false) }
    document.addEventListener('pointerdown', fora)
    caixa.current?.querySelector<HTMLButtonElement>('[role=menuitem]')?.focus()
    return () => document.removeEventListener('pointerdown', fora)
  }, [aberto])

  if (!opcoes.length) return null

  function tecla(e: React.KeyboardEvent) {
    const itens = Array.from(caixa.current?.querySelectorAll<HTMLButtonElement>('[role=menuitem]') ?? [])
    const i = itens.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setAberto(false); botao.current?.focus() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); itens[(i + 1) % itens.length]?.focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); itens[(i - 1 + itens.length) % itens.length]?.focus() }
  }
  function escolher(id: OpcaoCriar['id']) {
    setAberto(false)
    if (id === 'cliente') setCliente(true)
    else if (id === 'caso') setCaso(true)
    else if (id === 'lancamento') setLancamento(true)
    else setNovo(id)
  }

  return (
    <div className="criar" ref={caixa}>
      <button ref={botao} type="button" className="hv-btn criar-bt" data-variant="primary" data-size="md" aria-haspopup="menu" aria-expanded={aberto} aria-controls={idMenu} onClick={() => setAberto((a) => !a)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        <span className="criar-rotulo">Criar</span>
      </button>
      {aberto && (
        <div className="menu-mover-lista criar-lista" role="menu" id={idMenu} aria-label="Criar" tabIndex={-1} onKeyDown={tecla}>
          {opcoes.map((o) => <button key={o.id} type="button" role="menuitem" onClick={() => escolher(o.id)}>{o.rotulo}</button>)}
        </div>
      )}
      <NovoNoDia dia={novo ? diaSP(new Date()) : null} tipoInicial={novo ?? 'tarefa'} titulo="Criar" aoFechar={() => setNovo(null)} />
      <NovoCasoDialog aberto={caso} aoFechar={() => setCaso(false)} aoCriar={(_id, area) => { setCaso(false); void nav({ to: '/area/$slug', params: { slug: area } }) }} />
      <NovoLancamentoDialog aberto={lancamento} aoFechar={() => setLancamento(false)} />
      <NovoClienteDialog aberto={cliente} aoFechar={() => setCliente(false)} aoCriar={(id) => { setCliente(false); void nav({ to: '/clientes/$id', params: { id } }) }} />
    </div>
  )
}
