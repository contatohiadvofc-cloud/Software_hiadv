// Documentos pedidos ao cliente: a equipe pede aqui, o cliente envia pelo Meu Processo (foto ou PDF) e a equipe confere.
import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { LIMITE_DETALHE_PEDIDO, LIMITE_TITULO_PEDIDO, NOMES_STATUS_PEDIDO, validarPedido, type PedidoDocumento } from '../data/pedidos'
import { dataTela } from '../data/publicacoes'
import { Panel } from '../design/components/Panel'
import { Button } from '../design/components/Button'
import { Field } from '../design/components/Field'
import { CampoData } from '../design/components/CampoData'
import { Badge } from '../design/components/Badge'
import { Carregando } from '../design/components/Carregando'
import { ErrorState } from '../design/components/ErrorState'
import { useToast } from '../design/components/Toast'

const TOM: Record<PedidoDocumento['status'], 'info' | 'warning' | 'success' | 'neutral'> = { aberta: 'neutral', enviada: 'warning', reenviar: 'info', conferida: 'success' }
const tamanho = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

function Pedido({ p, chave }: { p: PedidoDocumento; chave: unknown[] }) {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const [motivo, setMotivo] = useState<string | null>(null)
  const atualizar = () => qc.invalidateQueries({ queryKey: chave })
  const conferir = useMutation({
    mutationFn: (ok: boolean) => api.pedidoConferir(p.id, ok, ok ? null : (motivo ?? '').trim()),
    onSuccess: (_, ok) => { toast(ok ? 'Documento aceito.' : 'Pedido de novo ao cliente, com o motivo.'); setMotivo(null); void atualizar() },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const cancelar = useMutation({ mutationFn: () => api.pedidoCancelar(p.id), onSuccess: () => { toast('Pedido cancelado.'); void atualizar() }, onError: (e) => toast((e as Error).message, 'danger') })
  async function abrir(caminho: string) {
    try { const url = await api.pedidoArquivoLink(caminho); if (url) window.open(url, '_blank', 'noopener'); else toast('Na prévia os arquivos são de exemplo e não abrem.') }
    catch (e) { toast((e as Error).message, 'danger') }
  }
  return (
    <li className="fin-linha pedido-linha" data-status={p.status}>
      <div className="fin-texto">
        <span className="fin-titulo">{p.titulo} <Badge tone={TOM[p.status]}>{NOMES_STATUS_PEDIDO[p.status]}</Badge></span>
        {p.detalhe && <span className="fin-sub">{p.detalhe}</span>}
        <span className="fin-sub num">Pedido em {dataTela(p.criadoEm.slice(0, 10))}{p.prazo ? ` · prazo ${dataTela(p.prazo)}` : ''}{p.enviadoEm ? ` · enviado em ${dataTela(p.enviadoEm.slice(0, 10))}` : ''}</span>
        {p.status === 'reenviar' && p.motivo && <span className="fin-sub">Motivo enviado ao cliente: {p.motivo}</span>}
        {p.arquivos.length > 0 && (
          <ul className="pedido-arquivos">
            {p.arquivos.map((a) => <li key={a.id}><button type="button" className="hv-link" onClick={() => void abrir(a.caminho)}>{a.nome}</button> <span className="muted">{tamanho(a.tamanho)}</span></li>)}
          </ul>
        )}
        {motivo !== null && (
          <form className="ficha-form" onSubmit={(e) => { e.preventDefault(); if (!motivo.trim()) return; conferir.mutate(false) }}>
            <Field label="O que o cliente precisa corrigir" maxLength={300} value={motivo} placeholder="Ex.: a foto ficou tremida, mande de novo com mais luz" onChange={(e) => setMotivo(e.target.value)} />
            <div><Button type="submit" size="sm" disabled={!motivo.trim()} loading={conferir.isPending}>Pedir de novo</Button><Button size="sm" variant="ghost" onClick={() => setMotivo(null)}>Voltar</Button></div>
          </form>
        )}
      </div>
      {motivo === null && (
        <div className="catalogo-linha">
          {p.status === 'enviada' && <>
            <Button size="sm" loading={conferir.isPending} onClick={() => conferir.mutate(true)}>Aceitar</Button>
            <Button size="sm" variant="secondary" onClick={() => setMotivo('')}>Pedir de novo</Button>
          </>}
          {(p.status === 'aberta' || p.status === 'reenviar') && <Button size="sm" variant="ghost" loading={cancelar.isPending} onClick={() => cancelar.mutate()}>Cancelar pedido</Button>}
        </div>
      )}
    </li>
  )
}

export function DocumentosPedidos({ cliente }: { cliente: { id: string; nome: string } }) {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const { perfil } = useSessao()
  const chave = ['pedidos', perfil?.escritorioId, cliente.id]
  const q = useQuery({ queryKey: chave, queryFn: () => api.pedidos(cliente.id), enabled: !!perfil })
  const [novo, setNovo] = useState(false)
  const [titulo, setTitulo] = useState(''); const [detalhe, setDetalhe] = useState(''); const [prazo, setPrazo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const criar = useMutation({
    mutationFn: () => api.pedidoCriar(cliente.id, titulo, detalhe || null, prazo || null),
    onSuccess: () => { toast('Pedido criado. Ele aparece no Meu Processo do cliente.'); setTitulo(''); setDetalhe(''); setPrazo(''); setNovo(false); void qc.invalidateQueries({ queryKey: chave }) },
    onError: (e) => setErro((e as Error).message),
  })
  function enviar(e: FormEvent) { e.preventDefault(); const m = validarPedido(titulo, detalhe, prazo); setErro(m); if (!m) criar.mutate() }
  const lista = q.data ?? []
  const conferir = lista.filter((p) => p.status === 'enviada').length
  return (
    <Panel title={`Documentos pedidos${conferir ? ` (${conferir} para conferir)` : ''}`} labelId="cli-pedidos" action={!novo && <Button size="sm" onClick={() => { setErro(null); setNovo(true) }}>Pedir documento</Button>}>
      <p className="hv-panel-body muted">O cliente vê o pedido no Meu Processo e envia por foto ou PDF. Os arquivos ficam guardados na pasta do cliente, só para a equipe do escritório.</p>
      {novo && (
        <form className="ficha-form hv-panel-body" onSubmit={enviar} noValidate>
          <Field label="Qual documento" maxLength={LIMITE_TITULO_PEDIDO} value={titulo} placeholder="Ex.: Laudo do ortopedista" onChange={(e) => setTitulo(e.target.value)} />
          <Field label="Explicação para o cliente (opcional)" maxLength={LIMITE_DETALHE_PEDIDO} value={detalhe} placeholder="Ex.: foto legível, todas as páginas" onChange={(e) => setDetalhe(e.target.value)} />
          <div className="hv-field"><label htmlFor="pedido-prazo">Prazo (opcional)</label><CampoData id="pedido-prazo" valor={prazo} aoMudar={setPrazo} /></div>
          {erro && <p className="hv-error" role="alert">{erro}</p>}
          <div><Button type="submit" size="sm" loading={criar.isPending}>Criar pedido</Button><Button size="sm" variant="ghost" onClick={() => setNovo(false)}>Cancelar</Button></div>
        </form>
      )}
      {q.isLoading && <Carregando painel texto="Carregando…" />}
      {q.isError && <ErrorState onRetry={() => q.refetch()} />}
      {q.isSuccess && lista.length === 0 && !novo && <p className="hv-panel-body muted">Nenhum documento pedido a {cliente.nome}.</p>}
      {lista.length > 0 && <ul className="fin-lista">{lista.map((p) => <Pedido key={p.id} p={p} chave={chave} />)}</ul>}
    </Panel>
  )
}
