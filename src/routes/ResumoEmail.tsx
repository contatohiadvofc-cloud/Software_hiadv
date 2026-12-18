import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { emailDaSemana, emailDoDia, lerMeta, type MetaPessoa, type TipoResumo } from '../data/resumoEmail'
import { Button } from '../design/components/Button'
import { Dialog } from '../design/components/Dialog'
import { useToast } from '../design/components/Toast'
import { Carregando } from '../design/components/Carregando'
import { ErrorState } from '../design/components/ErrorState'

const APP = typeof location === 'undefined' ? 'https://hiadv.com.br/app.html' : `${location.origin}${location.pathname}`

/** Configurações › Seu acesso: ligar o resumo do dia (e, para o Gestor, o relatório da semana), com prévia e teste. */
export function ResumoPorEmail() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const q = useQuery({ queryKey: ['resumo-email', perfil?.email], queryFn: () => api.resumoConfig(), enabled: !!perfil })
  const [previa, setPrevia] = useState<TipoResumo | null>(null)
  const [marcado, setMarcado] = useState<{ diario: boolean; semanal: boolean } | null>(null)
  const salvar = useMutation({
    mutationFn: (p: { diario: boolean; semanal: boolean }) => { setMarcado(p); return api.resumoPrefsSalvar(p.diario, p.semanal) },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['resumo-email'] }); toast('Pronto. Vale a partir do próximo envio.') },
    onError: (e) => { setMarcado(null); toast((e as Error).message) },
  })
  if (q.isLoading) return <Carregando painel texto="Carregando…" />
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />
  if (!q.data) return <div className="hv-panel-body"><p className="muted">O envio por e-mail não está ligado neste servidor.</p></div>
  const c = { ...q.data, ...(marcado ?? {}) }
  return (
    <div className="hv-panel-body catalogo-pilha">
      <label className="alternar hv-check"><input type="checkbox" checked={c.diario} disabled={salvar.isPending}
        onChange={(e) => salvar.mutate({ diario: e.target.checked, semanal: c.semanal })} /> Resumo do dia, às 7h dos dias úteis</label>
      {c.gestor && <label className="alternar hv-check"><input type="checkbox" checked={c.semanal} disabled={salvar.isPending}
        onChange={(e) => salvar.mutate({ diario: c.diario, semanal: e.target.checked })} /> Relatório da semana, segunda às 7h</label>}
      <p className="hv-hint">Vai para {perfil?.email}. O e-mail leva só o tipo, as iniciais do cliente e a data.</p>
      <div className="catalogo-linha">
        <Button size="sm" variant="secondary" onClick={() => setPrevia('diario')}>Ver prévia do dia</Button>
        {c.gestor && <Button size="sm" variant="secondary" onClick={() => setPrevia('semanal')}>Ver prévia da semana</Button>}
      </div>
      {previa && <PreviaEmail tipo={previa} aoFechar={() => setPrevia(null)} />}
    </div>
  )
}

function PreviaEmail({ tipo, aoFechar }: { tipo: TipoResumo; aoFechar: () => void }) {
  const api = useApi()
  const toast = useToast()
  const q = useQuery({ queryKey: ['resumo-previa', tipo], queryFn: () => api.resumoPrevia(tipo), staleTime: 0 })
  const teste = useMutation({
    mutationFn: () => api.resumoTeste(tipo),
    onSuccess: () => toast('Enviado. Confira a sua caixa de entrada.'),
    onError: (e) => toast((e as Error).message),
  })
  const email = q.data ? (q.data.tipo === 'semanal' ? emailDaSemana(q.data, APP) : emailDoDia(q.data, APP)) : null
  return (
    <Dialog open onOpenChange={(v) => { if (!v) aoFechar() }} title={tipo === 'semanal' ? 'Prévia do relatório da semana' : 'Prévia do resumo do dia'}>
      <div className="hv-dialog-body catalogo-pilha">
      {q.isLoading && <Carregando texto="Montando a prévia…" />}
      {q.isError && <p className="hv-hint" role="alert">{(q.error as Error).message}</p>}
      {email && <>
        <p className="muted">Assunto: <strong>{email.assunto}</strong></p>
        <iframe className="resumo-previa" title="Prévia do e-mail" sandbox="" srcDoc={email.html} />
        <div className="catalogo-linha">
          <Button size="sm" loading={teste.isPending} onClick={() => teste.mutate()}>Enviar teste para mim</Button>
          <Button size="sm" variant="secondary" onClick={aoFechar}>Fechar</Button>
        </div>
      </>}
      </div>
    </Dialog>
  )
}

/** Configurações › Rotina da equipe (só o Gestor): metas da semana de cada pessoa, que aparecem no relatório semanal. */
export function MetasDaEquipe() {
  const api = useApi()
  const { perfil } = useSessao()
  const q = useQuery({ queryKey: ['resumo-email', perfil?.email], queryFn: () => api.resumoConfig(), enabled: !!perfil })
  if (q.isLoading) return <Carregando painel texto="Carregando…" />
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />
  if (!q.data) return <div className="hv-panel-body"><p className="muted">As metas dependem do envio por e-mail, que não está ligado neste servidor.</p></div>
  const metas = q.data.metas ?? []
  return (
    <div className="hv-panel-body">
      {metas.length === 0 ? <p className="muted">Ninguém ativo na equipe.</p> : (
        <ul className="metas-lista">{metas.map((m) => <LinhaMeta key={m.email} m={m} />)}</ul>
      )}
      <p className="hv-hint">Deixe vazio para ficar sem meta. O relatório da semana compara o que cada um fez com a meta.</p>
    </div>
  )
}

function LinhaMeta({ m }: { m: MetaPessoa }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const [tarefas, setTarefas] = useState(m.tarefasSemana == null ? '' : String(m.tarefasSemana))
  const [prazo, setPrazo] = useState(m.noPrazoPct == null ? '' : String(m.noPrazoPct))
  const [erro, setErro] = useState<string | null>(null)
  const salvar = useMutation({
    mutationFn: (v: { t: number | null; p: number | null }) => api.metaSalvar(m.email, v.t, v.p),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['resumo-email'] }); toast(`Meta de ${m.nome} salva.`) },
    onError: (e) => setErro((e as Error).message),
  })
  const mudou = tarefas !== (m.tarefasSemana == null ? '' : String(m.tarefasSemana)) || prazo !== (m.noPrazoPct == null ? '' : String(m.noPrazoPct))
  function gravar() {
    setErro(null)
    const t = lerMeta(tarefas, 500), p = lerMeta(prazo, 100)
    if (t && typeof t === 'object') return setErro(`Tarefas: ${t.erro}`)
    if (p && typeof p === 'object') return setErro(`No prazo: ${p.erro}`)
    salvar.mutate({ t, p })
  }
  const id = m.email.replace(/[^a-z0-9]/gi, '-')
  return (
    <li className="metas-linha">
      <span className="metas-nome">{m.nome}</span>
      <div className="hv-field"><label htmlFor={`mt-${id}`}>Tarefas na semana</label>
        <input id={`mt-${id}`} className="hv-input num" inputMode="numeric" maxLength={3} placeholder="Sem meta" value={tarefas} onChange={(e) => { setTarefas(e.target.value.replace(/\D/g, '')); setErro(null) }} /></div>
      <div className="hv-field"><label htmlFor={`mp-${id}`}>% no prazo</label>
        <input id={`mp-${id}`} className="hv-input num" inputMode="numeric" maxLength={3} placeholder="Sem meta" value={prazo} onChange={(e) => { setPrazo(e.target.value.replace(/\D/g, '')); setErro(null) }} /></div>
      <Button size="sm" variant="secondary" disabled={!mudou} loading={salvar.isPending} onClick={gravar}>Salvar</Button>
      {erro && <p className="hv-hint metas-erro" role="alert">{erro}</p>}
    </li>
  )
}
