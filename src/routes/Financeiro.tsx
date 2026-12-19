import { Carregando } from '../design/components/Carregando'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { cobrancaViva, lerValor, limitesDoMes, mensagemCobranca, mesVizinho, moeda, motivoSemBoleto, nomeDoMes, previaParcelas, resumoDoMes, totaisPorCliente, validarHonorario, validarLancamento,
  vencimentoBoleto, SITUACAO_COBRANCA, type CobrancaParcela, type Lancamento, type NovoHonorario, type NovoLancamento, type TipoHonorario } from '../data/financeiro'
import { copiarTexto } from '../data/processos'
import { dataTela } from '../data/publicacoes'
import { linkWhatsapp } from '../data/clientes'
import { diaSP } from '../data/seuDia'
import { Indicadores } from '../design/components/Padrao'
import { Panel } from '../design/components/Panel'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { Button } from '../design/components/Button'
import { Dialog } from '../design/components/Dialog'
import { Field } from '../design/components/Field'
import { useToast } from '../design/components/Toast'
import { EscolherCliente } from './EscolherCliente'
import { usePermissoes } from '../lib/acessos'
import { useRecursos } from '../data/consultas'
import { descricaoNota, mesFechado, motivoSemNota, notaCancelavel, notaViva, opcoesCategoria, resumoNota, type NotaParcela, type NotasFin } from '../data/financeiroContabil'
import { FinanceiroContabil } from './FinanceiroContabil'
import { RateioParcerias, useParceiros } from './Parceiros'
import { CampoData } from '../design/components/CampoData'

function useInvalidarFinanceiro() {
  const qc = useQueryClient()
  return () => { for (const k of ['financeiro', 'honorarios', 'fin-cobrancas', 'fin-notas', 'fin-dre', 'fin-fechamentos']) qc.invalidateQueries({ queryKey: [k] }) }
}

/** `caso` e `vencimento` vêm prontos quando o contrato é lançado pela Agenda. */
export function NovoHonorarioDialog({ aberto, aoFechar, cliente, caso, vencimento }: { aberto: boolean; aoFechar: () => void; cliente?: { id: string; nome: string }; caso?: string | null; vencimento?: string }) {
  const api = useApi()
  const toast = useToast()
  const invalidar = useInvalidarFinanceiro()
  const hoje = diaSP(new Date())
  const [cli, setCli] = useState<{ id: string; nome: string } | null>(cliente ?? null)
  const comExito = useRecursos().pode('financeiro_exito')
  const tipoInicial: TipoHonorario = comExito ? 'misto' : 'fixo'
  const [h, setH] = useState<Omit<NovoHonorario, 'cliente'>>({ caso: null, tipo: tipoInicial, descricao: '', valorFixo: '', parcelas: '1', primeiroVencimento: hoje, percentualExito: '30' })
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => { if (aberto) { setCli(cliente ?? null); setErro(null); setH({ caso: caso ?? null, tipo: tipoInicial, descricao: '', valorFixo: '', parcelas: '1', primeiroVencimento: vencimento ?? hoje, percentualExito: '30' }) } }, [aberto]) // eslint-disable-line react-hooks/exhaustive-deps
  const criar = useMutation({
    mutationFn: () => api.honorarioCriar({ ...h, cliente: cli!.id }),
    onSuccess: () => { toast('Contrato de honorários lançado.'); invalidar(); aoFechar() },
    onError: (e) => setErro((e as Error).message),
  })
  const valor = lerValor(h.valorFixo)
  const n = Number(h.parcelas)
  const previa = h.tipo !== 'exito' && valor && Number.isInteger(n) && n >= 1 && n <= 60 && h.primeiroVencimento ? previaParcelas(valor, n, h.primeiroVencimento) : []
  function enviar(e: FormEvent) {
    e.preventDefault()
    const m = validarHonorario({ ...h, cliente: cli?.id ?? '' }); setErro(m)
    if (!m) criar.mutate()
  }
  const tipos: [TipoHonorario, string][] = comExito ? [['fixo', 'Valor fixo'], ['exito', 'Só êxito'], ['misto', 'Fixo + êxito']] : [['fixo', 'Valor fixo']]
  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o) aoFechar() }} title="Novo contrato de honorários">
      <form className="hv-dialog-body ficha-form" onSubmit={enviar} noValidate>
        {caso && cliente ? <p className="cad-escolhido"><span>Cliente: <strong>{cliente.nome}</strong></span></p> : <EscolherCliente valor={cli} aoEscolher={setCli} />}
        <div className="segmentos" role="group" aria-label="Tipo de honorário">
          {tipos.map(([t, nome]) => <button key={t} type="button" aria-pressed={h.tipo === t} onClick={() => setH({ ...h, tipo: t })}>{nome}</button>)}
        </div>
        {!comExito && <p className="hv-hint">Honorário de êxito e misto a partir do Pleno.</p>}
        {h.tipo !== 'exito' && (
          <div className="ficha-campos">
            <Field label="Valor fixo (R$)" inputMode="decimal" value={h.valorFixo} placeholder="3.000,00" onChange={(e) => setH({ ...h, valorFixo: e.target.value })} />
            <Field label="Parcelas" inputMode="numeric" maxLength={2} value={h.parcelas} onChange={(e) => setH({ ...h, parcelas: e.target.value.replace(/\D/g, '') })} />
            <div className="hv-field"><label htmlFor="hon-venc">Primeiro vencimento</label><CampoData id="hon-venc" valor={h.primeiroVencimento} aoMudar={(v) => setH({ ...h, primeiroVencimento: v })} /></div>
          </div>
        )}
        {h.tipo !== 'fixo' && <Field label="Êxito (% do que o cliente receber)" inputMode="decimal" maxLength={6} value={h.percentualExito} onChange={(e) => setH({ ...h, percentualExito: e.target.value })} />}
        <Field label="Descrição (opcional)" maxLength={300} value={h.descricao} placeholder="Ex.: Auxílio-acidente, conforme contrato assinado" onChange={(e) => setH({ ...h, descricao: e.target.value })} />
        {previa.length > 0 && <p className="hv-hint">{previa.length === 1 ? `Uma parcela de ${moeda(previa[0].valor)} em ${dataTela(previa[0].vencimento)}.` : `${previa.length} parcelas de ${moeda(previa[0].valor)}, de ${dataTela(previa[0].vencimento)} a ${dataTela(previa[previa.length - 1].vencimento)}.`}</p>}
        {erro && <p className="hv-error" role="alert">{erro}</p>}
        <div className="catalogo-linha">
          <Button type="submit" loading={criar.isPending}>Lançar contrato</Button>
          <Button variant="ghost" onClick={aoFechar}>Cancelar</Button>
        </div>
      </form>
    </Dialog>
  )
}

function NovoLancamentoDialog({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const api = useApi()
  const { perfil } = useSessao()
  const cats = useQuery({ queryKey: ['fin-categorias', perfil?.escritorioId], queryFn: () => api.finCategorias(), enabled: aberto && !!perfil })
  const toast = useToast()
  const invalidar = useInvalidarFinanceiro()
  const vazio = (): NovoLancamento => ({ sentido: 'saida', titulo: '', valor: '', vencimento: diaSP(new Date()), etiqueta: '', cliente: null, pago: true })
  const [l, setL] = useState<NovoLancamento>(vazio)
  const [cli, setCli] = useState<{ id: string; nome: string } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => { if (aberto) { setL(vazio()); setCli(null); setErro(null) } }, [aberto])
  const salvar = useMutation({
    mutationFn: () => api.finLancar({ ...l, cliente: cli?.id ?? null }),
    onSuccess: () => { toast(l.sentido === 'entrada' ? 'Entrada lançada.' : 'Saída lançada.'); invalidar(); aoFechar() },
    onError: (e) => setErro((e as Error).message),
  })
  function enviar(e: FormEvent) { e.preventDefault(); const m = validarLancamento(l); setErro(m); if (!m) salvar.mutate() }
  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o) aoFechar() }} title="Nova entrada ou saída">
      <form className="hv-dialog-body ficha-form" onSubmit={enviar} noValidate>
        <div className="segmentos" role="group" aria-label="Tipo de lançamento">
          <button type="button" aria-pressed={l.sentido === 'entrada'} onClick={() => setL({ ...l, sentido: 'entrada', etiqueta: '' })}>Entrada</button>
          <button type="button" aria-pressed={l.sentido === 'saida'} onClick={() => setL({ ...l, sentido: 'saida', etiqueta: '' })}>Saída</button>
        </div>
        <Field label="Descrição" maxLength={120} value={l.titulo} placeholder={l.sentido === 'saida' ? 'Ex.: Conta de luz de novembro' : 'Ex.: Consulta avulsa'} onChange={(e) => setL({ ...l, titulo: e.target.value })} />
        <div className="ficha-campos">
          <Field label="Valor (R$)" inputMode="decimal" value={l.valor} onChange={(e) => setL({ ...l, valor: e.target.value })} />
          <div className="hv-field"><label htmlFor="lanc-venc">{l.pago ? 'Data do pagamento' : 'Vencimento'}</label><CampoData id="lanc-venc" valor={l.vencimento} aoMudar={(v) => setL({ ...l, vencimento: v })} /></div>
          {cats.data
            ? (
              <div className="hv-field">
                <label htmlFor="fin-categoria">Categoria</label>
                <select id="fin-categoria" className="hv-input" value={l.etiqueta} onChange={(e) => setL({ ...l, etiqueta: e.target.value })}>
                  <option value="">Escolha…</option>
                  {opcoesCategoria(cats.data, l.sentido, l.etiqueta).map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            )
            : <Field label="Etiqueta (opcional)" maxLength={40} value={l.etiqueta} placeholder={l.sentido === 'saida' ? 'Despesas' : 'Honorários'} onChange={(e) => setL({ ...l, etiqueta: e.target.value })} />}
        </div>
        {l.sentido === 'entrada' && <EscolherCliente valor={cli} aoEscolher={setCli} opcional />}
        <label className="hv-check"><input type="checkbox" checked={l.pago} onChange={(e) => setL({ ...l, pago: e.target.checked })} /><span>Já foi {l.sentido === 'entrada' ? 'recebido' : 'pago'}</span></label>
        {erro && <p className="hv-error" role="alert">{erro}</p>}
        <div className="catalogo-linha">
          <Button type="submit" loading={salvar.isPending}>Lançar</Button>
          <Button variant="ghost" onClick={aoFechar}>Cancelar</Button>
        </div>
      </form>
    </Dialog>
  )
}

type Boleto = { ligado: boolean; podeEditar: boolean; aoGerar: (l: Lancamento) => void; aoCancelar: (l: Lancamento, c: CobrancaParcela) => void }
type Nota = { ligado: boolean; podeEditar: boolean; aoEmitir: (l: Lancamento) => void; aoCancelar: (l: Lancamento, n: NotaParcela) => void }

function Linha({ l, hoje, escritorio, aoBaixar, cob, boleto, nf, nota, travado }: { l: Lancamento; hoje: string; escritorio: string; aoBaixar: (l: Lancamento, pago: boolean) => void; cob?: CobrancaParcela; boleto?: Boleto; nf?: NotaParcela; nota?: Nota; travado?: boolean }) {
  const toast = useToast()
  const atrasado = !l.pagoEm && l.sentido === 'entrada' && l.vencimento < hoje
  const viva = cobrancaViva(cob)
  const aberto = viva && (viva.status === 'emitida' || viva.status === 'vencida') ? viva : null
  const wa = (atrasado || (aberto && !l.pagoEm)) ? linkWhatsapp(l.telefone) : null
  const podeGerar = !!boleto?.ligado && boleto.podeEditar && motivoSemBoleto(l, cob) === null
  const podeNota = !!nota?.ligado && nota.podeEditar && motivoSemNota(l, nf) === null
  const nfViva = notaViva(nf)
  return (
    <li className="fin-linha" data-sentido={l.sentido} data-atrasado={atrasado ? 'true' : undefined}>
      <div className="fin-texto">
        <span className="fin-titulo">{l.clienteId ? <Link to="/clientes/$id" params={{ id: l.clienteId }}>{l.titulo}</Link> : l.titulo}</span>
        <span className="fin-sub num">{l.etiqueta} · {l.pagoEm ? `${l.sentido === 'entrada' ? 'recebido' : 'pago'} em ${dataTela(l.pagoEm)}` : `${atrasado ? 'venceu' : 'vence'} em ${dataTela(l.vencimento)}`}</span>
        {cob && cob.status !== 'cancelada' && <span className="fin-sub" data-boleto={cob.status}>{SITUACAO_COBRANCA[cob.status]}{cob.ambiente === 'sandbox' ? ' (teste)' : ''}{cob.status === 'erro' && cob.erro ? `: ${cob.erro}` : ''}</span>}
        {nf && nf.status !== 'cancelada' && <span className="fin-sub" data-nota={nf.status}>{resumoNota(nf)}</span>}
      </div>
      <span className="fin-valor">{l.sentido === 'saida' ? '− ' : ''}{moeda(l.valor)}</span>
      <div className="fin-acoes">
        {wa && <a className="hv-btn" data-variant="ghost" data-size="sm" href={`${wa}?text=${encodeURIComponent(mensagemCobranca(l, escritorio, aberto?.linkFatura))}`} target="_blank" rel="noreferrer">Lembrete no WhatsApp</a>}
        {aberto?.linkFatura && <a className="hv-btn" data-variant="ghost" data-size="sm" href={aberto.linkFatura} target="_blank" rel="noreferrer">Abrir boleto</a>}
        {aberto?.pixCopia && <Button size="sm" variant="ghost" onClick={async () => toast(await copiarTexto(aberto.pixCopia!) ? 'Pix copia e cola copiado.' : 'Não deu para copiar.')}>Copiar Pix</Button>}
        {aberto && boleto?.podeEditar && !l.pagoEm && <Button size="sm" variant="ghost" aria-label={`Cancelar boleto: ${l.titulo}`} onClick={() => boleto.aoCancelar(l, aberto)}>Cancelar boleto</Button>}
        {podeGerar && <Button size="sm" variant="secondary" aria-label={`Gerar boleto/Pix: ${l.titulo}`} onClick={() => boleto!.aoGerar(l)}>Gerar boleto/Pix</Button>}
        {nfViva?.linkPdf && <a className="hv-btn" data-variant="ghost" data-size="sm" href={nfViva.linkPdf} target="_blank" rel="noreferrer">PDF da nota</a>}
        {nf && notaCancelavel(nf) && nota?.podeEditar && <Button size="sm" variant="ghost" aria-label={`Cancelar nota: ${l.titulo}`} onClick={() => nota.aoCancelar(l, nf)}>Cancelar nota</Button>}
        {podeNota && <Button size="sm" variant="secondary" aria-label={`Emitir nota: ${l.titulo}`} onClick={() => nota!.aoEmitir(l)}>Emitir nota</Button>}
        {travado ? <span className="fin-sub fin-travado">Mês fechado</span> : l.pagoEm
          ? <Button size="sm" variant="ghost" aria-label={`Desfazer baixa: ${l.titulo}`} onClick={() => aoBaixar(l, false)}>Desfazer</Button>
          : <Button size="sm" variant="secondary" aria-label={`${l.sentido === 'entrada' ? 'Recebido' : 'Pago'}: ${l.titulo}`} onClick={() => aoBaixar(l, true)}>{l.sentido === 'entrada' ? 'Recebido' : 'Pago'}</Button>}
      </div>
    </li>
  )
}

/** Confirmação antes de falar com o Asaas: gerar ou cancelar o boleto da parcela. */
function ConfirmarBoleto({ pedido, ambiente, hoje, aoFechar }: { pedido: { tipo: 'gerar' | 'cancelar'; l: Lancamento; c?: CobrancaParcela } | null; ambiente: 'sandbox' | 'producao' | null; hoje: string; aoFechar: () => void }) {
  const api = useApi()
  const toast = useToast()
  const invalidar = useInvalidarFinanceiro()
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => { setErro(null) }, [pedido])
  const rodar = useMutation({
    mutationFn: () => pedido!.tipo === 'gerar' ? api.finAsaasCobrar(pedido!.l.id) : api.finAsaasCancelar(pedido!.c!.id),
    onSuccess: (r) => { invalidar(); if (r.ok) { toast(r.mensagem); aoFechar() } else setErro(r.mensagem) },
    onError: (e) => setErro((e as Error).message),
  })
  const l = pedido?.l
  const teste = ambiente !== 'producao'
  return (
    <Dialog open={!!pedido} onOpenChange={(o) => { if (!o) aoFechar() }} title={pedido?.tipo === 'cancelar' ? 'Cancelar o boleto?' : 'Gerar boleto e Pix no Asaas'}>
      {l && (
        <div className="hv-dialog-body">
          <dl className="fin-confirma num">
            <dt>Cliente</dt><dd>{l.cliente ?? '—'}</dd>
            <dt>Valor</dt><dd>{moeda(l.valor)}</dd>
            <dt>Vencimento no boleto</dt><dd>{dataTela(pedido?.c?.vencimento ?? vencimentoBoleto(l.vencimento, hoje))}</dd>
            <dt>Conta</dt><dd>{teste ? 'Asaas sandbox (teste, não cobra de verdade)' : 'Asaas do escritório (produção)'}</dd>
          </dl>
          <p className="hv-hint">{pedido?.tipo === 'cancelar' ? 'O boleto e o Pix deixam de valer no Asaas.' : 'O Asaas não avisa o cliente. Você envia o link pelo lembrete do WhatsApp.'}</p>
          {erro && <p className="hv-error" role="alert">{erro}</p>}
          <div className="catalogo-linha">
            <Button variant={pedido?.tipo === 'cancelar' ? 'danger' : 'primary'} loading={rodar.isPending} onClick={() => rodar.mutate()}>{pedido?.tipo === 'cancelar' ? 'Cancelar boleto' : 'Gerar boleto/Pix'}</Button>
            <Button variant="ghost" onClick={aoFechar}>Voltar</Button>
          </div>
        </div>
      )}
    </Dialog>
  )
}

/** Confirmação antes de falar com o Asaas: emitir ou cancelar a nota fiscal da parcela recebida. */
function ConfirmarNota({ pedido, notas, aoFechar }: { pedido: { tipo: 'emitir' | 'cancelar'; l: Lancamento; n?: NotaParcela } | null; notas: NotasFin | undefined; aoFechar: () => void }) {
  const api = useApi()
  const toast = useToast()
  const invalidar = useInvalidarFinanceiro()
  const [erro, setErro] = useState<string | null>(null)
  const [descricao, setDescricao] = useState('')
  useEffect(() => { setErro(null); if (pedido) setDescricao(pedido.n?.descricao ?? descricaoNota(notas?.descricao ?? null, pedido.l.titulo)) }, [pedido, notas?.descricao])
  const rodar = useMutation({
    mutationFn: () => pedido!.tipo === 'emitir' ? api.finAsaasNota(pedido!.l.id, descricao) : api.finAsaasNotaCancelar(pedido!.n!.id),
    onSuccess: (r) => { invalidar(); if (r.ok) { toast(r.mensagem); aoFechar() } else setErro(r.mensagem) },
    onError: (e) => setErro((e as Error).message),
  })
  const l = pedido?.l
  const teste = notas?.ambiente !== 'producao'
  const cancelar = pedido?.tipo === 'cancelar'
  return (
    <Dialog open={!!pedido} onOpenChange={(o) => { if (!o) aoFechar() }} title={cancelar ? 'Cancelar a nota fiscal?' : 'Emitir nota fiscal no Asaas'}>
      {l && (
        <div className="hv-dialog-body">
          <dl className="fin-confirma num">
            <dt>Tomador</dt><dd>{l.cliente ?? '—'}</dd>
            <dt>Valor</dt><dd>{moeda(l.valor)}</dd>
            {!cancelar && <><dt>Serviço</dt><dd>{notas?.servico ?? '—'}</dd></>}
            {!cancelar && <><dt>ISS</dt><dd>{notas?.iss ? `${notas.iss}%` : 'Conforme o Asaas'}</dd></>}
            {cancelar && pedido?.n?.numero && <><dt>Nota</dt><dd>nº {pedido.n.numero}</dd></>}
            <dt>Conta</dt><dd>{teste ? 'Asaas sandbox (teste, não vale como nota)' : 'Asaas do escritório (produção)'}</dd>
          </dl>
          {!cancelar && (
            <div className="hv-field">
              <label htmlFor="fin-nota-desc">Descrição do serviço</label>
              <textarea id="fin-nota-desc" className="hv-input" rows={3} maxLength={1000} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
            </div>
          )}
          <p className="hv-hint">{cancelar ? 'O cancelamento vai para a prefeitura e não tem volta.' : 'A nota vai para a prefeitura em nome do escritório. O número chega quando ela autorizar.'}</p>
          {erro && <p className="hv-error" role="alert">{erro}</p>}
          <div className="catalogo-linha">
            <Button variant={cancelar ? 'danger' : 'primary'} loading={rodar.isPending} disabled={!cancelar && descricao.trim().length < 5} onClick={() => rodar.mutate()}>{cancelar ? 'Cancelar nota' : 'Emitir nota'}</Button>
            <Button variant="ghost" onClick={aoFechar}>Voltar</Button>
          </div>
        </div>
      )}
    </Dialog>
  )
}

/** Financeiro do escritório (só Gestor): resumo do mês, atrasados com lembrete, a receber e lançamentos. */
export function Financeiro() {
  const api = useApi()
  const toast = useToast()
  const invalidar = useInvalidarFinanceiro()
  const { perfil } = useSessao()
  const permissoes = usePermissoes()
  const gestor = permissoes.pode('financeiro') // ADM, fundador ou quem o ADM liberou (Equipe e acessos)
  const podeCriar = permissoes.pode('financeiro', 'criar')
  const hoje = diaSP(new Date())
  const [mes, setMes] = useState(hoje.slice(0, 7))
  const [dialogo, setDialogo] = useState<'contrato' | 'lancamento' | null>(null)
  const { de, ate } = limitesDoMes(mes)
  const q = useQuery({ queryKey: ['financeiro', perfil?.escritorioId, mes], queryFn: () => api.finLista(de, ate), enabled: !!perfil && gestor })
  const cobs = useQuery({ queryKey: ['fin-cobrancas', perfil?.escritorioId, mes], queryFn: () => api.finCobrancas(de, ate), enabled: !!perfil && gestor })
  const porLancamento = useMemo(() => new Map((cobs.data?.itens ?? []).map((c) => [c.lancamentoId, c])), [cobs.data])
  const [aba, setAba] = useState<'lancamentos' | 'dre' | 'parcerias'>('lancamentos')
  // Banco sem o hiadv84: a aba Parcerias não aparece.
  const parc = useParceiros(!!perfil && gestor)
  const temParcerias = parc.isSuccess
  // Banco sem o hiadv70 (categorias null): a aba do DRE não aparece.
  const cats = useQuery({ queryKey: ['fin-categorias', perfil?.escritorioId], queryFn: () => api.finCategorias(), enabled: !!perfil && gestor })
  const temDre = Array.isArray(cats.data)
  const verLanc = aba === 'lancamentos' || (aba === 'dre' && !temDre) || (aba === 'parcerias' && !temParcerias)
  const notas = useQuery({ queryKey: ['fin-notas', perfil?.escritorioId, mes], queryFn: () => api.finNotas(de, ate), enabled: !!perfil && gestor })
  const notaPor = useMemo(() => new Map((notas.data?.itens ?? []).map((n) => [n.lancamentoId, n])), [notas.data])
  const fech = useQuery({ queryKey: ['fin-fechamentos', perfil?.escritorioId, mes.slice(0, 4)], queryFn: () => api.finFechamentos(`${mes.slice(0, 4)}-01-01`, `${mes.slice(0, 4)}-12-31`), enabled: !!perfil && gestor })
  const [pedidoNota, setPedidoNota] = useState<{ tipo: 'emitir' | 'cancelar'; l: Lancamento; n?: NotaParcela } | null>(null)
  const nota: Nota = {
    ligado: notas.data?.ligado === true, podeEditar: permissoes.pode('financeiro', 'editar'),
    aoEmitir: (l) => setPedidoNota({ tipo: 'emitir', l }), aoCancelar: (l, n) => setPedidoNota({ tipo: 'cancelar', l, n }),
  }
  const fechados = fech.data ?? []
  const travado = (l: Lancamento) => !!l.pagoEm && mesFechado(fechados, l.pagoEm.slice(0, 7))
  const extras = (l: Lancamento) => ({ cob: porLancamento.get(l.id), boleto, nf: notaPor.get(l.id), nota, travado: travado(l) })
  const [pedidoBoleto, setPedidoBoleto] = useState<{ tipo: 'gerar' | 'cancelar'; l: Lancamento; c?: CobrancaParcela } | null>(null)
  const boleto: Boleto = {
    ligado: cobs.data?.ligado === true, podeEditar: permissoes.pode('financeiro', 'editar'),
    aoGerar: (l) => setPedidoBoleto({ tipo: 'gerar', l }), aoCancelar: (l, c) => setPedidoBoleto({ tipo: 'cancelar', l, c }),
  }
  const r = useMemo(() => resumoDoMes(q.data ?? [], mes, hoje), [q.data, mes, hoje])
  const doMes = (q.data ?? []).filter((l) => l.vencimento >= de && l.vencimento <= ate)
  const porCliente = useMemo(() => totaisPorCliente(q.data ?? [], hoje), [q.data, hoje])
  const baixar = useMutation({
    mutationFn: (v: { l: Lancamento; pago: boolean }) => api.finBaixar(v.l.id, v.pago ? hoje : null),
    onSuccess: (_d, v) => {
      invalidar()
      if (v.pago) toast(`${v.l.sentido === 'entrada' ? 'Recebimento' : 'Pagamento'} registrado.`, 'neutral', { rotulo: 'Desfazer', fazer: () => baixar.mutate({ l: v.l, pago: false }) })
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const aoBaixar = (l: Lancamento, pago: boolean) => baixar.mutate({ l, pago })
  const escritorio = perfil?.escritorioNome ?? 'escritório'

  if (perfil && !gestor) return <div className="pagina"><Panel><Empty title="Sem acesso a esta área. Peça ao administrador do escritório." /></Panel></div>

  const cartoes: [string, number, string?][] = [
    ['Recebido no mês', r.recebido], ['A receber no mês', r.aReceber], ['Em atraso', r.atrasado, 'alerta'], ['Despesas do mês', r.despesas], ['Resultado (recebido − pago)', r.resultado],
  ]
  return (
    <div className="pagina">
      <div className="pagina-cabeca">
        <div><h1>Financeiro</h1></div>
        <div className="pagina-acoes">
          {podeCriar && <Button variant="secondary" onClick={() => setDialogo('lancamento')}>Nova entrada ou saída</Button>}
          {podeCriar && <Button onClick={() => setDialogo('contrato')}>Novo contrato</Button>}
        </div>
      </div>
      <div className="fin-mes" role="group" aria-label="Mês">
        <Button size="sm" variant="ghost" aria-label="Mês anterior" onClick={() => setMes(mesVizinho(mes, -1))}>‹</Button>
        <strong aria-live="polite">{nomeDoMes(mes)}</strong>
        <Button size="sm" variant="ghost" aria-label="Próximo mês" onClick={() => setMes(mesVizinho(mes, 1))}>›</Button>
        {mesFechado(fechados, mes) && <span className="fin-selo">Fechado</span>}
      </div>
      {(temDre || temParcerias) && (
        <div className="segmentos fin-abas" role="group" aria-label="Visão do Financeiro">
          <button type="button" aria-pressed={verLanc} onClick={() => setAba('lancamentos')}>Lançamentos</button>
          {temDre && <button type="button" aria-pressed={aba === 'dre'} onClick={() => setAba('dre')}>DRE e fechamento</button>}
          {temParcerias && <button type="button" aria-pressed={aba === 'parcerias'} onClick={() => setAba('parcerias')}>Parcerias</button>}
        </div>
      )}
      {temDre && aba === 'dre' && <FinanceiroContabil mes={mes} hoje={hoje} />}
      {temParcerias && aba === 'parcerias' && <RateioParcerias de={de} ate={ate} nomeMes={nomeDoMes(mes)} />}

      {verLanc && q.isError && <Panel><ErrorState onRetry={() => q.refetch()} /></Panel>}
      {verLanc && q.isSuccess && (
        <>
          <Indicadores rotulo={`Resumo de ${nomeDoMes(mes)}`} itens={cartoes.map(([rot, v, tom]) => ({ id: rot, rotulo: rot, valor: moeda(v), tom: tom && v > 0 ? 'risco' as const : undefined }))} />
          {r.atrasados.length > 0 && (
            <Panel title={`Em atraso (${r.atrasados.length})`} labelId="fin-atraso">
              <ul className="fin-lista">{r.atrasados.map((l) => <Linha key={l.id} l={l} hoje={hoje} escritorio={escritorio} aoBaixar={aoBaixar} {...extras(l)} />)}</ul>
              <p className="hv-hint hv-panel-body">O lembrete abre o WhatsApp com uma mensagem cordial pronta. Você revisa e envia.</p>
            </Panel>
          )}
          {porCliente.length > 0 && (
            <Panel title="Por cliente" labelId="fin-por-cliente">
              <ul className="fin-lista">{porCliente.map((t) => (
                <li key={t.clienteId} className="fin-linha">
                  <div className="fin-texto">
                    <span className="fin-titulo"><Link to="/clientes/$id" params={{ id: t.clienteId }}>{t.cliente}</Link></span>
                    <span className="fin-sub num">Recebido {moeda(t.recebido)} · a receber {moeda(t.aReceber)}{t.atrasado > 0 && <> · <span className="fin-atraso">em atraso {moeda(t.atrasado)}</span></>}</span>
                  </div>
                  <span className="fin-valor">{moeda(t.recebido + t.aReceber + t.atrasado)}</span>
                </li>
              ))}</ul>
            </Panel>
          )}
          <Panel title="Lançamentos do mês" labelId="fin-mes-lista">
            {doMes.length === 0
              ? <Empty title="Nada lançado neste mês.">Lance um contrato de honorários ou uma entrada ou saída.</Empty>
              : <ul className="fin-lista">{doMes.map((l) => <Linha key={l.id} l={l} hoje={hoje} escritorio={escritorio} aoBaixar={aoBaixar} {...extras(l)} />)}</ul>}
          </Panel>
        </>
      )}
      {verLanc && q.isLoading && <Carregando texto="Carregando…" />}

      <NovoHonorarioDialog aberto={dialogo === 'contrato'} aoFechar={() => setDialogo(null)} />
      <NovoLancamentoDialog aberto={dialogo === 'lancamento'} aoFechar={() => setDialogo(null)} />
      <ConfirmarBoleto pedido={pedidoBoleto} ambiente={cobs.data?.ambiente ?? null} hoje={hoje} aoFechar={() => setPedidoBoleto(null)} />
      <ConfirmarNota pedido={pedidoNota} notas={notas.data} aoFechar={() => setPedidoNota(null)} />
    </div>
  )
}
