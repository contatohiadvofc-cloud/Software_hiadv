/**
 * Perícia médica com cadastro de peritos (hiadv86).
 * O escritório cadastra os peritos com quem trabalha; o app compara a especialidade com os CIDs do caso,
 * guarda o preparo, avalia o laudo e soma o histórico de cada perito. Decisão de impugnar é do advogado.
 */

export const ESPECIALIDADES = [
  { id: 'ortopedia', rotulo: 'Ortopedia e Traumatologia' },
  { id: 'cirurgia_mao', rotulo: 'Cirurgia da Mão' },
  { id: 'medicina_trabalho', rotulo: 'Medicina do Trabalho' },
  { id: 'pericia_medica', rotulo: 'Medicina Legal e Perícia Médica' },
  { id: 'clinica_medica', rotulo: 'Clínica Médica' },
  { id: 'neurologia', rotulo: 'Neurologia' },
  { id: 'neurocirurgia', rotulo: 'Neurocirurgia' },
  { id: 'psiquiatria', rotulo: 'Psiquiatria' },
  { id: 'reumatologia', rotulo: 'Reumatologia' },
  { id: 'fisiatria', rotulo: 'Medicina Física e Reabilitação' },
  { id: 'oftalmologia', rotulo: 'Oftalmologia' },
  { id: 'otorrino', rotulo: 'Otorrinolaringologia' },
  { id: 'cardiologia', rotulo: 'Cardiologia' },
  { id: 'angiologia', rotulo: 'Angiologia e Cirurgia Vascular' },
  { id: 'pneumologia', rotulo: 'Pneumologia' },
  { id: 'oncologia', rotulo: 'Oncologia' },
  { id: 'dermatologia', rotulo: 'Dermatologia' },
  { id: 'cirurgia_plastica', rotulo: 'Cirurgia Plástica' },
  { id: 'endocrinologia', rotulo: 'Endocrinologia' },
  { id: 'infectologia', rotulo: 'Infectologia' },
  { id: 'outra', rotulo: 'Outra' },
] as const
export type Especialidade = (typeof ESPECIALIDADES)[number]['id']
const ROTULO = new Map<string, string>(ESPECIALIDADES.map((e) => [e.id, e.rotulo]))
export const rotuloEspecialidade = (id: string): string => ROTULO.get(id) ?? id

export type Perito = {
  id: string
  nome: string
  crm: string | null
  crmUf: string | null
  rqe: string | null
  especialidades: string[]
  atuacao: string | null
  observacao: string | null
  ativo: boolean
  pericias: number
}

export type Conclusao = 'favoravel' | 'parcial' | 'desfavoravel'
export type Impugnacao = 'nao_impugnado' | 'pendente' | 'acolhida' | 'rejeitada'
export type TarefaPericia = 'impugnar_nomeacao' | 'quesitos' | 'assistente' | 'manifestar_laudo'
export type Justica = 'federal' | 'estadual'

export const CONCLUSOES: { id: Conclusao; rotulo: string }[] = [
  { id: 'favoravel', rotulo: 'Favorável' }, { id: 'parcial', rotulo: 'Parcial' }, { id: 'desfavoravel', rotulo: 'Desfavorável' },
]
export const IMPUGNACOES: { id: Impugnacao; rotulo: string }[] = [
  { id: 'nao_impugnado', rotulo: 'Não impugnado' }, { id: 'pendente', rotulo: 'Impugnação pendente' },
  { id: 'acolhida', rotulo: 'Impugnação acolhida' }, { id: 'rejeitada', rotulo: 'Impugnação rejeitada' },
]

/** Perguntas da avaliação do laudo (sim ou não). */
export const PERGUNTAS_LAUDO = [
  { id: 'respondeu_quesitos', rotulo: 'Respondeu a todos os quesitos' },
  { id: 'examinou_membro', rotulo: 'Examinou o membro ou a região afetada' },
  { id: 'conclusao_coerente', rotulo: 'A conclusão bate com os achados do exame' },
  { id: 'considerou_exames', rotulo: 'Considerou os exames e laudos do processo' },
  { id: 'analisou_profissao', rotulo: 'Analisou a profissão do segurado' },
] as const
export type PerguntaLaudo = (typeof PERGUNTAS_LAUDO)[number]['id']

/** Preparo da perícia: o que o escritório faz e o que o cliente leva. */
export const ITENS_PREPARO = [
  { id: 'quesitos', rotulo: 'Quesitos apresentados', grupo: 'escritorio' },
  { id: 'assistente', rotulo: 'Assistente técnico indicado', grupo: 'escritorio' },
  { id: 'orientado', rotulo: 'Cliente orientado sobre a perícia', grupo: 'escritorio' },
  { id: 'exames', rotulo: 'Exames de imagem', grupo: 'cliente' },
  { id: 'laudos', rotulo: 'Laudos e atestados médicos', grupo: 'cliente' },
  { id: 'receitas', rotulo: 'Receitas e remédios em uso', grupo: 'cliente' },
  { id: 'cat', rotulo: 'CAT (comunicação de acidente)', grupo: 'cliente' },
] as const
export type ItemPreparo = (typeof ITENS_PREPARO)[number]['id']

export const TAREFAS_PERICIA: Record<TarefaPericia, { rotulo: string; base: string }> = {
  impugnar_nomeacao: { rotulo: 'Avaliar impugnação da nomeação', base: 'CPC, arts. 465 e 468, I' },
  quesitos: { rotulo: 'Apresentar quesitos', base: 'CPC, art. 465, § 1º, III' },
  assistente: { rotulo: 'Indicar assistente técnico', base: 'CPC, art. 465, § 1º, II' },
  manifestar_laudo: { rotulo: 'Manifestar sobre o laudo', base: 'CPC, art. 477, § 1º' },
}
/** Prazo padrão das tarefas da perícia, em dias úteis (CPC, arts. 219, 465, § 1º, e 477, § 1º). O escritório pode mudar. */
export const DIAS_PADRAO = 15

export type PericiaFicha = {
  id: string
  tipo: string
  dataHora: string
  status: string | null
  casoId: string | null
  /** área do caso; no administrativo (INSS) não há nomeação nem prazos do CPC */
  area: string | null
  peritoId: string | null
  vara: string | null
  justica: Justica | null
  cids: string[]
  cidsSugeridos: string[]
  nomeacaoIntimadaEm: string | null
  preparo: Partial<Record<ItemPreparo, boolean>>
  /** marcado sozinho pelo servidor (só leitura): "Tarefa concluída" ou o nome do arquivo anexado ao caso */
  preparoAuto: Partial<Record<ItemPreparo, string>>
  laudoEntregueEm: string | null
  laudoIntimadoEm: string | null
  conclusao: Conclusao | null
  avaliacao: Partial<Record<PerguntaLaudo, boolean>> & { nota?: string | null }
  impugnacao: Impugnacao | null
  tarefas: { tipo: TarefaPericia; id: string; prazo: string | null; status: string }[]
}

/** Uma perícia com perito, base do painel e da lista "Laudos do mesmo perito". */
export type LinhaPerito = {
  id: string
  peritoId: string
  vara: string | null
  dataHora: string
  casoId: string | null
  cliente: string | null
  cids: string[]
  entregueEm: string | null
  conclusao: Conclusao | null
  avaliacao: Partial<Record<PerguntaLaudo, boolean>> | null
  impugnacao: Impugnacao | null
}

// ------------------------------------------------------------------ CID

/** "s82.1" ou "S821" → "S82.1"; "M75" → "M75"; inválido → null. */
export function normalizarCid(t: string): string | null {
  const s = t.trim().toUpperCase().replace(/\s+/g, '')
  const m = s.match(/^([A-Z])(\d{2})(?:\.?([0-9A-Z]{1,2}))?$/)
  if (!m) return null
  return m[3] ? `${m[1]}${m[2]}.${m[3]}` : `${m[1]}${m[2]}`
}

/** Lê "S82.1, M75; G56" (vírgula, ponto e vírgula, barra ou espaço) e devolve os válidos (sem repetir) e os que não deu para ler. */
export function lerCids(texto: string): { cids: string[]; invalidos: string[] } {
  const cids: string[] = [], invalidos: string[] = []
  for (const parte of texto.split(/[\s;,/]+/)) {
    const p = parte.trim()
    if (!p) continue
    const c = normalizarCid(p)
    if (!c) invalidos.push(p)
    else if (!cids.includes(c)) cids.push(c)
  }
  return { cids, invalidos }
}

/**
 * Especialidades que costumam examinar o CID (CID-10, por capítulo e por alguns grupos).
 * É uma referência para o aviso, não regra: a jurisprudência não exige especialista em todo caso.
 */
export function especialidadesDoCid(cid: string): Especialidade[] {
  const c = normalizarCid(cid)
  if (!c) return []
  const letra = c[0], n = Number(c.slice(1, 3))
  const entre = (a: number, b: number) => n >= a && n <= b
  switch (letra) {
    case 'A': case 'B': return ['infectologia', 'clinica_medica']
    case 'C': return ['oncologia']
    case 'D': return n <= 48 ? ['oncologia'] : ['clinica_medica']
    case 'E': return ['endocrinologia', 'clinica_medica']
    case 'F': return ['psiquiatria']
    case 'G':
      if (n === 56 || n === 57) return ['ortopedia', 'cirurgia_mao', 'neurologia'] // túnel do carpo e outras mononeuropatias
      if (n === 54 || n === 55) return ['ortopedia', 'neurologia', 'neurocirurgia', 'fisiatria'] // raízes e plexos
      return ['neurologia', 'neurocirurgia']
    case 'H': return n <= 59 ? ['oftalmologia'] : ['otorrino']
    case 'I': return entre(70, 89) ? ['angiologia', 'cardiologia'] : ['cardiologia']
    case 'J': return ['pneumologia']
    case 'L': return ['dermatologia']
    case 'M':
      if (entre(5, 14) || entre(30, 36)) return ['reumatologia', 'ortopedia']
      if (n === 79) return ['reumatologia', 'fisiatria', 'ortopedia']
      return ['ortopedia', 'fisiatria', 'reumatologia']
    case 'S':
      if (n === 5) return ['oftalmologia']
      if (n === 6) return ['neurologia', 'neurocirurgia']
      if (n === 14 || n === 24 || n === 34) return ['neurocirurgia', 'neurologia', 'ortopedia']
      if (entre(60, 69)) return ['ortopedia', 'cirurgia_mao']
      return ['ortopedia']
    case 'T':
      if (entre(20, 32)) return ['cirurgia_plastica', 'dermatologia']
      if (entre(0, 14) || entre(90, 94)) return ['ortopedia']
      return []
    default: return []
  }
}

export type ConferenciaEspecialidade =
  | { situacao: 'sem_dados' }
  | { situacao: 'bate'; comum: string[] }
  | { situacao: 'diferente'; esperadas: string[] }

/** O perito tem alguma das especialidades que os CIDs pedem? Sem perito, sem CID ou sem especialidade: sem dados. */
export function conferirEspecialidade(especialidadesPerito: string[], cids: string[]): ConferenciaEspecialidade {
  const esperadas: string[] = []
  for (const c of cids) for (const e of especialidadesDoCid(c)) if (!esperadas.includes(e)) esperadas.push(e)
  if (esperadas.length === 0 || especialidadesPerito.length === 0) return { situacao: 'sem_dados' }
  const comum = especialidadesPerito.filter((e) => esperadas.includes(e))
  return comum.length > 0 ? { situacao: 'bate', comum } : { situacao: 'diferente', esperadas }
}

// ------------------------------------------------------------------ laudo e painel

/** Quantos "sim" nas perguntas respondidas; null se nada foi respondido. */
export function notaLaudo(av: Partial<Record<PerguntaLaudo, boolean>> | null | undefined): { sim: number; total: number } | null {
  if (!av) return null
  let sim = 0, total = 0
  for (const p of PERGUNTAS_LAUDO) { const v = av[p.id]; if (typeof v === 'boolean') { total++; if (v) sim++ } }
  return total === 0 ? null : { sim, total }
}

const DIA = 86_400_000
/** Dias corridos entre a perícia e a entrega do laudo. */
export function diasAteLaudo(dataHora: string, entregueEm: string | null): number | null {
  if (!entregueEm) return null
  const ini = Date.UTC(Number(dataHora.slice(0, 4)), Number(dataHora.slice(5, 7)) - 1, Number(dataHora.slice(8, 10)))
  const fim = Date.UTC(Number(entregueEm.slice(0, 4)), Number(entregueEm.slice(5, 7)) - 1, Number(entregueEm.slice(8, 10)))
  const d = Math.round((fim - ini) / DIA)
  return d >= 0 ? d : null
}

export type ResumoPerito = {
  perito: Perito
  pericias: number
  laudos: number
  favoraveis: number
  parciais: number
  desfavoraveis: number
  /** % de laudos favoráveis (parcial conta meio); null sem laudo */
  taxaFavoravel: number | null
  diasMedios: number | null
  /** % de "sim" nas avaliações; null sem avaliação */
  qualidade: number | null
  impugnadas: number
  acolhidas: number
}

/** Soma o histórico de cada perito; com vara, só as perícias daquela vara. Mais perícias primeiro. */
export function resumirPeritos(peritos: Perito[], linhas: LinhaPerito[], vara: string | null = null): ResumoPerito[] {
  const out: ResumoPerito[] = []
  for (const perito of peritos) {
    const ls = linhas.filter((l) => l.peritoId === perito.id && (!vara || l.vara === vara))
    if (vara && ls.length === 0) continue
    const comLaudo = ls.filter((l) => l.conclusao)
    const fav = comLaudo.filter((l) => l.conclusao === 'favoravel').length
    const par = comLaudo.filter((l) => l.conclusao === 'parcial').length
    const dias = ls.map((l) => diasAteLaudo(l.dataHora, l.entregueEm)).filter((d): d is number => d !== null)
    let sim = 0, total = 0
    for (const l of ls) { const n = notaLaudo(l.avaliacao); if (n) { sim += n.sim; total += n.total } }
    const impugnadas = ls.filter((l) => l.impugnacao === 'acolhida' || l.impugnacao === 'rejeitada' || l.impugnacao === 'pendente').length
    out.push({
      perito, pericias: ls.length, laudos: comLaudo.length, favoraveis: fav, parciais: par, desfavoraveis: comLaudo.length - fav - par,
      taxaFavoravel: comLaudo.length ? Math.round(((fav + par / 2) / comLaudo.length) * 100) : null,
      diasMedios: dias.length ? Math.round(dias.reduce((a, b) => a + b, 0) / dias.length) : null,
      qualidade: total ? Math.round((sim / total) * 100) : null,
      impugnadas, acolhidas: ls.filter((l) => l.impugnacao === 'acolhida').length,
    })
  }
  return out.sort((a, b) => b.pericias - a.pericias || a.perito.nome.localeCompare(b.perito.nome))
}

export function varasDe(linhas: LinhaPerito[]): string[] {
  return [...new Set(linhas.map((l) => l.vara).filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b))
}

/** Outras perícias do mesmo perito com laudo, para usar como prova emprestada. Mais recentes primeiro. */
export function laudosDoMesmoPerito(linhas: LinhaPerito[], peritoId: string | null, periciaId: string): LinhaPerito[] {
  if (!peritoId) return []
  return linhas.filter((l) => l.peritoId === peritoId && l.id !== periciaId && l.conclusao)
    .sort((a, b) => b.dataHora.localeCompare(a.dataHora))
}

// ------------------------------------------------------------------ cadastro

export type RascunhoPerito = { id?: string; nome: string; crm: string; crmUf: string; rqe: string; especialidades: string[]; atuacao: string; observacao: string; ativo?: boolean }

export function validarPerito(r: RascunhoPerito): string | null {
  if (r.nome.trim().length < 2) return 'Informe o nome do perito.'
  if (r.nome.length > 160) return 'O nome passou de 160 caracteres.'
  const crm = r.crm.replace(/\D/g, '')
  if (r.crm.trim() && (crm.length === 0 || crm.length > 10)) return 'O CRM tem só números (até 10).'
  if (crm && !/^[A-Za-z]{2}$/.test(r.crmUf.trim())) return 'Escolha a UF do CRM.'
  if (r.especialidades.length === 0) return 'Marque ao menos uma especialidade.'
  if (r.atuacao.length > 300) return 'Onde atua: até 300 caracteres.'
  if (r.observacao.length > 1000) return 'Observação: até 1000 caracteres.'
  return null
}

/** Perícia judicial: vale a nomeação pelo juiz e os prazos do CPC. Sem área, trata como judicial. */
export const ehJudicial = (f: Pick<PericiaFicha, 'area'>): boolean => f.area !== 'administrativo'

export const crmTela = (p: Pick<Perito, 'crm' | 'crmUf'>): string | null => (p.crm ? `CRM ${p.crmUf ?? ''} ${p.crm}`.replace(/\s+/g, ' ') : null)

// ------------------------------------------------------------------ leitura do servidor

type J = Record<string, unknown>
const txt = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
const lista = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const bools = <K extends string>(v: unknown, chaves: readonly { id: K }[]): Partial<Record<K, boolean>> => {
  const o: Partial<Record<K, boolean>> = {}
  if (v && typeof v === 'object') for (const { id } of chaves) { const b = (v as J)[id]; if (typeof b === 'boolean') o[id] = b }
  return o
}
const textos = <K extends string>(v: unknown, chaves: readonly { id: K }[]): Partial<Record<K, string>> => {
  const o: Partial<Record<K, string>> = {}
  if (v && typeof v === 'object') for (const { id } of chaves) { const t = (v as J)[id]; if (typeof t === 'string' && t.trim()) o[id] = t.trim().slice(0, 160) }
  return o
}
const umDe = <T extends string>(v: unknown, ok: readonly T[]): T | null => (typeof v === 'string' && (ok as readonly string[]).includes(v) ? (v as T) : null)
const CONCL = ['favoravel', 'parcial', 'desfavoravel'] as const
const IMPUG = ['nao_impugnado', 'pendente', 'acolhida', 'rejeitada'] as const
const TAREF = ['impugnar_nomeacao', 'quesitos', 'assistente', 'manifestar_laudo'] as const

export function lerPerito(x: J): Perito {
  return {
    id: String(x.id), nome: String(x.nome ?? ''), crm: txt(x.crm), crmUf: txt(x.crm_uf), rqe: txt(x.rqe), especialidades: lista(x.especialidades),
    atuacao: txt(x.atuacao), observacao: txt(x.observacao), ativo: x.ativo !== false, pericias: Number(x.pericias ?? 0) || 0,
  }
}

export function lerPericiaFicha(x: J): PericiaFicha {
  const av = (x.laudo_avaliacao && typeof x.laudo_avaliacao === 'object' ? x.laudo_avaliacao : {}) as J
  return {
    id: String(x.id), tipo: String(x.tipo ?? ''), dataHora: String(x.data_hora ?? ''), status: txt(x.status), casoId: txt(x.caso_id), area: txt(x.area),
    peritoId: txt(x.perito_id), vara: txt(x.vara), justica: umDe(x.justica, ['federal', 'estadual'] as const),
    cids: lista(x.cids), cidsSugeridos: lista(x.cids_sugeridos), nomeacaoIntimadaEm: txt(x.nomeacao_intimada_em),
    preparo: bools(x.preparo, ITENS_PREPARO), preparoAuto: textos(x.preparo_auto, ITENS_PREPARO), laudoEntregueEm: txt(x.laudo_entregue_em), laudoIntimadoEm: txt(x.laudo_intimado_em),
    conclusao: umDe(x.laudo_conclusao, CONCL), avaliacao: { ...bools(av, PERGUNTAS_LAUDO), nota: txt(av.nota) }, impugnacao: umDe(x.impugnacao_resultado, IMPUG),
    tarefas: (Array.isArray(x.tarefas) ? (x.tarefas as J[]) : []).flatMap((t) => {
      const tipo = umDe(t.tipo, TAREF)
      return tipo ? [{ tipo, id: String(t.id), prazo: txt(t.prazo), status: String(t.status ?? 'aberta') }] : []
    }),
  }
}

export function lerLinhaPerito(x: J): LinhaPerito {
  return {
    id: String(x.id), peritoId: String(x.perito_id), vara: txt(x.vara), dataHora: String(x.data_hora ?? ''), casoId: txt(x.caso_id), cliente: txt(x.cliente),
    cids: lista(x.cids), entregueEm: txt(x.entregue_em), conclusao: umDe(x.conclusao, CONCL),
    avaliacao: x.avaliacao && typeof x.avaliacao === 'object' ? bools(x.avaliacao, PERGUNTAS_LAUDO) : null, impugnacao: umDe(x.impugnacao, IMPUG),
  }
}

/** Item do preparo feito: marcado à mão ou marcado sozinho (tarefa concluída, documento anexado ao caso). */
export const preparoFeito = (f: Pick<PericiaFicha, 'preparoAuto'>, marcados: Partial<Record<ItemPreparo, boolean>>, id: ItemPreparo): boolean =>
  !!marcados[id] || !!f.preparoAuto[id]

// ------------------------------------------------------------------ leitura do laudo pela IA

export { INSTRUCAO_LAUDO, MAX_PDF_LAUDO } from './iaPrompts'

/** Sugestão da IA para a avaliação do laudo. Só preenche o formulário: o advogado confere e salva. */
export type SugestaoLaudo = {
  conclusao: Conclusao | null
  resumo: string
  respostas: Partial<Record<PerguntaLaudo, boolean>>
  /** por que a IA respondeu assim (trecho ou motivo curto), para conferir */
  motivos: Partial<Record<PerguntaLaudo, string>>
}


const PERGUNTA_IA = {
  type: 'object', additionalProperties: false, required: ['resposta', 'motivo'],
  properties: { resposta: { type: 'string', enum: ['sim', 'nao', 'incerto'] }, motivo: { type: 'string' } },
}
/** Formato que a IA precisa devolver (structured outputs da API da Claude). */
export const ESQUEMA_LAUDO = {
  type: 'object', additionalProperties: false, required: ['conclusao', 'resumo', 'perguntas'],
  properties: {
    conclusao: { anyOf: [{ type: 'string', enum: ['favoravel', 'parcial', 'desfavoravel'] }, { type: 'null' }] },
    resumo: { type: 'string' },
    perguntas: {
      type: 'object', additionalProperties: false, required: PERGUNTAS_LAUDO.map((p) => p.id),
      properties: Object.fromEntries(PERGUNTAS_LAUDO.map((p) => [p.id, PERGUNTA_IA])),
    },
  },
}

/** Confere a resposta da IA campo a campo; o que vier fora do formato é descartado. */
export function lerSugestaoLaudo(v: unknown): SugestaoLaudo {
  if (!v || typeof v !== 'object') throw new Error('A IA respondeu fora do formato. Tente de novo.')
  const x = v as J
  const per = (x.perguntas && typeof x.perguntas === 'object' ? x.perguntas : {}) as J
  const respostas: SugestaoLaudo['respostas'] = {}
  const motivos: SugestaoLaudo['motivos'] = {}
  for (const { id } of PERGUNTAS_LAUDO) {
    const item = (per[id] && typeof per[id] === 'object' ? per[id] : {}) as J
    if (item.resposta === 'sim') respostas[id] = true
    else if (item.resposta === 'nao') respostas[id] = false
    const m = typeof item.motivo === 'string' ? item.motivo.replace(/\s+/g, ' ').trim().slice(0, 200) : ''
    if (m) motivos[id] = m
  }
  const resumo = typeof x.resumo === 'string' ? x.resumo.replace(/\s+/g, ' ').trim().slice(0, 400) : ''
  return { conclusao: umDe(x.conclusao, CONCL), resumo, respostas, motivos }
}

