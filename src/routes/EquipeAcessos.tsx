import { RECURSO_CHAMADAS } from '../lib/recursos'
import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi } from '../lib/contexto'
import { usePermissoes } from '../lib/acessos'
import { Button } from '../design/components/Button'
import { Badge } from '../design/components/Badge'
import { Dialog } from '../design/components/Dialog'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { Carregando } from '../design/components/Carregando'
import { useToast } from '../design/components/Toast'
import {
  IDS_PRESET, MATRIZ_PADRAO, MODULOS, NOMES_ACAO, NOMES_ESCOPO, NOMES_PAPEL, PRESETS, alternarAcao, limitarMatriz, podeGerirEscritorio,
  presetDaMatriz, resumoSensivel, validarConvite, validarMudanca, type AjusteMembro, type ConviteMembro, type Escopo, type Matriz,
  type MembroAcesso, type PresetId,
} from '../data/permissoes'
import { NOMES_VER_COMO, definirPapelDemo, emDemo, papelDemo, type PapelDemo } from '../lib/verComo'
import { HorarioAcesso, useHorarioEscritorio } from './HorarioAcesso'
import { podeExcluirMembro, quemRecebe } from '../data/exclusao'
import './acessos.css'

type PapelEditavel = AjusteMembro['papel']
const PAPEIS_EDITAVEIS: PapelEditavel[] = ['master', 'colaborador', 'parceiro']
const DICA_PAPEL: Record<PapelEditavel, string> = {
  master: 'Acesso total a este escritório: equipe, financeiro, configurações e integrações.',
  colaborador: 'Vê só as áreas e funções liberadas abaixo.',
  parceiro: 'Acesso externo e mais restrito: só os próprios registros, sem excluir nem exportar, sem áreas do escritório.',
}

const dataHora = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }) : 'Ainda não entrou')

/** Escolha do preset com o aviso do que ele libera. */
function EscolhaPreset({ papel, valor, aoMudar }: { papel: PapelEditavel; valor: PresetId; aoMudar: (p: PresetId) => void }) {
  return (
    <fieldset className="ac-presets">
      <legend>Perfil de acesso</legend>
      {IDS_PRESET.map((id) => {
        const m = limitarMatriz(papel, PRESETS[id].matriz)
        return (
          <label key={id} className="ac-preset" data-marcado={valor === id || undefined}>
            <input type="radio" name="ac-preset" value={id} checked={valor === id} onChange={() => aoMudar(id)} />
            <span><strong>{PRESETS[id].nome}</strong><small>{PRESETS[id].resumo}</small>
              {id !== 'personalizado' && <small className="ac-sensivel" data-tem={/Libera/.test(resumoSensivel(m)) || undefined}>{resumoSensivel(m)}</small>}</span>
          </label>
        )
      })}
    </fieldset>
  )
}

/** Matriz módulo × ação, com interruptores e escopo. */
export function MatrizPermissoes({ papel, matriz, aoMudar }: { papel: PapelEditavel; matriz: Matriz; aoMudar: (m: Matriz) => void }) {
  const efetiva = limitarMatriz(papel, matriz)
  return (
    <div className="ac-matriz" role="group" aria-label="Permissões por módulo">
      {MODULOS.filter((m) => !m.soAdm && (RECURSO_CHAMADAS || m.id !== 'chamadas')).map((m) => {
        const bloqueado = papel === 'parceiro' && !m.parceiro
        const perm = efetiva[m.id]
        return (
          <div key={m.id} className="ac-linha" data-bloqueado={bloqueado || undefined} role="group" aria-label={m.nome}>
            <div className="ac-mod"><strong>{m.nome}{m.sensivel && <span className="ac-selo">sensível</span>}</strong><small>{bloqueado ? 'Não disponível para parceiro.' : m.dica}</small></div>
            <div className="ac-acoes">
              {m.acoes.map((a) => {
                const ligado = !!perm?.acoes.includes(a)
                const proibido = bloqueado || (papel === 'parceiro' && (a === 'excluir' || a === 'exportar'))
                return (
                  <label key={a} className="ac-chave">
                    <input type="checkbox" role="switch" checked={ligado} disabled={proibido} aria-label={`${NOMES_ACAO[a]} em ${m.nome}`}
                      onChange={(e) => aoMudar(alternarAcao(matriz, m.id, a, e.target.checked))} />
                    <span>{NOMES_ACAO[a]}</span>
                  </label>
                )
              })}
              {m.temEscopo && perm && (
                <label className="ac-escopo"><span className="sr-only">Escopo em {m.nome}</span>
                  <select className="hv-input" value={papel === 'parceiro' ? 'meus' : perm.escopo} disabled={papel === 'parceiro'} aria-label={`Escopo em ${m.nome}`}
                    onChange={(e) => aoMudar({ ...matriz, [m.id]: { ...perm, escopo: e.target.value as Escopo } })}>
                    {(['todos', 'meus'] as Escopo[]).map((x) => <option key={x} value={x}>{NOMES_ESCOPO[x]}</option>)}
                  </select>
                </label>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function EditarMembro({ membro, membros, escritorioId, aoFechar }: { membro: MembroAcesso; membros: MembroAcesso[]; escritorioId?: string; aoFechar: () => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { acesso } = usePermissoes()
  const [papel, setPapel] = useState<PapelEditavel>(membro.papel === 'code' ? 'master' : membro.papel)
  const [preset, setPreset] = useState<PresetId>(membro.preset)
  const [matriz, setMatriz] = useState<Matriz>(membro.permissoes)
  const [erro, setErro] = useState<string | null>(null)
  const horario = useHorarioEscritorio(escritorioId)
  const livreAntes = !!horario.data?.livres.includes(membro.email)
  const [livre, setLivre] = useState<boolean | null>(null)
  const livreAgora = livre ?? livreAntes
  const salvar = useMutation({
    mutationFn: async () => {
      await api.acessoSalvar(membro.email, { papel, preset: papel === 'master' ? 'personalizado' : presetDaMatriz(papel, matriz), permissoes: papel === 'master' ? {} : limitarMatriz(papel, matriz) }, escritorioId)
      if (horario.isSuccess && livreAgora !== livreAntes) await api.acessoLivreHorario(membro.email, livreAgora, escritorioId)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['acessos-equipe'] }); qc.invalidateQueries({ queryKey: ['minhas-permissoes'] }); qc.invalidateQueries({ queryKey: ['horario-escritorio'] })
      toast(`Acesso de ${membro.nome} salvo.`); aoFechar()
    },
    onError: (e) => setErro(e instanceof Error ? e.message : 'Não foi possível salvar.'),
  })
  function enviar(e: FormEvent) {
    e.preventDefault()
    const problema = acesso ? validarMudanca(membro, membros, acesso, { papel }) : 'Entre de novo.'
    if (problema) { setErro(problema); return }
    salvar.mutate()
  }
  const escolherPreset = (p: PresetId) => { setPreset(p); if (p !== 'personalizado') setMatriz(PRESETS[p].matriz) }
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()} title={`Acesso de ${membro.nome}`} variant="painel">
      <form className="ac-form" onSubmit={enviar}>
        <p className="muted">{membro.email}</p>
        <label className="ac-campo"><span>Papel</span>
          <select className="hv-input" value={papel} onChange={(e) => setPapel(e.target.value as PapelEditavel)}>
            {PAPEIS_EDITAVEIS.map((p) => <option key={p} value={p}>{NOMES_PAPEL[p]}</option>)}
          </select>
          <small className="muted">{DICA_PAPEL[papel]}</small>
        </label>
        {papel !== 'master' && <>
          <EscolhaPreset papel={papel} valor={presetDaMatriz(papel, matriz) === preset ? preset : 'personalizado'} aoMudar={escolherPreset} />
          <p className="ac-aviso" role="note">{resumoSensivel(limitarMatriz(papel, matriz))}</p>
          <MatrizPermissoes papel={papel} matriz={matriz} aoMudar={(m) => { setMatriz(m); setPreset(presetDaMatriz(papel, m)) }} />
          {horario.isSuccess && (
            <label className="ac-chave">
              <input type="checkbox" role="switch" checked={livreAgora} onChange={(e) => setLivre(e.target.checked)} />
              <span>Pode entrar fora do horário de acesso</span>
            </label>
          )}
        </>}
        {erro && <p className="ac-erro" role="alert">{erro}</p>}
        <div className="ac-botoes">
          <Button variant="secondary" onClick={aoFechar}>Cancelar</Button>
          <Button type="submit" loading={salvar.isPending}>Salvar acesso</Button>
        </div>
      </form>
    </Dialog>
  )
}

function Convidar({ membros, escritorioId, aoFechar }: { membros: MembroAcesso[]; escritorioId?: string; aoFechar: () => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const [c, setC] = useState<ConviteMembro>({ email: '', nome: '', papel: 'colaborador', preset: 'personalizado', permissoes: MATRIZ_PADRAO })
  const [erro, setErro] = useState<string | null>(null)
  const convidar = useMutation({
    mutationFn: () => api.acessoConvidar({ ...c, permissoes: c.papel === 'master' ? {} : limitarMatriz(c.papel, c.permissoes) }, escritorioId),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['acessos-equipe'] }); toast(`${c.nome.trim()} foi convidado(a). No primeiro acesso, entra com a senha mestra da equipe e cria a senha pessoal.`); aoFechar() },
    onError: (e) => setErro(e instanceof Error ? e.message : 'Não foi possível convidar.'),
  })
  function enviar(e: FormEvent) {
    e.preventDefault()
    const problema = validarConvite(c, membros)
    if (problema) { setErro(problema); return }
    convidar.mutate()
  }
  const matrizEfetiva = limitarMatriz(c.papel, c.permissoes)
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()} title="Convidar pessoa" variant="painel">
      <form className="ac-form" onSubmit={enviar}>
        <label className="ac-campo"><span>Nome</span><input className="hv-input" value={c.nome} onChange={(e) => setC({ ...c, nome: e.target.value })} autoComplete="off" /></label>
        <label className="ac-campo"><span>E-mail</span><input className="hv-input" type="email" inputMode="email" value={c.email} onChange={(e) => setC({ ...c, email: e.target.value })} autoComplete="off" /></label>
        <label className="ac-campo"><span>Papel</span>
          <select className="hv-input" value={c.papel} onChange={(e) => setC({ ...c, papel: e.target.value as PapelEditavel })}>
            {PAPEIS_EDITAVEIS.map((p) => <option key={p} value={p}>{NOMES_PAPEL[p]}</option>)}
          </select>
          <small className="muted">{DICA_PAPEL[c.papel]}</small>
        </label>
        {c.papel !== 'master' && <>
          <EscolhaPreset papel={c.papel} valor={c.preset} aoMudar={(p) => setC({ ...c, preset: p, permissoes: p === 'personalizado' ? MATRIZ_PADRAO : PRESETS[p].matriz })} />
          <p className="ac-aviso" role="note">{c.preset === 'personalizado' ? 'Começa só com Seu dia, as próprias tarefas e Conversas. ' : ''}{resumoSensivel(matrizEfetiva)}</p>
        </>}
        {erro && <p className="ac-erro" role="alert">{erro}</p>}
        <div className="ac-botoes">
          <Button variant="secondary" onClick={aoFechar}>Cancelar</Button>
          <Button type="submit" loading={convidar.isPending}>Convidar</Button>
        </div>
      </form>
    </Dialog>
  )
}

/** Excluir de vez quem já está desativado (hiadv85). As tarefas abertas passam para alguém antes. */
function ExcluirMembro({ membro, membros, escritorioId, aoFechar }: { membro: MembroAcesso; membros: MembroAcesso[]; escritorioId?: string; aoFechar: () => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const previa = useQuery({ queryKey: ['exclusao-previa', membro.email, escritorioId], queryFn: () => api.acessoExclusaoPrevia(membro.email, escritorioId) })
  const opcoes = quemRecebe(membros, membro.email)
  const [para, setPara] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const tarefas = previa.data?.tarefas ?? 0
  const excluir = useMutation({
    mutationFn: () => api.acessoExcluir(membro.email, tarefas > 0 ? para : null, escritorioId),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['acessos-equipe'] }); qc.invalidateQueries({ queryKey: ['equipe'] }); qc.invalidateQueries({ queryKey: ['tarefas'] })
      const quem = opcoes.find((o) => o.email === para)?.nome
      toast(r.tarefas > 0 && quem ? `${membro.nome} foi excluído(a). ${r.tarefas === 1 ? 'A tarefa aberta passou' : `As ${r.tarefas} tarefas abertas passaram`} para ${quem}.` : `${membro.nome} foi excluído(a).`)
      aoFechar()
    },
    onError: (e) => setErro(e instanceof Error ? e.message : 'Não foi possível excluir.'),
  })
  function enviar(e: FormEvent) {
    e.preventDefault()
    if (tarefas > 0 && !para) { setErro('Escolha quem vai receber as tarefas abertas.'); return }
    excluir.mutate()
  }
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()} title={`Excluir ${membro.nome}?`}>
      <form className="ac-form" onSubmit={enviar}>
        <p>O login de {membro.nome} é apagado e o e-mail fica livre para um convite novo. O nome continua nas tarefas, conversas e na auditoria, marcado como conta excluída, porque esse histórico é do escritório.</p>
        {previa.isLoading && <Carregando texto="Conferindo as tarefas abertas…" />}
        {previa.isSuccess && previa.data === null && <p className="ac-aviso" role="note">A exclusão ainda não foi ligada no servidor. Por enquanto, a pessoa fica só desativada.</p>}
        {tarefas > 0 && (
          <label className="ac-campo"><span>{tarefas === 1 ? 'Passar a tarefa aberta para' : `Passar as ${tarefas} tarefas abertas para`}</span>
            <select className="hv-input" value={para} onChange={(e) => { setPara(e.target.value); setErro(null) }}>
              <option value="">Escolha uma pessoa</option>
              {opcoes.map((o) => <option key={o.email} value={o.email}>{o.nome}</option>)}
            </select>
          </label>
        )}
        {erro && <p className="ac-erro" role="alert">{erro}</p>}
        <div className="ac-botoes">
          <Button variant="secondary" onClick={aoFechar}>Cancelar</Button>
          <Button type="submit" variant="danger" loading={excluir.isPending} disabled={previa.isLoading || previa.data === null}>Excluir</Button>
        </div>
      </form>
    </Dialog>
  )
}

export function VerComo() {
  const [atual, setAtual] = useState<PapelDemo>(papelDemo)
  return (
    <div className="ac-vercomo" role="group" aria-label="Ver como (demonstração)">
      <strong>Ver como</strong><small className="muted">Só na demonstração: troque o papel de teste para conferir o que cada pessoa vê.</small>
      <div className="ac-vercomo-op">
        {(Object.keys(NOMES_VER_COMO) as PapelDemo[]).map((p) => (
          <Button key={p} size="sm" variant={atual === p ? 'primary' : 'secondary'} aria-pressed={atual === p}
            onClick={() => { definirPapelDemo(p); setAtual(p); location.reload() }}>{NOMES_VER_COMO[p]}</Button>
        ))}
      </div>
    </div>
  )
}

/**
 * Equipe e acessos: o ADM gere a própria equipe; o fundador, a de qualquer escritório (escritorioId).
 * A trava de verdade é do servidor (hiadv_acesso_*): aqui só evitamos pedidos que ele vai recusar.
 */
export function EquipeAcessos({ escritorioId }: { escritorioId?: string }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { acesso } = usePermissoes()
  const alvo = escritorioId ?? acesso?.escritorioId ?? null
  const pode = podeGerirEscritorio(acesso, alvo)
  const q = useQuery({ queryKey: ['acessos-equipe', alvo], queryFn: () => api.acessosEquipe(escritorioId), enabled: pode })
  const horario = useHorarioEscritorio(escritorioId, pode)
  const [editando, setEditando] = useState<MembroAcesso | null>(null)
  const [convidando, setConvidando] = useState(false)
  const [desativar, setDesativar] = useState<MembroAcesso | null>(null)
  const [excluindo, setExcluindo] = useState<MembroAcesso | null>(null)
  const ativo = useMutation({
    mutationFn: ({ m, v }: { m: MembroAcesso; v: boolean }) => api.acessoAtivo(m.email, v, escritorioId),
    onSuccess: (_r, { m, v }) => {
      qc.invalidateQueries({ queryKey: ['acessos-equipe'] })
      if (v) toast(`${m.nome} voltou a ter acesso.`)
      else toast(`${m.nome} foi desativado(a). O histórico continua guardado.`, 'neutral', { rotulo: 'Desfazer', fazer: () => ativo.mutate({ m, v: true }) })
    },
    onError: (e) => toast(e instanceof Error ? e.message : 'Não foi possível concluir.', 'danger'),
  })

  if (!pode) return <div className="hv-panel-body"><Empty title="Só o ADM do escritório e os fundadores mexem na equipe e nos acessos." /></div>
  const membros = q.data ?? []
  const confirmarDesativar = () => {
    if (!desativar || !acesso) return
    const problema = validarMudanca(desativar, membros, acesso, { ativo: false })
    if (problema) { toast(problema, 'danger'); setDesativar(null); return }
    ativo.mutate({ m: desativar, v: false }); setDesativar(null)
  }

  return (
    <div className="hv-panel-body ac">
      {emDemo() && !escritorioId && <VerComo />}
      <div className="ac-topo">
        <p className="muted">Fundadores e ADM têm acesso total. A equipe vê só o que for liberado aqui; por padrão, nada sensível.</p>
        <Button onClick={() => setConvidando(true)}>Convidar pessoa</Button>
      </div>
      <HorarioAcesso escritorioId={escritorioId} />
      {q.isLoading && <Carregando texto="Carregando a equipe…" />}
      {q.isError && <ErrorState onRetry={() => q.refetch()} message="Não foi possível carregar a equipe." />}
      {q.isSuccess && membros.length === 0 && <Empty title="Ninguém na equipe ainda." />}
      {q.isSuccess && membros.length > 0 && (
        <ul className="ac-lista" aria-label="Membros da equipe">
          {membros.map((m) => {
            const travado = m.fundador && !acesso?.fundador
            return (
              <li key={m.email} className="ac-membro" data-inativo={!m.ativo || undefined}>
                <div className="ac-quem">
                  <strong>{m.nome}</strong>
                  <small>{m.email}</small>
                  <small className="muted">Último acesso: {dataHora(m.ultimoAcesso)}</small>
                </div>
                <div className="ac-selos">
                  <Badge tone={m.fundador ? 'info' : m.papel === 'master' ? 'success' : 'neutral'}>{m.fundador ? 'Fundador' : NOMES_PAPEL[m.papel]}</Badge>
                  {!m.fundador && m.papel !== 'master' && <Badge>{PRESETS[m.preset]?.nome ?? 'Personalizado'}</Badge>}
                  <Badge tone={m.ativo ? 'success' : 'warning'}>{m.ativo ? 'Ativo' : 'Desativado'}</Badge>
                  {horario.data?.expediente.ligado && m.papel !== 'master' && !m.fundador && horario.data.livres.includes(m.email) && <Badge tone="info">Fora do horário liberado</Badge>}
                </div>
                <div className="ac-botoes">
                  {travado ? <small className="muted">Gerido pela administração do HiAdv</small> : <>
                    <Button size="sm" variant="secondary" disabled={!m.ativo} onClick={() => setEditando(m)} aria-label={`Editar acesso de ${m.nome}`}>Editar acesso</Button>
                    {m.ativo
                      ? <Button size="sm" variant="ghost" onClick={() => setDesativar(m)} aria-label={`Desativar ${m.nome}`}>Desativar</Button>
                      : <Button size="sm" variant="ghost" loading={ativo.isPending} onClick={() => ativo.mutate({ m, v: true })} aria-label={`Reativar ${m.nome}`}>Reativar</Button>}
                    {podeExcluirMembro(m, acesso?.email) && <Button size="sm" variant="ghost" className="ac-excluir" onClick={() => setExcluindo(m)} aria-label={`Excluir ${m.nome}`}>Excluir</Button>}
                  </>}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {editando && <EditarMembro membro={editando} membros={membros} escritorioId={escritorioId} aoFechar={() => setEditando(null)} />}
      {excluindo && <ExcluirMembro membro={excluindo} membros={membros} escritorioId={escritorioId} aoFechar={() => setExcluindo(null)} />}
      {convidando && <Convidar membros={membros} escritorioId={escritorioId} aoFechar={() => setConvidando(false)} />}
      <Dialog open={!!desativar} onOpenChange={(v) => !v && setDesativar(null)} title={`Desativar ${desativar?.nome ?? ''}?`}>
        <div className="ac-form">
          <p>A pessoa deixa de entrar no HiAdv neste escritório. Nada é apagado: tarefas, conversas e o histórico continuam guardados, e dá para reativar quando quiser. Depois de desativada, aparece também o botão Excluir, para tirar a conta de vez.</p>
          <div className="ac-botoes">
            <Button variant="secondary" onClick={() => setDesativar(null)}>Cancelar</Button>
            <Button variant="danger" onClick={confirmarDesativar}>Desativar</Button>
          </div>
        </div>
      </Dialog>
    </div>
  )
}
