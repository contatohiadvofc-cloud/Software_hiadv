import { LeitorInssCartao } from './LeitorInss'
import { ApiPublicaCartao } from './ApiPublica'
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import {
  CATEGORIAS, CONECTORES, ESTADO_ROTULO, IMPLEMENTACAO_ROTULO, filtrarConectores, situacao, validarCampos,
  type Categoria, type Conector, type EstadoConector,
} from '../data/conectores'
import { ehAdm } from '../data/permissoes'
import { Badge } from '../design/components/Badge'
import { Button } from '../design/components/Button'
import { Dialog } from '../design/components/Dialog'
import { Field } from '../design/components/Field'
import { Copiar } from '../design/components/Copiar'
import { CartaoIntegracao } from './Configuracoes'
import { RECURSO_DO_CONECTOR, ondeEsta } from '../data/planos'

const planoDe = (id: string) => ondeEsta(RECURSO_DO_CONECTOR[id] ?? '')
const recebeEnvios = (c: Conector) => c.conector === 'email_intimacoes' || c.conector === 'webhook_intimacoes' || c.conector === 'whatsapp' || c.conector === 'captacao' || c.conector === 'asaas'

/** Conectar, testar, ligar e desconectar (camada hiadv31). Segredo nunca volta para a tela. */
function PainelConector({ c, estado }: { c: Conector; estado: EstadoConector | undefined }) {
  const api = useApi()
  const qc = useQueryClient()
  const [valores, setValores] = useState<Record<string, string>>(() => ({ ...(estado?.config ?? {}) }))
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [endereco, setEndereco] = useState<string | null>(null)
  const [csv, setCsv] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const id = c.conector!
  const atualizar = () => qc.invalidateQueries({ queryKey: ['conectores'] })
  async function rodar(nome: string, fn: () => Promise<string | { ok: boolean; mensagem: string }>) {
    setOcupado(nome); setMsg(null)
    try {
      const r = await fn()
      setMsg(typeof r === 'string' ? { ok: true, texto: r } : { ok: r.ok, texto: r.mensagem })
      await atualizar()
    } catch (e) { setMsg({ ok: false, texto: (e as Error).message }) } finally { setOcupado(null) }
  }
  const segredos = (c.campos ?? []).filter((f) => f.tipo === 'segredo')

  return (
    <div className="conector-painel">
      <p><Badge tone={c.implementacao === 'testado' ? 'success' : c.implementacao === 'interno' ? 'neutral' : 'warning'}>{IMPLEMENTACAO_ROTULO[c.implementacao ?? 'nao_testado_conta_real']}</Badge>
        {estado && <> <Badge tone={estado.ativo ? 'success' : 'neutral'}>{situacao(estado)}</Badge></>}</p>
      {c.campos && (
        <form onSubmit={(e) => {
          e.preventDefault()
          const erro = validarCampos(c, valores, !!estado?.temSegredo)
          if (erro) { setMsg({ ok: false, texto: erro }); return }
          const config = Object.fromEntries((c.campos ?? []).filter((f) => f.tipo === 'config').map((f) => [f.id, (valores[f.id] ?? '').trim()]))
          // Com mais de um segredo (WhatsApp: chave do app e token), vão juntos em JSON; o que ficar vazio mantém o anterior.
          const preenchidos: Record<string, string> = Object.fromEntries(segredos.map((f) => [f.id, (valores[f.id] ?? '').trim()]).filter(([, v]) => v))
          const segredo = segredos.length > 1 ? (Object.keys(preenchidos).length ? JSON.stringify(preenchidos) : null) : (Object.values(preenchidos)[0] ?? null)
          void rodar('salvar', async () => {
            await api.conectorSalvar(id, config, segredo)
            setValores((v) => ({ ...v, ...Object.fromEntries(segredos.map((f) => [f.id, ''])) }))
            return segredo ? 'Salvo. A credencial foi guardada no cofre e não aparece de novo.' : 'Salvo.'
          })
        }}>
          {c.campos.map((f) => (
            <Field key={f.id} label={f.rotulo} type={f.tipo === 'segredo' ? 'password' : 'text'} autoComplete="off"
              hint={f.tipo === 'segredo' && estado?.temSegredo ? `Já cadastrada (final ${estado.final ?? '····'}). Deixe vazio para manter.` : f.dica}
              value={valores[f.id] ?? ''} onChange={(e) => setValores({ ...valores, [f.id]: e.target.value })} />
          ))}
          <Button type="submit" variant="secondary" size="sm" loading={ocupado === 'salvar'}>Salvar</Button>
        </form>
      )}
      {recebeEnvios(c) && (
        <div>
          <Button variant="secondary" size="sm" loading={ocupado === 'endereco'} onClick={() => void rodar('endereco', async () => { setEndereco(await api.conectorEndereco(id)); return 'Endereço gerado. Copie agora: ele não aparece de novo.' })}>
            {estado?.temWebhook ? 'Trocar endereço' : 'Gerar endereço'}
          </Button>
          {endereco && <p className="conector-endereco"><code>{endereco}</code> <Copiar texto={endereco} rotulo="endereço" /></p>}
          {endereco && (c.conector === 'whatsapp' || c.conector === 'asaas') && <p className="conector-endereco">{c.conector === 'asaas' ? 'Token de autenticação' : 'Token de verificação'}: <code>{endereco.split('w=')[1]}</code> <Copiar texto={endereco.split('w=')[1] ?? ''} rotulo={c.conector === 'asaas' ? 'token de autenticação' : 'token de verificação'} /></p>}
        </div>
      )}
      {c.conector === 'csv_intimacoes' && (
        <div className="hv-field">
          <label htmlFor="csv-intimacoes">Planilha (CSV)</label>
          <textarea id="csv-intimacoes" className="hv-input" rows={5} value={csv} onChange={(e) => setCsv(e.target.value)} placeholder="numero_processo;data;tipo;texto" />
          <Button size="sm" disabled={!csv.trim()} loading={ocupado === 'csv'} onClick={() => void rodar('csv', () => api.conectorAcao('importar_csv', id, { texto: csv }))}>Importar</Button>
        </div>
      )}
      <div className="conector-acoes">
        {c.teste && estado && <Button variant="secondary" size="sm" loading={ocupado === 'testar'} onClick={() => void rodar('testar', () => api.conectorAcao('testar', id))}>Testar</Button>}
        {estado && (!recebeEnvios(c) || c.conector === 'whatsapp' || c.conector === 'asaas') && c.conector !== 'csv_intimacoes' && (
          <Button size="sm" variant={estado.ativo ? 'secondary' : 'primary'} loading={ocupado === 'ativar'}
            onClick={() => void rodar('ativar', async () => { await api.conectorAtivar(id, !estado.ativo); return estado.ativo ? 'Desligado.' : 'Ligado.' })}>
            {estado.ativo ? 'Desligar' : 'Ligar'}
          </Button>
        )}
        {estado && ['djen_oab', 'escavador', 'judit'].includes(id) && estado.ativo && (
          <Button variant="ghost" size="sm" loading={ocupado === 'capturar'} onClick={() => void rodar('capturar', () => api.conectorAcao('capturar', id))}>Buscar agora</Button>
        )}
        {estado && (confirmar
          ? <><span>Apagar a chave e desconectar?</span>
              <Button variant="danger" size="sm" loading={ocupado === 'remover'} onClick={() => void rodar('remover', async () => { await api.conectorRemover(id); setConfirmar(false); return 'Desconectado. A chave foi apagada do cofre.' })}>Desconectar</Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmar(false)}>Cancelar</Button></>
          : <Button variant="ghost" size="sm" onClick={() => setConfirmar(true)}>Desconectar</Button>)}
      </div>
      {estado?.ultimoTesteMsg && !msg && <p className="muted">Último teste: {estado.ultimoTesteMsg}</p>}
      {estado?.ultimaCapturaMsg && <p className="muted">Última captura: {estado.ultimaCapturaMsg}</p>}
      {msg && <p role="status" className={msg.ok ? 'conector-ok' : 'conector-erro'}>{msg.texto}</p>}
    </div>
  )
}

function Detalhe({ c, gestor, estado }: { c: Conector; gestor: boolean; estado: EstadoConector | undefined }) {
  const api = useApi()
  const { perfil } = useSessao()
  const qc = useQueryClient()
  const integ = useQuery({ queryKey: ['integracoes', perfil?.escritorioId], queryFn: () => api.integracoes(), enabled: !!c.servico && gestor })
  const atual = integ.data?.find((i) => i.servico === c.servico)
  return (
    <div className="hv-dialog-body conector-detalhe">
      <p>{c.resumo}</p>
      <h3>O que passa a funcionar no HiAdv</h3>
      <ul>{c.servicos.map((s) => <li key={s}>{s}</li>)}</ul>
      <h3>Como conectar</h3>
      <ol>{c.comoConectar.map((s) => <li key={s}>{s}</li>)}</ol>
      {c.teste && <p className="muted"><b>Como o teste funciona:</b> {c.teste}</p>}
      {planoDe(c.id) && <p className="conector-plano">{planoDe(c.id) === 'Pacote Sara' ? <>Faz parte do <b>Pacote Sara</b>, contratado à parte no plano Sênior.</> : <>Incluído a partir do plano <b>{planoDe(c.id)}</b>.</>}</p>}
      <p className="conector-resp"><b>Quem responde pelo dado:</b> {c.responsavel}</p>
      {c.site && <p><a href={c.site} target="_blank" rel="noopener noreferrer">Site de {c.nome}</a></p>}
      {c.estado === 'sob_contrato' && <p className="muted">Depende de contrato e liberação da API pela empresa.</p>}
      {c.leituraPendente && <p className="muted">A chave fica guardada no cofre; esta ferramenta ainda não lê nem envia nada pelo HiAdv.</p>}
      {(c.servico || c.conector) && !gestor && <p className="muted">Só o ADM do escritório conecta ferramentas.</p>}
      {c.conector && gestor && <PainelConector c={c} estado={estado} />}
      {c.servico && gestor && atual && <ul className="integracoes"><CartaoIntegracao i={atual} aoMudar={() => qc.invalidateQueries({ queryKey: ['integracoes'] })} /></ul>}
    </div>
  )
}

export function Integracoes() {
  const { perfil } = useSessao()
  const gestor = ehAdm(perfil ? { papel: perfil.papel, fundador: !!perfil.code } : null)
  const api = useApi()
  const integ = useQuery({ queryKey: ['integracoes', perfil?.escritorioId], queryFn: () => api.integracoes(), enabled: !!perfil && gestor })
  const conect = useQuery({ queryKey: ['conectores', perfil?.escritorioId], queryFn: () => api.conectores(), enabled: !!perfil && gestor })
  const [busca, setBusca] = useState('')
  const [cat, setCat] = useState<Categoria | 'todas'>('todas')
  const [aberto, setAberto] = useState<Conector | null>(null)
  const lista = filtrarConectores(CONECTORES, busca, cat)
  const estadoDe = (c: Conector) => (c.conector ? conect.data?.find((e) => e.conector === c.conector) : undefined)
  const rotulo = (c: Conector) => {
    if (c.conector) return situacao(estadoDe(c)) ?? ESTADO_ROTULO[c.estado]
    return c.servico && integ.data?.find((i) => i.servico === c.servico && i.ativo) ? 'Conectado' : ESTADO_ROTULO[c.estado]
  }

  return (
    <div className="pagina conectores">
      <div className="pagina-cabeca"><div><h1>Integrações</h1><p className="muted">Conecte as contas que o escritório já tem. A chave é sua e fica no cofre do servidor.</p></div></div>
      <p className="conectores-aviso" role="note">
        Intimações vêm da ferramenta conectada, que responde pela captura. O HiAdv organiza, calcula o prazo e cria a tarefa. O controle oficial continua sendo o painel do tribunal.
      </p>
      <LeitorInssCartao />
      {gestor && <ApiPublicaCartao />}
      <div className="conectores-filtros">
        <input className="hv-input" type="search" aria-label="Buscar integração" placeholder="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <div className="conectores-chips" role="group" aria-label="Categoria">
          {[{ id: 'todas' as const, nome: 'Todas' }, ...CATEGORIAS].map((k) => (
            <button key={k.id} type="button" className="conectores-chip" aria-pressed={cat === k.id} onClick={() => setCat(k.id)}>{k.nome}</button>
          ))}
        </div>
      </div>
      {lista.length === 0 && <p className="muted">Nenhuma integração com esse nome.</p>}
      <ul className="conectores-grade">
        {lista.map((c) => {
          const r = rotulo(c)
          return (
            <li key={c.id}>
              <button type="button" className="conector" onClick={() => setAberto(c)}>
                <span className="conector-icone" aria-hidden="true">{c.nome.slice(0, 1)}</span>
                <span className="conector-texto">
                  <b>{c.nome}</b>
                  <span className="muted">{c.resumo}</span>
                  {planoDe(c.id) && <small className="conector-plano-selo">{planoDe(c.id) === 'Pacote Sara' ? 'Pacote Sara' : `Plano ${planoDe(c.id)}`}</small>}
                </span>
                <Badge tone={r === 'Conectado' ? 'success' : r === 'Falhou no teste' ? 'danger' : 'info'}>{r}</Badge>
              </button>
            </li>
          )
        })}
      </ul>
      <Dialog open={!!aberto} onOpenChange={(v) => { if (!v) setAberto(null) }} title={aberto?.nome ?? ''} variant="painel">
        {aberto && <Detalhe c={aberto} gestor={gestor} estado={estadoDe(aberto)} />}
      </Dialog>
    </div>
  )
}
