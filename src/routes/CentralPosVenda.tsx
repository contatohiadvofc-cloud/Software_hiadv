import { useState, type FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi } from '../lib/contexto'
import { preco } from '../data/adesao'
import { NOMES_SITUACAO } from '../data/central'
import { NOMES_STATUS_COBRANCA, TOTAL_IMPLANTACAO, progressoImplantacao, type PosVendaEscritorio } from '../data/posvenda'
import { dataTela } from '../data/publicacoes'
import { Panel } from '../design/components/Panel'
import { Button } from '../design/components/Button'
import { Badge } from '../design/components/Badge'
import { Empty } from '../design/components/Empty'
import { Carregando } from '../design/components/Carregando'
import { Dialog } from '../design/components/Dialog'
import { useToast } from '../design/components/Toast'
import { ChecklistImplantacao, CobrancaLinha, ConversaChamado } from './SeuHiadv'
import { CampoData } from '../design/components/CampoData'

type Aba = 'escritorios' | 'chamados' | 'cobrancas' | 'asaas'
const ABAS: [Aba, string][] = [['escritorios', 'Escritórios'], ['chamados', 'Chamados'], ['cobrancas', 'Cobranças'], ['asaas', 'Conta do Asaas']]
const hoje = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })

/** Central > Pós-venda (só fundadores): implantação, suporte e cobranças de todos os escritórios. */
export function CentralPosVenda() {
  const [aba, setAba] = useState<Aba>('escritorios')
  const api = useApi()
  const chamados = useQuery({ queryKey: ['chamados', 'central'], queryFn: () => api.chamados() })
  const abertos = (chamados.data ?? []).filter((c) => c.status === 'aberto').length
  return (
    <div className="pagina cpv">
      <header className="pagina-cabeca"><div><h1>Pós-venda</h1><p className="muted">Implantação, suporte e cobranças dos escritórios.</p></div>
        <Link to="/central" className="hv-btn" data-variant="secondary">Voltar à Central</Link></header>
      <div className="mc-abas" role="group" aria-label="Seções">
        {ABAS.map(([id, nome]) => <button key={id} type="button" className="hv-chip" aria-pressed={aba === id} onClick={() => setAba(id)}>{nome}{id === 'chamados' && abertos > 0 ? ` (${abertos})` : ''}</button>)}
      </div>
      {aba === 'escritorios' && <Escritorios />}
      {aba === 'chamados' && <Chamados />}
      {aba === 'cobrancas' && <Cobrancas />}
      {aba === 'asaas' && <ContaAsaas />}
    </div>
  )
}

function Escritorios() {
  const api = useApi()
  const q = useQuery({ queryKey: ['posvenda'], queryFn: () => api.centralPosVenda() })
  const [impl, setImpl] = useState<PosVendaEscritorio | null>(null)
  const [cob, setCob] = useState<PosVendaEscritorio | null>(null)
  if (q.isLoading) return <Carregando painel texto="Carregando…" />
  if (!q.data?.length) return <Panel><Empty title="Nenhum escritório ainda." /></Panel>
  return (
    <>
      <ul className="cpv-lista">
        {q.data.map((e) => (
          <li key={e.id} className="cpv-esc">
            <div className="cpv-esc-topo"><strong>{e.nome}</strong>{e.situacao && <Badge tone={e.situacao === 'atraso' ? 'danger' : e.situacao === 'teste' ? 'info' : e.situacao === 'suspenso' ? 'warning' : 'success'}>{NOMES_SITUACAO[e.situacao as keyof typeof NOMES_SITUACAO] ?? e.situacao}</Badge>}</div>
            <div className="cpv-dados">
              <span>Implantação <b className="num">{progressoImplantacao(e.implantacaoFeitos)}%</b>{e.implantacaoConcluida ? ' · concluída' : e.implantacaoInicio ? ` · desde ${dataTela(e.implantacaoInicio)}` : ' · sem data'}</span>
              <span>Chamados abertos <b className="num">{e.chamadosAbertos}</b>{e.chamadosAtrasados > 0 && <Badge tone="danger">{e.chamadosAtrasados} atrasado(s)</Badge>}</span>
              <span>{e.cobrancaAberta ? <>Cobrança <b className="num">{preco(e.cobrancaAberta.valor)}</b> · {NOMES_STATUS_COBRANCA[e.cobrancaAberta.status]} · vence {dataTela(e.cobrancaAberta.vencimento)}</> : e.pagoAte ? `Pago até ${dataTela(e.pagoAte)}` : e.testeAte ? `Teste até ${dataTela(e.testeAte)}` : 'Sem cobrança aberta'}</span>
              <span className="muted">{e.ultimoAcesso ? `Último uso em ${dataTela(e.ultimoAcesso.slice(0, 10))}` : 'Sem uso registrado'}{!e.temDadosCobranca ? ' · sem dados de cobrança' : ''}</span>
            </div>
            <div className="sh-acoes"><Button size="sm" variant="secondary" onClick={() => setImpl(e)}>Implantação</Button><Button size="sm" variant="ghost" disabled={!e.temDadosCobranca} onClick={() => setCob(e)}>Nova cobrança</Button></div>
          </li>
        ))}
      </ul>
      <DialogoImplantacao e={impl} aoFechar={() => setImpl(null)} />
      <DialogoCobranca e={cob} aoFechar={() => setCob(null)} />
    </>
  )
}

function DialogoImplantacao({ e, aoFechar }: { e: PosVendaEscritorio | null; aoFechar: () => void }) {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const [inicio, setInicio] = useState(''); const [fundador, setFundador] = useState('Deividy'); const [obs, setObs] = useState(''); const [concluida, setConcluida] = useState(false)
  const salvar = useMutation({
    mutationFn: () => api.agendarImplantacao(e!.id, inicio || null, fundador, obs, concluida),
    onSuccess: () => { toast('Implantação atualizada.'); qc.invalidateQueries({ queryKey: ['posvenda'] }); qc.invalidateQueries({ queryKey: ['implantacao'] }) },
    onError: (x) => toast((x as Error).message),
  })
  return (
    <Dialog open={!!e} onOpenChange={(v) => { if (!v) aoFechar() }} title={e ? `Implantação · ${e.nome}` : 'Implantação'}>
      {e && <>
        <form className="sh-form" onSubmit={(x: FormEvent) => { x.preventDefault(); salvar.mutate() }}>
          <div className="sh-campo"><label htmlFor="sh-inicio">Início</label><CampoData id="sh-inicio" valor={inicio} aoMudar={setInicio} /></div>
          <label>Fundador<select className="hv-input" value={fundador} onChange={(x) => setFundador(x.target.value)}><option>Deividy</option><option>Felipe</option></select></label>
          <label className="sh-largo">Observações<textarea className="hv-input" rows={2} maxLength={1000} value={obs} onChange={(x) => setObs(x.target.value)} /></label>
          <label className="sh-item sh-largo"><input type="checkbox" checked={concluida} onChange={(x) => setConcluida(x.target.checked)} /><span>Implantação concluída</span></label>
          <div className="sh-acoes sh-largo"><Button type="submit" disabled={salvar.isPending}>Salvar</Button></div>
        </form>
        <ChecklistImplantacao escritorioId={e.id} />
        <p className="muted">{TOTAL_IMPLANTACAO} itens; o escritório marca do lado dele em Seu HiAdv.</p>
      </>}
    </Dialog>
  )
}

function DialogoCobranca({ e, aoFechar }: { e: PosVendaEscritorio | null; aoFechar: () => void }) {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const [descricao, setDescricao] = useState(''); const [valor, setValor] = useState(''); const [venc, setVenc] = useState(''); const [ref, setRef] = useState('avulsa'); const [erro, setErro] = useState<string | null>(null)
  const criar = useMutation({
    mutationFn: () => api.criarCobranca(e!.id, descricao.trim(), Number(valor.replace(/\./g, '').replace(',', '.')), venc, ref),
    onSuccess: () => { toast('Cobrança criada. Emita o boleto em Cobranças.'); qc.invalidateQueries({ queryKey: ['posvenda'] }); qc.invalidateQueries({ queryKey: ['central-cobrancas'] }); aoFechar() },
    onError: (x) => setErro((x as Error).message),
  })
  function enviar(x: FormEvent) {
    x.preventDefault(); setErro(null)
    const v = Number(valor.replace(/\./g, '').replace(',', '.'))
    if (descricao.trim().length < 3) return setErro('Descreva a cobrança (aparece no boleto).')
    if (!(v >= 5)) return setErro('Valor mínimo de R$ 5,00.')
    if (!venc || venc < hoje()) return setErro('O vencimento precisa ser hoje ou depois.')
    criar.mutate()
  }
  return (
    <Dialog open={!!e} onOpenChange={(v) => { if (!v) aoFechar() }} title={e ? `Nova cobrança · ${e.nome}` : 'Nova cobrança'}>
      <form className="sh-form" onSubmit={enviar} noValidate>
        <label className="sh-largo">Descrição (aparece no boleto)<input className="hv-input" maxLength={300} value={descricao} onChange={(x) => setDescricao(x.target.value)} placeholder="Ex.: Implantação assistida · parcela 1 de 3" /></label>
        <label>Valor (R$)<input className="hv-input num" inputMode="decimal" value={valor} onChange={(x) => setValor(x.target.value)} placeholder="800,00" /></label>
        <div className="sh-campo"><label htmlFor="sh-venc">Vencimento</label><CampoData id="sh-venc" valor={venc} aoMudar={setVenc} /></div>
        <label>Tipo<select className="hv-input" value={ref} onChange={(x) => setRef(x.target.value)}><option value="avulsa">Avulsa</option><option value="implantacao">Implantação</option><option value={`plano:${venc.slice(0, 7)}`}>Mensalidade (estende o pago até)</option></select></label>
        {erro && <p className="hv-error sh-largo" role="alert">{erro}</p>}
        <div className="sh-acoes sh-largo"><Button type="submit" disabled={criar.isPending}>Criar cobrança</Button></div>
      </form>
    </Dialog>
  )
}

function Chamados() {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const q = useQuery({ queryKey: ['chamados', 'central'], queryFn: () => api.chamados() })
  const atualizar = () => qc.invalidateQueries({ queryKey: ['chamados'] })
  const responder = useMutation({ mutationFn: (x: { id: string; t: string }) => api.responderChamado(x.id, x.t), onSuccess: () => { toast('Resposta enviada.'); atualizar() }, onError: (e) => toast((e as Error).message) })
  const resolver = useMutation({ mutationFn: (id: string) => api.resolverChamado(id), onSuccess: atualizar, onError: (e) => toast((e as Error).message) })
  if (q.isLoading) return <Carregando painel texto="Carregando…" />
  if (!q.data?.length) return <Panel><Empty title="Nenhum chamado. Tudo em dia." /></Panel>
  return <Panel><div className="hv-panel-body">{q.data.map((c) => <ConversaChamado key={c.id} c={c} ocupado={responder.isPending || resolver.isPending} aoResponder={(t) => responder.mutate({ id: c.id, t })} aoResolver={() => resolver.mutate(c.id)} />)}</div></Panel>
}

function Cobrancas() {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const q = useQuery({ queryKey: ['central-cobrancas'], queryFn: () => api.centralCobrancas() })
  const atualizar = () => { qc.invalidateQueries({ queryKey: ['central-cobrancas'] }); qc.invalidateQueries({ queryKey: ['posvenda'] }) }
  const emitir = useMutation({ mutationFn: (id: string) => api.emitirCobranca(id), onSuccess: () => { toast('Boleto e Pix emitidos.'); atualizar() }, onError: (e) => { toast((e as Error).message); atualizar() } })
  const cancelar = useMutation({ mutationFn: (id: string) => api.cancelarCobranca(id), onSuccess: () => { toast('Cobrança cancelada.'); atualizar() }, onError: (e) => toast((e as Error).message) })
  if (q.isLoading) return <Carregando painel texto="Carregando…" />
  if (!q.data?.length) return <Panel><Empty title="Nenhuma cobrança ainda." /></Panel>
  return (
    <Panel><div className="hv-panel-body"><ul className="sh-cobs">
      {q.data.map((c) => <CobrancaLinha key={c.id} c={{ ...c, descricao: `${c.escritorioNome} · ${c.descricao}` }} extra={(c.status === 'rascunho' || c.status === 'erro') && <>
        <Button size="sm" disabled={emitir.isPending} onClick={() => emitir.mutate(c.id)}>Emitir boleto e Pix</Button>
        <Button size="sm" variant="ghost" disabled={cancelar.isPending} onClick={() => cancelar.mutate(c.id)}>Cancelar</Button></>} />)}
    </ul></div></Panel>
  )
}

function ContaAsaas() {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const q = useQuery({ queryKey: ['cobranca-config'], queryFn: () => api.cobrancaConfig() })
  const [chave, setChave] = useState(''); const [webhook, setWebhook] = useState(''); const [amb, setAmb] = useState<'sandbox' | 'producao' | ''>('')
  const ambiente = (amb || q.data?.ambiente || 'sandbox') as 'sandbox' | 'producao'
  const salvar = useMutation({ mutationFn: () => api.salvarCobrancaConfig(chave.trim(), ambiente, webhook.trim()), onSuccess: () => { toast('Conta do Asaas salva no cofre.'); setChave(''); setWebhook(''); qc.invalidateQueries({ queryKey: ['cobranca-config'] }) }, onError: (e) => toast((e as Error).message) })
  const urlWebhook = `${(import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? 'https://<projeto>.supabase.co'}/functions/v1/cobranca`
  return (
    <Panel title="Conta do Asaas do HiAdv" labelId="cpv-asaas">
      <form className="hv-panel-body sh-form" onSubmit={(e) => { e.preventDefault(); salvar.mutate() }}>
        <p className="muted sh-largo">{q.data?.temChave ? `Chave cadastrada (${q.data.ambiente === 'producao' ? 'produção' : 'sandbox'}).` : 'Nenhuma chave cadastrada.'} {q.data?.temWebhook ? 'Webhook com token.' : 'Webhook sem token.'} A chave fica no cofre do servidor e não aparece de novo.</p>
        <label>Ambiente<select className="hv-input" value={ambiente} onChange={(e) => setAmb(e.target.value as 'sandbox' | 'producao')}><option value="sandbox">Sandbox (teste)</option><option value="producao">Produção</option></select></label>
        <label>Chave da API do Asaas<input className="hv-input" type="password" autoComplete="off" value={chave} onChange={(e) => setChave(e.target.value)} placeholder={q.data?.temChave ? 'Deixe em branco para manter' : '$aact_…'} /></label>
        <label className="sh-largo">Token do webhook (o mesmo que você digitar no Asaas)<input className="hv-input" type="password" autoComplete="off" value={webhook} onChange={(e) => setWebhook(e.target.value)} placeholder={q.data?.temWebhook ? 'Deixe em branco para manter' : 'Mínimo de 16 caracteres'} /></label>
        <ol className="muted sh-largo cpv-passos">
          <li>No Asaas: Integrações &gt; Chaves de API &gt; gere a chave e cole acima.</li>
          <li>No Asaas: Integrações &gt; Webhooks &gt; novo webhook de cobranças com o endereço <code>{urlWebhook}</code> e o mesmo token.</li>
          <li>Teste no sandbox, emitindo uma cobrança de um escritório de teste, antes de trocar para produção.</li>
        </ol>
        <div className="sh-acoes sh-largo"><Button type="submit" disabled={salvar.isPending || (!chave.trim() && !webhook.trim() && !amb)}>Salvar</Button></div>
      </form>
    </Panel>
  )
}
