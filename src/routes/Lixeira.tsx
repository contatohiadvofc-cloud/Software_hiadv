import { useMemo, useState } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { POR_PAGINA_AUDITORIA, expirado, rotuloTipo, separarLixeira, textoRestante, type FiltroAuditoria, type ItemLixeira, type TipoLixeira } from '../data/lixeira'
import { Button } from '../design/components/Button'
import { Badge } from '../design/components/Badge'
import { Carregando } from '../design/components/Carregando'
import { ErrorState } from '../design/components/ErrorState'
import { CampoData } from '../design/components/CampoData'
import { useToast } from '../design/components/Toast'
import './lixeira.css'

const quando = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })
const FILTROS: { id: TipoLixeira | 'todos'; rotulo: string }[] = [
  { id: 'todos', rotulo: 'Tudo' }, { id: 'cliente', rotulo: 'Clientes' }, { id: 'caso', rotulo: 'Casos' }, { id: 'tarefa', rotulo: 'Tarefas' },
]

/** Nome de quem fez, pela equipe do escritório; "você" para quem está vendo. */
function useNomes() {
  const api = useApi()
  const { perfil } = useSessao()
  const eq = useQuery({ queryKey: ['equipe', perfil?.escritorioId], queryFn: () => api.equipe(), enabled: !!perfil, staleTime: 10 * 60_000 })
  return (email: string | null) => {
    if (!email) return 'alguém da equipe'
    if (perfil && email.toLowerCase() === perfil.email.toLowerCase()) return 'você'
    return eq.data?.find((p) => p.email.toLowerCase() === email.toLowerCase())?.nome ?? email
  }
}

function LinhaLixeira({ i, nome, restaurando, aoRestaurar }: { i: ItemLixeira; nome: string; restaurando: boolean; aoRestaurar: () => void }) {
  const fora = expirado(i.em)
  return (
    <li className="lx-item" data-fora={fora ? 'sim' : undefined}>
      <Badge tone="neutral">{rotuloTipo(i.tipo)}</Badge>
      <span className="lx-texto">
        <strong>{i.titulo}</strong>
        {i.detalhe && <span className="muted">{i.detalhe}</span>}
        <span className="lx-quem">Excluído por {nome} em <span className="num">{quando.format(new Date(i.em))}</span></span>
      </span>
      <span className="lx-acao">
        <span className="lx-resta num" data-fim={fora ? 'sim' : undefined}>{textoRestante(i.em)}</span>
        <Button size="sm" variant="secondary" disabled={restaurando} onClick={aoRestaurar} aria-label={`Restaurar ${i.titulo}`}>Restaurar</Button>
      </span>
    </li>
  )
}

/** Lixeira: clientes, casos e tarefas excluídos nos últimos 90 dias, com Restaurar. Depois disso continuam guardados, mas só o fundador traz de volta. */
export function Lixeira() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const nomeDe = useNomes()
  const fundador = !!perfil?.code
  const gestor = perfil?.papel === 'master' || fundador
  const [antigos, setAntigos] = useState(false)
  const [filtro, setFiltro] = useState<TipoLixeira | 'todos'>('todos')
  const q = useQuery({ queryKey: ['lixeira', perfil?.escritorioId, antigos], queryFn: () => api.lixeira(antigos), enabled: !!perfil })
  const restaurar = useMutation({
    mutationFn: (i: ItemLixeira) => api.lixeiraRestaurar(i.tipo, i.id),
    onSuccess: (_r, i) => { toast(`${rotuloTipo(i.tipo)} restaurado: ${i.titulo}.`); void qc.invalidateQueries() },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const { dentro, fora } = useMemo(() => separarLixeira((q.data ?? []).filter((i) => filtro === 'todos' || i.tipo === filtro)), [q.data, filtro])

  return (
    <div className="hv-panel-body lx">
      <p className="muted lx-intro">{gestor ? 'O que a equipe excluiu' : 'O que você excluiu'} fica aqui por 90 dias. Restaurar devolve o item ao lugar de antes.</p>
      <div className="lx-filtros" role="group" aria-label="Filtrar a lixeira">
        {FILTROS.map((f) => <button key={f.id} type="button" className="lx-chip" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>{f.rotulo}</button>)}
        {fundador && <label className="lx-antigos"><input type="checkbox" checked={antigos} onChange={(e) => setAntigos(e.target.checked)} /> Mostrar os de mais de 90 dias</label>}
      </div>
      {q.isLoading && <Carregando texto="Abrindo a lixeira…" />}
      {q.isError && <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} />}
      {q.isSuccess && dentro.length === 0 && fora.length === 0 && <p className="lx-vazia">A lixeira está vazia.</p>}
      {dentro.length > 0 && (
        <ul className="lx-lista" aria-label="Itens na lixeira">
          {dentro.map((i) => <LinhaLixeira key={`${i.tipo}:${i.id}`} i={i} nome={nomeDe(i.quem)} restaurando={restaurar.isPending} aoRestaurar={() => restaurar.mutate(i)} />)}
        </ul>
      )}
      {fora.length > 0 && (
        <>
          <h3 className="lx-sub">Mais de 90 dias (só o fundador vê)</h3>
          <ul className="lx-lista" aria-label="Itens com mais de 90 dias">
            {fora.map((i) => <LinhaLixeira key={`${i.tipo}:${i.id}`} i={i} nome={nomeDe(i.quem)} restaurando={restaurar.isPending} aoRestaurar={() => restaurar.mutate(i)} />)}
          </ul>
        </>
      )}
    </div>
  )
}

/** Auditoria: quem fez o quê e quando no escritório. Só o gestor vê; ninguém edita nem apaga. */
export function Auditoria() {
  const api = useApi()
  const { perfil } = useSessao()
  const nomeDe = useNomes()
  const [f, setF] = useState<FiltroAuditoria>({})
  const q = useInfiniteQuery({
    queryKey: ['auditoria', perfil?.escritorioId, f],
    queryFn: ({ pageParam }) => api.auditoria({ ...f, antes: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (ult) => (ult.itens.length >= POR_PAGINA_AUDITORIA ? ult.itens[ult.itens.length - 1]!.em : undefined),
    enabled: !!perfil,
  })
  const primeira = q.data?.pages[0]
  const itens = q.data?.pages.flatMap((p) => p.itens) ?? []
  const mudar = (k: keyof FiltroAuditoria, v: string) => setF((x) => ({ ...x, [k]: v || null }))
  const filtrando = !!(f.quem || f.tipo || f.de || f.ate)

  return (
    <div className="hv-panel-body au">
      <div className="au-filtros">
        <label>Pessoa
          <select className="hv-input" value={f.quem ?? ''} onChange={(e) => mudar('quem', e.target.value)}>
            <option value="">Todas</option>
            {(primeira?.pessoas ?? []).map((p) => <option key={p} value={p}>{nomeDe(p) === 'você' ? `Você (${p})` : nomeDe(p)}</option>)}
          </select>
        </label>
        <label>Tipo
          <select className="hv-input" value={f.tipo ?? ''} onChange={(e) => mudar('tipo', e.target.value)}>
            <option value="">Todos</option>
            {(primeira?.tipos ?? []).map((t) => <option key={t} value={t}>{rotuloTipo(t)}</option>)}
          </select>
        </label>
        <div className="au-campo"><label htmlFor="au-de">De</label><CampoData id="au-de" valor={f.de ?? ''} aoMudar={(v) => mudar('de', v)} /></div>
        <div className="au-campo"><label htmlFor="au-ate">Até</label><CampoData id="au-ate" valor={f.ate ?? ''} aoMudar={(v) => mudar('ate', v)} /></div>
        {filtrando && <Button size="sm" variant="ghost" onClick={() => setF({})}>Limpar filtros</Button>}
      </div>
      {q.isLoading && <Carregando texto="Carregando a auditoria…" />}
      {q.isError && <ErrorState message={(q.error as Error).message} onRetry={() => q.refetch()} />}
      {q.isSuccess && itens.length === 0 && <p className="lx-vazia">{filtrando ? 'Nada com esses filtros.' : 'Nenhum registro ainda.'}</p>}
      {itens.length > 0 && (
        <ol className="au-lista" aria-label="Registros da auditoria">
          {itens.map((a, n) => (
            <li key={`${a.em}-${n}`} className="au-item">
              <span className="au-quando num">{quando.format(new Date(a.em))}</span>
              <span className="au-texto">
                <strong>{nomeDe(a.quem) === 'você' ? 'Você' : nomeDe(a.quem) === a.quem ? a.nome : nomeDe(a.quem)}</strong> {a.acao}
                {(a.alvoNome || a.alvo) && <span className="muted"> · {rotuloTipo(a.tipo)}: {a.alvoNome ?? a.alvo}</span>}
                {!a.alvoNome && !a.alvo && <span className="muted"> · {rotuloTipo(a.tipo)}</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
      {q.hasNextPage && <Button variant="secondary" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{q.isFetchingNextPage ? 'Carregando…' : 'Ver mais antigos'}</Button>}
    </div>
  )
}
