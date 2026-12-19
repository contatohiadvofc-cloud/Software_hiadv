import { Carregando } from '../design/components/Carregando'
import { useEffect, useState, type FormEvent } from 'react'
import './trabalho.css'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { useAreas, useRecursos } from '../data/consultas'
import { codigoDoCliente, linkLigar, linkWhatsapp, mascaraCpf, mascaraTelefone, nomeLimpo, telefoneTela, type CasoDoCliente, type EdicaoCliente, type ProcessoDoCliente } from '../data/clientes'
import { numeroProcessoTela } from '../data/processos'
import { Copiar } from '../design/components/Copiar'
import { DetalheProcesso } from './DetalheProcesso'
import { rotuloEtapa } from '../data/quadro'
import { nomeDe, type Tarefa } from '../data/tarefas'
import { quandoTexto } from '../data/seuDia'
import { dataBR } from '../data/datas'
import { duracaoTela } from '../data/horas'
import { Panel } from '../design/components/Panel'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { Badge } from '../design/components/Badge'
import { Abas } from '../design/components/Padrao'
import { Dialog } from '../design/components/Dialog'
import { useToast } from '../design/components/Toast'
import { BotaoCopiarLink } from '../shell/Abas'
import { FichaCaso } from './FichaCaso'
import { CamposCliente, NovoCasoDialog, errosCliente, focarPrimeiroErro } from './Cadastro'
import { HonorariosCliente } from './HonorariosCliente'
import { DadosCliente } from './DadosCliente'
import { AcompanhamentoCliente } from './AcompanhamentoCliente'
import { HorasCliente } from './HorasCliente'
import { GerarDocumentoDialog } from './GerarDocumento'
import { AssistenteIA } from './AssistenteIA'
import { DetalheTarefa } from './DetalheTarefa'
import { DocumentosPedidos } from './DocumentosPedidos'
import { Button } from '../design/components/Button'
import { usePodeTela } from '../lib/podeTela'

type Aba = 'dados' | 'processos' | 'casos' | 'documentos' | 'tarefas' | 'historico'
const ABAS: { id: Aba; rotulo: string }[] = [
  { id: 'dados', rotulo: 'Dados' }, { id: 'processos', rotulo: 'Processos' }, { id: 'casos', rotulo: 'Casos' },
  { id: 'documentos', rotulo: 'Documentos' }, { id: 'tarefas', rotulo: 'Tarefas' }, { id: 'historico', rotulo: 'Histórico' },
]

function EditarContato({ aberto, aoFechar, cliente }: { aberto: boolean; aoFechar: () => void; cliente: { id: string; nome: string; codigo: string | null; cpf: string | null; telefone: string | null; email: string | null } }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const inicial = (): EdicaoCliente => ({ nome: nomeLimpo(cliente.nome), codigo: cliente.codigo ?? '', cpf: mascaraCpf(cliente.cpf ?? ''), telefone: mascaraTelefone(cliente.telefone ?? ''), email: cliente.email ?? '' })
  const [v, setV] = useState<EdicaoCliente>(inicial)
  const [erros, setErros] = useState<ReturnType<typeof errosCliente>>({})
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => { if (aberto) { setV(inicial()); setErros({}); setErro(null) } }, [aberto]) // eslint-disable-line react-hooks/exhaustive-deps
  const salvar = useMutation({
    mutationFn: () => api.editarCliente(cliente.id, v),
    onSuccess: () => { toast('Dados do cliente salvos.'); for (const k of ['cliente', 'clientes', 'documento-dados', 'duplicados']) qc.invalidateQueries({ queryKey: [k] }); aoFechar() },
    onError: (e) => setErro((e as Error).message),
  })
  function enviar(e: FormEvent) {
    e.preventDefault()
    const es = errosCliente(v); setErros(es)
    if (Object.keys(es).length) { focarPrimeiroErro('ec', es); return }
    salvar.mutate()
  }
  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && aoFechar()} title="Editar contato do cliente">
      <form className="hv-dialog-body ficha-form" onSubmit={enviar} noValidate>
        <CamposCliente v={v} mudar={(n) => setV(n as EdicaoCliente)} foco erros={erros} prefixo="ec" />
        {erro && <p className="hv-error" role="alert">{erro}</p>}
        <div className="catalogo-linha">
          <Button type="submit" disabled={salvar.isPending}>{salvar.isPending ? 'Salvando…' : 'Salvar'}</Button>
          <Button variant="ghost" onClick={aoFechar}>Cancelar</Button>
        </div>
      </form>
    </Dialog>
  )
}

export function Cliente() {
  const { id } = useParams({ strict: false }) as { id: string }
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const nav = useNavigate()
  const { perfil } = useSessao()
  const gestor = perfil?.papel === 'master' || !!perfil?.code
  const pode = usePodeTela()
  const recursos = useRecursos()
  const areas = useAreas()
  const q = useQuery({ queryKey: ['cliente', perfil?.escritorioId, id], queryFn: () => api.cliente(id), enabled: !!perfil })
  const equipe = useQuery({ queryKey: ['equipe', perfil?.escritorioId], queryFn: () => api.equipe(), enabled: !!perfil, staleTime: 10 * 60_000 })
  const [aba, setAba] = useState<Aba>('dados')
  const horas = useQuery({ queryKey: ['horas', perfil?.escritorioId, id], queryFn: () => api.horasCliente(id), enabled: !!perfil && aba === 'historico' && recursos.pode('horas') })
  const [aberto, setAberto] = useState<CasoDoCliente | null>(null)
  const [processoAberto, setProcessoAberto] = useState<ProcessoDoCliente | null>(null)
  const [tarefaAberta, setTarefaAberta] = useState<Tarefa | null>(null)
  const [novoCaso, setNovoCaso] = useState(false)
  const [gerarDoc, setGerarDoc] = useState(false)
  const [editar, setEditar] = useState(false)
  const [arquivar, setArquivar] = useState(false)
  const [ia, setIa] = useState(false)
  const nomeArea = (a: string) => areas.data?.find((x) => x.area === a)?.nome ?? rotuloEtapa(a)
  const agora = new Date()

  const arquivo = useMutation({
    mutationFn: (desfazer: boolean) => api.arquivarCliente(id, desfazer),
    onSettled: () => { qc.invalidateQueries({ queryKey: ['clientes'] }); qc.invalidateQueries({ queryKey: ['cliente'] }) },
    onError: (e) => toast(`Não foi possível arquivar: ${(e as Error).message}`, 'danger'),
  })

  if (q.isLoading) return <div className="pagina"><Carregando texto="Carregando…" /></div>
  if (q.isError) return <div className="pagina"><Panel><ErrorState message={`Não foi possível abrir a ficha do cliente. ${(q.error as Error)?.message ?? ''}`.trim()} onRetry={() => q.refetch()} /></Panel></div>
  if (!q.data) return null
  const { cliente: c, casos, processos, tarefas } = q.data
  const wa = linkWhatsapp(c.telefone)
  const tel = linkLigar(c.telefone)
  const nomeC = nomeLimpo(c.nome)
  const codigo = codigoDoCliente(c)
  const reg = { escritorioId: perfil?.escritorioId }
  const podeEditar = pode('clientes', 'editar', reg)
  const podeArquivar = pode('clientes', 'excluir', reg)
  const historico = [
    ...(c.desde ? [{ quando: c.desde, texto: `Cliente cadastrado${c.origem ? ` (origem: ${c.origem})` : ''}` }] : []),
    ...(horas.data ?? []).map((h) => ({ quando: h.dia, texto: `${duracaoTela(h.minutos)} trabalhadas por ${h.nome ?? h.email}${h.descricao ? `: ${h.descricao}` : ''}` })),
  ].sort((a, b) => b.quando.localeCompare(a.quando))

  return (
    <div className="pagina">
      <p className="migalha"><Link to="/clientes">Clientes</Link></p>
      <div className="pagina-cabeca">
        <div>
          <div className="com-link"><h1 data-selecionavel="sim">{nomeC}</h1><BotaoCopiarLink caminho={`/clientes/${c.id}`} oQue="do cliente" /></div>
          <dl className="cliente-dados-topo" data-selecionavel="sim">
            <div><dt>Código da pasta</dt><dd>{codigo ? <><span className="hv-badge">Pasta {codigo}</span><Copiar texto={codigo} rotulo="código" /></> : 'Sem código'}</dd></div>
            <div><dt>Telefone</dt><dd>{c.telefone ? <>{telefoneTela(c.telefone)}<Copiar texto={telefoneTela(c.telefone)} rotulo="telefone" /></> : 'Sem telefone'}</dd></div>
            <div><dt>CPF</dt><dd>{c.cpf ? <>{mascaraCpf(c.cpf)}<Copiar texto={mascaraCpf(c.cpf)} rotulo="CPF" /></> : 'Não informado'}</dd></div>
            <div><dt>E-mail</dt><dd>{c.email ? <>{c.email}<Copiar texto={c.email} rotulo="e-mail" /></> : 'Não informado'}</dd></div>
          </dl>
          <div className="cliente-contato-acoes">
            {tel && <a className="hv-btn" data-variant="secondary" data-size="sm" href={tel}>Ligar</a>}
            {wa && <a className="hv-btn" data-variant="secondary" data-size="sm" href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
            {podeEditar && <Button size="sm" variant="ghost" onClick={() => setEditar(true)}>Editar contato</Button>}
          </div>
        </div>
        <div className="pagina-acoes">
          {recursos.pode('ia') && <Button variant="secondary" onClick={() => setIa(true)}>Assistente de IA</Button>}
          <Button variant="secondary" onClick={() => setGerarDoc(true)}>Gerar documento</Button>
          {pode('casos', 'criar') && <Button onClick={() => setNovoCaso(true)}>Novo caso</Button>}
        </div>
      </div>
      {ia && <AssistenteIA open={ia} onOpenChange={setIa} ctx={{
        cliente: { id: c.id, nome: nomeC },
        casos: casos.map((k) => ({ id: k.id, descricao: [k.produto, nomeArea(k.area)].filter(Boolean).join(' · '), dados: { 'benefício': k.produto, 'área': nomeArea(k.area), 'etapa': rotuloEtapa(k.status) } })),
      }} />}
      <GerarDocumentoDialog aberto={gerarDoc} aoFechar={() => setGerarDoc(false)} cliente={{ id: c.id, nome: nomeC }} />
      <NovoCasoDialog aberto={novoCaso} aoFechar={() => setNovoCaso(false)} clienteId={c.id} clienteNome={nomeC}
        aoCriar={(id, area) => { setNovoCaso(false); setAberto({ id, area, status: '', produto: null }) }} />
      <EditarContato aberto={editar} aoFechar={() => setEditar(false)} cliente={{ id: c.id, nome: c.nome, codigo, cpf: c.cpf ?? null, telefone: c.telefone, email: c.email ?? null }} />

      <Abas idBase="cli" rotulo="Partes da ficha do cliente" valor={aba} aoMudar={setAba}
        abas={ABAS.map((a) => ({ ...a, rotulo: a.id === 'casos' ? `Casos (${casos.length})` : a.id === 'processos' ? `Processos (${processos.length})` : a.id === 'tarefas' ? `Tarefas (${tarefas.length})` : a.rotulo }))} />
      <div id="cli-painel" role="tabpanel" aria-labelledby={`cli-tab-${aba}`} className="cliente-abas-painel">
        {aba === 'dados' && <>
          <DadosCliente clienteId={c.id} />
          {gestor && recursos.pode('financeiro') && <HonorariosCliente cliente={{ id: c.id, nome: nomeC }} />}
          {recursos.pode('acompanhamento') && <AcompanhamentoCliente cliente={{ id: c.id, nome: c.nome, telefone: c.telefone }} />}
          {recursos.pode('horas') && <HorasCliente clienteId={c.id} />}
        </>}

        {aba === 'casos' && (
          <Panel title="Casos" labelId="cli-casos">
            {casos.length === 0 ? <Empty title="Nenhum caso deste cliente ainda." /> : (
              <ul className="seu-dia-lista">
                {casos.map((k) => (
                  <li key={k.id}>
                    <button type="button" className="hv-row cliente-caso" onClick={() => setAberto(k)}>
                      <span className="texto"><span className="titulo">{k.produto ?? 'Caso'}</span><span className="sub">{nomeArea(k.area)}</span></span>
                      <Badge tone="info">{rotuloEtapa(k.status)}</Badge>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {aba === 'processos' && (
          <Panel title="Processos" labelId="cli-proc">
            {processos.length === 0 ? <Empty title="Nenhum processo cadastrado ainda." /> : (
              <ul className="seu-dia-lista">
                {processos.map((p) => (
                  <li key={p.id} className="processo-linha">
                    <button type="button" className="hv-row cliente-caso hv-row-botao" onClick={() => setProcessoAberto(p)}>
                      <span className="texto"><span className="titulo processo-cnj">{numeroProcessoTela(p.numeroCnj)}</span><span className="sub">{[p.classe, p.orgao].filter(Boolean).join(' · ') || 'Toque para ver o processo'}</span></span>
                      {!p.ativo && <Badge>Encerrado</Badge>}
                    </button>
                    {p.numeroCnj && <Copiar texto={numeroProcessoTela(p.numeroCnj)} rotulo="número do processo" />}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {aba === 'documentos' && <DocumentosPedidos cliente={{ id: c.id, nome: nomeC }} />}
        {aba === 'documentos' && (
          <Panel title="Documentos" labelId="cli-docs" action={<Button size="sm" onClick={() => setGerarDoc(true)}>Gerar documento</Button>}>
            <p className="hv-panel-body muted">Procuração, contrato e declarações saem dos modelos do escritório com os dados da aba Dados. Os documentos médicos e o CNIS de cada caso ficam no checklist da ficha do caso.</p>
            {casos.length > 0 && (
              <ul className="seu-dia-lista">
                {casos.map((k) => (
                  <li key={k.id}><button type="button" className="hv-row cliente-caso" onClick={() => setAberto(k)}>
                    <span className="texto"><span className="titulo">Checklist: {k.produto ?? 'Caso'}</span><span className="sub">{nomeArea(k.area)} · {rotuloEtapa(k.status)}</span></span>
                  </button></li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {aba === 'tarefas' && (
          <Panel title="Tarefas abertas" labelId="cli-tar">
            {tarefas.length === 0 ? <Empty title="Nenhuma tarefa aberta. Tudo em dia." /> : (
              <ul className="seu-dia-lista">
                {tarefas.map((t) => (
                  <li key={t.id}>
                    <button type="button" className="hv-row cliente-caso" onClick={() => setTarefaAberta(t)}>
                      <span className="texto"><span className="titulo">{t.titulo}</span><span className="sub">{nomeDe(t.responsavel, equipe.data ?? [])}</span></span>
                      <span className="quando">{quandoTexto({ id: t.id, tipo: 'tarefa', titulo: '', sub: '', dia: t.prazo, hora: null, quem: '' }, agora)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {aba === 'historico' && (
          <Panel title="Histórico" labelId="cli-hist">
            {historico.length === 0 ? <Empty title="Nada registrado ainda." /> : (
              <ul className="hist-lista hv-panel-body">
                {historico.map((h, i) => <li key={i}><small>{dataBR(h.quando)}</small><span>{h.texto}</span></li>)}
              </ul>
            )}
            <p className="hv-panel-body muted">O histórico de cada caso (mudanças de etapa, checklist e passagem de bastão) fica na ficha do caso.</p>
          </Panel>
        )}
      </div>

      {podeArquivar && (
        <div className="cliente-arquivar">
          {arquivar ? (
            <div className="tarefa-confirmar" role="alertdialog" aria-label="Confirmar arquivamento">
              <p>Arquivar {nomeC}? O cliente sai da lista e da busca; casos, processos e documentos ficam guardados. Dá para desfazer logo em seguida.</p>
              <div className="catalogo-linha">
                <Button variant="danger" onClick={() => {
                  arquivo.mutate(false, { onSuccess: () => { toast(`${nomeC} arquivado.`, 'neutral', { rotulo: 'Desfazer', fazer: () => arquivo.mutate(true, { onSuccess: () => nav({ to: '/clientes/$id', params: { id } }) }) }); nav({ to: '/clientes' }) } })
                }}>Arquivar cliente</Button>
                <Button variant="ghost" onClick={() => setArquivar(false)}>Manter</Button>
              </div>
            </div>
          ) : <Button variant="ghost" onClick={() => setArquivar(true)}>Arquivar cliente</Button>}
        </div>
      )}

      <FichaCaso casoId={aberto?.id ?? null} nome={nomeC} aoFechar={() => setAberto(null)} />
      <DetalheTarefa tarefa={tarefaAberta} equipe={equipe.data ?? []} aoFechar={() => setTarefaAberta(null)} />
      <DetalheProcesso processo={processoAberto} cliente={{ id: c.id, nome: nomeC }} casos={casos} aoFechar={() => setProcessoAberto(null)} aoAbrirCaso={(k) => { setProcessoAberto(null); setAberto(k) }} />
    </div>
  )
}
