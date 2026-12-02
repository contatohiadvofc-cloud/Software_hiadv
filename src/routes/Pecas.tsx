// Peças: rascunhos da Redatora para revisar, aprovar e encaminhar para protocolo (duas confirmações) ou protocolar à mão.
import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useApi, useSessao } from '../lib/contexto'
import { usePermissoes } from '../lib/acessos'
import { ROTULO_MINUTA, TOM_MINUTA, faltasDoTexto, nomeArquivoMinuta, podeAprovar, podeEditar, podeProtocolar, type Minuta, type ResumoProtocolo } from '../data/minutas'
import { Button } from '../design/components/Button'
import { Badge } from '../design/components/Badge'
import { Carregando } from '../design/components/Carregando'
import { Dialog } from '../design/components/Dialog'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { Panel } from '../design/components/Panel'
import { useToast } from '../design/components/Toast'
import './trabalho.css'

type Filtro = 'revisar' | 'aprovadas' | 'protocoladas' | 'todas'
const FILTROS: { id: Filtro; nome: string; ok: (m: Minuta) => boolean }[] = [
  { id: 'revisar', nome: 'Para revisar', ok: (m) => m.status === 'rascunho' || m.status === 'erro_envio' },
  { id: 'aprovadas', nome: 'Aprovadas', ok: (m) => m.status === 'aprovada' || m.status === 'enviando' || m.status === 'enviada' },
  { id: 'protocoladas', nome: 'Protocoladas', ok: (m) => m.status === 'protocolada' },
  { id: 'todas', nome: 'Todas', ok: () => true },
]
const dataCurta = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '')

function baixar(m: Minuta, texto: string) {
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = nomeArquivoMinuta(m); a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Duas confirmações: 1) confere o resumo; 2) marca "confirmo" e envia. */
function EnviarProtocolo({ m, aoFechar }: { m: Minuta; aoFechar: () => void }) {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const [confirmo, setConfirmo] = useState(false)
  const resumo = useQuery<ResumoProtocolo>({ queryKey: ['minuta-resumo', m.id], queryFn: () => api.minutaProtocoloResumo(m.id), retry: false })
  const enviar = useMutation({
    mutationFn: () => api.minutaProtocoloEnviar(m.id),
    onSuccess: (r) => { toast(r.ok ? (r.numero ? `Protocolado: ${r.numero}` : r.mensagem) : r.mensagem, r.ok ? undefined : 'danger'); qc.invalidateQueries({ queryKey: ['minutas'] }); aoFechar() },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  return (
    <Dialog open onOpenChange={(o) => { if (!o) aoFechar() }} title="Encaminhar para protocolo">
      <div className="hv-dialog-body catalogo-pilha">
        {resumo.isLoading && <Carregando linhas={3} texto="Conferindo…" />}
        {resumo.isError && <p className="hv-error" role="alert">{(resumo.error as Error).message}</p>}
        {resumo.data && <>
          <dl className="pecas-resumo">
            <dt>Peça</dt><dd>{resumo.data.titulo}</dd>
            <dt>Cliente</dt><dd>{resumo.data.cliente ?? '—'}</dd>
            <dt>Processo</dt><dd className="num">{resumo.data.processo ?? 'Inicial (sem número)'}</dd>
            <dt>Vai para</dt><dd>{resumo.data.destino}{resumo.data.sistema ? ` · ${resumo.data.sistema}` : ''}</dd>
          </dl>
          <label className="pecas-confirmo"><input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} /> Revisei a peça e autorizo o envio para protocolo.</label>
          <div className="pecas-acoes">
            <Button variant="ghost" onClick={aoFechar}>Cancelar</Button>
            <Button disabled={!confirmo} loading={enviar.isPending} onClick={() => enviar.mutate()}>Enviar para protocolo</Button>
          </div>
        </>}
      </div>
    </Dialog>
  )
}

function ProtocoloManual({ m, aoFechar }: { m: Minuta; aoFechar: () => void }) {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const [numero, setNumero] = useState('')
  const salvar = useMutation({
    mutationFn: () => api.minutaProtocoloManual(m.id, numero.trim()),
    onSuccess: () => { toast('Protocolo registrado.'); qc.invalidateQueries({ queryKey: ['minutas'] }); aoFechar() },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  return (
    <Dialog open onOpenChange={(o) => { if (!o) aoFechar() }} title="Registrar protocolo feito à mão">
      <form className="hv-dialog-body catalogo-pilha" onSubmit={(e) => { e.preventDefault(); salvar.mutate() }}>
        <label className="hv-field"><span>Número do protocolo</span><input className="hv-input num" value={numero} onChange={(e) => setNumero(e.target.value)} /></label>
        <div className="pecas-acoes"><Button variant="ghost" onClick={aoFechar}>Cancelar</Button><Button type="submit" disabled={numero.trim().length < 4} loading={salvar.isPending}>Registrar</Button></div>
      </form>
    </Dialog>
  )
}

function Editor({ m }: { m: Minuta }) {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const { pode } = usePermissoes()
  const { perfil } = useSessao()
  const juridico = perfil?.papel === 'master' || perfil?.papel === 'code' || pode('casos', 'editar')
  const [texto, setTexto] = useState(m.texto)
  const [dialogo, setDialogo] = useState<'protocolo' | 'manual' | null>(null)
  useEffect(() => { setTexto(m.texto) }, [m.id, m.texto])
  const mudou = texto !== m.texto
  const faltas = faltasDoTexto(texto)
  const ok = (msg: string) => { toast(msg); qc.invalidateQueries({ queryKey: ['minutas'] }) }
  const falha = (e: unknown) => toast((e as Error).message, 'danger')
  const salvar = useMutation({ mutationFn: () => api.minutaSalvar(m.id, texto), onSuccess: () => ok('Peça salva.'), onError: falha })
  const aprovar = useMutation({ mutationFn: async () => { if (mudou) await api.minutaSalvar(m.id, texto); await api.minutaAprovar(m.id) }, onSuccess: () => ok('Peça aprovada.'), onError: falha })
  const descartar = useMutation({ mutationFn: () => api.minutaDescartar(m.id), onSuccess: () => ok('Peça descartada.'), onError: falha })
  const editavel = podeEditar(m.status) && juridico
  return (
    <Panel>
      <div className="pecas-cabeca">
        <div><h2>{m.titulo}</h2><p className="muted">Gerada em {dataCurta(m.criadoEm)}{m.aprovadoPor ? ` · aprovada por ${m.aprovadoPor}` : ''}{m.protocoloNumero ? ` · protocolo ${m.protocoloNumero}` : ''}</p></div>
        <Badge tone={TOM_MINUTA[m.status]}>{ROTULO_MINUTA[m.status]}</Badge>
      </div>
      {m.protocoloMsg && m.status !== 'protocolada' && <p className={m.status === 'erro_envio' ? 'hv-error' : 'muted'}>{m.protocoloMsg}</p>}
      {faltas.length > 0 && <p className="pecas-faltas" role="status">Complete antes de aprovar: {faltas.join('; ')}.</p>}
      <textarea className="hv-input pecas-texto" aria-label="Texto da peça" value={texto} readOnly={!editavel} onChange={(e) => setTexto(e.target.value)} spellCheck />
      <div className="pecas-acoes">
        {editavel && <Button variant="secondary" disabled={!mudou} loading={salvar.isPending} onClick={() => salvar.mutate()}>Salvar</Button>}
        {editavel && (m.status === 'rascunho' || m.status === 'erro_envio') && <Button disabled={!podeAprovar({ status: m.status, texto })} loading={aprovar.isPending} onClick={() => aprovar.mutate()}>Aprovar peça</Button>}
        {juridico && podeProtocolar(m.status) && !mudou && <Button onClick={() => setDialogo('protocolo')}>Encaminhar para protocolo</Button>}
        {juridico && (podeProtocolar(m.status) || m.status === 'enviada') && !mudou && <Button variant="secondary" onClick={() => setDialogo('manual')}>Registrar protocolo manual</Button>}
        <Button variant="ghost" onClick={() => baixar(m, texto)}>Baixar texto</Button>
        <Button variant="ghost" onClick={() => navigator.clipboard?.writeText(texto).then(() => toast('Texto copiado.'), () => toast('Não foi possível copiar.', 'danger'))}>Copiar</Button>
        {editavel && <Button variant="danger" loading={descartar.isPending} onClick={() => { if (window.confirm('Descartar esta peça? Ela some da lista.')) descartar.mutate() }}>Descartar</Button>}
      </div>
      {dialogo === 'protocolo' && <EnviarProtocolo m={m} aoFechar={() => setDialogo(null)} />}
      {dialogo === 'manual' && <ProtocoloManual m={m} aoFechar={() => setDialogo(null)} />}
    </Panel>
  )
}

export function Pecas() {
  const api = useApi()
  const { perfil } = useSessao()
  const [filtro, setFiltro] = useState<Filtro>('revisar')
  const [sel, setSel] = useState<string | null>(null)
  const q = useQuery({ queryKey: ['minutas', perfil?.escritorioId], queryFn: () => api.minutas(), enabled: !!perfil })
  const titulo = <div className="pagina-cabeca"><div><h1>Peças</h1><p className="muted">Rascunhos da Redatora para revisar, aprovar e protocolar.</p></div></div>
  if (q.isLoading) return <>{titulo}<Carregando painel texto="Carregando peças…" /></>
  if (q.isError) return <>{titulo}<ErrorState onRetry={() => q.refetch()} /></>
  const todas = q.data ?? []
  if (!todas.length) return <>{titulo}<Panel><Empty title="Nenhuma peça ainda.">Ligue a Redatora em Configurações › Agentes e escolha o modelo. Quando o caso chegar à etapa com dados e checklist completos, o rascunho aparece aqui.</Empty></Panel></>
  const f = FILTROS.find((x) => x.id === filtro)!
  const lista = todas.filter(f.ok)
  const atual = todas.find((m) => m.id === sel) ?? lista[0] ?? null
  return (
    <>
      {titulo}
      <div className="segmentos" role="group" aria-label="Filtrar peças">
        {FILTROS.map((x) => <button key={x.id} type="button" aria-pressed={filtro === x.id} onClick={() => { setFiltro(x.id); setSel(null) }}>{x.nome} <span className="num">{todas.filter(x.ok).length}</span></button>)}
      </div>
      <div className="pecas-grade">
        <Panel>
          {lista.length === 0 ? <Empty title="Nada neste filtro." /> : (
            <ul className="pecas-lista">
              {lista.map((m) => (
                <li key={m.id}><button type="button" className="hv-row" aria-current={atual?.id === m.id ? 'true' : undefined} onClick={() => setSel(m.id)}>
                  <b>{m.cliente ?? 'Cliente'}</b><span className="muted">{m.titulo}</span><Badge tone={TOM_MINUTA[m.status]}>{ROTULO_MINUTA[m.status]}</Badge>
                </button></li>
              ))}
            </ul>
          )}
        </Panel>
        {atual && <Editor key={atual.id} m={atual} />}
      </div>
    </>
  )
}

/** Bloco da ficha do caso: peças deste caso e "Gerar peça agora". */
export function PecasDoCaso({ casoId }: { casoId: string }) {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const q = useQuery({ queryKey: ['minutas', 'caso', casoId], queryFn: () => api.minutas(casoId) })
  const gerar = useMutation({
    mutationFn: () => api.redatoraGerar(casoId),
    onSuccess: () => { toast('Rascunho pronto. Revise em Peças.'); qc.invalidateQueries({ queryKey: ['minutas'] }) },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  return (
    <section className="pecas-caso" aria-label="Peças do caso">
      <div className="pecas-cabeca"><h3>Peças</h3><Button size="sm" variant="secondary" loading={gerar.isPending} onClick={() => gerar.mutate()}>Gerar peça agora</Button></div>
      {q.data && q.data.length > 0
        ? <ul className="pecas-lista">{q.data.map((m) => <li key={m.id}><Link className="hv-row" to="/pecas"><span>{m.titulo}</span><Badge tone={TOM_MINUTA[m.status]}>{ROTULO_MINUTA[m.status]}</Badge></Link></li>)}</ul>
        : <p className="muted">Nenhuma peça deste caso. Com a Redatora ligada, o rascunho sai quando a etapa estiver completa.</p>}
    </section>
  )
}
