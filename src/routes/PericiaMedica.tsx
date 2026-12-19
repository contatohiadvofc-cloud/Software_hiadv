import { useMemo, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { useRecursos } from '../data/consultas'
import { Button } from '../design/components/Button'
import { Badge } from '../design/components/Badge'
import { CampoData } from '../design/components/CampoData'
import { useToast } from '../design/components/Toast'
import { dataBR } from '../data/datas'
import { diaSP } from '../data/seuDia'
import {
  CONCLUSOES, DIAS_PADRAO, IMPUGNACOES, ITENS_PREPARO, PERGUNTAS_LAUDO, TAREFAS_PERICIA, conferirEspecialidade, crmTela, ehJudicial,
  laudosDoMesmoPerito, lerCids, lerSugestaoLaudo, notaLaudo, preparoFeito, rotuloEspecialidade, varasDe, MAX_PDF_LAUDO,
  type Conclusao, type ItemPreparo, type SugestaoLaudo, type Impugnacao, type Justica, type PerguntaLaudo, type PericiaFicha, type Perito, type TarefaPericia,
} from '../data/pericias'
import './pericia.css'

const ROTULO_CONCLUSAO: Record<Conclusao, string> = { favoravel: 'Favorável', parcial: 'Parcial', desfavoravel: 'Desfavorável' }
const TOM_CONCLUSAO = { favoravel: 'success', parcial: 'warning', desfavoravel: 'danger' } as const

/**
 * Parte "perícia médica" da janela da perícia (hiadv86): perito e nomeação, aviso de especialidade,
 * preparo, avaliação do laudo e laudos do mesmo perito. Sem o hiadv86 no servidor, não aparece.
 */
export function PericiaMedica({ periciaId }: { periciaId: string }) {
  const api = useApi()
  const { perfil } = useSessao()
  const eid = perfil?.escritorioId
  const ficha = useQuery({ queryKey: ['pericia-ficha', eid, periciaId], queryFn: () => api.periciaFicha(periciaId), enabled: !!perfil, retry: false })
  const peritos = useQuery({ queryKey: ['peritos', eid], queryFn: () => api.peritos(), enabled: !!perfil && !!ficha.data, staleTime: 60_000 })
  const linhas = useQuery({ queryKey: ['pericias-peritos', eid], queryFn: () => api.periciasDePeritos(), enabled: !!perfil && !!ficha.data?.peritoId, staleTime: 60_000 })

  if (ficha.isLoading) return <p className="muted" role="status">Carregando a perícia…</p>
  if (ficha.isError) return <p className="hv-error" role="alert">Não deu para carregar o perito e o laudo. {(ficha.error as Error).message}</p>
  if (!ficha.data || ficha.data.tipo === 'social') return null
  const f = ficha.data
  const perito = (peritos.data ?? []).find((p) => p.id === f.peritoId) ?? null
  return (
    <div className="per-blocos">
      <BlocoPerito f={f} perito={perito} peritos={peritos.data ?? []} varas={varasDe(linhas.data ?? [])} />
      <BlocoPreparo f={f} />
      <BlocoLaudo f={f} />
      {perito && <BlocoMesmoPerito perito={perito} linhas={laudosDoMesmoPerito(linhas.data ?? [], perito.id, f.id)} />}
    </div>
  )
}

function useAtualizar() {
  const qc = useQueryClient()
  return () => { for (const k of ['pericia-ficha', 'peritos', 'pericias-peritos', 'tarefas', 'seu-dia', 'atencao', 'linha']) qc.invalidateQueries({ queryKey: [k] }) }
}

// ------------------------------------------------------------------ perito e nomeação

function BlocoPerito({ f, perito, peritos, varas }: { f: PericiaFicha; perito: Perito | null; peritos: Perito[]; varas: string[] }) {
  const api = useApi()
  const toast = useToast()
  const atualizar = useAtualizar()
  const judicial = ehJudicial(f)
  const [editando, setEditando] = useState(false)
  const [r, setR] = useState({ peritoId: '', vara: '', justica: '' as Justica | '', cids: '', intimacao: '' })
  const [erro, setErro] = useState<string | null>(null)
  const salvar = useMutation({
    mutationFn: (d: Parameters<typeof api.salvarPericiaPerito>[1]) => api.salvarPericiaPerito(f.id, d),
    onSuccess: () => { toast('Perícia salva.'); setEditando(false); atualizar() },
    onError: (e) => setErro((e as Error).message),
  })
  const conf = conferirEspecialidade(perito?.especialidades ?? [], f.cids)

  function abrir() {
    setR({ peritoId: f.peritoId ?? '', vara: f.vara ?? '', justica: f.justica ?? '', cids: (f.cids.length ? f.cids : f.cidsSugeridos).join(', '), intimacao: f.nomeacaoIntimadaEm ?? '' })
    setErro(null); setEditando(true)
  }
  function enviar(e: React.FormEvent) {
    e.preventDefault()
    const { cids, invalidos } = lerCids(r.cids)
    if (invalidos.length) return setErro(`CID que não deu para ler: ${invalidos.join(', ')}. Use, por exemplo, S82.1 ou M75.`)
    if (cids.length > 12) return setErro('Até 12 CIDs.')
    salvar.mutate({ peritoId: r.peritoId || null, vara: r.vara, justica: r.justica || null, cids, nomeacaoIntimadaEm: r.intimacao || null })
  }

  return (
    <section className="per-bloco" aria-labelledby="per-perito">
      <div className="per-cabeca">
        <h3 id="per-perito">Perito</h3>
        {!editando && <Button variant="ghost" size="sm" onClick={abrir}>{f.peritoId || f.cids.length ? 'Editar' : 'Informar perito e CIDs'}</Button>}
      </div>
      {editando ? (
        <form className="ficha-form" onSubmit={enviar} noValidate>
          <div className="hv-field">
            <label htmlFor="per-quem">Perito</label>
            <select id="per-quem" className="hv-input" value={r.peritoId} onChange={(e) => setR({ ...r, peritoId: e.target.value })}>
              <option value="">Ainda não nomeado</option>
              {peritos.filter((p) => p.ativo || p.id === r.peritoId).map((p) => <option key={p.id} value={p.id}>{p.nome}{p.especialidades.length ? ` · ${rotuloEspecialidade(p.especialidades[0])}` : ''}</option>)}
            </select>
            <small className="hv-hint">Não está na lista? <Link to="/agenda/peritos" className="hv-link">Cadastre em Peritos</Link>.</small>
          </div>
          <div className="hv-field">
            <label htmlFor="per-cids">CIDs da inicial</label>
            <input id="per-cids" className="hv-input" value={r.cids} placeholder="S82.1, M75" autoCapitalize="characters" onChange={(e) => setR({ ...r, cids: e.target.value.toUpperCase() })} />
            {!f.cids.length && f.cidsSugeridos.length > 0 && <small className="hv-hint">Trouxe da outra perícia deste caso.</small>}
          </div>
          {judicial && (
            <div className="ficha-campos">
              <div className="hv-field">
                <label htmlFor="per-vara">Vara</label>
                <input id="per-vara" className="hv-input" list="per-varas" maxLength={160} value={r.vara} placeholder="1ª Vara Federal de…" onChange={(e) => setR({ ...r, vara: e.target.value })} />
                <datalist id="per-varas">{varas.map((v) => <option key={v} value={v} />)}</datalist>
              </div>
              <div className="hv-field">
                <label htmlFor="per-just">Justiça</label>
                <select id="per-just" className="hv-input" value={r.justica} onChange={(e) => setR({ ...r, justica: e.target.value as Justica | '' })}>
                  <option value="">Escolha</option><option value="federal">Federal</option><option value="estadual">Estadual (acidentária)</option>
                </select>
              </div>
              <div className="hv-field" data-largo="true">
                <label htmlFor="per-intim">Intimação da nomeação</label>
                <CampoData id="per-intim" valor={r.intimacao} max={diaSP(new Date())} aoMudar={(v) => setR({ ...r, intimacao: v })} />
              </div>
            </div>
          )}
          {erro && <p className="hv-error" role="alert">{erro}</p>}
          <div className="catalogo-linha">
            <Button type="submit" disabled={salvar.isPending}>{salvar.isPending ? 'Salvando…' : 'Salvar'}</Button>
            <Button variant="ghost" onClick={() => setEditando(false)}>Cancelar</Button>
          </div>
        </form>
      ) : (
        <>
          <dl className="ficha-campos">
            <div><dt>Perito</dt><dd>{perito ? perito.nome : 'Ainda não nomeado'}{perito && crmTela(perito) && <small className="muted per-crm num"> · {crmTela(perito)}{perito.rqe ? ` · RQE ${perito.rqe}` : ''}</small>}</dd></div>
            <div><dt>Especialidade</dt><dd>{perito?.especialidades.length ? perito.especialidades.map(rotuloEspecialidade).join(', ') : '—'}</dd></div>
            <div><dt>CIDs da inicial</dt><dd className="num">{f.cids.length ? f.cids.join(', ') : '—'}</dd></div>
            {judicial && <div><dt>Vara</dt><dd>{f.vara ?? '—'}</dd></div>}
          </dl>
          {conf.situacao === 'diferente' && (
            <div className="per-aviso" role="note">
              <Badge tone="warning">Especialidade diferente</Badge>
              <p>Os CIDs pedem {conf.esperadas.slice(0, 2).map(rotuloEspecialidade).join(' ou ')}. O perito é de {perito!.especialidades.map(rotuloEspecialidade).join(', ')}.</p>
              {judicial && <CriarTarefa f={f} tipo="impugnar_nomeacao" inicio={f.nomeacaoIntimadaEm} />}
            </div>
          )}
          {conf.situacao === 'bate' && <p className="per-ok"><Badge tone="success">Especialidade confere</Badge> {conf.comum.map(rotuloEspecialidade).join(', ')}</p>}
        </>
      )}
    </section>
  )
}

// ------------------------------------------------------------------ tarefa com prazo em dias úteis

function CriarTarefa({ f, tipo, inicio }: { f: PericiaFicha; tipo: TarefaPericia; inicio: string | null }) {
  const api = useApi()
  const toast = useToast()
  const atualizar = useAtualizar()
  const ja = f.tarefas.find((t) => t.tipo === tipo)
  const [aberto, setAberto] = useState(false)
  const [d, setD] = useState({ inicio: inicio ?? '', dias: String(DIAS_PADRAO) })
  const [erro, setErro] = useState<string | null>(null)
  const criar = useMutation({
    mutationFn: () => api.criarTarefaPericia(f.id, tipo, d.inicio, Number(d.dias)),
    onSuccess: (x) => { toast(x.ja ? `Essa tarefa já existia (prazo ${dataBR(x.prazo)}).` : `Tarefa criada. Prazo: ${dataBR(x.prazo)}.`); setAberto(false); atualizar() },
    onError: (e) => setErro((e as Error).message),
  })
  const info = TAREFAS_PERICIA[tipo]
  if (ja) return <p className="per-tarefa-feita"><Badge tone="info">Tarefa criada</Badge> {info.rotulo} · prazo <span className="num">{dataBR(ja.prazo)}</span></p>
  if (!aberto) return <Button variant="secondary" size="sm" onClick={() => { setD({ inicio: inicio ?? '', dias: String(DIAS_PADRAO) }); setErro(null); setAberto(true) }}>Criar tarefa: {info.rotulo.toLowerCase()}</Button>
  return (
    <form className="per-tarefa" onSubmit={(e) => {
      e.preventDefault()
      const n = Number(d.dias)
      if (!d.inicio) return setErro('Informe a data da intimação.')
      if (!Number.isInteger(n) || n < 1 || n > 60) return setErro('Use de 1 a 60 dias úteis.')
      criar.mutate()
    }} noValidate>
      <div className="hv-field"><label htmlFor={`pt-ini-${tipo}`}>{tipo === 'manifestar_laudo' ? 'Intimação do laudo' : 'Intimação da nomeação'}</label>
        <CampoData id={`pt-ini-${tipo}`} valor={d.inicio} max={diaSP(new Date())} aoMudar={(v) => setD({ ...d, inicio: v })} /></div>
      <div className="hv-field per-dias"><label htmlFor={`pt-dias-${tipo}`}>Dias úteis</label>
        <input id={`pt-dias-${tipo}`} className="hv-input num" inputMode="numeric" maxLength={2} value={d.dias} onChange={(e) => setD({ ...d, dias: e.target.value.replace(/\D/g, '') })} /></div>
      <small className="hv-hint">{info.base}. A contagem pula fins de semana, feriados e o recesso.</small>
      {erro && <p className="hv-error" role="alert">{erro}</p>}
      <div className="catalogo-linha">
        <Button type="submit" size="sm" disabled={criar.isPending}>{criar.isPending ? 'Criando…' : 'Criar tarefa'}</Button>
        <Button variant="ghost" size="sm" onClick={() => setAberto(false)}>Cancelar</Button>
      </div>
    </form>
  )
}

// ------------------------------------------------------------------ preparo

function BlocoPreparo({ f }: { f: PericiaFicha }) {
  const api = useApi()
  const toast = useToast()
  const atualizar = useAtualizar()
  const [marcados, setMarcados] = useState(f.preparo)
  const salvar = useMutation({
    mutationFn: (p: typeof f.preparo) => api.salvarPreparoPericia(f.id, p),
    onSuccess: atualizar,
    onError: (e) => { toast(`Não foi possível salvar: ${(e as Error).message}`, 'danger'); setMarcados(f.preparo) },
  })
  const judicial = ehJudicial(f)
  const itens = ITENS_PREPARO.filter((i) => judicial || (i.id !== 'quesitos' && i.id !== 'assistente'))
  const feito = (id: ItemPreparo) => preparoFeito(f, marcados, id)
  const feitos = itens.filter((i) => feito(i.id)).length
  const marcar = (id: ItemPreparo, v: boolean) => { const n = { ...marcados, [id]: v }; setMarcados(n); salvar.mutate(n) }
  return (
    <section className="per-bloco" aria-labelledby="per-preparo">
      <div className="per-cabeca"><h3 id="per-preparo">Preparo</h3><span className="muted num">{feitos} de {itens.length}</span></div>
      <div className="per-preparo">
        {(['escritorio', 'cliente'] as const).map((g) => (
          <fieldset key={g}>
            <legend>{g === 'escritorio' ? 'Escritório' : 'O cliente leva'}</legend>
            {itens.filter((i) => i.grupo === g).map((i) => {
              const auto = f.preparoAuto[i.id]
              // marcado sozinho: fica marcado enquanto a tarefa estiver concluída ou o arquivo estiver no caso
              return (
                <label key={i.id} className="alternar hv-check">
                  <input type="checkbox" checked={feito(i.id)} disabled={!!auto} onChange={(e) => marcar(i.id, e.target.checked)} />
                  <span className="per-item">{i.rotulo}{auto && <small className="muted">{auto === 'Tarefa concluída' ? auto : `Em Documentos: ${auto}`}</small>}</span>
                </label>
              )
            })}
          </fieldset>
        ))}
      </div>
      {judicial && (
        <div className="per-acoes">
          {!feito('quesitos') && <CriarTarefa f={f} tipo="quesitos" inicio={f.nomeacaoIntimadaEm} />}
          {!feito('assistente') && <CriarTarefa f={f} tipo="assistente" inicio={f.nomeacaoIntimadaEm} />}
        </div>
      )}
    </section>
  )
}

// ------------------------------------------------------------------ laudo

function BlocoLaudo({ f }: { f: PericiaFicha }) {
  const api = useApi()
  const toast = useToast()
  const atualizar = useAtualizar()
  const judicial = ehJudicial(f)
  const [editando, setEditando] = useState(false)
  const [r, setR] = useState({ conclusao: '' as Conclusao | '', entregueEm: '', intimadoEm: '', respostas: {} as Partial<Record<PerguntaLaudo, boolean>>, nota: '' })
  const [erro, setErro] = useState<string | null>(null)
  const [sug, setSug] = useState<SugestaoLaudo | null>(null)
  const podeIA = useRecursos().pode('ia')
  const avaliar = useMutation({
    mutationFn: () => api.avaliarLaudo(f.id, { conclusao: r.conclusao as Conclusao, entregueEm: r.entregueEm, intimadoEm: r.intimadoEm || null, respostas: r.respostas, nota: r.nota }),
    onSuccess: () => { toast('Avaliação do laudo salva.'); setEditando(false); atualizar() },
    onError: (e) => setErro((e as Error).message),
  })
  const impugnar = useMutation({
    mutationFn: (v: Impugnacao) => api.salvarImpugnacaoLaudo(f.id, v),
    onSuccess: () => { toast('Resultado salvo.'); atualizar() },
    onError: (e) => toast(`Não foi possível salvar: ${(e as Error).message}`, 'danger'),
  })
  const nota = notaLaudo(f.avaliacao)
  const aconteceu = f.dataHora.slice(0, 10) <= diaSP(new Date())

  function abrir() {
    setR({ conclusao: f.conclusao ?? '', entregueEm: f.laudoEntregueEm ?? '', intimadoEm: f.laudoIntimadoEm ?? '', respostas: { ...f.avaliacao }, nota: f.avaliacao.nota ?? '' })
    setErro(null); setSug(null); setEditando(true)
  }
  function sugerir(x: SugestaoLaudo) {
    setSug(x)
    setR((a) => ({ ...a, conclusao: x.conclusao ?? a.conclusao, respostas: { ...a.respostas, ...x.respostas } }))
  }
  function enviar(e: React.FormEvent) {
    e.preventDefault()
    if (!r.entregueEm) return setErro('Informe quando o laudo foi entregue.')
    if (!r.conclusao) return setErro('Escolha a conclusão do laudo.')
    if (r.nota.length > 1000) return setErro('A anotação passou de 1000 caracteres.')
    avaliar.mutate()
  }

  return (
    <section className="per-bloco" aria-labelledby="per-laudo">
      <div className="per-cabeca">
        <h3 id="per-laudo">Laudo</h3>
        {!editando && f.conclusao && <Button variant="ghost" size="sm" onClick={abrir}>Editar avaliação</Button>}
      </div>
      {editando ? (
        <form className="ficha-form" onSubmit={enviar} noValidate>
          {podeIA && <LerLaudoIA f={f} sug={sug} aoSugerir={sugerir} />}
          <div className="ficha-campos">
            <div className="hv-field"><label htmlFor="pl-ent">Entregue em</label><CampoData id="pl-ent" valor={r.entregueEm} min={f.dataHora.slice(0, 10)} max={diaSP(new Date())} aoMudar={(v) => setR({ ...r, entregueEm: v })} /></div>
            {judicial && <div className="hv-field"><label htmlFor="pl-int">Intimação do laudo</label><CampoData id="pl-int" valor={r.intimadoEm} min={r.entregueEm || undefined} max={diaSP(new Date())} aoMudar={(v) => setR({ ...r, intimadoEm: v })} /></div>}
          </div>
          <div className="hv-field">
            <span className="hv-label" id="pl-concl">Conclusão</span>
            <div className="segmentos" role="group" aria-labelledby="pl-concl">
              {CONCLUSOES.map((c) => <button key={c.id} type="button" aria-pressed={r.conclusao === c.id} onClick={() => setR({ ...r, conclusao: c.id })}>{c.rotulo}</button>)}
            </div>
          </div>
          <fieldset className="per-perguntas">
            <legend>O laudo…</legend>
            {PERGUNTAS_LAUDO.map((p) => (
              <div key={p.id} className="per-pergunta">
                <span id={`pq-${p.id}`}>{p.rotulo}</span>
                <div className="segmentos" role="group" aria-labelledby={`pq-${p.id}`}>
                  {([true, false] as const).map((v) => <button key={String(v)} type="button" aria-pressed={r.respostas[p.id] === v} onClick={() => setR({ ...r, respostas: { ...r.respostas, [p.id]: v } })}>{v ? 'Sim' : 'Não'}</button>)}
                </div>
                {sug?.motivos[p.id] && <small className="muted per-motivo">IA: {sug.motivos[p.id]}</small>}
              </div>
            ))}
          </fieldset>
          <div className="hv-field"><label htmlFor="pl-nota">Anotação</label><textarea id="pl-nota" className="hv-input textarea" rows={3} maxLength={1000} value={r.nota} placeholder="Ex.: não mediu a amplitude do joelho." onChange={(e) => setR({ ...r, nota: e.target.value })} /></div>
          {erro && <p className="hv-error" role="alert">{erro}</p>}
          <div className="catalogo-linha">
            <Button type="submit" disabled={avaliar.isPending}>{avaliar.isPending ? 'Salvando…' : 'Salvar avaliação'}</Button>
            <Button variant="ghost" onClick={() => setEditando(false)}>Cancelar</Button>
          </div>
        </form>
      ) : f.conclusao ? (
        <>
          <dl className="ficha-campos">
            <div><dt>Conclusão</dt><dd><Badge tone={TOM_CONCLUSAO[f.conclusao]}>{ROTULO_CONCLUSAO[f.conclusao]}</Badge></dd></div>
            <div><dt>Qualidade</dt><dd className="num">{nota ? `${nota.sim} de ${nota.total} itens` : '—'}</dd></div>
            <div><dt>Entregue em</dt><dd className="num">{dataBR(f.laudoEntregueEm)}</dd></div>
            {judicial && <div><dt>Intimação do laudo</dt><dd className="num">{f.laudoIntimadoEm ? dataBR(f.laudoIntimadoEm) : '—'}</dd></div>}
            {f.avaliacao.nota && <div data-largo="true"><dt>Anotação</dt><dd className="detalhe-dia-texto">{f.avaliacao.nota}</dd></div>}
          </dl>
          {nota && nota.sim < nota.total && (
            <ul className="per-falhas">{PERGUNTAS_LAUDO.filter((p) => f.avaliacao[p.id] === false).map((p) => <li key={p.id}>Não: {p.rotulo.toLowerCase()}</li>)}</ul>
          )}
          {judicial && f.conclusao !== 'favoravel' && <div className="per-acoes"><CriarTarefa f={f} tipo="manifestar_laudo" inicio={f.laudoIntimadoEm} /></div>}
          {judicial && (
            <div className="hv-field per-impug">
              <label htmlFor="pl-imp">Impugnação do laudo</label>
              <select id="pl-imp" className="hv-input" value={f.impugnacao ?? ''} disabled={impugnar.isPending} onChange={(e) => impugnar.mutate(e.target.value as Impugnacao)}>
                {!f.impugnacao && <option value="">Escolha</option>}
                {IMPUGNACOES.map((i) => <option key={i.id} value={i.id}>{i.rotulo}</option>)}
              </select>
            </div>
          )}
        </>
      ) : aconteceu ? (
        <div className="per-acoes"><p className="muted">O laudo já chegou?</p><Button variant="secondary" size="sm" onClick={abrir}>Avaliar laudo</Button></div>
      ) : (
        <p className="muted">A avaliação abre depois da perícia.</p>
      )}
    </section>
  )
}

/** Lê o PDF (ou o texto colado) do laudo com a IA do escritório e preenche o formulário. Nada é salvo sem o advogado. */
function LerLaudoIA({ f, sug, aoSugerir }: { f: PericiaFicha; sug: SugestaoLaudo | null; aoSugerir: (s: SugestaoLaudo) => void }) {
  const api = useApi()
  const [aberto, setAberto] = useState(false)
  const arq = useRef<HTMLInputElement>(null)
  const [pdf, setPdf] = useState<{ nome: string; base64: string } | null>(null)
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const ler = useMutation({
    mutationFn: async () => lerSugestaoLaudo(await api.iaLaudo({ acao: 'resumo_documento', formato: 'laudo', texto, pdf: pdf ?? undefined, caso: { cids: f.cids.join(', ') || null } })),
    onSuccess: (x) => { aoSugerir(x); setAberto(false); setErro(null) },
    onError: (e) => setErro((e as Error).message),
  })
  async function escolher(arq: File | undefined) {
    setErro(null); setPdf(null)
    if (!arq) return
    if (arq.type !== 'application/pdf') return setErro('Escolha um arquivo PDF.')
    if (arq.size > MAX_PDF_LAUDO) return setErro('O PDF passou de 10 MB. Cole o texto do laudo.')
    const url = await new Promise<string>((ok, falha) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => falha(r.error); r.readAsDataURL(arq) })
    setPdf({ nome: arq.name, base64: url.slice(url.indexOf(',') + 1) })
  }
  if (!aberto) {
    return (
      <div className="per-ia">
        {sug
          ? <p className="per-ia-aviso" role="status"><strong>Sugestão da IA.</strong> Confira cada resposta antes de salvar.{sug.resumo && ` ${sug.resumo}`}</p>
          : <Button variant="secondary" size="sm" onClick={() => setAberto(true)}>Ler o laudo com IA</Button>}
      </div>
    )
  }
  return (
    <div className="per-ia per-ia-ler">
      <div className="catalogo-linha">
        <input ref={arq} type="file" accept="application/pdf,.pdf" hidden aria-label="Escolher o PDF do laudo" onChange={(e) => { void escolher(e.target.files?.[0]); e.target.value = '' }} />
        <Button variant="secondary" size="sm" onClick={() => arq.current?.click()}>{pdf ? 'Trocar PDF' : 'Escolher PDF'}</Button>
        <span className="muted per-ia-arquivo">{pdf ? pdf.nome : 'Nenhum PDF escolhido'}</span>
      </div>
      <div className="hv-field"><label htmlFor="pl-txt">Ou cole o texto</label><textarea id="pl-txt" className="hv-input textarea" rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} /></div>
      {erro && <p className="hv-error" role="alert">{erro}</p>}
      <div className="catalogo-linha">
        <Button size="sm" disabled={ler.isPending || (!pdf && !texto.trim())} onClick={() => ler.mutate()}>{ler.isPending ? 'Lendo…' : 'Ler'}</Button>
        <Button variant="ghost" size="sm" onClick={() => setAberto(false)}>Cancelar</Button>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ prova emprestada

function BlocoMesmoPerito({ perito, linhas }: { perito: Perito; linhas: ReturnType<typeof laudosDoMesmoPerito> }) {
  const [todos, setTodos] = useState(false)
  const vistos = useMemo(() => (todos ? linhas : linhas.slice(0, 4)), [linhas, todos])
  return (
    <section className="per-bloco" aria-labelledby="per-mesmo">
      <div className="per-cabeca"><h3 id="per-mesmo">Laudos do mesmo perito</h3><Link to="/agenda/peritos" search={{ aba: 'painel' }} className="hv-link">Painel</Link></div>
      {linhas.length === 0 ? <p className="muted">Nenhum outro laudo de {perito.nome} no escritório.</p> : (
        <>
          <ul className="per-lista">
            {vistos.map((l) => (
              <li key={l.id}>
                <span><strong>{l.cliente ?? 'Cliente'}</strong><small className="muted num"> · {dataBR(l.dataHora.slice(0, 10))}{l.cids.length ? ` · ${l.cids.join(', ')}` : ''}{l.vara ? ` · ${l.vara}` : ''}</small></span>
                {l.conclusao && <Badge tone={TOM_CONCLUSAO[l.conclusao]}>{ROTULO_CONCLUSAO[l.conclusao]}</Badge>}
                {l.casoId && <Link to="/area/caso/$id" params={{ id: l.casoId }} className="hv-link">Abrir caso</Link>}
              </li>
            ))}
          </ul>
          {linhas.length > 4 && <Button variant="ghost" size="sm" onClick={() => setTodos(!todos)}>{todos ? 'Mostrar menos' : `Ver os ${linhas.length}`}</Button>}
          <p className="hv-hint">Laudos em casos parecidos podem servir de prova emprestada. Confira o sigilo antes de juntar.</p>
        </>
      )}
    </section>
  )
}
