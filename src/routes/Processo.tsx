import { AutosProcesso } from './AutosProcesso'
import { FichaCaso } from './FichaCaso'
import { useMemo, useState } from 'react'
import './trabalho.css'
import { Link, useParams } from '@tanstack/react-router'
import { BotaoCopiarLink } from '../shell/Abas'
import { useQuery } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { Carregando } from '../design/components/Carregando'
import { ErrorState } from '../design/components/ErrorState'
import { Panel } from '../design/components/Panel'
import { Empty } from '../design/components/Empty'
import { Badge } from '../design/components/Badge'
import { Button } from '../design/components/Button'
import { Abas, Filtros } from '../design/components/Padrao'
import { Copiar } from '../design/components/Copiar'
import { nomeLimpo } from '../data/clientes'
import { rotuloEtapa } from '../data/quadro'
import { dataTela, prazoNoTexto } from '../data/publicacoes'
import { diaSP } from '../data/seuDia'
import { filtrarAndamentos, numeroProcessoTela, situacaoCaptura, situacaoProcesso, type AndamentoProcesso, type FiltroAndamento } from '../data/processos'
import { PrazoDialog, type PrazoInicial } from './Prazo'
import { NovaAtualizacao, type InicialAtualizacao } from './Suporte'
import { Dialog } from '../design/components/Dialog'
import { DetalheTarefa } from './DetalheTarefa'
import type { Tarefa } from '../data/tarefas'

type Aba = 'andamentos' | 'autos' | 'tarefas' | 'casos'
const quando = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })
const FILTROS: { id: FiltroAndamento; rotulo: string }[] = [
  { id: 'tudo', rotulo: 'Tudo' }, { id: 'publicacoes', rotulo: 'Publicações' }, { id: 'tribunal', rotulo: 'Andamentos do tribunal' }, { id: 'semTarefa', rotulo: 'Sem tarefa' },
]

function Andamento({ a, aoPrazo, aoTarefa, aoExplicar }: { a: AndamentoProcesso; aoPrazo: (a: AndamentoProcesso) => void; aoTarefa: (id: string) => void; aoExplicar?: (a: AndamentoProcesso) => void }) {
  const [aberto, setAberto] = useState(false)
  const longo = (a.texto?.length ?? 0) > 280
  return (
    <li className="pub-item" data-tipo={a.publicacao ? 'publicacao' : 'andamento'}>
      <div className="pub-cabeca">
        <span className="pub-tipo">{a.publicacao ? 'Publicação' : 'Andamento'} · {a.fonte}</span>
        <strong className="pub-titulo">{a.titulo || 'Sem título'}</strong>
      </div>
      <p className="pub-meta"><time className="num" dateTime={a.quando}>{quando.format(new Date(a.quando))}</time>{a.grau && <span>{a.grau === 'G2' ? '2º grau' : a.grau === 'G1' ? '1º grau' : a.grau}</span>}</p>
      {a.texto && (
        <p className="pub-texto">{longo && !aberto ? `${a.texto.slice(0, 280).trimEnd()}…` : a.texto}
          {longo && <button type="button" className="pub-mais" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>{aberto ? 'Mostrar menos' : 'Ler tudo'}</button>}
        </p>
      )}
      <div className="pub-acoes">
        {a.tarefa
          ? <Button size="sm" variant="ghost" onClick={() => aoTarefa(a.tarefa!.id)}>{a.tarefa.status === 'aberta' ? (a.tarefa.prazo ? `Tarefa aberta · prazo ${dataTela(a.tarefa.prazo)}` : 'Tarefa aberta') : 'Tarefa concluída'}</Button>
          : a.publicacao && <Button size="sm" variant="secondary" onClick={() => aoPrazo(a)}>Calcular prazo e criar tarefa</Button>}
        {aoExplicar && <Button size="sm" variant="ghost" onClick={() => aoExplicar(a)}>Explicar ao cliente</Button>}
        {a.texto && <Copiar texto={a.texto} rotulo="texto da publicação" />}
      </div>
    </li>
  )
}

/** Processo na íntegra: capa, todos os andamentos com busca, prazos e tarefas, casos ligados. Só do próprio escritório. */
export function Processo() {
  const { id } = useParams({ from: '/dentro/processos/$id' })
  const api = useApi()
  const { perfil } = useSessao()
  const q = useQuery({ queryKey: ['processo', perfil?.escritorioId, id], queryFn: () => api.processo(id), enabled: !!perfil })
  const [aba, setAba] = useState<Aba>('andamentos')
  const [filtro, setFiltro] = useState<FiltroAndamento>('tudo')
  const [termo, setTermo] = useState('')
  const [prazo, setPrazo] = useState<PrazoInicial | null>(null)
  const [tarefa, setTarefa] = useState<string | null>(null)
  const [explicar, setExplicar] = useState<InicialAtualizacao | null>(null)
  const [casoAberto, setCasoAberto] = useState<string | null>(null)
  const equipe = useQuery({ queryKey: ['equipe', perfil?.escritorioId], queryFn: () => api.equipe(), enabled: !!perfil, staleTime: 10 * 60_000 })
  const clienteId = q.data?.cliente?.id ?? null
  const ficha = useQuery({ queryKey: ['cliente', perfil?.escritorioId, clienteId], queryFn: () => api.cliente(clienteId!), enabled: !!perfil && !!clienteId && !!tarefa })
  const lista = useMemo(() => (q.data ? filtrarAndamentos(q.data.andamentos, filtro, termo) : []), [q.data, filtro, termo])

  if (q.isLoading || !perfil) return <div className="pagina"><Carregando painel texto="Abrindo o processo…" /></div>
  if (q.isError || !q.data) return <div className="pagina"><ErrorState message="Não foi possível abrir este processo." onRetry={() => q.refetch()} /></div>

  const { processo: p, cliente, andamentos, tarefas, casos } = q.data
  const numero = numeroProcessoTela(p.numeroCnj)
  const cap = situacaoCaptura(p.captura)
  const semTarefa = andamentos.filter((a) => a.publicacao && !a.tarefa).length
  const abertas = tarefas.filter((t) => t.status === 'aberta')

  const tp = tarefa ? tarefas.find((t) => t.id === tarefa) : undefined
  const tarefaAberta: Tarefa | null = !tarefa ? null : ficha.data?.tarefas.find((t) => t.id === tarefa)
    ?? (tp ? { id: tp.id, titulo: tp.titulo, detalhe: null, prazo: tp.prazoFatal ?? tp.prazo, fatal: !!tp.prazoFatal, interno: tp.prazo && tp.prazoFatal && tp.prazo < tp.prazoFatal ? tp.prazo : null, responsavel: tp.responsavel, clienteId: cliente?.id ?? null } : null)

  function abrirPrazo(a: AndamentoProcesso) {
    setPrazo({ inicio: diaSP(new Date(a.quando)), dias: prazoNoTexto(a.texto), disponibilizacao: a.publicacao, titulo: `${a.titulo}${cliente ? ` · ${nomeLimpo(cliente.nome)}` : ''}`.slice(0, 160), detalhe: (a.texto ?? '').slice(0, 900), processoId: p.id })
  }

  return (
    <div className="pagina">
      {cliente && <p className="migalha"><Link to="/clientes/$id" params={{ id: cliente.id }}>{nomeLimpo(cliente.nome)}</Link></p>}
      <div className="pagina-cabeca">
        <div>
          <div className="com-link"><h1 className="processo-numero num">{numero}</h1><BotaoCopiarLink caminho={`/processos/${id}`} oQue="do processo" /></div>
          <div className="catalogo-linha">
            {p.numeroCnj && <Copiar texto={numero} rotulo="número do processo" />}
            <Badge tone={p.ativo && !p.concluido ? 'info' : 'neutral'}>{p.concluido ? 'Concluído' : situacaoProcesso(p.ativo)}</Badge>
            {semTarefa > 0 && <Badge tone="warning">{semTarefa} publicação{semTarefa > 1 ? 'ões' : ''} sem tarefa</Badge>}
          </div>
        </div>
      </div>

      <Panel title="Capa" labelId="proc-capa">
        <div className="hv-panel-body proc-capa">
          <div className="ficha-grupo">
            <h3 className="ficha-grupo-titulo">Onde corre</h3>
            <dl className="ficha-campos proc-campos">
              <div className="ficha-campo"><dt>Tribunal</dt><dd>{p.tribunal ?? 'Não informado'}</dd></div>
              <div className="ficha-campo"><dt>Órgão ou vara</dt><dd>{p.orgao ?? 'Não informado'}</dd></div>
              <div className="ficha-campo"><dt>Classe</dt><dd>{p.classe ?? 'Não informada'}</dd></div>
            </dl>
          </div>
          <div className="ficha-grupo">
            <h3 className="ficha-grupo-titulo">Acompanhamento</h3>
            <dl className="ficha-campos proc-campos">
              <div className="ficha-campo"><dt>Última novidade</dt><dd className="num">{p.ultimaNovidade ? quando.format(new Date(p.ultimaNovidade)) : 'Nenhuma ainda'}</dd></div>
              {p.periciaEm && <div className="ficha-campo"><dt>Perícia</dt><dd className="num">{quando.format(new Date(p.periciaEm))}</dd></div>}
              {p.oabs.length > 0 && <div className="ficha-campo"><dt>OABs do escritório</dt><dd>{p.oabs.join(', ')}</dd></div>}
              {p.resultado && <div className="ficha-campo"><dt>Resultado</dt><dd>{p.resultado}</dd></div>}
            </dl>
          </div>
        </div>
        {cap.falhou
          ? <div className="hv-error proc-captura" role="alert"><p>{cap.texto}</p></div>
          : <p className="proc-captura" data-ok="true">{cap.texto}</p>}
      </Panel>

      <div className="hv-pasta">
      <Abas idBase="proc" rotulo="Partes do processo" valor={aba} aoMudar={setAba} abas={[
        { id: 'andamentos', rotulo: `Andamentos (${andamentos.length})` },
        { id: 'autos', rotulo: 'Autos (PDF)' },
        { id: 'tarefas', rotulo: `Prazos e tarefas (${abertas.length})` },
        { id: 'casos', rotulo: `Casos (${casos.length})` },
      ]} />
      <div id="proc-painel" role="tabpanel" aria-labelledby={`proc-tab-${aba}`}>
        {aba === 'andamentos' && (
          <Panel>
            <div className="pub-filtros hv-barra-solta">
              <Filtros rotulo="Mostrar" valor={filtro} aoMudar={setFiltro} opcoes={FILTROS} />
              <label htmlFor="proc-busca" className="sr-only">Buscar nos andamentos</label>
              <input id="proc-busca" className="hv-input tarefas-busca" type="search" value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Buscar no texto (ex.: laudo, perícia)" enterKeyHint="search" />
            </div>
            {andamentos.length === 0
              ? <Empty title="Nenhum andamento capturado ainda.">Assim que o diário oficial ou uma integração trouxer novidades, elas aparecem aqui.</Empty>
              : lista.length === 0
                ? <Empty title="Nada com esse filtro.">{termo ? `Nenhum andamento com “${termo}”.` : 'Troque o filtro para ver os demais.'}</Empty>
                : <ul className="pub-lista">{lista.map((a) => <Andamento key={a.id} a={a} aoPrazo={abrirPrazo} aoTarefa={setTarefa} aoExplicar={cliente ? (x) => setExplicar({ cliente, titulo: 'Novidade no seu processo', texto: `Houve um andamento no seu processo em ${dataTela(diaSP(new Date(x.quando)))}: ${x.titulo}. ` }) : undefined} />)}</ul>}
          </Panel>
        )}
        {aba === 'tarefas' && (
          <Panel>
            {tarefas.length === 0 ? <Empty title="Nenhuma tarefa ligada a este processo." /> : (
              <ul className="seu-dia-lista">
                {tarefas.map((t) => (
                  <li key={t.id}>
                    <button type="button" className="hv-row cliente-caso" onClick={() => setTarefa(t.id)}>
                      <span className="texto"><span className="titulo">{t.titulo}</span>
                        <span className="sub num">{t.prazoFatal ? `${t.prazo && t.prazo < t.prazoFatal ? `Interno ${dataTela(t.prazo)} · ` : ''}Fatal ${dataTela(t.prazoFatal)}${t.conferido ? ' · conferido' : ' · conferir'}` : t.prazo ? `Prazo ${dataTela(t.prazo)}` : 'Sem prazo'}</span></span>
                      <Badge tone={t.status === 'aberta' ? (t.prazoFatal && !t.conferido ? 'warning' : 'info') : 'neutral'}>{t.status === 'aberta' ? 'Aberta' : 'Concluída'}</Badge>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
        {aba === 'autos' && <AutosProcesso processo={{ id: p.id, numeroCnj: p.numeroCnj }} ultimoAndamento={andamentos[0]?.quando ?? null} />}
        {aba === 'casos' && (
          <Panel>
            {casos.length === 0 ? <Empty title="Nenhum caso ligado a este processo.">Ligue pelo caso, na ficha do cliente.</Empty> : (
              <ul className="seu-dia-lista">
                {casos.map((k) => (
                  <li key={k.id}>
                    <button type="button" className="hv-row cliente-caso" onClick={() => setCasoAberto(k.id)}>
                      <span className="texto"><span className="titulo">{k.produto ?? 'Caso'}</span><span className="sub">Abrir a ficha do caso</span></span>
                      <Badge tone="info">{rotuloEtapa(k.status)}</Badge>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {cliente && <p className="hv-hint"><Link to="/clientes/$id" params={{ id: cliente.id }}>Abrir a ficha de {nomeLimpo(cliente.nome)}</Link> para mexer nos casos.</p>}
          </Panel>
        )}
      </div>
      </div>

      <Dialog open={!!explicar} onOpenChange={(v) => { if (!v) setExplicar(null) }} title="Explicar ao cliente" variant="painel">
        {explicar && <NovaAtualizacao inicial={explicar} aoFechar={() => setExplicar(null)} />}
      </Dialog>
      <FichaCaso casoId={casoAberto} nome={cliente ? nomeLimpo(cliente.nome) : ''} aoFechar={() => { setCasoAberto(null); void q.refetch() }} />
      <PrazoDialog aberto={!!prazo} aoFechar={() => { setPrazo(null); q.refetch() }} inicial={prazo ?? undefined} />
      <DetalheTarefa tarefa={tarefaAberta} equipe={equipe.data ?? []} aoFechar={() => { setTarefa(null); q.refetch() }} />
    </div>
  )
}
