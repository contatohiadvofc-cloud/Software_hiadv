// Painel do INSS (Monitor GERID, etapa 3): todos os requerimentos lidos pela extensão, com filtros e o "ligar ao caso".
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { useRecursos } from '../data/consultas'
import { DIAS_PARADO_INSS, ROTULO_EVENTO_INSS, filtrarPainelInss, type FiltroPainelInss, type ItemPainelInss } from '../data/inss'
import { rotuloEtapa } from '../data/quadro'
import { Button } from '../design/components/Button'
import { Badge } from '../design/components/Badge'
import { Carregando } from '../design/components/Carregando'
import { Dialog } from '../design/components/Dialog'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { Panel } from '../design/components/Panel'
import { useToast } from '../design/components/Toast'
import { EscolherCliente } from './EscolherCliente'
import { BarraCotaGerid } from './CotaGerid'
import './trabalho.css'

const FILTROS: { id: FiltroPainelInss; nome: string }[] = [
  { id: 'todos', nome: 'Todos' }, { id: 'exigencia', nome: 'Em exigência' }, { id: 'parados', nome: `Parados há ${DIAS_PARADO_INSS}+ dias` }, { id: 'sem_caso', nome: 'Sem caso' },
]

function Ligar({ item, aoFechar }: { item: ItemPainelInss; aoFechar: () => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const [cliente, setCliente] = useState<{ id: string; nome: string } | null>(null)
  const ficha = useQuery({ queryKey: ['cliente', cliente?.id], queryFn: () => api.cliente(cliente!.id), enabled: !!cliente })
  const ligar = useMutation({
    mutationFn: (casoId: string) => api.inssVincular(item.protocolo, casoId),
    onSuccess: () => { toast('Requerimento ligado ao caso.'); qc.invalidateQueries({ queryKey: ['inss-painel'] }); aoFechar() },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  return (
    <Dialog open onOpenChange={(o) => { if (!o) aoFechar() }} title={`Ligar o requerimento ${item.protocolo}`}>
      <div className="hv-dialog-body catalogo-pilha">
        <EscolherCliente valor={cliente} aoEscolher={setCliente} />
        {ficha.isLoading && <Carregando linhas={2} texto="Carregando casos…" />}
        {ficha.data && (ficha.data.casos.length
          ? <ul className="cad-achados">{ficha.data.casos.map((c) => (
              <li key={c.id}><button type="button" className="hv-row" disabled={ligar.isPending} onClick={() => ligar.mutate(c.id)}>{rotuloEtapa(c.status)}{c.produto ? ` · ${c.produto}` : ''}</button></li>))}</ul>
          : <p className="muted">Este cliente ainda não tem caso.</p>)}
      </div>
    </Dialog>
  )
}

export function PainelInss() {
  const api = useApi()
  const { perfil } = useSessao()
  const { pode, carregado } = useRecursos()
  const [filtro, setFiltro] = useState<FiltroPainelInss>('todos')
  const [ligar, setLigar] = useState<ItemPainelInss | null>(null)
  const q = useQuery({ queryKey: ['inss-painel', perfil?.escritorioId], queryFn: () => api.inssPainel(), enabled: !!perfil && pode('leitor_inss') })
  const cota = useQuery({ queryKey: ['gerid-cota', perfil?.escritorioId], queryFn: () => api.geridCota(), enabled: !!perfil && pode('leitor_inss') })
  const barra = cota.data ? <Panel><BarraCotaGerid c={cota.data} dica={perfil?.papel === 'master' ? 'Troque a faixa em Seu HiAdv, Plano e pagamentos.' : 'Avise o gestor do escritório.'} /></Panel> : null
  const titulo = <div className="pagina-cabeca"><div><h1>Painel do INSS</h1><p className="muted">O que a extensão leu no Meu INSS e no INSS Digital.</p></div></div>
  if (!carregado) return <>{titulo}<Carregando painel texto="Carregando…" /></>
  if (!pode('leitor_inss')) return <>{titulo}<Panel><Empty title="O Monitor GERID não está liberado para este escritório." /></Panel></>
  if (q.isLoading) return <>{titulo}<Carregando painel texto="Carregando requerimentos…" /></>
  if (q.isError) return <>{titulo}<ErrorState onRetry={() => q.refetch()} /></>
  const todos = q.data ?? []
  if (!todos.length) return <>{titulo}{barra}<Panel><Empty title="Nenhum requerimento lido ainda." action={<Link to="/integracoes" className="hv-btn" data-variant="secondary">Instalar a extensão</Link>}>Com a extensão, cada requerimento aberto no Meu INSS aparece aqui.</Empty></Panel></>
  const lista = filtrarPainelInss(todos, filtro)
  return (
    <>
      {titulo}
      {barra}
      <div className="segmentos" role="group" aria-label="Filtrar requerimentos">
        {FILTROS.map((f) => {
          const n = filtrarPainelInss(todos, f.id).length
          return <button key={f.id} type="button" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>{f.nome} <span className="num">{n}</span></button>
        })}
      </div>
      <Panel>
        {lista.length === 0 ? <Empty title="Nada neste filtro." /> : (
          <ul className="inss-painel">
            {lista.map((i) => (
              <li key={i.protocolo}>
                <div className="inss-painel-topo">
                  <b>{i.cliente ?? 'Sem caso ligado'}</b>
                  {i.situacao && <Badge tone={/exig/i.test(i.situacao) ? 'warning' : /conclu|deferid/i.test(i.situacao) ? 'success' : 'neutral'}>{i.situacao}</Badge>}
                </div>
                <p className="muted"><span className="num">{i.protocolo}</span>{i.servico ? ` · ${i.servico}` : ''}</p>
                {i.ultimoTexto && <p>{i.ultimoTipo ? `${ROTULO_EVENTO_INSS[i.ultimoTipo]}: ` : ''}{i.ultimoTexto}</p>}
                <p className={i.paradoDias >= DIAS_PARADO_INSS ? 'inss-parado' : 'muted'}><span className="num">{i.paradoDias}</span> {i.paradoDias === 1 ? 'dia' : 'dias'} sem andamento{i.exigencias ? ` · ${i.exigencias} ${i.exigencias === 1 ? 'exigência' : 'exigências'}` : ''}</p>
                {!i.caso && <Button size="sm" variant="secondary" onClick={() => setLigar(i)}>Ligar ao caso</Button>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {ligar && <Ligar item={ligar} aoFechar={() => setLigar(null)} />}
    </>
  )
}
