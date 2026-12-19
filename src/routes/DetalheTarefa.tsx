import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { usePodeTela } from '../lib/podeTela'
import { Dialog } from '../design/components/Dialog'
import { Button } from '../design/components/Button'
import { CampoData } from '../design/components/CampoData'
import { useToast } from '../design/components/Toast'
import { aplicarTipo, prazoAdiado, rotuloCaso, validarInterno, validarTarefaCampo, type Pessoa, type Tarefa } from '../data/tarefas'
import { CampoTipoTarefa, useTiposTarefa } from './TipoTarefa'
import { dataBR } from '../data/datas'
import { ConferenciaPrazo } from './ConferenciaPrazo'
import { BotaoCopiarLink } from '../shell/Abas'
import './linhaDoTempo.css'
import { DICA_MENCAO, TextoComMencao } from '../design/components/TextoComMencao'
import { useMencionar, usePessoasMencao } from '../lib/mencionar'

// Carregada só quando alguém abre a ficha pela tarefa (e evita o ciclo FichaCaso → linha do tempo → tarefa).
const FichaCaso = lazy(() => import('./FichaCaso').then((m) => ({ default: m.FichaCaso })))

const CHAVES = ['tarefas', 'seu-dia', 'atencao', 'cliente', 'linha', 'vinculo']

/**
 * Detalhe da tarefa (padrão ClickUp/ADVBOX): tocar na tarefa abre aqui.
 * Editar título, responsável, prazo e detalhe; adiar (+1 dia, +1 semana); reatribuir; concluir e excluir, os dois com "Desfazer".
 * Excluir não apaga: arquiva (hiadv28, hiadv_tarefa_arquivar) e o Desfazer traz de volta.
 */
export function DetalheTarefa({ tarefa, equipe, aoFechar, dentroDoCaso }: { tarefa: Tarefa | null; equipe: Pessoa[]; aoFechar: () => void; /** aberta pela ficha do caso: não oferece abrir a ficha de novo */ dentroDoCaso?: boolean }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const pode = usePodeTela()
  const reg = { escritorioId: perfil?.escritorioId, responsavel: tarefa?.responsavel }
  const podeEditar = pode('tarefas', 'editar', reg)
  const podeExcluir = pode('tarefas', 'excluir', reg)
  const [r, setR] = useState({ titulo: '', detalhe: '', prazo: '', responsavel: '' })
  const [erro, setErro] = useState<{ campo: 'titulo' | 'prazo' | null; mensagem: string } | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const [tipoId, setTipoId] = useState<string | null>(null)
  const tipos = useTiposTarefa().data ?? null
  const [fichaAberta, setFichaAberta] = useState<{ id: string; nome: string } | null>(null)
  const mencionaveis = usePessoasMencao()
  const mencionar = useMencionar()
  const titulo = useRef<HTMLInputElement>(null)
  const prazo = useRef<HTMLInputElement>(null)

  useEffect(() => {
    // prazo fatal: o campo de data é o do prazo interno (o fatal fica fixo)
    if (tarefa) { setR({ titulo: tarefa.titulo, detalhe: tarefa.detalhe ?? '', prazo: (tarefa.fatal ? tarefa.interno ?? tarefa.prazo : tarefa.prazo) ?? '', responsavel: tarefa.responsavel ?? '' }); setTipoId(tarefa.tipoId ?? null); setErro(null); setConfirmar(false) }
  }, [tarefa])

  const atualizar = () => { for (const k of CHAVES) qc.invalidateQueries({ queryKey: [k] }) }
  const salvar = useMutation({
    mutationFn: async (d: typeof r) => {
      if (tipoId !== (tarefa!.tipoId ?? null)) await api.definirTipoTarefa(tarefa!.id, tipoId)
      await api.editarTarefa(tarefa!.id, d)
    },
    onSuccess: (_x, d) => { atualizar(); void mencionar({ origem: 'tarefa', origemId: tarefa!.id, titulo: d.titulo, texto: d.detalhe, antes: tarefa?.detalhe ?? '' }); toast(tarefa?.fatal && d.prazo !== (tarefa.interno ?? tarefa.prazo ?? '') ? `Prazo interno mudado para ${dataBR(d.prazo)}.` : d.prazo !== (tarefa?.prazo ?? '') && d.titulo === tarefa?.titulo && d.responsavel === (tarefa?.responsavel ?? '') ? `Prazo mudado para ${dataBR(d.prazo) || 'sem data'}.` : 'Tarefa salva.'); aoFechar() },
    onError: (e) => setErro({ campo: null, mensagem: (e as Error).message }),
  })
  const status = useMutation({
    mutationFn: (v: { id: string; feita: boolean }) => api.mudarTarefa(v.id, v.feita ? 'feita' : 'aberta'),
    onSettled: atualizar,
    onError: (e) => toast(`Não foi possível atualizar: ${(e as Error).message}`, 'danger'),
  })
  const excluir = useMutation({
    mutationFn: (v: { id: string; desfazer: boolean }) => api.excluirTarefa(v.id, v.desfazer),
    onSettled: atualizar,
    onError: (e) => toast(`Não foi possível excluir: ${(e as Error).message}`, 'danger'),
  })

  function enviar(d = r) {
    const e = validarTarefaCampo({ titulo: d.titulo, responsavel: d.responsavel, prazo: d.prazo, detalhe: d.detalhe })
    if (e) { setErro(e); (e.campo === 'prazo' ? prazo : titulo).current?.focus(); return }
    const i = tarefa?.fatal ? validarInterno(d.prazo, tarefa.prazo) : null
    if (i) { setErro({ campo: 'prazo', mensagem: i }); prazo.current?.focus(); return }
    if (d.detalhe.length > 2000) { setErro({ campo: null, mensagem: 'O detalhe passou de 2000 caracteres.' }); return }
    salvar.mutate(d)
  }
  function concluir() {
    if (!tarefa) return
    const id = tarefa.id
    status.mutate({ id, feita: true }, { onSuccess: () => toast('Tarefa concluída.', 'neutral', { rotulo: 'Desfazer', fazer: () => status.mutate({ id, feita: false }) }) })
    aoFechar()
  }
  function apagar() {
    if (!tarefa) return
    const id = tarefa.id
    excluir.mutate({ id, desfazer: false }, { onSuccess: () => toast('Tarefa excluída.', 'neutral', { rotulo: 'Desfazer', fazer: () => excluir.mutate({ id, desfazer: true }) }) })
    aoFechar()
  }

  return (
    <>
    <Dialog open={!!tarefa} onOpenChange={(v) => !v && aoFechar()} title={podeEditar ? 'Tarefa' : tarefa?.titulo ?? 'Tarefa'}
      acoes={tarefa && <BotaoCopiarLink caminho={`/tarefas?abrir=${encodeURIComponent(tarefa.id)}`} oQue="da tarefa" />}>
      {tarefa && (
        <form className="hv-dialog-body catalogo-pilha" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); enviar() }}>
          {tarefa.fatal && <p className="tarefa-aviso-fatal">Prazo fatal: <span className="num">{dataBR(tarefa.prazo)}</span>{tarefa.interno && <> · interno: <span className="num">{dataBR(tarefa.interno)}</span></>}. O fatal não muda por aqui.</p>}
          {tarefa.fatal && <ConferenciaPrazo tarefa={tarefa} equipe={equipe} />}
          <CasoDaTarefa tarefaId={tarefa.id} podeEditar={podeEditar} dentroDoCaso={dentroDoCaso} aoAbrir={(id, nome) => { aoFechar(); setFichaAberta({ id, nome }) }} />
          <CampoTipoTarefa id="dt-tipo" valor={tipoId} desabilitado={!podeEditar} aoEscolher={(t) => {
            const n = aplicarTipo(r, t, tipos?.find((x) => x.id === tipoId) ?? null)
            setR(tarefa.fatal ? { ...n, prazo: r.prazo } : n); setTipoId(t?.id ?? null)
          }} />
          <div className="hv-field">
            <label htmlFor="dt-titulo">O que precisa ser feito</label>
            <input ref={titulo} id="dt-titulo" className="hv-input" value={r.titulo} maxLength={200} disabled={!podeEditar}
              aria-invalid={erro?.campo === 'titulo' || undefined} aria-describedby={erro?.campo === 'titulo' ? 'dt-erro' : undefined}
              onChange={(e) => { setR({ ...r, titulo: e.target.value }); if (erro?.campo === 'titulo') setErro(null) }} />
            {erro?.campo === 'titulo' && <p id="dt-erro" className="hv-error" role="alert">{erro.mensagem}</p>}
          </div>
          <div className="ficha-campos">
            <div className="hv-field">
              <label htmlFor="dt-resp">Responsável</label>
              <select id="dt-resp" className="hv-input" value={r.responsavel} disabled={!podeEditar} onChange={(e) => setR({ ...r, responsavel: e.target.value })}>
                <option value="">Equipe (sem responsável)</option>
                {equipe.map((p) => <option key={p.email} value={p.email}>{p.nome}</option>)}
              </select>
            </div>
            <div className="hv-field">
              <label htmlFor="dt-prazo">{tarefa.fatal ? 'Prazo interno' : 'Prazo'}</label>
              {podeEditar
                ? <CampoData ref={prazo} id="dt-prazo" valor={r.prazo} aoMudar={(v) => { setR({ ...r, prazo: v }); if (erro?.campo === 'prazo') setErro(null) }} invalido={erro?.campo === 'prazo'} descritoPor={erro?.campo === 'prazo' ? 'dt-erro-p' : undefined} />
                : <input id="dt-prazo" className="hv-input" value={dataBR(r.prazo) || 'Sem data'} disabled />}
              {erro?.campo === 'prazo' && <p id="dt-erro-p" className="hv-error" role="alert">{erro.mensagem}</p>}
            </div>
          </div>
          {podeEditar && !tarefa.fatal && (
            <div className="catalogo-linha" role="group" aria-label="Adiar">
              <Button size="sm" variant="secondary" disabled={salvar.isPending} onClick={() => enviar({ ...r, prazo: prazoAdiado(tarefa.prazo, 1) })}>Adiar 1 dia</Button>
              <Button size="sm" variant="secondary" disabled={salvar.isPending} onClick={() => enviar({ ...r, prazo: prazoAdiado(tarefa.prazo, 7) })}>Adiar 1 semana</Button>
            </div>
          )}
          <div className="hv-field">
            <label htmlFor="dt-detalhe">Detalhe e anotações</label>
            <TextoComMencao id="dt-detalhe" className="hv-input textarea" rows={9} maxLength={2000} valor={r.detalhe} disabled={!podeEditar} aoMudar={(v) => setR((x) => ({ ...x, detalhe: v }))} pessoas={mencionaveis} eu={perfil?.email} aria-describedby="dt-detalhe-dica" />
            {podeEditar && <p id="dt-detalhe-dica" className="hv-hint">{DICA_MENCAO}</p>}
          </div>
          {erro && !erro.campo && <p className="hv-error" role="alert">{erro.mensagem}</p>}
          {confirmar ? (
            <div className="tarefa-confirmar" role="alertdialog" aria-label="Confirmar exclusão">
              <p>Excluir “{tarefa.titulo}”? Ela sai das listas; dá para desfazer logo em seguida.</p>
              <div className="catalogo-linha">
                <Button variant="danger" onClick={apagar}>Excluir tarefa</Button>
                <Button variant="ghost" onClick={() => setConfirmar(false)}>Manter</Button>
              </div>
            </div>
          ) : (
            <div className="catalogo-linha tarefa-acoes">
              {podeEditar && <Button type="submit" disabled={salvar.isPending}>{salvar.isPending ? 'Salvando…' : 'Salvar'}</Button>}
              {podeEditar && <Button variant="secondary" onClick={concluir}>Concluir</Button>}
              {podeExcluir && <Button variant="ghost" onClick={() => setConfirmar(true)}>Excluir</Button>}
              {!podeEditar && <Button variant="ghost" onClick={aoFechar}>Fechar</Button>}
            </div>
          )}
        </form>
      )}
    </Dialog>
    {fichaAberta && <Suspense fallback={null}><FichaCaso casoId={fichaAberta.id} nome={fichaAberta.nome} aoFechar={() => setFichaAberta(null)} /></Suspense>}
    </>
  )
}

/** De qual caso é a tarefa (hiadv51): mostra, abre a ficha e deixa trocar. Sem a função no servidor, não aparece. */
function CasoDaTarefa({ tarefaId, podeEditar, dentroDoCaso, aoAbrir }: { tarefaId: string; podeEditar: boolean; dentroDoCaso?: boolean; aoAbrir: (id: string, nome: string) => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const q = useQuery({ queryKey: ['vinculo', perfil?.escritorioId, tarefaId], queryFn: () => api.tarefaVinculo(tarefaId) })
  const [trocando, setTrocando] = useState(false)
  const vincular = useMutation({
    mutationFn: (caso: string | null) => api.vincularTarefaCaso(tarefaId, caso),
    onSuccess: (_x, caso) => {
      for (const k of CHAVES) qc.invalidateQueries({ queryKey: [k] })
      setTrocando(false); toast(caso ? 'Tarefa ligada ao caso.' : 'Tarefa solta do caso.')
    },
    onError: (e) => toast(`Não foi possível trocar o caso: ${(e as Error).message}`, 'danger'),
  })
  const v = q.data
  if (!v) return null
  const caso = v.caso
  const outras = v.opcoes.filter((c) => c.id !== caso?.id)
  if (trocando) {
    return (
      <div className="tarefa-caso" role="group" aria-label="Trocar o caso da tarefa">
        <label htmlFor="dt-caso" className="sr-only">Caso</label>
        <select id="dt-caso" className="hv-input" defaultValue={caso?.id ?? ''} disabled={vincular.isPending}
          onChange={(e) => vincular.mutate(e.target.value || null)}>
          {!caso && <option value="">Escolha o caso…</option>}
          {caso && <option value={caso.id}>{rotuloCaso(caso)}</option>}
          {outras.map((c) => <option key={c.id} value={c.id}>{rotuloCaso(c)}</option>)}
          {caso && <option value="">Nenhum (tarefa solta do cliente)</option>}
        </select>
        <Button size="sm" variant="ghost" onClick={() => setTrocando(false)}>Cancelar</Button>
      </div>
    )
  }
  if (!caso) {
    return (
      <div className="tarefa-caso" data-vazio="">
        <span>Sem caso: tarefa solta{outras.length ? ' do cliente' : ''}.</span>
        {podeEditar && outras.length > 0 && <Button size="sm" variant="secondary" onClick={() => setTrocando(true)}>Ligar a um caso</Button>}
      </div>
    )
  }
  return (
    <div className="tarefa-caso">
      <span>Caso: <strong>{rotuloCaso(caso)}</strong></span>
      {!dentroDoCaso && <Button size="sm" variant="secondary" onClick={() => aoAbrir(caso.id, caso.cliente)}>Abrir a ficha</Button>}
      {podeEditar && <Button size="sm" variant="ghost" onClick={() => setTrocando(true)}>Trocar</Button>}
    </div>
  )
}
