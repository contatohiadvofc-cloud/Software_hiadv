import { EquipeAcessos, VerComo } from './EquipeAcessos'
import { emDemo } from '../lib/verComo'
import { AprendizadoIA } from './AprendizadoIA'
import { ExportarDados } from './ExportarDados'
import { Migracao } from './Migracao'
import { Carregando } from '../design/components/Carregando'
import { Link } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { ChatbotRoteiro } from './ChatbotRoteiro'
import { AGENTES_EM_BREVE, SERVICOS, etapasCheias, faltasDoAgente, modoDoAgente, type Agente, type Integracao, type ModoAgente } from '../data/escritorio'
import { rotuloEtapa } from '../data/quadro'
import { EtapasDoQuadro } from './EtapasDoQuadro'
import { textoFalha, validarRegras, type RegrasAtencao } from '../data/atencao'
import { useAreas } from '../data/consultas'
import { FichaCaso } from './FichaCaso'
import { MeuUsuario } from './MeuUsuario'
import { Panel } from '../design/components/Panel'
import { AgendaNoGoogle, ContatoEscritorio } from './ConfigContatoAgenda'
import { RecursosDoHiAdv } from './Recursos'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { Button } from '../design/components/Button'
import { nomeLimpo } from '../data/clientes'
import { Badge } from '../design/components/Badge'
import { Dialog } from '../design/components/Dialog'
import { useToast } from '../design/components/Toast'
import { DesbloqueioNesteAparelho } from '../shell/Desbloqueio'
import { AreasDeAtuacao } from './AreasDeAtuacao'
import { FeriadosLocais } from './FeriadosLocais'
import { TiposDeTarefa } from './TipoTarefa'
import { SequenciasDeTarefas } from './Sequencias'
import { LembretesCliente } from './LembretesCliente'
import { CadastroParceiros } from './Parceiros'
import { OabsAcompanhadas } from './OabsAcompanhadas'
import { DistribuicaoConversas } from './DistribuicaoConversas'
import { AutomacoesProntas } from './AutomacoesProntas'
import { Auditoria, Lixeira } from './Lixeira'

const dataFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' })

export function CartaoIntegracao({ i, aoMudar }: { i: Integracao; aoMudar: () => void }) {
  const api = useApi()
  const toast = useToast()
  const meta = SERVICOS[i.servico]
  const [chaveAberta, setChaveAberta] = useState(false)
  const [chave, setChave] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [limite, setLimite] = useState(i.limiteMensal != null ? String(i.limiteMensal).replace('.', ',') : '')

  const salvar = useMutation({
    mutationFn: (v: { ativo: boolean; modo?: string | null; limite?: number | null }) => api.salvarIntegracao(i.servico, v.ativo, v.modo, v.limite),
    onSuccess: (_d, v) => { toast(v.ativo ? `${meta.nome}: ativado.` : `${meta.nome}: desativado.`); aoMudar() },
    onError: (e) => toast(`Não foi possível: ${(e as Error).message}`, 'danger'),
  })
  const gravarChave = useMutation({
    mutationFn: () => api.salvarChave(i.servico, chave),
    onSuccess: (fim) => { toast(`Chave cadastrada (final ${fim}).`); setChave(''); setChaveAberta(false); aoMudar() },
    onError: (e) => setErro((e as Error).message),
  })
  const tirarChave = useMutation({
    mutationFn: () => api.removerChave(i.servico),
    onSuccess: () => { toast('Chave removida e integração desligada.'); aoMudar() },
    onError: (e) => toast(`Não foi possível: ${(e as Error).message}`, 'danger'),
  })
  const limiteNum = limite.trim() ? Number(limite.replace(/\./g, '').replace(',', '.')) : null

  return (
    <li className="integracao">
      <div className="integracao-topo">
        <div>
          <h3>{meta.nome}</h3>
          <p className="muted">{meta.descricao}</p>
        </div>
        <Badge tone={i.ativo ? 'success' : 'neutral'}>{i.ativo ? 'Ativo' : 'Desligado'}</Badge>
      </div>

      {meta.usaChave && (
        <p className="integracao-linha">
          {i.temChave ? <>Chave cadastrada (final <b>{i.chaveFinal}</b>){i.configuradoEm && ` em ${dataFmt.format(new Date(i.configuradoEm))}`}.</> : 'Nenhuma chave cadastrada.'}
          {' '}<Button size="sm" variant="ghost" onClick={() => { setErro(null); setChave(''); setChaveAberta(true) }}>{i.temChave ? 'Trocar chave' : 'Cadastrar chave'}</Button>
          {i.temChave && <Button size="sm" variant="ghost" disabled={tirarChave.isPending} onClick={() => tirarChave.mutate()}>Remover chave</Button>}
        </p>
      )}

      {i.servico === 'zapsign' && (
        <fieldset className="integracao-opcoes">
          <legend>Como enviar o kit</legend>
          <label className="alternar"><input type="radio" name="zap-modo" checked={(i.modo ?? 'um_clique') === 'um_clique'} onChange={() => salvar.mutate({ ativo: i.ativo, modo: 'um_clique' })} /> Com um clique (mostra a prévia antes)</label>
          <label className="alternar"><input type="radio" name="zap-modo" checked={i.modo === 'automatico'} onChange={() => salvar.mutate({ ativo: i.ativo, modo: 'automatico' })} /> Automático ao mover para “Aguardando assinatura”</label>
        </fieldset>
      )}

      {i.servico === 'claude' && (
        <div className="hv-field integracao-limite">
          <label htmlFor="claude-limite">Limite de gasto por mês (R$), opcional</label>
          <span className="catalogo-linha">
            <input id="claude-limite" className="hv-input" inputMode="decimal" placeholder="Sem limite" value={limite} onChange={(e) => setLimite(e.target.value)} />
            <Button size="sm" variant="secondary" disabled={limiteNum !== null && Number.isNaN(limiteNum)} onClick={() => salvar.mutate({ ativo: i.ativo, limite: limiteNum })}>Salvar limite</Button>
          </span>
          <span className="hv-hint">Ao chegar no limite, os agentes param até o mês seguinte.</span>
        </div>
      )}

      {i.servico === 'google_drive' && <p className="muted integracao-linha">Nada da pasta é lido sem a aprovação de um gestor.</p>}

      {i.servico !== 'google_drive' && (
        <div className="catalogo-linha">
          {i.ativo
            ? <Button variant="secondary" disabled={salvar.isPending} onClick={() => salvar.mutate({ ativo: false })}>Desligar</Button>
            : <Button disabled={salvar.isPending || (meta.usaChave && !i.temChave)} onClick={() => salvar.mutate({ ativo: true, limite: i.limiteMensal })}>Ativar</Button>}
          {meta.usaChave && !i.temChave && <span className="muted">Cadastre a chave para ativar.</span>}
        </div>
      )}

      <Dialog open={chaveAberta} onOpenChange={setChaveAberta} title={`Chave: ${meta.nome}`}>
        <form className="hv-dialog-body catalogo-pilha" onSubmit={(e: FormEvent) => { e.preventDefault(); setErro(null); gravarChave.mutate() }}>
          <p className="muted">A chave vai direto para o cofre do servidor. Depois de salva, ninguém consegue vê-la de novo pelo HiAdv, nem os gestores; aparece só o final.</p>
          <div className="hv-field">
            <label htmlFor="chave-campo">{meta.dicaChave}</label>
            <input id="chave-campo" className="hv-input" type="password" autoComplete="off" spellCheck={false} value={chave} onChange={(e) => setChave(e.target.value)} />
          </div>
          {erro && <p className="hv-error" role="alert">{erro}</p>}
          <div className="catalogo-linha">
            <Button type="submit" disabled={gravarChave.isPending || chave.trim().length < 20}>{gravarChave.isPending ? 'Salvando…' : 'Salvar chave'}</Button>
            <Button variant="ghost" onClick={() => setChaveAberta(false)}>Cancelar</Button>
          </div>
        </form>
      </Dialog>
    </li>
  )
}

function LinhaAgente({ a, integracoes, aoMudar, lista, limite }: { a: Agente; integracoes: Integracao[]; aoMudar: () => void; lista: Agente[]; limite: number | null }) {
  const api = useApi()
  const { perfil } = useSessao()
  const toast = useToast()
  const [aberto, setAberto] = useState(false)
  const [etapas, setEtapas] = useState<string[]>(a.etapas)
  const [modelo, setModelo] = useState<string | null>(a.modeloId)
  const [dias, setDias] = useState(String(a.parametros?.dias ?? 5))
  const [modo, setModo] = useState<ModoAgente>(modoDoAgente(a))
  const [ordem, setOrdem] = useState(String(a.ordem || 1))
  const doisModos = a.modoBasico && !a.semCusto
  const cheias = etapasCheias(lista, a.agente, limite)
  const emBreve = AGENTES_EM_BREVE.includes(a.agente)
  const [erro, setErro] = useState<string | null>(null)
  const etapasQ = useQuery({ queryKey: ['etapas-escritorio', perfil?.escritorioId], queryFn: () => api.etapasDoEscritorio(), enabled: aberto })
  const bib = useQuery({ queryKey: ['biblioteca', perfil?.escritorioId], queryFn: () => api.biblioteca(), enabled: aberto && a.usaModelo })
  const faltas = faltasDoAgente(a, integracoes, a.modeloId)
  const modoSalvo = modoDoAgente(a)
  const salvar = useMutation({
    mutationFn: (ativo: boolean) => api.configurarAgente(a.agente, ativo, etapas, modelo,
      { modo, ordem: Number(ordem) || 0, ...(a.agente === 'acompanhamento' ? { dias: Number(dias) } : {}) }),
    onSuccess: (_d, ativo) => { toast(ativo ? `${a.nome}: ligado.` : `${a.nome}: desligado.`); setAberto(false); aoMudar() },
    onError: (e) => { setErro((e as Error).message); toast(`Não foi possível: ${(e as Error).message}`, 'danger') },
  })
  const porArea = (etapasQ.data ?? []).reduce<Record<string, { nome: string; itens: string[] }>>((m, e) => {
    (m[e.area] ??= { nome: e.areaNome, itens: [] }).itens.push(e.status); return m
  }, {})

  return (
    <li className="agente">
      <div className="agente-topo">
        <div>
          <h3>{a.nome} {a.modoBasico && !emBreve && <span className="agente-selo">{a.semCusto ? 'Sem IA' : 'Sem IA ou com IA própria'}</span>}</h3>
          <p className="muted">{a.descricao}</p>
          {a.ativo && a.etapas.length > 0 && <p className="agente-quando">Entra quando o caso vai para: {a.etapas.map((st) => rotuloEtapa(st)).join(', ')}{a.ordem ? ` · ${a.ordem}º na etapa` : ''}</p>}
          {a.ativo && doisModos && <p className="agente-quando">{modoSalvo === 'basico' ? 'Modo básico (sem IA)' : 'Modo completo (IA própria)'}</p>}
          {a.ativo && a.modeloTitulo && <p className="agente-quando">Modelo: {a.modeloTitulo}</p>}
          {a.ativo && a.agente === 'acompanhamento' && <p className="agente-quando">Retorno em {String(a.parametros?.dias ?? 5)} dias úteis</p>}
          {!a.ativo && !emBreve && faltas.length > 0 && <p className="agente-falta">Para ligar: {faltas.join(' · ')}</p>}
        </div>
        <span className="agente-acoes">
          <Badge tone={a.ativo ? 'success' : 'neutral'}>{a.ativo ? 'Ligado' : 'Desligado'}</Badge>
          {!emBreve && <Button size="sm" variant="ghost" onClick={() => { setEtapas(a.etapas); setModelo(a.modeloId); setDias(String(a.parametros?.dias ?? 5)); setModo(modoDoAgente(a)); setOrdem(String(a.ordem || 1)); setErro(null); setAberto(true) }} aria-label={`Configurar ${a.nome}`}>Configurar</Button>}
        </span>
      </div>

      <Dialog open={aberto} onOpenChange={setAberto} title={`Configurar: ${a.nome}`}>
        <div className="hv-dialog-body catalogo-pilha">
          {doisModos && (
            <fieldset className="integracao-opcoes">
              <legend>Como trabalha</legend>
              <label className="alternar">
                <input type="radio" name={`modo-${a.agente}`} checked={modo === 'basico'} disabled={!!a.bloqueioBasico} onChange={() => setModo('basico')} /> Modo básico, sem IA
              </label>
              {a.bloqueioBasico && <span className="hv-hint">{a.bloqueioBasico}</span>}
              <label className="alternar">
                <input type="radio" name={`modo-${a.agente}`} checked={modo === 'completo'} disabled={!!a.bloqueioCompleto} onChange={() => setModo('completo')} /> Modo completo, com a IA própria
              </label>
              {a.bloqueioCompleto && <span className="hv-hint">{a.bloqueioCompleto}</span>}
            </fieldset>
          )}
          <fieldset className="integracao-opcoes">
            <legend>Quando entra em ação</legend>
            {limite != null && <p className="hv-hint">Seu plano permite {limite} {limite === 1 ? 'agente' : 'agentes'} por etapa.</p>}
            <p className="muted">Escolha as etapas. Quando um caso for movido para uma delas, o agente trabalha e entrega o resultado para revisão.</p>
            {etapasQ.isLoading && <Carregando linhas={2} texto="Carregando etapas…" />}
            {Object.entries(porArea).map(([area, g]) => (
              <div key={area} className="agente-etapas">
                <b>{g.nome}</b>
                {g.itens.map((st) => {
                  const cheia = cheias.includes(st) && !etapas.includes(st)
                  return (
                    <label key={st} className="alternar">
                      <input type="checkbox" checked={etapas.includes(st)} disabled={cheia} onChange={(e) => setEtapas(e.target.checked ? [...etapas, st] : etapas.filter((x) => x !== st))} /> {rotuloEtapa(st)}{cheia && <span className="muted"> · etapa completa</span>}
                    </label>
                  )
                })}
              </div>
            ))}
          </fieldset>
          {modo === 'basico' && (
            <div className="hv-field integracao-limite">
              <label htmlFor={`ordem-${a.agente}`}>Ordem na etapa</label>
              <input id={`ordem-${a.agente}`} className="hv-input num" type="number" min={1} max={99} value={ordem} onChange={(e) => setOrdem(e.target.value)} />
              <span className="hv-hint">Na mesma etapa, o 1º roda antes do 2º.</span>
            </div>
          )}
          {a.usaModelo && modo === 'completo' && (
            <div className="hv-field">
              <label htmlFor={`mod-${a.agente}`}>Modelo da Biblioteca</label>
              <select id={`mod-${a.agente}`} className="hv-input" value={modelo ?? ''} onChange={(e) => setModelo(e.target.value || null)}>
                <option value="">Escolha um modelo</option>
                {(bib.data ?? []).filter((b) => b.tipo === 'modelo').map((b) => <option key={b.id} value={b.id}>{b.titulo}</option>)}
              </select>
              {bib.isSuccess && !bib.data.some((b) => b.tipo === 'modelo') && <span className="hv-hint">Inclua um modelo na Biblioteca primeiro.</span>}
            </div>
          )}
          {a.agente === 'acompanhamento' && (
            <div className="hv-field integracao-limite">
              <label htmlFor="acomp-dias">Retorno em quantos dias úteis</label>
              <input id="acomp-dias" className="hv-input" type="number" min={1} max={60} value={dias} onChange={(e) => setDias(e.target.value)} />
            </div>
          )}
          {erro && <p className="hv-error" role="alert">{erro}</p>}
          <div className="catalogo-linha">
            <Button disabled={salvar.isPending} onClick={() => salvar.mutate(true)}>Salvar e ligar</Button>
            {a.ativo && <Button variant="secondary" disabled={salvar.isPending} onClick={() => salvar.mutate(false)}>Desligar</Button>}
            <Button variant="ghost" onClick={() => setAberto(false)}>Cancelar</Button>
          </div>
        </div>
      </Dialog>
    </li>
  )
}

const MENSAGEM_PADRAO = 'Olá, {{cliente}}! Passando para avisar que o seu caso avançou para a etapa "{{etapa}}". Assim que houver novidade, avisamos por aqui. Qualquer dúvida, estamos à disposição. {{escritorio}}'

function MensagensPorEtapa() {
  const api = useApi()
  const { perfil } = useSessao()
  const qc = useQueryClient()
  const toast = useToast()
  const etapasQ = useQuery({ queryKey: ['etapas-escritorio', perfil?.escritorioId], queryFn: () => api.etapasDoEscritorio(), enabled: !!perfil })
  const msgs = useQuery({ queryKey: ['mensagens-etapa', perfil?.escritorioId], queryFn: () => api.mensagensEtapa(), enabled: !!perfil })
  const [etapa, setEtapa] = useState('')
  const [texto, setTexto] = useState('')
  const salvar = useMutation({
    mutationFn: () => api.salvarMensagemEtapa(etapa, texto),
    onSuccess: () => { toast(texto.trim() ? 'Mensagem salva.' : 'Voltou à mensagem padrão.'); qc.invalidateQueries({ queryKey: ['mensagens-etapa'] }) },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  if (etapasQ.isLoading || msgs.isLoading) return <Carregando painel texto="Carregando…" />
  if (etapasQ.isError || msgs.isError) return <ErrorState onRetry={() => { etapasQ.refetch(); msgs.refetch() }} />
  const escolher = (st: string) => { setEtapa(st); setTexto(msgs.data?.find((m) => m.etapa === st)?.texto ?? '') }
  const vistas = new Set<string>()
  const opcoes = (etapasQ.data ?? []).filter((e) => !vistas.has(e.status) && vistas.add(e.status))
  return (
    <div className="hv-panel-body catalogo-pilha">
      <div className="hv-field">
        <label htmlFor="msg-etapa">Etapa</label>
        <select id="msg-etapa" className="hv-input" value={etapa} onChange={(e) => escolher(e.target.value)}>
          <option value="">Escolha a etapa</option>
          {opcoes.map((e) => <option key={e.status} value={e.status}>{rotuloEtapa(e.status)}{msgs.data?.some((m) => m.etapa === e.status) ? ' · personalizada' : ''}</option>)}
        </select>
      </div>
      {etapa && <>
        <div className="hv-field">
          <label htmlFor="msg-texto">Mensagem</label>
          <textarea id="msg-texto" className="hv-input" rows={5} maxLength={1500} value={texto} placeholder={MENSAGEM_PADRAO} onChange={(e) => setTexto(e.target.value)} />
          <span className="hv-hint">Use {'{{cliente}}'}, {'{{etapa}}'} e {'{{escritorio}}'}. Em branco, vale a mensagem padrão. Nada é enviado sozinho.</span>
        </div>
        <div className="catalogo-linha"><Button disabled={salvar.isPending} onClick={() => salvar.mutate()}>Salvar mensagem</Button></div>
      </>}
    </div>
  )
}

function RegrasDeAtencao() {
  const api = useApi()
  const { perfil } = useSessao()
  const qc = useQueryClient()
  const toast = useToast()
  const q = useQuery({ queryKey: ['regras-atencao', perfil?.escritorioId], queryFn: () => api.regrasAtencao(), enabled: !!perfil })
  const etapas = useQuery({ queryKey: ['etapas-escritorio', perfil?.escritorioId], queryFn: () => api.etapasDoEscritorio(), enabled: !!perfil })
  const carga = useQuery({ queryKey: ['carga-equipe', perfil?.escritorioId], queryFn: () => api.cargaEquipe(), enabled: !!perfil })
  const areas = useAreas()
  const [r, setR] = useState<RegrasAtencao | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const atual = r ?? q.data ?? null
  const salvar = useMutation({
    mutationFn: (x: RegrasAtencao) => api.salvarRegrasAtencao(x),
    onSuccess: (x) => { setR(x); toast('Regras salvas.'); qc.invalidateQueries({ queryKey: ['regras-atencao'] }); qc.invalidateQueries({ queryKey: ['atencao'] }) },
    onError: (e) => setErro((e as Error).message),
  })
  if (q.isLoading) return <Carregando painel texto="Carregando…" />
  if (q.isError || !atual) return <ErrorState onRetry={() => q.refetch()} />
  const mudar = (k: keyof RegrasAtencao, v: number) => setR({ ...atual, [k]: v })
  const statuses = [...new Set((etapas.data ?? []).map((e) => e.status))]
  function enviar(e: FormEvent) {
    e.preventDefault()
    const v = validarRegras(atual!)
    if (v) return setErro(v)
    setErro(null); salvar.mutate(atual!)
  }
  const base = q.data!
  const alterado = JSON.stringify(atual) !== JSON.stringify(base)
  const iniciais = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]!.toUpperCase()).join('')
  const numero = (id: string, k: 'fatalAlertaDias' | 'prazoInternoDias' | 'paradoDias' | 'preparoDias', rotulo: string, titulo: string, dica: string, min: number, max: number, unidade: string) => (
    <div className="rg-linha">
      <div className="rg-texto"><label htmlFor={id} className="rg-titulo">{titulo}</label><span className="rg-dica">{dica}</span></div>
      <div className="rg-passo">
        <button type="button" aria-label={`Diminuir: ${titulo}`} onClick={() => mudar(k, Math.max(min, atual[k] - 1))} disabled={atual[k] <= min}>−</button>
        <input id={id} aria-label={rotulo} type="number" inputMode="numeric" min={min} max={max} value={atual[k]} onChange={(e) => mudar(k, Number(e.target.value))} />
        <button type="button" aria-label={`Aumentar: ${titulo}`} onClick={() => mudar(k, Math.min(max, atual[k] + 1))} disabled={atual[k] >= max}>+</button>
        <span className="rg-unidade">{unidade}</span>
      </div>
    </div>
  )
  return (
    <form className="hv-panel-body rg" onSubmit={enviar} noValidate>
      <div className="rg-grupo">
        <h3 className="rg-grupo-t">Avisos no Seu dia</h3>
        {numero('rg-fatal', 'fatalAlertaDias', 'Avisar do prazo fatal com quantos dias úteis de antecedência', 'Prazo fatal', 'Antecedência do aviso', 0, 10, 'dias úteis')}
        {numero('rg-interno', 'prazoInternoDias', 'Prazo interno: quantos dias úteis antes do fatal', 'Prazo interno', 'Tarefa de prazo nasce antes do fatal', 0, 10, 'dias úteis')}
        {numero('rg-parado', 'paradoDias', 'Caso parado: dias na mesma etapa', 'Caso parado', 'Tempo na mesma etapa', 2, 90, 'dias')}
        {numero('rg-preparo', 'preparoDias', 'Perícias e audiências: pedir preparação com quantos dias de antecedência', 'Perícia e audiência', 'Pedir preparação antes', 1, 30, 'dias')}
      </div>
      {statuses.length > 0 && (
        <fieldset className="rg-grupo">
          <legend className="rg-grupo-t">Etapas que aguardam terceiros</legend>
          <p className="rg-dica">As marcadas não contam como caso parado.</p>
          <div className="rg-chips">
            {statuses.map((st) => (
              <label key={st} className="rg-chip">
                <input type="checkbox" checked={atual.paradoIgnorar.includes(st)}
                  onChange={(e) => setR({ ...atual, paradoIgnorar: e.target.checked ? [...atual.paradoIgnorar, st] : atual.paradoIgnorar.filter((x) => x !== st) })} />
                <span>{rotuloEtapa(st)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {(areas.data ?? []).length > 0 && (carga.data ?? []).length > 0 && (
        <fieldset className="rg-grupo">
          <legend className="rg-grupo-t">Distribuição por carga</legend>
          <p className="rg-dica">Caso novo sem responsável vai para quem tem menos trabalho em aberto entre as pessoas escolhidas.</p>
          <div className="rg-areas">
            {(areas.data ?? []).map((a) => {
              const marcados = atual.rodizio[a.area] ?? []
              return (
                <div key={a.area} className="rg-area">
                  <div className="rg-area-cabeca"><b>{a.nome}</b><span>{marcados.length ? `${marcados.length} no rodízio` : 'Sem rodízio'}</span></div>
                  <div className="rg-pessoas">
                    {(carga.data ?? []).map((p) => (
                      <label key={p.email} className="rg-pessoa">
                        <input type="checkbox" checked={marcados.includes(p.email)}
                          onChange={(e) => setR({ ...atual, rodizio: { ...atual.rodizio, [a.area]: e.target.checked ? [...marcados, p.email] : marcados.filter((x) => x !== p.email) } })} />
                        <span className="rg-av" aria-hidden="true">{iniciais(p.nome)}</span>
                        <span className="rg-pessoa-nome">{p.nome}</span>
                        <span className="rg-carga">{p.total} em aberto</span>
                      </label>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </fieldset>
      )}
      {erro && <p className="hv-error" role="alert">{erro}</p>}
      <div className="rg-salvar" data-alterado={alterado || undefined}>
        <span>{alterado ? 'Há alterações não salvas.' : 'Tudo salvo.'}</span>
        {alterado && <Button type="button" variant="ghost" onClick={() => { setR(null); setErro(null) }}>Descartar</Button>}
        <Button type="submit" disabled={salvar.isPending || !alterado}>{salvar.isPending ? 'Salvando…' : 'Salvar regras'}</Button>
      </div>
    </form>
  )
}

function Falhas() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const [ficha, setFicha] = useState<{ id: string; nome: string } | null>(null)
  const q = useQuery({ queryKey: ['falhas', perfil?.escritorioId], queryFn: () => api.falhas(), enabled: !!perfil })
  const resolver = useMutation({
    mutationFn: (id: number) => api.resolverFalha(id),
    onSuccess: () => { toast('Falha marcada como resolvida.'); qc.invalidateQueries({ queryKey: ['falhas'] }) },
    onError: (e) => toast((e as Error).message),
  })
  if (q.isLoading) return <Carregando painel texto="Carregando…" />
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />
  if (!q.data?.length) return <Empty title="Nenhuma falha nos últimos 60 dias.">Quando um agente ou o rodízio não conseguir concluir, aparece aqui para você conferir.</Empty>
  return (
    <>
      <ul className="seu-dia-lista">
        {q.data.map((f) => (
          <li key={f.id} className="hv-row atencao-item" data-gravidade="alta">
            <span className="tipo">{f.origem}</span>
            <span className="texto"><span className="titulo">{nomeLimpo(f.cliente)}</span><span className="sub">{textoFalha(f)}{f.etapa ? ` · em “${rotuloEtapa(f.etapa)}”` : ''} · {dataFmt.format(new Date(f.em))}</span></span>
            <span className="atencao-acao">
              <Button size="sm" variant="ghost" onClick={() => setFicha({ id: f.casoId, nome: nomeLimpo(f.cliente) })}>Abrir caso</Button>
              <Button size="sm" variant="secondary" disabled={resolver.isPending} onClick={() => resolver.mutate(f.id)}>Resolvida</Button>
            </span>
          </li>
        ))}
      </ul>
      <FichaCaso casoId={ficha?.id ?? null} nome={ficha?.nome ?? ''} aoFechar={() => setFicha(null)} />
    </>
  )
}

type Secao = { id: string; titulo: string; dica: string; corpo: React.ReactNode }
type Grupo = { id: string; titulo: string; resumo: string; secoes: Secao[] }

/** Seção de configuração: título, uma linha do que ela faz e o conteúdo. */
function Bloco({ s }: { s: Secao }) {
  return (
    <section id={s.id} className="cfg-bloco">
      <Panel title={s.titulo} labelId={`cfg-${s.id}`}>
        {s.corpo}
      </Panel>
    </section>
  )
}

/** Configurações em grupos: menu à esquerda (abas no celular) e um grupo por vez, para não virar um amontoado. */
function Paginado({ grupos, cabeca }: { grupos: Grupo[]; cabeca: React.ReactNode }) {
  const doHash = () => {
    const h = typeof location !== 'undefined' ? location.hash.slice(1) : ''
    return grupos.find((g) => g.id === h || g.secoes.some((s) => s.id === h))?.id ?? grupos[0]!.id
  }
  const [ativo, setAtivo] = useState(doHash)
  useEffect(() => {
    const mudou = () => setAtivo(doHash())
    window.addEventListener('hashchange', mudou)
    const h = location.hash.slice(1)
    if (h && !grupos.some((g) => g.id === h)) requestAnimationFrame(() => document.getElementById(h)?.scrollIntoView({ block: 'start' }))
    return () => window.removeEventListener('hashchange', mudou)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const g = grupos.find((x) => x.id === ativo) ?? grupos[0]!
  function ir(id: string) { setAtivo(id); history.replaceState(null, '', `#${id}`) }
  return (
    <div className="pagina cfg">
      {cabeca}
      <div className="cfg-grade">
        <nav className="cfg-menu" aria-label="Grupos de configuração">
          {grupos.map((x) => (
            <button key={x.id} type="button" aria-current={x.id === g.id ? 'page' : undefined} onClick={() => ir(x.id)}>
              <strong>{x.titulo}</strong><span>{x.resumo}</span>
            </button>
          ))}
        </nav>
        <div className="cfg-conteudo">
          <div className="cfg-grupo-cabeca"><h2>{g.titulo}</h2>
            {g.secoes.length > 1 && <p className="cfg-atalhos">{g.secoes.map((s) => <a key={s.id} href={`#${s.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); history.replaceState(null, '', `#${s.id}`) }}>{s.titulo}</a>)}</p>}
          </div>
          {g.secoes.map((s) => <Bloco key={s.id} s={s} />)}
        </div>
      </div>
    </div>
  )
}

const manualCorpo = <div className="hv-panel-body cfg-manual"><Link to="/manual" className="hv-btn" data-variant="primary">Abrir o manual</Link></div>

export function Configuracoes() {
  const api = useApi()
  const { perfil } = useSessao()
  const qc = useQueryClient()
  const gestor = perfil?.papel === 'master' || !!perfil?.code
  const integ = useQuery({ queryKey: ['integracoes', perfil?.escritorioId], queryFn: () => api.integracoes(), enabled: !!perfil && gestor })
  const ag = useQuery({ queryKey: ['agentes', perfil?.escritorioId], queryFn: () => api.agentes(), enabled: !!perfil && gestor })
  const limiteQ = useQuery({ queryKey: ['agentes-por-etapa', perfil?.escritorioId], queryFn: () => api.agentesPorEtapa(), enabled: !!perfil && gestor })
  const atualizar = () => { qc.invalidateQueries({ queryKey: ['integracoes'] }); qc.invalidateQueries({ queryKey: ['agentes'] }) }

  const seuAcesso: Grupo = { id: 'seu-acesso', titulo: 'Seu acesso', resumo: 'Seu @, este aparelho e a sua agenda', secoes: [
    { id: 'nome-usuario', titulo: 'Seu nome de usuário', dica: 'Como a equipe chama você com @ nas tarefas, nos casos e nas conversas.', corpo: <MeuUsuario /> },
    { id: 'aparelho', titulo: 'Este aparelho', dica: 'Desbloqueio rápido neste celular ou computador.', corpo: <DesbloqueioNesteAparelho /> },
    { id: 'agenda-google', titulo: 'Agenda no Google', dica: 'Seus prazos, perícias e audiências no calendário do celular.', corpo: <AgendaNoGoogle /> },
  ] }
  const ajuda: Grupo = { id: 'ajuda', titulo: 'Ajuda', resumo: 'Manual e o que o seu plano inclui', secoes: [
    { id: 'manual', titulo: 'Manual do HiAdv', dica: 'Cada área, etapa e função explicada com as telas e setas.', corpo: manualCorpo },
    { id: 'recursos', titulo: 'Recursos do HiAdv', dica: 'O que já está no seu plano e o que vem nos próximos.', corpo: <RecursosDoHiAdv /> },
  ] }
  const lixeira: Secao = { id: 'lixeira', titulo: 'Lixeira', dica: 'O que foi excluído nos últimos 90 dias, com Restaurar.', corpo: <Lixeira /> }
  const titulo = <h1>Configurações</h1>

  if (perfil && !gestor) return (
    <Paginado grupos={[{ ...seuAcesso, secoes: [...seuAcesso.secoes, { id: 'escritorio-aviso', titulo: 'Configurações do escritório', dica: 'Contato, OABs, áreas, regras e integrações.', corpo: <Empty title="As configurações do escritório ficam com o Gestor." /> },
      lixeira,
      ...(emDemo() ? [{ id: 'ver-como', titulo: 'Ver como (demonstração)', dica: 'Volte à visão do ADM ou teste outro papel.', corpo: <div className="hv-panel-body"><VerComo /></div> }] : [])] }, ajuda]}
      cabeca={<div className="pagina-cabeca"><div>{titulo}</div></div>} />
  )

  const agentes = <>
    {ag.isLoading && <Carregando painel texto="Carregando…" />}
    {ag.isError && <ErrorState onRetry={() => ag.refetch()} />}
    {ag.isSuccess && ag.data.length === 0 && <Empty title="Os agentes ainda não foram ativados no servidor." />}
    {ag.isSuccess && ag.data.length > 0 && <ul className="agentes">{ag.data.filter((a) => !AGENTES_EM_BREVE.includes(a.agente)).map((a) => <LinhaAgente key={a.agente} a={a} integracoes={integ.data ?? []} aoMudar={atualizar} lista={ag.data} limite={limiteQ.data ?? null} />)}</ul>}
  </>
  const claude = integ.data?.find((i) => i.servico === 'claude')
  const grupos: Grupo[] = [
    { id: 'escritorio', titulo: 'Escritório', resumo: 'Contato, OABs e áreas atendidas', secoes: [
      { id: 'contato', titulo: 'Contato do escritório', dica: 'Aparece para o cliente no link de acompanhamento.', corpo: <ContatoEscritorio /> },
      { id: 'lembretes-cliente', titulo: 'Lembretes ao cliente', dica: 'Perícia e audiência lembradas 7 dias antes, na véspera e no dia.', corpo: <LembretesCliente /> },
      { id: 'feriados-comarca', titulo: 'Feriados da comarca', dica: 'Feriados estaduais, municipais e suspensões do fórum que entram na contagem dos prazos.', corpo: <FeriadosLocais /> },
      { id: 'oabs', titulo: 'OABs acompanhadas', dica: 'As publicações destas OABs chegam na caixa de Publicações.', corpo: <OabsAcompanhadas /> },
      { id: 'areas-de-atuacao', titulo: 'Áreas de atuação', dica: 'Só as áreas ligadas aparecem no menu e no “Novo caso”.', corpo: <AreasDeAtuacao /> },
      { id: 'etapas-quadro', titulo: 'Etapas do quadro', dica: 'O fluxo do seu escritório em cada área: nomes, ordem, etapas novas e as que não usa.', corpo: <EtapasDoQuadro /> },
    ] },
    { id: 'rotina', titulo: 'Rotina da equipe', resumo: 'O que pede atenção e o que falhou', secoes: [
      { id: 'tipos-tarefa', titulo: 'Tipos de tarefa', dica: 'A lista padronizada do escritório: título, prazo sugerido, responsável e texto modelo.', corpo: <TiposDeTarefa /> },
      { id: 'automacoes-prontas', titulo: 'Automações prontas', dica: 'Receitas prontas que nascem pausadas. Simule antes de ligar; nada é enviado ao cliente.', corpo: <AutomacoesProntas /> },
      { id: 'workflows', titulo: 'Workflows de tarefas', dica: 'Várias tarefas de uma vez no caso: perícia, exigência do INSS, petição inicial.', corpo: <SequenciasDeTarefas /> },
      { id: 'regras', titulo: 'Regras de atenção', dica: 'Quando um caso parado ou um prazo entra em “Precisa de atenção”.', corpo: <RegrasDeAtencao /> },
      ...(gestor ? [{ id: 'conversas-whatsapp', titulo: 'Conversas do WhatsApp', dica: 'Quem recebe cada conversa nova do WhatsApp, do site e do Lead Ads.', corpo: <DistribuicaoConversas /> }] : []),
      ...(gestor ? [{ id: 'migracao', titulo: 'Migração de dados', dica: 'Traga clientes, casos e prazos da planilha ou do sistema anterior, conferindo antes de gravar.', corpo: <Migracao /> }] : []),
      ...(gestor ? [{ id: 'exportar', titulo: 'Exportar dados', dica: 'Baixe tudo o que é do escritório, quando quiser.', corpo: <ExportarDados /> }] : []),
      { id: 'falhas', titulo: 'Falhas das automações', dica: 'O que um agente ou o rodízio não conseguiu concluir. A falha de uma automação pronta aparece no próprio cartão.', corpo: <Falhas /> },
    ] },
    { id: 'ia', titulo: 'IA e conexões', resumo: claude?.ativo ? 'IA ligada' : 'IA, agentes e integrações', secoes: [
      { id: 'integracoes', titulo: 'Integrações', dica: 'Chaves e contas ligadas ao escritório. Nenhuma chave é pedida por mensagem.', corpo: (
        <div className="hv-panel-body cfg-linha">
          <span className="cfg-estado" data-ok={claude?.ativo ? 'sim' : 'nao'}>{claude?.ativo ? `IA própria ligada${claude.chaveFinal ? ` (chave …${claude.chaveFinal})` : ''}` : 'IA própria desligada'}</span>
          <Link to="/integracoes" className="hv-btn" data-variant="secondary">Abrir Integrações</Link>
        </div>) },
      ...(gestor ? [{ id: 'aprendizado-ia', titulo: 'Aprendizado da IA', dica: 'O que a equipe pediu e o que a IA do escritório já aprendeu. Vale só para este escritório.', corpo: <AprendizadoIA /> }] : []),
      { id: 'agentes', titulo: 'Agentes', dica: 'Quando o caso muda de etapa, eles preparam o trabalho na ordem que você escolher. Quem decide e assina é o advogado.', corpo: agentes },
      { id: 'chatbot', titulo: 'Chatbot de primeiro atendimento', dica: 'Roteiro de perguntas e botões, sem IA, que acolhe o contato e passa o caso à equipe com o resumo.', corpo: <ChatbotRoteiro /> },
      { id: 'mensagens-etapa', titulo: 'Mensagens por etapa', dica: 'O texto que a Mensageira deixa pronto quando o caso chega em cada etapa.', corpo: <MensagensPorEtapa /> },
    ] },
    { id: 'equipe-acessos', titulo: 'Equipe e acessos', resumo: 'Quem entra, o que cada um vê e os parceiros', secoes: [
      { id: 'acessos', titulo: 'Equipe e acessos', dica: 'Convide, mude o papel, libere áreas e desative sem apagar o histórico.', corpo: <EquipeAcessos /> },
      { id: 'parceiros', titulo: 'Parceiros', dica: 'Quem divide casos com o escritório, por área, e o percentual de cada um.', corpo: <CadastroParceiros /> },
    ] },
    { id: 'lixeira-auditoria', titulo: 'Lixeira e auditoria', resumo: 'Restaurar e ver quem fez o quê', secoes: [
      lixeira,
      { id: 'auditoria', titulo: 'Auditoria', dica: 'Quem fez o quê e quando. Só leitura.', corpo: <Auditoria /> },
    ] },
    seuAcesso, ajuda,
  ]
  return <Paginado grupos={grupos} cabeca={<div className="pagina-cabeca"><div>{titulo}<p className="muted">{perfil?.escritorioNome}</p></div></div>} />
}
