import { MenuMover } from '../design/components/MenuMover'
import { Carregando } from '../design/components/Carregando'
import { useEffect, useMemo, useState, type FormEvent, type HTMLAttributes } from 'react'
import { useArrastarCartao } from '../lib/useArrastarCartao'
import './trabalho.css'
import { useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { useAreas } from '../data/consultas'
import { ETAPAS_ABERTAS, PERIODOS_FUNIL, taxaConversao, taxaDaEtapa, tempoNaEtapa, MODELO_PLANILHA, MOTIVOS_PERDA, ORIGENS, lerPlanilhaAtendimentos, type LeituraPlanilha, colunasDoFunil, contatoAtrasado, filtrarLeads, nomeEtapaLead, validarLead, type EtapaLead, type Lead, type NovoLead } from '../data/atendimentos'
import { rotuloMotivo } from '../data/distribuicao'
import { PRODUTOS_PREV, areaPrevidenciaria } from '../data/cadastro'
import { linkWhatsapp, telefoneTela } from '../data/clientes'
import { dataTela } from '../data/publicacoes'
import { diaSP } from '../data/seuDia'
import { Filtros, Indicadores } from '../design/components/Padrao'
import { Panel } from '../design/components/Panel'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { Button } from '../design/components/Button'
import { Dialog } from '../design/components/Dialog'
import { Field } from '../design/components/Field'
import { useToast } from '../design/components/Toast'
import { usePermissoes } from '../lib/acessos'
import { CampoData } from '../design/components/CampoData'
import { mascaraTelefone } from '../data/mascaras'

const VAZIO: NovoLead = { nome: '', telefone: '', origem: '', area: '', assunto: '', responsavel: '', proximoContato: '' }
const chaveLeads = (esc?: string | null) => ['leads', esc]

function ImportarPlanilha({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const { perfil } = useSessao()
  const toast = useToast()
  const [leitura, setLeitura] = useState<LeituraPlanilha | null>(null)
  const importar = useMutation({
    mutationFn: () => api.importarLeads(leitura?.linhas ?? []),
    onSuccess: (r) => {
      toast(`${r.importados} ${r.importados === 1 ? 'atendimento incluído' : 'atendimentos incluídos'}${r.duplicados ? ` · ${r.duplicados} já estavam abertos` : ''}${r.erros.length ? ` · ${r.erros.length} com erro` : ''}.`)
      qc.invalidateQueries({ queryKey: chaveLeads(perfil?.escritorioId) }); setLeitura(null); aoFechar()
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const baixarModelo = () => {
    const url = URL.createObjectURL(new Blob(['\uFEFF' + MODELO_PLANILHA], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a'); a.href = url; a.download = 'modelo-atendimentos.csv'; a.click(); URL.revokeObjectURL(url)
  }
  const ler = async (f: File | undefined) => {
    if (!f) return
    if (f.size > 2 * 1024 * 1024) { setLeitura({ linhas: [], erros: [{ linha: 0, erro: 'A planilha passa de 2 MB.' }] }); return }
    setLeitura(lerPlanilhaAtendimentos(await f.text()))
  }
  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o) { setLeitura(null); aoFechar() } }} title="Importar planilha">
      <div className="hv-dialog-body catalogo-pilha">
        <p className="muted">Salve a planilha como CSV, com as colunas nome, telefone, origem e assunto.</p>
        <div className="catalogo-linha"><Button variant="secondary" onClick={baixarModelo}>Baixar modelo</Button></div>
        <div className="hv-field">
          <label htmlFor="planilha-arquivo">Arquivo CSV</label>
          <input id="planilha-arquivo" className="hv-input" type="file" accept=".csv,text/csv" onChange={(e) => void ler(e.target.files?.[0])} />
        </div>
        {leitura && <>
          <p><b className="num">{leitura.linhas.length}</b> {leitura.linhas.length === 1 ? 'linha pronta' : 'linhas prontas'} para entrar{leitura.erros.length ? <>, <b className="num">{leitura.erros.length}</b> com problema</> : ''}.</p>
          {leitura.erros.length > 0 && <ul className="muted">{leitura.erros.slice(0, 8).map((e) => <li key={`${e.linha}-${e.erro}`}>{e.linha ? `Linha ${e.linha}: ` : ''}{e.erro}</li>)}</ul>}
        </>}
        <div className="catalogo-linha">
          <Button disabled={!leitura?.linhas.length} loading={importar.isPending} onClick={() => importar.mutate()}>Incluir {leitura?.linhas.length ?? 0} {leitura?.linhas.length === 1 ? 'atendimento' : 'atendimentos'}</Button>
          <Button variant="ghost" onClick={() => { setLeitura(null); aoFechar() }}>Cancelar</Button>
        </div>
      </div>
    </Dialog>
  )
}

function ConversaWhatsapp({ leadId, podeResponder }: { leadId: string; podeResponder: boolean }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const [texto, setTexto] = useState('')
  const q = useQuery({ queryKey: ['lead-mensagens', leadId], queryFn: () => api.leadMensagens(leadId) })
  const enviar = useMutation({
    mutationFn: () => api.whatsappResponder(leadId, texto.trim()),
    onSuccess: () => { setTexto(''); toast('Mensagem enviada.'); qc.invalidateQueries({ queryKey: ['lead-mensagens', leadId] }) },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  if (!q.data?.length) return null
  return (
    <section className="lead-conversa" aria-label="Conversa do WhatsApp">
      <h3>Conversa do WhatsApp</h3>
      <ol>{q.data.map((m) => (
        <li key={m.id} data-direcao={m.direcao}>
          <span className="muted num">{dataTela(m.enviadaEm.slice(0, 10))} {m.enviadaEm.slice(11, 16)}{m.direcao === 'saida' ? ` · ${m.autor === 'chatbot' ? 'chatbot' : m.autor ?? 'equipe'}` : ''}</span> {m.texto ?? `[${m.tipo}]`}
        </li>))}</ol>
      {podeResponder && (
        <div className="lead-responder">
          <label htmlFor={`resp-${leadId}`} className="sr-only">Responder pelo WhatsApp</label>
          <textarea id={`resp-${leadId}`} className="hv-input" rows={2} maxLength={4000} placeholder="Responder pelo WhatsApp do escritório" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <Button size="sm" type="button" disabled={!texto.trim()} loading={enviar.isPending} onClick={() => enviar.mutate()}>Enviar</Button>
        </div>
      )}
      <p className="hv-hint">A Meta só aceita texto livre até 24 horas depois da última mensagem do contato.</p>
    </section>
  )
}

function LeadDialog({ lead, aberto, aoFechar }: { lead: Lead | null; aberto: boolean; aoFechar: () => void }) {
  const permissoes = usePermissoes()
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const areas = useAreas()
  const equipe = useQuery({ queryKey: ['equipe', perfil?.escritorioId], queryFn: () => api.equipe(), enabled: !!perfil && aberto, staleTime: 10 * 60_000 })
  const [l, setL] = useState<NovoLead>(VAZIO)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => {
    if (!aberto) return
    setErro(null)
    setL(lead ? { nome: lead.nome, telefone: mascaraTelefone(lead.telefone ?? ''), origem: lead.origem ?? '', area: lead.area ?? '', assunto: lead.assunto ?? '', responsavel: lead.responsavel ?? '', proximoContato: lead.proximoContato ?? '' } : VAZIO)
  }, [aberto]) // eslint-disable-line react-hooks/exhaustive-deps
  const salvar = useMutation({
    mutationFn: () => api.salvarLead(lead?.id ?? null, l),
    onSuccess: () => { toast(lead ? 'Atendimento atualizado.' : 'Atendimento incluído.'); qc.invalidateQueries({ queryKey: ['leads'] }); aoFechar() },
    onError: (e) => setErro((e as Error).message),
  })
  function enviar(e: FormEvent) {
    e.preventDefault()
    const m = validarLead(l); setErro(m)
    if (!m) salvar.mutate()
  }
  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o) aoFechar() }} title={lead ? 'Editar atendimento' : 'Novo atendimento'}>
      <form className="hv-dialog-body ficha-form" onSubmit={enviar} noValidate>
        {lead && lead.origem === 'WhatsApp' && <ConversaWhatsapp leadId={lead.id} podeResponder={permissoes.pode('atendimentos', 'editar')} />}
        <Field label="Nome" focar maxLength={160} autoComplete="off" value={l.nome} onChange={(e) => setL({ ...l, nome: e.target.value })} />
        <Field label="Telefone ou WhatsApp (opcional)" inputMode="tel" maxLength={16} autoComplete="off" placeholder="(49) 99999-0000" value={l.telefone} onChange={(e) => setL({ ...l, telefone: mascaraTelefone(e.target.value) })} />
        <div className="ficha-campos">
          <div className="hv-field">
            <label htmlFor="ld-origem">Como chegou</label>
            <select id="ld-origem" className="hv-input" value={l.origem} onChange={(e) => setL({ ...l, origem: e.target.value })}>
              <option value="">Não informado</option>
              {ORIGENS.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
          <div className="hv-field">
            <label htmlFor="ld-area">Área provável</label>
            <select id="ld-area" className="hv-input" value={l.area} onChange={(e) => setL({ ...l, area: e.target.value })}>
              <option value="">A definir</option>
              {(areas.data ?? []).map((a) => <option key={a.area} value={a.area}>{a.nome}</option>)}
            </select>
          </div>
        </div>
        <div className="hv-field">
          <label htmlFor="ld-assunto">O que a pessoa contou (opcional)</label>
          <textarea id="ld-assunto" className="hv-input textarea" rows={3} maxLength={2000} value={l.assunto} onChange={(e) => setL({ ...l, assunto: e.target.value })} />
        </div>
        <div className="ficha-campos">
          <div className="hv-field">
            <label htmlFor="ld-resp">Quem atende</label>
            <select id="ld-resp" className="hv-input" value={l.responsavel} onChange={(e) => setL({ ...l, responsavel: e.target.value })}>
              <option value="">{lead ? 'Ninguém' : 'Eu'}</option>
              {(equipe.data ?? []).map((p) => <option key={p.email} value={p.email}>{p.nome}</option>)}
            </select>
          </div>
          <div className="hv-field"><label htmlFor="at-prox">Próximo contato</label><CampoData id="at-prox" valor={l.proximoContato} aoMudar={(v) => setL({ ...l, proximoContato: v })} /></div>
        </div>
        {erro && <p className="hv-error" role="alert">{erro}</p>}
        <div className="catalogo-linha">
          <Button type="submit" loading={salvar.isPending}>{lead ? 'Salvar' : 'Incluir atendimento'}</Button>
          <Button variant="ghost" onClick={aoFechar}>Cancelar</Button>
        </div>
      </form>
    </Dialog>
  )
}

function ConverterDialog({ lead, aoFechar }: { lead: Lead | null; aoFechar: () => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const nav = useNavigate()
  const areas = useAreas()
  const [area, setArea] = useState('')
  const [produto, setProduto] = useState('auxilio_acidente')
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => { if (lead) { setErro(null); setProduto('auxilio_acidente'); setArea(lead.area && areas.data?.some((a) => a.area === lead.area) ? lead.area : areas.data?.[0]?.area ?? '') } }, [lead]) // eslint-disable-line react-hooks/exhaustive-deps
  const converter = useMutation({
    mutationFn: () => api.converterLead(lead!.id, area, areaPrevidenciaria(area) ? produto : null),
    onSuccess: (r) => {
      toast(`${lead!.nome} virou cliente e o caso foi aberto.`)
      qc.invalidateQueries({ queryKey: ['leads'] }); qc.invalidateQueries({ queryKey: ['clientes'] }); qc.invalidateQueries({ queryKey: ['quadro'] })
      aoFechar(); nav({ to: '/clientes/$id', params: { id: r.cliente } })
    },
    onError: (e) => setErro((e as Error).message),
  })
  return (
    <Dialog open={!!lead} onOpenChange={(o) => { if (!o) aoFechar() }} title="Virou cliente">
      <form className="hv-dialog-body ficha-form" onSubmit={(e) => { e.preventDefault(); if (!area) return setErro('Escolha a área.'); converter.mutate() }} noValidate>
        <p className="muted">{lead?.nome} entra como cliente (se o telefone já existir, usamos o cadastro dele) e o caso abre na primeira etapa da área.</p>
        <div className="hv-field">
          <label htmlFor="cv-area">Área do caso</label>
          <select id="cv-area" className="hv-input" value={area} onChange={(e) => setArea(e.target.value)}>
            {(areas.data ?? []).map((a) => <option key={a.area} value={a.area}>{a.nome}</option>)}
          </select>
          <span className="hv-hint">Área que ainda não aparece? Ligue em Configurações, Áreas de atuação.</span>
        </div>
        {areaPrevidenciaria(area) && (
          <div className="hv-field">
            <label htmlFor="cv-produto">Benefício</label>
            <select id="cv-produto" className="hv-input" value={produto} onChange={(e) => setProduto(e.target.value)}>
              {PRODUTOS_PREV.map((p) => <option key={p.valor} value={p.valor}>{p.nome}</option>)}
            </select>
          </div>
        )}
        {erro && <p className="hv-error" role="alert">{erro}</p>}
        <div className="catalogo-linha">
          <Button type="submit" loading={converter.isPending}>Cadastrar cliente e abrir caso</Button>
          <Button variant="ghost" onClick={aoFechar}>Cancelar</Button>
        </div>
      </form>
    </Dialog>
  )
}

function PerdidoDialog({ lead, aoFechar }: { lead: Lead | null; aoFechar: () => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const [motivo, setMotivo] = useState(MOTIVOS_PERDA[0])
  const [outro, setOutro] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => { if (lead) { setMotivo(MOTIVOS_PERDA[0]); setOutro(''); setErro(null) } }, [lead])
  const final = motivo === 'Outro' ? outro.trim() : motivo
  const salvar = useMutation({
    mutationFn: () => api.etapaLead(lead!.id, 'perdido', final),
    onSuccess: () => { toast('Atendimento encerrado.'); qc.invalidateQueries({ queryKey: ['leads'] }); aoFechar() },
    onError: (e) => setErro((e as Error).message),
  })
  return (
    <Dialog open={!!lead} onOpenChange={(o) => { if (!o) aoFechar() }} title="Não fechou">
      <form className="hv-dialog-body ficha-form" onSubmit={(e) => { e.preventDefault(); if (final.length < 2) return setErro('Diga o motivo.'); salvar.mutate() }} noValidate>
        <div className="hv-field">
          <label htmlFor="pd-motivo">Motivo</label>
          <select id="pd-motivo" className="hv-input" value={motivo} onChange={(e) => setMotivo(e.target.value)}>
            {MOTIVOS_PERDA.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        {motivo === 'Outro' && <Field label="Qual?" maxLength={200} focar value={outro} onChange={(e) => setOutro(e.target.value)} />}
        <p className="hv-hint">O motivo aparece nos Relatórios, para entender onde os atendimentos se perdem.</p>
        {erro && <p className="hv-error" role="alert">{erro}</p>}
        <div className="catalogo-linha">
          <Button type="submit" loading={salvar.isPending}>Encerrar atendimento</Button>
          <Button variant="ghost" onClick={aoFechar}>Cancelar</Button>
        </div>
      </form>
    </Dialog>
  )
}

function CartaoLead({ l, hoje, equipe, aoEditar, aoMover, arrasto, engolirClique }: { l: Lead; hoje: string; equipe: Map<string, string>; aoEditar: (l: Lead) => void; aoMover: (l: Lead, e: EtapaLead) => void; arrasto: HTMLAttributes<HTMLLIElement>; engolirClique: () => boolean }) {
  const wa = linkWhatsapp(l.telefone)
  const atrasado = contatoAtrasado(l, hoje)
  return (
    <li className="cartao" {...arrasto}>
      <button type="button" className="cartao-nome" onClick={() => { if (!engolirClique()) aoEditar(l) }}>{l.nome}</button>
      {l.assunto && <span className="cartao-sub lead-assunto">{l.assunto}</span>}
      <span className="cartao-meta">
        {l.origem && <span>{l.origem}</span>}
        {l.proximoContato && <span data-parado={atrasado ? 'true' : undefined}>{atrasado ? 'Contato atrasado' : l.proximoContato === hoje ? 'Falar hoje' : `Falar em ${dataTela(l.proximoContato)}`}</span>}
        {l.responsavel && <span>{equipe.get(l.responsavel) ?? l.responsavel.split('@')[0]}</span>}
      </span>
      {rotuloMotivo(l.distribuicao) && <span className="cartao-sub lead-dist">{rotuloMotivo(l.distribuicao)}</span>}
      <div className="lead-acoes">
        {wa && <a className="hv-btn" data-variant="secondary" data-size="sm" href={wa} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp de ${l.nome}, ${telefoneTela(l.telefone)}`}>WhatsApp</a>}
        <div className="cartao-mover"><MenuMover rotulo={`Mover para: ${l.nome}`} aoEscolher={(e) => aoMover(l, e as EtapaLead)}
          opcoes={[...ETAPAS_ABERTAS.filter((e) => e !== l.etapa).map((e) => ({ id: e, rotulo: nomeEtapaLead(e) })), { id: 'contratou', rotulo: 'Virou cliente', tom: 'final' as const }, { id: 'perdido', rotulo: 'Não fechou' }]} /></div>
      </div>
    </li>
  )
}

/** Faixa de indicadores: quanto avança e quanto tempo fica em cada etapa, no período escolhido. */
function FaixaFunil() {
  const api = useApi()
  const { perfil } = useSessao()
  const [dias, setDias] = useState<number>(90)
  const q = useQuery({ queryKey: ['funil-indicadores', perfil?.escritorioId, dias], queryFn: () => api.funilIndicadores(dias), enabled: !!perfil, staleTime: 5 * 60_000 })
  const g = q.data?.geral
  const taxaGeral = g ? taxaConversao(g.contratou, g.perdido) : null
  const tempoCliente = tempoNaEtapa(g?.medianaDiasCliente ?? null)
  return (
    <Panel title="Como o funil está indo" labelId="funil-ind" action={
      <Filtros rotulo="Período dos indicadores" valor={String(dias)} aoMudar={(v) => setDias(Number(v))} opcoes={PERIODOS_FUNIL.map((d) => ({ id: String(d), rotulo: d === 365 ? '12 meses' : `${d} dias` }))} />
    }>
      {q.isLoading && <div className="hv-panel-body"><Carregando texto="Calculando…" /></div>}
      {q.isError && <div className="hv-panel-body"><ErrorState onRetry={() => q.refetch()} /></div>}
      {q.data && g && (g.entraram === 0
        ? <p className="hv-panel-body muted">Nenhum atendimento nesse período.</p>
        : <>
          <ol className="funil-faixa" aria-label="Etapas do funil">
            {q.data.etapas.map((e) => {
              const t = taxaDaEtapa(e); const tempo = tempoNaEtapa(e.medianaDias)
              return (
                <li key={e.etapa} className="funil-etapa">
                  <span className="funil-nome">{nomeEtapaLead(e.etapa)}</span>
                  <strong className="num">{t === null ? '—' : `${t}%`}</strong>
                  <span className="funil-sub">{t === null ? 'ainda sem quem saiu' : 'seguiram adiante'}</span>
                  <span className="funil-sub num">{tempo ? `costuma ficar ${tempo}` : 'tempo: sem base ainda'}</span>
                  <span className="funil-sub num">{e.aqui} aqui agora</span>
                </li>
              )
            })}
            <li className="funil-etapa" data-final="true">
              <span className="funil-nome">Virou cliente</span>
              <strong className="num">{taxaGeral === null ? '—' : `${taxaGeral}%`}</strong>
              <span className="funil-sub num">{g.contratou} de {g.contratou + g.perdido} encerrados</span>
              <span className="funil-sub num">{tempoCliente ? `em ${tempoCliente}` : 'tempo: sem base ainda'}</span>
              <span className="funil-sub num">{g.entraram} {g.entraram === 1 ? 'entrou' : 'entraram'} no período</span>
            </li>
          </ol>
          {q.data.desde && <p className="hv-hint funil-desde">Tempo nas etapas contado desde {dataTela(q.data.desde.slice(0, 10))}.</p>}
        </>)}
    </Panel>
  )
}

/** Atendimentos: quem entrou em contato e ainda não é cliente, do primeiro contato até contratar (ou não). */
export function Atendimentos() {
  const api = useApi()
  const permissoes = usePermissoes()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const q = useQuery({ queryKey: chaveLeads(perfil?.escritorioId), queryFn: () => api.leads(), enabled: !!perfil })
  const equipe = useQuery({ queryKey: ['equipe', perfil?.escritorioId], queryFn: () => api.equipe(), enabled: !!perfil, staleTime: 10 * 60_000 })
  const nomes = useMemo(() => new Map((equipe.data ?? []).map((p) => [p.email, p.nome])), [equipe.data])
  const [editar, setEditar] = useState<Lead | null>(null)
  const [novo, setNovo] = useState(false)
  const [importar, setImportar] = useState(false)
  const [converter, setConverter] = useState<Lead | null>(null)
  const [perdido, setPerdido] = useState<Lead | null>(null)
  const [aba, setAba] = useState<EtapaLead>('novo')
  const [fechados, setFechados] = useState(false)
  const [busca, setBusca] = useState('')
  const [origem, setOrigem] = useState('')
  const hoje = diaSP(new Date())
  const cols = useMemo(() => colunasDoFunil(filtrarLeads(q.data ?? [], busca, origem)), [q.data, busca, origem])

  const mover = useMutation({
    mutationFn: ({ l, etapa }: { l: Lead; etapa: Exclude<EtapaLead, 'contratou' | 'perdido'> }) => api.etapaLead(l.id, etapa),
    onMutate: async ({ l, etapa }) => {
      const k = chaveLeads(perfil?.escritorioId)
      await qc.cancelQueries({ queryKey: k })
      const antes = qc.getQueryData<Lead[]>(k)
      qc.setQueryData<Lead[]>(k, (d) => d?.map((x) => (x.id === l.id ? { ...x, etapa } : x)))
      return { antes }
    },
    onSuccess: (_r, { l, etapa }) => toast(`${l.nome}: ${nomeEtapaLead(etapa)}.`),
    onError: (e, _v, ctx) => { if (ctx?.antes) qc.setQueryData(chaveLeads(perfil?.escritorioId), ctx.antes); toast((e as Error).message) },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['leads'] }); qc.invalidateQueries({ queryKey: ['funil-indicadores'] }) },
  })
  function pedir(l: Lead, etapa: EtapaLead) {
    if (etapa === l.etapa) return
    if (etapa === 'contratou') return setConverter(l)
    if (etapa === 'perdido') return setPerdido(l)
    mover.mutate({ l, etapa })
  }
  const arr = useArrastarCartao((id, etapa) => {
    const l = q.data?.find((x) => x.id === id)
    if (l) pedir(l, etapa as EtapaLead)
  })
  const alvo = arr.estado.alvo
  const abertos = ETAPAS_ABERTAS.reduce((n, e) => n + cols[e].length, 0)
  const encerrados = [...cols.contratou, ...cols.perdido].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))

  const podeCriarLead = permissoes.pode('atendimentos', 'criar')
  return (
    <div className="pagina pagina-larga">
      <div className="pagina-cabeca">
        <div>
          <h1>Atendimentos</h1>
          <p className="muted">{q.isSuccess ? `${abertos} em andamento. ` : ''}Quem entrou em contato e ainda não é cliente.</p>
        </div>
        {podeCriarLead && <div className="pagina-acoes"><Button variant="secondary" onClick={() => setImportar(true)}>Importar planilha</Button><Button onClick={() => setNovo(true)}>Novo atendimento</Button></div>}
      </div>

      {q.isLoading && <Carregando texto="Carregando os atendimentos…" />}
      {q.isError && <Panel><ErrorState onRetry={() => q.refetch()} /></Panel>}
      {q.isSuccess && q.data.length === 0 && (
        <Panel><Empty title="Nenhum atendimento ainda." action={podeCriarLead ? <Button onClick={() => setNovo(true)}>Incluir o primeiro</Button> : undefined}>Inclua aqui cada pessoa que chamar no WhatsApp, Instagram ou telefone, para ninguém ficar sem resposta.</Empty></Panel>
      )}
      {q.isSuccess && q.data.length > 0 && <>
        <Indicadores rotulo="Resumo dos atendimentos" itens={[
          { id: 'and', rotulo: 'Em andamento', valor: abertos },
          ...ETAPAS_ABERTAS.slice(0, 2).map((e) => ({ id: e, rotulo: nomeEtapaLead(e), valor: cols[e].length })),
          { id: 'ct', rotulo: 'Viraram clientes (60 dias)', valor: cols.contratou.length, tom: 'ok' as const },
          { id: 'pd', rotulo: 'Não fecharam (60 dias)', valor: cols.perdido.length },
        ]} />
        <div className="hv-barra clientes-barra">
          <label htmlFor="ld-busca" className="sr-only">Buscar atendimento por nome, assunto ou telefone</label>
          <input id="ld-busca" type="search" className="hv-input tarefas-busca" placeholder="Nome, assunto ou telefone" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <label htmlFor="ld-filtro-origem" className="sr-only">Origem</label>
          <select id="ld-filtro-origem" className="hv-input clientes-ordem" value={origem} onChange={(e) => setOrigem(e.target.value)}>
            <option value="">Todas as origens</option>{ORIGENS.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </div>
        <div className="etapas-abas" role="tablist" aria-label="Etapas do atendimento">
          {ETAPAS_ABERTAS.map((e) => (
            <button key={e} type="button" role="tab" className="etapa-aba" aria-selected={aba === e} data-etapa={e} data-alvo={alvo === e ? 'true' : undefined} data-vazia={cols[e].length === 0 ? 'true' : undefined} onClick={() => setAba(e)}>
              {nomeEtapaLead(e)} <span className="etapa-aba-n">{cols[e].length}</span>
            </button>
          ))}
        </div>
        <div className="quadro quadro-3" role="region" aria-label="Quadro de atendimentos" tabIndex={0}>
          {ETAPAS_ABERTAS.map((e) => (
            <section key={e} className="coluna" data-ativa={aba === e ? 'true' : undefined} data-alvo={alvo === e ? 'true' : undefined} aria-label={`${nomeEtapaLead(e)}: ${cols[e].length}`}
              data-etapa={e}>
              <h2 className="coluna-titulo"><span>{nomeEtapaLead(e)}</span><span className="coluna-n">{cols[e].length}</span></h2>
              <ul className="coluna-lista">{cols[e].map((l) => <CartaoLead key={l.id} l={l} hoje={hoje} equipe={nomes} aoEditar={setEditar} aoMover={pedir} arrasto={arr.props(l.id, l.etapa) as HTMLAttributes<HTMLLIElement>} engolirClique={arr.engolirClique} />)}</ul>
              {cols[e].length === 0 && <p className="coluna-vazia">Ninguém nesta etapa.</p>}
            </section>
          ))}
        </div>
        <FaixaFunil />
        {encerrados.length > 0 && (
          <Panel title="Encerrados nos últimos 60 dias" labelId="ld-fechados">
            <div className="hv-panel-body"><Button size="sm" variant="ghost" aria-expanded={fechados} onClick={() => setFechados(!fechados)}>{fechados ? 'Esconder' : `Ver ${encerrados.length}`}</Button></div>
            {fechados && <ul className="fin-lista">{encerrados.map((l) => (
              <li key={l.id} className="fin-linha"><div className="fin-texto"><span className="fin-titulo">{l.nome}</span>
                <span className="fin-sub">{nomeEtapaLead(l.etapa)}{l.motivoPerda ? ` · ${l.motivoPerda}` : ''}{l.origem ? ` · ${l.origem}` : ''}</span></div></li>
            ))}</ul>}
          </Panel>
        )}
      </>}

      <ImportarPlanilha aberto={importar} aoFechar={() => setImportar(false)} />
      <LeadDialog lead={editar} aberto={novo || !!editar} aoFechar={() => { setNovo(false); setEditar(null) }} />
      <ConverterDialog lead={converter} aoFechar={() => setConverter(null)} />
      <PerdidoDialog lead={perdido} aoFechar={() => setPerdido(null)} />
    </div>
  )
}
