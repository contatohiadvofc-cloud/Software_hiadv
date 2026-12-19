import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { Dialog } from '../design/components/Dialog'
import { Button } from '../design/components/Button'
import { Field } from '../design/components/Field'
import { useToast } from '../design/components/Toast'
import { EscolherCliente } from './EscolherCliente'
import { CampoTipoTarefa, useTiposTarefa } from './TipoTarefa'
import { NovoHonorarioDialog } from './Financeiro'
import { nomeLimpo } from '../data/clientes'
import { nomeDaArea } from '../data/areas'
import { dataBR } from '../data/seuDia'
import { aplicarTipo, validarTarefaCampo, type NovaTarefa } from '../data/tarefas'
import { TIPOS_AUDIENCIA, TIPOS_PERICIA, validarCompromisso, type NovoCompromisso } from '../data/agenda'

export type TipoNovo = 'tarefa' | 'prazo' | 'pericia' | 'audiencia' | 'honorario'
const TIPOS: { id: TipoNovo; rotulo: string }[] = [
  { id: 'tarefa', rotulo: 'Tarefa ou diligência' }, { id: 'prazo', rotulo: 'Prazo' },
  { id: 'pericia', rotulo: 'Perícia' }, { id: 'audiencia', rotulo: 'Audiência' }, { id: 'honorario', rotulo: 'Honorário' },
]
export type CasoEscolhido = { id: string; rotulo: string; cliente: { id: string; nome: string } }

/** Busca o cliente pelo nome e mostra os casos dele para escolher. Um caso só: já vem escolhido. */
export function EscolherCaso({ valor, aoEscolher, opcional }: { valor: CasoEscolhido | null; aoEscolher: (c: CasoEscolhido | null) => void; opcional?: boolean }) {
  const api = useApi()
  const [cli, setCli] = useState<{ id: string; nome: string } | null>(valor?.cliente ?? null)
  const q = useQuery({ queryKey: ['cliente', cli?.id], queryFn: () => api.cliente(cli!.id), enabled: !!cli && !valor })
  const casos = q.data?.casos ?? []
  const rotulo = (c: (typeof casos)[number]) => [nomeLimpo(cli!.nome), c.produto ?? nomeDaArea(c.area)].filter(Boolean).join(' · ')
  useEffect(() => {
    if (cli && !valor && q.isSuccess && casos.length === 1) aoEscolher({ id: casos[0].id, rotulo: rotulo(casos[0]), cliente: cli })
  }, [q.isSuccess, cli]) // eslint-disable-line react-hooks/exhaustive-deps
  if (valor) return (
    <p className="cad-escolhido"><span>Caso: <strong>{valor.rotulo}</strong></span><Button size="sm" variant="ghost" onClick={() => { aoEscolher(null); setCli(null) }}>Trocar</Button></p>
  )
  if (!cli) return <EscolherCliente valor={null} aoEscolher={setCli} opcional={opcional} />
  return (
    <div className="hv-field">
      <span className="nd-rotulo">Caso de {nomeLimpo(cli.nome)}</span>
      {q.isLoading && <span className="hv-hint">Buscando os casos…</span>}
      {q.isSuccess && casos.length === 0 && <span className="hv-hint">Este cliente ainda não tem caso.</span>}
      {casos.length > 1 && <ul className="cad-achados">{casos.map((c) => <li key={c.id}><button type="button" className="hv-row" onClick={() => aoEscolher({ id: c.id, rotulo: rotulo(c), cliente: cli })}>{c.produto ?? nomeDaArea(c.area)}<span className="sub"> · {c.status}</span></button></li>)}</ul>}
      <Button size="sm" variant="ghost" onClick={() => setCli(null)}>Outro cliente</Button>
    </div>
  )
}

/** "Novo neste dia": tarefa, diligência, prazo, perícia, audiência ou honorário, com a data do dia e o caso buscado na hora. */
export function NovoNoDia({ dia, aoFechar, tipoInicial = 'tarefa', titulo }: { dia: string | null; aoFechar: () => void; tipoInicial?: TipoNovo; titulo?: string }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const tipos = useTiposTarefa().data
  const equipe = useQuery({ queryKey: ['equipe', perfil?.escritorioId], queryFn: () => api.equipe(), enabled: !!perfil && !!dia, staleTime: 10 * 60_000 })
  const [tipo, setTipo] = useState<TipoNovo>(tipoInicial)
  const [caso, setCaso] = useState<CasoEscolhido | null>(null)
  const [data, setData] = useState('')
  const [t, setT] = useState<NovaTarefa>({ titulo: '', responsavel: '', prazo: '', detalhe: '' })
  const [c, setC] = useState({ tipo: '', hora: '09:00', local: '', modo: 'presencial' as NovoCompromisso['modo'] })
  const [erro, setErro] = useState<string | null>(null)
  const [honorario, setHonorario] = useState(false)
  const [fatal, setFatal] = useState(false)
  // muda a cada abertura: a busca do caso começa do zero mesmo quando o dia é o mesmo
  const [abertura, setAbertura] = useState(0)

  useEffect(() => {
    if (!dia) return
    setTipo(tipoInicial); setFatal(false); setCaso(null); setData(dia); setErro(null); setAbertura((n) => n + 1)
    setT({ titulo: '', responsavel: perfil?.email ?? '', prazo: dia, detalhe: '' })
    setC({ tipo: '', hora: '09:00', local: '', modo: 'presencial' })
  }, [dia, tipoInicial]) // eslint-disable-line react-hooks/exhaustive-deps

  const atualizar = () => {
    for (const k of ['agenda', 'tarefas', 'seu-dia', 'atencao', 'linha-do-tempo', 'financeiro']) qc.invalidateQueries({ queryKey: [k] })
  }
  const criarTarefa = useMutation({
    mutationFn: () => api.criarTarefa({ ...t, prazo: data, fatal: tipo === 'prazo' && fatal, casoId: caso?.id ?? null }),
    onSuccess: () => { toast(tipo === 'prazo' ? 'Prazo lançado.' : 'Tarefa criada.'); atualizar(); aoFechar() },
    onError: (e) => setErro((e as Error).message),
  })
  const criarCompromisso = useMutation({
    mutationFn: (n: NovoCompromisso) => api.criarCompromisso(n),
    onSuccess: () => { toast(tipo === 'pericia' ? 'Perícia marcada.' : 'Audiência marcada.'); atualizar(); aoFechar() },
    onError: (e) => setErro((e as Error).message),
  })

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (tipo === 'honorario') {
      if (!caso) { setErro('Escolha o caso.'); return }
      setHonorario(true); return
    }
    if (tipo === 'tarefa' || tipo === 'prazo') {
      const m = validarTarefaCampo({ ...t, prazo: data, fatal: tipo === 'prazo' && fatal })
      setErro(m?.mensagem ?? null)
      if (!m) criarTarefa.mutate()
      return
    }
    const n: NovoCompromisso = { origem: tipo, casoId: caso?.id ?? '', tipo: c.tipo, dia: data, hora: c.hora, local: c.local, modo: c.modo, responsavel: t.responsavel }
    const m = validarCompromisso(n)
    setErro(m)
    if (!m) criarCompromisso.mutate(n)
  }

  const pessoas = equipe.data ?? []
  const subtipos = tipo === 'pericia' ? TIPOS_PERICIA : TIPOS_AUDIENCIA
  const enviando = criarTarefa.isPending || criarCompromisso.isPending
  const textoBotao = { tarefa: 'Criar tarefa', prazo: 'Lançar prazo', pericia: 'Marcar perícia', audiencia: 'Marcar audiência', honorario: 'Continuar para o contrato' }[tipo]

  return (
    <>
      <Dialog open={!!dia && !honorario} onOpenChange={(o) => { if (!o) aoFechar() }} title={titulo ?? (dia ? `Novo em ${dataBR(dia)}` : 'Novo')}>
        <form className="hv-dialog-body ficha-form" onSubmit={enviar} noValidate>
          <div className="segmentos" role="group" aria-label="O que lançar">
            {TIPOS.map((x) => <button key={x.id} type="button" aria-pressed={tipo === x.id} onClick={() => { setTipo(x.id); setErro(null) }}>{x.rotulo}</button>)}
          </div>
          <EscolherCaso key={abertura} valor={caso} aoEscolher={(k) => { setCaso(k); setErro(null) }} opcional={tipo === 'tarefa' || tipo === 'prazo'} />

          {(tipo === 'tarefa' || tipo === 'prazo') && <>
            {tipo === 'tarefa' && <CampoTipoTarefa id="nd-tipo" valor={t.tipoId ?? null} aoEscolher={(x) => {
              const ant = tipos?.find((y) => y.id === t.tipoId) ?? null
              setT({ ...aplicarTipo(t, x, ant, caso ? caso.cliente.nome : null), prazo: data, tipoId: x?.id ?? null })
            }} />}
            <Field label={tipo === 'prazo' ? 'O que vence' : 'O que precisa ser feito'} maxLength={200} value={t.titulo} placeholder={tipo === 'prazo' ? 'Ex.: Réplica à contestação' : 'Ex.: Diligência no fórum'} onChange={(e) => setT({ ...t, titulo: e.target.value })} />
          </>}

          {(tipo === 'pericia' || tipo === 'audiencia') && <>
            <div className="segmentos" role="group" aria-label={tipo === 'pericia' ? 'Tipo da perícia' : 'Tipo da audiência'}>
              {subtipos.map((x) => <button key={x.id} type="button" aria-pressed={c.tipo === x.id} onClick={() => setC({ ...c, tipo: x.id })}>{x.rotulo}</button>)}
            </div>
            {tipo === 'audiencia' && (
              <div className="segmentos" role="group" aria-label="Como será">
                {(['presencial', 'virtual'] as const).map((m) => <button key={m} type="button" aria-pressed={c.modo === m} onClick={() => setC({ ...c, modo: m })}>{m === 'presencial' ? 'Presencial' : 'Virtual'}</button>)}
              </div>
            )}
          </>}

          {tipo !== 'honorario' && (
            <div className="ficha-campos">
              <Field label={tipo === 'prazo' ? 'Vence em' : 'Data'} type="date" value={data} onChange={(e) => setData(e.target.value)} />
              {(tipo === 'pericia' || tipo === 'audiencia') && <Field label="Hora" type="time" value={c.hora} onChange={(e) => setC({ ...c, hora: e.target.value })} />}
            </div>
          )}
          {tipo === 'prazo' && <label className="hv-check"><input type="checkbox" checked={fatal} onChange={(e) => setFatal(e.target.checked)} /><span>É prazo fatal</span></label>}
          {(tipo === 'pericia' || tipo === 'audiencia') && <Field label="Local (opcional)" maxLength={200} value={c.local} placeholder={tipo === 'pericia' ? 'Ex.: Central de Perícias · Joaçaba' : 'Ex.: 1ª Vara Federal'} onChange={(e) => setC({ ...c, local: e.target.value })} />}

          {tipo !== 'honorario' && pessoas.length > 1 && (
            <div className="hv-field">
              <label htmlFor="nd-resp">Responsável</label>
              <select id="nd-resp" className="hv-input" value={t.responsavel} onChange={(e) => setT({ ...t, responsavel: e.target.value })}>
                {pessoas.map((p) => <option key={p.email} value={p.email}>{p.nome}</option>)}
              </select>
            </div>
          )}
          {(tipo === 'tarefa' || tipo === 'prazo') && (
            <div className="hv-field">
              <label htmlFor="nd-detalhe">Detalhe e anotações (opcional)</label>
              <textarea id="nd-detalhe" className="hv-input" rows={3} maxLength={4000} value={t.detalhe} onChange={(e) => setT({ ...t, detalhe: e.target.value })} />
            </div>
          )}
          {tipo === 'honorario' && <p className="hv-hint">O primeiro vencimento fica em {dia ? dataBR(dia) : ''}. Valor e parcelas na próxima tela.</p>}

          {erro && <p className="hv-error" role="alert">{erro}</p>}
          <div className="catalogo-linha">
            <Button type="submit" loading={enviando}>{textoBotao}</Button>
            <Button variant="ghost" onClick={aoFechar}>Cancelar</Button>
          </div>
        </form>
      </Dialog>
      <NovoHonorarioDialog aberto={!!dia && honorario} aoFechar={() => { setHonorario(false); aoFechar() }} cliente={caso?.cliente} caso={caso?.id ?? null} vencimento={dia ?? undefined} />
    </>
  )
}
