import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { Dialog } from '../design/components/Dialog'
import { Button } from '../design/components/Button'
import { useToast } from '../design/components/Toast'
import { rotuloEtapa } from '../data/quadro'
import { nomeDe } from '../data/tarefas'
import { nomeLimpo } from '../data/clientes'
import { nomeProduto } from '../data/cadastro'
import { dataBR, type AlvoDia } from '../data/seuDia'
import { FichaCaso } from './FichaCaso'
import { BotaoCopiarLink } from '../shell/Abas'
import { focarAoMontar } from '../lib/foco'
import { ConferenciaPrazo } from './ConferenciaPrazo'
import { CampoData } from '../design/components/CampoData'
import { PericiaMedica } from './PericiaMedica'

/**
 * Detalhe de um item do "Seu dia" ou do "Precisa de atenção".
 * Tarefa: mostra tudo e conclui. Perícia/audiência/prazo: leva ao cliente e abre a ficha do caso (onde dá para editar).
 * Tarefa: edita título, detalhe, prazo e responsável (RPC tarefa_editar, hiadv24).
 */
export function DetalheDia({ alvo, aoFechar }: { alvo: AlvoDia | null; aoFechar: () => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const [caso, setCaso] = useState<{ id: string; nome: string } | null>(null)
  const eid = perfil?.escritorioId

  const tarefas = useQuery({ queryKey: ['tarefas', eid, null], queryFn: () => api.tarefas(null), enabled: !!perfil && !!alvo && alvo.origem === 'tarefa' && !!alvo.refId })
  const equipe = useQuery({ queryKey: ['equipe', eid], queryFn: () => api.equipe(), enabled: !!perfil && !!alvo, staleTime: 10 * 60_000 })
  const agenda = useQuery({ queryKey: ['agenda-detalhe', eid], queryFn: () => api.agenda(), enabled: !!perfil && !!alvo && (alvo.origem === 'pericia' || alvo.origem === 'audiencia'), staleTime: 60_000 })

  const tarefa = alvo?.origem === 'tarefa' && alvo.refId ? tarefas.data?.find((t) => t.id === alvo.refId) ?? null : null
  const comp = alvo && (alvo.origem === 'pericia' || alvo.origem === 'audiencia') && alvo.refId
    ? agenda.data?.find((c) => c.id === alvo.refId || c.id === `${alvo.origem === 'pericia' ? 'p' : 'a'}:${alvo.refId}`) ?? null : null
  const clienteId = alvo?.clienteId ?? comp?.clienteId ?? tarefa?.clienteId ?? null
  const cliente = useQuery({ queryKey: ['cliente', eid, clienteId], queryFn: () => api.cliente(clienteId!), enabled: !!perfil && !!clienteId })

  const concluir = useMutation({
    mutationFn: (v: { id: string; feita: boolean }) => api.mudarTarefa(v.id, v.feita ? 'feita' : 'aberta'),
    onSettled: () => { for (const k of ['tarefas', 'seu-dia', 'atencao', 'publicacoes']) qc.invalidateQueries({ queryKey: [k] }) },
    onSuccess: (_x, v) => {
      if (!v.feita) return
      toast('Tarefa concluída.', 'neutral', { rotulo: 'Desfazer', fazer: () => concluir.mutate({ id: v.id, feita: false }) })
      aoFechar()
    },
    onError: (e) => toast(`Não foi possível concluir: ${(e as Error).message}`, 'danger'),
  })

  const [editando, setEditando] = useState(false)
  const [rasc, setRasc] = useState({ titulo: '', detalhe: '', prazo: '', responsavel: '' })
  const [erro, setErro] = useState<string | null>(null)
  const editar = useMutation({
    mutationFn: (v: { id: string; d: typeof rasc }) => api.editarTarefa(v.id, v.d),
    onSuccess: () => {
      toast('Tarefa salva.')
      for (const k of ['tarefas', 'seu-dia', 'atencao']) qc.invalidateQueries({ queryKey: [k] })
      setEditando(false); aoFechar()
    },
    onError: (e) => setErro((e as Error).message),
  })
  function abrirEdicao() {
    if (!tarefa) return
    setRasc({ titulo: tarefa.titulo, detalhe: tarefa.detalhe ?? '', prazo: tarefa.prazo ?? '', responsavel: tarefa.responsavel ?? '' })
    setErro(null); setEditando(true)
  }
  function salvarEdicao(e: React.FormEvent) {
    e.preventDefault()
    if (!tarefa) return
    if (rasc.titulo.trim().length < 2) return setErro('Escreva o que precisa ser feito.')
    if (rasc.titulo.length > 200) return setErro('O título passou de 200 caracteres.')
    if (rasc.detalhe.length > 2000) return setErro('O detalhe passou de 2000 caracteres.')
    editar.mutate({ id: tarefa.id, d: rasc })
  }

  // Perícia: o caso vem da ficha da perícia (hiadv86), quando o servidor tem.
  const fichaPericia = useQuery({ queryKey: ['pericia-ficha', eid, alvo?.refId], queryFn: () => api.periciaFicha(alvo!.refId!), enabled: !!perfil && alvo?.origem === 'pericia' && !!alvo.refId, retry: false })
  const casoDoAlvo = alvo?.casoId ?? fichaPericia.data?.casoId ?? null
  const casoInfo = casoDoAlvo ? cliente.data?.casos.find((k) => k.id === casoDoAlvo) ?? null : null
  const casos = cliente.data?.casos ?? []
  const nomeCliente = cliente.data ? nomeLimpo(cliente.data.cliente.nome) : comp ? nomeLimpo(comp.cliente) : null
  const dia = tarefa?.prazo ?? alvo?.dia ?? null
  const responsavel = tarefa ? nomeDe(tarefa.responsavel, equipe.data ?? []) : alvo?.quem || null
  const detalhe = tarefa?.detalhe ?? alvo?.sub ?? ''
  const local = comp?.local

  return (
    <>
      <Dialog open={!!alvo && !caso} onOpenChange={(v) => !v && aoFechar()} title={alvo?.titulo ?? ''} variant="painel"
        acoes={alvo?.refId && alvo.origem !== 'atencao' && <BotaoCopiarLink caminho={alvo.origem === 'tarefa' ? `/tarefas?abrir=${encodeURIComponent(alvo.refId)}` : `/agenda?abrir=${alvo.origem === 'pericia' ? 'p' : 'a'}:${encodeURIComponent(alvo.refId)}`} oQue={alvo.origem === 'pericia' ? 'da perícia' : alvo.origem === 'audiencia' ? 'da audiência' : 'da tarefa'} />}>
        {alvo && (
          <div className="hv-dialog-body ficha detalhe-dia">
            {editando && tarefa ? (
              <form className="ficha-form" onSubmit={salvarEdicao} noValidate>
                <div className="hv-field"><label htmlFor="td-titulo">Título</label><input id="td-titulo" className="hv-input" value={rasc.titulo} maxLength={200} ref={focarAoMontar} onChange={(e) => setRasc({ ...rasc, titulo: e.target.value })} /></div>
                <div className="hv-field"><label htmlFor="td-detalhe">Detalhe</label><textarea id="td-detalhe" className="hv-input textarea" rows={4} maxLength={2000} value={rasc.detalhe} onChange={(e) => setRasc({ ...rasc, detalhe: e.target.value })} /></div>
                <div className="hv-field"><label htmlFor="td-prazo">Prazo</label><CampoData id="td-prazo" valor={rasc.prazo} aoMudar={(v) => setRasc({ ...rasc, prazo: v })} /></div>
                <div className="hv-field"><label htmlFor="td-resp">Responsável</label>
                  <select id="td-resp" className="hv-input" value={rasc.responsavel} onChange={(e) => setRasc({ ...rasc, responsavel: e.target.value })}>
                    <option value="">Sem responsável</option>
                    {(equipe.data ?? []).map((p) => <option key={p.email} value={p.email}>{p.nome}</option>)}
                  </select></div>
                {erro && <p className="hv-error" role="alert">{erro}</p>}
                <div className="catalogo-linha"><Button type="submit" disabled={editar.isPending}>{editar.isPending ? 'Salvando…' : 'Salvar'}</Button><Button variant="ghost" onClick={() => setEditando(false)}>Cancelar</Button></div>
              </form>
            ) : (<>
            <dl className="ficha-campos">
              <div><dt>Tipo</dt><dd>{tarefa?.fatal ? 'Prazo fatal' : alvo.tipoRotulo}</dd></div>
              <div><dt>{alvo.origem === 'tarefa' || alvo.origem === 'atencao' ? 'Prazo' : 'Data'}</dt><dd>{dataBR(dia)}{alvo.hora ? ` às ${alvo.hora}` : ''}</dd></div>
              {responsavel && <div><dt>Responsável</dt><dd>{responsavel}</dd></div>}
              {nomeCliente && <div><dt>Cliente</dt><dd>{clienteId ? <Link to="/clientes/$id" params={{ id: clienteId }} className="hv-link" onClick={aoFechar}>{nomeCliente}</Link> : nomeCliente}</dd></div>}
              {casoDoAlvo && alvo.origem !== 'tarefa' && (
                <div><dt>Caso</dt><dd><button type="button" className="hv-link detalhe-dia-link" onClick={() => setCaso({ id: casoDoAlvo, nome: nomeCliente ?? alvo.titulo })}>
                  {casoInfo ? `${nomeProduto(casoInfo.produto) ?? 'Caso'} (${rotuloEtapa(casoInfo.status)})` : 'Abrir caso'}</button></dd></div>
              )}
              {local && <div><dt>Local</dt><dd>{local}</dd></div>}
              {detalhe && detalhe !== local && <div data-largo="true"><dt>{alvo.origem === 'tarefa' ? 'Detalhe' : 'Informações'}</dt><dd className="detalhe-dia-texto">{detalhe}</dd></div>}
            </dl>

            {tarefa?.fatal && <ConferenciaPrazo tarefa={tarefa} equipe={equipe.data ?? []} />}
            {alvo.origem === 'pericia' && alvo.refId && <PericiaMedica key={alvo.refId} periciaId={alvo.refId} />}
            {alvo.origem === 'tarefa' && alvo.refId && tarefas.isLoading && <p className="muted" role="status">Carregando a tarefa…</p>}
            {clienteId && cliente.isError && <p className="hv-error" role="alert">Não deu para carregar o cliente desta tarefa. {(cliente.error as Error)?.message}</p>}

            {((casoDoAlvo && alvo.origem === 'tarefa') || (!casoDoAlvo && casos.length > 0)) && (
              <section aria-labelledby="detalhe-casos">
                <h3 id="detalhe-casos">{casoDoAlvo || casos.length === 1 ? 'Caso' : 'Casos do cliente'}</h3>
                <ul className="seu-dia-lista">
                  {casoDoAlvo && <li><Button variant="secondary" size="sm" onClick={() => setCaso({ id: casoDoAlvo, nome: nomeCliente ?? alvo.titulo })}>Abrir caso e editar</Button></li>}
                  {!casoDoAlvo && casos.map((k) => (
                    <li key={k.id} className="detalhe-dia-caso">
                      <Button variant="secondary" size="sm" onClick={() => setCaso({ id: k.id, nome: nomeCliente ?? '' })}>
                        Abrir caso: {k.produto ?? 'Caso'} ({rotuloEtapa(k.status)})
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="catalogo-linha">
              {alvo.origem === 'tarefa' && tarefa && <Button variant="secondary" onClick={abrirEdicao}>Editar tarefa</Button>}
              {alvo.origem === 'tarefa' && tarefa && <Button disabled={concluir.isPending} onClick={() => concluir.mutate({ id: tarefa.id, feita: true })}>{concluir.isPending ? 'Concluindo…' : 'Concluir tarefa'}</Button>}
              {alvo.origem === 'tarefa' && <Link to="/tarefas" className="hv-link" onClick={aoFechar}>Ver em Tarefas</Link>}
              {clienteId && <Link to="/clientes/$id" params={{ id: clienteId }} className="hv-link" onClick={aoFechar}>Abrir cliente</Link>}
            </div>
            </>)}
          </div>
        )}
      </Dialog>
      <FichaCaso casoId={caso?.id ?? null} nome={caso?.nome ?? ''} aoFechar={() => { setCaso(null); aoFechar() }} />
    </>
  )
}
