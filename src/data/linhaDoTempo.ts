import { textoEvento, type EventoHistorico } from './ficha'
import { diaSP } from './seuDia'

/** O que pode aparecer na linha do tempo do caso (hiadv51, caso_linha_do_tempo). */
export type TipoEvento = 'caso' | 'tarefa' | 'prazo' | 'publicacao' | 'andamento' | 'pericia' | 'audiencia' | 'honorario'

/** Um item já pronto para a tela. */
export type ItemLinha = {
  id: string
  tipo: TipoEvento
  /** ISO (com hora) ou AAAA-MM-DD quando diaInteiro; null = sem data (tarefa aberta sem prazo). */
  quando: string | null
  diaInteiro: boolean
  titulo: string
  detalhe: string | null
  quem: string | null
  /** Rótulo curto do que aconteceu: "Criada", "Concluída", "Vence", "Paga"… */
  rotulo: string
  /** Pendente e com data já passada (tarefa, prazo ou parcela). */
  atrasado: boolean
  tarefaId: string | null
  processoId: string | null
  fonte: string | null
  valor: number | null
  /** Tipo padronizado da tarefa ("Conferir", "Manifestação"…). */
  tipoNome: string | null
}

/** Dados da tarefa que a linha do tempo devolve (para abrir a janela da tarefa sem outra leitura). */
export type TarefaDaLinha = { id: string; tipoId: string | null; titulo: string; detalhe: string | null; prazo: string | null; fatal: boolean; responsavel: string | null; conferidoPor: string | null; conferidoEm: string | null }

export type LinhaDoTempo = {
  /** Compromissos que ainda vão acontecer ou estão pendentes: atrasados primeiro, depois por data, sem data no fim. */
  proximos: ItemLinha[]
  /** O que já aconteceu, o mais recente primeiro. */
  passado: ItemLinha[]
  tarefas: Record<string, TarefaDaLinha>
  processoId: string | null
}

export type FiltroLinha = 'tudo' | 'prazos' | 'publicacoes' | 'andamentos' | 'agenda' | 'financeiro' | 'caso'

export const FILTROS_LINHA: { id: FiltroLinha; rotulo: string; tipos: TipoEvento[] }[] = [
  { id: 'tudo', rotulo: 'Tudo', tipos: [] },
  { id: 'prazos', rotulo: 'Prazos e tarefas', tipos: ['prazo', 'tarefa'] },
  { id: 'publicacoes', rotulo: 'Publicações', tipos: ['publicacao'] },
  { id: 'andamentos', rotulo: 'Andamentos', tipos: ['andamento'] },
  { id: 'agenda', rotulo: 'Perícias e audiências', tipos: ['pericia', 'audiencia'] },
  { id: 'financeiro', rotulo: 'Honorários', tipos: ['honorario'] },
  { id: 'caso', rotulo: 'Etapas do caso', tipos: ['caso'] },
]

export const ROTULO_TIPO: Record<TipoEvento, string> = {
  caso: 'Caso', tarefa: 'Tarefa', prazo: 'Prazo', publicacao: 'Publicação', andamento: 'Andamento',
  pericia: 'Perícia', audiencia: 'Audiência', honorario: 'Honorários',
}

type Bruto = Record<string, unknown>
const txt = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)
const ehDia = (v: string | null) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v)

function item(b: Bruto, extra: Partial<ItemLinha> & Pick<ItemLinha, 'id' | 'tipo' | 'titulo' | 'rotulo'>): ItemLinha {
  return {
    quando: null, diaInteiro: false, detalhe: txt(b.detalhe), quem: txt(b.quem), atrasado: false,
    tarefaId: txt(b.tarefa_id), processoId: txt(b.processo_id), fonte: txt(b.fonte), valor: typeof b.valor === 'number' ? b.valor : b.valor != null && !Number.isNaN(Number(b.valor)) ? Number(b.valor) : null,
    tipoNome: txt(b.tipo_nome),
    ...extra,
  }
}

/** Chave de ordenação: o dia inteiro conta como meio-dia de São Paulo, para cair no dia certo. */
function instante(i: ItemLinha): number {
  if (!i.quando) return Number.POSITIVE_INFINITY
  return i.diaInteiro ? Date.parse(`${i.quando}T15:00:00Z`) : Date.parse(i.quando)
}

/**
 * Transforma a lista do servidor em "Próximos compromissos" e "O que já aconteceu".
 * Tarefa aberta: entra nos próximos (pelo prazo) e o registro de criação vai para o passado.
 * Tarefa feita: criação e conclusão no passado. Perícia e audiência: pela data. Parcela: aberta nos próximos, paga no passado.
 * Sem a função no servidor (null), mostra só o histórico que a ficha já tinha.
 */
export function montarLinha(brutos: Bruto[] | null, historico: EventoHistorico[], agora: Date = new Date(), processoId: string | null = null): LinhaDoTempo {
  const hoje = diaSP(agora)
  const proximos: ItemLinha[] = []
  const passado: ItemLinha[] = []
  const tarefas: Record<string, TarefaDaLinha> = {}

  if (!brutos) {
    historico.filter((h) => h.evento !== 'tarefa').forEach((h, n) => passado.push(item({ quem: h.quem }, { id: `h:${n}`, tipo: 'caso', quando: h.em || null, titulo: textoEvento(h), detalhe: null, rotulo: 'Caso' })))
  }

  for (const b of brutos ?? []) {
    const tipo = String(b.tipo ?? '') as TipoEvento
    const id = String(b.id ?? '')
    if (tipo === 'caso') {
      // Ligar ou soltar uma tarefa fica só no histórico do banco: a tarefa aparece na data em que foi lançada.
      if (String(b.evento ?? '') === 'tarefa') continue
      const h: EventoHistorico = { evento: String(b.evento ?? ''), de: txt(b.de), para: txt(b.para), detalhe: txt(b.detalhe), quem: txt(b.quem), em: String(b.quando ?? '') }
      passado.push(item(b, { id, tipo, quando: txt(b.quando), titulo: textoEvento(h), detalhe: null, rotulo: 'Caso' }))
    } else if (tipo === 'tarefa' || tipo === 'prazo') {
      const titulo = String(b.titulo ?? 'Tarefa')
      const prazo = txt(b.prazo)
      const tid = txt(b.tarefa_id) ?? id
      tarefas[tid] = { id: tid, tipoId: txt(b.tipo_id), titulo, detalhe: txt(b.detalhe), prazo, fatal: tipo === 'prazo', responsavel: txt(b.quem), conferidoPor: txt(b.conferido_por), conferidoEm: txt(b.conferido_em) }
      const criada = txt(b.criada_em)
      if (criada) passado.push(item(b, { id: `${id}:c`, tipo, quando: criada, titulo, rotulo: tipo === 'prazo' ? 'Prazo cadastrado' : 'Tarefa criada', tarefaId: tid }))
      if (b.situacao === 'feita') {
        const fim = txt(b.concluida_em)
        if (fim) passado.push(item(b, { id: `${id}:f`, tipo, quando: fim, titulo, rotulo: tipo === 'prazo' ? 'Prazo cumprido' : 'Tarefa concluída', tarefaId: tid }))
      } else if (b.situacao === 'aberta' || b.situacao == null) {
        proximos.push(item(b, { id, tipo, quando: prazo, diaInteiro: ehDia(prazo), titulo, rotulo: tipo === 'prazo' ? 'Prazo fatal' : txt(b.tipo_nome) ?? (prazo ? 'Tarefa' : 'Tarefa sem data'), atrasado: !!prazo && prazo < hoje, tarefaId: tid }))
      }
    } else if (tipo === 'publicacao' || tipo === 'andamento') {
      passado.push(item(b, { id, tipo, quando: txt(b.quando), titulo: String(b.titulo ?? ROTULO_TIPO[tipo]), rotulo: ROTULO_TIPO[tipo] }))
    } else if (tipo === 'pericia' || tipo === 'audiencia') {
      const q = txt(b.quando)
      const i = item(b, { id, tipo, quando: q, titulo: String(b.titulo ?? ROTULO_TIPO[tipo]), rotulo: ROTULO_TIPO[tipo] })
      ;(q && Date.parse(q) >= agora.getTime() - 3 * 3600_000 ? proximos : passado).push(i)
    } else if (tipo === 'honorario') {
      const titulo = String(b.titulo ?? 'Parcela')
      const pago = txt(b.pago_em)
      const venc = txt(b.prazo)
      if (pago) passado.push(item(b, { id, tipo, quando: pago, diaInteiro: ehDia(pago), titulo, rotulo: 'Parcela paga' }))
      else if (venc) proximos.push(item(b, { id, tipo, quando: venc, diaInteiro: ehDia(venc), titulo, rotulo: 'Parcela vence', atrasado: venc < hoje }))
    }
  }

  proximos.sort((a, b) => Number(b.atrasado) - Number(a.atrasado) || instante(a) - instante(b) || a.titulo.localeCompare(b.titulo))
  passado.sort((a, b) => instante(b) - instante(a) || a.id.localeCompare(b.id))
  return { proximos, passado, tarefas, processoId }
}

export function filtrarLinha(lista: ItemLinha[], filtro: FiltroLinha): ItemLinha[] {
  const f = FILTROS_LINHA.find((x) => x.id === filtro)
  if (!f || !f.tipos.length) return lista
  return lista.filter((i) => f.tipos.includes(i.tipo))
}

/** Só os filtros que têm algo para mostrar (mais o "Tudo"). */
export function filtrosComItens(lista: ItemLinha[]): typeof FILTROS_LINHA {
  return FILTROS_LINHA.filter((f) => !f.tipos.length || lista.some((i) => f.tipos.includes(i.tipo)))
}

const DIA_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

/** Data para a tela: "21/11/2026", com hora quando houver ("21/11/2026 às 14:00"). */
export function dataDoItem(i: ItemLinha, semana = false): string {
  if (!i.quando) return 'Sem data'
  if (i.diaInteiro) {
    const [a, m, d] = i.quando.split('-')
    const ds = semana ? `${DIA_SEMANA[new Date(Date.UTC(+a, +m - 1, +d)).getUTCDay()]}, ` : ''
    return `${ds}${d}/${m}/${a}`
  }
  const dt = new Date(i.quando)
  if (Number.isNaN(dt.getTime())) return ''
  const dia = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', ...(semana ? { weekday: 'short' } : {}) }).format(dt).replace('.', '')
  const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(dt)
  return `${dia} às ${hora}`
}

/** Agrupa o passado por mês ("dezembro de 2026"), mantendo a ordem. */
export function porMes(lista: ItemLinha[]): { mes: string; itens: ItemLinha[] }[] {
  const fora: { mes: string; itens: ItemLinha[] }[] = []
  const fmt = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', month: 'long', year: 'numeric' })
  for (const i of lista) {
    const t = instante(i)
    const mes = Number.isFinite(t) ? fmt.format(new Date(t)) : 'Sem data'
    const ult = fora[fora.length - 1]
    if (ult && ult.mes === mes) ult.itens.push(i)
    else fora.push({ mes, itens: [i] })
  }
  return fora
}
