import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { PLANOS_VISIVEIS, WHATSAPP_HIADV, preco } from '../data/adesao'
import {
  IMPLANTACAO, NOMES_CATEGORIA, NOMES_STATUS_CHAMADO, NOMES_STATUS_COBRANCA, TOM_COBRANCA, TOTAL_IMPLANTACAO, documentoValido, prazoTexto, progressoImplantacao,
  type CategoriaChamado, type Chamado, type Cobranca, type DadosCobranca,
} from '../data/posvenda'
import { dataTela } from '../data/publicacoes'
import { Panel } from '../design/components/Panel'
import { Button } from '../design/components/Button'
import { Badge } from '../design/components/Badge'
import { Empty } from '../design/components/Empty'
import { Carregando } from '../design/components/Carregando'
import { Copiar } from '../design/components/Copiar'
import { useToast } from '../design/components/Toast'
import { mascaraCep, mascaraDocumento, mascaraTelefone, tipoDocumento } from '../data/mascaras'
import { COMPLEMENTO_GERID } from '../data/planos'
import { BarraCotaGerid } from './CotaGerid'

type Aba = 'suporte' | 'implantacao' | 'plano'
const ABAS: [Aba, string][] = [['suporte', 'Suporte'], ['implantacao', 'Implantação'], ['plano', 'Plano e pagamentos']]
const horaTela = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

/** Seu HiAdv (só o Gestor): suporte com os fundadores, roteiro de implantação e o plano com os pagamentos. */
export function SeuHiadv() {
  const [aba, setAba] = useState<Aba>('suporte')
  return (
    <div className="pagina sh">
      <header className="pagina-cabeca"><div><h1>Seu HiAdv</h1><p className="muted">Fale com os fundadores, acompanhe a implantação e os pagamentos do plano.</p></div></header>
      <div className="mc-abas" role="group" aria-label="Seções">
        {ABAS.map(([id, nome]) => <button key={id} type="button" className="hv-chip" aria-pressed={aba === id} onClick={() => setAba(id)}>{nome}</button>)}
      </div>
      {aba === 'suporte' && <Suporte />}
      {aba === 'implantacao' && <Implantacao />}
      {aba === 'plano' && <Plano />}
    </div>
  )
}

export function ConversaChamado({ c, aoResponder, aoResolver, ocupado }: { c: Chamado; aoResponder: (t: string) => void; aoResolver: () => void; ocupado: boolean }) {
  const [texto, setTexto] = useState('')
  const prazo = c.status === 'aberto' ? prazoTexto(c.prazoResposta) : null
  return (
    <details className="sh-chamado" data-status={c.status}>
      <summary>
        <span className="sh-ch-assunto">{c.assunto}</span>
        <span className="sh-ch-meta">{c.escritorioNome ? `${c.escritorioNome} · ` : ''}{NOMES_CATEGORIA[c.categoria]} · {horaTela(c.criadoEm)}</span>
        <Badge tone={c.status === 'resolvido' ? 'success' : c.status === 'respondido' ? 'info' : prazo?.atrasado ? 'danger' : 'warning'}>{prazo ? prazo.texto : NOMES_STATUS_CHAMADO[c.status]}</Badge>
      </summary>
      <ol className="sh-msgs">
        {c.mensagens.map((m, i) => <li key={i} data-hiadv={m.hiadv ? 'sim' : undefined}><small>{m.hiadv ? 'HiAdv' : m.autor} · {horaTela(m.em)}</small><p>{m.texto}</p></li>)}
      </ol>
      {c.status !== 'resolvido' && (
        <form className="sh-responder" onSubmit={(e) => { e.preventDefault(); if (texto.trim()) { aoResponder(texto.trim()); setTexto('') } }}>
          <textarea className="hv-input" rows={2} maxLength={4000} aria-label="Responder" placeholder="Escreva a resposta" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <div className="sh-acoes"><Button type="submit" size="sm" disabled={!texto.trim() || ocupado}>Enviar</Button><Button type="button" size="sm" variant="ghost" disabled={ocupado} onClick={aoResolver}>Marcar como resolvido</Button></div>
        </form>
      )}
    </details>
  )
}

function Suporte() {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast(); const { perfil } = useSessao()
  const q = useQuery({ queryKey: ['chamados', perfil?.escritorioId], queryFn: () => api.chamados(), enabled: !!perfil })
  const [assunto, setAssunto] = useState(''); const [categoria, setCategoria] = useState<CategoriaChamado>('duvida'); const [texto, setTexto] = useState(''); const [erro, setErro] = useState<string | null>(null)
  const atualizar = () => qc.invalidateQueries({ queryKey: ['chamados'] })
  const abrir = useMutation({ mutationFn: () => api.abrirChamado(assunto.trim(), categoria, texto.trim()), onSuccess: () => { toast('Chamado aberto. A resposta vem em até 6 horas, das 8h às 18h.'); setAssunto(''); setTexto(''); atualizar() }, onError: (e) => setErro((e as Error).message) })
  const responder = useMutation({ mutationFn: (x: { id: string; t: string }) => api.responderChamado(x.id, x.t), onSuccess: atualizar, onError: (e) => toast((e as Error).message) })
  const resolver = useMutation({ mutationFn: (id: string) => api.resolverChamado(id), onSuccess: () => { toast('Chamado resolvido.'); atualizar() }, onError: (e) => toast((e as Error).message) })
  function enviar(e: FormEvent) { e.preventDefault(); setErro(null); if (assunto.trim().length < 3 || texto.trim().length < 5) return setErro('Escreva o assunto e conte o que aconteceu.'); abrir.mutate() }
  const whats = `https://wa.me/55${WHATSAPP_HIADV}?text=${encodeURIComponent('Olá! Sou gestor de um escritório no HiAdv e preciso de ajuda.')}`
  return (
    <>
      <Panel title="Abrir um chamado" labelId="sh-novo">
        <form className="hv-panel-body sh-form" onSubmit={enviar} noValidate>
          <label>Assunto<input className="hv-input" maxLength={120} value={assunto} onChange={(e) => { setAssunto(e.target.value); setErro(null) }} placeholder="Ex.: publicação sem processo ligado" /></label>
          <label>Tipo<select className="hv-input" value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaChamado)}>{(Object.keys(NOMES_CATEGORIA) as CategoriaChamado[]).map((k) => <option key={k} value={k}>{NOMES_CATEGORIA[k]}</option>)}</select></label>
          <label className="sh-largo">O que aconteceu<textarea className="hv-input" rows={4} maxLength={4000} value={texto} onChange={(e) => { setTexto(e.target.value); setErro(null) }} placeholder="Conte em que tela estava e o que esperava acontecer. Não envie dados de saúde dos clientes." /></label>
          {erro && <p className="hv-error sh-largo" role="alert">{erro}</p>}
          <div className="sh-acoes sh-largo"><Button type="submit" disabled={abrir.isPending}>Abrir chamado</Button><a className="hv-btn" data-variant="secondary" href={whats} target="_blank" rel="noopener noreferrer">Falar no WhatsApp</a></div>
          <p className="muted sh-largo">Resposta em até 6 horas, contadas das 8h às 18h, todos os dias. Assuntos técnicos seguem o horário do suporte técnico: dias úteis, das 8h às 18h.</p>
        </form>
      </Panel>
      <Panel title="Seus chamados" labelId="sh-lista">
        <div className="hv-panel-body">
          {q.isLoading && <Carregando texto="Carregando…" />}
          {q.data?.length === 0 && <Empty title="Nenhum chamado ainda." />}
          {q.data?.map((c) => <ConversaChamado key={c.id} c={{ ...c, escritorioNome: '' }} ocupado={responder.isPending || resolver.isPending} aoResponder={(t) => responder.mutate({ id: c.id, t })} aoResolver={() => resolver.mutate(c.id)} />)}
        </div>
      </Panel>
    </>
  )
}

export function ChecklistImplantacao({ escritorioId }: { escritorioId?: string }) {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast(); const { perfil } = useSessao()
  const q = useQuery({ queryKey: ['implantacao', escritorioId ?? perfil?.escritorioId], queryFn: () => api.implantacao(escritorioId), enabled: !!perfil })
  // Marca na hora (otimista) e confirma com o servidor; se der erro, volta como estava.
  const [marcados, setMarcados] = useState<Record<string, boolean>>({})
  const marcar = useMutation({
    mutationFn: (x: { item: string; feito: boolean }) => api.marcarImplantacao(x.item, x.feito, escritorioId),
    onMutate: (x) => setMarcados((m) => ({ ...m, [x.item]: x.feito })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['implantacao'] }),
    onError: (e, x) => { setMarcados((m) => { const n = { ...m }; delete n[x.item]; return n }); toast((e as Error).message) },
  })
  if (q.isLoading) return <Carregando texto="Carregando…" />
  const feitos = q.data?.feitos ?? {}
  const n = Object.keys(feitos).length
  const ag = q.data?.agenda
  return (
    <div className="sh-impl">
      <div className="sh-impl-topo">
        <div className="sh-barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressoImplantacao(n)} aria-label="Progresso da implantação"><i style={{ width: `${progressoImplantacao(n)}%` }} /></div>
        <span className="num">{n} de {TOTAL_IMPLANTACAO}</span>
      </div>
      {ag?.inicio && <p className="muted">Início em {dataTela(ag.inicio)}{ag.fundador ? `, com ${ag.fundador}` : ''}.{ag.concluidaEm ? ' Implantação concluída.' : ''}</p>}
      {!ag?.inicio && !escritorioId && <p className="muted">Os 7 dias são combinados com um fundador. Abra um chamado do tipo “Implantação” para marcar a data.</p>}
      {IMPLANTACAO.map((d) => (
        <fieldset key={d.dia} className="sh-dia">
          <legend>{d.titulo}</legend>
          {d.itens.map((it) => (
            <label key={it.id} className="sh-item">
              <input type="checkbox" checked={marcados[it.id] ?? !!feitos[it.id]} onChange={(e) => marcar.mutate({ item: it.id, feito: e.target.checked })} />
              <span>{it.texto}{feitos[it.id] && <small className="muted"> · {dataTela(feitos[it.id]!.em.slice(0, 10))}</small>}</span>
            </label>
          ))}
        </fieldset>
      ))}
    </div>
  )
}

function Implantacao() {
  return <Panel title="Implantação em 7 dias" labelId="sh-impl"><div className="hv-panel-body"><ChecklistImplantacao /></div></Panel>
}

export function CobrancaLinha({ c, extra }: { c: Cobranca; extra?: React.ReactNode }) {
  return (
    <li className="sh-cob">
      <div><strong>{c.descricao}</strong><span className="muted"> · vence {dataTela(c.vencimento)}</span></div>
      <span className="num">{preco(c.valor)}</span>
      <Badge tone={TOM_COBRANCA[c.status]}>{NOMES_STATUS_COBRANCA[c.status]}</Badge>
      <div className="sh-acoes">
        {c.linkFatura && <a className="hv-btn" data-size="sm" data-variant="secondary" href={c.linkFatura} target="_blank" rel="noopener noreferrer">Abrir fatura</a>}
        {c.linkBoleto && <a className="hv-btn" data-size="sm" data-variant="ghost" href={c.linkBoleto} target="_blank" rel="noopener noreferrer">Boleto em PDF</a>}
        {c.linhaDigitavel && c.status !== 'paga' && <Copiar texto={c.linhaDigitavel} rotulo="Copiar código do boleto" />}
        {c.pixCopia && c.status !== 'paga' && <Copiar texto={c.pixCopia} rotulo="Copiar Pix" />}
        {extra}
      </div>
      {c.erro && c.status === 'erro' && <p className="hv-error">{c.erro}</p>}
    </li>
  )
}

const VAZIO: DadosCobranca = { nome: '', documento: '', email: '', telefone: '', cep: '', numero: '' }

function Plano() {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast(); const { perfil } = useSessao()
  const cobs = useQuery({ queryKey: ['minhas-cobrancas', perfil?.escritorioId], queryFn: () => api.minhasCobrancas(), enabled: !!perfil })
  const dados = useQuery({ queryKey: ['dados-cobranca', perfil?.escritorioId], queryFn: () => api.dadosCobranca(), enabled: !!perfil })
  const [plano, setPlano] = useState('senior'); const [d, setD] = useState<DadosCobranca | null>(null); const [dia, setDia] = useState(10); const [erro, setErro] = useState<string | null>(null)
  const f = d ?? dados.data ?? VAZIO
  const campo = (k: keyof DadosCobranca) => (e: React.ChangeEvent<HTMLInputElement>) => { setD({ ...f, [k]: e.target.value }); setErro(null) }
  const atualizar = () => { qc.invalidateQueries({ queryKey: ['minhas-cobrancas'] }); qc.invalidateQueries({ queryKey: ['dados-cobranca'] }) }
  const emitir = useMutation({ mutationFn: (id: string) => api.emitirCobranca(id), onSuccess: () => { toast('Boleto e Pix gerados. Também vão para o e-mail cadastrado.'); atualizar() }, onError: (e) => { toast((e as Error).message); atualizar() } })
  const contratar = useMutation({
    mutationFn: () => api.contratar(plano, f, dia),
    onSuccess: (r) => { toast(`Plano contratado. Primeira mensalidade de ${preco(r.valor)} vence em ${dataTela(r.vencimento)}.`); atualizar(); emitir.mutate(r.cobranca) },
    onError: (e) => setErro((e as Error).message),
  })
  function enviar(e: FormEvent) {
    e.preventDefault(); setErro(null)
    if (f.nome.trim().length < 3) return setErro('Informe o nome ou a razão social de quem paga.')
    if (!documentoValido(f.documento)) return setErro('CPF ou CNPJ inválido. Confira os números.')
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) return setErro('Informe um e-mail válido para receber o boleto.')
    contratar.mutate()
  }
  const p = PLANOS_VISIVEIS.find((x) => x.id === plano)
  return (
    <>
      <Panel title="Pagamentos" labelId="sh-cobs">
        <div className="hv-panel-body">
          {cobs.isLoading && <Carregando texto="Carregando…" />}
          {cobs.data?.length === 0 && <Empty title="Nenhuma cobrança ainda." />}
          <ul className="sh-cobs">{cobs.data?.map((c) => <CobrancaLinha key={c.id} c={c} extra={(c.status === 'rascunho' || c.status === 'erro') && <Button size="sm" disabled={emitir.isPending} onClick={() => emitir.mutate(c.id)}>Gerar boleto e Pix</Button>} />)}</ul>
        </div>
      </Panel>
      <MonitorGerid aoCobrar={(id) => { atualizar(); emitir.mutate(id) }} />
      <Panel title="Contratar ou trocar o plano" labelId="sh-contratar">
        <form className="hv-panel-body sh-form" onSubmit={enviar} noValidate>
          <div className="sh-planos sh-largo" role="radiogroup" aria-label="Plano">
            {PLANOS_VISIVEIS.map((x) => (
              <label key={x.id} className="sh-plano" data-ativo={plano === x.id ? 'sim' : undefined}>
                <input type="radio" name="plano" value={x.id} checked={plano === x.id} onChange={() => setPlano(x.id)} />
                <strong>{x.nome}</strong><span className="num">{preco(x.preco)}/mês</span><small className="muted">{x.limites}</small>
              </label>
            ))}
          </div>
          <label>Nome ou razão social de quem paga<input className="hv-input" maxLength={120} value={f.nome} onChange={campo('nome')} /></label>
          <label>CPF ou CNPJ{tipoDocumento(f.documento) && <span className="hv-doc-tipo">{tipoDocumento(f.documento) === 'cnpj' ? 'CNPJ' : 'CPF'}</span>}<input className="hv-input num" autoCapitalize="characters" autoComplete="off" maxLength={18} placeholder="000.000.000-00 ou 00.000.000/0000-00" value={f.documento} onChange={(e) => { setD({ ...f, documento: mascaraDocumento(e.target.value) }); setErro(null) }} /></label>
          <label>E-mail do financeiro<input className="hv-input" type="email" maxLength={120} value={f.email} onChange={campo('email')} /></label>
          <label>WhatsApp (opcional)<input className="hv-input num" inputMode="tel" maxLength={16} placeholder="(49) 99999-0000" value={f.telefone} onChange={(e) => { setD({ ...f, telefone: mascaraTelefone(e.target.value) }); setErro(null) }} /></label>
          <label>CEP (opcional)<input className="hv-input num" inputMode="numeric" maxLength={9} placeholder="00000-000" value={f.cep} onChange={(e) => { setD({ ...f, cep: mascaraCep(e.target.value) }); setErro(null) }} /></label>
          <label>Número (opcional)<input className="hv-input" maxLength={10} value={f.numero} onChange={campo('numero')} /></label>
          <label>Dia do vencimento<select className="hv-input" value={dia} onChange={(e) => setDia(Number(e.target.value))}>{[5, 10, 15, 20, 25].map((n) => <option key={n} value={n}>Dia {n}</option>)}</select></label>
          {erro && <p className="hv-error sh-largo" role="alert">{erro}</p>}
          <div className="sh-acoes sh-largo"><Button type="submit" disabled={contratar.isPending || emitir.isPending}>{p ? `Contratar o ${p.nome} por ${preco(p.preco)}/mês` : 'Contratar'}</Button></div>
          <p className="muted sh-largo">Sem fidelidade, multa nem aviso prévio. A primeira mensalidade vence depois do fim do teste. O boleto vem com Pix e chega no e-mail do financeiro.</p>
        </form>
      </Panel>
    </>
  )
}

/** Monitor GERID: a cota do plano e a troca de faixa (hiadv88). Faixa paga gera a cobrança, que segue com boleto e Pix. */
function MonitorGerid({ aoCobrar }: { aoCobrar: (cobranca: string) => void }) {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast(); const { perfil } = useSessao()
  const q = useQuery({ queryKey: ['gerid-cota', perfil?.escritorioId], queryFn: () => api.geridCota(), enabled: !!perfil })
  const [faixa, setFaixa] = useState<number | null>(null)
  const atual = q.data?.faixa ?? 0
  const escolhida = faixa ?? atual
  const trocar = useMutation({
    mutationFn: () => api.geridContratar(escolhida),
    onSuccess: (r) => {
      toast(escolhida === 0 ? 'Faixa extra retirada. Vale a cota do plano.' : r.valor && r.vencimento ? `Faixa trocada. Cobrança de ${preco(r.valor)} vence em ${dataTela(r.vencimento)}.` : 'Faixa trocada.')
      setFaixa(null); qc.invalidateQueries({ queryKey: ['gerid-cota'] })
      if (r.cobranca) aoCobrar(r.cobranca)
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  if (!q.data || q.data.cota == null || q.data.base == null) return null
  const opcoes: { protocolos: number; preco: number }[] = [{ protocolos: 0, preco: 0 }, ...COMPLEMENTO_GERID.faixas]
  return (
    <Panel title="Monitor GERID" labelId="sh-gerid">
      <BarraCotaGerid c={q.data} semTitulo />
      <form className="hv-panel-body sh-form" onSubmit={(e) => { e.preventDefault(); trocar.mutate() }}>
        <div className="sh-planos sh-largo" role="radiogroup" aria-label="Faixa do Monitor GERID">
          {opcoes.map((o) => (
            <label key={o.protocolos} className="sh-plano" data-ativo={escolhida === o.protocolos ? 'sim' : undefined}>
              <input type="radio" name="gerid" value={o.protocolos} checked={escolhida === o.protocolos} onChange={() => setFaixa(o.protocolos)} />
              <strong>{o.protocolos ? `+${o.protocolos.toLocaleString('pt-BR')} protocolos` : 'Só o do plano'}</strong>
              <span className="num">{o.preco ? `${preco(o.preco)}/mês` : 'incluído'}</span>
              <small className="muted"><span className="num">{(q.data!.base! + o.protocolos).toLocaleString('pt-BR')}</span> no total{o.protocolos === atual ? ' · atual' : ''}</small>
            </label>
          ))}
        </div>
        <div className="sh-acoes sh-largo"><Button type="submit" disabled={escolhida === atual || trocar.isPending}>Trocar a faixa</Button></div>
        <p className="muted sh-largo">Conta o protocolo em andamento ou com novidade nos últimos {COMPLEMENTO_GERID.diasAtivo} dias. A leitura é sempre sua, na tela do INSS: o HiAdv nunca pede a senha do gov.br.</p>
      </form>
    </Panel>
  )
}
