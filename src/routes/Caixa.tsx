// Caixa de entrada única: publicações sem tarefa, contatos novos, mensagens de clientes, conversas da equipe e INSS.
import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { useRecursos } from '../data/consultas'
import { usePermissoes } from '../lib/acessos'
import { NOME_TIPO_CAIXA, contarPorTipo, montarCaixa, type TipoCaixa } from '../data/caixa'
import { Carregando } from '../design/components/Carregando'
import { Empty } from '../design/components/Empty'
import { Panel } from '../design/components/Panel'
import './trabalho.css'

const ORDEM: TipoCaixa[] = ['publicacao', 'contato', 'cliente', 'equipe', 'inss']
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
  const [filtro, setFiltro] = useState<TipoCaixa | 'todos'>('todos')
  const carregando = [pub, leads, cli, eq, inss].some((q) => q.isLoading)
  const itens = useMemo(() => montarCaixa({
    publicacoes: pub.data, leads: leads.data, clientes: cli.data, inss: inss.data,
    equipe: eq.data?.filter((c) => !c.arquivadaEm).map((c) => ({ id: c.id, titulo: c.titulo ?? 'Conversa', naoLidas: c.naoLidas, ultimaEm: c.ultimaEm })),
  }), [pub.data, leads.data, cli.data, eq.data, inss.data])
  const contagem = contarPorTipo(itens)
  const lista = filtro === 'todos' ? itens : itens.filter((i) => i.tipo === filtro)
  const falhou = [pub, leads, cli, eq, inss].filter((q) => q.isError).length

  return (
    <>
      <div className="pagina-cabeca"><div><h1>Caixa de entrada</h1><p className="muted">Tudo o que chegou e pede alguém, num lugar só.</p></div></div>
      {!carregando && itens.length > 0 && (
        <div className="segmentos" role="group" aria-label="Filtrar a caixa">
          <button type="button" aria-pressed={filtro === 'todos'} onClick={() => setFiltro('todos')}>Tudo <span className="num">{itens.length}</span></button>
          {ORDEM.filter((t) => contagem[t]).map((t) => <button key={t} type="button" aria-pressed={filtro === t} onClick={() => setFiltro(t)}>{NOME_TIPO_CAIXA[t]} <span className="num">{contagem[t]}</span></button>)}
        </div>
      )}
      <Panel>
        {carregando ? <Carregando painel texto="Juntando o que chegou…" />
          : lista.length === 0 ? <Empty title="Nada esperando por você. Tudo em dia." />
          : (
            <ul className="caixa-lista">
              {lista.map((i) => (
                <li key={i.id} data-urgente={i.urgente || undefined}>
                  <Link to={i.rota} className="caixa-item">
                    <span className="caixa-tipo">{NOME_TIPO_CAIXA[i.tipo]}</span>
                    <span className="caixa-titulo">{i.titulo}</span>
                    {i.detalhe && <span className="caixa-detalhe">{i.detalhe}</span>}
                    {i.quando && <time className="caixa-quando" dateTime={i.quando}>{quandoCurto(i.quando)}</time>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
      </Panel>
      {falhou > 0 && <p className="hv-hint">Uma parte não carregou agora. Ela aparece aqui assim que voltar.</p>}
    </>
  )
}
