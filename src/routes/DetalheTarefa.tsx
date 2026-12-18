import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { usePodeTela } from '../lib/podeTela'
import { Dialog } from '../design/components/Dialog'
import { Button } from '../design/components/Button'
import { CampoData } from '../design/components/CampoData'
import { useToast } from '../design/components/Toast'
import { prazoAdiado, validarTarefaCampo, type Pessoa, type Tarefa } from '../data/tarefas'
import { dataBR } from '../data/datas'
import { ConferenciaPrazo } from './ConferenciaPrazo'
import { DICA_MENCAO, TextoComMencao } from '../design/components/TextoComMencao'
import { useMencionar, usePessoasMencao } from '../lib/mencionar'

const CHAVES = ['tarefas', 'seu-dia', 'atencao', 'cliente']

/**
 * Detalhe da tarefa (padrão ClickUp/ADVBOX): tocar na tarefa abre aqui.
 * Editar título, responsável, prazo e detalhe; adiar (+1 dia, +1 semana); reatribuir; concluir e excluir, os dois com "Desfazer".
 * Excluir não apaga: arquiva (hiadv28, hiadv_tarefa_arquivar) e o Desfazer traz de volta.
 */
export function DetalheTarefa({ tarefa, equipe, aoFechar }: { tarefa: Tarefa | null; equipe: Pessoa[]; aoFechar: () => void }) {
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
  const mencionaveis = usePessoasMencao()
  const mencionar = useMencionar()
  const titulo = useRef<HTMLInputElement>(null)
  const prazo = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (tarefa) { setR({ titulo: tarefa.titulo, detalhe: tarefa.detalhe ?? '', prazo: tarefa.prazo ?? '', responsavel: tarefa.responsavel ?? '' }); setErro(null); setConfirmar(false) }
  }, [tarefa])

  const atualizar = () => { for (const k of CHAVES) qc.invalidateQueries({ queryKey: [k] }) }
  const salvar = useMutation({
    mutationFn: (d: typeof r) => api.editarTarefa(tarefa!.id, d),
    onSuccess: (_x, d) => { atualizar(); void mencionar({ origem: 'tarefa', origemId: tarefa!.id, titulo: d.titulo, texto: d.detalhe, antes: tarefa?.detalhe ?? '' }); toast(d.prazo !== (tarefa?.prazo ?? '') && d.titulo === tarefa?.titulo && d.responsavel === (tarefa?.responsavel ?? '') ? `Prazo mudado para ${dataBR(d.prazo) || 'sem data'}.` : 'Tarefa salva.'); aoFechar() },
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
    <Dialog open={!!tarefa} onOpenChange={(v) => !v && aoFechar()} title={podeEditar ? 'Tarefa' : tarefa?.titulo ?? 'Tarefa'}>
      {tarefa && (
        <form className="hv-dialog-body catalogo-pilha" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); enviar() }}>
          {tarefa.fatal && <p className="tarefa-aviso-fatal">Prazo fatal: <span className="num">{dataBR(tarefa.prazo)}</span>. O prazo fatal não muda por aqui.</p>}
          {tarefa.fatal && <ConferenciaPrazo tarefa={tarefa} equipe={equipe} />}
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
              <label htmlFor="dt-prazo">Prazo</label>
              {podeEditar && !tarefa.fatal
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
            <TextoComMencao id="dt-detalhe" className="hv-input textarea" rows={4} maxLength={2000} valor={r.detalhe} disabled={!podeEditar} aoMudar={(v) => setR((x) => ({ ...x, detalhe: v }))} pessoas={mencionaveis} eu={perfil?.email} aria-describedby="dt-detalhe-dica" />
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
  )
}
