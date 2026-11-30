import { Carregando } from '../design/components/Carregando'
import { useMemo, useState } from 'react'
import { nomeLimpo } from '../data/clientes'
import { useQuery } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { agruparAgenda, type Compromisso } from '../data/agenda'
import { Panel } from '../design/components/Panel'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { Filtros } from '../design/components/Padrao'
import { DetalheDia } from './DetalheDia'
import type { AlvoDia } from '../data/seuDia'

const COR = { pericia: 'var(--t-pericia)', audiencia: 'var(--t-audiencia)' }

function alvoDe(c: Compromisso): AlvoDia {
  return { origem: c.tipo, refId: c.id.replace(/^[pa]:/, ''), titulo: `${c.titulo} · ${nomeLimpo(c.cliente)}`, sub: c.local, dia: c.dia, hora: c.hora, quem: c.quem, tipoRotulo: c.tipo === 'pericia' ? 'Perícia' : 'Audiência', clienteId: c.clienteId }
}

function Item({ c, aoAbrir }: { c: Compromisso; aoAbrir: (c: Compromisso) => void }) {
  const corpo = (
    <>
      <span className="agenda-hora">{c.hora}</span>
      <span className="texto">
        <span className="titulo"><span className="hv-dot" style={{ background: COR[c.tipo] }} aria-hidden="true" /> {c.titulo} · {nomeLimpo(c.cliente)}</span>
        {c.local && <span className="sub">{c.local}</span>}
      </span>
      <span className="quem">{c.quem}</span>
    </>
  )
  return <li><button type="button" className="hv-row agenda-item hv-row-botao" onClick={() => aoAbrir(c)}>{corpo}</button></li>
}

export function Agenda() {
  const api = useApi()
  const { perfil } = useSessao()
  const [tipo, setTipo] = useState<'todos' | Compromisso['tipo']>('todos')
  const [aberto, setAberto] = useState<AlvoDia | null>(null)
  const q = useQuery({ queryKey: ['agenda', perfil?.escritorioId], queryFn: () => api.agenda(), enabled: !!perfil, refetchInterval: 5 * 60_000 })
  const agora = useMemo(() => new Date(q.dataUpdatedAt || Date.now()), [q.dataUpdatedAt])
  const dias = useMemo(() => agruparAgenda((q.data ?? []).filter((c) => tipo === 'todos' || c.tipo === tipo), agora), [q.data, tipo, agora])
  const total = dias.reduce((n, d) => n + d.itens.length, 0)

  return (
    <div className="pagina">
      <div className="pagina-cabeca">
        <div><h1>Agenda</h1><p className="muted">Próximos 30 dias</p></div>
        <div className="pagina-acoes">
          <Filtros rotulo="Mostrar" valor={tipo} aoMudar={setTipo} opcoes={[{ id: 'todos', rotulo: 'Tudo' }, { id: 'pericia', rotulo: 'Perícias' }, { id: 'audiencia', rotulo: 'Audiências' }]} />
        </div>
      </div>
      <Panel>
        {q.isLoading && <Carregando painel texto="Carregando…" />}
        {q.isError && <ErrorState onRetry={() => q.refetch()} />}
        {q.isSuccess && total === 0 && <Empty title="Nada marcado nos próximos 30 dias.">Perícias, audiências e prazos aparecem aqui sozinhos quando são lançados nos casos ou chegam pelas publicações.</Empty>}
        {q.isSuccess && dias.map((d) => (
          <div key={d.dia}>
            <h3 className="hv-group-title" data-hoje={d.rotulo === 'Hoje' ? 'true' : undefined}><span>{d.rotulo}</span><span>{d.itens.length}</span></h3>
            <ul className="seu-dia-lista">{d.itens.map((c) => <Item key={c.id} c={c} aoAbrir={(x) => setAberto(alvoDe(x))} />)}</ul>
          </div>
        ))}
      </Panel>
      <DetalheDia alvo={aberto} aoFechar={() => setAberto(null)} />
    </div>
  )
}
