// Aba "Autos" do processo: abrir o sistema do tribunal, anexar o PDF baixado e ler as versões dentro do HiAdv.
import { useRef, useState, type DragEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { autosDesatualizados, conferirAutos, sistemaDoProcesso, tamanhoTela, type VersaoAutos } from '../data/autos'
import { numeroProcessoTela } from '../data/processos'
import { Panel } from '../design/components/Panel'
import { Button } from '../design/components/Button'
import { Badge } from '../design/components/Badge'
import { Dialog } from '../design/components/Dialog'
import { Carregando } from '../design/components/Carregando'
import { ErrorState } from '../design/components/ErrorState'
import { useToast } from '../design/components/Toast'

const quando = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export function AutosProcesso({ processo, ultimoAndamento }: { processo: { id: string; numeroCnj: string | null }; ultimoAndamento: string | null }) {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const { perfil } = useSessao()
  const chave = ['autos', perfil?.escritorioId, processo.id]
  const q = useQuery({ queryKey: chave, queryFn: () => api.autos(processo.id), enabled: !!perfil })
  const arq = useRef<HTMLInputElement>(null)
  const [sobre, setSobre] = useState(false)
  const [lendo, setLendo] = useState<{ v: VersaoAutos; url: string } | null>(null)
  const sistema = sistemaDoProcesso(processo.numeroCnj)
  const numero = numeroProcessoTela(processo.numeroCnj)
  const enviar = useMutation({
    mutationFn: (f: File) => api.autosEnviar(processo.id, f),
    onSuccess: () => { toast('Autos anexados ao processo.'); void qc.invalidateQueries({ queryKey: chave }) },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const remover = useMutation({ mutationFn: (id: string) => api.autosRemover(id), onSuccess: () => { toast('Versão tirada da lista.'); void qc.invalidateQueries({ queryKey: chave }) }, onError: (e) => toast((e as Error).message, 'danger') })
  function escolher(f: File | undefined) { if (!f) return; const erro = conferirAutos(f); if (erro) { toast(erro, 'danger'); return } enviar.mutate(f) }
  function soltar(e: DragEvent) { e.preventDefault(); setSobre(false); escolher(e.dataTransfer.files?.[0]) }
  async function abrirTribunal() {
    if (processo.numeroCnj) { try { await navigator.clipboard.writeText(numero); toast(`Número ${numero} copiado. Cole na busca do tribunal.`) } catch { /* sem área de transferência */ } }
    if (sistema) window.open(sistema.url, '_blank', 'noopener')
  }
  async function ler(v: VersaoAutos) {
    try { const url = await api.autosLink(v.caminho); if (url) setLendo({ v, url }); else toast('Arquivo não encontrado.', 'danger') } catch (e) { toast((e as Error).message, 'danger') }
  }
  const versoes = q.data ?? []
  const velho = autosDesatualizados(versoes, ultimoAndamento)
  return (
    <Panel>
      <div className="autos-passos hv-panel-body">
        <div className="autos-passo">
          <strong>1. Baixe os autos no tribunal</strong>
          <p className="muted">{sistema ? `O número é copiado e o ${sistema.nome} abre numa nova aba. Entre com o seu login e baixe o processo completo em PDF.` : 'Copie o número e abra o sistema do tribunal com o seu login para baixar o processo completo em PDF.'}</p>
          <Button size="sm" variant="secondary" onClick={() => void abrirTribunal()}>{sistema ? `Abrir o ${sistema.nome}` : 'Copiar o número do processo'}</Button>
        </div>
        <div className="autos-passo">
          <strong>2. Anexe o PDF aqui</strong>
          <div className="autos-soltar" data-sobre={sobre || undefined} onDragOver={(e) => { e.preventDefault(); setSobre(true) }} onDragLeave={() => setSobre(false)} onDrop={soltar}>
            <p>Arraste o PDF para cá ou</p>
            <Button size="sm" loading={enviar.isPending} onClick={() => arq.current?.click()}>Escolher o PDF</Button>
            <input ref={arq} type="file" accept="application/pdf,.pdf" hidden aria-label="Escolher o PDF dos autos" onChange={(e) => { escolher(e.target.files?.[0]); e.target.value = '' }} />
            <p className="muted">Fica guardado só para a equipe do escritório. Até 200 MB.</p>
          </div>
        </div>
      </div>
      {velho && <p className="hv-hint hv-panel-body autos-aviso" role="status">Chegou andamento depois da última versão. Baixe os autos de novo para ficarem completos.</p>}
      {q.isLoading && <Carregando painel texto="Carregando…" />}
      {q.isError && <ErrorState onRetry={() => q.refetch()} />}
      {q.isSuccess && versoes.length === 0 && <p className="hv-panel-body muted">Nenhuma versão dos autos anexada ainda.</p>}
      {versoes.length > 0 && (
        <ul className="fin-lista">
          {versoes.map((v, i) => (
            <li key={v.id} className="fin-linha">
              <div className="fin-texto">
                <span className="fin-titulo">{v.nome} {i === 0 && <Badge tone="success">Mais recente</Badge>}</span>
                <span className="fin-sub num">{quando.format(new Date(v.criadoEm))} · {tamanhoTela(v.tamanho)}{v.paginas ? ` · ${v.paginas} páginas` : ''}</span>
              </div>
              <div className="catalogo-linha">
                <Button size="sm" onClick={() => void ler(v)}>Ler os autos</Button>
                <Button size="sm" variant="ghost" loading={remover.isPending} onClick={() => remover.mutate(v.id)}>Tirar da lista</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={!!lendo} onOpenChange={(o) => { if (!o) setLendo(null) }} title={lendo ? `Autos · ${lendo.v.nome}` : 'Autos'} variant="painel">
        {lendo && (
          <div className="autos-leitor">
            <iframe src={lendo.url} title={`Autos do processo ${numero}`} />
            <p className="hv-hint">Use Ctrl+F (ou a lupa do leitor) para buscar uma palavra nos autos. <a href={lendo.url} target="_blank" rel="noopener noreferrer" download={lendo.v.nome}>Baixar o PDF</a></p>
          </div>
        )}
      </Dialog>
    </Panel>
  )
}
