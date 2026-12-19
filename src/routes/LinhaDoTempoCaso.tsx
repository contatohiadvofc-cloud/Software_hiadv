import { useMemo, useState, type FormEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import './linhaDoTempo.css'
import { useApi, useSessao } from '../lib/contexto'
import { usePodeTela } from '../lib/podeTela'
import { Button } from '../design/components/Button'
import { Dialog } from '../design/components/Dialog'
import { CampoData } from '../design/components/CampoData'
import { Filtros } from '../design/components/Padrao'
import { useToast } from '../design/components/Toast'
import { dataDoItem, filtrarLinha, filtrosComItens, montarLinha, porMes, ROTULO_TIPO, type FiltroLinha, type ItemLinha } from '../data/linhaDoTempo'
import { aplicarTipo, nomeDe, validarTarefaCampo, type Tarefa } from '../data/tarefas'
import { CampoTipoTarefa, useTiposTarefa } from './TipoTarefa'
import { nomeLimpo } from '../data/clientes'
import type { Ficha } from '../data/ficha'
import { DetalheTarefa } from './DetalheTarefa'
import { AplicarSequencia, useSequencias } from './Sequencias'
import { DICA_MENCAO, TextoComMencao } from '../design/components/TextoComMencao'
import { useMencionar, usePessoasMencao } from '../lib/mencionar'

const POR_PAGINA = 25
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/**
 * Linha do tempo do caso (hiadv51): tudo o que é do caso num lugar só.
 * Em cima, "Próximos compromissos" (prazos, tarefas abertas, perícias, audiências e parcelas a vencer).
 * Embaixo, o que já aconteceu, o mais recente primeiro, com filtros por tipo.
 * Sem a função no servidor, mostra o histórico que a ficha já tinha.
 */
export function LinhaDoTempoCaso({ f }: { f: Ficha }) {
  const api = useApi()
  const { perfil } = useSessao()
  const pode = usePodeTela()
  const esc = perfil?.escritorioId
  const q = useQuery({ queryKey: ['linha', esc, f.id], queryFn: () => api.linhaDoTempo(f.id) })
  const equipe = useQuery({ queryKey: ['equipe', esc], queryFn: () => api.equipe(), enabled: !!perfil, staleTime: 10 * 60_000 })
  const [filtro, setFiltro] = useState<FiltroLinha>('tudo')
  const [qtd, setQtd] = useState(POR_PAGINA)
  const [aberta, setAberta] = useState<Tarefa | null>(null)
  const [nova, setNova] = useState(false)
  const [sequencia, setSequencia] = useState(false)
  const temSequencias = !!useSequencias().data?.some((s) => s.ativo)

  const linha = useMemo(() => q.data ? montarLinha(q.data.eventos, f.historico, new Date(), q.data.processoId) : null, [q.data, f.historico])
  const pessoas = equipe.data ?? []
  const quem = (e: string | null) => e && e.includes('@') ? nomeDe(e, pessoas) : e

  function abrirTarefa(i: ItemLinha) {
    const t = i.tarefaId ? linha?.tarefas[i.tarefaId] : undefined
    if (t) setAberta({ ...t, casoId: f.id })
  }

  if (q.isLoading) return <section aria-labelledby="ficha-linha"><h3 id="ficha-linha">Linha do tempo</h3><p className="muted" role="status">Montando a linha do tempo…</p></section>
  if (q.isError || !linha) return <section aria-labelledby="ficha-linha"><h3 id="ficha-linha">Linha do tempo</h3><p className="hv-error" role="alert">Não foi possível montar a linha do tempo. <button type="button" className="linha-link" onClick={() => q.refetch()}>Tentar de novo</button></p></section>

  const semServidor = q.data?.eventos === null
  const passado = filtrarLinha(linha.passado, filtro)
  const visiveis = passado.slice(0, qtd)
  const filtros = filtrosComItens(linha.passado)

  return (
    <>
      <section aria-labelledby="ficha-proximos" className="linha-proximos">
        <div className="ficha-secao-cabeca">
          <h3 id="ficha-proximos">Próximos compromissos</h3>
          {!semServidor && pode('tarefas', 'criar') && (
            <span className="catalogo-linha">
              {temSequencias && <Button size="sm" variant="ghost" onClick={() => setSequencia(true)}>Aplicar workflow</Button>}
              <Button size="sm" variant="secondary" onClick={() => setNova(true)}>Nova tarefa neste caso</Button>
            </span>
          )}
        </div>
        {semServidor ? <p className="muted">Os compromissos do caso aparecem aqui assim que a atualização do servidor for ativada.</p>
          : linha.proximos.length === 0 ? <p className="muted">Nenhum prazo, tarefa, perícia ou audiência pela frente.</p> : (
            <ul className="linha-lista" aria-label="Próximos compromissos">
              {linha.proximos.map((i) => <Item key={i.id} i={i} quem={quem} futuro aoAbrirTarefa={abrirTarefa} />)}
            </ul>
          )}
      </section>

      <section aria-labelledby="ficha-linha">
        <h3 id="ficha-linha">Linha do tempo</h3>
        {filtros.length > 2 && <Filtros rotulo="Mostrar na linha do tempo" valor={filtro} aoMudar={(v) => { setFiltro(v); setQtd(POR_PAGINA) }} opcoes={filtros.map((x) => ({ id: x.id, rotulo: x.rotulo }))} />}
        {passado.length === 0 ? <p className="muted">Nada registrado ainda.</p> : (
          <div className="linha-tempo">
            {porMes(visiveis).map((g) => (
              <div key={g.mes} className="linha-mes">
                <p className="linha-mes-nome">{g.mes}</p>
                <ol className="linha-lista">
                  {g.itens.map((i) => <Item key={i.id} i={i} quem={quem} aoAbrirTarefa={abrirTarefa} />)}
                </ol>
              </div>
            ))}
          </div>
        )}
        {passado.length > qtd && <Button size="sm" variant="ghost" onClick={() => setQtd(qtd + POR_PAGINA)}>Mostrar mais ({passado.length - qtd})</Button>}
      </section>

      <DetalheTarefa tarefa={aberta} equipe={pessoas} aoFechar={() => setAberta(null)} dentroDoCaso />
      <AplicarSequencia aberta={sequencia} aoFechar={() => setSequencia(false)} casoId={f.id} cliente={f.cliente} />
      <NovaTarefaCaso aberta={nova} aoFechar={() => setNova(false)} f={f} processoId={linha.processoId} />
    </>
  )
}

function Item({ i, quem, futuro, aoAbrirTarefa }: { i: ItemLinha; quem: (e: string | null) => string | null; futuro?: boolean; aoAbrirTarefa: (i: ItemLinha) => void }) {
  const pessoa = quem(i.quem)
  const titulo = i.valor != null ? `${i.titulo} · ${moeda.format(i.valor)}` : i.titulo
  const corpo = (
    <>
      <span className="linha-meta">
        <span className="linha-tipo">{i.rotulo}</span>
        {i.tipoNome && i.tipoNome !== i.rotulo && <span className="linha-fonte">{i.tipoNome}</span>}
        <span className="num">{dataDoItem(i, futuro)}</span>
        {i.atrasado && <span className="hv-badge" data-tone="danger">Atrasado</span>}
        {i.fonte && i.fonte !== 'Manual' && <span className="linha-fonte">{i.fonte}</span>}
      </span>
      <span className="linha-titulo">{titulo}</span>
      {i.detalhe && i.tipo !== 'caso' && <span className="linha-detalhe">{i.detalhe}</span>}
      {pessoa && <span className="linha-quem">{pessoa}</span>}
    </>
  )
  let conteudo = <div className="linha-corpo">{corpo}</div>
  if (i.tarefaId) conteudo = <button type="button" className="linha-corpo linha-clica" onClick={() => aoAbrirTarefa(i)} aria-label={`${i.rotulo}: ${i.titulo}. Abrir a tarefa`}>{corpo}</button>
  else if (i.processoId) conteudo = <Link to="/processos/$id" params={{ id: i.processoId }} className="linha-corpo linha-clica" aria-label={`${ROTULO_TIPO[i.tipo]}: ${i.titulo}. Abrir o processo`}>{corpo}</Link>
  return <li className="linha-item" data-tipo={i.tipo} data-atrasado={i.atrasado || undefined}>{conteudo}</li>
}

/** Tarefa criada de dentro da ficha: já nasce ligada ao caso (e ao processo dele). */
function NovaTarefaCaso({ aberta, aoFechar, f, processoId }: { aberta: boolean; aoFechar: () => void; f: Ficha; processoId: string | null }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const equipe = useQuery({ queryKey: ['equipe', perfil?.escritorioId], queryFn: () => api.equipe(), enabled: !!perfil && aberta, staleTime: 10 * 60_000 })
  const tipos = useTiposTarefa().data ?? null
  const [r, setR] = useState({ titulo: '', prazo: '', responsavel: perfil?.email ?? '', detalhe: '', tipoId: null as string | null })
  const [erro, setErro] = useState<{ campo: 'titulo' | 'prazo' | null; mensagem: string } | null>(null)
  const mencionaveis = usePessoasMencao()
  const mencionar = useMencionar()
  const criar = useMutation({
    mutationFn: () => api.criarTarefa({ ...r, titulo: r.titulo.trim(), processoId, casoId: f.id }),
    onSuccess: (res) => {
      for (const k of ['linha', 'tarefas', 'seu-dia', 'atencao', 'cliente']) qc.invalidateQueries({ queryKey: [k] })
      if (res?.id) void mencionar({ origem: 'tarefa', origemId: res.id, titulo: r.titulo.trim(), texto: r.detalhe, antes: '' })
      toast('Tarefa criada neste caso.'); setR({ titulo: '', prazo: '', responsavel: perfil?.email ?? '', detalhe: '', tipoId: null }); aoFechar()
    },
    onError: (e) => setErro({ campo: null, mensagem: (e as Error).message }),
  })
  function enviar(e: FormEvent) {
    e.preventDefault()
    const v = validarTarefaCampo({ titulo: r.titulo, responsavel: r.responsavel, prazo: r.prazo, detalhe: r.detalhe })
    if (v) return setErro(v)
    criar.mutate()
  }
  return (
    <Dialog open={aberta} onOpenChange={(v) => !v && aoFechar()} title="Nova tarefa neste caso">
      <form className="hv-dialog-body catalogo-pilha" noValidate onSubmit={enviar}>
        <p className="muted">Fica ligada ao caso de {nomeLimpo(f.cliente)}{f.produto ? ` (${f.produto})` : ''} e aparece na linha do tempo.</p>
        <CampoTipoTarefa id="ntc-tipo" valor={r.tipoId} aoEscolher={(t) => { setR({ ...aplicarTipo(r, t, tipos?.find((x) => x.id === r.tipoId) ?? null, nomeLimpo(f.cliente)), tipoId: t?.id ?? null }); setErro(null) }} />
        <div className="hv-field">
          <label htmlFor="ntc-titulo">O que precisa ser feito</label>
          <input id="ntc-titulo" className="hv-input" value={r.titulo} maxLength={200} aria-invalid={erro?.campo === 'titulo' || undefined}
            onChange={(e) => { setR({ ...r, titulo: e.target.value }); if (erro?.campo === 'titulo') setErro(null) }} />
          {erro?.campo === 'titulo' && <p className="hv-error" role="alert">{erro.mensagem}</p>}
        </div>
        <div className="ficha-campos">
          <div className="hv-field">
            <label htmlFor="ntc-resp">Responsável</label>
            <select id="ntc-resp" className="hv-input" value={r.responsavel} onChange={(e) => setR({ ...r, responsavel: e.target.value })}>
              <option value="">Equipe (sem responsável)</option>
              {(equipe.data ?? []).map((p) => <option key={p.email} value={p.email}>{p.nome}</option>)}
            </select>
          </div>
          <div className="hv-field">
            <label htmlFor="ntc-prazo">Prazo</label>
            <CampoData id="ntc-prazo" valor={r.prazo} aoMudar={(v) => { setR({ ...r, prazo: v }); if (erro?.campo === 'prazo') setErro(null) }} invalido={erro?.campo === 'prazo'} />
            {erro?.campo === 'prazo' && <p className="hv-error" role="alert">{erro.mensagem}</p>}
          </div>
        </div>
        <div className="hv-field">
          <label htmlFor="ntc-detalhe">Detalhe e anotações</label>
          <TextoComMencao id="ntc-detalhe" className="hv-input textarea" rows={3} maxLength={2000} valor={r.detalhe} aoMudar={(v) => setR((x) => ({ ...x, detalhe: v }))} pessoas={mencionaveis} eu={perfil?.email} aria-describedby="ntc-detalhe-dica" />
          <p id="ntc-detalhe-dica" className="hv-hint">{DICA_MENCAO}</p>
        </div>
        {erro && !erro.campo && <p className="hv-error" role="alert">{erro.mensagem}</p>}
        <div className="catalogo-linha">
          <Button type="submit" disabled={criar.isPending}>{criar.isPending ? 'Criando…' : 'Criar tarefa'}</Button>
          <Button variant="ghost" onClick={aoFechar}>Cancelar</Button>
        </div>
      </form>
    </Dialog>
  )
}
