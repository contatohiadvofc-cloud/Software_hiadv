import { useEffect, useId, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Dialog } from '../design/components/Dialog'
import { useApi, useSessao } from '../lib/contexto'
import { useToast } from '../design/components/Toast'
import { useNavigate } from '@tanstack/react-router'
import { ouvir, vozDisponivel } from '../lib/voz'
import { guardarRecentes, juntarRecente, lerRecentes } from '../lib/buscasRecentes'
import { usePermissoes } from '../lib/acessos'
import { focarAoMontar } from '../lib/foco'
import { useNavegacao } from './Sidebar'
import { ICONES } from './navItens'
import {
  FILTROS, NOME_TIPO, agrupar, contarPorFiltro, deAchados, deAgenda, deConversas, deModelos, deTarefas, deTelas,
  guardarAbertos, juntarAberto, lerAbertos, type Filtro, type ItemBusca, type TipoBusca,
} from '../data/buscaGeral'

export const ESPERA_MS = 250
export const MIN_LETRAS = 2

const ICONE_TIPO: Record<TipoBusca, string> = {
  cliente: ICONES.clientes, processo: ICONES.pecas, caso: ICONES.central, publicacao: ICONES.publicacoes, documento: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6', tarefa: ICONES.tarefas, prazo: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  pericia: ICONES.agenda, audiencia: ICONES.agenda, conversa: ICONES.conversas, modelo: ICONES.biblioteca, tela: 'M5 12h14M13 6l6 6-6 6', atalho: 'M12 5v14M5 12h14',
}

function useAtraso(v: string, ms: number) {
  const [x, setX] = useState(v)
  useEffect(() => { const t = setTimeout(() => setX(v), ms); return () => clearTimeout(t) }, [v, ms])
  return x
}

function IconeTipo({ tipo }: { tipo: TipoBusca }) {
  return <span className="busca-icone" data-tipo={tipo} aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={ICONE_TIPO[tipo]} /></svg></span>
}

export function CommandSearch({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const api = useApi()
  const { perfil } = useSessao()
  const eid = perfil?.escritorioId
  const toast = useToast()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const [filtro, setFiltro] = useState<Filtro>('tudo')
  const [recentes, setRecentes] = useState<string[]>(lerRecentes)
  const [abertos, setAbertos] = useState<ItemBusca[]>(lerAbertos)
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
  const buscando = open && termo.length >= MIN_LETRAS
  const listaId = useId()

  // Cada fonte só entra para quem pode ver o módulo; o servidor aplica de novo o escopo ("só os meus").
  const permissoes = usePermissoes()
  const telasPermitidas = useNavegacao()
  const ve = {
    clientes: permissoes.pode('clientes'), casos: permissoes.pode('casos'), tarefas: permissoes.pode('tarefas'),
    agenda: permissoes.pode('agenda'), conversas: permissoes.pode('conversas'), modelos: telasPermitidas.some((t) => t.id === 'biblioteca'),
  }
  const servidor = useQuery({ queryKey: ['busca', eid, termo], queryFn: () => api.busca(termo), enabled: buscando && (ve.clientes || ve.casos) })
  const tarefas = useQuery({ queryKey: ['tarefas', eid, null], queryFn: () => api.tarefas(null), enabled: buscando && ve.tarefas, staleTime: 60_000 })
  const agenda = useQuery({ queryKey: ['agenda', eid], queryFn: () => api.agenda(), enabled: buscando && ve.agenda, staleTime: 60_000 })
  const conversas = useQuery({ queryKey: ['busca-conversas', eid, termo], queryFn: () => api.chatBuscar(termo), enabled: buscando && ve.conversas })
  const modelos = useQuery({ queryKey: ['biblioteca', eid], queryFn: () => api.biblioteca(), enabled: buscando && ve.modelos, staleTime: 5 * 60_000 })
  const fontes = [servidor, tarefas, agenda, conversas, modelos]

  const todos = useMemo<ItemBusca[]>(() => {
    if (!buscando) return []
    // cliente só para quem vê Clientes; processo para quem vê Casos ou Clientes (regra que já valia)
    // publicação, documento e caso já vêm filtrados pelo servidor (hiadv54: módulo liberado e escopo)
    const doServidor = deAchados((servidor.data ?? []).filter((a) => (a.tipo === 'cliente' ? ve.clientes : a.tipo === 'processo' ? ve.casos || ve.clientes : true)))
    return [
      ...doServidor,
      ...(ve.tarefas ? deTarefas(tarefas.data ?? [], termo) : []),
      ...(ve.agenda ? deAgenda(agenda.data ?? [], termo) : []),
      ...(ve.conversas ? deConversas(conversas.data ?? [], termo) : []),
      ...(ve.modelos ? deModelos(modelos.data ?? [], termo) : []),
      ...deTelas(telasPermitidas, termo),
    ]
  }, [buscando, termo, servidor.data, tarefas.data, agenda.data, conversas.data, modelos.data, telasPermitidas, ve.clientes, ve.casos, ve.tarefas, ve.agenda, ve.conversas, ve.modelos])
  const contagem = useMemo(() => contarPorFiltro(todos), [todos])
  const grupos = useMemo(() => agrupar(todos, termo, filtro), [todos, termo, filtro])
  // sem termo: os itens abertos por último fazem o papel da lista
  const visiveis = buscando ? grupos.flatMap((g) => g.itens) : q.trim() ? [] : abertos

  useEffect(() => { if (!open) { setQ(''); setSel(0); setFiltro('tudo') } else { setRecentes(lerRecentes()); setAbertos(lerAbertos()) } }, [open])
  useEffect(() => { setSel(0) }, [termo, filtro])

  function abrir(it: ItemBusca | undefined) {
    if (!it) return
    if (termo.length >= MIN_LETRAS) { const l = juntarRecente(recentes, termo); setRecentes(l); guardarRecentes(l) }
    if (!it.destino) { toast(`${it.titulo}: não está ligado a um cliente.`); return }
    const ab = juntarAberto(abertos, it); setAbertos(ab); guardarAbertos(ab)
    onOpenChange(false)
    void nav({ to: it.destino.to as never, params: it.destino.params as never, search: it.destino.search as never })
  }

  const carregando = fontes.some((f) => f.isFetching)
  const falhou = fontes.some((f) => f.isError)
  let n = -1
  const linha = (it: ItemBusca) => {
    const i = ++n
    return (
      <li key={it.chave} id={`${listaId}-${i}`} role="option" aria-selected={i === sel}
        className="busca-item" onMouseEnter={() => setSel(i)} onClick={() => abrir(it)} onKeyDown={(e) => { if (e.key === 'Enter') abrir(it) }}>
        <IconeTipo tipo={it.tipo} />
        <span className="busca-texto">
          <span className="busca-titulo">{it.titulo}</span>
          {it.trecho && <span className="busca-trecho">{it.trecho}</span>}
        </span>
        <span className="busca-tipo">{NOME_TIPO[it.tipo]}</span>
      </li>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Buscar" hideTitle celular="tela">
      <div className="busca">
        <label className="sr-only" htmlFor="busca-campo">Buscar</label>
        <div className="busca-linha">
        <input id="busca-campo" className="busca-campo" ref={focarAoMontar} placeholder="Buscar em tudo: clientes, processos, tarefas, telas…"
          value={q} onChange={(e) => setQ(e.target.value)} role="combobox" aria-expanded={visiveis.length > 0}
          aria-controls={listaId} aria-activedescendant={visiveis.length ? `${listaId}-${sel}` : undefined}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, visiveis.length - 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
            if (e.key === 'Enter') { e.preventDefault(); abrir(visiveis[sel]) }
          }} enterKeyHint="search" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        {temVoz && <button type="button" className="busca-voz" data-ouvindo={ouvindo ? '' : undefined} aria-pressed={!!ouvindo} aria-label={ouvindo ? 'Parar de ouvir' : 'Buscar falando'} title="Buscar falando" onClick={falar}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v4" /></svg>
        </button>}
        <button type="button" className="busca-cancelar" onClick={() => onOpenChange(false)}>Cancelar</button>
        </div>
        {ouvindo && <p className="busca-ouvindo" role="status">Pode falar: nome do cliente, número do processo, tarefa…</p>}

        {buscando && contagem.tudo > 0 && (
          <div className="busca-filtros" role="group" aria-label="Filtrar resultados">
            {FILTROS.filter((f) => f.id === 'tudo' || contagem[f.id] > 0).map((f) => (
              <button key={f.id} type="button" className="busca-filtro" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
                {f.rotulo}<span className="num">{contagem[f.id]}</span>
              </button>
            ))}
          </div>
        )}

        {!q.trim() && recentes.length > 0 && (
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

        <div id={listaId} role="listbox" className="busca-lista" aria-label="Resultados">
          {!buscando && !q.trim() && abertos.length > 0 && (
            <ul role="group" aria-labelledby={`${listaId}-ab`} className="busca-grupo">
              <li role="presentation" className="busca-grupo-cabeca">
                <h3 id={`${listaId}-ab`}>Abertos por último</h3>
                <button type="button" onClick={() => { setAbertos([]); guardarAbertos([]) }}>Limpar</button>
              </li>
              {abertos.map(linha)}
            </ul>
          )}
          {buscando && grupos.map((g) => (
            <ul key={g.filtro} role="group" aria-labelledby={`${listaId}-g-${g.filtro}`} className="busca-grupo">
              <li role="presentation" className="busca-grupo-cabeca">
                <h3 id={`${listaId}-g-${g.filtro}`}>{g.rotulo}</h3>
                {filtro === 'tudo' && g.total > g.itens.length && <button type="button" onClick={() => setFiltro(g.filtro)}>Ver os {g.total}</button>}
              </li>
              {g.itens.map(linha)}
            </ul>
          ))}
        </div>
        <p className="busca-nota muted" aria-live="polite">
          {!q.trim() ? (abertos.length ? (toque ? 'Toque para abrir de novo.' : 'Use as setas e Enter. Esc fecha.') : 'Busque clientes, CPF, processos, publicações, tarefas, prazos, perícias, mensagens, modelos e telas.')
            : termo.length < MIN_LETRAS ? 'Digite pelo menos 2 letras.'
            : carregando && !todos.length ? 'Buscando…'
            : falhou && !todos.length ? 'Não foi possível buscar agora. Tente de novo.'
            : !todos.length ? 'Nada encontrado.'
            : `${contagem.tudo} resultado(s)${carregando ? ', buscando mais…' : '.'} ${toque ? 'Toque num resultado para abrir.' : 'Use as setas e Enter.'}`}
        </p>
      </div>
    </Dialog>
  )
}
