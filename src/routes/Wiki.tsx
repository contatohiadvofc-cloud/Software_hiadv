import { Carregando } from '../design/components/Carregando'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { usePodeTela } from '../lib/podeTela'
import { useAreas } from '../data/consultas'
import {
  ABA_ARQUIVOS, TIPOS_BIBLIOTECA, EXTENSOES_BIBLIOTECA, casaWiki, dadoRealNoTexto, etiquetasDe, lerEtiquetas, naAba, pastasDe, situacaoPacote, tamanhoTela, validarArquivo,
  type AbaWiki, type ItemBiblioteca, type NovoItemBiblioteca, type TipoBiblioteca,
} from '../data/escritorio'
import { resumoWiki } from '../data/textoWiki'
import { Panel } from '../design/components/Panel'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { Button } from '../design/components/Button'
import { Dialog } from '../design/components/Dialog'
import { useToast } from '../design/components/Toast'
import { GerarDocumentoDialog } from './GerarDocumento'
import { TextoWiki } from './TextoWiki'
import { VARIAVEIS } from '../data/modelos'

const VAZIO: NovoItemBiblioteca = { tipo: 'tese', titulo: '', area: '', peca: '', conteudo: '', link: '', pasta: '', etiquetas: [] }
const PECAS = ['Kit do cliente', 'Requerimento administrativo', 'Petição inicial', 'Quesitos', 'Manifestação sobre laudo', 'Réplica', 'Recurso', 'Contestação']
const usavel = (b: ItemBiblioteca) => b.tipo === 'modelo' && (!!b.conteudo?.trim() || /\.docx$/i.test(b.arquivoNome ?? ''))
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const ABAS: Array<{ id: AbaWiki; rotulo: string }> = [...TIPOS_BIBLIOTECA.map((t) => ({ id: t.tipo as AbaWiki, rotulo: t.plural })), { id: 'arquivos', rotulo: ABA_ARQUIVOS.rotulo }]
const itemDaUrl = () => new URLSearchParams(window.location.search).get('item')?.replace(/^"|"$/g, '') ?? null

function Pacotes() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const q = useQuery({ queryKey: ['pacotes', perfil?.escritorioId], queryFn: () => api.pacotes(), enabled: !!perfil })
  const adicionar = useMutation({
    mutationFn: (slug: string) => api.adicionarPacote(slug),
    onSuccess: (n) => {
      toast(n > 0 ? `${n} roteiros adicionados à sua Wiki. Edite à vontade: a cópia é do seu escritório.` : 'Esses roteiros já estavam na sua Wiki.')
      qc.invalidateQueries({ queryKey: ['pacotes'] }); qc.invalidateQueries({ queryKey: ['biblioteca'] })
    },
    onError: (e) => toast((e as Error).message),
  })
  if (!q.isSuccess || q.data.length === 0) return null
  return (
    <Panel title="Roteiros prontos do HiAdv" labelId="h-pacotes">
      <p className="hv-panel-body muted">Passo a passo de cada peça, com documentos de entrada, estrutura e cuidados. Ao adicionar, o escritório recebe uma cópia para ajustar ao seu jeito; os agentes também usam esses roteiros.</p>
      <ul className="pacotes">
        {q.data.map((p) => {
          const s = situacaoPacote(p)
          return (
            <li key={p.slug} className="pacote">
              <div className="pacote-cabeca">
                <h3>{p.nome} <span className="muted">· {p.itens} roteiros</span></h3>
                <Button size="sm" variant={s.pronto ? 'ghost' : 'secondary'} disabled={s.pronto || adicionar.isPending} onClick={() => adicionar.mutate(p.slug)}>{s.botao}</Button>
              </div>
              <p className="muted">{p.descricao}</p>
              <details><summary>Ver a lista</summary><ul className="pacote-lista">{p.titulos.map((t) => <li key={t}>{t}</li>)}</ul></details>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}

/** Histórico do item: versões anteriores, com Restaurar para quem edita. */
function Historico({ item, aoFechar, podeEditar }: { item: ItemBiblioteca | null; aoFechar: () => void; podeEditar: boolean }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const [vendo, setVendo] = useState<string | null>(null)
  const q = useQuery({ queryKey: ['wiki-versoes', perfil?.escritorioId, item?.id], queryFn: () => api.versoesWiki(item!.id), enabled: !!item })
  const restaurar = useMutation({
    mutationFn: (v: string) => api.restaurarWiki(v),
    onSuccess: () => { toast('Versão restaurada. A anterior ficou no histórico.'); qc.invalidateQueries({ queryKey: ['biblioteca'] }); qc.invalidateQueries({ queryKey: ['wiki-versoes'] }); aoFechar() },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  return (
    <Dialog open={!!item} onOpenChange={(v) => { if (!v) { setVendo(null); aoFechar() } }} title="Histórico">
      <div className="hv-dialog-body catalogo-pilha">
        {q.isLoading && <Carregando texto="Carregando…" />}
        {q.isError && <ErrorState onRetry={() => q.refetch()} />}
        {q.isSuccess && q.data.length === 0 && <p className="muted">Ainda não há versões anteriores. Elas aparecem aqui quando alguém muda o texto.</p>}
        {q.isSuccess && q.data.length > 0 && (
          <ul className="wiki-versoes">
            {q.data.map((v) => (
              <li key={v.id}>
                <div className="wiki-versao-cabeca">
                  <span><strong className="num">{quando(v.salvoEm)}</strong>{v.salvoPor && <span className="muted"> · {v.salvoPor}</span>}</span>
                  <span className="biblioteca-acoes">
                    <Button size="sm" variant="ghost" aria-expanded={vendo === v.id} onClick={() => setVendo(vendo === v.id ? null : v.id)}>{vendo === v.id ? 'Esconder' : 'Ver'}</Button>
                    {podeEditar && <Button size="sm" variant="secondary" disabled={restaurar.isPending} onClick={() => restaurar.mutate(v.id)} aria-label={`Restaurar a versão de ${quando(v.salvoEm)}`}>Restaurar</Button>}
                  </span>
                </div>
                {v.titulo !== item?.titulo && <p className="muted">Título: {v.titulo}</p>}
                {vendo === v.id && (v.conteudo?.trim() ? <TextoWiki texto={v.conteudo} /> : <p className="muted">Sem texto{v.arquivoNome ? ` (arquivo ${v.arquivoNome})` : ''}.</p>)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  )
}

export function Wiki() {
  const api = useApi()
  const { perfil } = useSessao()
  const pode = usePodeTela()
  const qc = useQueryClient()
  const toast = useToast()
  const areas = useAreas()
  const gestor = perfil?.papel === 'master' || !!perfil?.code
  const podeCriar = pode('documentos', 'criar')
  const podeEditar = pode('documentos', 'editar')
  const podeRetirar = pode('documentos', 'excluir')
  const [escolhida, setAba] = useState<AbaWiki | null>(null)
  const [filtro, setFiltro] = useState('')
  const [pasta, setPasta] = useState('')
  const [etiqueta, setEtiqueta] = useState<string | null>(null)
  const [lendoId, setLendoId] = useState<string | null>(itemDaUrl)
  const [aberto, setAberto] = useState<{ id: string | null } | null>(null)
  const [form, setForm] = useState<NovoItemBiblioteca>(VAZIO)
  const [etqTexto, setEtqTexto] = useState('')
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [avisado, setAvisado] = useState(false)
  const [retirando, setRetirando] = useState<ItemBiblioteca | null>(null)
  const [usando, setUsando] = useState<ItemBiblioteca | null>(null)
  const [historico, setHistorico] = useState<ItemBiblioteca | null>(null)
  const chave = ['biblioteca', perfil?.escritorioId]
  const q = useQuery({ queryKey: chave, queryFn: () => api.biblioteca(), enabled: !!perfil })
  const todos = useMemo(() => q.data ?? [], [q.data])
  const nomeArea = (a: string | null) => (a ? areas.data?.find((x) => x.area === a)?.nome ?? a : 'Todas as áreas')
  const lendo = todos.find((b) => b.id === lendoId) ?? null
  const pastas = useMemo(() => pastasDe(todos), [todos])
  const etiquetas = useMemo(() => etiquetasDe(todos), [todos])
  // Sem escolha ainda: abre na primeira aba que tem itens (Teses, se houver).
  const aba: AbaWiki = escolhida ?? (ABAS.find((a) => todos.some((b) => naAba(b, a.id)))?.id ?? 'tese')
  const ajuda = aba === 'arquivos' ? ABA_ARQUIVOS.ajuda : TIPOS_BIBLIOTECA.find((t) => t.tipo === aba)!.ajuda
  const nomeAba = aba === 'arquivos' ? ABA_ARQUIVOS.rotulo : TIPOS_BIBLIOTECA.find((t) => t.tipo === aba)!.plural

  // Vindo do Ctrl K (?item=…): abre na aba do item e mostra a página.
  useEffect(() => { if (lendo && lendoId === itemDaUrl()) setAba(lendo.tipo) }, [lendo?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const itens = useMemo(() => todos.filter((b) => naAba(b, aba) && (!pasta || b.pasta === pasta) && (!etiqueta || b.etiquetas.includes(etiqueta)) && casaWiki(b, filtro)), [todos, aba, pasta, etiqueta, filtro])
  const contagem = (a: AbaWiki) => todos.filter((b) => naAba(b, a)).length

  const salvar = useMutation({
    mutationFn: () => api.salvarBiblioteca(aberto!.id, { ...form, etiquetas: lerEtiquetas(etqTexto) }, arquivo),
    onSuccess: () => { toast(aberto?.id ? 'Página atualizada.' : 'Incluído na Wiki.'); setAberto(null); qc.invalidateQueries({ queryKey: chave }); qc.invalidateQueries({ queryKey: ['wiki-versoes'] }) },
    onError: (e) => { setErro((e as Error).message); qc.invalidateQueries({ queryKey: chave }) },
  })
  const retirar = useMutation({
    mutationFn: (id: string) => api.retirarBiblioteca(id),
    onSuccess: () => { toast('Item retirado da Wiki.'); setRetirando(null); setLendoId(null); qc.invalidateQueries({ queryKey: chave }) },
    onError: (e) => toast(`Não foi possível: ${(e as Error).message}`, 'danger'),
  })
  const abrirArquivo = useMutation({
    mutationFn: (caminho: string) => api.linkArquivo(caminho),
    onSuccess: (url) => window.open(url, '_blank', 'noopener'),
    onError: (e) => toast((e as Error).message, 'danger'),
  })

  function novo() {
    setForm({ ...VAZIO, tipo: aba === 'arquivos' ? 'referencia' : aba, pasta }); setEtqTexto(etiqueta ?? ''); setArquivo(null); setErro(null); setAvisado(false); setAberto({ id: null })
  }
  function editar(b: ItemBiblioteca) {
    setForm({ tipo: b.tipo, titulo: b.titulo, area: b.area ?? '', peca: b.peca ?? '', conteudo: b.conteudo ?? '', link: b.link ?? '', pasta: b.pasta ?? '', etiquetas: b.etiquetas })
    setEtqTexto(b.etiquetas.join(', ')); setArquivo(null); setErro(null); setAvisado(false); setAberto({ id: b.id })
  }
  function enviar(e: FormEvent) {
    e.preventDefault()
    if (form.titulo.trim().length < 2) return setErro('Dê um título.')
    if (arquivo) { const m = validarArquivo(arquivo); if (m) return setErro(m) }
    if (form.link.trim() && !/^https?:\/\//i.test(form.link.trim())) return setErro('O link deve começar com http:// ou https://.')
    if (!aberto?.id && !arquivo && !form.link.trim() && !form.conteudo.trim()) return setErro('Anexe um arquivo, escreva o texto ou informe um link.')
    if (form.pasta.trim().length > 60) return setErro('O nome da pasta vai até 60 caracteres.')
    const real = form.tipo === 'modelo' ? dadoRealNoTexto(form.conteudo) : null
    if (real && !avisado) { setAvisado(true); return setErro(`O texto tem ${real}. No modelo, use as variáveis entre chaves para não guardar dado de cliente. Toque em Salvar de novo para manter assim.`) }
    setErro(null); salvar.mutate()
  }

  return (
    <div className="pagina">
      <div className="pagina-cabeca">
        <div><h1>Wiki</h1><p className="muted">Teses, modelos e procedimentos do escritório. Os agentes só usam o que estiver aqui.</p></div>
        {podeCriar && <div className="pagina-acoes"><Button onClick={novo}>Incluir</Button></div>}
      </div>

      <div className="etapas-abas biblioteca-abas" role="tablist" aria-label="Tipo">
        {ABAS.map((t) => (
          <button key={t.id} type="button" role="tab" className="etapa-aba" aria-selected={aba === t.id} onClick={() => setAba(t.id)}>
            {t.rotulo} <span className="etapa-aba-n">{contagem(t.id)}</span>
          </button>
        ))}
      </div>
      <p className="muted biblioteca-ajuda">{ajuda}</p>
      <div className="wiki-filtros">
        <div className="hv-field filtro-largo">
          <label htmlFor="bib-filtro" className="sr-only">Buscar na Wiki</label>
          <input id="bib-filtro" className="hv-input" type="search" placeholder="Buscar no título, no texto ou nas etiquetas" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
        </div>
        {pastas.length > 0 && (
          <div className="hv-field">
            <label htmlFor="bib-pasta-filtro" className="sr-only">Pasta</label>
            <select id="bib-pasta-filtro" className="hv-input" value={pasta} onChange={(e) => setPasta(e.target.value)}>
              <option value="">Todas as pastas</option>
              {pastas.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        )}
      </div>
      {etiquetas.length > 0 && (
        <div className="wiki-etiquetas" role="group" aria-label="Etiquetas">
          {etiquetas.slice(0, 12).map((e) => (
            <button key={e} type="button" className="wiki-etiqueta" aria-pressed={etiqueta === e} onClick={() => setEtiqueta(etiqueta === e ? null : e)}>{e}</button>
          ))}
        </div>
      )}

      <Panel>
        {q.isLoading && <Carregando painel texto="Carregando…" />}
        {q.isError && <ErrorState onRetry={() => q.refetch()} />}
        {q.isSuccess && itens.length === 0 && <Empty title={filtro || pasta || etiqueta ? 'Nada encontrado.' : `Nenhum item em ${nomeAba.toLowerCase()} ainda.`}>{podeCriar ? 'Use “Incluir” para escrever o primeiro.' : undefined}</Empty>}
        {q.isSuccess && itens.length > 0 && (
          <ul className="seu-dia-lista">
            {itens.map((b) => (
              <li key={b.id} className="hv-row biblioteca-item">
                <span className="texto">
                  <button type="button" className="titulo wiki-abrir" onClick={() => setLendoId(b.id)}>{b.titulo}</button>
                  <span className="sub">{[nomeArea(b.area), b.pasta, b.peca, b.arquivoNome ? `${b.arquivoNome}${b.tamanho ? ` · ${tamanhoTela(b.tamanho)}` : ''}` : null].filter(Boolean).join(' · ')}</span>
                  {b.conteudo?.trim() && b.tipo !== 'modelo' && <span className="sub wiki-resumo">{resumoWiki(b.conteudo)}</span>}
                  {b.etiquetas.length > 0 && <span className="wiki-etiquetas-item">{b.etiquetas.map((e) => <span key={e} className="hv-badge">{e}</span>)}</span>}
                </span>
                <span className="biblioteca-acoes">
                  {usavel(b) && <Button size="sm" variant="secondary" onClick={() => setUsando(b)} aria-label={`Usar o modelo ${b.titulo} com um cliente`}>Usar</Button>}
                  {b.arquivo && <Button size="sm" variant="ghost" onClick={() => abrirArquivo.mutate(b.arquivo!)} aria-label={`Abrir arquivo de ${b.titulo}`}>Abrir</Button>}
                  {b.link && <a className="hv-btn" data-variant="ghost" data-size="sm" href={b.link} target="_blank" rel="noopener noreferrer" aria-label={`Abrir link de ${b.titulo}`}>Link</a>}
                  {podeEditar && <Button size="sm" variant="ghost" onClick={() => editar(b)} aria-label={`Editar ${b.titulo}`}>Editar</Button>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {gestor && aba === 'modelo' && <Pacotes />}
      <GerarDocumentoDialog aberto={!!usando} aoFechar={() => setUsando(null)} modelo={usando ?? undefined} />

      <Dialog open={!!lendo && !aberto && !historico && !retirando && !usando} onOpenChange={(v) => { if (!v) setLendoId(null) }} title={lendo?.titulo ?? 'Página'} variant="painel">
        {lendo && (
          <div className="hv-dialog-body wiki-pagina">
            <p className="muted wiki-meta">
              {[TIPOS_BIBLIOTECA.find((t) => t.tipo === lendo.tipo)?.rotulo, nomeArea(lendo.area), lendo.pasta, lendo.peca].filter(Boolean).join(' · ')}
              {lendo.atualizadoEm && <> · <span className="num">atualizado em {quando(lendo.atualizadoEm)}</span></>}
            </p>
            {lendo.etiquetas.length > 0 && <p className="wiki-etiquetas-item">{lendo.etiquetas.map((e) => <span key={e} className="hv-badge">{e}</span>)}</p>}
            {lendo.conteudo?.trim() ? <TextoWiki texto={lendo.conteudo} /> : <p className="muted">Sem texto. {lendo.arquivo || lendo.arquivoNome ? 'Abra o arquivo.' : ''}</p>}
            <div className="catalogo-linha wiki-pagina-acoes">
              {usavel(lendo) && <Button onClick={() => setUsando(lendo)}>Usar o modelo</Button>}
              {lendo.arquivo && <Button variant="secondary" onClick={() => abrirArquivo.mutate(lendo.arquivo!)}>Abrir arquivo</Button>}
              {lendo.link && <a className="hv-btn" data-variant="secondary" href={lendo.link} target="_blank" rel="noopener noreferrer">Abrir link</a>}
              {podeEditar && <Button variant="ghost" onClick={() => editar(lendo)}>Editar</Button>}
              <Button variant="ghost" onClick={() => setHistorico(lendo)}>Histórico</Button>
              {podeRetirar && <Button variant="ghost" onClick={() => setRetirando(lendo)}>Retirar</Button>}
            </div>
          </div>
        )}
      </Dialog>

      <Historico item={historico} aoFechar={() => setHistorico(null)} podeEditar={podeEditar} />

      <Dialog open={!!aberto} onOpenChange={(v) => !v && setAberto(null)} title={aberto?.id ? 'Editar página' : 'Incluir na Wiki'}>
        <form className="hv-dialog-body catalogo-pilha" onSubmit={enviar} noValidate>
          <div className="ficha-campos">
            <div className="hv-field">
              <label htmlFor="bib-tipo">Tipo</label>
              <select id="bib-tipo" className="hv-input" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as TipoBiblioteca })}>
                {TIPOS_BIBLIOTECA.map((t) => <option key={t.tipo} value={t.tipo}>{t.rotulo}</option>)}
              </select>
            </div>
            <div className="hv-field">
              <label htmlFor="bib-area">Área</label>
              <select id="bib-area" className="hv-input" value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })}>
                <option value="">Todas as áreas</option>
                {(areas.data ?? []).map((a) => <option key={a.area} value={a.area}>{a.nome}</option>)}
              </select>
            </div>
          </div>
          <div className="hv-field">
            <label htmlFor="bib-titulo">Título</label>
            <input id="bib-titulo" className="hv-input" maxLength={200} value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} />
          </div>
          <div className="ficha-campos">
            <div className="hv-field">
              <label htmlFor="bib-pasta">Pasta</label>
              <input id="bib-pasta" className="hv-input" list="bib-pastas" maxLength={60} placeholder="Ex.: Auxílio-acidente" value={form.pasta} onChange={(e) => setForm({ ...form, pasta: e.target.value })} />
              <datalist id="bib-pastas">{pastas.map((p) => <option key={p} value={p} />)}</datalist>
            </div>
            <div className="hv-field">
              <label htmlFor="bib-etiquetas">Etiquetas</label>
              <input id="bib-etiquetas" className="hv-input" placeholder="INSS, perícia" value={etqTexto} onChange={(e) => setEtqTexto(e.target.value)} aria-describedby="bib-etiquetas-dica" />
              <span id="bib-etiquetas-dica" className="hv-hint">Separe por vírgula, até 10.</span>
            </div>
          </div>
          {form.tipo === 'modelo' && (
            <div className="hv-field">
              <label htmlFor="bib-peca">Para qual documento</label>
              <input id="bib-peca" className="hv-input" list="bib-pecas" value={form.peca} onChange={(e) => setForm({ ...form, peca: e.target.value })} />
              <datalist id="bib-pecas">{PECAS.map((p) => <option key={p} value={p} />)}</datalist>
            </div>
          )}
          <div className="hv-field">
            <label htmlFor="bib-conteudo">{form.tipo === 'jurisprudencia' ? 'Ementa' : 'Texto'} (opcional se houver arquivo)</label>
            <textarea id="bib-conteudo" className="hv-input textarea" rows={10} value={form.conteudo} onChange={(e) => { setForm({ ...form, conteudo: e.target.value }); setAvisado(false) }} aria-describedby="bib-conteudo-dica" />
            <span id="bib-conteudo-dica" className="hv-hint">## para subtítulo, - para lista, 1. para passos, **negrito**. Links viram clicáveis.</span>
          </div>
          {form.tipo === 'modelo' && (
            <details className="bib-variaveis">
              <summary>Variáveis para preencher sozinho (no texto ou no Word)</summary>
              <p className="hv-hint">Escreva a variável entre chaves duplas. Ao usar o modelo com um cliente, o HiAdv troca pelos dados dele.</p>
              <ul>{VARIAVEIS.map((v) => <li key={v.chave}><code>{`{{${v.chave}}}`}</code> {v.rotulo}</li>)}</ul>
            </details>
          )}
          <div className="hv-field">
            <label htmlFor="bib-arquivo">Arquivo {aberto?.id ? '(envie outro para substituir)' : '(Word, PDF, ODT, RTF ou texto)'}</label>
            <input id="bib-arquivo" type="file" className="hv-input" accept={EXTENSOES_BIBLIOTECA.join(',')} onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
          </div>
          <div className="hv-field">
            <label htmlFor="bib-link">Link (inteiro teor ou fonte)</label>
            <input id="bib-link" className="hv-input" inputMode="url" placeholder="https://" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} />
          </div>
          {erro && <p className="hv-error" role="alert">{erro}</p>}
          <div className="catalogo-linha">
            <Button type="submit" disabled={salvar.isPending}>{salvar.isPending ? 'Salvando…' : 'Salvar'}</Button>
            <Button variant="ghost" onClick={() => setAberto(null)}>Cancelar</Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={!!retirando} onOpenChange={(v) => !v && setRetirando(null)} title="Retirar da Wiki">
        {retirando && (
          <div className="hv-dialog-body catalogo-pilha">
            <p><b>{retirando.titulo}</b> deixa de aparecer na Wiki e os agentes param de usá-lo. O registro fica guardado e pode ser restaurado pelo suporte.</p>
            <div className="catalogo-linha">
              <Button variant="danger" disabled={retirar.isPending} onClick={() => retirar.mutate(retirando.id)}>Retirar</Button>
              <Button variant="ghost" onClick={() => setRetirando(null)}>Cancelar</Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  )
}
