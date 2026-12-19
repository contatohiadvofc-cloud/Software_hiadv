import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import './parceiros.css'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { useAreas } from '../data/consultas'
import { nomeDaArea } from '../data/areas'
import { mascaraTelefone } from '../data/mascaras'
import { dataTela } from '../data/publicacoes'
import { diaSP } from '../data/seuDia'
import { lerValor, moeda } from '../data/financeiro'
import {
  aRepassar, erroDoTermo, mensagemRepasse, navegadorCurto, parceirosDaArea, percentualOutros, resumoCompartilhamento, textoTermo, totaisRateio, validarCompartilhamento,
  validarParceiro, validarRepasse, ROTULO_SITUACAO, type Compartilhamento, type EdicaoParceiro, type Parceiro, type RateioParceiro,
} from '../data/parceiros'
import type { Ficha } from '../data/ficha'
import { Button } from '../design/components/Button'
import { Badge } from '../design/components/Badge'
import { CampoData } from '../design/components/CampoData'
import { Dialog } from '../design/components/Dialog'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { Panel } from '../design/components/Panel'
import { useToast } from '../design/components/Toast'
import { Marca } from '../shell/Marca'

const gestorDe = (p: { papel?: string | null; code?: boolean } | null | undefined) => p?.papel === 'master' || !!p?.code
const pctTela = (n: number | null) => (n === null ? '' : `${String(n).replace('.', ',')}%`)

export function useParceiros(ativo = true) {
  const api = useApi()
  const { perfil } = useSessao()
  return useQuery({ queryKey: ['parceiros', perfil?.escritorioId], queryFn: () => api.parceiros(), enabled: !!perfil && ativo, retry: false, staleTime: 60_000 })
}

/** O compartilhamento valendo de quem entrou como parceiro (null para a equipe e o ADM). */
export function useMeuCompartilhamento(casoId: string): Compartilhamento | null {
  const api = useApi()
  const { perfil } = useSessao()
  const souParceiro = perfil?.papel === 'parceiro'
  const q = useQuery({ queryKey: ['caso-parceiros', perfil?.escritorioId, casoId], queryFn: () => api.casoParceiros(casoId), enabled: !!perfil && souParceiro, retry: false })
  return souParceiro ? (q.data?.[0] ?? null) : null
}

/* ---------------------------------------- Cadastro (Configurações) ---------------------------------------- */

const VAZIO: EdicaoParceiro = { nome: '', email: '', oab: '', telefone: '', areas: [], percentualPadrao: '', observacao: '' }
const paraEdicao = (p: Parceiro): EdicaoParceiro => ({
  id: p.id, nome: p.nome, email: p.email ?? '', oab: p.oab ?? '', telefone: p.telefone ? mascaraTelefone(p.telefone) : '', areas: [...p.areas],
  percentualPadrao: p.percentualPadrao === null ? '' : String(p.percentualPadrao).replace('.', ','), observacao: p.observacao ?? '',
})

/** Configurações › Equipe e acessos › Parceiros: quem divide casos com o escritório, por área. */
export function CadastroParceiros() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const q = useParceiros()
  const [editando, setEditando] = useState<EdicaoParceiro | null>(null)
  const [vendo, setVendo] = useState<Parceiro | null>(null)
  const ativar = useMutation({
    mutationFn: (v: { p: Parceiro; ativo: boolean }) => api.parceiroAtivar(v.p.id, v.ativo),
    onSuccess: (_r, v) => {
      qc.invalidateQueries({ queryKey: ['parceiros'] })
      toast(v.ativo ? `${v.p.nome} reativado.` : `${v.p.nome} desativado. Ele não vê mais nenhum caso.`, 'neutral', { rotulo: 'Desfazer', fazer: () => ativar.mutate({ p: v.p, ativo: !v.ativo }) })
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  if (q.isError) return <div className="hv-panel-body"><p className="muted">{(q.error as Error).message}</p></div>
  const lista = q.data ?? []
  return (
    <div className="hv-panel-body parc">
      <div className="parc-topo">
        <p className="muted">O parceiro vê só os casos que você compartilhar com ele, e nenhum outro.</p>
        <Button size="sm" onClick={() => setEditando({ ...VAZIO })}>Novo parceiro</Button>
      </div>
      {q.isLoading && <p className="muted" role="status">Carregando…</p>}
      {q.isSuccess && lista.length === 0 && <Empty title="Nenhum parceiro cadastrado.">Cadastre quem divide casos com o escritório.</Empty>}
      {lista.length > 0 && (
        <ul className="parc-lista">
          {lista.map((p) => (
            <li key={p.id} className="parc-linha" data-inativo={!p.ativo || undefined}>
              <div className="parc-texto">
                <strong>{p.nome}</strong>
                <span className="muted">{[p.oab, p.areas.map(nomeDaArea).join(', ') || 'Sem área ligada', p.percentualPadrao !== null ? `${pctTela(p.percentualPadrao)} padrão` : null].filter(Boolean).join(' · ')}</span>
                <span className="parc-selos">
                  {!p.ativo && <Badge tone="neutral">Desativado</Badge>}
                  {p.ativo && <Badge tone={p.temLogin ? 'success' : 'neutral'}>{p.temLogin ? 'Entra no HiAdv' : 'Sem login'}</Badge>}
                  {p.temLogin && <Badge tone={p.aceitouEm ? 'success' : 'warning'}>{p.aceitouEm ? `Sigilo aceito em ${dataTela(p.aceitouEm.slice(0, 10))}` : 'Sigilo não aceito'}</Badge>}
                  <span className="muted num">{p.casosAtivos === 1 ? '1 caso' : `${p.casosAtivos} casos`}</span>
                </span>
              </div>
              <div className="parc-acoes">
                <Button size="sm" variant="ghost" onClick={() => setEditando(paraEdicao(p))}>Editar</Button>
                {p.temLogin && <Button size="sm" variant="ghost" onClick={() => setVendo(p)}>Acessos</Button>}
                <Button size="sm" variant="ghost" loading={ativar.isPending && ativar.variables?.p.id === p.id} onClick={() => ativar.mutate({ p, ativo: !p.ativo })}>{p.ativo ? 'Desativar' : 'Reativar'}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="hv-hint">Para ele entrar no HiAdv, convide em Equipe e acessos com o papel Parceiro e o mesmo e-mail.</p>
      <EditarParceiro valor={editando} aoFechar={() => setEditando(null)} />
      <AcessosDoParceiro parceiro={vendo} aoFechar={() => setVendo(null)} />
    </div>
  )
}

function EditarParceiro({ valor, aoFechar }: { valor: EdicaoParceiro | null; aoFechar: () => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const areas = useAreas()
  const [p, setP] = useState<EdicaoParceiro>(VAZIO)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => { if (valor) { setP(valor); setErro(null) } }, [valor])
  const salvar = useMutation({
    mutationFn: (x: EdicaoParceiro) => api.parceiroSalvar(x),
    onSuccess: (_id, x) => { qc.invalidateQueries({ queryKey: ['parceiros'] }); toast(x.id ? 'Parceiro salvo.' : `${x.nome.trim()} cadastrado.`); aoFechar() },
    onError: (e) => setErro((e as Error).message),
  })
  const mudar = (m: Partial<EdicaoParceiro>) => { setErro(null); setP((v) => ({ ...v, ...m })) }
  function enviar(e: FormEvent) {
    e.preventDefault()
    const x = validarParceiro(p); if (x) { setErro(x); return }
    salvar.mutate(p)
  }
  return (
    <Dialog open={!!valor} onOpenChange={(o) => { if (!o) aoFechar() }} title={valor?.id ? 'Editar parceiro' : 'Novo parceiro'}>
      <form className="hv-dialog-body ficha-form" onSubmit={enviar} noValidate>
        <div className="hv-field"><label htmlFor="parc-nome">Nome</label>
          <input id="parc-nome" className="hv-input" autoComplete="off" maxLength={120} value={p.nome} onChange={(e) => mudar({ nome: e.target.value })} /></div>
        <div className="parc-duas">
          <div className="hv-field"><label htmlFor="parc-oab">OAB</label>
            <input id="parc-oab" className="hv-input" autoComplete="off" maxLength={30} placeholder="OAB/SC 12.345" value={p.oab} onChange={(e) => mudar({ oab: e.target.value })} /></div>
          <div className="hv-field"><label htmlFor="parc-tel">WhatsApp</label>
            <input id="parc-tel" className="hv-input num" inputMode="tel" autoComplete="off" value={p.telefone} onChange={(e) => mudar({ telefone: mascaraTelefone(e.target.value) })} /></div>
        </div>
        <div className="hv-field"><label htmlFor="parc-email">E-mail</label>
          <input id="parc-email" className="hv-input" type="email" inputMode="email" autoComplete="off" value={p.email} onChange={(e) => mudar({ email: e.target.value.trim() })} aria-describedby="parc-email-dica" />
          <span id="parc-email-dica" className="hv-hint">O mesmo do login dele no HiAdv.</span></div>
        <fieldset className="parc-areas">
          <legend>Áreas em que ele é parceiro</legend>
          {(areas.data ?? []).map((a) => (
            <label key={a.area} className="parc-area">
              <input type="checkbox" checked={p.areas.includes(a.area)} onChange={(e) => mudar({ areas: e.target.checked ? [...p.areas, a.area] : p.areas.filter((x) => x !== a.area) })} />
              <span>{a.nome}</span>
            </label>
          ))}
          <span className="hv-hint">No caso novo dessas áreas, o HiAdv pergunta se vai para ele.</span>
        </fieldset>
        <div className="hv-field"><label htmlFor="parc-pct">Percentual padrão dos honorários</label>
          <input id="parc-pct" className="hv-input num" inputMode="decimal" placeholder="30" value={p.percentualPadrao} onChange={(e) => mudar({ percentualPadrao: e.target.value.replace(/[^\d,.]/g, '') })} aria-describedby="parc-pct-dica" />
          <span id="parc-pct-dica" className="hv-hint">Dá para mudar em cada caso.</span></div>
        <div className="hv-field"><label htmlFor="parc-obs">Observação (opcional)</label>
          <textarea id="parc-obs" className="hv-input textarea" rows={2} maxLength={500} value={p.observacao} onChange={(e) => mudar({ observacao: e.target.value })} /></div>
        {erro && <p className="hv-error" role="alert">{erro}</p>}
        <div className="catalogo-linha">
          <Button type="submit" loading={salvar.isPending}>Salvar parceiro</Button>
          <Button variant="ghost" onClick={aoFechar}>Cancelar</Button>
        </div>
      </form>
    </Dialog>
  )
}

/* ---------------------------------------- Novo caso: vai para o parceiro? ---------------------------------------- */

/** Pergunta do caso novo: os parceiros ligados à área escolhida (só o ADM vê). */
export function PerguntaParceiros({ area, marcados, aoMudar }: { area: string; marcados: string[]; aoMudar: (ids: string[]) => void }) {
  const { perfil } = useSessao()
  const q = useParceiros(gestorDe(perfil))
  const daArea = useMemo(() => parceirosDaArea(q.data ?? [], area), [q.data, area])
  if (!gestorDe(perfil) || daArea.length === 0) return null
  return (
    <fieldset className="cad-grupo parc-pergunta">
      <legend>Vai para o parceiro?</legend>
      {daArea.map((p) => (
        <label key={p.id} className="parc-area">
          <input type="checkbox" checked={marcados.includes(p.id)} onChange={(e) => aoMudar(e.target.checked ? [...marcados, p.id] : marcados.filter((x) => x !== p.id))} />
          <span>Compartilhar com {p.nome}{p.percentualPadrao !== null ? ` (${pctTela(p.percentualPadrao)})` : ''}</span>
        </label>
      ))}
    </fieldset>
  )
}

/* ---------------------------------------- Ficha do caso ---------------------------------------- */

/** Seção "Parceiros" da ficha: o ADM compartilha e tira o acesso; o parceiro vê a parte dele. */
export function ParceirosDoCaso({ f, aoMudar }: { f: Ficha; aoMudar: () => void }) {
  const api = useApi()
  const { perfil } = useSessao()
  const gestor = gestorDe(perfil)
  const souParceiro = perfil?.papel === 'parceiro'
  const qc = useQueryClient()
  const toast = useToast()
  const q = useQuery({ queryKey: ['caso-parceiros', perfil?.escritorioId, f.id], queryFn: () => api.casoParceiros(f.id), enabled: !!perfil && (gestor || souParceiro), retry: false })
  const parte = useQuery({ queryKey: ['parceiro-parte', perfil?.escritorioId, f.id], queryFn: () => api.parceiroMinhaParte(f.id), enabled: !!perfil && souParceiro, retry: false })
  const [aberto, setAberto] = useState(false)
  // O que o parceiro abre fica registrado (o servidor ignora quem não é parceiro deste caso).
  useEffect(() => { if (souParceiro) void api.parceiroRegistrar(f.id, 'abriu').catch(() => {}) }, [api, f.id, souParceiro])
  const atualizar = () => { qc.invalidateQueries({ queryKey: ['caso-parceiros'] }); qc.invalidateQueries({ queryKey: ['parceiros'] }); aoMudar() }
  const tirar = useMutation({
    mutationFn: (v: { c: Compartilhamento; desfazer: boolean }) => api.casoTirarAcesso(v.c.id, v.desfazer),
    onSuccess: (_r, v) => {
      atualizar()
      if (!v.desfazer) toast(`${v.c.nome} não vê mais este caso.`, 'neutral', { rotulo: 'Desfazer', fazer: () => tirar.mutate({ c: v.c, desfazer: true }) })
      else toast(`Acesso devolvido a ${v.c.nome}.`)
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  if (!gestor && !souParceiro) return null
  const lista = q.data ?? []

  if (souParceiro) {
    const meu = lista[0]
    return (
      <section aria-labelledby="ficha-parceria" className="ficha-parceria">
        <div className="ficha-secao-cabeca"><h3 id="ficha-parceria">Parceria</h3></div>
        <p className="muted">Caso compartilhado com você{meu?.expiraEm ? ` até ${dataTela(meu.expiraEm)}` : ''}. O que você abre e baixa fica registrado.</p>
        {parte.data && (
          <dl className="parc-parte num">
            <div><dt>Sua parte</dt><dd>{pctTela(parte.data.percentual) || '—'}</dd></div>
            <div><dt>Já recebido pelo escritório</dt><dd>{moeda(parte.data.recebido)}</dd></div>
            <div><dt>A receber</dt><dd>{moeda(parte.data.aReceber)}</dd></div>
            <div><dt>Já repassado a você</dt><dd>{moeda(parte.data.repassado)}</dd></div>
          </dl>
        )}
        <ComentarCaso casoId={f.id} aoComentar={aoMudar} />
      </section>
    )
  }

  return (
    <section aria-labelledby="ficha-parceiros" className="ficha-parceria">
      <div className="ficha-secao-cabeca">
        <h3 id="ficha-parceiros">Parceiros</h3>
        {!aberto && <Button size="sm" variant="ghost" onClick={() => setAberto(true)}>Compartilhar com parceiro</Button>}
      </div>
      {q.isError && <ErrorState onRetry={() => q.refetch()} />}
      {q.isSuccess && lista.length === 0 && !aberto && <p className="muted">Só a equipe do escritório vê este caso.</p>}
      {lista.length > 0 && (
        <ul className="parc-lista">
          {lista.map((c) => (
            <li key={c.id} className="parc-linha" data-inativo={c.situacao !== 'ativo' || undefined}>
              <div className="parc-texto">
                <strong>{c.nome}</strong>
                <span className="muted">{resumoCompartilhamento(c)}</span>
                <span className="parc-selos">
                  <Badge tone={c.situacao === 'ativo' ? 'success' : 'neutral'}>{ROTULO_SITUACAO[c.situacao]}</Badge>
                  {c.situacao === 'ativo' && !c.temLogin && <Badge tone="warning">Ainda sem login</Badge>}
                  {c.ultimoAcesso && <span className="muted">Último acesso em {dataTela(c.ultimoAcesso.slice(0, 10))}</span>}
                </span>
              </div>
              <div className="parc-acoes">
                {c.situacao === 'revogado'
                  ? <Button size="sm" variant="ghost" loading={tirar.isPending} onClick={() => tirar.mutate({ c, desfazer: true })}>Devolver acesso</Button>
                  : <Button size="sm" variant="danger" loading={tirar.isPending} onClick={() => tirar.mutate({ c, desfazer: false })}>Tirar acesso</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {aberto && <Compartilhar f={f} lista={lista} aoFeito={() => { setAberto(false); atualizar() }} aoCancelar={() => setAberto(false)} />}
      <ComentarCaso casoId={f.id} aoComentar={aoMudar} />
    </section>
  )
}

function Compartilhar({ f, lista, aoFeito, aoCancelar }: { f: Ficha; lista: Compartilhamento[]; aoFeito: () => void; aoCancelar: () => void }) {
  const api = useApi()
  const toast = useToast()
  const parceiros = useParceiros()
  const ativos = (parceiros.data ?? []).filter((p) => p.ativo)
  const daArea = parceirosDaArea(ativos, f.area)
  const ordem = [...daArea, ...ativos.filter((p) => !daArea.includes(p))]
  const hoje = diaSP(new Date())
  const [parceiro, setParceiro] = useState('')
  const [percentual, setPercentual] = useState('')
  const [docs, setDocs] = useState(true)
  const [fin, setFin] = useState(true)
  const [prazo, setPrazo] = useState(false)
  const [expira, setExpira] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => { if (!parceiro && ordem[0]) escolher(ordem[0].id) }, [ordem.length]) // eslint-disable-line react-hooks/exhaustive-deps
  function escolher(id: string) {
    setParceiro(id); setErro(null)
    const p = ativos.find((x) => x.id === id)
    const ja = lista.find((c) => c.parceiroId === id)
    setPercentual(ja?.percentual !== undefined && ja.percentual !== null ? String(ja.percentual).replace('.', ',') : p?.percentualPadrao !== null && p?.percentualPadrao !== undefined ? String(p.percentualPadrao).replace('.', ',') : '')
    setDocs(ja?.veDocumentos ?? true); setFin(ja?.veFinanceiro ?? true); setPrazo(!!ja?.expiraEm); setExpira(ja?.expiraEm ?? '')
  }
  const enviar = useMutation({
    mutationFn: () => api.casoCompartilhar({ caso: f.id, parceiro, percentual, veDocumentos: docs, veFinanceiro: fin, expiraEm: prazo ? expira : '' }),
    onSuccess: (r) => {
      const nome = ativos.find((p) => p.id === parceiro)?.nome ?? 'parceiro'
      toast(r.temLogin ? `Caso compartilhado com ${nome}.` : `Caso compartilhado com ${nome}. Ele vê quando entrar no HiAdv.`)
      aoFeito()
    },
    onError: (e) => setErro((e as Error).message),
  })
  function salvar(e: FormEvent) {
    e.preventDefault()
    const x = validarCompartilhamento({ caso: f.id, parceiro, percentual, veDocumentos: docs, veFinanceiro: fin, expiraEm: prazo ? expira : '' }, hoje, percentualOutros(lista, parceiro))
    if (x) { setErro(x); return }
    if (prazo && !expira) { setErro('Escolha até quando vale o acesso.'); return }
    enviar.mutate()
  }
  if (parceiros.isSuccess && ativos.length === 0) return (
    <div className="parc-form">
      <p className="muted">Nenhum parceiro cadastrado. Cadastre em Configurações › Equipe e acessos › Parceiros.</p>
      <Button size="sm" variant="ghost" onClick={aoCancelar}>Fechar</Button>
    </div>
  )
  return (
    <form className="parc-form ficha-form" onSubmit={salvar} noValidate aria-label="Compartilhar com parceiro">
      <div className="parc-duas">
        <div className="hv-field"><label htmlFor="comp-parceiro">Parceiro</label>
          <select id="comp-parceiro" className="hv-input" value={parceiro} onChange={(e) => escolher(e.target.value)}>
            {ordem.map((p) => <option key={p.id} value={p.id}>{p.nome}{daArea.includes(p) ? ` · ${nomeDaArea(f.area)}` : ''}</option>)}
          </select></div>
        <div className="hv-field"><label htmlFor="comp-pct">Percentual neste caso</label>
          <input id="comp-pct" className="hv-input num" inputMode="decimal" placeholder="30" value={percentual} onChange={(e) => { setErro(null); setPercentual(e.target.value.replace(/[^\d,.]/g, '')) }} /></div>
      </div>
      <label className="parc-area"><input type="checkbox" checked={docs} onChange={(e) => setDocs(e.target.checked)} /><span>Vê os documentos e as peças do caso</span></label>
      <label className="parc-area"><input type="checkbox" checked={fin} onChange={(e) => setFin(e.target.checked)} /><span>Vê a parte dele nos honorários</span></label>
      <label className="parc-area"><input type="checkbox" checked={prazo} onChange={(e) => { setPrazo(e.target.checked); setErro(null) }} /><span>O acesso vence numa data</span></label>
      {prazo && (
        <div className="ficha-check-form">
          <label htmlFor="comp-expira">Até</label>
          <CampoData id="comp-expira" valor={expira} min={hoje} aoMudar={(v) => { setErro(null); setExpira(v) }} />
        </div>
      )}
      <p className="hv-hint">Ele vê este caso inteiro: histórico, tarefas, prazos, perícias e publicações. Nenhum outro caso aparece para ele.</p>
      {erro && <p className="hv-error" role="alert">{erro}</p>}
      <div className="catalogo-linha">
        <Button type="submit" loading={enviar.isPending} disabled={!parceiro}>Compartilhar</Button>
        <Button variant="ghost" onClick={aoCancelar}>Cancelar</Button>
      </div>
    </form>
  )
}

/** Comentário rápido no caso, com o nome de quem escreveu (entra na linha do tempo). */
function ComentarCaso({ casoId, aoComentar }: { casoId: string; aoComentar: () => void }) {
  const api = useApi()
  const toast = useToast()
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const enviar = useMutation({
    mutationFn: (t: string) => api.casoComentar(casoId, t),
    onSuccess: () => { setTexto(''); toast('Comentário registrado no caso.'); aoComentar() },
    onError: (e) => setErro((e as Error).message),
  })
  return (
    <form className="parc-comentar" onSubmit={(e) => { e.preventDefault(); if (texto.trim().length < 2) { setErro('Escreva o comentário.'); return } enviar.mutate(texto) }}>
      <label htmlFor={`comentar-${casoId}`} className="sr-only">Comentar no caso</label>
      <textarea id={`comentar-${casoId}`} className="hv-input textarea" rows={2} maxLength={1000} placeholder="Comentar no caso…" value={texto} onChange={(e) => { setErro(null); setTexto(e.target.value) }} />
      {erro && <p className="hv-error" role="alert">{erro}</p>}
      <Button size="sm" type="submit" variant="secondary" loading={enviar.isPending} disabled={!texto.trim()}>Comentar</Button>
    </form>
  )
}

/* ---------------------------------------- Termo de sigilo (primeiro acesso do parceiro) ---------------------------------------- */

/**
 * Portão do parceiro: sem o termo aceito ele não entra no sistema, só vê o termo (aceita ou sai).
 * O servidor também recusa qualquer outra requisição dele (hiadv84_portao), então burlar a tela não adianta.
 */
export function PortaoSigilo({ children }: { children: ReactNode }) {
  const api = useApi()
  const sessao = useSessao()
  const qc = useQueryClient()
  const parceiro = sessao.estado === 'dentro' && sessao.perfil?.papel === 'parceiro'
  const chave = ['parceiro-estado', sessao.perfil?.escritorioId, sessao.perfil?.email]
  const q = useQuery({ queryKey: chave, queryFn: () => api.parceiroEstado(), enabled: parceiro, retry: false, staleTime: 5 * 60_000 })
  const aceitar = useMutation({
    mutationFn: () => api.parceiroAceitar(),
    onSuccess: () => { void qc.invalidateQueries() },
  })
  // Termo novo (versão subiu) no meio do uso: o servidor recusa e a tela do termo volta.
  useEffect(() => {
    if (!parceiro) return
    return qc.getQueryCache().subscribe((ev) => {
      if (ev.type === 'updated' && ev.query.queryKey[0] !== 'parceiro-estado' && erroDoTermo(ev.query.state.error)) {
        void qc.invalidateQueries({ queryKey: ['parceiro-estado'] })
      }
    })
  }, [parceiro, qc])

  if (!parceiro) return <>{children}</>
  if (q.isLoading) return <div className="carregando" role="status">Carregando o HiAdv…</div>
  const e = q.data
  // null = banco sem o hiadv84 (não há termo a aceitar); { parceiro: false } = não é parceiro neste escritório.
  if (q.isSuccess && (!e || !e.parceiro || e.aceitoEm)) return <>{children}</>
  return (
    <div className="login travado parc-portao">
      <div className="login-caixa">
        <Marca />
        <h1>Termo de sigilo</h1>
        {q.isError ? (
          <>
            <p className="hv-error" role="alert">Não foi possível carregar o termo. Confira a internet e tente de novo.</p>
            <Button onClick={() => void q.refetch()}>Tentar de novo</Button>
          </>
        ) : e && e.parceiro ? (
          <>
            <div className="parc-termo">{textoTermo(e.escritorio).map((t) => <p key={t}>{t}</p>)}</div>
            {aceitar.isError && <p className="hv-error" role="alert">{(aceitar.error as Error).message}</p>}
            <Button loading={aceitar.isPending} onClick={() => aceitar.mutate()}>Li e aceito</Button>
          </>
        ) : null}
        <button type="button" className="login-link" onClick={() => void sessao.sair()}>Não aceito, sair</button>
      </div>
    </div>
  )
}

/** Histórico de acesso de um parceiro: aceite do termo (com IP e navegador), casos abertos e documentos baixados. */
function AcessosDoParceiro({ parceiro, aoFechar }: { parceiro: Parceiro | null; aoFechar: () => void }) {
  const api = useApi()
  const q = useQuery({ queryKey: ['parceiro-acessos', parceiro?.id], queryFn: () => api.parceiroAcessos(parceiro!.id), enabled: !!parceiro })
  const l = q.data ?? []
  return (
    <Dialog open={!!parceiro} onOpenChange={(o) => { if (!o) aoFechar() }} title={parceiro ? `Acessos de ${parceiro.nome}` : 'Acessos'}>
      <div className="hv-dialog-body">
        {q.isLoading && <p className="muted" role="status">Carregando…</p>}
        {q.isError && <ErrorState message="Não foi possível carregar os acessos." onRetry={() => void q.refetch()} />}
        {q.isSuccess && l.length === 0 && <p className="muted">Nenhum acesso registrado ainda.</p>}
        {l.length > 0 && (
          <ul className="parc-acessos">
            {l.map((a, k) => (
              <li key={`${a.em}-${k}`}>
                <span className="num muted">{dataHoraCurta(a.em)}</span>
                <span>{a.acao.charAt(0).toUpperCase() + a.acao.slice(1)}{a.caso ? ` · ${a.caso}` : ''}</span>
                {(a.ip || a.navegador) && <span className="muted">{[navegadorCurto(a.navegador), a.ip && `IP ${a.ip}`].filter(Boolean).join(' · ')}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  )
}

const dataHoraCurta = (iso: string) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

/* ---------------------------------------- Financeiro: rateio das parcerias ---------------------------------------- */

/** Aba "Parcerias" do Financeiro: por parceiro, o que entrou nos casos dele, a parte dele e o repasse. */
export function RateioParcerias({ de, ate, nomeMes }: { de: string; ate: string; nomeMes: string }) {
  const api = useApi()
  const { perfil } = useSessao()
  const podeCriar = gestorDe(perfil)
  const q = useQuery({ queryKey: ['parcerias-rateio', perfil?.escritorioId, de, ate], queryFn: () => api.parceriasRateio(de, ate), enabled: !!perfil })
  const [repasse, setRepasse] = useState<RateioParceiro | null>(null)
  if (q.isLoading) return <p className="muted" role="status">Carregando…</p>
  if (q.isError) return <Panel><ErrorState onRetry={() => q.refetch()} /></Panel>
  if (q.data === null) return <Panel><Empty title="O rateio das parcerias ainda não está ligado neste servidor." /></Panel>
  const lista = q.data ?? []
  const t = totaisRateio(lista)
  return (
    <>
      {lista.length === 0
        ? <Panel><Empty title={`Nenhuma parceria com valores em ${nomeMes}.`}>Compartilhe um caso com um parceiro na ficha do caso.</Empty></Panel>
        : (
          <Panel title={`Parcerias em ${nomeMes}`} labelId="fin-parcerias">
            <p className="hv-panel-body muted num">Entrou {moeda(t.entrou)} · parte dos parceiros {moeda(t.parte)} · repassado {moeda(t.repassado)} · falta {moeda(t.falta)}</p>
            <ul className="fin-lista">
              {lista.map((r) => (
                <li key={r.parceiroId} className="fin-linha parc-rateio">
                  <div className="fin-texto">
                    <span className="fin-titulo">{r.nome}</span>
                    <span className="fin-sub num">Entrou {moeda(r.entrou)} · parte {moeda(r.parte)} · repassado {moeda(r.repassado)}</span>
                    {r.casos.length > 0 && (
                      <span className="fin-sub num">{r.casos.map((c) => `${c.cliente ?? 'Caso'} ${pctTela(c.percentual)}: ${moeda(c.parte)}`).join(' · ')}</span>
                    )}
                  </div>
                  <div className="parc-acoes">
                    <span className="fin-valor" data-falta={aRepassar(r) > 0 || undefined}>{aRepassar(r) > 0 ? `Falta ${moeda(aRepassar(r))}` : 'Em dia'}</span>
                    {podeCriar && <Button size="sm" variant="secondary" onClick={() => setRepasse(r)}>Registrar repasse</Button>}
                  </div>
                </li>
              ))}
            </ul>
            <p className="hv-hint hv-panel-body">Conta pelo que foi recebido no mês nos honorários ligados aos casos de cada parceiro.</p>
          </Panel>
        )}
      <RegistrarRepasse r={repasse} aoFechar={() => setRepasse(null)} />
    </>
  )
}

function RegistrarRepasse({ r, aoFechar }: { r: RateioParceiro | null; aoFechar: () => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const hoje = diaSP(new Date())
  const [valor, setValor] = useState('')
  const [data, setData] = useState(hoje)
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => {
    if (!r) return
    const falta = aRepassar(r)
    setValor(falta > 0 ? falta.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }) : '')
    setData(hoje); setObs(''); setErro(null)
  }, [r]) // eslint-disable-line react-hooks/exhaustive-deps
  const salvar = useMutation({
    mutationFn: () => api.parceriaRepasse({ parceiro: r!.parceiroId, valor, data, descricao: obs }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['parcerias-rateio'] }); qc.invalidateQueries({ queryKey: ['financeiro'] }); qc.invalidateQueries({ queryKey: ['fin-dre'] })
      toast(`Repasse de ${moeda(lerValor(valor) ?? 0)} registrado.`)
      aoFechar()
    },
    onError: (e) => setErro((e as Error).message),
  })
  function enviar(e: FormEvent) {
    e.preventDefault()
    if (!r) return
    const x = validarRepasse({ parceiro: r.parceiroId, valor, data, descricao: obs }, hoje); if (x) { setErro(x); return }
    salvar.mutate()
  }
  const numero = r?.telefone?.replace(/\D/g, '') ?? ''
  const zap = r && numero && lerValor(valor)
    ? `https://wa.me/${numero.length <= 11 ? `55${numero}` : numero}?text=${encodeURIComponent(mensagemRepasse(r, lerValor(valor)!, perfil?.escritorioNome ?? 'escritório'))}`
    : null
  return (
    <Dialog open={!!r} onOpenChange={(o) => { if (!o) aoFechar() }} title={r ? `Repasse a ${r.nome}` : 'Repasse'}>
      <form className="hv-dialog-body ficha-form" onSubmit={enviar} noValidate>
        <div className="hv-field"><label htmlFor="rep-valor">Valor</label>
          <input id="rep-valor" className="hv-input num" inputMode="decimal" value={valor} onChange={(e) => { setErro(null); setValor(e.target.value.replace(/[^\d,.]/g, '')) }} /></div>
        <div className="hv-field"><label htmlFor="rep-data">Data do repasse</label>
          <CampoData id="rep-data" valor={data} max={hoje} obrigatorio aoMudar={(v) => { setErro(null); setData(v) }} /></div>
        <div className="hv-field"><label htmlFor="rep-obs">Observação (opcional)</label>
          <input id="rep-obs" className="hv-input" maxLength={200} value={obs} onChange={(e) => setObs(e.target.value)} /></div>
        <p className="hv-hint">Entra no Financeiro como saída paga “Repasse a parceiro” e aparece no DRE.</p>
        {erro && <p className="hv-error" role="alert">{erro}</p>}
        <div className="catalogo-linha">
          <Button type="submit" loading={salvar.isPending}>Registrar repasse</Button>
          {zap && <a className="hv-btn" data-variant="ghost" href={zap} target="_blank" rel="noopener noreferrer">Avisar no WhatsApp</a>}
          <Button variant="ghost" onClick={aoFechar}>Cancelar</Button>
        </div>
      </form>
    </Dialog>
  )
}
