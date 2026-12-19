import { Carregando } from '../design/components/Carregando'
import { Copiar } from '../design/components/Copiar'
import './trabalho.css'
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { nomeLimpo } from '../data/clientes'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { cnjTela, contarATriar, DECISAO_COM_TAREFA, dataTela, MOTIVOS_DESCARTE, porDia, prazoNoTexto, proximaATriar, resumoDaPublicacao, ROTULO_DECISAO, situacaoDe, teorDaPublicacao, trechoDoPrazo, type Decisao, type DecisaoPublicacao, type Publicacao } from '../data/publicacoes'
import { diaSP } from '../data/seuDia'
import { Panel } from '../design/components/Panel'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { Filtros, Indicadores } from '../design/components/Padrao'
import { Button } from '../design/components/Button'
import { Dialog } from '../design/components/Dialog'
import { useToast } from '../design/components/Toast'
import { quandoConferido } from './ConferenciaPrazo'
import { PrazoDialog, type PrazoInicial } from './Prazo'
import { AssistenteIA } from './AssistenteIA'
import { TriagemPublicacaoDialog } from './TriagemPublicacao'
import { useRecursos } from '../data/consultas'

const PERIODOS = [{ dias: 7, nome: '7 dias' }, { dias: 30, nome: '30 dias' }, { dias: 90, nome: '90 dias' }]

function rotuloDia(dia: string, hoje: string) {
  const ontem = new Date(Date.parse(hoje + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10)
  if (dia === hoje) return 'Hoje'
  if (dia === ontem) return 'Ontem'
  return dataTela(dia)
}

/** Texto com o prazo grifado (ex.: "prazo comum de 5 (cinco) dias úteis"). */
function ComPrazo({ texto }: { texto: string }) {
  const t = trechoDoPrazo(texto)
  if (!t) return <>{texto}</>
  return <>{texto.slice(0, t[0])}<mark className="pub-prazo">{texto.slice(t[0], t[1])}</mark>{texto.slice(t[1])}</>
}

type Decidir = (p: Publicacao, decisao: Decisao | null, motivo?: string) => void

/** Os quatro desfechos e o descarte com motivo. */
function BarraDecisao({ p, aoDecidir, ocupado }: { p: Publicacao; aoDecidir: Decidir; ocupado?: boolean }) {
  const [descartando, setDescartando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [outro, setOutro] = useState('')
  if (descartando) {
    const final = motivo === 'outro' ? outro.trim() : motivo
    return (
      <div className="pub-descarte" role="group" aria-label="Motivo do descarte">
        <label className="pub-descarte-campo">
          <span>Motivo do descarte</span>
          <select value={motivo} onChange={(e) => setMotivo(e.target.value)}>
            <option value="">Escolha…</option>
            {MOTIVOS_DESCARTE.map((m) => <option key={m} value={m}>{m}</option>)}
            <option value="outro">Outro motivo</option>
          </select>
        </label>
        {motivo === 'outro' && <input className="pub-descarte-outro" aria-label="Outro motivo" maxLength={200} value={outro} onChange={(e) => setOutro(e.target.value)} placeholder="Qual?" />}
        <Button size="sm" variant="secondary" disabled={!final || ocupado} onClick={() => aoDecidir(p, 'descartar', final)}>Descartar</Button>
        <Button size="sm" variant="ghost" onClick={() => setDescartando(false)}>Voltar</Button>
      </div>
    )
  }
  return (
    <div className="pub-decisao" role="group" aria-label={`Decisão sobre ${p.titulo}`}>
      <Button size="sm" disabled={ocupado} onClick={() => aoDecidir(p, 'cumprir')}>Cumprir</Button>
      <Button size="sm" variant="secondary" disabled={ocupado} onClick={() => aoDecidir(p, 'recorrer')}>Recorrer</Button>
      <Button size="sm" variant="secondary" disabled={ocupado} onClick={() => aoDecidir(p, 'nao_recorrer')}>Não recorrer</Button>
      <Button size="sm" variant="secondary" disabled={ocupado} onClick={() => aoDecidir(p, 'ciencia')}>Apenas ciência</Button>
      <Button size="sm" variant="ghost" disabled={ocupado} onClick={() => setDescartando(true)}>Descartar…</Button>
    </div>
  )
}

function SeloDecisao({ d, aoDesfazer }: { d: DecisaoPublicacao; aoDesfazer?: () => void }) {
  return (
    <p className="pub-decidida">
      <span className="pub-selo" data-decisao={d.decisao}>{ROTULO_DECISAO[d.decisao]}</span>
      <span className="muted">{d.motivo ? `${d.motivo} · ` : ''}{d.porNome} · {quandoConferido(d.em)}</span>
      {aoDesfazer && <Button size="sm" variant="ghost" onClick={aoDesfazer}>Desfazer</Button>}
    </p>
  )
}

function Item({ p, aoPrazo, aoResumir, triagem }: { p: Publicacao; aoPrazo: (p: Publicacao) => void; aoResumir?: (p: Publicacao) => void
  triagem?: { decisao?: DecisaoPublicacao; aoDecidir: Decidir; ocupado: boolean } }) {
  const [aberto, setAberto] = useState(false)
  const teor = teorDaPublicacao(p.texto)
  const resumo = p.publicacao ? resumoDaPublicacao(p.texto) : ''
  const longo = teor.length > 220
  // o resumo já repete o começo do teor: mostra o texto só quando acrescenta algo
  const limpo = (t: string) => t.replace(/\s+/g, ' ').replace(/…$/, '').trim()
  const repete = !!resumo && limpo(teor).startsWith(limpo(resumo).slice(0, 80)) && limpo(teor).length <= limpo(resumo).length + 20
  const situacao = triagem ? situacaoDe(p, triagem.decisao) : null
  return (
    <li className="pub-item" data-tipo={p.publicacao ? 'publicacao' : 'andamento'} data-situacao={situacao ?? undefined}>
      <div className="pub-cabeca">
        <span className="pub-tipo">{p.publicacao ? 'Publicação' : 'Andamento'}</span>
        <strong className="pub-titulo">{p.titulo}</strong>
        {situacao === 'triar' && <span className="pub-selo" data-decisao="triar">A triar</span>}
      </div>
      <p className="pub-meta">
        {p.clienteId ? <Link to="/clientes/$id" params={{ id: p.clienteId }}>{nomeLimpo(p.cliente)}</Link> : <span>Processo sem cliente vinculado</span>}
        {p.numeroCnj && <span className="pub-cnj"><Link to="/processos/$id" params={{ id: p.processoId }} aria-label={`Abrir o processo ${cnjTela(p.numeroCnj)}`}>{cnjTela(p.numeroCnj)}</Link><Copiar texto={cnjTela(p.numeroCnj)} rotulo="número do processo" /></span>}
      </p>
      {resumo && <p className="pub-resumo"><strong>O que pede:</strong> {repete ? <ComPrazo texto={teor} /> : resumo}</p>}
      {teor && !repete && (
        <p className="pub-texto"><ComPrazo texto={longo && !aberto ? `${teor.slice(0, 220).trimEnd()}…` : teor} />
          {longo && <button type="button" className="pub-mais" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>{aberto ? 'Mostrar menos' : 'Ler tudo'}</button>}
        </p>
      )}
      {triagem?.decisao && <SeloDecisao d={triagem.decisao} aoDesfazer={() => triagem.aoDecidir(p, null)} />}
      {situacao === 'triar' && <BarraDecisao p={p} aoDecidir={triagem!.aoDecidir} ocupado={triagem!.ocupado} />}
      <div className="pub-acoes">
        {p.tarefa
          ? <Link to="/tarefas" className="pub-tarefa" data-feita={p.tarefa.feita ? 'true' : undefined}>
              {p.tarefa.feita ? 'Tarefa concluída' : p.tarefa.prazo ? `Virou tarefa · prazo ${dataTela(p.tarefa.prazo)}` : 'Virou tarefa'}
            </Link>
          : p.publicacao && !triagem && <Button size="sm" variant="secondary" onClick={() => aoPrazo(p)}>Calcular prazo e criar tarefa</Button>}
        {p.publicacao && !p.tarefa && triagem?.decisao && DECISAO_COM_TAREFA.includes(triagem.decisao.decisao) && <Button size="sm" variant="secondary" onClick={() => aoPrazo(p)}>Calcular prazo e criar tarefa</Button>}
        {aoResumir && p.texto && <Button size="sm" variant="ghost" onClick={() => aoResumir(p)}>Resumir com IA</Button>}
      </div>
    </li>
  )
}

/** "Triar em sequência": uma publicação por vez; cada decisão grava e abre a próxima. */
function FilaTriagem({ p, aoFechar, aoDecidir, aoPular, ocupado, restantes }: { p: Publicacao | null; aoFechar: () => void; aoDecidir: Decidir; aoPular: () => void; ocupado: boolean; restantes: number }) {
  const teor = p ? teorDaPublicacao(p.texto) : ''
  const resumo = p ? resumoDaPublicacao(p.texto) : ''
  return (
    <Dialog open={!!p} onOpenChange={(o) => { if (!o) aoFechar() }} title={`Triar publicações · ${restantes} ${restantes === 1 ? 'restante' : 'restantes'}`} variant="cheia">
      {p && (
        <div className="hv-dialog-body fila-triagem">
          <p className="fila-cabeca"><span className="pub-tipo">{dataTela(p.quando.slice(0, 10))}</span> <strong>{p.titulo}</strong></p>
          <p className="pub-meta"><span>{p.cliente ? nomeLimpo(p.cliente) : 'Processo sem cliente vinculado'}</span>{p.numeroCnj && <span className="pub-cnj">{cnjTela(p.numeroCnj)}<Copiar texto={cnjTela(p.numeroCnj)} rotulo="número do processo" /></span>}</p>
          {resumo && <p className="pub-resumo"><strong>O que pede:</strong> {resumo}</p>}
          {teor && <p className="fila-texto"><ComPrazo texto={teor} /></p>}
          <BarraDecisao key={p.id} p={p} aoDecidir={aoDecidir} ocupado={ocupado} />
          <div className="fila-rodape"><Button variant="ghost" onClick={aoPular}>Pular para a próxima</Button></div>
        </div>
      )}
    </Dialog>
  )
}

type Ver = 'triar' | 'decididas' | 'todas'

/** Publicações do DJEN e andamentos dos tribunais dos processos do escritório (captura automática pelas OABs), com a fila de triagem. */
export function Publicacoes() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const [dias, setDias] = useState(30)
  const [so, setSo] = useState(true)
  const [ver, setVer] = useState<Ver>('triar')
  const [prazo, setPrazo] = useState<PrazoInicial | null>(null)
  const [resumir, setResumir] = useState<Publicacao | null>(null)
  const [fila, setFila] = useState<number | null>(null)
  const [voltarFila, setVoltarFila] = useState<number | null>(null)
  const [pulados, setPulados] = useState<Set<number>>(new Set())
  const [emTexto, setEmTexto] = useState(false)
  const recursos = useRecursos()
  const q = useQuery({ queryKey: ['publicacoes', perfil?.escritorioId, dias, so], queryFn: () => api.publicacoes(dias, so), enabled: !!perfil })
  const dec = useQuery({ queryKey: ['publicacoes-decisoes', perfil?.escritorioId, dias], queryFn: () => api.decisoesPublicacoes(dias), enabled: !!perfil, retry: false })
  const oabs = useQuery({ queryKey: ['oabs', perfil?.escritorioId], queryFn: () => api.oabs(), enabled: !!perfil, staleTime: 10 * 60_000 })
  const hoje = diaSP(new Date())
  const lista = q.data ?? []
  // Sem o script hiadv76 no banco a consulta falha: a tela volta a ser a lista simples, sem fila.
  const comTriagem = dec.isSuccess
  const decisoes = new Map((dec.data ?? []).map((d) => [d.id, d] as const))
  const aTriar = comTriagem ? contarATriar(lista, decisoes) : 0
  const visiveis = !comTriagem || ver === 'todas' ? lista
    : lista.filter((p) => { const s = situacaoDe(p, decisoes.get(p.id)); return ver === 'triar' ? s === 'triar' : s === 'decidida' })
  const grupos = porDia(visiveis)
  const semTarefa = lista.filter((p) => p.publicacao && !p.tarefa).length
  const gestor = perfil?.papel === 'master' || !!perfil?.code
  const atual = fila == null ? null : lista.find((p) => p.id === fila) ?? null

  function abrirPrazo(p: Publicacao, prefixo = '') {
    setPrazo({ inicio: diaSP(new Date(p.quando)), dias: prazoNoTexto(p.texto), disponibilizacao: true, titulo: `${prefixo}${p.titulo}${p.cliente ? ` · ${nomeLimpo(p.cliente)}` : ''}`.slice(0, 160), detalhe: `${resumoDaPublicacao(p.texto)}\n\n${teorDaPublicacao(p.texto)}`.slice(0, 900), processoId: p.processoId })
  }
  const decidir = useMutation({
    mutationFn: ({ p, decisao, motivo }: { p: Publicacao; decisao: Decisao | null; motivo?: string }) => api.decidirPublicacao(p.id, decisao, motivo),
    onSuccess: (_r, { p, decisao }) => {
      void qc.invalidateQueries({ queryKey: ['publicacoes-decisoes'] })
      const naFila = fila === p.id
      const proxima = naFila ? proximaATriar(lista, new Map([...decisoes, [p.id, { id: p.id, decisao: decisao ?? 'ciencia', motivo: null, porEmail: '', porNome: '', em: '' }]]), p.id, pulados) : null
      if (decisao && DECISAO_COM_TAREFA.includes(decisao) && !p.tarefa) {
        // cumprir e recorrer seguem para a calculadora; a fila continua quando ela fechar
        if (naFila) { setFila(null); setVoltarFila(proxima?.id ?? -1) }
        abrirPrazo(p, decisao === 'recorrer' ? 'Recorrer: ' : '')
        return
      }
      if (naFila) {
        setFila(proxima?.id ?? null)
        if (!proxima) toast('Fila zerada. Tudo decidido.')
      } else if (decisao) {
        toast(`Decisão registrada: ${ROTULO_DECISAO[decisao].toLowerCase()}.`, 'neutral', { rotulo: 'Desfazer', fazer: () => decidir.mutate({ p, decisao: null }) })
      } else toast('Decisão desfeita.')
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const aoDecidir: Decidir = (p, decisao, motivo) => decidir.mutate({ p, decisao, motivo })
  function abrirFila() {
    setPulados(new Set())
    setFila(proximaATriar(lista, decisoes, null)?.id ?? null)
  }
  function pular() {
    if (fila == null) return
    const novos = new Set(pulados).add(fila)
    setPulados(novos)
    const prox = proximaATriar(lista, decisoes, fila, novos)
    setFila(prox?.id ?? null)
    if (!prox) toast('Fim da fila. As que você pulou continuam em "A triar".')
  }
  function fecharPrazo() {
    setPrazo(null)
    if (voltarFila != null) { setFila(voltarFila === -1 ? null : voltarFila); setVoltarFila(null) }
  }

  return (
    <div className="pagina">
      {resumir && !emTexto && <TriagemPublicacaoDialog p={resumir} aoFechar={() => setResumir(null)} aoTexto={() => setEmTexto(true)} />}
      {resumir && emTexto && <AssistenteIA open onOpenChange={(v) => { if (!v) { setResumir(null); setEmTexto(false) } }} ctx={{ acao: 'resumo_intimacao', texto: [resumir.titulo, resumir.numeroCnj ? `Processo ${cnjTela(resumir.numeroCnj)}` : '', teorDaPublicacao(resumir.texto)].filter(Boolean).join('\n'), cliente: resumir.clienteId ? { id: resumir.clienteId, nome: nomeLimpo(resumir.cliente) } : undefined }} />}
      <div className="pagina-cabeca">
        <div>
          <h1>Publicações</h1>
          {q.isSuccess && <p className="muted">{lista.length} {lista.length === 1 ? 'item' : 'itens'}{comTriagem ? (aTriar > 0 ? ` · ${aTriar} a triar` : ' · nada a triar') : so && semTarefa > 0 ? ` · ${semTarefa} sem tarefa` : ''}</p>}
        </div>
        <div className="pagina-acoes">
          {comTriagem && aTriar > 0 && <Button onClick={abrirFila}>Triar em sequência</Button>}
          <Button variant="secondary" onClick={() => setPrazo({})}>Calcular prazo</Button>
        </div>
      </div>
      {q.isSuccess && lista.length > 0 && (
        <Indicadores rotulo="Resumo das publicações" itens={[
          { id: 'itens', rotulo: so ? 'Publicações' : 'Itens', valor: lista.length, dica: `últimos ${dias} dias` },
          { id: 'hoje', rotulo: 'Chegaram hoje', valor: lista.filter((p) => diaSP(new Date(p.quando)) === hoje).length },
          comTriagem
            ? { id: 'triar', rotulo: 'A triar', valor: aTriar, tom: aTriar ? 'atencao' : 'ok', dica: aTriar ? 'decida cada uma' : 'tudo decidido' }
            : { id: 'semtarefa', rotulo: 'Sem tarefa', valor: semTarefa, tom: semTarefa ? 'atencao' : 'ok', dica: semTarefa ? 'crie o prazo de cada uma' : 'tudo com tarefa' },
        ]} />
      )}
      <div className="pub-filtros hv-barra-solta" role="group" aria-label="Filtros">
        {comTriagem && <Filtros rotulo="Situação" valor={ver} aoMudar={setVer} opcoes={[{ id: 'triar', rotulo: 'A triar', qtd: aTriar }, { id: 'decididas', rotulo: 'Decididas' }, { id: 'todas', rotulo: 'Todas' }]} />}
        <Filtros rotulo="Mostrar" valor={so ? 'pub' : 'tudo'} aoMudar={(v) => setSo(v === 'pub')} opcoes={[{ id: 'pub', rotulo: 'Publicações' }, { id: 'tudo', rotulo: 'Tudo (com andamentos)' }]} />
        <Filtros rotulo="Período" valor={String(dias)} aoMudar={(v) => setDias(Number(v))} opcoes={PERIODOS.map((x) => ({ id: String(x.dias), rotulo: x.nome }))} />
      </div>
      {oabs.isSuccess && oabs.data.oabs.length === 0 && (
        <Panel>
          <Empty title="Nenhuma OAB acompanhada ainda.">
            {gestor ? <>Cadastre as OABs do escritório em <Link to="/configuracoes" hash="oabs">Configurações › OABs acompanhadas</Link>. O HiAdv busca as publicações uma vez por dia.</> : 'Peça ao Gestor para cadastrar as OABs do escritório em Configurações.'}
          </Empty>
        </Panel>
      )}
      <Panel>
        {q.isLoading && <Carregando painel texto="Carregando…" />}
        {q.isError && <ErrorState onRetry={() => q.refetch()} />}
        {q.isSuccess && lista.length === 0 && <Empty title={`Nada nos últimos ${dias} dias.`}>As publicações chegam sozinhas, uma vez por dia, pelas OABs do escritório.</Empty>}
        {q.isSuccess && lista.length > 0 && visiveis.length === 0 && <Empty title={ver === 'triar' ? 'Nada para triar. Tudo decidido.' : 'Nenhuma decidida neste período.'} />}
        {grupos.map((g) => (
          <div key={g.dia}>
            <h3 className="hv-group-title"><span>{rotuloDia(g.dia, hoje)}</span><span>{g.itens.length}</span></h3>
            <ul className="pub-lista">{g.itens.map((p) => <Item key={p.id} p={p} aoPrazo={(x) => abrirPrazo(x)} aoResumir={recursos.pode('ia') ? (x) => { setEmTexto(!x.publicacao); setResumir(x) } : undefined}
              triagem={comTriagem && p.publicacao ? { decisao: decisoes.get(p.id), aoDecidir, ocupado: decidir.isPending } : undefined} />)}</ul>
          </div>
        ))}
      </Panel>
      {oabs.isSuccess && oabs.data.oabs.length > 0 && <p className="hv-hint pub-rodape">Acompanhando: {oabs.data.oabs.join(', ')}. Fonte: DJEN (CNJ) e as ferramentas conectadas em Integrações.</p>}
      <FilaTriagem p={atual} aoFechar={() => setFila(null)} aoDecidir={aoDecidir} aoPular={pular} ocupado={decidir.isPending} restantes={aTriar} />
      <PrazoDialog aberto={!!prazo} aoFechar={fecharPrazo} inicial={prazo ?? undefined} />
    </div>
  )
}
