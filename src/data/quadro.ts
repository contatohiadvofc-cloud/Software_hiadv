import { valorParaTela, type CampoDef } from './campos'
export type Etapa = {
  status: string
  ordem: number
  final: boolean
  pedeMotivo: boolean
  /** Nome que o escritório deu (hiadv81). Sem ele, vale a chave capitalizada. */
  nome?: string
  /** Oculta pelo Gestor: sai do quadro e do "Mudar de etapa". */
  oculta?: boolean
  /** Criada pelo próprio escritório (só essas se excluem). */
  propria?: boolean
  /** Casos abertos e arquivados nesta etapa (só na tela de Configurações). */
  casos?: number
  arquivados?: number
}
/** As etapas de uma área como o escritório as vê (Configurações › Etapas do quadro). */
export type AreaEtapas = { area: string; nome: string; etapas: Etapa[] }
export type EdicaoEtapa = { area: string; status?: string; nome: string; final: boolean; pedeMotivo: boolean }
export type CasoCard = {
  id: string
  cliente: string
  status: string
  dias: number
  produto: string | null
  numeroCnj: string | null
  gateOk: number
  gateTotal: number
  /** Campos da área marcados para aparecer no cartão (já formatados). */
  destaques?: Array<{ rotulo: string; valor: string }>
  /** O que mais o cartão pode mostrar (hiadv87). Cada escritório escolhe o que aparece. */
  extra?: ExtraCartao
}
export type ExtraCartao = {
  responsavel?: string | null
  responsavelNome?: string | null
  /** Próximo prazo aberto do caso (AAAA-MM-DD) e se é fatal. */
  prazo?: string | null
  prazoFatal?: boolean
  tarefas?: number | null
  agendaTipo?: string | null
  agendaEm?: string | null
  telefone?: string | null
  nb?: string | null
  der?: string | null
  entrada?: string | null
}
export type Coluna = { etapa: Etapa; casos: CasoCard[] }
export type Quadro = {
  etapas: Etapa[]
  casos: CasoCard[]
  /** O que o cartão mostra, já resolvido (escolha do escritório ou o padrão). */
  itens?: string[]
}

/** Informações que o escritório pode pôr no cartão. O nome do cliente aparece sempre. */
export const CARTAO_ITENS: Array<{ chave: string; rotulo: string; padrao: boolean; so?: string[] }> = [
  { chave: 'produto', rotulo: 'Benefício ou tipo de ação', padrao: true },
  { chave: 'processo', rotulo: 'Número do processo', padrao: true },
  { chave: 'prazo', rotulo: 'Próximo prazo', padrao: true },
  { chave: 'responsavel', rotulo: 'Responsável', padrao: true },
  { chave: 'dias', rotulo: 'Dias na etapa', padrao: true },
  { chave: 'checklist', rotulo: 'Checklist', padrao: true },
  { chave: 'agenda', rotulo: 'Próxima perícia ou audiência', padrao: false },
  { chave: 'tarefas', rotulo: 'Tarefas abertas', padrao: false },
  { chave: 'telefone', rotulo: 'Telefone do cliente', padrao: false },
  { chave: 'nb', rotulo: 'NB', padrao: false, so: ['administrativo', 'judicial'] },
  { chave: 'der', rotulo: 'DER', padrao: false, so: ['administrativo', 'judicial'] },
  { chave: 'entrada', rotulo: 'Data de entrada', padrao: false },
]
export const CARTAO_MAX = 7
/** Campos da área que podem ir ao cartão (texto longo não cabe). */
export const camposParaCartao = (defs: CampoDef[]) => defs.filter((d) => d.tipo !== 'texto_longo').sort((a, b) => a.ordem - b.ordem)
/** Itens que a área oferece, na ordem em que o cartão os mostra. */
export function opcoesDoCartao(area: string, defs: CampoDef[]): Array<{ chave: string; rotulo: string }> {
  const base = CARTAO_ITENS.filter((i) => !i.so || i.so.includes(area))
  const campos = camposParaCartao(defs).map((d) => ({ chave: `campo:${d.chave}`, rotulo: d.rotulo }))
  return [...base.slice(0, 2), ...campos, ...base.slice(2)]
}
/**
 * Sem escolha salva: o padrão do app, até o limite. Primeiro o que o cartão já mostrava (benefício, processo, dias,
 * checklist e os campos marcados "no cartão"), depois o que é novo (prazo e responsável), para nada sumir.
 */
export function itensDoCartao(area: string, salvos: string[] | null | undefined, defs: CampoDef[]): string[] {
  const validos = new Set(opcoesDoCartao(area, defs).map((o) => o.chave))
  if (salvos) return salvos.filter((x) => validos.has(x)).slice(0, CARTAO_MAX)
  const campos = camposParaCartao(defs).filter((d) => d.noCartao).map((d) => `campo:${d.chave}`)
  const escolhidos = ['produto', 'processo', 'dias', 'checklist', ...campos, 'prazo', 'responsavel'].slice(0, CARTAO_MAX)
  return ordenarItens(area, defs, escolhidos)
}
/** Põe os itens escolhidos na ordem fixa do cartão. */
export const ordenarItens = (area: string, defs: CampoDef[], itens: string[]) => opcoesDoCartao(area, defs).map((o) => o.chave).filter((c) => itens.includes(c))

const dataBR = (iso: string) => { const [a, m, d] = iso.slice(0, 10).split('-'); return `${d}/${m}/${a}` }
const diaHoje = (agora: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora)
/** "Prazo amanhã", "Fatal em 3 dias"... Alerta em 3 dias ou menos (vencido incluído). */
export function textoPrazo(prazo: string, fatal: boolean, agora = new Date()): { texto: string; alerta: boolean; vencido: boolean } {
  const um = Date.UTC(+prazo.slice(0, 4), +prazo.slice(5, 7) - 1, +prazo.slice(8, 10))
  const h = diaHoje(agora); const hoje = Date.UTC(+h.slice(0, 4), +h.slice(5, 7) - 1, +h.slice(8, 10))
  const n = Math.round((um - hoje) / 86400000)
  const nome = fatal ? 'Fatal' : 'Prazo'
  const quando = n < 0 ? `vencido há ${-n} ${n === -1 ? 'dia' : 'dias'}` : n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n <= 7 ? `em ${n} dias` : dataBR(prazo)
  return { texto: `${nome} ${quando}`, alerta: n <= 3, vencido: n < 0 }
}
/** "Perícia 22/12 às 09:30" no horário de Brasília. */
export function textoAgenda(tipo: string, em: string): string {
  const d = new Date(em)
  const f = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d)
  const p = (t: string) => f.find((x) => x.type === t)?.value ?? ''
  return `${tipo} ${p('day')}/${p('month')} às ${p('hour')}:${p('minute')}`
}
export function iniciais(nome: string): string {
  const partes = nome.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean)
  return ((partes[0]?.[0] ?? '') + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase()
}
export { dataBR as dataDoCartao }

/** Distribui os casos nas colunas. Etapas finais (encerramento) ficam escondidas, salvo quando pedido. */
export function montarColunas(etapas: Etapa[], casos: CasoCard[], mostrarFinais: boolean): Coluna[] {
  const ordenadas = [...etapas].sort((a, b) => a.ordem - b.ordem)
  // Oculta some do quadro, a não ser que ainda tenha caso (o servidor não deixa ocultar com caso, mas nada some calado).
  const comCaso = new Set(casos.map((c) => c.status))
  const visiveis = ordenadas.filter((e) => (mostrarFinais || !e.final) && (!e.oculta || comCaso.has(e.status)))
  const cols: Coluna[] = visiveis.map((etapa) => ({ etapa, casos: [] }))
  const porStatus = new Map(cols.map((c) => [c.etapa.status, c]))
  const conhecidas = new Set(etapas.map((e) => e.status))
  for (const c of casos) {
    const col = porStatus.get(c.status)
    if (col) col.casos.push(c)
    else if (!conhecidas.has(c.status) && cols[0]) cols[0].casos.push(c) // etapa antiga: não deixa o caso sumir
  }
  for (const c of cols) c.casos.sort((a, b) => b.dias - a.dias || a.cliente.localeCompare(b.cliente))
  return cols
}

/** O que a mudança para a etapa exige: motivo (pede_motivo) e confirmação (etapa final, ação irreversível). */
export function exigenciaDaMudanca(destino: Etapa): { motivo: boolean; confirmar: boolean } {
  return { motivo: destino.pedeMotivo, confirmar: destino.final }
}

// Nomes que o escritório deu às etapas (hiadv81), por área. Preenchido sempre que as etapas são lidas do servidor.
const ROTULOS = new Map<string, string>()
const ROTULO_UNICO = new Map<string, string | null>()

const capitalizar = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Guarda os nomes do escritório para uma área. Etapa sem nome próprio usa a chave capitalizada. */
export function registrarRotulos(area: string, etapas: Pick<Etapa, 'status' | 'nome'>[]) {
  for (const e of etapas) {
    const rotulo = nomeDaEtapa(e)
    ROTULOS.set(`${area}|${e.status}`, rotulo)
    const antes = ROTULO_UNICO.get(e.status)
    ROTULO_UNICO.set(e.status, antes === undefined || antes === rotulo ? rotulo : null)
  }
}

/** Esquece os nomes guardados (troca de escritório e testes). */
export function limparRotulos() { ROTULOS.clear(); ROTULO_UNICO.clear() }

/** Nome que aparece na tela: o que o escritório deu ou, sem ele, a chave capitalizada. */
export function nomeDaEtapa(e: Pick<Etapa, 'status' | 'nome'>): string {
  const n = e.nome?.trim()
  return n && n !== e.status ? n : capitalizar(e.status)
}

/** Rótulo da etapa. Com a área, usa o nome do escritório; sem ela, só quando a chave tem um nome só em todas as áreas. */
export function rotuloEtapa(s: string, area?: string): string {
  const porArea = area ? ROTULOS.get(`${area}|${s}`) : undefined
  return porArea ?? ROTULO_UNICO.get(s) ?? capitalizar(s)
}

/** Erro de nome ao criar ou renomear (null quando está bom). */
export function validarNomeEtapa(nome: string, etapas: Etapa[], status?: string): string | null {
  const n = nome.trim().replace(/\s+/g, ' ')
  if (n.length < 2 || n.length > 40) return 'O nome da etapa tem de 2 a 40 letras.'
  if (etapas.some((e) => e.status !== status && nomeDaEtapa(e).toLowerCase() === n.toLowerCase())) return 'Já existe uma etapa com esse nome nesta área.'
  return null
}

/** Nova ordem ao subir (-1) ou descer (+1) uma etapa. Devolve a lista de chaves, ou null se não dá para mover. */
export function moverNaOrdem(etapas: Etapa[], status: string, passo: -1 | 1): string[] | null {
  const lista = [...etapas].sort((a, b) => a.ordem - b.ordem).map((e) => e.status)
  const i = lista.indexOf(status)
  const j = i + passo
  if (i < 0 || j < 0 || j >= lista.length) return null
  ;[lista[i], lista[j]] = [lista[j], lista[i]]
  return lista
}

/** O que impede ocultar ou excluir (null quando pode). */
export function bloqueioEtapa(e: Etapa, etapas: Etapa[], acao: 'ocultar' | 'excluir'): string | null {
  if (acao === 'excluir' && !e.propria) return 'As etapas padrão não se excluem; dá para ocultar.'
  const casos = (e.casos ?? 0) + (acao === 'excluir' ? e.arquivados ?? 0 : 0)
  if (casos > 0) return `${casos} ${casos === 1 ? 'caso está' : 'casos estão'} nesta etapa. Mova antes de ${acao}.`
  if (!e.final && !etapas.some((x) => x.status !== e.status && !x.final && !x.oculta)) return 'A área precisa de ao menos uma etapa aberta.'
  return null
}

/** Monta os destaques do cartão a partir dos campos do caso. Vazios ficam de fora. */
export function destaquesDoCartao(defs: CampoDef[], campos: Record<string, unknown> | null | undefined): Array<{ rotulo: string; valor: string }> {
  if (!campos) return []
  return defs.filter((d) => d.noCartao).sort((a, b) => a.ordem - b.ordem)
    .map((d) => ({ rotulo: d.rotulo, valor: valorParaTela(d, campos[d.chave]) }))
    .filter((x) => x.valor !== '–')
}
