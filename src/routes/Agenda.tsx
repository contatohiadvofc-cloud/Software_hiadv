import { Link } from '@tanstack/react-router'
import { Carregando } from '../design/components/Carregando'
import { useEffect, useMemo, useState } from 'react'
import { useToast } from '../design/components/Toast'
import { nomeLimpo } from '../data/clientes'
import { useQuery } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { agruparAgenda, diasDoCalendario, filtrarAgenda, pessoasDaAgenda, porDia, refDoCompromisso, rotuloDia, semanaDe, somaDias, tituloMes, tituloSemana, type Compromisso } from '../data/agenda'
import { diaSP, type AlvoDia } from '../data/seuDia'
import { Panel } from '../design/components/Panel'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { Filtros } from '../design/components/Padrao'
import { DetalheDia } from './DetalheDia'
import { NovoNoDia } from './NovoNoDia'
import { Button } from '../design/components/Button'
import { dataBR } from '../data/seuDia'
import { marcaDoDia, type MarcaDia } from '../data/feriados'

type Tipo = Compromisso['tipo']
type Visao = 'mes' | 'semana' | 'lista'

const COR: Record<Tipo, string> = { pericia: 'var(--t-pericia)', audiencia: 'var(--t-audiencia)', prazo: 'var(--t-prazo)' }
const ROTULO: Record<Tipo, string> = { pericia: 'Perícia', audiencia: 'Audiência', prazo: 'Prazo' }
const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const SEMANA_CURTA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const SEMANA_LONGA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

type Marca = (dia: string) => MarcaDia
/** "Natal", "Recesso" ou "Natal · recesso"; vazio quando o dia é normal. */
function textoMarca(m: MarcaDia): string {
  return m.feriado ? (m.recesso ? `${m.feriado} · recesso` : m.feriado) : m.recesso ? 'Recesso forense' : ''
}

function nomeDe(c: Compromisso) {
  return c.cliente ? `${c.titulo} · ${nomeLimpo(c.cliente)}` : c.titulo
}

/** Prazo de tarefa sem horário: diz se o dia é o do interno ou o do fatal. */
function horaDe(c: Compromisso) {
  return c.hora || (c.marco === 'interno' ? 'Interno' : c.marco === 'fatal' ? 'Fatal' : 'Prazo')
}

function alvoDe(c: Compromisso): AlvoDia {
  return {
    origem: c.tipo === 'prazo' ? 'tarefa' : c.tipo, refId: refDoCompromisso(c.id), titulo: nomeDe(c), sub: c.local, dia: c.dia, hora: c.hora || null,
    quem: c.quem, tipoRotulo: c.marco === 'interno' ? 'Prazo interno' : c.marco === 'fatal' ? 'Prazo fatal' : ROTULO[c.tipo], clienteId: c.clienteId,
  }
}

function Item({ c, aoAbrir }: { c: Compromisso; aoAbrir: (c: Compromisso) => void }) {
  return (
    <li>
      <button type="button" className="hv-row agenda-item hv-row-botao" data-feito={c.feito || undefined} onClick={() => aoAbrir(c)}>
        <span className="agenda-hora">{horaDe(c)}</span>
        <span className="texto">
          <span className="titulo"><span className="hv-dot" style={{ background: COR[c.tipo] }} aria-hidden="true" /> {nomeDe(c)}</span>
          {c.local && <span className="sub">{c.local}</span>}
        </span>
        <span className="quem">{c.quem}</span>
      </button>
    </li>
  )
}

function ListaDoDia({ itens, aoAbrir, vazio }: { itens: Compromisso[]; aoAbrir: (c: Compromisso) => void; vazio: string }) {
  if (!itens.length) return <p className="muted agenda-vazio">{vazio}</p>
  return <ul className="seu-dia-lista">{itens.map((c) => <Item key={c.id} c={c} aoAbrir={aoAbrir} />)}</ul>
}

/** Mês inteiro: no computador cada dia mostra os primeiros compromissos; no celular, pontos. Tocar num dia mostra a lista dele embaixo. */
function Mes({ ano, mes, hoje, mapa, escolhido, aoEscolher, aoAbrir, aoNovo, marca }: {
  ano: number; mes: number; hoje: string; mapa: Map<string, Compromisso[]>; escolhido: string; aoEscolher: (d: string) => void; aoAbrir: (c: Compromisso) => void; aoNovo: (d: string) => void; marca: Marca
}) {
  const dias = useMemo(() => diasDoCalendario(ano, mes), [ano, mes])
  const doDia = mapa.get(escolhido) ?? []
  return (
    <>
      <div className="ag-mes" role="grid" aria-label={tituloMes(ano, mes)}>
        {SEMANA.map((s, i) => <span key={i} className="ag-sem" role="columnheader" aria-label={SEMANA_LONGA[i]}><span className="ag-sem-curta">{s}</span><span className="ag-sem-longa">{SEMANA_CURTA[i]}</span></span>)}
        {dias.map((d) => {
          const itens = mapa.get(d.iso) ?? []
          const tipos = [...new Set(itens.map((c) => c.tipo))]
          const m = marca(d.iso)
          return (
            <button key={d.iso} type="button" role="gridcell" className="ag-dia" data-fora={!d.doMes || undefined} data-hoje={d.iso === hoje || undefined}
              data-feriado={m.feriado ? true : undefined} data-recesso={m.recesso || undefined} title={textoMarca(m) || undefined}
              aria-selected={escolhido === d.iso} aria-label={`${d.dia}${m.feriado ? `, ${m.feriado}` : ''}${itens.length ? `, ${itens.length} ${itens.length === 1 ? 'compromisso' : 'compromissos'}` : ''}`}
              onClick={() => aoEscolher(d.iso)} onDoubleClick={() => aoNovo(d.iso)}>
              <span className="ag-num num">{d.dia}</span>
              {m.feriado && <span className="ag-feriado" aria-hidden="true">{m.feriado}</span>}
              {itens.length > 0 && <span className="ag-pontos" aria-hidden="true">{tipos.map((t) => <span key={t} className="hv-dot" style={{ background: COR[t] }} />)}</span>}
              <span className="ag-chips" aria-hidden="true">
                {itens.slice(0, 3).map((c) => (
                  <span key={c.id} className="ag-chip" data-feito={c.feito || undefined} style={{ ['--cor' as string]: COR[c.tipo] }}>
                    {c.hora && <b className="num">{c.hora}</b>}{c.marco === 'interno' && <b>Interno</b>} {c.titulo}
                  </span>
                ))}
                {itens.length > 3 && <span className="ag-mais">+{itens.length - 3}</span>}
              </span>
            </button>
          )
        })}
      </div>
      <div className="ag-dia-cabeca">
        <h3 className="hv-group-title" data-hoje={escolhido === hoje ? 'true' : undefined}><span>{rotuloDia(escolhido, hoje)}{textoMarca(marca(escolhido)) && <small className="ag-marca"> · {textoMarca(marca(escolhido))}</small>}</span><span>{doDia.length}</span></h3>
        <Button size="sm" onClick={() => aoNovo(escolhido)}>+ Novo em {dataBR(escolhido).slice(0, 5)}</Button>
      </div>
      <ListaDoDia itens={doDia} aoAbrir={aoAbrir} vazio="Nada marcado neste dia." />
    </>
  )
}

/** Semana: sete colunas no computador; no celular, um dia embaixo do outro. */
function Semana({ dias, hoje, mapa, aoAbrir, aoNovo, marca }: { dias: string[]; hoje: string; mapa: Map<string, Compromisso[]>; aoAbrir: (c: Compromisso) => void; aoNovo: (d: string) => void; marca: Marca }) {
  return (
    <div className="ag-semana">
      {dias.map((d, i) => {
        const itens = mapa.get(d) ?? []
        const m = textoMarca(marca(d))
        return (
          <section key={d} className="ag-col" data-hoje={d === hoje || undefined} data-feriado={marca(d).feriado ? true : undefined} aria-label={rotuloDia(d, hoje)}>
            <div className="ag-col-cabeca">
              <h3 className="ag-col-topo"><span>{SEMANA_CURTA[i]}</span> <b className="num">{Number(d.slice(8))}</b>{m && <small className="ag-marca">{m}</small>}</h3>
              <button type="button" className="ag-novo" aria-label={`Novo em ${dataBR(d)}`} onClick={() => aoNovo(d)}>+</button>
            </div>
            {itens.length ? (
              <ul className="ag-col-lista">
                {itens.map((c) => (
                  <li key={c.id}>
                    <button type="button" className="ag-evento" data-feito={c.feito || undefined} style={{ ['--cor' as string]: COR[c.tipo] }} onClick={() => aoAbrir(c)}>
                      <span className="ag-evento-hora num">{horaDe(c)}</span>
                      <span className="ag-evento-titulo">{nomeDe(c)}</span>
                      {c.local && <span className="ag-evento-sub">{c.local}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="ag-col-vazio">Livre</p>}
          </section>
        )
      })}
    </div>
  )
}

export function Agenda() {
  const api = useApi()
  const { perfil } = useSessao()
  const [tipos, setTipos] = useState<ReadonlySet<Tipo>>(() => new Set<Tipo>(['prazo', 'pericia', 'audiencia']))
  const [pessoa, setPessoa] = useState<string | null>(null)
  const [concluidos, setConcluidos] = useState(true)
  const [visao, setVisao] = useState<Visao>('mes')
  const [aberto, setAberto] = useState<AlvoDia | null>(null)
  const [novo, setNovo] = useState<string | null>(null)
  const q = useQuery({ queryKey: ['agenda', perfil?.escritorioId], queryFn: () => api.agenda(), enabled: !!perfil, refetchInterval: 5 * 60_000 })
  const agora = useMemo(() => new Date(q.dataUpdatedAt || Date.now()), [q.dataUpdatedAt])
  const hoje = diaSP(agora)
  // dia de referência: o escolhido no mês e o que define a semana mostrada
  const [ref, setRef] = useState<string | null>(null)
  const dia = ref ?? hoje
  const ano = Number(dia.slice(0, 4)), mes = Number(dia.slice(5, 7)) - 1

  // Feriados do escritório: opcionais (sem permissão ou sem a função, o calendário mostra só os nacionais).
  const locais = useQuery({ queryKey: ['feriados-locais', perfil?.escritorioId], queryFn: () => api.feriadosLocais(), enabled: !!perfil, staleTime: 30 * 60_000, retry: false })
  const marca = useMemo(() => { const l = locais.data ?? []; return (d: string) => marcaDoDia(d, l) }, [locais.data])
  const pessoas = useMemo(() => pessoasDaAgenda(q.data ?? []), [q.data])
  const eu = (perfil?.email ?? '').toLowerCase()
  const filtrados = useMemo(() => filtrarAgenda(q.data ?? [], { tipos, pessoa, concluidos }), [q.data, tipos, pessoa, concluidos])
  const marcar = (t: Tipo) => setTipos((atual) => {
    const n = new Set(atual)
    if (n.has(t)) { if (n.size > 1) n.delete(t) } else n.add(t)
    return n
  })
  const mapa = useMemo(() => porDia(filtrados), [filtrados])
  const lista = useMemo(() => agruparAgenda(filtrados, agora), [filtrados, agora])
  const semana = useMemo(() => semanaDe(dia), [dia])
  const total = lista.reduce((n, d) => n + d.itens.length, 0)
  const abrir = (c: Compromisso) => setAberto(alvoDe(c))
  // Link de uma perícia, audiência ou prazo (/agenda?abrir=ID): vai ao dia dele e abre o detalhe.
  const toast = useToast()
  const [abrirId, setAbrirId] = useState(() => new URLSearchParams(window.location.search || window.location.hash.split('?')[1] || '').get('abrir'))
  useEffect(() => {
    if (!abrirId || !q.isSuccess) return
    const c = q.data.find((x) => x.id === abrirId)
    setAbrirId(null)
    if (c) { setRef(c.dia); setAberto(alvoDe(c)) }
    else toast('Não encontrei esse compromisso na agenda.', 'danger')
  }, [abrirId, q.isSuccess, q.data, toast])

  function andar(n: number) {
    if (visao === 'semana') { setRef(somaDias(dia, 7 * n)); return }
    const d = new Date(Date.UTC(ano, mes + n, 1))
    setRef(d.toISOString().slice(0, 10))
  }

  const titulo = visao === 'mes' ? tituloMes(ano, mes) : visao === 'semana' ? tituloSemana(semana) : 'Próximos 30 dias'

  return (
    <div className="pagina">
      <div className="pagina-cabeca">
        <div><h1>Agenda</h1><p className="muted">{titulo}</p></div>
        <div className="pagina-acoes">
          <Link to="/agenda/peritos" className="hv-link">Peritos</Link>
          <Filtros rotulo="Forma de ver" valor={visao} aoMudar={setVisao} opcoes={[{ id: 'mes', rotulo: 'Mês' }, { id: 'semana', rotulo: 'Semana' }, { id: 'lista', rotulo: 'Lista' }]} />
        </div>
      </div>
      <div className="hv-barra-solta ag-filtros">
        {/* tipos marcáveis: caixas de marcar (vários ao mesmo tempo), para não parecer escolha única */}
        <div className="ag-tipos" role="group" aria-label="Mostrar">
          {(['prazo', 'pericia', 'audiencia'] as const).map((t) => (
            <label key={t} className="alternar hv-check">
              <input type="checkbox" checked={tipos.has(t)} disabled={tipos.has(t) && tipos.size === 1} onChange={() => marcar(t)} />
              <span className="hv-dot" style={{ background: COR[t] }} aria-hidden="true" /> {t === 'prazo' ? 'Prazos' : t === 'pericia' ? 'Perícias' : 'Audiências'}
            </label>
          ))}
        </div>
        {pessoas.length > 1 && (
          <>
            <label htmlFor="ag-pessoa" className="sr-only">Pessoa</label>
            <select id="ag-pessoa" className="hv-input ag-pessoa" value={pessoa ?? ''} onChange={(e) => setPessoa(e.target.value || null)}>
              <option value="">Todas as pessoas</option>
              {pessoas.some((p) => p.chave === eu) && <option value={eu}>Só os meus</option>}
              {pessoas.filter((p) => p.chave !== eu).map((p) => <option key={p.chave} value={p.chave}>{p.nome}</option>)}
            </select>
          </>
        )}
        <label className="alternar hv-check"><input type="checkbox" checked={concluidos} onChange={(e) => setConcluidos(e.target.checked)} /> Mostrar concluídos</label>
      </div>
      <Panel>
        {q.isLoading && <Carregando painel texto="Carregando…" />}
        {q.isError && <ErrorState onRetry={() => q.refetch()} />}
        {q.isSuccess && visao !== 'lista' && (
          <div className="ag-nav">
            <button type="button" className="sd-cal-seta" aria-label={visao === 'mes' ? 'Mês anterior' : 'Semana anterior'} onClick={() => andar(-1)}>‹</button>
            <button type="button" className="hv-chip" onClick={() => setRef(null)}>Hoje</button>
            <button type="button" className="sd-cal-seta" aria-label={visao === 'mes' ? 'Próximo mês' : 'Próxima semana'} onClick={() => andar(1)}>›</button>
          </div>
        )}
        {q.isSuccess && visao === 'mes' && <Mes ano={ano} mes={mes} hoje={hoje} mapa={mapa} escolhido={dia} aoEscolher={setRef} aoAbrir={abrir} aoNovo={setNovo} marca={marca} />}
        {q.isSuccess && visao === 'semana' && <Semana dias={semana} hoje={hoje} mapa={mapa} aoAbrir={abrir} aoNovo={setNovo} marca={marca} />}
        {q.isSuccess && visao === 'lista' && total === 0 && <Empty title="Nada marcado nos próximos 30 dias.">Prazos, perícias e audiências aparecem aqui sozinhos quando são lançados nos casos ou chegam pelas publicações.</Empty>}
        {q.isSuccess && visao === 'lista' && lista.map((d) => (
          <div key={d.dia}>
            <h3 className="hv-group-title" data-hoje={d.rotulo === 'Hoje' ? 'true' : undefined}><span>{d.rotulo}{textoMarca(marca(d.dia)) && <small className="ag-marca"> · {textoMarca(marca(d.dia))}</small>}</span><span>{d.itens.length}</span></h3>
            <ul className="seu-dia-lista">{d.itens.map((c) => <Item key={c.id} c={c} aoAbrir={abrir} />)}</ul>
          </div>
        ))}
      </Panel>
      <DetalheDia alvo={aberto} aoFechar={() => setAberto(null)} />
      <NovoNoDia dia={novo} aoFechar={() => setNovo(null)} />
    </div>
  )
}
