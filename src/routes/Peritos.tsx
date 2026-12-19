import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { Panel } from '../design/components/Panel'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { Carregando } from '../design/components/Carregando'
import { Button } from '../design/components/Button'
import { Dialog } from '../design/components/Dialog'
import { Filtros } from '../design/components/Padrao'
import { useToast } from '../design/components/Toast'
import { focarAoMontar } from '../lib/foco'
import { ESPECIALIDADES, crmTela, resumirPeritos, rotuloEspecialidade, validarPerito, varasDe, type Perito, type RascunhoPerito } from '../data/pericias'
import './pericia.css'

const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO']
const VAZIO: RascunhoPerito = { nome: '', crm: '', crmUf: 'SC', rqe: '', especialidades: [], atuacao: '', observacao: '' }
type Aba = 'cadastro' | 'painel'

/** Peritos do escritório (hiadv86): cadastro e painel com o histórico de cada um, por vara. */
export function Peritos() {
  const api = useApi()
  const { perfil } = useSessao()
  const eid = perfil?.escritorioId
  const busca = useSearch({ strict: false }) as { aba?: string }
  const navegar = useNavigate()
  const aba: Aba = busca.aba === 'painel' ? 'painel' : 'cadastro'
  const peritos = useQuery({ queryKey: ['peritos', eid], queryFn: () => api.peritos(), enabled: !!perfil })
  const linhas = useQuery({ queryKey: ['pericias-peritos', eid], queryFn: () => api.periciasDePeritos(), enabled: !!perfil && aba === 'painel' })
  const [editar, setEditar] = useState<RascunhoPerito | null>(null)
  const lista = peritos.data ?? []

  return (
    <div className="pagina pagina-larga">
      <div className="pagina-cabeca">
        <div>
          <h1>Peritos</h1>
          <p className="muted"><Link to="/agenda" className="hv-link">Agenda</Link>{peritos.data && <> · <span className="num">{lista.filter((p) => p.ativo).length}</span> {lista.filter((p) => p.ativo).length === 1 ? 'perito ativo' : 'peritos ativos'}</>}</p>
        </div>
        <div className="pagina-acoes">
          {peritos.data && <Button onClick={() => setEditar({ ...VAZIO })}>Novo perito</Button>}
        </div>
      </div>
      <Filtros rotulo="Peritos" valor={aba} aoMudar={(v) => navegar({ to: '/agenda/peritos', search: v === 'painel' ? { aba: 'painel' } : {} })}
        opcoes={[{ id: 'cadastro', rotulo: 'Cadastro' }, { id: 'painel', rotulo: 'Painel' }]} />
      <Panel>
        {peritos.isLoading && <Carregando painel texto="Carregando os peritos…" />}
        {peritos.isError && <ErrorState onRetry={() => peritos.refetch()} />}
        {peritos.isSuccess && peritos.data === null && <Empty title="O cadastro de peritos ainda não está ligado neste escritório.">Falta aplicar a atualização do banco (hiadv86). As perícias continuam na Agenda.</Empty>}
        {peritos.data && aba === 'cadastro' && <Cadastro lista={lista} aoEditar={(p) => setEditar(rascunhoDe(p))} aoNovo={() => setEditar({ ...VAZIO })} />}
        {peritos.data && aba === 'painel' && (linhas.isLoading ? <Carregando painel texto="Somando os laudos…" /> : linhas.isError ? <ErrorState onRetry={() => linhas.refetch()} /> : <Painel peritos={lista} linhas={linhas.data ?? []} />)}
      </Panel>
      <FormPerito r={editar} aoFechar={() => setEditar(null)} />
    </div>
  )
}

const rascunhoDe = (p: Perito): RascunhoPerito => ({ id: p.id, nome: p.nome, crm: p.crm ?? '', crmUf: p.crmUf ?? 'SC', rqe: p.rqe ?? '', especialidades: [...p.especialidades], atuacao: p.atuacao ?? '', observacao: p.observacao ?? '', ativo: p.ativo })

function Cadastro({ lista, aoEditar, aoNovo }: { lista: Perito[]; aoEditar: (p: Perito) => void; aoNovo: () => void }) {
  const [termo, setTermo] = useState('')
  const t = termo.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
  const vistos = lista.filter((p) => !t || [p.nome, p.crm, p.atuacao, ...p.especialidades.map(rotuloEspecialidade)].join(' ').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').includes(t))
  if (lista.length === 0) return <Empty title="Nenhum perito cadastrado." action={<Button onClick={aoNovo}>Cadastrar o primeiro</Button>}>Cadastre os peritos das varas onde o escritório atua. O histórico de cada um se monta sozinho com os laudos avaliados.</Empty>
  return (
    <>
      <div className="hv-barra">
        <label htmlFor="per-busca" className="sr-only">Buscar perito</label>
        <input id="per-busca" className="hv-input" type="search" placeholder="Nome, CRM, especialidade ou vara" value={termo} onChange={(e) => setTermo(e.target.value)} />
      </div>
      {vistos.length === 0 ? <Empty title="Nenhum perito encontrado.">Tente pelo nome, pelo CRM ou pela vara.</Empty> : (
        <ul className="per-cadastro">
          {vistos.map((p) => (
            <li key={p.id} data-inativo={p.ativo ? undefined : 'true'}>
              <div>
                <strong>{p.nome}</strong>{!p.ativo && <span className="hv-badge">Inativo</span>}
                <div className="muted">{[crmTela(p), p.rqe ? `RQE ${p.rqe}` : null].filter(Boolean).join(' · ') || 'Sem CRM'}</div>
                <div>{p.especialidades.map(rotuloEspecialidade).join(', ')}</div>
                {p.atuacao && <small className="muted">{p.atuacao}</small>}
              </div>
              <span className="muted num per-qtd">{p.pericias} {p.pericias === 1 ? 'perícia' : 'perícias'}</span>
              <Button variant="ghost" size="sm" onClick={() => aoEditar(p)}>Editar</Button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

const pct = (v: number | null) => (v === null ? '–' : `${v}%`)

function Painel({ peritos, linhas }: { peritos: Perito[]; linhas: Parameters<typeof resumirPeritos>[1] }) {
  const [vara, setVara] = useState('')
  const varas = useMemo(() => varasDe(linhas), [linhas])
  const resumo = useMemo(() => resumirPeritos(peritos, linhas, vara || null).filter((r) => r.pericias > 0), [peritos, linhas, vara])
  if (linhas.length === 0) return <Empty title="Ainda não há perícias com perito.">Informe o perito na janela da perícia, na Agenda. Os números aparecem aqui conforme os laudos são avaliados.</Empty>
  return (
    <>
      <div className="hv-barra per-barra-vara">
        <label htmlFor="per-vara-f" className="sr-only">Vara</label>
        <select id="per-vara-f" className="hv-input" value={vara} onChange={(e) => setVara(e.target.value)}>
          <option value="">Todas as varas</option>
          {varas.map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
      </div>
      <div className="tabela-caixa">
        <table className="tabela per-tabela" aria-label="Painel de peritos">
          <thead><tr>
            <th scope="col">Perito</th><th scope="col">Perícias</th><th scope="col">Laudos favoráveis</th>
            <th scope="col">Dias até o laudo</th><th scope="col">Qualidade</th><th scope="col">Impugnações acolhidas</th>
          </tr></thead>
          <tbody>
            {resumo.map((r) => (
              <tr key={r.perito.id}>
                <td data-rotulo="Perito"><strong>{r.perito.nome}</strong><div className="muted">{r.perito.especialidades.map(rotuloEspecialidade).join(', ')}</div></td>
                <td data-rotulo="Perícias" className="num">{r.pericias}<small className="muted">{r.laudos} {r.laudos === 1 ? 'laudo' : 'laudos'}</small></td>
                <td data-rotulo="Laudos favoráveis" className="num">{pct(r.taxaFavoravel)}{r.laudos > 0 && <small className="muted">{r.favoraveis} fav. · {r.parciais} parc. · {r.desfavoraveis} desf.</small>}</td>
                <td data-rotulo="Dias até o laudo" className="num">{r.diasMedios === null ? '–' : `${r.diasMedios} dias`}</td>
                <td data-rotulo="Qualidade" className="num" data-baixa={r.qualidade !== null && r.qualidade < 60 ? 'true' : undefined}>{pct(r.qualidade)}</td>
                <td data-rotulo="Impugnações acolhidas" className="num">{r.impugnadas ? `${r.acolhidas} de ${r.impugnadas}` : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hv-hint per-nota-painel">Só perícias deste escritório. Parcial conta meio na taxa. Qualidade é o total de "sim" nas avaliações dos laudos.</p>
    </>
  )
}

function FormPerito({ r: inicial, aoFechar }: { r: RascunhoPerito | null; aoFechar: () => void }) {
  return (
    <Dialog open={!!inicial} onOpenChange={(v) => !v && aoFechar()} title={inicial?.id ? 'Editar perito' : 'Novo perito'}>
      {inicial && <Formulario key={inicial.id ?? 'novo'} inicial={inicial} aoFechar={aoFechar} />}
    </Dialog>
  )
}

function Formulario({ inicial, aoFechar }: { inicial: RascunhoPerito; aoFechar: () => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const [r, setR] = useState(inicial)
  const [erro, setErro] = useState<string | null>(null)
  const salvar = useMutation({
    mutationFn: () => api.salvarPerito(r),
    onSuccess: () => { toast(inicial.id ? 'Perito salvo.' : 'Perito cadastrado.'); qc.invalidateQueries({ queryKey: ['peritos'] }); aoFechar() },
    onError: (e) => setErro((e as Error).message),
  })
  const marcar = (id: string, v: boolean) => setR({ ...r, especialidades: v ? [...r.especialidades, id] : r.especialidades.filter((x) => x !== id) })
  return (
    <form className="hv-dialog-body ficha-form" noValidate onSubmit={(e) => { e.preventDefault(); const m = validarPerito(r); if (m) return setErro(m); setErro(null); salvar.mutate() }}>
      <div className="hv-field"><label htmlFor="pf-nome">Nome</label><input id="pf-nome" className="hv-input" maxLength={160} value={r.nome} ref={focarAoMontar} onChange={(e) => setR({ ...r, nome: e.target.value })} /></div>
      <div className="per-crm-linha">
        <div className="hv-field"><label htmlFor="pf-crm">CRM</label><input id="pf-crm" className="hv-input num" inputMode="numeric" maxLength={10} value={r.crm} onChange={(e) => setR({ ...r, crm: e.target.value.replace(/\D/g, '') })} /></div>
        <div className="hv-field"><label htmlFor="pf-uf">UF</label><select id="pf-uf" className="hv-input" value={r.crmUf} onChange={(e) => setR({ ...r, crmUf: e.target.value })}>{UFS.map((u) => <option key={u}>{u}</option>)}</select></div>
        <div className="hv-field"><label htmlFor="pf-rqe">RQE</label><input id="pf-rqe" className="hv-input num" maxLength={40} value={r.rqe} onChange={(e) => setR({ ...r, rqe: e.target.value })} /></div>
      </div>
      <small className="hv-hint">Confira CRM e RQE no portal do CFM antes de salvar.</small>
      <fieldset className="per-esp">
        <legend>Especialidades</legend>
        <div className="per-esp-grade">
          {ESPECIALIDADES.map((e) => <label key={e.id} className="alternar hv-check"><input type="checkbox" checked={r.especialidades.includes(e.id)} onChange={(ev) => marcar(e.id, ev.target.checked)} /> {e.rotulo}</label>)}
        </div>
      </fieldset>
      <div className="hv-field"><label htmlFor="pf-onde">Onde atua</label><input id="pf-onde" className="hv-input" maxLength={300} value={r.atuacao} placeholder="Varas ou comarcas" onChange={(e) => setR({ ...r, atuacao: e.target.value })} /></div>
      <div className="hv-field"><label htmlFor="pf-obs">Observação</label><textarea id="pf-obs" className="hv-input textarea" rows={3} maxLength={1000} value={r.observacao} onChange={(e) => setR({ ...r, observacao: e.target.value })} /></div>
      {inicial.id && <label className="alternar hv-check"><input type="checkbox" checked={r.ativo !== false} onChange={(e) => setR({ ...r, ativo: e.target.checked })} /> Ativo (aparece para escolher na perícia)</label>}
      {erro && <p className="hv-error" role="alert">{erro}</p>}
      <div className="catalogo-linha">
        <Button type="submit" disabled={salvar.isPending}>{salvar.isPending ? 'Salvando…' : 'Salvar'}</Button>
        <Button variant="ghost" onClick={aoFechar}>Cancelar</Button>
      </div>
    </form>
  )
}
