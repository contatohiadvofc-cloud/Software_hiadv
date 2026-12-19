import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { Button } from '../design/components/Button'
import { Badge } from '../design/components/Badge'
import { Dialog } from '../design/components/Dialog'
import { Carregando } from '../design/components/Carregando'
import { ErrorState } from '../design/components/ErrorState'
import { useToast } from '../design/components/Toast'
import { interpretarTexto } from '../data/motorTexto'
import {
  ACOES, CAMPOS_FIXOS, ETAPAS_FUNIL, GATILHOS, INSS_TIPOS, OPERADORES, VARIAVEIS,
  acaoVazia, avisosDaRegra, camposDa, etapasDa, frase, gatilhoDe, podeLigar, regraVazia, validarRegra,
  type Acao, type Condicao, type Gatilho, type PainelMotor, type Regra, type RegraSalva, type SimulacaoMotor, type TipoAcao, type TipoGatilho,
} from '../data/motor'

const dataHoraFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })
const NOME_SITUACAO: Record<string, { texto: string; tom: 'success' | 'neutral' | 'warning' | 'danger' }> = {
  feito: { texto: 'Feito', tom: 'success' }, pulou: { texto: 'Pulou', tom: 'neutral' }, esperando: { texto: 'Esperando', tom: 'warning' },
  rodando: { texto: 'Rodando', tom: 'neutral' }, erro: { texto: 'Não concluiu', tom: 'danger' },
}

function usePainel() {
  const api = useApi()
  const { perfil } = useSessao()
  return useQuery({ queryKey: ['motor', perfil?.escritorioId], queryFn: () => api.motor(), enabled: !!perfil })
}

/** Configurações › Automações: regras "Quando, Se, Então" do próprio escritório. Nascem pausadas; simular antes de ligar. */
export function MotorAutomacoes() {
  const q = usePainel()
  const [editando, setEditando] = useState<Regra | null>(null)
  const [faltou, setFaltou] = useState<string[] | null>(null)
  const [pedido, setPedido] = useState('')
  const [ligando, setLigando] = useState<string | null>(null)
  if (q.isLoading) return <Carregando painel texto="Carregando…" />
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />
  const p = q.data
  if (!p) return <div className="hv-panel-body"><p className="muted">As automações aparecem aqui assim que a atualização do servidor for ativada.</p></div>
  const regraLigando = p.regras.find((r) => r.id === ligando) ?? null
  return (
    <div className="hv-panel-body automacoes">
      <div className="automacoes-topo">
        <p className="muted num" data-testid="motor-total">{p.regras.length ? `${p.regras.filter((r) => r.ativo).length} de ${p.regras.length} ligadas, sem limite` : 'Nenhuma automação ainda.'}</p>
        {p.gestor && <Button size="sm" onClick={() => { setFaltou(null); setEditando(regraVazia()) }}>Nova automação</Button>}
      </div>
      {p.gestor && (
        <form className="motor-escrever" onSubmit={(e) => {
          e.preventDefault()
          if (pedido.trim().length < 8) return
          const x = interpretarTexto(pedido, p)
          setFaltou(x.faltou); setEditando(x.regra)
        }}>
          <label htmlFor="motor-pedido">Escreva o que você quer</label>
          <textarea id="motor-pedido" className="hv-input" rows={2} maxLength={500} value={pedido} onChange={(e) => setPedido(e.target.value)}
            placeholder="Ex.: Quando a perícia for marcada, quero que o caso vá para Perícia marcada e crie a tarefa “Avisar o cliente”" />
          <Button size="sm" type="submit" variant="secondary" disabled={pedido.trim().length < 8}>Montar automação</Button>
        </form>
      )}
      {p.regras.length > 0 && <ul className="agentes">{p.regras.map((r) => <CartaoRegra key={r.id} r={r} p={p} aoEditar={() => { setFaltou(null); setEditando(structuredClone(r)) }} aoLigar={() => setLigando(r.id)} />)}</ul>}
      {editando && <Editor inicial={editando} faltou={faltou} p={p} aoFechar={() => { setEditando(null); setFaltou(null) }} aoSalvar={(id) => { setEditando(null); setFaltou(null); setPedido(''); setLigando(id) }} />}
      {regraLigando && <JanelaLigar r={regraLigando} p={p} aoFechar={() => setLigando(null)} />}
    </div>
  )
}

function CartaoRegra({ r, p, aoEditar, aoLigar }: { r: RegraSalva; p: PainelMotor; aoEditar: () => void; aoLigar: () => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const [historico, setHistorico] = useState(false)
  const pausar = useMutation({
    mutationFn: () => api.ligarRegra(r.id, false),
    onSuccess: () => { toast('Automação pausada.'); qc.invalidateQueries({ queryKey: ['motor'] }) },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const apagar = useMutation({
    mutationFn: () => api.apagarRegra(r.id),
    onSuccess: () => { toast('Automação apagada.'); qc.invalidateQueries({ queryKey: ['motor'] }) },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  return (
    <li className="agente" data-testid={`regra-${r.id}`}>
      <div className="agente-topo">
        <div>
          <h3>{r.nome}{r.area && <span className="agente-selo agente-selo-breve">{r.area}</span>}</h3>
          <p className="muted">{frase(r, p)}</p>
          {r.ativo && r.ligadaEm && <p className="agente-quando num">Ligada em {dataHoraFmt.format(new Date(r.ligadaEm))}{r.execucoesTotal ? ` · rodou ${r.execucoesTotal} ${r.execucoesTotal === 1 ? 'vez' : 'vezes'}` : ''}</p>}
          {r.ultimoErro && <p className="agente-falta">Não concluiu da última vez: {r.ultimoErro}</p>}
        </div>
        <span className="agente-acoes">
          <Badge tone={r.ativo ? 'success' : 'neutral'}>{r.ativo ? 'Ligada' : 'Pausada'}</Badge>
          {p.gestor && r.ativo && <Button size="sm" variant="ghost" disabled={pausar.isPending} onClick={() => pausar.mutate()}>Pausar</Button>}
          {p.gestor && !r.ativo && <Button size="sm" variant="secondary" onClick={aoLigar} aria-label={`Simular e ligar ${r.nome}`}>Simular e ligar</Button>}
          {p.gestor && <Button size="sm" variant="ghost" onClick={aoEditar} aria-label={`Editar ${r.nome}`}>Editar</Button>}
          <Button size="sm" variant="ghost" onClick={() => setHistorico(true)} aria-label={`O que ${r.nome} fez`}>O que fez</Button>
          {p.gestor && !r.ativo && <Button size="sm" variant="ghost" disabled={apagar.isPending} onClick={() => apagar.mutate()} aria-label={`Apagar ${r.nome}`}>Apagar</Button>}
        </span>
      </div>
      {historico && <Historico r={r} aoFechar={() => setHistorico(false)} />}
    </li>
  )
}

/** Monta a regra por menus: Quando → Se → Então. A frase embaixo mostra como o HiAdv vai ler. */
function Editor({ inicial, faltou, p, aoFechar, aoSalvar }: { inicial: Regra; faltou?: string[] | null; p: PainelMotor; aoFechar: () => void; aoSalvar: (id: string) => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const [r, setR] = useState<Regra>(inicial)
  const [erro, setErro] = useState<string | null>(null)
  const set = (m: Partial<Regra>) => { setR({ ...r, ...m }); setErro(null) }
  const salvar = useMutation({
    mutationFn: () => api.salvarRegra(r),
    onSuccess: (x) => {
      qc.invalidateQueries({ queryKey: ['motor'] })
      toast(x.pausou ? 'Salva e pausada: simule e ligue de novo.' : 'Automação salva. Simule para ligar.')
      aoSalvar(x.id)
    },
    onError: (e) => setErro((e as Error).message),
  })
  function pedirSalvar() {
    const v = validarRegra(r, p)
    if (v) return setErro(v)
    salvar.mutate()
  }
  const etapas = etapasDa(p, r.area)
  const campos = camposDa(p, r.area)
  const avisos = avisosDaRegra(r)

  return (
    <Dialog open onOpenChange={(v) => { if (!v) aoFechar() }} title={r.id ? 'Editar automação' : 'Nova automação'}>
      <div className="hv-dialog-body catalogo-pilha motor-editor">
        {faltou && (
          <div className="motor-montada" role="status" data-testid="motor-montada">
            <p>Montei a partir do seu texto com as opções do escritório. Confira antes de salvar.</p>
            {faltou.length > 0 && <p className="agente-falta">Não achei: {faltou.join('; ')}. Escolha abaixo.</p>}
          </div>
        )}
        <div className="ficha-campos">
          <div className="hv-field">
            <label htmlFor="motor-nome">Nome</label>
            <input id="motor-nome" className="hv-input" maxLength={80} value={r.nome} onChange={(e) => set({ nome: e.target.value })} placeholder="Ex.: Pedir documentos" />
          </div>
          <div className="hv-field">
            <label htmlFor="motor-area">Vale para</label>
            <select id="motor-area" className="hv-input" value={r.area ?? ''} onChange={(e) => set({ area: e.target.value || null })}>
              <option value="">Todas as áreas</option>
              {p.areas.map((a) => <option key={a.area} value={a.area}>{a.area}</option>)}
            </select>
          </div>
        </div>

        <section className="motor-bloco" aria-label="Quando">
          <h4>Quando</h4>
          <EditorGatilho g={r.gatilho} p={p} etapas={etapas} campos={campos} aoMudar={(g) => set({ gatilho: g })} />
        </section>

        <section className="motor-bloco" aria-label="Se">
          <h4>Se <span className="muted">(opcional)</span></h4>
          {r.condicoes.itens.length > 1 && (
            <select className="hv-input motor-modo" aria-label="Como juntar as condições" value={r.condicoes.modo} onChange={(e) => set({ condicoes: { ...r.condicoes, modo: e.target.value as 'todas' | 'qualquer' } })}>
              <option value="todas">Todas estas valem</option>
              <option value="qualquer">Qualquer uma vale</option>
            </select>
          )}
          {r.condicoes.itens.map((c, i) => (
            <LinhaCondicao key={i} c={c} n={i + 1} campos={campos} etapas={etapas}
              aoMudar={(x) => set({ condicoes: { ...r.condicoes, itens: r.condicoes.itens.map((y, j) => (j === i ? x : y)) } })}
              aoTirar={() => set({ condicoes: { ...r.condicoes, itens: r.condicoes.itens.filter((_, j) => j !== i) } })} />
          ))}
          {r.condicoes.itens.length < 10 && <Button size="sm" variant="ghost" onClick={() => set({ condicoes: { ...r.condicoes, itens: [...r.condicoes.itens, { campo: 'caso.produto', op: 'igual', valor: '' }] } })}>Adicionar condição</Button>}
        </section>

        <section className="motor-bloco" aria-label="Então">
          <h4>Então</h4>
          <ol className="motor-acoes">
            {r.acoes.map((a, i) => (
              <LinhaAcao key={i} a={a} n={i + 1} total={r.acoes.length} p={p} etapas={etapas} campos={campos}
                aoMudar={(x) => set({ acoes: r.acoes.map((y, j) => (j === i ? x : y)) })}
                aoTirar={() => set({ acoes: r.acoes.filter((_, j) => j !== i) })}
                aoMover={(d) => { const v = [...r.acoes]; const [x] = v.splice(i, 1); v.splice(i + d, 0, x); set({ acoes: v }) }} />
            ))}
          </ol>
          {r.acoes.length < 12 && (
            <select className="hv-input motor-nova-acao" aria-label="Adicionar ação" value="" onChange={(e) => { if (e.target.value) set({ acoes: [...r.acoes, acaoVazia(e.target.value as TipoAcao)] }) }}>
              <option value="">Adicionar ação…</option>
              {ACOES.map((a) => <option key={a.tipo} value={a.tipo}>{a.rotulo}</option>)}
            </select>
          )}
          <p className="hv-hint">Nos textos: {VARIAVEIS.join(' ')}</p>
        </section>

        <p className="motor-frase" data-testid="motor-frase">{frase(r, p)}</p>
        {avisos.map((a) => <p key={a} className="hv-hint">{a}</p>)}
        {erro && <p className="hv-error" role="alert">{erro}</p>}
        <div className="catalogo-linha">
          <Button disabled={salvar.isPending} onClick={pedirSalvar}>{salvar.isPending ? 'Salvando…' : 'Salvar'}</Button>
          <Button variant="ghost" onClick={aoFechar}>Cancelar</Button>
        </div>
      </div>
    </Dialog>
  )
}

function EditorGatilho({ g, p, etapas, campos, aoMudar }: { g: Gatilho; p: PainelMotor; etapas: string[]; campos: { chave: string; rotulo: string }[]; aoMudar: (g: Gatilho) => void }) {
  const cat = gatilhoDe(g.tipo)
  const grupos = [...new Set(GATILHOS.map((x) => x.grupo))]
  const aj = (k: string, v: string | number) => aoMudar({ ...g, [k]: v })
  return (
    <div className="ficha-campos">
      <div className="hv-field">
        <label htmlFor="motor-gatilho">Acontece</label>
        <select id="motor-gatilho" className="hv-input" value={g.tipo} onChange={(e) => {
          const t = e.target.value as TipoGatilho
          const novo = gatilhoDe(t)
          aoMudar({ tipo: t, ...(novo.ajustes.includes('dias') ? { dias: t === 'caso_parado' ? 15 : 2 } : {}), ...(t === 'compromisso_perto' ? { qual: 'pericia' } : {}) })
        }}>
          {grupos.map((gr) => <optgroup key={gr} label={gr}>{GATILHOS.filter((x) => x.grupo === gr).map((x) => <option key={x.tipo} value={x.tipo}>{x.rotulo.charAt(0).toUpperCase() + x.rotulo.slice(1)}</option>)}</optgroup>)}
        </select>
      </div>
      {cat.ajustes.includes('para') && g.tipo === 'caso_etapa' && <Escolha id="motor-g-para" rotulo="Entrou em" valor={String(g.para ?? '')} vazio="Qualquer etapa" opcoes={etapas.map((e) => ({ id: e, nome: e }))} aoMudar={(v) => aj('para', v)} />}
      {cat.ajustes.includes('de') && <Escolha id="motor-g-de" rotulo="Saindo de" valor={String(g.de ?? '')} vazio="Qualquer etapa" opcoes={etapas.map((e) => ({ id: e, nome: e }))} aoMudar={(v) => aj('de', v)} />}
      {g.tipo === 'lead_etapa' && <Escolha id="motor-g-lead" rotulo="Foi para" valor={String(g.para ?? '')} vazio="Qualquer etapa" opcoes={ETAPAS_FUNIL} aoMudar={(v) => aj('para', v)} />}
      {cat.ajustes.includes('chave') && <Escolha id="motor-g-chave" rotulo="Campo" valor={String(g.chave ?? '')} vazio="Escolha…" opcoes={campos.map((c) => ({ id: c.chave, nome: c.rotulo }))} aoMudar={(v) => aj('chave', v)} />}
      {cat.ajustes.includes('tipo_id') && <Escolha id="motor-g-tipo" rotulo="Tipo de tarefa" valor={String(g.tipo_id ?? '')} vazio="Qualquer tipo" opcoes={p.tipos} aoMudar={(v) => aj('tipo_id', v)} />}
      {cat.ajustes.includes('qual') && <Escolha id="motor-g-qual" rotulo="Qual" valor={String(g.qual ?? 'pericia')} opcoes={[{ id: 'pericia', nome: 'Perícia' }, { id: 'audiencia', nome: 'Audiência' }]} aoMudar={(v) => aj('qual', v)} />}
      {cat.ajustes.includes('inss_tipo') && <Escolha id="motor-g-inss" rotulo="Andamento" valor={String(g.inss_tipo ?? '')} vazio="Qualquer andamento" opcoes={INSS_TIPOS} aoMudar={(v) => aj('inss_tipo', v)} />}
      {cat.ajustes.includes('dias') && (
        <div className="hv-field">
          <label htmlFor="motor-g-dias">{g.tipo === 'prazo_fatal_perto' || g.tipo === 'compromisso_perto' ? 'Dias úteis antes' : 'Dias'}</label>
          <input id="motor-g-dias" className="hv-input num" inputMode="numeric" maxLength={3} value={String(g.dias ?? '')} onChange={(e) => aj('dias', e.target.value.replace(/\D/g, ''))} />
        </div>
      )}
      {cat.ajustes.includes('contem') && (
        <div className="hv-field">
          <label htmlFor="motor-g-contem">Com o texto <span className="muted">(opcional)</span></label>
          <input id="motor-g-contem" className="hv-input" maxLength={120} value={String(g.contem ?? '')} onChange={(e) => aj('contem', e.target.value)} placeholder="Ex.: perícia designada" />
        </div>
      )}
      {cat.tempo && <p className="hv-hint">O HiAdv confere isto sozinho, várias vezes por dia.</p>}
    </div>
  )
}

function Escolha({ id, rotulo, valor, opcoes, vazio, aoMudar }: { id: string; rotulo: string; valor: string; opcoes: { id: string; nome: string }[]; vazio?: string; aoMudar: (v: string) => void }) {
  return (
    <div className="hv-field">
      <label htmlFor={id}>{rotulo}</label>
      <select id={id} className="hv-input" value={valor} onChange={(e) => aoMudar(e.target.value)}>
        {vazio && <option value="">{vazio}</option>}
        {valor && !opcoes.some((o) => o.id === valor) && <option value={valor}>{valor} (não existe mais)</option>}
        {opcoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
      </select>
    </div>
  )
}

function LinhaCondicao({ c, n, campos, etapas, aoMudar, aoTirar }: { c: Condicao; n: number; campos: { chave: string; rotulo: string; opcoes?: string[] | null }[]; etapas: string[]; aoMudar: (c: Condicao) => void; aoTirar: () => void }) {
  const op = OPERADORES.find((o) => o.op === c.op)
  const lista = c.campo === 'caso.etapa' ? etapas : (campos.find((x) => `campo.${x.chave}` === c.campo)?.opcoes ?? null)
  return (
    <div className="motor-linha">
      <select className="hv-input" aria-label={`Condição ${n}: campo`} value={c.campo} onChange={(e) => aoMudar({ ...c, campo: e.target.value })}>
        {CAMPOS_FIXOS.map((x) => <option key={x.campo} value={x.campo}>{x.rotulo}</option>)}
        {campos.length > 0 && <optgroup label="Campos da área">{campos.map((x) => <option key={x.chave} value={`campo.${x.chave}`}>{x.rotulo}</option>)}</optgroup>}
      </select>
      <select className="hv-input" aria-label={`Condição ${n}: comparação`} value={c.op} onChange={(e) => aoMudar({ ...c, op: e.target.value as Condicao['op'] })}>
        {OPERADORES.map((o) => <option key={o.op} value={o.op}>{o.rotulo}</option>)}
      </select>
      {!op?.semValor && (lista && (c.op === 'igual' || c.op === 'diferente')
        ? <select className="hv-input" aria-label={`Condição ${n}: valor`} value={c.valor ?? ''} onChange={(e) => aoMudar({ ...c, valor: e.target.value })}>
            <option value="">Escolha…</option>
            {lista.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        : <input className={`hv-input${op?.numero ? ' num' : ''}`} aria-label={`Condição ${n}: valor`} maxLength={200} inputMode={op?.numero ? 'decimal' : undefined} value={c.valor ?? ''} onChange={(e) => aoMudar({ ...c, valor: e.target.value })} />)}
      <Button size="sm" variant="ghost" onClick={aoTirar} aria-label={`Tirar condição ${n}`}>Tirar</Button>
    </div>
  )
}

function Pessoa({ id, a, p, semPadrao, aoMudar }: { id: string; a: Acao; p: PainelMotor; semPadrao?: boolean; aoMudar: (a: Acao) => void }) {
  const para = a.para ?? (semPadrao ? '' : 'responsavel')
  return (
    <>
      <div className="hv-field">
        <label htmlFor={id}>Para</label>
        <select id={id} className="hv-input" value={para} onChange={(e) => aoMudar({ ...a, para: e.target.value, rodizio: e.target.value === 'rodizio' ? (a.rodizio ?? []) : undefined })}>
          {semPadrao && <option value="">Escolha…</option>}
          {!semPadrao && <option value="responsavel">O responsável do caso</option>}
          <option value="gestor">O gestor</option>
          <option value="rodizio">Rodízio entre pessoas</option>
          {p.equipe.map((m) => <option key={m.email} value={m.email}>{m.nome}</option>)}
        </select>
      </div>
      {para === 'rodizio' && (
        <fieldset className="motor-rodizio">
          <legend>Quem entra no rodízio</legend>
          {p.equipe.map((m) => (
            <label key={m.email} className="tipos-check">
              <input type="checkbox" checked={(a.rodizio ?? []).includes(m.email)} onChange={(e) => aoMudar({ ...a, rodizio: e.target.checked ? [...(a.rodizio ?? []), m.email] : (a.rodizio ?? []).filter((x) => x !== m.email) })} />{' '}{m.nome}
            </label>
          ))}
        </fieldset>
      )}
    </>
  )
}

function LinhaAcao({ a, n, total, p, etapas, campos, aoMudar, aoTirar, aoMover }: {
  a: Acao; n: number; total: number; p: PainelMotor; etapas: string[]; campos: { chave: string; rotulo: string }[]
  aoMudar: (a: Acao) => void; aoTirar: () => void; aoMover: (d: -1 | 1) => void
}) {
  const id = `motor-a${n}`
  const dias = (rotulo: string) => (
    <div className="hv-field">
      <label htmlFor={`${id}-dias`}>{rotulo}</label>
      <input id={`${id}-dias`} className="hv-input num" inputMode="numeric" maxLength={3} value={String(a.dias ?? 0)} onChange={(e) => aoMudar({ ...a, dias: Number(e.target.value.replace(/\D/g, '') || 0) })} />
    </div>
  )
  const texto = (rotulo: string, longo: boolean) => (
    <div className="hv-field">
      <label htmlFor={`${id}-texto`}>{rotulo}</label>
      {longo
        ? <textarea id={`${id}-texto`} className="hv-input" rows={3} maxLength={1500} value={a.texto ?? ''} onChange={(e) => aoMudar({ ...a, texto: e.target.value })} />
        : <input id={`${id}-texto`} className="hv-input" maxLength={160} value={a.texto ?? ''} onChange={(e) => aoMudar({ ...a, texto: e.target.value })} />}
    </div>
  )
  return (
    <li className="motor-acao">
      <div className="motor-acao-topo">
        <b className="num">{n}.</b>
        <span>{ACOES.find((x) => x.tipo === a.tipo)?.rotulo}</span>
        <span className="motor-acao-botoes">
          <Button size="sm" variant="ghost" disabled={n === 1} onClick={() => aoMover(-1)} aria-label={`Subir ação ${n}`}>Subir</Button>
          <Button size="sm" variant="ghost" disabled={n === total} onClick={() => aoMover(1)} aria-label={`Descer ação ${n}`}>Descer</Button>
          <Button size="sm" variant="ghost" disabled={total === 1} onClick={aoTirar} aria-label={`Tirar ação ${n}`}>Tirar</Button>
        </span>
      </div>
      <div className="ficha-campos">
        {a.tipo === 'criar_tarefa' && <>
          {texto('O que fazer', false)}
          <Escolha id={`${id}-tipo`} rotulo="Tipo de tarefa" valor={a.tipo_id ?? ''} vazio="Sem tipo" opcoes={p.tipos} aoMudar={(v) => aoMudar({ ...a, tipo_id: v || undefined })} />
          <Pessoa id={`${id}-para`} a={a} p={p} aoMudar={aoMudar} />
          {dias('Prazo em dias úteis')}
          <Escolha id={`${id}-pri`} rotulo="Prioridade" valor={a.prioridade ?? 'normal'} opcoes={[{ id: 'alta', nome: 'Alta' }, { id: 'normal', nome: 'Normal' }, { id: 'baixa', nome: 'Baixa' }]} aoMudar={(v) => aoMudar({ ...a, prioridade: v as Acao['prioridade'] })} />
        </>}
        {a.tipo === 'avisar' && <>{texto('Aviso', true)}<Pessoa id={`${id}-para`} a={a} p={p} aoMudar={aoMudar} /></>}
        {a.tipo === 'mensagem_cliente' && <>{texto('Mensagem (fica para revisar; nada é enviado sozinho)', true)}<Pessoa id={`${id}-para`} a={a} p={p} aoMudar={aoMudar} /></>}
        {a.tipo === 'nota' && texto('Anotação', true)}
        {a.tipo === 'trocar_responsavel' && <Pessoa id={`${id}-para`} a={a} p={p} semPadrao aoMudar={aoMudar} />}
        {a.tipo === 'mover_etapa' && <Escolha id={`${id}-etapa`} rotulo="Para a etapa" valor={a.etapa ?? ''} vazio="Escolha…" opcoes={etapas.map((e) => ({ id: e, nome: e }))} aoMudar={(v) => aoMudar({ ...a, etapa: v })} />}
        {a.tipo === 'aplicar_workflow' && <Escolha id={`${id}-wf`} rotulo="Workflow" valor={a.sequencia_id ?? ''} vazio="Escolha…" opcoes={p.workflows} aoMudar={(v) => aoMudar({ ...a, sequencia_id: v })} />}
        {a.tipo === 'preencher_campo' && <>
          <Escolha id={`${id}-campo`} rotulo="Campo" valor={a.chave ?? ''} vazio="Escolha…" opcoes={campos.map((c) => ({ id: c.chave, nome: c.rotulo }))} aoMudar={(v) => aoMudar({ ...a, chave: v })} />
          <div className="hv-field"><label htmlFor={`${id}-valor`}>Valor</label><input id={`${id}-valor`} className="hv-input" maxLength={200} value={a.valor ?? ''} onChange={(e) => aoMudar({ ...a, valor: e.target.value })} /></div>
        </>}
        {a.tipo === 'esperar' && <>
          {dias('Dias úteis')}
          <label className="tipos-check"><input type="checkbox" checked={a.reconferir !== false} onChange={(e) => aoMudar({ ...a, reconferir: e.target.checked })} />{' '}Depois de esperar, conferir as condições de novo</label>
        </>}
      </div>
    </li>
  )
}

/** Simular (nada é gravado) → Ligar com confirmação. */
function JanelaLigar({ r, p, aoFechar }: { r: RegraSalva; p: PainelMotor; aoFechar: () => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const [sim, setSim] = useState<SimulacaoMotor | null>(null)
  const [confirmo, setConfirmo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const simulada = !!sim || podeLigar(r)
  const simular = useMutation({
    mutationFn: () => api.simularRegra(r.id),
    onSuccess: (s) => { setSim(s); setConfirmo(false); qc.invalidateQueries({ queryKey: ['motor'] }) },
    onError: (e) => setErro((e as Error).message),
  })
  const ligar = useMutation({
    mutationFn: () => api.ligarRegra(r.id, true, true),
    onSuccess: () => { toast('Automação ligada.'); qc.invalidateQueries({ queryKey: ['motor'] }); aoFechar() },
    onError: (e) => setErro((e as Error).message),
  })
  const mexeNoCaso = r.acoes.some((a) => a.tipo === 'mover_etapa' || a.tipo === 'trocar_responsavel' || a.tipo === 'preencher_campo')
  return (
    <Dialog open onOpenChange={(v) => { if (!v) aoFechar() }} title={r.nome}>
      <div className="hv-dialog-body catalogo-pilha">
        <p className="muted">{frase(r, p)}</p>
        <div className="catalogo-linha">
          <Button variant={sim ? 'ghost' : 'primary'} disabled={simular.isPending} onClick={() => { setErro(null); simular.mutate() }}>{simular.isPending ? 'Simulando…' : sim ? 'Simular de novo' : 'Simular'}</Button>
        </div>
        {sim && (
          <section className="automacao-simulacao" aria-live="polite" data-testid="motor-simulacao">
            <p><b className="num">{sim.total}</b> {sim.total === 1 ? 'vez' : 'vezes'} {sim.tempo ? 'agora (o que já está na condição)' : 'nos últimos 30 dias'}. Nada foi gravado.</p>
            {sim.total === 0 && <p className="muted">Nada teria acontecido neste período.</p>}
            {sim.itens.length > 0 && (
              <ul className="automacao-sim-lista">
                {sim.itens.map((i, n) => (
                  <li key={n}>
                    <span className="titulo">{i.cliente ?? 'Sem caso ligado'}</span>
                    <span className="muted">{[i.etapa, i.texto].filter(Boolean).join(' · ')}</span>
                    {i.quando && <span className="muted num">{dataHoraFmt.format(new Date(i.quando))}</span>}
                  </li>
                ))}
              </ul>
            )}
            {sim.total > sim.itens.length && <p className="muted num">Mostrando {sim.itens.length} de {sim.total}.</p>}
          </section>
        )}
        {simulada && (
          <label className="tipos-check">
            <input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} />{' '}
            {mexeNoCaso ? 'Confirmo: ligar agora. Esta automação muda o caso (etapa, responsável ou campo) e tudo fica na linha do tempo.' : 'Confirmo: ligar agora. Vale para o que acontecer daqui em diante.'}
          </label>
        )}
        {!simulada && <p className="hv-hint">Simule para liberar o “Ligar”.</p>}
        {erro && <p className="hv-error" role="alert">{erro}</p>}
        <div className="catalogo-linha">
          <Button disabled={!simulada || !confirmo || ligar.isPending} onClick={() => ligar.mutate()}>{ligar.isPending ? 'Ligando…' : 'Ligar'}</Button>
          <Button variant="ghost" onClick={aoFechar}>Agora não</Button>
        </div>
      </div>
    </Dialog>
  )
}

function Historico({ r, aoFechar }: { r: RegraSalva; aoFechar: () => void }) {
  const api = useApi()
  const q = useQuery({ queryKey: ['motor-execucoes', r.id], queryFn: () => api.execucoesMotor(r.id) })
  return (
    <Dialog open onOpenChange={(v) => { if (!v) aoFechar() }} title={`O que “${r.nome}” fez`}>
      <div className="hv-dialog-body catalogo-pilha">
        {q.isLoading && <Carregando texto="Carregando…" />}
        {q.isError && <ErrorState onRetry={() => q.refetch()} />}
        {q.isSuccess && q.data.length === 0 && <p className="muted">Ainda não rodou.</p>}
        {q.isSuccess && q.data.length > 0 && (
          <ul className="automacao-sim-lista">
            {q.data.map((e) => (
              <li key={e.id}>
                <span className="titulo">{e.cliente ?? 'Sem caso ligado'} <Badge tone={NOME_SITUACAO[e.situacao]?.tom ?? 'neutral'}>{NOME_SITUACAO[e.situacao]?.texto ?? e.situacao}</Badge></span>
                {e.log.map((l, i) => <span key={i} className="muted">{l.n ? `${l.n}. ` : ''}{l.texto}</span>)}
                <span className="muted num">{dataHoraFmt.format(new Date(e.criadoEm))}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  )
}
