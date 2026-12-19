import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { Button } from '../design/components/Button'
import { Badge } from '../design/components/Badge'
import { Dialog } from '../design/components/Dialog'
import { Carregando } from '../design/components/Carregando'
import { ErrorState } from '../design/components/ErrorState'
import { useToast } from '../design/components/Toast'
import {
  NOME_GRUPO, cabeNoPlano, normalizarParametros, parametrosIniciais, resumoAjustes, simulacaoValida, textoLimite, validarParametros,
  type Automacao, type GaleriaAutomacoes, type Parametros, type Simulacao,
} from '../data/automacoes'

const dataFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' })
const dataHoraFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })

function useGaleria() {
  const api = useApi()
  const { perfil } = useSessao()
  return useQuery({ queryKey: ['automacoes', perfil?.escritorioId], queryFn: () => api.automacoes(), enabled: !!perfil })
}

/** Configurações › Automações prontas: receitas do HiAdv que nascem pausadas. Simular antes de ligar. */
export function AutomacoesProntas() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const q = useGaleria()
  const rodar = useMutation({
    mutationFn: () => api.rodarAutomacoes(true),
    onSuccess: (n) => { toast(n ? `${n} ${n === 1 ? 'tarefa criada' : 'tarefas criadas'}.` : 'Nada novo para fazer agora.'); qc.invalidateQueries({ queryKey: ['automacoes'] }); qc.invalidateQueries({ queryKey: ['tarefas'] }) },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  if (q.isLoading) return <Carregando painel texto="Carregando…" />
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />
  const g = q.data
  if (!g) return <div className="hv-panel-body"><p className="muted">As automações prontas aparecem aqui assim que a atualização do servidor for ativada.</p></div>
  const algumaLigada = g.itens.some((i) => i.ativo)
  return (
    <div className="hv-panel-body automacoes">
      <div className="automacoes-topo">
        <p className="muted num" data-testid="automacoes-limite">{textoLimite(g)}</p>
        {g.gestor && algumaLigada && <Button size="sm" variant="ghost" disabled={rodar.isPending} onClick={() => rodar.mutate()}>{rodar.isPending ? 'Rodando…' : 'Rodar agora'}</Button>}
      </div>
      <ul className="agentes">
        {g.itens.map((a) => <CartaoAutomacao key={a.modelo} a={a} g={g} />)}
      </ul>
    </div>
  )
}

function CartaoAutomacao({ a, g }: { a: Automacao; g: GaleriaAutomacoes }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const [aberto, setAberto] = useState(false)
  const pausar = useMutation({
    mutationFn: () => api.salvarAutomacao(a.modelo, false, a.parametros),
    onSuccess: () => { toast('Automação pausada.'); qc.invalidateQueries({ queryKey: ['automacoes'] }) },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const ajustes = a.campos.length ? resumoAjustes(a.campos, parametrosIniciais(a), g.equipe) : null
  return (
    <li className="agente" data-testid={`automacao-${a.modelo}`}>
      <div className="agente-topo">
        <div>
          <h3>{a.nome} <span className="agente-selo agente-selo-breve">{NOME_GRUPO[a.grupo] ?? a.grupo}</span></h3>
          <p className="muted">{a.quando}, o HiAdv {a.faz}.</p>
          {ajustes && <p className="agente-quando">{ajustes}</p>}
          {a.ativo && a.ligadaEm && <p className="agente-quando num">Ligada em {dataFmt.format(new Date(a.ligadaEm))}{a.criouTotal ? ` · ${a.criouTotal} ${a.criouTotal === 1 ? 'tarefa criada' : 'tarefas criadas'}` : ''}</p>}
          {a.ultimoErro && <p className="agente-falta">Não concluiu da última vez: {a.ultimoErro}</p>}
        </div>
        <span className="agente-acoes">
          <Badge tone={a.ativo ? 'success' : 'neutral'}>{a.ativo ? 'Ligada' : 'Pausada'}</Badge>
          {g.gestor && a.ativo && <Button size="sm" variant="ghost" disabled={pausar.isPending} onClick={() => pausar.mutate()}>Pausar</Button>}
          {g.gestor && <Button size="sm" variant={a.ativo ? 'ghost' : 'secondary'} onClick={() => setAberto(true)} aria-label={`${a.ativo ? 'Ajustar' : 'Simular e ligar'} ${a.nome}`}>{a.ativo ? 'Ajustar' : 'Simular e ligar'}</Button>}
        </span>
      </div>
      {aberto && <JanelaAutomacao a={a} g={g} aoFechar={() => setAberto(false)} />}
    </li>
  )
}

/** Ajustes → Simular (nada é gravado) → Ligar com confirmação. Mudou um ajuste, precisa simular de novo. */
function JanelaAutomacao({ a, g, aoFechar }: { a: Automacao; g: GaleriaAutomacoes; aoFechar: () => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const [p, setP] = useState<Parametros>(() => parametrosIniciais(a))
  const [sim, setSim] = useState<Simulacao | null>(null)
  const [simuladaEm, setSimuladaEm] = useState<{ em: string; p: Parametros } | null>(a.simuladaEm ? { em: a.simuladaEm, p: a.simuladaParametros ?? {} } : null)
  const [confirmo, setConfirmo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const ctx = { equipe: g.equipe.map((e) => e.email), etapas: g.etapas }
  const normal = normalizarParametros(a.campos, p)
  const podeLigar = !validarParametros(a.campos, p, ctx) && simulacaoValida({ simuladaEm: simuladaEm?.em ?? null, simuladaParametros: simuladaEm?.p ?? null }, normal)
  const cabe = cabeNoPlano(g, a.modelo)

  const simular = useMutation({
    mutationFn: () => api.simularAutomacao(a.modelo, normal),
    onSuccess: (s) => { setSim(s); setSimuladaEm({ em: new Date().toISOString(), p: s.parametros }); setConfirmo(false); qc.invalidateQueries({ queryKey: ['automacoes'] }) },
    onError: (e) => setErro((e as Error).message),
  })
  const ligar = useMutation({
    mutationFn: () => api.salvarAutomacao(a.modelo, true, normal, true),
    onSuccess: () => { toast(a.ativo ? 'Ajustes salvos.' : 'Automação ligada.'); qc.invalidateQueries({ queryKey: ['automacoes'] }); aoFechar() },
    onError: (e) => setErro((e as Error).message),
  })
  function mudar(campo: string, v: string) { setP({ ...p, [campo]: v }); setErro(null); setConfirmo(false) }
  function pedirSimulacao() {
    const v = validarParametros(a.campos, p, ctx)
    if (v) return setErro(v)
    setErro(null); simular.mutate()
  }

  return (
    <Dialog open onOpenChange={(v) => { if (!v) aoFechar() }} title={a.nome}>
      <div className="hv-dialog-body catalogo-pilha">
        <p className="muted">{a.quando}, o HiAdv {a.faz}. Nada é enviado ao cliente.</p>
        {a.campos.length > 0 && (
          <div className="ficha-campos">
            {a.campos.map((c) => {
              const id = `auto-${a.modelo}-${c.campo}`
              const v = String(p[c.campo] ?? c.padrao)
              return (
                <div className="hv-field" key={c.campo}>
                  <label htmlFor={id}>{c.rotulo}</label>
                  {c.tipo === 'numero' && <input id={id} className="hv-input num" inputMode="numeric" maxLength={3} value={v} onChange={(e) => mudar(c.campo, e.target.value.replace(/\D/g, ''))} />}
                  {c.tipo === 'numero' && <span className="hv-hint num">De {c.min} a {c.max}</span>}
                  {c.tipo === 'pessoa' && (
                    <select id={id} className="hv-input" value={v} onChange={(e) => mudar(c.campo, e.target.value)}>
                      <option value="gestor">O gestor</option>
                      <option value="responsavel">O responsável</option>
                      {g.equipe.map((m) => <option key={m.email} value={m.email}>{m.nome}</option>)}
                    </select>
                  )}
                  {c.tipo === 'etapa' && (
                    <select id={id} className="hv-input" value={v} onChange={(e) => mudar(c.campo, e.target.value)}>
                      {!g.etapas.includes(v) && <option value={v}>{v} (não existe nas suas áreas)</option>}
                      {g.etapas.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  )}
                </div>
              )
            })}
          </div>
        )}

        <div className="catalogo-linha">
          <Button variant={sim ? 'ghost' : 'primary'} disabled={simular.isPending} onClick={pedirSimulacao}>{simular.isPending ? 'Simulando…' : sim ? 'Simular de novo' : 'Simular'}</Button>
        </div>

        {sim && (
          <section className="automacao-simulacao" aria-live="polite" data-testid="automacao-simulacao">
            <p><b className="num">{sim.total}</b> {sim.total === 1 ? 'tarefa seria criada' : 'tarefas seriam criadas'} nos últimos 30 dias. Nada foi gravado.</p>
            {sim.total === 0 && <p className="muted">Nada para fazer neste período. Tudo em dia.</p>}
            {sim.itens.length > 0 && (
              <ul className="automacao-sim-lista">
                {sim.itens.map((i, n) => (
                  <li key={n}>
                    <span className="titulo">{i.titulo}{i.ja && <span className="muted"> · já existe</span>}</span>
                    <span className="muted">{i.detalhe}</span>
                    <span className="muted num">{[i.responsavel ? (g.equipe.find((e) => e.email === i.responsavel)?.nome ?? i.responsavel) : 'Sem responsável', i.prazo ? `prazo ${dataFmt.format(new Date(`${i.prazo}T12:00:00`))}` : null, i.quando ? dataHoraFmt.format(new Date(i.quando)) : null].filter(Boolean).join(' · ')}</span>
                  </li>
                ))}
              </ul>
            )}
            {sim.total > sim.itens.length && <p className="muted num">Mostrando {sim.itens.length} de {sim.total}.</p>}
          </section>
        )}

        {!cabe && !a.ativo && <p className="agente-falta">Seu plano permite {g.limite} automações ligadas. Pause uma para ligar esta.</p>}
        {podeLigar && cabe && (
          <label className="tipos-check">
            <input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} />{' '}
            {a.ativo ? 'Confirmo os novos ajustes.' : 'Confirmo: ligar agora. Vale para o que acontecer daqui em diante.'}
          </label>
        )}
        {!podeLigar && <p className="hv-hint">Simule com estes ajustes para liberar o “{a.ativo ? 'Salvar' : 'Ligar'}”.</p>}
        {erro && <p className="hv-error" role="alert">{erro}</p>}
        <div className="catalogo-linha">
          <Button disabled={!podeLigar || !confirmo || !cabe || ligar.isPending} onClick={() => ligar.mutate()}>{ligar.isPending ? 'Salvando…' : a.ativo ? 'Salvar ajustes' : 'Ligar'}</Button>
          <Button variant="ghost" onClick={aoFechar}>Cancelar</Button>
        </div>
      </div>
    </Dialog>
  )
}
