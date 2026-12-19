// Caixa de entrada única: menções (@), publicações sem tarefa, contatos novos, mensagens de clientes, conversas da equipe e INSS.
import { useMemo, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { useRecursos } from '../data/consultas'
import { usePermissoes } from '../lib/acessos'
import { NOME_TIPO_CAIXA, contarPorTipo, itemDaMencao, montarCaixa, type ItemCaixa, type TipoCaixa } from '../data/caixa'
import { destino, naoLidas } from '../data/mencoes'
import { Button } from '../design/components/Button'
import { FichaCaso } from './FichaCaso'
import { Carregando } from '../design/components/Carregando'
import { Empty } from '../design/components/Empty'
import { Panel } from '../design/components/Panel'
import './trabalho.css'

const ORDEM: TipoCaixa[] = ['mencao', 'publicacao', 'contato', 'cliente', 'equipe', 'inss']
const nada = async () => []

function quandoCurto(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  const hoje = new Date()
  return d.toDateString() === hoje.toDateString()
    ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

export function Caixa() {
  const api = useApi()
  const { perfil } = useSessao()
  const { pode } = useRecursos()
  const permissoes = usePermissoes()
  const esc = perfil?.escritorioId
  const ok = !!perfil
  const opcoes = { enabled: ok, retry: false, staleTime: 60_000 } as const
  const pub = useQuery({ queryKey: ['caixa', 'pub', esc], queryFn: () => (pode('publicacoes') && permissoes.pode('publicacoes', 'ver') ? api.publicacoes(3, false) : nada()), ...opcoes })
  const leads = useQuery({ queryKey: ['caixa', 'leads', esc], queryFn: () => (pode('atendimentos') && permissoes.pode('atendimentos', 'ver') ? api.leads() : nada()), ...opcoes })
  const cli = useQuery({ queryKey: ['caixa', 'cli', esc], queryFn: () => (permissoes.pode('portal', 'ver') ? api.suporteConversas() : nada()), ...opcoes })
  const eq = useQuery({ queryKey: ['caixa', 'eq', esc], queryFn: () => (permissoes.pode('conversas', 'ver') ? api.chatLista() : nada()), ...opcoes })
  const inss = useQuery({ queryKey: ['caixa', 'inss', esc], queryFn: () => (pode('leitor_inss') ? api.inssPainel() : nada()), ...opcoes })
  const men = useQuery({ queryKey: ['mencoes', esc], queryFn: () => api.mencoes(), enabled: ok, retry: false, refetchInterval: 30_000 })
  const qc = useQueryClient()
  const nav = useNavigate()
  const [filtro, setFiltro] = useState<TipoCaixa | 'todos'>(() => (new URLSearchParams(location.search).get('ver') === 'mencoes' ? 'mencao' : 'todos'))
  const [caso, setCaso] = useState<string | null>(null)
  const lida = useMutation({ mutationFn: (id: string) => api.mencaoLida(id), onSettled: () => qc.invalidateQueries({ queryKey: ['mencoes'] }) })
  const todasLidas = useMutation({ mutationFn: () => api.mencoesLidasTodas(), onSettled: () => qc.invalidateQueries({ queryKey: ['mencoes'] }) })
  const carregando = [pub, leads, cli, eq, inss, men].some((q) => q.isLoading)
  const itens = useMemo(() => montarCaixa({
    mencoes: men.data, publicacoes: pub.data, leads: leads.data, clientes: cli.data, inss: inss.data,
    equipe: eq.data?.filter((c) => !c.arquivadaEm).map((c) => ({ id: c.id, titulo: c.titulo ?? 'Conversa', naoLidas: c.naoLidas, ultimaEm: c.ultimaEm })),
  }), [men.data, pub.data, leads.data, cli.data, eq.data, inss.data])
  const contagem = contarPorTipo(itens)
  // em "Menções" aparecem também as já lidas dos últimos 30 dias, mais claras
  const lista = filtro === 'todos' ? itens : filtro === 'mencao' ? (men.data ?? []).map(itemDaMencao) : itens.filter((i) => i.tipo === filtro)
  const falhou = [pub, leads, cli, eq, inss, men].filter((q) => q.isError).length
  const temMencoes = (men.data?.length ?? 0) > 0
  const abrirMencao = (i: ItemCaixa) => {
    const m = i.mencao!
    if (!m.lidaEm) lida.mutate(m.id)
    if (m.origem === 'caso') setCaso(m.origemId)
    else { const d = destino(i.rota); void nav({ to: d.to, search: d.search as never }) }
  }

  return (
    <>
      <div className="pagina-cabeca"><div><h1>Caixa de entrada</h1><p className="muted">Tudo o que chegou e pede alguém, num lugar só.</p></div></div>
      {!carregando && (itens.length > 0 || temMencoes) && (
        <div className="segmentos" role="group" aria-label="Filtrar a caixa">
          <button type="button" aria-pressed={filtro === 'todos'} onClick={() => setFiltro('todos')}>Tudo <span className="num">{itens.length}</span></button>
          {ORDEM.filter((t) => contagem[t] || (t === 'mencao' && temMencoes)).map((t) => <button key={t} type="button" aria-pressed={filtro === t} onClick={() => setFiltro(t)}>{NOME_TIPO_CAIXA[t]} <span className="num">{contagem[t]}</span></button>)}
        </div>
      )}
      <Panel>
        {carregando ? <Carregando painel texto="Juntando o que chegou…" />
          : lista.length === 0 ? <Empty title={filtro === 'mencao' ? 'Ninguém mencionou você nos últimos 30 dias.' : 'Nada esperando por você. Tudo em dia.'} />
          : (
            <ul className="caixa-lista">
              {lista.map((i) => {
                const miolo = (
                  <>
                    <span className="caixa-tipo">{NOME_TIPO_CAIXA[i.tipo]}{i.mencao && !i.lida && <><span className="caixa-nova" aria-hidden="true" /><span className="sr-only"> (nova)</span></>}</span>
                    <span className="caixa-titulo">{i.titulo}</span>
                    {i.detalhe && <span className="caixa-detalhe">{i.detalhe}</span>}
                    {i.quando && <time className="caixa-quando" dateTime={i.quando}>{quandoCurto(i.quando)}</time>}
                  </>
                )
                return (
                  <li key={i.id} data-urgente={i.urgente || undefined} data-lida={i.lida || undefined}>
                    {i.mencao
                      ? <button type="button" className="caixa-item" onClick={() => abrirMencao(i)}>{miolo}</button>
                      : <Link to={i.rota} className="caixa-item">{miolo}</Link>}
                  </li>
                )
              })}
            </ul>
          )}
      </Panel>
      {filtro === 'mencao' && naoLidas(men.data) > 0 && <div className="catalogo-linha"><Button size="sm" variant="ghost" disabled={todasLidas.isPending} onClick={() => todasLidas.mutate()}>Marcar todas como lidas</Button></div>}
      <FichaCaso casoId={caso} nome="" aoFechar={() => setCaso(null)} />
      {falhou > 0 && <p className="hv-hint">Uma parte não carregou agora. Ela aparece aqui assim que voltar.</p>}
    </>
  )
}
