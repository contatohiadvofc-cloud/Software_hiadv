import { Carregando } from '../design/components/Carregando'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import './trabalho.css'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { aConferir, agruparTarefas, aplicarTipo, datasDoPrazo, filtrarTarefas, nomeDe, tarefasPorDia, validarTarefaCampo, type NovaTarefa, type Pessoa, type Tarefa } from '../data/tarefas'
import { CampoTipoTarefa, useTiposTarefa } from './TipoTarefa'
import { diaSP } from '../data/seuDia'
import { diaSemanaBR, mesBR, semanasDoMes } from '../data/datas'
import { CampoData } from '../design/components/CampoData'
import { usePodeTela } from '../lib/podeTela'
import { DetalheTarefa } from './DetalheTarefa'
import { DICA_MENCAO, TextoComMencao } from '../design/components/TextoComMencao'
import { useMencionar, usePessoasMencao } from '../lib/mencionar'
import { quandoTexto } from '../data/seuDia'
import { Panel } from '../design/components/Panel'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { Button } from '../design/components/Button'
import { Dialog } from '../design/components/Dialog'
import { useToast } from '../design/components/Toast'
import { PrazoDialog } from './Prazo'
import { Filtros, Indicadores } from '../design/components/Padrao'
import { focarAoMontar } from '../lib/foco'

const VAZIA: NovaTarefa = { titulo: '', responsavel: '', prazo: '', detalhe: '' }

function Linha({ t, equipe, urgente, agora, aoConcluir, aoAbrir, podeConcluir, aoConferir }: { t: Tarefa; equipe: Pessoa[]; urgente: boolean; agora: Date; aoConcluir: (t: Tarefa) => void; aoAbrir: (t: Tarefa) => void; podeConcluir: boolean; aoConferir?: (t: Tarefa) => void }) {
  return (
    <li className="hv-row tarefa">
      {podeConcluir ? (
        <button type="button" className="tarefa-check tarefa-check-44" aria-label={`Concluir: ${t.titulo}`} onClick={() => aoConcluir(t)}>
          <span className="tarefa-check-bola"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true"><path d="m5 12 5 5L20 7" /></svg></span>
        </button>
      ) : <span className="tarefa-check-44" aria-hidden="true" />}
      <button type="button" className="texto tarefa-abrir" onClick={() => aoAbrir(t)}>
        <span className="titulo">{t.titulo}{t.prioridade === 'alta' && <span className="tarefa-fatal tarefa-prioridade">Prioridade alta</span>}{t.fatal && <span className="tarefa-fatal">Prazo fatal</span>}{t.fatal && <span className="tarefa-conferido">{t.conferidoPor ? ' · conferido' : ' · a conferir'}</span>}</span>
        {t.fatal && <span className="sub num tarefa-datas">{datasDoPrazo(t)}</span>}
        {t.detalhe && <span className="sub">{t.detalhe}</span>}
      </button>
      <span className="quando" data-urgente={urgente ? 'true' : undefined}>{quandoTexto({ id: t.id, tipo: 'tarefa', titulo: '', sub: '', dia: t.prazo, hora: null, quem: '' }, agora)}</span>
      <span className="quem"><span className="quem-rotulo">Responsável</span>{nomeDe(t.responsavel, equipe)}</span>
      {aoConferir && <Button size="sm" variant="secondary" className="tarefa-conferir" aria-label={`Marcar como conferido: ${t.titulo}`} onClick={() => aoConferir(t)}>Conferir</Button>}
    </li>
  )
}

type VisaoTarefas = 'lista' | 'quadro' | 'calendario'
const A_CONFERIR = 'a-conferir'

/** No calendário, o prazo fatal aparece no dia do interno (marcado "Interno") e no dia do fatal. */
function ItemDoDia({ t, dia, aoAbrir }: { t: Tarefa; dia: string; aoAbrir: (t: Tarefa) => void }) {
  const interno = t.fatal && t.interno === dia && t.prazo !== dia
  return (
    <button type="button" className="tcal-item" data-fatal={(t.fatal && !interno) || undefined} data-interno={interno || undefined} onClick={() => aoAbrir(t)} title={`${t.titulo} · ${datasDoPrazo(t) || 'Prazo'}`}>
      {interno ? <b>Interno · </b> : t.fatal ? <b>Fatal · </b> : null}{t.titulo}
    </button>
  )
}

function Calendario({ tarefas, aoAbrir, hoje }: { tarefas: Tarefa[]; aoAbrir: (t: Tarefa) => void; hoje: string }) {
  const [mes, setMes] = useState(() => ({ ano: Number(hoje.slice(0, 4)), mes: Number(hoje.slice(5, 7)) }))
  const por = useMemo(() => tarefasPorDia(tarefas), [tarefas])
  const semanas = semanasDoMes(mes.ano, mes.mes)
  const passo = (n: number) => setMes((m) => { const d = new Date(Date.UTC(m.ano, m.mes - 1 + n, 1)); return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() + 1 } })
  const doMes = semanas.flat().filter((d) => !d.fora && por.has(d.iso))
  return (
    <div className="tcal">
      <div className="tcal-cabeca">
        <Button size="sm" variant="ghost" onClick={() => passo(-1)} aria-label="Mês anterior">‹</Button>
        <h3 aria-live="polite">{mesBR(mes.ano, mes.mes)}</h3>
        <Button size="sm" variant="ghost" onClick={() => passo(1)} aria-label="Próximo mês">›</Button>
      </div>
      <table className="tcal-grade" aria-label={`Tarefas de ${mesBR(mes.ano, mes.mes)}`}>
        <thead><tr>{['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'].map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
        <tbody>
          {semanas.map((s) => (
            <tr key={s[0].iso}>
              {s.map((d) => {
                const itens = por.get(d.iso) ?? []
                return (
                  <td key={d.iso} data-fora={d.fora || undefined} data-hoje={d.iso === hoje || undefined}>
                    <span className="tcal-n">{Number(d.iso.slice(8))}</span>
                    {itens.slice(0, 3).map((t) => <ItemDoDia key={t.id} t={t} dia={d.iso} aoAbrir={aoAbrir} />)}
                    {itens.length > 3 && <span className="tcal-mais">+{itens.length - 3}</span>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {/* No celular a grade fica pequena: lista dos dias com tarefa logo abaixo. */}
      <ul className="tcal-lista">
        {doMes.length === 0 && <li className="muted">Nenhuma tarefa com prazo neste mês.</li>}
        {doMes.map((d) => (
          <li key={d.iso}>
            <b>{diaSemanaBR(d.iso)}</b>
            {(por.get(d.iso) ?? []).map((t) => <ItemDoDia key={t.id} t={t} dia={d.iso} aoAbrir={aoAbrir} />)}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Tarefas() {
  const api = useApi()
  const { perfil } = useSessao()
  const qc = useQueryClient()
  const toast = useToast()
  const gestor = perfil?.papel === 'master' || !!perfil?.code
  // vindo do buscador geral: ?t=<id> abre a tarefa (olhando a lista de todos) e ?nova=sim abre "Nova tarefa"
  const [vindo] = useState(() => { const p = new URLSearchParams(location.search); return { t: p.get('t')?.replace(/^"|"$/g, '') ?? null, nova: p.get('nova') === 'sim' } })
  const [quem, setQuem] = useState<string>(() => (vindo.t ? 'todas' : 'minhas'))
  const [grupo, setGrupo] = useState<string | null>(null)
  const [novaAberta, setNovaAberta] = useState(vindo.nova)
  const [prazoAberto, setPrazoAberto] = useState(false)
  const [nova, setNova] = useState<NovaTarefa>(() => (vindo.nova ? { ...VAZIA, responsavel: perfil?.email ?? '' } : VAZIA))
  const [erro, setErro] = useState<{ campo: 'titulo' | 'prazo'; mensagem: string } | null>(null)
  const [busca, setBusca] = useState('')
  const [tipoFiltro, setTipoFiltro] = useState('')
  const tipos = useTiposTarefa().data ?? null
  const [visao, setVisao] = useState<VisaoTarefas>('lista')
  const [aberta, setAberta] = useState<Tarefa | null>(null)
  const mencionaveis = usePessoasMencao()
  const mencionar = useMencionar()
  const refTitulo = useRef<HTMLInputElement | null>(null)
  const refTituloFoco = useCallback((el: HTMLInputElement | null) => { refTitulo.current = el; focarAoMontar(el) }, [])
  const refPrazo = useRef<HTMLInputElement>(null)
  const pode = usePodeTela()
  const podeCriar = pode('tarefas', 'criar')
  const podeConcluir = pode('tarefas', 'editar')

  // Link de uma tarefa (/tarefas?abrir=ID): procura em todas as tarefas que a pessoa vê e abre o detalhe.
  const [abrirId, setAbrirId] = useState(() => new URLSearchParams(window.location.search || window.location.hash.split('?')[1] || '').get('abrir'))
  useEffect(() => { if (abrirId) setQuem('todas') }, [abrirId])
  const pessoa = quem === 'minhas' ? perfil?.email ?? null : quem === 'todas' ? null : quem
  const chave = ['tarefas', perfil?.escritorioId, pessoa]
  const equipe = useQuery({ queryKey: ['equipe', perfil?.escritorioId], queryFn: () => api.equipe(), enabled: !!perfil, staleTime: 10 * 60_000 })
  const q = useQuery({ queryKey: chave, queryFn: () => api.tarefas(pessoa), enabled: !!perfil })
  // Fila de conferência: os prazos fatais de toda a equipe que a pessoa vê, seja qual for o filtro "Mostrar tarefas de".
  const daEquipe = useQuery({ queryKey: ['tarefas', perfil?.escritorioId, null], queryFn: () => api.tarefas(null), enabled: !!perfil && pessoa !== null })
  const fila = useMemo(() => aConferir((pessoa === null ? q.data : daEquipe.data) ?? []), [pessoa, q.data, daEquipe.data])
  const [abriuVindo, setAbriuVindo] = useState(false)
  useEffect(() => {
    if (!vindo.t || abriuVindo || !q.data) return
    setAbriuVindo(true)
    const t = q.data.find((x) => x.id === vindo.t)
    if (t) setAberta(t)
  }, [vindo.t, abriuVindo, q.data])
  const agora = useMemo(() => new Date(q.dataUpdatedAt || Date.now()), [q.dataUpdatedAt])
  const filtradas = useMemo(() => filtrarTarefas(q.data ?? [], busca).filter((t) => !tipoFiltro || (tipoFiltro === 'sem' ? !t.tipoId : t.tipoId === tipoFiltro)), [q.data, busca, tipoFiltro])
  const g = useMemo(() => agruparTarefas(filtradas, agora), [filtradas, agora])
  const conferindo = grupo === A_CONFERIR
  const filaFiltrada = useMemo(() => filtrarTarefas(fila, busca).filter((t) => !tipoFiltro || (tipoFiltro === 'sem' ? !t.tipoId : t.tipoId === tipoFiltro)), [fila, busca, tipoFiltro])
  const total = q.data?.length ?? 0
  // ?t=<id>: a menção da Caixa de entrada abre a tarefa direto (mesmo que seja de outra pessoa)
  const [pedida, setPedida] = useState(() => new URLSearchParams(location.search).get('t'))
  const todas = useQuery({ queryKey: ['tarefas', perfil?.escritorioId, null], queryFn: () => api.tarefas(null), enabled: !!perfil && !!pedida })
  useEffect(() => {
    if (!pedida || !todas.isFetched) return
    const t = todas.data?.find((x) => x.id === pedida)
    if (t) setAberta(t)
    else toast('Essa tarefa já foi concluída ou não está mais aberta.', 'neutral')
    setPedida(null)
    history.replaceState(null, '', location.pathname)
  }, [pedida, todas.isFetched]) // eslint-disable-line react-hooks/exhaustive-deps
  const pessoas = equipe.data ?? []
  useEffect(() => {
    if (!abrirId || pessoa !== null || !q.isSuccess) return
    const t = q.data.find((x) => x.id === abrirId)
    setAbrirId(null)
    if (t) setAberta(t)
    else toast('Não encontrei essa tarefa. Ela pode ter sido concluída ou excluída.', 'danger')
  }, [abrirId, pessoa, q.isSuccess, q.data, toast])

  const atualizarListas = () => { qc.invalidateQueries({ queryKey: ['tarefas'] }); qc.invalidateQueries({ queryKey: ['seu-dia'] }) }

  const mudar = useMutation({
    mutationFn: (v: { id: string; status: 'feita' | 'aberta' }) => api.mudarTarefa(v.id, v.status),
    onMutate: async (v) => {
      if (v.status !== 'feita') return {}
      await qc.cancelQueries({ queryKey: chave })
      const antes = qc.getQueryData<Tarefa[]>(chave)
      if (antes) qc.setQueryData<Tarefa[]>(chave, antes.filter((t) => t.id !== v.id))
      return { antes }
    },
    onError: (e, _v, ctx) => {
      if (ctx?.antes) qc.setQueryData(chave, ctx.antes)
      toast(`Não foi possível atualizar: ${(e as Error).message}`, 'danger')
    },
    onSettled: atualizarListas,
  })

  const conferir = useMutation({
    mutationFn: (v: { id: string; desfazer: boolean }) => api.conferirPrazo(v.id, v.desfazer),
    onError: (e) => toast(`Não foi possível registrar: ${(e as Error).message}`, 'danger'),
    onSettled: () => { atualizarListas(); qc.invalidateQueries({ queryKey: ['atencao'] }) },
  })
  function conferirPrazo(t: Tarefa) {
    conferir.mutate({ id: t.id, desfazer: false }, {
      onSuccess: () => toast('Prazo conferido.', 'neutral', { rotulo: 'Desfazer', fazer: () => conferir.mutate({ id: t.id, desfazer: true }) }),
    })
  }

  function concluir(t: Tarefa) {
    mudar.mutate({ id: t.id, status: 'feita' }, {
      onSuccess: () => toast('Tarefa concluída.', 'neutral', { rotulo: 'Desfazer', fazer: () => mudar.mutate({ id: t.id, status: 'aberta' }) }),
    })
  }

  const criar = useMutation({
    mutationFn: (n: NovaTarefa) => api.criarTarefa(n),
    onSuccess: (r, n) => {
      toast('Tarefa criada.'); setNovaAberta(false); setNova(VAZIA); atualizarListas()
      if (r?.id) void mencionar({ origem: 'tarefa', origemId: r.id, titulo: n.titulo.trim(), texto: n.detalhe, antes: '' })
    },
    onError: (e) => setErro({ campo: 'titulo', mensagem: (e as Error).message }),
  })

  function enviar(e: FormEvent) {
    e.preventDefault()
    const m = validarTarefaCampo(nova)
    setErro(m)
    if (m) (m.campo === 'prazo' ? refPrazo : refTitulo).current?.focus()
    else criar.mutate(nova)
  }

  function abrirNova() {
    setNova({ ...VAZIA, responsavel: perfil?.email ?? '' }); setErro(null); setNovaAberta(true)
  }

  const grupos: Array<[string, Tarefa[], boolean]> = [
    ['Atrasadas', g.atrasadas, true], ['Hoje', g.hoje, false], ['Próximos 7 dias', g.semana, false], ['Mais adiante', g.depois, false], ['Sem data', g.semData, false],
  ]

  return (
    <div className="pagina">
      <div className="pagina-cabeca">
        <div>
          <h1>Tarefas</h1>
          {q.isSuccess && <p className="muted">{total} {total === 1 ? 'aberta' : 'abertas'}{quem === 'minhas' ? ', só as suas' : quem === 'todas' ? (gestor ? ', de toda a equipe' : ', suas e da equipe') : `, de ${pessoas.find((p) => p.email === quem)?.nome.split(' ')[0] ?? 'outra pessoa'}`}</p>}
        </div>
        <div className="pagina-acoes">
          <Button variant="secondary" onClick={() => setPrazoAberto(true)}>Calcular prazo</Button>
          {podeCriar && <Button onClick={abrirNova}>Nova tarefa</Button>}
        </div>
      </div>

      {q.isSuccess && (total > 0 || fila.length > 0) && (
        <Indicadores rotulo="Tarefas por prazo" ativo={grupo} aoEscolher={setGrupo} itens={[
          { id: 'Atrasadas', rotulo: 'Atrasadas', valor: g.atrasadas.length, tom: g.atrasadas.length ? 'risco' : undefined },
          { id: 'Hoje', rotulo: 'Para hoje', valor: g.hoje.length, tom: g.hoje.length ? 'atencao' : undefined },
          { id: 'Próximos 7 dias', rotulo: 'Próximos 7 dias', valor: g.semana.length },
          { id: 'Sem data', rotulo: 'Sem data', valor: g.semData.length },
          { id: A_CONFERIR, rotulo: 'Fatais a conferir', valor: fila.length, tom: fila.length ? 'atencao' : undefined },
        ]} />
      )}
      <Panel>
        <div className="hv-barra">
          <Filtros listaNoCelular rotulo="Mostrar tarefas de" valor={quem} aoMudar={setQuem} opcoes={[
            { id: 'minhas', rotulo: 'Minhas' }, { id: 'todas', rotulo: gestor ? 'Toda a equipe' : 'Minhas e da equipe' },
            ...(gestor ? pessoas.filter((p) => p.email !== perfil?.email).map((p) => ({ id: p.email, rotulo: p.nome.split(' ')[0] })) : []),
          ]} />
          {grupo && <Button size="sm" variant="ghost" onClick={() => setGrupo(null)}>Mostrar todos os prazos</Button>}
        </div>
        <div className="hv-barra tarefas-barra">
          <label className="sr-only" htmlFor="t-busca">Buscar tarefa</label>
          <input id="t-busca" type="search" className="hv-input tarefas-busca" placeholder="Buscar por título, cliente ou detalhe" value={busca} onChange={(e) => setBusca(e.target.value)} />
          {tipos && tipos.length > 0 && (
            <>
              <label className="sr-only" htmlFor="t-tipo">Tipo de tarefa</label>
              <select id="t-tipo" className="hv-input tarefas-tipo" value={tipoFiltro} onChange={(e) => setTipoFiltro(e.target.value)}>
                <option value="">Todos os tipos</option>
                {tipos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                <option value="sem">Sem tipo</option>
              </select>
            </>
          )}
          <Filtros rotulo="Forma de ver" valor={visao} aoMudar={setVisao} opcoes={[{ id: 'lista', rotulo: 'Lista' }, { id: 'quadro', rotulo: 'Quadro' }, { id: 'calendario', rotulo: 'Calendário' }]} />
        </div>
        {q.isLoading && <Carregando painel texto="Carregando…" />}
        {q.isError && <ErrorState onRetry={() => q.refetch()} />}
        {conferindo && q.isSuccess && (
          filaFiltrada.length === 0
            ? <Empty title="Nenhum prazo fatal a conferir.">Tudo conferido.</Empty>
            : <div>
                <h3 className="hv-group-title"><span>Prazos fatais a conferir</span><span>{filaFiltrada.length}</span></h3>
                <p className="hv-hint tarefas-conferir-dica">De toda a equipe, seja qual for o filtro acima.</p>
                <ul className="seu-dia-lista">{filaFiltrada.map((t) => <Linha key={t.id} t={t} equipe={pessoas} urgente={!!t.prazo && t.prazo <= diaSP(agora)} agora={agora} aoConcluir={concluir} aoAbrir={setAberta} podeConcluir={false} aoConferir={podeConcluir ? conferirPrazo : undefined} />)}</ul>
              </div>
        )}
        {!conferindo && q.isSuccess && total === 0 && <Empty title="Nenhuma tarefa aberta aqui." action={podeCriar ? <Button onClick={abrirNova}>Nova tarefa</Button> : undefined}>Tudo em dia.</Empty>}
        {!conferindo && q.isSuccess && total > 0 && filtradas.length === 0 && <Empty title="Nenhuma tarefa encontrada.">Tente outra palavra.</Empty>}
        {!conferindo && q.isSuccess && filtradas.length > 0 && visao === 'lista' && grupos.filter(([titulo]) => !grupo || grupo === titulo).map(([titulo, itens, urgente]) => itens.length > 0 && (
          <div key={titulo}>
            <h3 className="hv-group-title"><span>{titulo}</span><span>{itens.length}</span></h3>
            <ul className="seu-dia-lista">{itens.map((t) => <Linha key={t.id} t={t} equipe={pessoas} urgente={urgente} agora={agora} aoConcluir={concluir} aoAbrir={setAberta} podeConcluir={podeConcluir} />)}</ul>
          </div>
        ))}
        {!conferindo && q.isSuccess && filtradas.length > 0 && visao === 'quadro' && (
          <div className="quadro tarefas-quadro" role="region" aria-label="Tarefas por prazo">
            {grupos.filter(([titulo]) => !grupo || grupo === titulo).map(([titulo, itens, urgente]) => (
              <section key={titulo} className="coluna coluna-tarefas" aria-label={`${titulo}: ${itens.length}`}>
                <h2 className="coluna-titulo"><span>{titulo}</span><span className="coluna-n">{itens.length}</span></h2>
                <ul className="coluna-lista">
                  {itens.map((t) => (
                    <li key={t.id} className="cartao">
                      <button type="button" className="cartao-nome" onClick={() => setAberta(t)}>{t.titulo}</button>
                      {t.detalhe && <span className="cartao-sub">{t.detalhe}</span>}
                      <span className="cartao-meta"><span data-parado={urgente ? 'true' : undefined}>{quandoTexto({ id: t.id, tipo: 'tarefa', titulo: '', sub: '', dia: t.prazo, hora: null, quem: '' }, agora)}</span><span>{nomeDe(t.responsavel, pessoas)}</span>{t.fatal && <span className="tarefa-fatal num">{datasDoPrazo(t)}</span>}</span>
                    </li>
                  ))}
                </ul>
                {itens.length === 0 && <p className="coluna-vazia">Nada aqui.</p>}
              </section>
            ))}
          </div>
        )}
        {!conferindo && q.isSuccess && filtradas.length > 0 && visao === 'calendario' && <Calendario tarefas={filtradas} aoAbrir={setAberta} hoje={diaSP(agora)} />}
      </Panel>

      <DetalheTarefa tarefa={aberta} equipe={pessoas} aoFechar={() => setAberta(null)} />
      <PrazoDialog aberto={prazoAberto} aoFechar={() => setPrazoAberto(false)} />
      <Dialog open={novaAberta && podeCriar} onOpenChange={setNovaAberta} title="Nova tarefa">
        <form className="hv-dialog-body catalogo-pilha" onSubmit={enviar} noValidate>
          <CampoTipoTarefa id="nt-tipo" valor={nova.tipoId ?? null} aoEscolher={(t) => { setNova({ ...aplicarTipo(nova, t, tipos?.find((x) => x.id === nova.tipoId) ?? null), tipoId: t?.id ?? null }); setErro(null) }} />
          <div className="hv-field">
            <label htmlFor="nt-titulo">O que precisa ser feito</label>
            <input ref={refTituloFoco} id="nt-titulo" className="hv-input" value={nova.titulo} maxLength={200}
              aria-invalid={erro?.campo === 'titulo' || undefined} aria-describedby={erro?.campo === 'titulo' ? 'nt-erro-t' : undefined}
              onChange={(e) => { setNova({ ...nova, titulo: e.target.value }); if (erro?.campo === 'titulo') setErro(null) }} />
            {erro?.campo === 'titulo' && <p id="nt-erro-t" className="hv-error" role="alert">{erro.mensagem}</p>}
          </div>
          <div className="ficha-campos">
            <div className="hv-field">
              <label htmlFor="nt-resp">Responsável</label>
              <select id="nt-resp" className="hv-input" value={nova.responsavel} onChange={(e) => setNova({ ...nova, responsavel: e.target.value })}>
                <option value="">Equipe (sem responsável)</option>
                {pessoas.map((p) => <option key={p.email} value={p.email}>{p.nome}</option>)}
              </select>
            </div>
            <div className="hv-field">
              <label htmlFor="nt-prazo">Prazo</label>
              <CampoData ref={refPrazo} id="nt-prazo" valor={nova.prazo} aoMudar={(v) => { setNova({ ...nova, prazo: v }); if (erro?.campo === 'prazo') setErro(null) }} invalido={erro?.campo === 'prazo'} descritoPor={erro?.campo === 'prazo' ? 'nt-erro-p' : undefined} />
              {erro?.campo === 'prazo' && <p id="nt-erro-p" className="hv-error" role="alert">{erro.mensagem}</p>}
            </div>
          </div>
          <div className="hv-field">
            <label htmlFor="nt-detalhe">Detalhe e anotações</label>
            <TextoComMencao id="nt-detalhe" className="hv-input textarea" rows={4} maxLength={2000} valor={nova.detalhe} aoMudar={(v) => setNova((x) => ({ ...x, detalhe: v }))} pessoas={mencionaveis} eu={perfil?.email} aria-describedby="nt-detalhe-dica" />
            <p id="nt-detalhe-dica" className="hv-hint">{DICA_MENCAO}</p>
          </div>
          <div className="catalogo-linha">
            <Button type="submit" disabled={criar.isPending}>{criar.isPending ? 'Criando…' : 'Criar tarefa'}</Button>
            <Button variant="ghost" onClick={() => setNovaAberta(false)}>Cancelar</Button>
          </div>
        </form>
      </Dialog>
    </div>
  )
}
