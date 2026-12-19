import { diaSP } from './seuDia'

/** usuario: nome para chamar com @ (hiadv55); papel: master, colaborador, parceiro ou code. */
export type Pessoa = { email: string; nome: string; usuario?: string | null; papel?: string | null }
export type Tarefa = {
  id: string
  titulo: string
  detalhe: string | null
  /** AAAA-MM-DD; prazo fatal tem prioridade sobre o prazo comum */
  prazo: string | null
  fatal: boolean
  /** Prazo interno (de segurança), só quando há prazo fatal e ele vem antes. AAAA-MM-DD. */
  interno?: string | null
  responsavel: string | null
  clienteId?: string | null
  /** Caso a que a tarefa pertence (hiadv51). */
  casoId?: string | null
  /** Tipo padronizado do escritório (hiadv51, tarefa_tipos). */
  tipoId?: string | null
  /** Prioridade (hiadv62); null = normal. */
  prioridade?: 'alta' | 'normal' | 'baixa' | null
  /** Conferência do prazo fatal: quem conferiu (e-mail) e quando (ISO). */
  conferidoPor?: string | null
  conferidoEm?: string | null
}
export type EdicaoTarefa = { titulo: string; detalhe: string; prazo: string; responsavel: string }
export type NovaTarefa = { titulo: string; responsavel: string; prazo: string; detalhe: string; processoId?: string | null; /** o prazo é fatal (vem de intimação) */ fatal?: boolean; /** liga a tarefa a este caso (hiadv51) */ casoId?: string | null; /** tipo padronizado (hiadv51) */ tipoId?: string | null; /** prazo interno (antes do fatal); só vale com fatal */ interno?: string | null }
export type GruposTarefas = { atrasadas: Tarefa[]; hoje: Tarefa[]; semana: Tarefa[]; depois: Tarefa[]; semData: Tarefa[] }

function somaDias(dia: string, n: number): string {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10)
}

const ordem = (a: Tarefa, b: Tarefa) => (a.prazo ?? '').localeCompare(b.prazo ?? '') || Number(b.fatal) - Number(a.fatal) || a.titulo.localeCompare(b.titulo)

/** Diferente do Seu dia, aqui nada some: o que passa de 7 dias vai para "Mais adiante". */
export function agruparTarefas(lista: Tarefa[], agora: Date = new Date()): GruposTarefas {
  const hoje = diaSP(agora)
  const limite = somaDias(hoje, 7)
  const g: GruposTarefas = { atrasadas: [], hoje: [], semana: [], depois: [], semData: [] }
  for (const t of lista) {
    if (!t.prazo) g.semData.push(t)
    else if (t.prazo < hoje) g.atrasadas.push(t)
    else if (t.prazo === hoje) g.hoje.push(t)
    else if (t.prazo <= limite) g.semana.push(t)
    else g.depois.push(t)
  }
  for (const k of Object.keys(g) as Array<keyof GruposTarefas>) g[k].sort(ordem)
  return g
}

export function nomeDe(email: string | null, equipe: Pessoa[]): string {
  if (!email) return 'Equipe'
  return equipe.find((p) => p.email === email)?.nome.split(' ')[0] ?? email.split('@')[0]
}

/** Confere antes de enviar; o servidor confere de novo. */
export function validarNovaTarefa(n: NovaTarefa, hoje: string = diaSP(new Date())): string | null {
  if (n.titulo.trim().length < 2) return 'Escreva o que precisa ser feito.'
  if (n.titulo.trim().length > 200) return 'O título passa de 200 caracteres. Use o detalhe para o resto.'
  if (n.prazo && !/^\d{4}-\d{2}-\d{2}$/.test(n.prazo)) return 'Informe uma data válida.'
  if (n.prazo && n.prazo < somaDias(hoje, -365)) return 'A data parece errada (mais de um ano atrás).'
  return null
}

/** Novo prazo ao adiar: a partir do prazo atual, ou de hoje se a tarefa está atrasada ou sem data. */
export function prazoAdiado(prazo: string | null, dias: number, hoje: string = diaSP(new Date())): string {
  const base = prazo && prazo >= hoje ? prazo : hoje
  return somaDias(base, dias)
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Busca por título ou detalhe (sem acento); responsável = e-mail, '' para "sem responsável", null para todos. */
export function filtrarTarefas(lista: Tarefa[], busca: string, responsavel: string | null = null): Tarefa[] {
  const partes = semAcento(busca.trim()).split(/\s+/).filter(Boolean)
  return lista.filter((t) => {
    if (responsavel !== null && (t.responsavel ?? '') !== responsavel) return false
    if (!partes.length) return true
    const alvo = semAcento(`${t.titulo} ${t.detalhe ?? ''}`)
    return partes.every((p) => alvo.includes(p))
  })
}

/** Tarefas por dia (AAAA-MM-DD) para a visão calendário. */
/** No calendário, o prazo fatal com prazo interno aparece nos dois dias. */
export function tarefasPorDia(lista: Tarefa[]): Map<string, Tarefa[]> {
  const m = new Map<string, Tarefa[]>()
  const pôr = (dia: string, t: Tarefa) => m.set(dia, [...(m.get(dia) ?? []), t].sort(ordem))
  for (const t of lista) {
    if (t.prazo) pôr(t.prazo, t)
    if (t.fatal && t.interno && t.interno !== t.prazo) pôr(t.interno, t)
  }
  return m
}

/** Prazo interno lido do banco: a coluna prazo, quando há fatal e ela vem antes dele. */
export function internoDe(prazo: unknown, prazoFatal: unknown): string | null {
  const p = typeof prazo === 'string' ? prazo.slice(0, 10) : null
  const f = typeof prazoFatal === 'string' ? prazoFatal.slice(0, 10) : null
  return p && f && p < f ? p : null
}

const curta = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

/** "Interno 16/12 · Fatal 18/12" (ou só "Fatal 18/12"); vazio quando não é prazo fatal. */
export function datasDoPrazo(t: Pick<Tarefa, 'prazo' | 'fatal' | 'interno'>): string {
  if (!t.fatal || !t.prazo) return ''
  return t.interno && t.interno < t.prazo ? `Interno ${curta(t.interno)} · Fatal ${curta(t.prazo)}` : `Fatal ${curta(t.prazo)}`
}

/** O prazo interno não pode passar do fatal. */
export function validarInterno(interno: string, fatal: string | null): string | null {
  if (!interno || !fatal) return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(interno)) return 'Informe uma data válida.'
  return interno > fatal ? 'O prazo interno não pode passar da data do prazo fatal.' : null
}

/** Mesma validação da edição, com o campo que está errado (para marcar e focar). */
export function validarTarefaCampo(n: NovaTarefa, hoje?: string): { campo: 'titulo' | 'prazo'; mensagem: string } | null {
  const m = validarNovaTarefa(n, hoje)
  if (!m) return null
  return { campo: /data/i.test(m) ? 'prazo' : 'titulo', mensagem: m }
}

/** Caso a que uma tarefa pode pertencer (hiadv51, tarefa_vinculo). */
export type CasoVinculo = { id: string; produto: string | null; status: string; area: string; cliente: string }
export type VinculoTarefa = { caso: CasoVinculo | null; opcoes: CasoVinculo[] }

/** "CELSO DALMEDICO · Auxílio-acidente" */
export function rotuloCaso(c: CasoVinculo): string {
  return [c.cliente, c.produto ?? c.area].filter(Boolean).join(' · ')
}

/** Tipo de tarefa cadastrado pelo escritório (hiadv51). prazoDias = prazo sugerido em dias corridos a partir de hoje. */
export type TipoTarefa = { id: string; nome: string; prazoDias: number | null; responsavel: string | null; modelo: string | null; processual: boolean; ativo: boolean; ordem: number }
export type EdicaoTipoTarefa = { id?: string; nome: string; prazoDias: string; responsavel: string; modelo: string; processual: boolean; ativo?: boolean }

/** Sábado e domingo vão para a segunda. */
function diaUtil(dia: string): string {
  const [a, m, d] = dia.split('-').map(Number)
  const dow = new Date(Date.UTC(a, m - 1, d)).getUTCDay()
  return dow === 6 ? somaDias(dia, 2) : dow === 0 ? somaDias(dia, 1) : dia
}

/** "Conferir · LUCIA TERESINHA FERRARI" (sem cliente, só o tipo). */
export function tituloDoTipo(tipo: Pick<TipoTarefa, 'nome'>, cliente?: string | null): string {
  return cliente?.trim() ? `${tipo.nome} · ${cliente.trim()}` : tipo.nome
}

/**
 * Escolher o tipo preenche o que ainda está vazio (ou o que o tipo anterior tinha preenchido):
 * título, prazo sugerido (fim de semana vai para segunda), responsável padrão e o texto modelo no detalhe.
 * Prazo processual não ganha data sugerida: vem da calculadora ou da intimação.
 */
export function aplicarTipo<T extends { titulo: string; prazo: string; responsavel: string; detalhe: string }>(
  atual: T, tipo: TipoTarefa | null, anterior: TipoTarefa | null, cliente: string | null = null, hoje: string = diaSP(new Date()),
): T {
  const antes = anterior ? { titulo: tituloDoTipo(anterior, cliente), prazo: anterior.prazoDias != null && !anterior.processual ? diaUtil(somaDias(hoje, anterior.prazoDias)) : '', detalhe: anterior.modelo ?? '' } : null
  const livre = (campo: 'titulo' | 'prazo' | 'detalhe') => !atual[campo].trim() || (antes !== null && atual[campo] === antes[campo])
  if (!tipo) {
    return { ...atual, titulo: antes && livre('titulo') ? '' : atual.titulo, detalhe: antes && livre('detalhe') ? '' : atual.detalhe, prazo: antes && livre('prazo') ? '' : atual.prazo }
  }
  const n = { ...atual }
  if (livre('titulo')) n.titulo = tituloDoTipo(tipo, cliente)
  if (livre('prazo')) n.prazo = tipo.prazoDias != null && !tipo.processual ? diaUtil(somaDias(hoje, tipo.prazoDias)) : (antes ? '' : atual.prazo)
  if (tipo.responsavel) n.responsavel = tipo.responsavel
  if (livre('detalhe')) n.detalhe = tipo.modelo ?? ''
  return n
}

export function validarTipoTarefa(t: EdicaoTipoTarefa, existentes: TipoTarefa[]): string | null {
  const nome = t.nome.trim()
  if (nome.length < 2 || nome.length > 60) return 'Dê um nome de 2 a 60 letras ao tipo.'
  if (existentes.some((x) => x.id !== t.id && x.nome.trim().toLowerCase() === nome.toLowerCase())) return 'Já existe um tipo com esse nome.'
  if (t.prazoDias.trim() && (!/^\d{1,3}$/.test(t.prazoDias.trim()) || Number(t.prazoDias) > 365)) return 'O prazo sugerido vai de 0 a 365 dias.'
  if (t.modelo.length > 2000) return 'O texto modelo passou de 2000 caracteres.'
  return null
}

/** Fila de conferência (item 6 do estudo dos prints): prazos fatais abertos que ninguém conferiu, do mais próximo ao mais distante. */
export function aConferir(lista: Tarefa[]): Tarefa[] {
  return lista.filter((t) => t.fatal && !t.conferidoPor)
    .sort((a, b) => (a.prazo ?? '9999-12-31').localeCompare(b.prazo ?? '9999-12-31') || a.titulo.localeCompare(b.titulo, 'pt-BR'))
}
