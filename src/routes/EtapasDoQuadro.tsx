import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import './linhaDoTempo.css'
import './etapas.css'
import { useApi, useSessao } from '../lib/contexto'
import { Button } from '../design/components/Button'
import { Badge } from '../design/components/Badge'
import { Dialog } from '../design/components/Dialog'
import { ErrorState } from '../design/components/ErrorState'
import { useToast } from '../design/components/Toast'
import { CartaoDoQuadro } from './CartaoDoQuadro'
import { bloqueioEtapa, moverNaOrdem, nomeDaEtapa, validarNomeEtapa, type EdicaoEtapa, type Etapa } from '../data/quadro'

/** Etapas do quadro como o escritório as vê (hiadv81). null = função ainda não ativada no servidor. */
export function useEtapasDoQuadro() {
  const api = useApi()
  const { perfil } = useSessao()
  return useQuery({ queryKey: ['etapas-lista', perfil?.escritorioId], queryFn: () => api.etapasLista(), enabled: !!perfil, staleTime: 5 * 60_000 })
}

const areaDoHash = () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('area')

/**
 * Configurações › Etapas do quadro: cada escritório monta o próprio fluxo.
 * Renomear muda só o nome que aparece (o histórico do caso fica como está); ocultar e excluir só sem casos na etapa.
 */
export function EtapasDoQuadro() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const q = useEtapasDoQuadro()
  const [area, setArea] = useState<string | null>(areaDoHash())
  const [edicao, setEdicao] = useState<EdicaoEtapa | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [excluir, setExcluir] = useState<Etapa | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const abertaPara = edicao ? edicao.status ?? 'nova' : null
  // O formulário fica embaixo da lista: ao abrir, ele vem para a vista e o nome ganha o foco.
  useEffect(() => {
    if (!abertaPara) return
    form.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
    form.current?.querySelector<HTMLInputElement>('#etapa-nome')?.focus({ preventScroll: true })
  }, [abertaPara])

  const areas = q.data ?? []
  const atual = areas.find((a) => a.area === area) ?? areas[0]
  useEffect(() => { setEdicao(null); setErro(null) }, [atual?.area])

  const depois = () => {
    qc.invalidateQueries({ queryKey: ['etapas-lista'] })
    qc.invalidateQueries({ queryKey: ['quadro'] })
    qc.invalidateQueries({ queryKey: ['etapas-escritorio'] })
    qc.invalidateQueries({ queryKey: ['ficha'] })
  }
  const falhou = (e: unknown) => toast((e as Error).message, 'danger')
  const salvar = useMutation({
    mutationFn: (e: EdicaoEtapa) => api.etapaSalvar(e),
    onSuccess: (_s, e) => { depois(); toast(e.status ? 'Etapa salva.' : 'Etapa criada.'); setEdicao(null) },
    onError: (e) => setErro((e as Error).message),
  })
  const ordenar = useMutation({ mutationFn: (v: { area: string; ordem: string[] }) => api.etapasOrdenar(v.area, v.ordem), onSuccess: depois, onError: falhou })
  const ocultar = useMutation({
    mutationFn: (v: { area: string; e: Etapa }) => api.etapaOcultar(v.area, v.e.status, !v.e.oculta),
    onSuccess: (_x, v) => { depois(); toast(v.e.oculta ? `“${nomeDaEtapa(v.e)}” voltou ao quadro.` : `“${nomeDaEtapa(v.e)}” saiu do quadro.`) },
    onError: falhou,
  })
  const remover = useMutation({
    mutationFn: (v: { area: string; e: Etapa }) => api.etapaExcluir(v.area, v.e.status),
    onSuccess: (_x, v) => { depois(); toast(`Etapa “${nomeDaEtapa(v.e)}” excluída.`); setExcluir(null) },
    onError: (e) => { falhou(e); setExcluir(null) },
  })
  const ocupado = ordenar.isPending || ocultar.isPending || remover.isPending

  if (q.isLoading) return <div className="hv-panel-body"><p className="muted" role="status">Carregando as etapas…</p></div>
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />
  if (q.data === null) return <div className="hv-panel-body"><p className="muted">As etapas próprias do escritório aparecem aqui assim que a atualização do servidor for ativada.</p></div>
  if (!atual) return <div className="hv-panel-body"><p className="muted">Ligue uma área em “Áreas de atuação” para montar as etapas do quadro.</p></div>

  const etapas = [...atual.etapas].sort((a, b) => a.ordem - b.ordem)
  const mover = (e: Etapa, passo: -1 | 1) => { const ordem = moverNaOrdem(etapas, e.status, passo); if (ordem) ordenar.mutate({ area: atual.area, ordem }) }
  const tentar = (e: Etapa, acao: 'ocultar' | 'excluir') => {
    const b = acao === 'ocultar' && e.oculta ? null : bloqueioEtapa(e, etapas, acao)
    if (b) return toast(b, 'danger')
    if (acao === 'ocultar') ocultar.mutate({ area: atual.area, e })
    else setExcluir(e)
  }
  const editar = (e: Etapa | null) => {
    setErro(null)
    setEdicao(e ? { area: atual.area, status: e.status, nome: nomeDaEtapa(e), final: e.final, pedeMotivo: e.pedeMotivo } : { area: atual.area, nome: '', final: false, pedeMotivo: false })
  }
  function enviar(ev: FormEvent) {
    ev.preventDefault()
    if (!edicao) return
    const v = validarNomeEtapa(edicao.nome, etapas, edicao.status)
    if (v) return setErro(v)
    salvar.mutate(edicao)
  }
  const editando = edicao?.status ? etapas.find((e) => e.status === edicao.status) : null
  const padrao = !!editando && !editando.propria

  return (
    <div className="hv-panel-body tipos-tarefa etapas-quadro">
      {areas.length > 1 && (
        <div className="hv-field etapas-area">
          <label htmlFor="etapas-area">Área</label>
          <select id="etapas-area" className="hv-input" value={atual.area} onChange={(e) => setArea(e.target.value)}>
            {areas.map((a) => <option key={a.area} value={a.area}>{a.nome}</option>)}
          </select>
        </div>
      )}
      <p className="muted">O caso novo entra na primeira etapa. Renomear muda só o nome; o histórico do caso fica como está.</p>
      <ol className="tipos-lista etapas-lista" aria-label={`Etapas de ${atual.nome}`}>
        {etapas.map((e, i) => (
          <li key={e.status} data-inativo={e.oculta || undefined}>
            <span className="tipos-nome">
              <span className="num etapas-n" aria-hidden="true">{i + 1}</span>{nomeDaEtapa(e)}
              {e.final && <Badge tone="neutral">Encerra</Badge>}
              {e.pedeMotivo && <Badge tone="warning">Pede motivo</Badge>}
              {e.propria && <Badge tone="info">Do escritório</Badge>}
              {e.oculta && <Badge tone="neutral">Oculta</Badge>}
            </span>
            <span className="muted num">{(e.casos ?? 0) === 0 ? 'Nenhum caso' : `${e.casos} ${e.casos === 1 ? 'caso' : 'casos'}`}</span>
            <span className="tipos-acoes">
              <Button size="sm" variant="ghost" disabled={ocupado || i === 0} onClick={() => mover(e, -1)} aria-label={`Subir ${nomeDaEtapa(e)}`}>↑</Button>
              <Button size="sm" variant="ghost" disabled={ocupado || i === etapas.length - 1} onClick={() => mover(e, 1)} aria-label={`Descer ${nomeDaEtapa(e)}`}>↓</Button>
              <Button size="sm" variant="ghost" onClick={() => editar(e)} aria-label={`Editar ${nomeDaEtapa(e)}`}>Editar</Button>
              <Button size="sm" variant="ghost" disabled={ocupado} onClick={() => tentar(e, 'ocultar')} aria-label={`${e.oculta ? 'Mostrar' : 'Ocultar'} ${nomeDaEtapa(e)}`}>{e.oculta ? 'Mostrar' : 'Ocultar'}</Button>
              {e.propria && <Button size="sm" variant="ghost" disabled={ocupado} onClick={() => tentar(e, 'excluir')} aria-label={`Excluir ${nomeDaEtapa(e)}`}>Excluir</Button>}
            </span>
          </li>
        ))}
      </ol>
      {edicao ? (
        <form ref={form} className="catalogo-pilha tipos-form" onSubmit={enviar} noValidate aria-label={edicao.status ? 'Editar etapa' : 'Nova etapa'}>
          <div className="hv-field">
            <label htmlFor="etapa-nome">Nome da etapa</label>
            <input id="etapa-nome" className="hv-input" maxLength={40} value={edicao.nome} onChange={(e) => { setEdicao({ ...edicao, nome: e.target.value }); setErro(null) }} />
          </div>
          <label className="tipos-check"><input type="checkbox" checked={edicao.final} disabled={padrao} onChange={(e) => setEdicao({ ...edicao, final: e.target.checked })} /> Encerra o caso (pede confirmação ao mover)</label>
          <label className="tipos-check"><input type="checkbox" checked={edicao.pedeMotivo} disabled={padrao} onChange={(e) => setEdicao({ ...edicao, pedeMotivo: e.target.checked })} /> Pede o motivo ao mover</label>
          {padrao && <p className="hv-hint">Etapa padrão: dá para renomear, mudar a ordem e ocultar.</p>}
          {erro && <p className="hv-error" role="alert">{erro}</p>}
          <div className="catalogo-linha">
            <Button type="submit" disabled={salvar.isPending}>{salvar.isPending ? 'Salvando…' : edicao.status ? 'Salvar etapa' : 'Criar etapa'}</Button>
            <Button variant="ghost" onClick={() => setEdicao(null)}>Cancelar</Button>
          </div>
        </form>
      ) : <Button variant="secondary" onClick={() => editar(null)}>Nova etapa</Button>}
      <Dialog open={!!excluir} onOpenChange={(v) => !v && setExcluir(null)} title="Excluir etapa">
        {excluir && <>
          <p>A etapa “{nomeDaEtapa(excluir)}” sai do quadro de {atual.nome}. Nenhum caso está nela.</p>
          <div className="catalogo-linha">
            <Button variant="danger" disabled={remover.isPending} onClick={() => remover.mutate({ area: atual.area, e: excluir })}>{remover.isPending ? 'Excluindo…' : 'Excluir etapa'}</Button>
            <Button variant="ghost" onClick={() => setExcluir(null)}>Cancelar</Button>
          </div>
        </>}
      </Dialog>
      <CartaoDoQuadro area={atual.area} />
    </div>
  )
}
