import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { Badge } from '../design/components/Badge'
import { Button } from '../design/components/Button'
import { Copiar } from '../design/components/Copiar'
import { Dialog } from '../design/components/Dialog'
import { Field } from '../design/components/Field'
import { useToast } from '../design/components/Toast'
import {
  ESCOPOS_API, ESCOPOS_PADRAO, VALIDADES, exemploCurl, rotuloStatus, situacaoChave, validarNovaChave,
  type ChaveApi, type EscopoApi,
} from '../data/apiPublica'

const quando = (iso: string | null) => {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
const diaBr = (iso: string | null) => quando(iso)?.slice(0, 10) ?? null
const nomeEscopo = (id: EscopoApi) => ESCOPOS_API.find((e) => e.id === id)?.nome ?? id
const ROTULO_SITUACAO = { ativa: 'Ativa', revogada: 'Revogada', vencida: 'Vencida' } as const

function NovaChave({ aoCriar }: { aoCriar: (chave: string) => void }) {
  const api = useApi()
  const [nome, setNome] = useState('')
  const [escopos, setEscopos] = useState<EscopoApi[]>(ESCOPOS_PADRAO)
  const [validade, setValidade] = useState<string>('365')
  const [erro, setErro] = useState<string | null>(null)
  const criar = useMutation({
    mutationFn: () => api.apiChaveCriar(nome, escopos, validade ? Number(validade) : null),
    onSuccess: aoCriar,
    onError: (e) => setErro(e instanceof Error ? e.message : 'Não foi possível criar a chave.'),
  })
  const marcar = (id: EscopoApi, v: boolean) => { setErro(null); setEscopos(v ? [...new Set([...escopos, id])] : escopos.filter((x) => x !== id)) }
  function enviar(e: FormEvent) {
    e.preventDefault()
    const problema = validarNovaChave(nome, escopos)
    if (problema) { setErro(problema); return }
    criar.mutate()
  }
  return (
    <form className="api-nova" onSubmit={enviar} aria-label="Nova chave de API">
      <Field label="Nome da chave" placeholder="Make, n8n, Planilha de prazos" value={nome} maxLength={60} onChange={(e) => { setErro(null); setNome(e.target.value) }} focar />
      <fieldset className="api-escopos">
        <legend>O que a chave pode fazer</legend>
        {ESCOPOS_API.map((x) => (
          <label key={x.id} className="api-escopo" data-grupo={x.grupo}>
            <input type="checkbox" checked={escopos.includes(x.id)} onChange={(e) => marcar(x.id, e.target.checked)} />
            <span>{x.nome}</span>
          </label>
        ))}
      </fieldset>
      {escopos.includes('dados_sensiveis') && (
        <p className="api-aviso" role="note">Dados de saúde e CPF são sensíveis (LGPD). O escritório decide para qual sistema eles vão e responde por isso. Marque só se a ferramenta precisar.</p>
      )}
      <div className="hv-field">
        <label htmlFor="api-validade">Validade</label>
        <select id="api-validade" className="hv-input" value={validade} onChange={(e) => setValidade(e.target.value)}>
          {VALIDADES.map((v) => <option key={v.nome} value={v.dias ?? ''}>{v.nome}</option>)}
        </select>
      </div>
      {erro && <p className="ac-erro" role="alert">{erro}</p>}
      <div className="ac-botoes"><Button type="submit" loading={criar.isPending}>Criar chave</Button></div>
    </form>
  )
}

function ChaveCriada({ chave, endereco }: { chave: string; endereco: string }) {
  return (
    <div className="api-criada">
      <p><strong>Copie a chave agora.</strong> Ela não aparece de novo. Se perder, revogue e crie outra.</p>
      <div className="api-linha-copiar">
        <code className="api-chave num" aria-label="Chave de API">{chave}</code>
        <Copiar texto={chave} rotulo="chave" />
      </div>
      <p className="muted">Exemplo:</p>
      <pre className="api-exemplo">{exemploCurl(endereco, chave)}</pre>
    </div>
  )
}

function ItemChave({ c, aoRevogar }: { c: ChaveApi; aoRevogar: (c: ChaveApi) => void }) {
  const s = situacaoChave(c)
  return (
    <li className="api-item" aria-label={`Chave ${c.nome}`}>
      <div className="api-item-topo">
        <strong>{c.nome}</strong>
        <Badge tone={s === 'ativa' ? 'success' : 'neutral'}>{ROTULO_SITUACAO[s]}</Badge>
      </div>
      <small className="muted num">{c.prefixo}… · criada em {diaBr(c.criadoEm)} por {c.criadoPor}{c.expiraEm ? ` · ${s === 'vencida' ? 'venceu' : 'vence'} em ${diaBr(c.expiraEm)}` : ' · sem validade'}</small>
      <small className="muted">{c.escopos.map(nomeEscopo).join(' · ')}</small>
      <small className="muted num">{c.ultimoUsoEm ? `Último uso: ${quando(c.ultimoUsoEm)} · ${c.chamadas30d} chamada(s) em 30 dias` : 'Ainda não foi usada.'}</small>
      {s === 'ativa' && <div><Button size="sm" variant="secondary" onClick={() => aoRevogar(c)} aria-label={`Revogar a chave ${c.nome}`}>Revogar</Button></div>}
    </li>
  )
}

/**
 * API do escritório (SQL hiadv73), em Integrações. Só o ADM vê. Sem o SQL aplicado no servidor, a seção não aparece.
 * A chave aparece uma vez; depois só o prefixo. Revogar pede confirmação e não tem volta.
 */
export function ApiPublicaCartao() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const chave = ['api-publica', perfil?.escritorioId]
  const q = useQuery({ queryKey: chave, queryFn: () => api.apiPublicaVer(), enabled: !!perfil, retry: false })
  const [criando, setCriando] = useState(false)
  const [criada, setCriada] = useState<string | null>(null)
  const [revogar, setRevogar] = useState<ChaveApi | null>(null)
  const rev = useMutation({
    mutationFn: (id: string) => api.apiChaveRevogar(id),
    onSuccess: () => { toast('Chave revogada. Quem usava recebe "chave recusada" a partir de agora.'); setRevogar(null); void qc.invalidateQueries({ queryKey: chave }) },
    onError: (e) => toast((e as Error).message),
  })
  if (q.isError || q.data === null) return null
  const d = q.data
  const ativas = d?.chaves.filter((c) => situacaoChave(c) === 'ativa') ?? []
  const outras = d?.chaves.filter((c) => situacaoChave(c) !== 'ativa') ?? []
  const fechar = () => { setCriando(false); if (criada) { setCriada(null); void qc.invalidateQueries({ queryKey: chave }) } }

  return (
    <section className="leitor-inss api-publica" aria-labelledby="t-api-publica">
      <div className="api-item-topo">
        <h2 id="t-api-publica">API do escritório</h2>
        <Button size="sm" onClick={() => { setCriada(null); setCriando(true) }}>Criar chave</Button>
      </div>
      <p className="muted">Ligue o HiAdv ao Make, ao n8n ou a um sistema próprio. Cada chave tem só as permissões que você marcar.</p>
      {d && (
        <div className="api-linha-copiar">
          <code className="api-endereco">{d.endereco}</code>
          <Copiar texto={d.endereco} rotulo="endereço" />
          <a href={`${d.endereco}/openapi.json`} target="_blank" rel="noopener noreferrer">Documentação</a>
        </div>
      )}
      {q.isLoading && <p className="muted">Carregando…</p>}
      {d && d.chaves.length === 0 && <p className="muted">Nenhuma chave criada.</p>}
      {ativas.length > 0 && <ul className="api-lista" aria-label="Chaves ativas">{ativas.map((c) => <ItemChave key={c.id} c={c} aoRevogar={setRevogar} />)}</ul>}
      {outras.length > 0 && (
        <details className="api-detalhes">
          <summary>Revogadas e vencidas ({outras.length})</summary>
          <ul className="api-lista">{outras.map((c) => <ItemChave key={c.id} c={c} aoRevogar={setRevogar} />)}</ul>
        </details>
      )}
      {d && d.chamadas.length > 0 && (
        <details className="api-detalhes">
          <summary>Últimas chamadas</summary>
          <ul className="api-chamadas">
            {d.chamadas.slice(0, 20).map((x, i) => (
              <li key={i} className="num"><span>{quando(x.quando)}</span> <code>{x.metodo} {x.caminho}</code> <span className="muted">{x.chave ?? ''} · {rotuloStatus(x.status)}</span></li>
            ))}
          </ul>
        </details>
      )}
      <small className="muted">Limite: 60 chamadas por minuto e 10 mil por dia. Toda chamada fica registrada.</small>

      <Dialog open={criando} onOpenChange={(v) => { if (!v) fechar() }} title={criada ? 'Chave criada' : 'Nova chave de API'}>
        <div className="hv-dialog-body">
          {criada && d ? <><ChaveCriada chave={criada} endereco={d.endereco} /><div className="ac-botoes"><Button onClick={fechar}>Já copiei</Button></div></>
            : <NovaChave aoCriar={(k) => { setCriada(k); void qc.invalidateQueries({ queryKey: chave }) }} />}
        </div>
      </Dialog>
      <Dialog open={!!revogar} onOpenChange={(v) => { if (!v) setRevogar(null) }} title="Revogar a chave?">
        {revogar && (
          <div className="api-criada hv-dialog-body">
            <p>A chave <strong>{revogar.nome}</strong> para de funcionar na hora, e o que estiver ligado a ela deixa de receber dados. Isso não tem volta: para religar, crie outra chave.</p>
            <div className="ac-botoes">
              <Button variant="secondary" onClick={() => setRevogar(null)}>Cancelar</Button>
              <Button onClick={() => rev.mutate(revogar.id)} loading={rev.isPending}>Revogar chave</Button>
            </div>
          </div>
        )}
      </Dialog>
    </section>
  )
}
