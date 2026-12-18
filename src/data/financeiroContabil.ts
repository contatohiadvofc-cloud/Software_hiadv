// DRE, fechamento do mês, planilha do contador e NFS-e (hiadv70). Regime de caixa: conta o que foi recebido e pago.

export type SentidoFin = 'entrada' | 'saida'
export type GrupoDre = 'receita' | 'imposto' | 'despesa'
export type CategoriaFin = { id: string; nome: string; sentido: SentidoFin; grupo: GrupoDre; ativo: boolean }
export type LinhaDre = { mes: string; sentido: SentidoFin; categoria: string; grupo: GrupoDre; total: number; qtd: number }
export type FechamentoMes = { mes: string; fechadoPor: string; fechadoEm: string; recebido: number; pago: number; pendentes: number }
export type PreviaFechamento = { recebido: number; pago: number; pendentes: number; fechado: boolean; pode: boolean }
export type LinhaContador = {
  data: string; vencimento: string; sentido: SentidoFin; categoria: string; grupo: GrupoDre; descricao: string
  cliente: string | null; documento: string | null; valor: number; forma: string; nota: string | null
}

export const GRUPO_ROTULO: Record<GrupoDre, string> = { receita: 'Receitas', imposto: 'Impostos e taxas', despesa: 'Despesas' }

const r2 = (v: number) => Math.round(v * 100) / 100

export type ItemDre = { categoria: string; total: number }
export type Dre = {
  receitas: ItemDre[]; impostos: ItemDre[]; despesas: ItemDre[]
  receitaBruta: number; totalImpostos: number; receitaLiquida: number; totalDespesas: number; resultado: number
  /** Resultado sobre a receita bruta, em %. null sem receita. */
  margem: number | null
}

/** Monta o DRE do mês (AAAA-MM) ou do período inteiro (mes = null), maior valor primeiro em cada grupo. */
export function montarDre(linhas: LinhaDre[], mes: string | null): Dre {
  const doPeriodo = mes ? linhas.filter((l) => l.mes === mes) : linhas
  const somar = (g: GrupoDre): ItemDre[] => {
    const m = new Map<string, number>()
    for (const l of doPeriodo) if (l.grupo === g) m.set(l.categoria, (m.get(l.categoria) ?? 0) + l.total)
    return [...m.entries()].map(([categoria, total]) => ({ categoria, total: r2(total) })).sort((a, b) => b.total - a.total || a.categoria.localeCompare(b.categoria))
  }
  const receitas = somar('receita'), impostos = somar('imposto'), despesas = somar('despesa')
  const tot = (xs: ItemDre[]) => r2(xs.reduce((s, x) => s + x.total, 0))
  const receitaBruta = tot(receitas), totalImpostos = tot(impostos), totalDespesas = tot(despesas)
  const receitaLiquida = r2(receitaBruta - totalImpostos)
  const resultado = r2(receitaLiquida - totalDespesas)
  return { receitas, impostos, despesas, receitaBruta, totalImpostos, receitaLiquida, totalDespesas, resultado, margem: receitaBruta > 0 ? Math.round((resultado / receitaBruta) * 1000) / 10 : null }
}

/** Resultado mês a mês do período, para a linha do ano. */
export function resultadoPorMes(linhas: LinhaDre[]): { mes: string; entradas: number; saidas: number; resultado: number }[] {
  const m = new Map<string, { entradas: number; saidas: number }>()
  for (const l of linhas) {
    const x = m.get(l.mes) ?? { entradas: 0, saidas: 0 }
    if (l.sentido === 'entrada') x.entradas += l.total; else x.saidas += l.total
    m.set(l.mes, x)
  }
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([mes, x]) => ({ mes, entradas: r2(x.entradas), saidas: r2(x.saidas), resultado: r2(x.entradas - x.saidas) }))
}

/** Categorias que aparecem no formulário: ativas, do sentido escolhido, mais a etiqueta atual se ela não estiver na lista. */
export function opcoesCategoria(cats: CategoriaFin[], sentido: SentidoFin, atual = ''): string[] {
  const nomes = cats.filter((c) => c.sentido === sentido && c.ativo).map((c) => c.nome)
  const a = atual.trim()
  return a && !nomes.some((n) => n.toLowerCase() === a.toLowerCase()) ? [...nomes, a] : nomes
}

export function validarCategoria(nome: string): string | null {
  const n = nome.trim()
  if (n.length < 2 || n.length > 40) return 'Nome com 2 a 40 letras.'
  return null
}

/** O mês (AAAA-MM) está fechado? */
export const mesFechado = (fechados: FechamentoMes[], mes: string) => fechados.some((f) => f.mes === mes)

/** Só mês que já terminou pode ser fechado. */
export const mesPodeFechar = (mes: string, hoje: string) => mes < hoje.slice(0, 7)

// ---------------------------------------------------------------- Planilha do contador
const dataBr = (d: string) => (/^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '')
const valorBr = (v: number) => v.toFixed(2).replace('.', ',')
function docBr(d: string | null): string {
  const x = (d ?? '').replace(/\D/g, '')
  if (x.length === 11) return `${x.slice(0, 3)}.${x.slice(3, 6)}.${x.slice(6, 9)}-${x.slice(9)}`
  if (x.length === 14) return `${x.slice(0, 2)}.${x.slice(2, 5)}.${x.slice(5, 8)}/${x.slice(8, 12)}-${x.slice(12)}`
  return ''
}
/** Célula segura para Excel: aspas dobradas e sem fórmula (=, +, -, @ no início viram texto). */
function celula(t: string): string {
  let s = String(t ?? '').replace(/[\r\n]+/g, ' ')
  if (/^(?:[=+@\t]|-(?![\d,]+$))/.test(s)) s = `'${s}`
  return /[;"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export const CABECALHO_CONTADOR = ['Data', 'Tipo', 'Grupo', 'Categoria', 'Descrição', 'Cliente', 'CPF/CNPJ', 'Valor', 'Forma', 'Nota fiscal', 'Vencimento']

/** CSV com ponto e vírgula e BOM, que o Excel abre com acentos certos. Saída com valor negativo. */
export function csvContador(linhas: LinhaContador[]): string {
  const corpo = linhas.map((l) => [
    dataBr(l.data), l.sentido === 'entrada' ? 'Entrada' : 'Saída', GRUPO_ROTULO[l.grupo], l.categoria, l.descricao, l.cliente ?? '', docBr(l.documento),
    valorBr(l.sentido === 'saida' ? -l.valor : l.valor), l.forma, l.nota ?? '', dataBr(l.vencimento),
  ].map(celula).join(';'))
  return `\uFEFF${[CABECALHO_CONTADOR.join(';'), ...corpo].join('\r\n')}\r\n`
}

export const nomeArquivoContador = (de: string, ate: string, escritorio: string) =>
  `financeiro-${escritorio.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'escritorio'}-${de}-a-${ate}.csv`

// ---------------------------------------------------------------- NFS-e pelo Asaas do escritório
export type SituacaoNota = 'agendando' | 'agendada' | 'enviada' | 'emitida' | 'erro' | 'cancelando' | 'cancelada' | 'cancelamento_negado'
export type NotaParcela = {
  id: string; lancamentoId: string; ambiente: 'sandbox' | 'producao'; status: SituacaoNota; valor: number; descricao: string
  numero: string | null; linkPdf: string | null; linkXml: string | null; erro: string | null
}
export type NotasFin = { ligado: boolean; servico: string | null; descricao: string | null; iss: string | null; ambiente: 'sandbox' | 'producao' | null; itens: NotaParcela[] }
export const SEM_NOTAS: NotasFin = { ligado: false, servico: null, descricao: null, iss: null, ambiente: null, itens: [] }

export const SITUACAO_NOTA: Record<SituacaoNota, string> = {
  agendando: 'Enviando a nota…', agendada: 'Nota agendada', enviada: 'Nota na prefeitura', emitida: 'Nota emitida', erro: 'Nota não emitida',
  cancelando: 'Cancelando a nota…', cancelada: 'Nota cancelada', cancelamento_negado: 'Cancelamento recusado',
}

const VIVAS: SituacaoNota[] = ['agendando', 'agendada', 'enviada', 'emitida', 'cancelando', 'cancelamento_negado']
export const notaViva = (n: NotaParcela | undefined) => (n && VIVAS.includes(n.status) ? n : null)
export const notaCancelavel = (n: NotaParcela | undefined) => !!n && ['agendada', 'enviada', 'emitida', 'cancelamento_negado'].includes(n.status)

/** Por que a parcela não pode ter nota agora (ou null). O servidor confere tudo de novo. */
export function motivoSemNota(l: { sentido: SentidoFin; pagoEm: string | null; clienteId: string | null }, n: NotaParcela | undefined): string | null {
  if (l.sentido !== 'entrada') return 'Nota só de entrada.'
  if (!l.pagoEm) return 'Dê baixa na parcela antes de emitir a nota.'
  if (notaViva(n)) return 'Esta parcela já tem nota.'
  if (!l.clienteId) return 'Ligue a parcela a um cliente.'
  return null
}

/** Descrição sugerida para a nota: a padrão do escritório ou uma curta com a parcela. */
export function descricaoNota(padrao: string | null, titulo: string): string {
  const p = (padrao ?? '').trim()
  return p.length >= 5 ? p : `Honorários advocatícios · ${titulo}`.slice(0, 1000)
}

export const resumoNota = (n: NotaParcela) =>
  `${SITUACAO_NOTA[n.status]}${n.numero ? ` nº ${n.numero}` : ''}${n.ambiente === 'sandbox' ? ' (teste)' : ''}${n.status === 'erro' && n.erro ? `: ${n.erro}` : ''}`
