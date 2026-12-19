import { Carregando } from '../design/components/Carregando'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useVoltarFecha } from '../lib/historicoDialogo'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useItensDoDia } from '../data/consultas'
import { useApi, useSessao } from '../lib/contexto'
import { prazoVencido, rotuloAtencao, type ItemAtencao } from '../data/atencao'
import { Button } from '../design/components/Button'
import { useToast } from '../design/components/Toast'
import { FichaCaso } from './FichaCaso'
import { agruparSeuDia, alvoDeAtencao, alvoDeItem, diaSP, quandoTexto, subSemCodigo, type AlvoDia, type ItemDia } from '../data/seuDia'
import { useRecursos } from '../data/consultas'
import { filtrarPainelInss } from '../data/inss'
import { nomeDaArea } from '../data/areas'
import { mesCurto, type Relatorio } from '../data/relatorios'
import { ICONES } from '../shell/navItens'
import { DetalheDia } from './DetalheDia'
import { diasDoCalendario } from '../data/agenda'
import { nomeLimpo } from '../data/clientes'
import { Panel } from '../design/components/Panel'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'

import { Filtros } from '../design/components/Padrao'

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
  const [verParados, setVerParados] = useState(false)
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
  const parados = itens.filter((it) => it.tipo === 'parado')
  const agrupa = parados.length > 1 && !verParados
  const visiveis = agrupa ? itens.filter((it) => it.tipo !== 'parado') : itens
  return (
    <Panel title="Precisa de atenção" labelId="h-precisa">
      <ul className="seu-dia-lista atencao-lista">
        {visiveis.map((it) => {
          const quem = it.escalado ? nomeCurto(it.responsavel) : null
          const hojeSP = diaSP(new Date())
          const rotulo = rotuloAtencao(it, hojeSP)
          return (
            <li key={`${it.tipo}-${it.id}`} className="hv-row atencao-item" data-gravidade={it.gravidade} data-tipo={it.tipo} data-vencido={prazoVencido(it, hojeSP) || undefined}>
              <span className="tipo"><span className="hv-dot" data-tipo={it.tipo} aria-hidden="true" />{rotulo}</span>
              <button type="button" className="texto hv-row-texto" onClick={() => setAlvo(alvoDeAtencao(it, rotulo))}>
                <span className="titulo">{it.tipo === 'prazo' ? it.titulo : nomeLimpo(it.titulo)}</span><span className="sub">{it.detalhe}{quem && ` · com ${quem}`}</span>
              </button>
              <span className="atencao-acao">
                {it.tipo === 'preparo' && <Button size="sm" variant="ghost" disabled={preparo.isPending} onClick={() => preparo.mutate(it)}>Criar preparação</Button>}
                {it.tipo === 'parado' && it.casoId && <Button size="sm" variant="ghost" onClick={() => setFicha({ id: it.casoId!, nome: it.titulo })}>Abrir caso</Button>}
                {it.tipo === 'prazo' && <Link to="/tarefas" className="hv-btn" data-variant="ghost" data-size="sm">Ver tarefa</Link>}
              </span>
            </li>
          )
        })}
        {agrupa && (
          <li className="hv-row atencao-item atencao-grupo" data-tipo="parado">
            <span className="tipo"><span className="hv-dot" data-tipo="parado" aria-hidden="true" />Casos parados</span>
            <button type="button" className="texto hv-row-texto" aria-expanded={false} onClick={() => setVerParados(true)}>
              <span className="titulo"><span className="num">{parados.length}</span> casos sem andar</span>
              <span className="sub">{parados.slice(0, 3).map((p) => nomeLimpo(p.titulo)).join(', ')}{parados.length > 3 ? ' e outros' : ''}</span>
            </button>
            <span className="atencao-acao"><Button size="sm" variant="ghost" onClick={() => setVerParados(true)}>Ver os {parados.length}</Button></span>
          </li>
        )}
      </ul>
      <FichaCaso casoId={ficha?.id ?? null} nome={ficha?.nome ?? ''} aoFechar={() => { setFicha(null); qc.invalidateQueries({ queryKey: ['atencao'] }) }} />
      <DetalheDia alvo={alvo} aoFechar={() => { setAlvo(null); qc.invalidateQueries({ queryKey: ['atencao'] }) }} />
    </Panel>
  )
}


/* ---------- painel em três faixas: contadores, gestão e agenda ---------- */

export { diasDoCalendario, type DiaCalendario } from '../data/agenda'

/** Casos abertos somados por área, do maior para o menor, com o percentual de cada área no escritório. */
export function casosPorArea(etapas: Relatorio['etapas']): { area: string; casos: number; pct: number }[] {
  const soma = new Map<string, number>()
  for (const e of etapas) soma.set(e.area, (soma.get(e.area) ?? 0) + e.casos)
  const total = [...soma.values()].reduce((a, b) => a + b, 0)
  return [...soma.entries()].map(([area, casos]) => ({ area, casos, pct: total ? Math.round((casos / total) * 100) : 0 }))
    .sort((a, b) => b.casos - a.casos || a.area.localeCompare(b.area))
}

/** % dos atendimentos do período que viraram contrato; null sem atendimentos. */
export function taxaConversao(a: Relatorio['atendimentos']): number | null {
  if (!a || !a.novos) return null
  return Math.round((a.contratou / a.novos) * 100)
}

type Contador = { id: string; rotulo: string; valor: ReactNode; dica: string; tom: 'risco' | 'atencao' | 'marca' | 'inss' | 'calmo'; icone: string; faixa?: string; rota?: '/publicacoes' | '/inss' }

const ICONE_ATRASO = 'M12 7v5l3 2M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z'

function Contadores({ itens, ativo, aoEscolher }: { itens: Contador[]; ativo: string | null; aoEscolher: (f: string | null) => void }) {
  return (
    <div className="sd-contadores" role="group" aria-label="Resumo do seu dia">
      {itens.map((c) => {
        const corpo = (
          <>
            <span className="sd-icone" aria-hidden="true"><svg viewBox="0 0 24 24"><path d={c.icone} /></svg></span>
            <span className="sd-contador-txt"><span className="sd-contador-rot">{c.rotulo}</span><strong className="num">{c.valor}</strong><small>{c.dica}</small></span>
          </>
        )
        return c.rota ? (
          <Link key={c.id} to={c.rota} className="sd-contador" data-tom={c.tom}>{corpo}</Link>
        ) : (
          <button key={c.id} type="button" className="sd-contador" data-tom={c.tom} aria-pressed={ativo === c.faixa} onClick={() => aoEscolher(ativo === c.faixa ? null : c.faixa ?? null)}>{corpo}</button>
        )
      })}
    </div>
  )
}

const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const SEMANA_LONGA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

function MiniCalendario({ hoje, comItens, escolhido, aoEscolher }: { hoje: string; comItens: Set<string>; escolhido: string | null; aoEscolher: (d: string | null) => void }) {
  const [ref, setRef] = useState(() => ({ ano: Number(hoje.slice(0, 4)), mes: Number(hoje.slice(5, 7)) - 1 }))
  const dias = useMemo(() => diasDoCalendario(ref.ano, ref.mes), [ref])
  const titulo = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(ref.ano, ref.mes, 1)))
  const andar = (n: number) => setRef((r) => { const d = new Date(Date.UTC(r.ano, r.mes + n, 1)); return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() } })
  return (
    <section className="hv-panel sd-calendario" aria-labelledby="h-calendario">
      <div className="sd-cal-topo">
        <h2 id="h-calendario">{titulo.charAt(0).toUpperCase() + titulo.slice(1)}</h2>
        <span className="sd-cal-nav">
          <button type="button" className="sd-cal-seta" aria-label="Mês anterior" onClick={() => andar(-1)}>‹</button>
          <button type="button" className="hv-chip" onClick={() => { setRef({ ano: Number(hoje.slice(0, 4)), mes: Number(hoje.slice(5, 7)) - 1 }); aoEscolher(null) }}>Hoje</button>
          <button type="button" className="sd-cal-seta" aria-label="Próximo mês" onClick={() => andar(1)}>›</button>
        </span>
      </div>
      <div className="sd-cal-grade" role="group" aria-label={`Dias de ${titulo}`}>
        {SEMANA.map((s, i) => <span key={i} className="sd-cal-sem" aria-hidden="true" title={SEMANA_LONGA[i]}>{s}</span>)}
        {dias.map((d) => (
          <button key={d.iso} type="button" className="sd-cal-dia num" data-fora={!d.doMes || undefined} data-hoje={d.iso === hoje || undefined}
            data-tem={comItens.has(d.iso) || undefined} aria-pressed={escolhido === d.iso}
            aria-label={`${new Date(`${d.iso}T12:00:00Z`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}${comItens.has(d.iso) ? ', tem compromisso' : ''}`} onClick={() => aoEscolher(escolhido === d.iso ? null : d.iso)}>
            {d.dia}
          </button>
        ))}
      </div>
    </section>
  )
}

function Anel({ pct }: { pct: number }) {
  const c = 2 * Math.PI * 15
  return (
    <svg className="sd-anel" viewBox="0 0 36 36" aria-hidden="true">
      <circle cx="18" cy="18" r="15" className="sd-anel-fundo" />
      <circle cx="18" cy="18" r="15" className="sd-anel-valor" strokeDasharray={`${(pct / 100) * c} ${c}`} transform="rotate(-90 18 18)" />
    </svg>
  )
}

function Grafico({ meses }: { meses: Relatorio['financeiro']['meses'] }) {
  if (meses.length < 2) return null
  const max = Math.max(1, ...meses.map((m) => m.recebido))
  const L = 300, A = 96
  const pts = meses.map((m, i) => [(i / (meses.length - 1)) * L, A - (m.recebido / max) * (A - 8)] as const)
  const linha = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
  return (
    <figure className="sd-grafico">
      <svg viewBox={`0 0 ${L} ${A}`} preserveAspectRatio="none" role="img" aria-label={`Recebido por mês: ${meses.map((m) => `${mesCurto(m.mes)} ${brl(m.recebido)}`).join(', ')}`}>
        <path d={`${linha} L${L} ${A} L0 ${A} Z`} className="sd-grafico-area" />
        <path d={linha} className="sd-grafico-linha" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="sd-grafico-eixo">{meses.map((m) => <span key={m.mes}>{mesCurto(m.mes).split('/')[0]}</span>)}</figcaption>
    </figure>
  )
}

const PERIODOS = [{ id: '30', rotulo: '30 dias' }, { id: '90', rotulo: '3 meses' }, { id: '365', rotulo: '12 meses' }] as const

/** Faixa de gestão (só Gestor): casos por área, contratos e conversão, e o que entrou no caixa. */
const CHAVE_GESTAO = 'hiadv-seu-dia-gestao'

function PainelGestao() {
  const api = useApi()
  const { perfil } = useSessao()
  const [dias, setDias] = useState<'30' | '90' | '365'>('90')
  // fica recolhido até a pessoa abrir; a escolha é lembrada neste aparelho
  const [aberto, setAberto] = useState(() => { try { return localStorage.getItem(CHAVE_GESTAO) === '1' } catch { return false } })
  const trocar = () => setAberto((a) => { try { localStorage.setItem(CHAVE_GESTAO, a ? '0' : '1') } catch { /* sem armazenamento */ } return !a })
  const q = useQuery({ queryKey: ['relatorio', perfil?.escritorioId, Number(dias)], queryFn: () => api.relatorio(Number(dias)), enabled: !!perfil && aberto })
  if (!aberto) return (
    <section className="hv-panel sd-gestao-fechada" aria-labelledby="h-gestao">
      <h2 id="h-gestao">Como vai o escritório</h2>
      <Button size="sm" variant="ghost" aria-expanded={false} onClick={trocar}>Mostrar</Button>
    </section>
  )
  const r = q.data
  const areas = r ? casosPorArea(r.etapas) : []
  const conv = r ? taxaConversao(r.atendimentos) : null
  return (
    <Panel title="Como vai o escritório" labelId="h-gestao" action={<span className="sd-gestao-acoes"><Filtros rotulo="Período" valor={dias} aoMudar={setDias} opcoes={[...PERIODOS]} /><Button size="sm" variant="ghost" aria-expanded onClick={trocar}>Esconder</Button></span>}>
      {q.isLoading && <Carregando painel texto="Carregando…" />}
      {q.isError && <ErrorState onRetry={() => q.refetch()} />}
      {r && (
        <div className="sd-gestao">
          <div className="sd-areas">
            <h3 className="sd-sub">Casos abertos por área</h3>
            {areas.length === 0 ? <p className="muted">Nenhum caso aberto ainda.</p> : (
              <ul>
                {areas.map((a) => (
                  <li key={a.area}>
                    <span className="sd-area-nome">{nomeDaArea(a.area)}<small className="num">{a.casos} {a.casos === 1 ? 'caso' : 'casos'}</small></span>
                    <span className="sd-area-pct"><Anel pct={a.pct} /><span className="num">{a.pct}%</span></span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="sd-contratos">
            <dl className="sd-numeros">
              <div><dt>Novos casos</dt><dd className="num">{r.casos.novos}</dd></div>
              <div><dt>Contratos fechados</dt><dd className="num">{r.atendimentos?.contratou ?? 0}</dd></div>
              <div data-destaque="true"><dt>Conversão</dt><dd className="num">{conv === null ? '–' : `${conv}%`}</dd></div>
            </dl>
            <h3 className="sd-sub">Recebido por mês</h3>
            <Grafico meses={r.financeiro.meses} />
            <Link to="/relatorios" className="hv-link sd-mais">Ver relatórios</Link>
          </div>
        </div>
      )}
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
  const api = useApi()
  const { perfil } = useSessao()
  const { pode } = useRecursos()
  const gestor = perfil?.papel === 'master' || !!perfil?.code
  const q = useItensDoDia()
  const agora = useMemo(() => new Date(q.dataUpdatedAt || Date.now()), [q.dataUpdatedAt])
  const g = useMemo(() => agruparSeuDia(q.data ?? [], agora), [q.data, agora])
  const primeiroNome = (perfil?.nome ?? '').split(' ')[0]
  const data = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' }).format(agora)
  const todos = useMemo(() => [...g.atrasados, ...g.hoje, ...g.proximos7, ...g.semPrazo], [g])
  const total = todos.length
  const [faixa, setFaixa] = useState<string | null>(null)
  const [dia, setDia] = useState<string | null>(null)
  const [tipo, setTipo] = useState<'todos' | ItemDia['tipo']>('todos')
  const filtra = (l: ItemDia[]) => (tipo === 'todos' ? l : l.filter((x) => x.tipo === tipo))
  const conta = (t: ItemDia['tipo']) => todos.filter((x) => x.tipo === t).length
  const mostra = (f: string) => !dia && (!faixa || faixa === f)
  const [foco, setFoco] = useState(false)
  const sairDoFoco = useMemo(() => () => setFoco(false), [])
  const agendaRef = useRef<HTMLDivElement>(null)
  const hoje = diaSP(agora)
  const comItens = useMemo(() => new Set(todos.map((x) => x.dia).filter((d): d is string => !!d)), [todos])
  const doDia = dia ? todos.filter((x) => x.dia === dia) : []
  const ROTULO_FAIXA: Record<string, string> = { atrasados: 'Atrasados', hoje: 'Para hoje', semana: 'Próximos 7 dias', sem: 'Sem data' }
  const rolarAgenda = () => requestAnimationFrame(() => agendaRef.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }))
  const escolherFaixa = (f: string | null) => { setFaixa(f); setDia(null); if (f) rolarAgenda() }
  const escolherDia = (d: string | null) => { setDia(d); setFaixa(null) }
  const nomeDia = dia ? new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(dia + 'T12:00:00Z')) : ''
  const [alvo, setAlvo] = useState<AlvoDia | null>(null)
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey && !(e.target as HTMLElement).closest('input,textarea,[contenteditable]')) setFoco(true) }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  }, [])

  const podePub = pode('publicacoes')
  const podeInss = pode('leitor_inss')
  const pub = useQuery({ queryKey: ['publicacoes', perfil?.escritorioId, 7, true], queryFn: () => api.publicacoes(7, true), enabled: !!perfil && podePub })
  const inss = useQuery({ queryKey: ['inss-painel', perfil?.escritorioId], queryFn: () => api.inssPainel(), enabled: !!perfil && podeInss })
  const exigencias = inss.data ? filtrarPainelInss(inss.data, 'exigencia').length : null
  const n = (v: number) => (q.isSuccess ? v : '–')
  const contadores: Contador[] = [
    { id: 'atrasados', rotulo: 'Atrasados', valor: n(g.atrasados.length), dica: g.atrasados.length ? 'Resolva primeiro' : 'Nada atrasado', tom: g.atrasados.length ? 'risco' : 'calmo', icone: ICONE_ATRASO, faixa: 'atrasados' },
    { id: 'hoje', rotulo: 'Para hoje', valor: n(g.hoje.length), dica: g.hoje.length ? 'Compromissos e prazos' : 'Dia livre', tom: g.hoje.length ? 'atencao' : 'calmo', icone: ICONES.agenda, faixa: 'hoje' },
    podePub
      ? { id: 'publicacoes', rotulo: 'Publicações', valor: pub.data ? pub.data.length : '–', dica: 'Nos últimos 7 dias', tom: 'marca', icone: ICONES.publicacoes, rota: '/publicacoes' }
      : { id: 'semana', rotulo: 'Próximos 7 dias', valor: n(g.proximos7.length), dica: 'O que vem por aí', tom: 'marca', icone: ICONES.tarefas, faixa: 'semana' },
    ...(podeInss ? [{ id: 'inss', rotulo: 'Exigências do INSS', valor: exigencias ?? '–', dica: exigencias ? 'Para cumprir' : 'Nenhuma aberta', tom: 'inss', icone: ICONES.inss, rota: '/inss' } as Contador] : []),
  ]

  return (
    <div className="pagina seu-dia">
      <div className="pagina-cabeca sd-cabeca">
        <div>
          <p className="muted pagina-data">{data.charAt(0).toUpperCase() + data.slice(1)}</p>
          <div className="sd-saudacao">
            <h1>{saudacao(agora)}{primeiroNome ? `, ${primeiroNome}` : ''}</h1>
            <button type="button" className="sd-foco-bt" onClick={() => setFoco(true)} title="Atalho: F">Modo foco</button>
          </div>
        </div>
      </div>
      {foco && <ModoFoco itens={focoDoDia(g)} agora={agora} sair={sairDoFoco} aoAbrir={(a) => { setFoco(false); setAlvo(a) }} />}

      <Contadores itens={contadores} ativo={faixa} aoEscolher={escolherFaixa} />

      <div className="sd-grade">
        <div className="sd-atencao"><Atencao /></div>

        <aside className="sd-lateral" aria-label="Agenda">
          <div ref={agendaRef} className="seu-dia-ancora" />
          <Panel title={dia ? nomeDia.charAt(0).toUpperCase() + nomeDia.slice(1) : 'Sua agenda'} labelId="h-agenda">
            {(faixa || dia) && (
              <p className="seu-dia-filtro" role="status">
                Mostrando só: <b>{dia ? 'este dia' : ROTULO_FAIXA[faixa!] ?? faixa}</b>
                <button type="button" className="hv-chip" onClick={() => { setFaixa(null); setDia(null) }} aria-label="Ver a agenda inteira">Ver tudo <span aria-hidden="true">×</span></button>
              </p>
            )}
            {q.isSuccess && total > 0 && !dia && (
              <div className="hv-barra">
                <Filtros rotulo="Tipo" valor={tipo} aoMudar={setTipo} opcoes={[
                  { id: 'todos', rotulo: 'Tudo', qtd: total },
                  ...(['prazo', 'tarefa', 'pericia', 'audiencia'] as const).map((t) => ({ id: t, rotulo: ROTULO[t] + 's', qtd: conta(t) })).filter((o) => o.qtd > 0),
                ]} />
              </div>
            )}
            {q.isLoading && <Carregando painel texto="Carregando…" />}
            {q.isError && <ErrorState onRetry={() => q.refetch()} />}
            {q.isSuccess && total === 0 && <Empty title="Nenhum prazo vencendo hoje. Tudo em dia." />}
            {q.isSuccess && dia && (doDia.length ? <Grupo titulo="Neste dia" itens={doDia} urgente={dia < hoje} agora={agora} aoAbrir={setAlvo} /> : <Empty title="Nada marcado para este dia." />)}
            {q.isSuccess && total > 0 && !dia && (
              <>
                {mostra('atrasados') && <Grupo titulo="Atrasados" itens={filtra(g.atrasados)} urgente agora={agora} aoAbrir={setAlvo} />}
                {mostra('hoje') && <Grupo titulo="Hoje" itens={filtra(g.hoje)} agora={agora} aoAbrir={setAlvo} />}
                {mostra('semana') && <Grupo titulo="Próximos 7 dias" itens={filtra(g.proximos7)} agora={agora} aoAbrir={setAlvo} />}
                {mostra('sem') && <Grupo titulo="Sem data" itens={filtra(g.semPrazo)} agora={agora} aoAbrir={setAlvo} />}
              </>
            )}
          </Panel>
          <MiniCalendario hoje={hoje} comItens={comItens} escolhido={dia} aoEscolher={escolherDia} />
        </aside>

        {gestor && <div className="sd-gestao-faixa"><PainelGestao /></div>}
      </div>
      <DetalheDia alvo={alvo} aoFechar={() => setAlvo(null)} />
    </div>
  )
}
