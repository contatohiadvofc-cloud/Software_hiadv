// Aba "Documentos" da ficha do caso: anexos da equipe, documentos enviados pelo cliente e autos, num lugar só.
// Abrir um documento passa pelo servidor, que registra quem abriu. A IA do escritório lê os documentos escolhidos.
import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { usePodeTela } from '../lib/podeTela'
import { useRecursos } from '../data/consultas'
import {
  CATEGORIAS, CATEGORIAS_SAUDE, categoriaPeloNome, conferirAnexo, percentualEspaco, planejarLeituraIA, tamanhoEspaco,
  type CategoriaAnexo, type DocumentoCaso,
} from '../data/anexos'
import { Button } from '../design/components/Button'
import { Badge } from '../design/components/Badge'
import { ErrorState } from '../design/components/ErrorState'
import { useToast } from '../design/components/Toast'
import { AssistenteIA } from './AssistenteIA'

const quando = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Sao_Paulo' })
const nomeCategoria = (c: CategoriaAnexo | null) => CATEGORIAS.find((x) => x.id === c)?.nome ?? null

function rotulo(d: DocumentoCaso): string {
  if (d.origem === 'cliente') return 'Enviado pelo cliente'
  if (d.origem === 'autos') return 'Autos'
  return nomeCategoria(d.categoria) ?? 'Documento'
}

export function DocumentosCaso({ casoId, cliente, dadosCaso }: { casoId: string; cliente: string; dadosCaso: Record<string, string | null | undefined> }) {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const { perfil } = useSessao()
  const pode = usePodeTela()
  const recursos = useRecursos()
  const chave = ['documentos-caso', perfil?.escritorioId, casoId]
  const q = useQuery({ queryKey: chave, queryFn: () => api.documentosCaso(casoId), enabled: !!perfil })
  const espaco = useQuery({ queryKey: ['espaco', perfil?.escritorioId], queryFn: () => api.espacoEscritorio(), enabled: !!perfil, staleTime: 60_000 })
  const arq = useRef<HTMLInputElement>(null)
  const [novo, setNovo] = useState<{ arquivo: File; categoria: CategoriaAnexo; saude: boolean } | null>(null)
  const [marcados, setMarcados] = useState<Set<string>>(new Set())
  const [ia, setIa] = useState<{ itens: { origem: DocumentoCaso['origem']; id: string }[]; nomes: string[]; fora: { nome: string; motivo: string }[] } | null>(null)
  const podeEnviar = pode('casos', 'editar')
  const podeIa = recursos.pode('ia') && pode('ia', 'criar')

  const atualizar = () => { void qc.invalidateQueries({ queryKey: chave }); void qc.invalidateQueries({ queryKey: ['espaco'] }) }
  const enviar = useMutation({
    mutationFn: (n: { arquivo: File; categoria: CategoriaAnexo; saude: boolean }) => api.anexoEnviar(casoId, n.arquivo, n.categoria, n.saude),
    onSuccess: () => { toast('Documento guardado no caso.'); setNovo(null); atualizar() },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const remover = useMutation({
    mutationFn: (id: string) => api.anexoRemover(id),
    onSuccess: () => { toast('Documento tirado da lista.'); atualizar() },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const autorizar = useMutation({
    mutationFn: (v: 'sim' | 'nao' | null) => api.clienteIaAutorizacao(casoId, v),
    onSuccess: () => { toast('Autorização registrada.'); void qc.invalidateQueries({ queryKey: chave }) },
    onError: (e) => toast((e as Error).message, 'danger'),
  })

  function escolher(f: File | undefined) {
    if (!f) return
    const erro = conferirAnexo(f, espaco.data)
    if (erro) { toast(erro, 'danger'); return }
    const categoria = categoriaPeloNome(f.name)
    setNovo({ arquivo: f, categoria, saude: CATEGORIAS_SAUDE.includes(categoria) })
  }
  async function abrir(d: DocumentoCaso) {
    const aba = window.open('', '_blank')
    if (aba) aba.opener = null
    try {
      const url = await api.documentoLink({ origem: d.origem, id: d.id })
      if (!url) { aba?.close(); toast('Arquivo não encontrado.', 'danger'); return }
      if (aba) aba.location.href = url; else window.location.assign(url)
    } catch (e) { aba?.close(); toast((e as Error).message, 'danger') }
  }
  function marcar(id: string) {
    setMarcados((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n })
  }
  function pedirIa(docs: DocumentoCaso[]) {
    const plano = planejarLeituraIA(docs)
    if (!plano.vao.length) { toast('Nenhum destes documentos pode ir à IA. Ela lê PDF e foto.', 'danger'); return }
    const nomes = plano.vao.map((i) => docs.find((d) => d.id === i.id)?.nome ?? 'Documento')
    setIa({ itens: plano.vao, nomes, fora: plano.fora })
  }

  const docs = q.data?.documentos ?? []
  const autorizacao = q.data?.iaAutorizacao ?? null
  const pct = percentualEspaco(espaco.data)
  const escolhidos = docs.filter((d) => marcados.has(d.id))

  return (
    <section className="docs-caso" aria-labelledby={`docs-${casoId}`}>
      <div className="pecas-cabeca">
        <h3 id={`docs-${casoId}`}>Documentos</h3>
        {podeEnviar && <Button size="sm" variant="secondary" onClick={() => arq.current?.click()}>Enviar documento</Button>}
        <input ref={arq} type="file" hidden aria-label="Escolher documento"
          accept="application/pdf,.pdf,image/jpeg,image/png,image/webp,image/heic,.heic,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={(e) => { escolher(e.target.files?.[0]); e.target.value = '' }} />
      </div>

      {espaco.data && espaco.data.limite > 0 && (
        <p className="docs-espaco muted num" data-alerta={pct >= 80 || undefined}>
          Espaço do escritório: {tamanhoEspaco(espaco.data.usado)} de {tamanhoEspaco(espaco.data.limite)} ({pct}%)
          {pct >= 100 ? '. Acabou: libere espaço ou peça um pacote extra.' : pct >= 80 ? '. Está acabando.' : ''}
        </p>
      )}

      {novo && (
        <form className="docs-novo" aria-label="Enviar documento" onSubmit={(e) => { e.preventDefault(); enviar.mutate(novo) }}>
          <p className="fin-titulo">{novo.arquivo.name} <span className="muted num">· {tamanhoEspaco(novo.arquivo.size)}</span></p>
          <label className="adm-campo"><span>Tipo de documento</span>
            <select className="hv-input" value={novo.categoria}
              onChange={(e) => { const c = e.target.value as CategoriaAnexo; setNovo({ ...novo, categoria: c, saude: novo.saude || CATEGORIAS_SAUDE.includes(c) }) }}>
              {CATEGORIAS.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select></label>
          <label className="docs-saude">
            <input type="checkbox" checked={novo.saude} disabled={CATEGORIAS_SAUDE.includes(novo.categoria)} onChange={(e) => setNovo({ ...novo, saude: e.target.checked })} />
            <span>Tem dado de saúde (o acesso fica registrado)</span>
          </label>
          <div className="catalogo-linha">
            <Button type="submit" size="sm" loading={enviar.isPending}>Guardar no caso</Button>
            <Button size="sm" variant="ghost" onClick={() => setNovo(null)}>Cancelar</Button>
          </div>
        </form>
      )}

      {q.isLoading && <p className="muted" role="status">Carregando os documentos…</p>}
      {q.isError && <ErrorState onRetry={() => q.refetch()} />}
      {q.isSuccess && docs.length === 0 && <p className="muted">Nenhum documento neste caso ainda.</p>}

      {docs.length > 0 && (
        <ul className="fin-lista docs-lista">
          {docs.map((d) => (
            <li key={`${d.origem}-${d.id}`} className="fin-linha">
              <div className="docs-item">
                {podeIa && <input type="checkbox" aria-label={`Escolher ${d.nome} para a IA`} checked={marcados.has(d.id)} onChange={() => marcar(d.id)} />}
                <div className="fin-texto">
                  <span className="fin-titulo">{d.nome}</span>
                  <span className="fin-sub num">
                    {rotulo(d)}{d.pedido ? ` · ${d.pedido}` : ''}{d.em ? ` · ${quando.format(new Date(d.em))}` : ''} · {tamanhoEspaco(d.tamanho)}
                  </span>
                </div>
              </div>
              <div className="catalogo-linha">
                {d.saude && <Badge tone="warning">Saúde</Badge>}
                <Button size="sm" onClick={() => void abrir(d)}>Abrir</Button>
                {d.origem === 'anexo' && podeEnviar && <Button size="sm" variant="ghost" loading={remover.isPending && remover.variables === d.id} onClick={() => remover.mutate(d.id)}>Tirar da lista</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}

      {podeIa && docs.length > 0 && (
        <div className="docs-ia">
          <label className="adm-campo"><span>O cliente autorizou o uso de IA?</span>
            <select className="hv-input" value={autorizacao ?? ''} disabled={!podeEnviar || autorizar.isPending}
              onChange={(e) => autorizar.mutate(e.target.value === 'sim' || e.target.value === 'nao' ? e.target.value : null)}>
              <option value="">Não informado</option><option value="sim">Sim, no termo assinado</option><option value="nao">Não autorizou</option>
            </select></label>
          {autorizacao === 'nao'
            ? <p className="muted">O cliente não autorizou. Os documentos dele não vão à IA.</p>
            : (
              <div className="catalogo-linha">
                <Button size="sm" variant="secondary" onClick={() => pedirIa(docs)}>Pedir à IA com todos</Button>
                {escolhidos.length > 0 && <Button size="sm" variant="secondary" onClick={() => pedirIa(escolhidos)}>Só os marcados ({escolhidos.length})</Button>}
              </div>
            )}
        </div>
      )}

      {ia && <AssistenteIA open onOpenChange={(v) => { if (!v) setIa(null) }} ctx={{
        acao: 'resumo_documento',
        cliente: { id: casoId, nome: cliente },
        casos: [{ id: casoId, descricao: 'Este caso', dados: dadosCaso }],
        documentos: ia,
      }} />}
    </section>
  )
}
