import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import './linhaDoTempo.css'
import { useApi, useSessao } from '../lib/contexto'
import { Button } from '../design/components/Button'
import { Badge } from '../design/components/Badge'
import { Dialog } from '../design/components/Dialog'
import { CampoData } from '../design/components/CampoData'
import { useToast } from '../design/components/Toast'
import { diaSP } from '../data/seuDia'
import { nomeLimpo } from '../data/clientes'
import { nomeDe } from '../data/tarefas'
import {
  nomeDoPasso, ordenarPassos, prazosNoPassado, preverSequencia, ROTULO_PRIORIDADE, textoPrazoRelativo, validarSequencia,
  type EdicaoSequencia, type PassoSequencia, type Prioridade, type Sequencia, type TarefaPrevista,
} from '../data/sequencias'
import { useTiposTarefa } from './TipoTarefa'

const dataBR = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`
const TOM: Record<Prioridade, 'danger' | 'neutral' | 'info'> = { alta: 'danger', normal: 'neutral', baixa: 'info' }

/** Workflows (sequências de tarefas) do escritório (hiadv62). null = função ainda não ativada no servidor. */
export function useSequencias() {
  const api = useApi()
  const { perfil } = useSessao()
  return useQuery({ queryKey: ['tarefa-sequencias', perfil?.escritorioId], queryFn: () => api.tarefaSequencias(), enabled: !!perfil, staleTime: 5 * 60_000 })
}

function useEquipe() {
  const api = useApi()
  const { perfil } = useSessao()
  return useQuery({ queryKey: ['equipe', perfil?.escritorioId], queryFn: () => api.equipe(), enabled: !!perfil, staleTime: 10 * 60_000 })
}

const PASSO_VAZIO: PassoSequencia = { tipoId: null, titulo: '', dias: 0, prioridade: 'normal', responsavel: null, detalhe: null }

/** Configurações › Sequências de tarefas: modelos com várias tarefas, aplicados de uma vez na ficha do caso. */
export function SequenciasDeTarefas() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const q = useSequencias()
  const tipos = useTiposTarefa().data ?? []
  const pessoas = useEquipe().data ?? []
  const [edicao, setEdicao] = useState<EdicaoSequencia | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const salvar = useMutation({
    mutationFn: (s: EdicaoSequencia) => api.salvarSequencia(s),
    onSuccess: (_x, s) => { qc.invalidateQueries({ queryKey: ['tarefa-sequencias'] }); toast(s.id ? 'Workflow salvo.' : 'Workflow criado.'); setEdicao(null) },
    onError: (e) => setErro((e as Error).message),
  })
  const alternar = useMutation({
    mutationFn: (s: Sequencia) => api.salvarSequencia({ id: s.id, nome: s.nome, referencia: s.referencia, passos: s.passos, ativo: !s.ativo }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tarefa-sequencias'] }),
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const lista = q.data

  if (q.isLoading) return <div className="hv-panel-body"><p className="muted" role="status">Carregando os workflows…</p></div>
  if (lista === null) return <div className="hv-panel-body"><p className="muted">Os workflows aparecem aqui assim que a atualização do servidor for ativada.</p></div>

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (!edicao) return
    const s = { ...edicao, passos: ordenarPassos(edicao.passos) }
    const v = validarSequencia(s, lista ?? [])
    if (v) return setErro(v)
    salvar.mutate(s)
  }
  const editar = (s: Sequencia | null) => { setErro(null); setEdicao(s ? { id: s.id, nome: s.nome, referencia: s.referencia, passos: s.passos.map((p) => ({ ...p })), ativo: s.ativo } : { nome: '', referencia: 'Início', passos: [{ ...PASSO_VAZIO }] }) }
  const mudarPasso = (i: number, p: Partial<PassoSequencia>) => { if (!edicao) return; setEdicao({ ...edicao, passos: edicao.passos.map((x, j) => j === i ? { ...x, ...p } : x) }); setErro(null) }

  return (
    <div className="hv-panel-body tipos-tarefa">
      <p className="muted">Na ficha do caso, “Aplicar workflow” cria todas as tarefas de uma vez, com a data contada a partir da referência (ex.: 10 dias antes da perícia).</p>
      <ul className="tipos-lista">
        {(lista ?? []).map((s) => (
          <li key={s.id} data-inativo={!s.ativo || undefined}>
            <span className="tipos-nome">{s.nome}{!s.ativo && <span className="muted"> (desativada)</span>}</span>
            <span className="muted">{s.passos.length} {s.passos.length === 1 ? 'tarefa' : 'tarefas'} · a partir de: {s.referencia.toLowerCase()}</span>
            <span className="tipos-acoes">
              <Button size="sm" variant="ghost" onClick={() => editar(s)} aria-label={`Editar ${s.nome}`}>Editar</Button>
              <Button size="sm" variant="ghost" disabled={alternar.isPending} onClick={() => alternar.mutate(s)}>{s.ativo ? 'Desativar' : 'Reativar'}</Button>
            </span>
          </li>
        ))}
      </ul>
      {edicao ? (
        <form className="catalogo-pilha tipos-form" onSubmit={enviar} noValidate aria-label="Editar workflow">
          <div className="ficha-campos">
            <div className="hv-field">
              <label htmlFor="sq-nome">Nome do workflow</label>
              <input id="sq-nome" className="hv-input" maxLength={60} value={edicao.nome} onChange={(e) => { setEdicao({ ...edicao, nome: e.target.value }); setErro(null) }} />
            </div>
            <div className="hv-field">
              <label htmlFor="sq-ref">Contar a partir de</label>
              <input id="sq-ref" className="hv-input" maxLength={40} placeholder="Data da perícia" value={edicao.referencia} onChange={(e) => { setEdicao({ ...edicao, referencia: e.target.value }); setErro(null) }} />
            </div>
          </div>
          <ol className="seq-passos">
            {edicao.passos.map((p, i) => {
              const quando = p.dias === 0 ? 'no' : p.dias < 0 ? 'antes' : 'depois'
              return (
                <li key={i} className="seq-passo">
                  <div className="ficha-campos">
                    <div className="hv-field">
                      <label htmlFor={`sq-tipo-${i}`}>Tipo</label>
                      <select id={`sq-tipo-${i}`} className="hv-input" value={p.tipoId ?? ''} onChange={(e) => mudarPasso(i, { tipoId: e.target.value || null })}>
                        <option value="">Sem tipo</option>
                        {tipos.filter((t) => t.ativo || t.id === p.tipoId).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                      </select>
                    </div>
                    <div className="hv-field">
                      <label htmlFor={`sq-tit-${i}`}>O que fazer</label>
                      <input id={`sq-tit-${i}`} className="hv-input" maxLength={120} placeholder={p.tipoId ? tipos.find((t) => t.id === p.tipoId)?.nome : 'Escreva a tarefa'} value={p.titulo ?? ''} onChange={(e) => mudarPasso(i, { titulo: e.target.value })} />
                    </div>
                  </div>
                  <div className="seq-linha">
                    <div className="hv-field">
                      <label htmlFor={`sq-dias-${i}`}>Prazo (dias)</label>
                      <input id={`sq-dias-${i}`} className="hv-input num" inputMode="numeric" maxLength={3} disabled={quando === 'no'} value={quando === 'no' ? '' : String(Math.abs(p.dias))}
                        onChange={(e) => { const n = Math.min(365, Number(e.target.value.replace(/\D/g, '') || 0)); mudarPasso(i, { dias: quando === 'antes' ? -n : n }) }} />
                    </div>
                    <div className="hv-field">
                      <label htmlFor={`sq-quando-${i}`}>Quando</label>
                      <select id={`sq-quando-${i}`} className="hv-input" value={quando} onChange={(e) => {
                        const n = Math.abs(p.dias) || 1
                        mudarPasso(i, { dias: e.target.value === 'no' ? 0 : e.target.value === 'antes' ? -n : n })
                      }}>
                        <option value="antes">antes</option>
                        <option value="no">no dia</option>
                        <option value="depois">depois</option>
                      </select>
                    </div>
                    <div className="hv-field">
                      <label htmlFor={`sq-pri-${i}`}>Prioridade</label>
                      <select id={`sq-pri-${i}`} className="hv-input" value={p.prioridade} onChange={(e) => mudarPasso(i, { prioridade: e.target.value as Prioridade })}>
                        {(['alta', 'normal', 'baixa'] as const).map((x) => <option key={x} value={x}>{ROTULO_PRIORIDADE[x]}</option>)}
                      </select>
                    </div>
                    <div className="hv-field">
                      <label htmlFor={`sq-resp-${i}`}>Responsável</label>
                      <select id={`sq-resp-${i}`} className="hv-input" value={p.responsavel ?? ''} onChange={(e) => mudarPasso(i, { responsavel: e.target.value || null })}>
                        <option value="">Quem aplicar</option>
                        {pessoas.map((x) => <option key={x.email} value={x.email}>{x.nome}</option>)}
                      </select>
                    </div>
                  </div>
                  <Button size="sm" variant="ghost" disabled={edicao.passos.length === 1} onClick={() => setEdicao({ ...edicao, passos: edicao.passos.filter((_x, j) => j !== i) })} aria-label={`Tirar a tarefa ${i + 1}`}>Tirar</Button>
                </li>
              )
            })}
          </ol>
          <Button size="sm" variant="secondary" disabled={edicao.passos.length >= 30} onClick={() => setEdicao({ ...edicao, passos: [...edicao.passos, { ...PASSO_VAZIO }] })}>Mais uma tarefa</Button>
          {erro && <p className="hv-error" role="alert">{erro}</p>}
          <div className="catalogo-linha">
            <Button type="submit" disabled={salvar.isPending}>{salvar.isPending ? 'Salvando…' : edicao.id ? 'Salvar workflow' : 'Criar workflow'}</Button>
            <Button variant="ghost" onClick={() => setEdicao(null)}>Cancelar</Button>
          </div>
        </form>
      ) : <Button variant="secondary" onClick={() => editar(null)}>Novo workflow</Button>}
    </div>
  )
}

/**
 * Ficha do caso › Aplicar workflow: escolher o modelo, a data de referência e conferir a prévia.
 * Nada é criado antes do "Criar tarefas". Cada tarefa pode ser desmarcada, mudar de data ou de responsável.
 */
export function AplicarSequencia({ aberta, aoFechar, casoId, cliente }: { aberta: boolean; aoFechar: () => void; casoId: string; cliente: string }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const seqs = useSequencias()
  const tipos = useTiposTarefa().data ?? []
  const pessoas = useEquipe().data ?? []
  const [escolhida, setEscolhida] = useState<Sequencia | null>(null)
  const [base, setBase] = useState(diaSP(new Date()))
  const [previa, setPrevia] = useState<TarefaPrevista[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const eu = perfil?.email ?? ''

  function fechar() { setEscolhida(null); setPrevia(null); setErro(null); setBase(diaSP(new Date())); aoFechar() }
  function montar(s: Sequencia, b: string) { setPrevia(preverSequencia(s, b, tipos, nomeLimpo(cliente), eu)); setErro(null) }

  const criar = useMutation({
    mutationFn: () => api.aplicarSequencia(casoId, escolhida!.id, base, previa!),
    onSuccess: (r) => {
      for (const k of ['linha', 'tarefas', 'seu-dia', 'atencao', 'cliente', 'ficha']) qc.invalidateQueries({ queryKey: [k] })
      toast(r.criadas === 0 ? 'Essas tarefas já existiam neste caso.' : `${r.criadas} ${r.criadas === 1 ? 'tarefa criada' : 'tarefas criadas'} neste caso.${r.repetidas ? ` ${r.repetidas} já existia${r.repetidas === 1 ? '' : 'm'}.` : ''}`)
      fechar()
    },
    onError: (e) => setErro((e as Error).message),
  })

  const ativas = (seqs.data ?? []).filter((s) => s.ativo)
  const marcadas = previa?.filter((t) => t.incluir).length ?? 0
  const passadas = previa ? prazosNoPassado(previa) : 0
  const mudar = (n: number, p: Partial<TarefaPrevista>) => setPrevia((l) => l?.map((t) => t.n === n ? { ...t, ...p } : t) ?? null)

  return (
    <Dialog open={aberta} onOpenChange={(v) => !v && fechar()} title={escolhida ? `Workflow: ${escolhida.nome}` : 'Aplicar workflow'}>
      <div className="hv-dialog-body catalogo-pilha">
        {seqs.isLoading && <p className="muted" role="status">Carregando os workflows…</p>}
        {seqs.data === null && <p className="muted">Os workflows aparecem aqui assim que a atualização do servidor for ativada.</p>}
        {!escolhida && seqs.data && (ativas.length === 0 ? <p className="muted">Nenhum workflow ativo. Crie um em Configurações › Rotina da equipe.</p> : (
          <ul className="seq-escolha" aria-label="Workflows">
            {ativas.map((s) => (
              <li key={s.id}>
                <button type="button" className="seq-opcao" onClick={() => { setEscolhida(s); montar(s, base) }}>
                  <span className="tipos-nome">{s.nome}</span>
                  <span className="muted">{s.passos.map((p) => nomeDoPasso(p, tipos)).slice(0, 3).join(', ')}{s.passos.length > 3 ? ` e mais ${s.passos.length - 3}` : ''}</span>
                </button>
              </li>
            ))}
          </ul>
        ))}
        {escolhida && previa && (
          <>
            <div className="hv-field">
              <label htmlFor="seq-base">{escolhida.referencia}</label>
              <CampoData id="seq-base" valor={base} aoMudar={(v) => { setBase(v); if (/^\d{4}-\d{2}-\d{2}$/.test(v)) montar(escolhida, v) }} />
            </div>
            <ul className="seq-previa" aria-label="Tarefas que serão criadas">
              {previa.map((t) => (
                <li key={t.n} data-fora={!t.incluir || undefined}>
                  <label className="seq-previa-nome">
                    <input type="checkbox" checked={t.incluir} onChange={(e) => mudar(t.n, { incluir: e.target.checked })} />
                    <span>{t.titulo}</span>
                  </label>
                  <span className="seq-previa-meta">
                    <Badge tone={TOM[t.prioridade]}>{ROTULO_PRIORIDADE[t.prioridade]}</Badge>
                    <span className="muted">{textoPrazoRelativo(t.dias, escolhida.referencia)}</span>
                  </span>
                  {t.incluir && (
                    <div className="seq-linha">
                      <div className="hv-field">
                        <label htmlFor={`seq-prazo-${t.n}`}>Prazo</label>
                        <CampoData id={`seq-prazo-${t.n}`} valor={t.prazo} aoMudar={(v) => mudar(t.n, { prazo: v })} />
                      </div>
                      <div className="hv-field">
                        <label htmlFor={`seq-resp-${t.n}`}>Responsável</label>
                        <select id={`seq-resp-${t.n}`} className="hv-input" value={t.responsavel} onChange={(e) => mudar(t.n, { responsavel: e.target.value })}>
                          {!pessoas.some((p) => p.email === t.responsavel) && <option value={t.responsavel}>{nomeDe(t.responsavel || null, pessoas)}</option>}
                          {pessoas.map((p) => <option key={p.email} value={p.email}>{p.nome}</option>)}
                        </select>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {passadas > 0 && <p className="hv-hint" role="status">{passadas === 1 ? 'Uma data já passou' : `${passadas} datas já passaram`}: confira antes de criar ({previa.filter((t) => t.incluir && t.prazo < diaSP(new Date())).map((t) => dataBR(t.prazo)).join(', ')}).</p>}
            {erro && <p className="hv-error" role="alert">{erro}</p>}
            <div className="catalogo-linha">
              <Button disabled={criar.isPending || marcadas === 0 || previa.some((t) => t.incluir && !/^\d{4}-\d{2}-\d{2}$/.test(t.prazo))} onClick={() => criar.mutate()}>
                {criar.isPending ? 'Criando…' : `Criar ${marcadas} ${marcadas === 1 ? 'tarefa' : 'tarefas'}`}
              </Button>
              <Button variant="ghost" onClick={() => { setEscolhida(null); setPrevia(null) }}>Outro workflow</Button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  )
}
