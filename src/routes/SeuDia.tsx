import { Carregando } from '../design/components/Carregando'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useVoltarFecha } from '../lib/historicoDialogo'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useItensDoDia } from '../data/consultas'
import { useApi, useSessao } from '../lib/contexto'
import { rotuloAtencao, type ItemAtencao } from '../data/atencao'
import { Button } from '../design/components/Button'
import { useToast } from '../design/components/Toast'
import { FichaCaso } from './FichaCaso'
import { agruparSeuDia, alvoDeAtencao, alvoDeItem, quandoTexto, subSemCodigo, type AlvoDia, type ItemDia } from '../data/seuDia'
import { DetalheDia } from './DetalheDia'
import { nomeLimpo } from '../data/clientes'
import { Panel } from '../design/components/Panel'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'

import { Filtros, Indicadores } from '../design/components/Padrao'

const ROTULO: Record<ItemDia['tipo'], string> = { prazo: 'Prazo', tarefa: 'Tarefa', pericia: 'Perícia', audiencia: 'Audiência' }
const COR: Record<ItemDia['tipo'], string> = { prazo: 'var(--t-prazo)', tarefa: 'var(--t-tarefa)', pericia: 'var(--t-pericia)', audiencia: 'var(--t-audiencia)' }

function saudacao(agora: Date) {
  const h = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' }).format(agora))
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

function Linha({ it, urgente, agora, aoAbrir }: { it: ItemDia; urgente: boolean; agora: Date; aoAbrir: (a: AlvoDia) => void }) {
  return (
    <li>
      <button type="button" className="hv-row hv-row-botao" onClick={() => aoAbrir(alvoDeItem(it))}>
        <span className="tipo"><span className="hv-dot" style={{ background: COR[it.tipo] }} aria-hidden="true" />{ROTULO[it.tipo]}</span>
        <span className="texto"><span className="titulo">{it.titulo}</span>{it.sub && <span className="sub">{subSemCodigo(it)}</span>}</span>
        <span className="quando" data-urgente={urgente ? 'true' : undefined}>{quandoTexto(it, agora)}</span>
        <span className="quem">{it.quem}</span>
      </button>
    </li>
  )
}

function Grupo({ titulo, itens, urgente = false, agora, aoAbrir }: { titulo: string; itens: ItemDia[]; urgente?: boolean; agora: Date; aoAbrir: (a: AlvoDia) => void }) {
  if (!itens.length) return null
  return (
    <div>
      <h3 className="hv-group-title"><span>{titulo}</span><span>{itens.length}</span></h3>
      <ul className="seu-dia-lista">{itens.map((it) => <Linha key={it.id} it={it} urgente={urgente} agora={agora} aoAbrir={aoAbrir} />)}</ul>
    </div>
  )
}

function nomeCurto(email: string | null) {
  if (!email) return null
  const n = email.split('@')[0].split(/[._-]/)[0]
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : null
}

function Atencao() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const nav = useNavigate()
  const { perfil } = useSessao()
  const [ficha, setFicha] = useState<{ id: string; nome: string } | null>(null)
  const [alvo, setAlvo] = useState<AlvoDia | null>(null)
  const q = useQuery({ queryKey: ['atencao', perfil?.escritorioId, perfil?.email], queryFn: () => api.atencao(), enabled: !!perfil })
  const preparo = useMutation({
    mutationFn: (it: ItemAtencao) => api.criarPreparo(it.evento ?? 'pericia', it.id),
    onSuccess: (r) => {
      toast(r.ja ? 'A preparação já tinha sido criada.' : 'Tarefa de preparação criada, com roteiro.', 'neutral', { rotulo: 'Ver tarefa', fazer: () => { void nav({ to: '/tarefas' }) } })
      qc.invalidateQueries({ queryKey: ['atencao'] }); qc.invalidateQueries({ queryKey: ['tarefas'] }); qc.invalidateQueries({ queryKey: ['seu-dia'] })
    },
    onError: (e) => toast((e as Error).message),
  })
  const itens = q.data ?? []
  if (q.isError) return (
    <p className="atencao-erro" role="status">Não deu para carregar o que precisa de atenção. <button type="button" className="hv-link" onClick={() => q.refetch()}>Tentar de novo</button></p>
  )
  if (!q.isSuccess || itens.length === 0) return null
  return (
    <Panel title="Precisa de atenção" labelId="h-precisa">
      <ul className="seu-dia-lista atencao-lista">
        {itens.map((it) => {
          const quem = it.escalado ? nomeCurto(it.responsavel) : null
          return (
            <li key={`${it.tipo}-${it.id}`} className="hv-row atencao-item" data-gravidade={it.gravidade}>
              <span className="tipo"><span className="hv-dot" data-tipo={it.tipo} aria-hidden="true" />{rotuloAtencao(it)}</span>
              <button type="button" className="texto hv-row-texto" onClick={() => setAlvo(alvoDeAtencao(it, rotuloAtencao(it)))}>
                <span className="titulo">{it.tipo === 'prazo' ? it.titulo : nomeLimpo(it.titulo)}</span><span className="sub">{it.detalhe}{quem && ` · com ${quem}`}</span>
              </button>
              <span className="atencao-acao">
                {it.tipo === 'preparo' && <Button size="sm" variant="secondary" disabled={preparo.isPending} onClick={() => preparo.mutate(it)}>Criar preparação</Button>}
                {it.tipo === 'parado' && it.casoId && <Button size="sm" variant="secondary" onClick={() => setFicha({ id: it.casoId!, nome: it.titulo })}>Abrir caso</Button>}
                {it.tipo === 'prazo' && <Link to="/tarefas" className="hv-btn" data-variant="secondary" data-size="sm">Ver tarefa</Link>}
              </span>
            </li>
          )
        })}
      </ul>
      <FichaCaso casoId={ficha?.id ?? null} nome={ficha?.nome ?? ''} aoFechar={() => { setFicha(null); qc.invalidateQueries({ queryKey: ['atencao'] }) }} />
      <DetalheDia alvo={alvo} aoFechar={() => { setAlvo(null); qc.invalidateQueries({ queryKey: ['atencao'] }) }} />
    </Panel>
  )
}

/** Modo foco: só as 5 coisas mais urgentes, em tela cheia, sem distrações. */
export function focoDoDia(g: ReturnType<typeof agruparSeuDia>, n = 5): ItemDia[] {
  return [...g.atrasados, ...g.hoje, ...g.proximos7].slice(0, n)
}
function ModoFoco({ itens, agora, sair, aoAbrir }: { itens: ItemDia[]; agora: Date; sair: () => void; aoAbrir: (a: AlvoDia) => void }) {
  const caixa = useRef<HTMLDivElement>(null)
  // Voltar do aparelho sai do foco (e não da tela).
  useVoltarFecha(true, sair)
  useEffect(() => {
    const origem = document.activeElement as HTMLElement | null
    caixa.current?.querySelector<HTMLElement>('button')?.focus()
    const f = (e: KeyboardEvent) => {
      if (document.querySelector('.hv-dialog')) return
      if (e.key === 'Escape' || (e.key.toLowerCase() === 'f' && !(e.target as HTMLElement).closest('input,textarea'))) { sair(); return }
      // Tab fica dentro do foco.
      if (e.key === 'Tab' && caixa.current) {
        const bts = [...caixa.current.querySelectorAll<HTMLElement>('button')]
        if (!bts.length) return
        const i = bts.indexOf(document.activeElement as HTMLElement)
        if (e.shiftKey && i <= 0) { e.preventDefault(); bts[bts.length - 1]!.focus() }
        else if (!e.shiftKey && i === bts.length - 1) { e.preventDefault(); bts[0]!.focus() }
      }
    }
    addEventListener('keydown', f); document.body.style.overflow = 'hidden'
    return () => { removeEventListener('keydown', f); document.body.style.overflow = ''; origem?.focus?.() }
  }, [sair])
  return (
    <div className="foco" role="dialog" aria-modal="true" aria-labelledby="foco-titulo" ref={caixa}>
      <div className="foco-topo">
        <div><h2 id="foco-titulo">Modo foco</h2><p>{itens.length ? `${itens.length === 1 ? 'A coisa' : `As ${itens.length} coisas`} mais urgentes. O resto pode esperar.` : 'Nada urgente agora.'}</p></div>
        <Button variant="secondary" onClick={sair}>Sair do foco</Button>
      </div>
      {itens.length ? (
        <ol className="foco-lista">
          {itens.map((it, i) => (
            <li key={it.id} className="foco-item" data-atrasado={quandoTexto(it, agora).toLowerCase().includes('atras') || undefined}>
              <button type="button" className="foco-abrir" onClick={() => aoAbrir(alvoDeItem(it))}>
                <span className="foco-n" aria-hidden="true">{i + 1}</span>
                <span className="foco-txt">
                  <span className="foco-tipo"><span className="hv-dot" style={{ background: COR[it.tipo] }} aria-hidden="true" />{ROTULO[it.tipo]} · {quandoTexto(it, agora)}</span>
                  <b>{it.titulo}</b>
                  {it.sub && <span className="foco-sub">{it.sub}</span>}
                </span>
              </button>
            </li>
          ))}
        </ol>
      ) : <p className="foco-vazio">Você está em dia. Aproveite para revisar um caso ou responder a equipe.</p>}
      <p className="foco-dica">Esc ou F para sair</p>
    </div>
  )
}

export function SeuDia() {
  const { perfil } = useSessao()
  const q = useItensDoDia()
  const agora = useMemo(() => new Date(), [q.dataUpdatedAt])
  const g = useMemo(() => agruparSeuDia(q.data ?? [], agora), [q.data, agora])
  const primeiroNome = (perfil?.nome ?? '').split(' ')[0]
  const data = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' }).format(agora)
  const total = g.atrasados.length + g.hoje.length + g.proximos7.length + g.semPrazo.length
  const [faixa, setFaixa] = useState<string | null>(null)
  const [tipo, setTipo] = useState<'todos' | ItemDia['tipo']>('todos')
  const filtra = (l: ItemDia[]) => (tipo === 'todos' ? l : l.filter((x) => x.tipo === tipo))
  const conta = (t: ItemDia['tipo']) => [...g.atrasados, ...g.hoje, ...g.proximos7, ...g.semPrazo].filter((x) => x.tipo === t).length
  const mostra = (f: string) => !faixa || faixa === f
  const [foco, setFoco] = useState(false)
  const sairDoFoco = useMemo(() => () => setFoco(false), [])
  const agendaRef = useRef<HTMLDivElement>(null)
  const ROTULO_FAIXA: Record<string, string> = { atrasados: 'Atrasados', hoje: 'Para hoje', semana: 'Próximos 7 dias', sem: 'Sem data' }
  const escolherFaixa = (f: string | null) => {
    setFaixa(f)
    if (f) requestAnimationFrame(() => agendaRef.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }))
  }
  const [alvo, setAlvo] = useState<AlvoDia | null>(null)
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey && !(e.target as HTMLElement).closest('input,textarea,[contenteditable]')) setFoco(true) }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  }, [])

  return (
    <div className="pagina">
      <div className="pagina-cabeca">
        <div>
          <p className="muted pagina-data">{data.charAt(0).toUpperCase() + data.slice(1)}</p>
          <h1>{saudacao(agora)}{primeiroNome ? `, ${primeiroNome}` : ''}</h1>
        </div>
        <Button variant="secondary" onClick={() => setFoco(true)} title="Atalho: F">Modo foco</Button>
      </div>
      {foco && <ModoFoco itens={focoDoDia(g)} agora={agora} sair={sairDoFoco} aoAbrir={(a) => { setFoco(false); setAlvo(a) }} />}

      <Indicadores rotulo="Resumo do seu dia" ativo={faixa} aoEscolher={escolherFaixa} itens={[
        { id: 'atrasados', rotulo: 'Atrasados', valor: q.isSuccess ? g.atrasados.length : '–', tom: g.atrasados.length ? 'risco' : undefined },
        { id: 'hoje', rotulo: 'Para hoje', valor: q.isSuccess ? g.hoje.length : '–', tom: g.hoje.length ? 'atencao' : undefined },
        { id: 'semana', rotulo: 'Próximos 7 dias', valor: q.isSuccess ? g.proximos7.length : '–' },
        { id: 'sem', rotulo: 'Sem data', valor: q.isSuccess ? g.semPrazo.length : '–' },
      ]} />

      <Atencao />

      <div ref={agendaRef} className="seu-dia-ancora" />
      <Panel title="Sua agenda" labelId="h-agenda">
        {faixa && (
          <p className="seu-dia-filtro" role="status">
            Mostrando só: <b>{ROTULO_FAIXA[faixa] ?? faixa}</b>
            <button type="button" className="hv-chip" onClick={() => setFaixa(null)} aria-label={`Tirar o filtro ${ROTULO_FAIXA[faixa] ?? faixa}`}>Ver tudo <span aria-hidden="true">×</span></button>
          </p>
        )}
        {q.isSuccess && total > 0 && (
          <div className="hv-barra">
            <Filtros rotulo="Tipo" valor={tipo} aoMudar={setTipo} opcoes={[
              { id: 'todos', rotulo: 'Tudo', qtd: total },
              ...(['prazo', 'tarefa', 'pericia', 'audiencia'] as const).map((t) => ({ id: t, rotulo: ROTULO[t] + 's', qtd: conta(t) })).filter((o) => o.qtd > 0),
            ]} />
          </div>
        )}
        {q.isLoading && <Carregando painel texto="Carregando…" />}
        {q.isError && <ErrorState onRetry={() => q.refetch()} />}
        {q.isSuccess && total === 0 && <Empty title="Nada pendente para hoje.">Quando chegarem prazos, perícias, audiências ou tarefas para você, eles aparecem aqui.</Empty>}
        {q.isSuccess && total > 0 && (
          <>
            {mostra('atrasados') && <Grupo titulo="Atrasados" itens={filtra(g.atrasados)} urgente agora={agora} aoAbrir={setAlvo} />}
            {mostra('hoje') && <Grupo titulo="Hoje" itens={filtra(g.hoje)} agora={agora} aoAbrir={setAlvo} />}
            {mostra('semana') && <Grupo titulo="Próximos 7 dias" itens={filtra(g.proximos7)} agora={agora} aoAbrir={setAlvo} />}
            {mostra('sem') && <Grupo titulo="Sem data" itens={filtra(g.semPrazo)} agora={agora} aoAbrir={setAlvo} />}
          </>
        )}
      </Panel>
      <DetalheDia alvo={alvo} aoFechar={() => setAlvo(null)} />
    </div>
  )
}
