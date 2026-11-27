import { useEffect, useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Dialog } from '../design/components/Dialog'
import { useApi, useSessao } from '../lib/contexto'
import { useToast } from '../design/components/Toast'
import { useNavigate } from '@tanstack/react-router'
import { ouvir, vozDisponivel } from '../lib/voz'
import { nomeLimpo, rotuloPasta } from '../data/clientes'
import { guardarRecentes, juntarRecente, lerRecentes } from '../lib/buscasRecentes'
import { usePermissoes } from '../lib/acessos'

export const ESPERA_MS = 250
export const MIN_LETRAS = 2

function useAtraso(v: string, ms: number) {
  const [x, setX] = useState(v)
  useEffect(() => { const t = setTimeout(() => setX(v), ms); return () => clearTimeout(t) }, [v, ms])
  return x
}

export function CommandSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const api = useApi()
  const { perfil } = useSessao()
  const toast = useToast()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const [recentes, setRecentes] = useState<string[]>(lerRecentes)
  const toque = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
  const [ouvindo, setOuvindo] = useState<null | (() => void)>(null)
  const temVoz = vozDisponivel()
  function falar() {
    if (ouvindo) { ouvindo(); return }
    const parar = ouvir((t) => setQ(t), (erro) => {
      setOuvindo(null)
      if (erro === 'not-allowed' || erro === 'service-not-allowed') toast('Libere o microfone para buscar por voz.', 'danger')
      else if (erro && erro !== 'no-speech' && erro !== 'aborted') toast('Não deu para ouvir agora. Tente de novo.', 'danger')
    })
    setOuvindo(() => parar)
  }
  useEffect(() => { if (!open) ouvindo?.() }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const termo = useAtraso(q.trim(), ESPERA_MS)
  const listaId = useId()
  const permissoes = usePermissoes()
  const podeBuscar = permissoes.pode('clientes') || permissoes.pode('casos')
  const r = useQuery({
    queryKey: ['busca', perfil?.escritorioId, termo],
    queryFn: () => api.busca(termo),
    enabled: open && termo.length >= MIN_LETRAS && podeBuscar,
  })
  // resultado de cliente só para quem vê Clientes; processo/caso só para quem vê Casos
  const itens = termo.length >= MIN_LETRAS && podeBuscar ? (r.data ?? []).filter((it) => (it.tipo === 'cliente' ? permissoes.pode('clientes') : permissoes.pode('casos') || permissoes.pode('clientes'))) : []

  useEffect(() => { if (!open) { setQ(''); setSel(0) } else setRecentes(lerRecentes()) }, [open])
  function lembrar(t: string) { const l = juntarRecente(recentes, t); setRecentes(l); guardarRecentes(l) }
  useEffect(() => { setSel(0) }, [termo])

  function abrir(i: number) {
    const it = itens[i]
    if (!it) return
    lembrar(termo)
    onOpenChange(false)
    if (it.clienteId) nav({ to: '/clientes/$id', params: { id: it.clienteId } })
    else toast(`${nomeLimpo(it.titulo)}: não está ligado a um cliente.`)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Buscar" hideTitle celular="tela">
      <div className="busca">
        <label className="sr-only" htmlFor="busca-campo">Buscar</label>
        <div className="busca-linha">
        {/* eslint-disable-next-line jsx-a11y/no-autofocus -- a busca abre para digitar: o foco no campo é o esperado */}
        <input id="busca-campo" className="busca-campo" autoFocus placeholder="Buscar cliente, caso, processo ou CPF"
          value={q} onChange={(e) => setQ(e.target.value)} role="combobox" aria-expanded={itens.length > 0}
          aria-controls={listaId} aria-activedescendant={itens.length ? `${listaId}-${sel}` : undefined}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, itens.length - 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
            if (e.key === 'Enter') { e.preventDefault(); abrir(sel) }
          }} enterKeyHint="search" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        {temVoz && <button type="button" className="busca-voz" data-ouvindo={ouvindo ? '' : undefined} aria-pressed={!!ouvindo} aria-label={ouvindo ? 'Parar de ouvir' : 'Buscar falando'} title="Buscar falando" onClick={falar}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v4" /></svg>
        </button>}
        <button type="button" className="busca-cancelar" onClick={() => onOpenChange(false)}>Cancelar</button>
        </div>
        {ouvindo && <p className="busca-ouvindo" role="status">Pode falar: nome do cliente, número do processo ou CPF…</p>}
        {termo.length < MIN_LETRAS && !q.trim() && recentes.length > 0 && (
          <section className="busca-recentes" aria-labelledby={`${listaId}-rec`}>
            <div className="busca-recentes-cabeca">
              <h3 id={`${listaId}-rec`}>Buscas recentes</h3>
              <button type="button" onClick={() => { setRecentes([]); guardarRecentes([]) }}>Limpar</button>
            </div>
            <ul>
              {recentes.map((r) => (
                <li key={r}><button type="button" onClick={() => setQ(r)}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>{r}
                </button></li>
              ))}
            </ul>
          </section>
        )}
        <ul id={listaId} role="listbox" className="busca-lista" aria-label="Resultados">
          {itens.map((it, i) => (
            <li key={`${it.tipo}-${it.titulo}-${i}`} id={`${listaId}-${i}`} role="option" aria-selected={i === sel}
              className="busca-item" onMouseEnter={() => setSel(i)} onClick={() => abrir(i)} onKeyDown={(e) => { if (e.key === 'Enter') abrir(i) }}>
              <span className="busca-tipo">{it.tipo}</span>
              <span className="busca-titulo">{it.tipo === 'cliente' ? nomeLimpo(it.titulo) : it.titulo}</span>
              {it.tipo === 'cliente' && rotuloPasta(it.titulo) && <span className="busca-trecho">{rotuloPasta(it.titulo)}</span>}
              {it.trecho && <span className="busca-trecho">{it.trecho}</span>}
            </li>
          ))}
        </ul>
        <p className="busca-nota muted" aria-live="polite">
          {!podeBuscar ? 'A busca de clientes e casos não foi liberada para você. Peça ao administrador do escritório.'
            : termo.length < MIN_LETRAS ? 'Digite pelo menos 2 letras.'
            : r.isFetching ? 'Buscando…'
            : r.isError ? 'Não foi possível buscar agora. Tente de novo.'
            : itens.length === 0 ? 'Nada encontrado.' : `${itens.length} resultado(s). ${toque ? 'Toque num resultado para abrir.' : 'Use as setas e Enter.'}`}
        </p>
      </div>
    </Dialog>
  )
}
