import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useApi } from '../lib/contexto'
import { Panel } from '../design/components/Panel'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { Carregando } from '../design/components/Carregando'
import { Indicadores } from '../design/components/Padrao'
import { dataBR } from '../data/datas'
import { moeda } from '../data/financeiro'
import { nomeLimpo } from '../data/clientes'
import { rotuloEtapa } from '../data/quadro'
import { buscar, contarAbas, naAba, ordenar, PARADO_PROCESSO_DIAS, situacaoDe, tituloProcesso, valorEmDisputa, type AbaCarteira, type Ordem, type ProcessoCarteira } from '../data/carteira'
import './trabalho.css'

const DIA = 86_400_000
const hojeSP = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)

function diasDesde(iso: string | null): number | null {
  if (!iso) return null
  const t = new Date(iso).getTime()
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((Date.now() - t) / DIA))
}

function Movimento({ iso }: { iso: string | null }) {
  const d = diasDesde(iso)
  if (d === null) return <span className="muted">Sem movimento</span>
  return <span className="num" data-parado={d >= PARADO_PROCESSO_DIAS ? 'true' : undefined}>{d === 0 ? 'Hoje' : d === 1 ? 'Ontem' : `Há ${d} dias`}</span>
}

function Prazo({ p }: { p: ProcessoCarteira['proximoPrazo'] }) {
  if (!p) return <span className="muted">Nenhum</span>
  const hoje = hojeSP()
  const tom = p.prazo < hoje ? 'vencido' : p.prazo === hoje ? 'hoje' : undefined
  return (
    <span className="cart-prazo" data-tom={tom}>
      <span className="num">{dataBR(p.prazo)}</span>{p.fatal && <span className="cart-fatal">fatal</span>}
      <small className="muted">{p.titulo}</small>
    </span>
  )
}

const ROTULO_SITUACAO = { andamento: 'Em andamento', parado: 'Parado', encerrado: 'Encerrado' } as const

export function Carteira() {
  const api = useApi()
  const q = useQuery({ queryKey: ['carteira-processos'], queryFn: () => api.carteiraProcessos() })
  const [aba, setAba] = useState<AbaCarteira>('andamento')
  const [termo, setTermo] = useState('')
  const [ordem, setOrdem] = useState<Ordem>('movimento')

  const lista = useMemo(() => q.data ?? [], [q.data])
  const n = useMemo(() => contarAbas(lista), [lista])
  const valor = useMemo(() => valorEmDisputa(lista), [lista])
  const vistos = useMemo(() => ordenar(buscar(lista.filter((p) => naAba(p, aba)), termo), ordem), [lista, aba, termo, ordem])
  const comValor = vistos.some((p) => p.casos.some((c) => c.valorCausa != null))

  return (
    <div className="pagina pagina-larga">
      <div className="pagina-cabeca">
        <div>
          <h1>Processos</h1>
          {q.isSuccess && q.data && <p className="muted"><span className="num">{n.todos}</span> {n.todos === 1 ? 'processo' : 'processos'}{valor != null && <> · <span className="num">{moeda(valor)}</span> em disputa</>}</p>}
        </div>
      </div>

      {q.isSuccess && q.data && q.data.length > 0 && (
        <Indicadores rotulo="Situação dos processos" ativo={aba} aoEscolher={(id) => setAba((id as AbaCarteira | null) ?? 'andamento')} itens={[
          { id: 'andamento', rotulo: 'Em andamento', valor: n.andamento },
          { id: 'parados', rotulo: `Parados há ${PARADO_PROCESSO_DIAS}+ dias`, valor: n.parados, tom: n.parados ? 'atencao' : 'ok' },
          { id: 'encerrados', rotulo: 'Encerrados', valor: n.encerrados },
          { id: 'todos', rotulo: 'Todos', valor: n.todos },
        ]} />
      )}

      <Panel>
        {q.isLoading && <Carregando painel texto="Carregando os processos…" />}
        {q.isError && <ErrorState onRetry={() => q.refetch()} />}
        {q.isSuccess && q.data === null && <Empty title="A carteira ainda não está ligada neste escritório.">Falta aplicar a atualização do banco (hiadv77). Os processos continuam nas áreas e nas fichas.</Empty>}
        {q.isSuccess && q.data && q.data.length === 0 && <Empty title="Nenhum processo ainda.">Os processos entram aqui quando chegam pelas OABs acompanhadas ou são ligados a um caso.</Empty>}
        {q.isSuccess && q.data && q.data.length > 0 && (
          <>
            <div className="hv-barra">
              <label htmlFor="cart-busca" className="sr-only">Buscar processo por cliente, número, vara, área ou responsável</label>
              <input id="cart-busca" className="hv-input" type="search" placeholder="Cliente, número, vara ou responsável" value={termo} onChange={(e) => setTermo(e.target.value)} />
              <label htmlFor="cart-ordem" className="sr-only">Ordenar</label>
              <select id="cart-ordem" className="hv-input cart-ordem" value={ordem} onChange={(e) => setOrdem(e.target.value as Ordem)}>
                <option value="movimento">Último movimento</option><option value="prazo">Próximo prazo</option><option value="cliente">Cliente (A-Z)</option>
              </select>
            </div>
            {vistos.length === 0 ? (
              <Empty title={termo ? 'Nenhum processo encontrado.' : 'Nada nesta situação.'}>{termo ? 'Tente pelo número, pelo nome do cliente ou pela vara.' : 'Tudo em dia por aqui.'}</Empty>
            ) : (
              <div className="tabela-caixa">
                <table className="tabela cart-tabela" aria-label="Carteira de processos">
                  <thead><tr>
                    <th scope="col">Processo</th><th scope="col">Cliente</th><th scope="col">Caso</th><th scope="col">Responsável</th>
                    <th scope="col">Último movimento</th><th scope="col">Próximo prazo</th>{comValor && <th scope="col">Valor da causa</th>}
                  </tr></thead>
                  <tbody>
                    {vistos.map((p) => {
                      const s = situacaoDe(p)
                      const caso = p.casos[0]
                      const valorLinha = p.casos.reduce<number | null>((t, c) => (c.valorCausa == null ? t : (t ?? 0) + c.valorCausa), null)
                      return (
                        <tr key={p.id} data-situacao={s}>
                          <td data-rotulo="Processo">
                            <Link to="/processos/$id" params={{ id: p.id }} className="cart-num num"><b>{tituloProcesso(p)}</b></Link>
                            <div className="muted">{[p.classe, p.orgao ?? p.tribunal].filter(Boolean).join(' · ')}</div>
                            {s !== 'andamento' && <span className="hv-badge" data-tone={s === 'parado' ? 'warning' : 'neutral'}>{ROTULO_SITUACAO[s]}{s === 'encerrado' && p.resultado ? `: ${p.resultado}` : ''}</span>}
                          </td>
                          <td data-rotulo="Cliente">{p.cliente ? <Link to="/clientes/$id" params={{ id: p.cliente.id }}>{nomeLimpo(p.cliente.nome)}</Link> : <span className="muted">Sem cliente</span>}</td>
                          <td data-rotulo="Caso">
                            {caso ? <div>{caso.produto ?? caso.area}<div className="muted">{rotuloEtapa(caso.status)}{p.casos.length > 1 ? ` · +${p.casos.length - 1}` : ''}</div></div> : <span className="muted">Sem caso</span>}
                          </td>
                          <td data-rotulo="Responsável">{p.responsaveis.length ? p.responsaveis.map((r) => r.nome).join(', ') : <span className="muted">Ninguém</span>}</td>
                          <td data-rotulo="Último movimento"><Movimento iso={p.ultimaNovidade} /></td>
                          <td data-rotulo="Próximo prazo"><Prazo p={p.proximoPrazo} /></td>
                          {comValor && <td data-rotulo="Valor da causa" className="num">{valorLinha == null ? <span className="muted">–</span> : moeda(valorLinha)}</td>}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </Panel>
    </div>
  )
}
