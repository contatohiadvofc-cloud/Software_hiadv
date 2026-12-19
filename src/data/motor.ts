// Motor de automação "Quando, Se, Então" (hiadv80), sem IA.
// A regra é só dados: um gatilho do catálogo, condições sobre o caso e uma lista de ações em ordem.
// O servidor confere tudo de novo (hiadv80_validar); aqui o catálogo serve para montar a tela e a frase.

export type TipoGatilho =
  | 'caso_criado' | 'caso_etapa' | 'caso_campo' | 'caso_responsavel' | 'caso_parado'
  | 'tarefa_criada' | 'tarefa_feita' | 'prazo_fatal_perto'
  | 'pericia_marcada' | 'audiencia_marcada' | 'compromisso_perto'
  | 'publicacao_recebida' | 'inss_andamento'
  | 'honorario_pago' | 'honorario_vencido' | 'lead_etapa'

export type AjusteGatilho = 'para' | 'de' | 'chave' | 'dias' | 'tipo_id' | 'qual' | 'contem' | 'inss_tipo'

export type Gatilho = { tipo: TipoGatilho } & Partial<Record<AjusteGatilho, string | number>>

export type Operador = 'igual' | 'diferente' | 'contem' | 'nao_contem' | 'vazio' | 'preenchido' | 'maior' | 'menor'
export type Condicao = { campo: string; op: Operador; valor: string | null }
export type Condicoes = { modo: 'todas' | 'qualquer'; itens: Condicao[] }

export type TipoAcao = 'criar_tarefa' | 'aplicar_workflow' | 'mover_etapa' | 'trocar_responsavel' | 'preencher_campo' | 'nota' | 'avisar' | 'mensagem_cliente' | 'esperar'
export type Acao = {
  tipo: TipoAcao
  texto?: string
  detalhe?: string
  /** 'responsavel' | 'gestor' | 'rodizio' | e-mail de alguém da equipe */
  para?: string
  rodizio?: string[]
  dias?: number
  tipo_id?: string
  prioridade?: 'alta' | 'normal' | 'baixa'
  sequencia_id?: string
  etapa?: string
  chave?: string
  valor?: string
  reconferir?: boolean
}

export type Regra = {
  id?: string
  nome: string
  area: string | null
  gatilho: Gatilho
  condicoes: Condicoes
  acoes: Acao[]
}

export type RegraSalva = Regra & {
  id: string
  ativo: boolean
  simuladaEm: string | null
  /** A última simulação foi feita com esta mesma definição. */
  simuladaOk: boolean
  simuladaTotal: number | null
  ligadaEm: string | null
  ligadaPor: string | null
  rodouEm: string | null
  execucoesTotal: number
  ultimoErro: string | null
}

export type CampoArea = { chave: string; rotulo: string; tipo: string; opcoes: string[] | null }
export type AreaMotor = { area: string; etapas: string[]; campos: CampoArea[] }
export type Pessoa = { email: string; nome: string }
export type Opcao = { id: string; nome: string }

export type PainelMotor = {
  gestor: boolean
  regras: RegraSalva[]
  areas: AreaMotor[]
  equipe: Pessoa[]
  tipos: Opcao[]
  workflows: Opcao[]
}

export type SimulacaoMotor = { total: number; tempo: boolean; itens: { quando: string | null; cliente: string | null; etapa: string | null; texto: string | null }[] }
export type Execucao = { id: number; regraId: string; regra: string; casoId: string | null; cliente: string | null; situacao: 'rodando' | 'esperando' | 'feito' | 'pulou' | 'erro'; retomarEm: string | null; log: { em: string; n?: number; texto: string }[]; criadoEm: string }

/** Catálogo do "Quando". `tempo` = procurado pela rotina (não depende de alguém mexer). */
export const GATILHOS: { tipo: TipoGatilho; grupo: string; rotulo: string; tempo: boolean; ajustes: AjusteGatilho[] }[] = [
  { tipo: 'caso_criado', grupo: 'Caso', rotulo: 'um caso novo é aberto', tempo: false, ajustes: [] },
  { tipo: 'caso_etapa', grupo: 'Caso', rotulo: 'o caso muda de etapa', tempo: false, ajustes: ['para', 'de'] },
  { tipo: 'caso_campo', grupo: 'Caso', rotulo: 'um campo do caso muda', tempo: false, ajustes: ['chave'] },
  { tipo: 'caso_responsavel', grupo: 'Caso', rotulo: 'o responsável do caso muda', tempo: false, ajustes: [] },
  { tipo: 'caso_parado', grupo: 'Caso', rotulo: 'o caso fica parado', tempo: true, ajustes: ['dias'] },
  { tipo: 'tarefa_criada', grupo: 'Tarefas', rotulo: 'uma tarefa é criada', tempo: false, ajustes: ['tipo_id'] },
  { tipo: 'tarefa_feita', grupo: 'Tarefas', rotulo: 'uma tarefa é concluída', tempo: false, ajustes: ['tipo_id'] },
  { tipo: 'prazo_fatal_perto', grupo: 'Tarefas', rotulo: 'o prazo fatal fica perto', tempo: true, ajustes: ['dias'] },
  { tipo: 'pericia_marcada', grupo: 'Agenda', rotulo: 'uma perícia é marcada', tempo: false, ajustes: [] },
  { tipo: 'audiencia_marcada', grupo: 'Agenda', rotulo: 'uma audiência é marcada', tempo: false, ajustes: [] },
  { tipo: 'compromisso_perto', grupo: 'Agenda', rotulo: 'a perícia ou audiência está chegando', tempo: true, ajustes: ['qual', 'dias'] },
  { tipo: 'publicacao_recebida', grupo: 'Publicações e INSS', rotulo: 'chega uma publicação', tempo: false, ajustes: ['contem'] },
  { tipo: 'inss_andamento', grupo: 'Publicações e INSS', rotulo: 'o INSS tem andamento novo', tempo: false, ajustes: ['inss_tipo', 'contem'] },
  { tipo: 'honorario_pago', grupo: 'Financeiro', rotulo: 'um honorário é pago', tempo: false, ajustes: [] },
  { tipo: 'honorario_vencido', grupo: 'Financeiro', rotulo: 'um honorário vence sem pagamento', tempo: true, ajustes: ['dias'] },
  { tipo: 'lead_etapa', grupo: 'Atendimentos', rotulo: 'um contato do funil muda de etapa', tempo: false, ajustes: ['para'] },
]

export const ETAPAS_FUNIL: Opcao[] = [
  { id: 'novo', nome: 'Novo' }, { id: 'conversa', nome: 'Em conversa' }, { id: 'proposta', nome: 'Proposta' },
  { id: 'contratou', nome: 'Contratou' }, { id: 'perdido', nome: 'Perdido' },
]

export const INSS_TIPOS: Opcao[] = [
  { id: 'exigencia', nome: 'Exigência' }, { id: 'decisao', nome: 'Decisão' }, { id: 'agendamento', nome: 'Agendamento' },
  { id: 'situacao', nome: 'Mudança de situação' }, { id: 'comentario', nome: 'Comentário' },
]

/** Campos do "Se" que valem para qualquer área (os campos da área entram como campo.<chave>). */
export const CAMPOS_FIXOS: { campo: string; rotulo: string; numero?: boolean }[] = [
  { campo: 'caso.etapa', rotulo: 'Etapa do caso' },
  { campo: 'caso.produto', rotulo: 'Benefício ou tipo de ação' },
  { campo: 'caso.responsavel', rotulo: 'Responsável (e-mail)' },
  { campo: 'caso.dias_na_etapa', rotulo: 'Dias na etapa', numero: true },
  { campo: 'caso.tem_processo', rotulo: 'Tem processo (sim ou não)' },
  { campo: 'evento.texto', rotulo: 'Texto do que aconteceu' },
  { campo: 'evento.de', rotulo: 'Valor anterior' },
  { campo: 'evento.para', rotulo: 'Valor novo' },
]

export const OPERADORES: { op: Operador; rotulo: string; semValor?: boolean; numero?: boolean }[] = [
  { op: 'igual', rotulo: 'é' }, { op: 'diferente', rotulo: 'não é' },
  { op: 'contem', rotulo: 'contém' }, { op: 'nao_contem', rotulo: 'não contém' },
  { op: 'vazio', rotulo: 'está vazio', semValor: true }, { op: 'preenchido', rotulo: 'está preenchido', semValor: true },
  { op: 'maior', rotulo: 'é maior que', numero: true }, { op: 'menor', rotulo: 'é menor que', numero: true },
]

export const ACOES: { tipo: TipoAcao; rotulo: string; precisaCaso: boolean }[] = [
  { tipo: 'criar_tarefa', rotulo: 'Criar tarefa', precisaCaso: false },
  { tipo: 'aplicar_workflow', rotulo: 'Aplicar workflow', precisaCaso: true },
  { tipo: 'mover_etapa', rotulo: 'Mover o caso de etapa', precisaCaso: true },
  { tipo: 'trocar_responsavel', rotulo: 'Trocar o responsável', precisaCaso: true },
  { tipo: 'preencher_campo', rotulo: 'Preencher um campo', precisaCaso: true },
  { tipo: 'nota', rotulo: 'Anotar na linha do tempo', precisaCaso: true },
  { tipo: 'avisar', rotulo: 'Avisar alguém', precisaCaso: false },
  { tipo: 'mensagem_cliente', rotulo: 'Deixar mensagem ao cliente para revisar', precisaCaso: false },
  { tipo: 'esperar', rotulo: 'Esperar', precisaCaso: false },
]

export const VARIAVEIS = ['{{cliente}}', '{{primeiro_nome}}', '{{etapa}}', '{{area}}', '{{processo}}', '{{escritorio}}', '{{data}}']

export const gatilhoDe = (t: TipoGatilho) => GATILHOS.find((g) => g.tipo === t)!

export function regraVazia(): Regra {
  return { nome: '', area: null, gatilho: { tipo: 'caso_etapa' }, condicoes: { modo: 'todas', itens: [] }, acoes: [{ tipo: 'criar_tarefa', texto: '', dias: 0, para: 'responsavel', prioridade: 'normal' }] }
}

export function acaoVazia(tipo: TipoAcao): Acao {
  switch (tipo) {
    case 'criar_tarefa': return { tipo, texto: '', dias: 0, para: 'responsavel', prioridade: 'normal' }
    case 'avisar': return { tipo, texto: '', dias: 0, para: 'gestor' }
    case 'mensagem_cliente': return { tipo, texto: 'Olá, {{primeiro_nome}}! ', dias: 0, para: 'responsavel' }
    case 'trocar_responsavel': return { tipo, para: '' }
    case 'esperar': return { tipo, dias: 1, reconferir: true }
    case 'nota': return { tipo, texto: '' }
    case 'mover_etapa': return { tipo, etapa: '' }
    case 'preencher_campo': return { tipo, chave: '', valor: '' }
    case 'aplicar_workflow': return { tipo, sequencia_id: '' }
  }
}

/** Etapas que a regra pode usar: as da área escolhida ou as de todas as áreas ligadas. */
export function etapasDa(p: Pick<PainelMotor, 'areas'>, area: string | null): string[] {
  const lista = area ? p.areas.filter((a) => a.area === area) : p.areas
  return [...new Set(lista.flatMap((a) => a.etapas))]
}

export function camposDa(p: Pick<PainelMotor, 'areas'>, area: string | null): CampoArea[] {
  const lista = area ? p.areas.filter((a) => a.area === area) : p.areas
  const vistos = new Map<string, CampoArea>()
  for (const a of lista) for (const c of a.campos) if (!vistos.has(c.chave)) vistos.set(c.chave, c)
  return [...vistos.values()]
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

function nomePessoa(p: PainelMotor | null, para: string | undefined, rodizio?: string[]): string {
  if (!para || para === 'responsavel') return 'o responsável'
  if (para === 'gestor') return 'o gestor'
  if (para === 'rodizio') return `rodízio entre ${(rodizio ?? []).map((e) => p?.equipe.find((x) => x.email === e)?.nome ?? e).join(', ')}`
  return p?.equipe.find((x) => x.email === para)?.nome ?? para
}

/** "Quando o caso entrar em “Ag. docs”" */
export function fraseQuando(g: Gatilho, p: PainelMotor | null = null): string {
  const s = (k: AjusteGatilho) => (g[k] == null || g[k] === '' ? null : String(g[k]))
  switch (g.tipo) {
    case 'caso_etapa': {
      const para = s('para'), de = s('de')
      if (para && de) return `Quando o caso sair de “${de}” para “${para}”`
      if (para) return `Quando o caso entrar em “${para}”`
      if (de) return `Quando o caso sair de “${de}”`
      return 'Quando o caso mudar de etapa'
    }
    case 'caso_campo': {
      const c = p ? camposDa(p, null).find((x) => x.chave === s('chave'))?.rotulo : null
      return `Quando o campo “${c ?? s('chave') ?? '?'}” do caso mudar`
    }
    case 'caso_parado': return `Quando o caso ficar ${plural(Number(g.dias ?? 0), 'dia', 'dias')} parado na mesma etapa`
    case 'tarefa_criada':
    case 'tarefa_feita': {
      const tipo = p?.tipos.find((t) => t.id === s('tipo_id'))?.nome
      const verbo = g.tipo === 'tarefa_criada' ? 'for criada' : 'for concluída'
      return tipo ? `Quando uma tarefa “${tipo}” ${verbo}` : `Quando uma tarefa ${verbo}`
    }
    case 'prazo_fatal_perto': return `Quando faltarem ${plural(Number(g.dias ?? 0), 'dia útil', 'dias úteis')} para o prazo fatal`
    case 'compromisso_perto': return `Quando faltarem ${plural(Number(g.dias ?? 0), 'dia útil', 'dias úteis')} para a ${s('qual') === 'audiencia' ? 'audiência' : 'perícia'}`
    case 'publicacao_recebida': return s('contem') ? `Quando chegar uma publicação com “${s('contem')}”` : 'Quando chegar uma publicação'
    case 'inss_andamento': {
      const t = INSS_TIPOS.find((x) => x.id === s('inss_tipo'))?.nome.toLowerCase()
      const base = t ? `Quando o INSS registrar ${t}` : 'Quando o INSS tiver andamento novo'
      return s('contem') ? `${base} com “${s('contem')}”` : base
    }
    case 'honorario_vencido': return `Quando um honorário passar ${plural(Number(g.dias ?? 0), 'dia', 'dias')} vencido`
    case 'lead_etapa': {
      const e = ETAPAS_FUNIL.find((x) => x.id === s('para'))?.nome
      return e ? `Quando um contato do funil for para “${e}”` : 'Quando um contato do funil mudar de etapa'
    }
    default: return `Quando ${gatilhoDe(g.tipo).rotulo}`
  }
}

export function fraseCondicao(c: Condicao, p: PainelMotor | null = null): string {
  const campo = CAMPOS_FIXOS.find((x) => x.campo === c.campo)?.rotulo
    ?? (c.campo.startsWith('campo.') ? (p ? camposDa(p, null).find((x) => `campo.${x.chave}` === c.campo)?.rotulo : null) ?? c.campo.slice(6) : c.campo)
  const op = OPERADORES.find((o) => o.op === c.op)
  return op?.semValor ? `${campo} ${op.rotulo}` : `${campo} ${op?.rotulo ?? c.op} “${c.valor ?? ''}”`
}

export function fraseSe(c: Condicoes, p: PainelMotor | null = null): string | null {
  if (!c.itens.length) return null
  return `se ${c.itens.map((x) => fraseCondicao(x, p)).join(c.modo === 'qualquer' ? ' ou ' : ' e ')}`
}

export function fraseAcao(a: Acao, p: PainelMotor | null = null): string {
  switch (a.tipo) {
    case 'criar_tarefa': return `criar a tarefa “${a.texto ?? ''}” para ${nomePessoa(p, a.para, a.rodizio)}${a.dias ? `, prazo em ${plural(a.dias, 'dia útil', 'dias úteis')}` : ', para hoje'}`
    case 'aplicar_workflow': return `aplicar o workflow “${p?.workflows.find((w) => w.id === a.sequencia_id)?.nome ?? '?'}”`
    case 'mover_etapa': return `mover o caso para “${a.etapa ?? ''}”`
    case 'trocar_responsavel': return `passar o caso para ${nomePessoa(p, a.para, a.rodizio)}`
    case 'preencher_campo': return `preencher “${(p ? camposDa(p, null).find((x) => x.chave === a.chave)?.rotulo : null) ?? a.chave}” com “${a.valor ?? ''}”`
    case 'nota': return 'anotar na linha do tempo'
    case 'avisar': return `avisar ${nomePessoa(p, a.para, a.rodizio)}`
    case 'mensagem_cliente': return `deixar a mensagem ao cliente para ${nomePessoa(p, a.para, a.rodizio)} revisar`
    case 'esperar': return `esperar ${plural(a.dias ?? 1, 'dia útil', 'dias úteis')}`
  }
}

/** A regra inteira em uma frase: "Quando …, se …, então …, depois …". */
export function frase(r: Regra, p: PainelMotor | null = null): string {
  const se = fraseSe(r.condicoes, p)
  const acoes = r.acoes.map((a) => fraseAcao(a, p))
  return `${fraseQuando(r.gatilho, p)}${se ? `, ${se}` : ''}, então ${acoes.join(', depois ')}.`
}

const emailOk = (p: PainelMotor, e: string) => p.equipe.some((x) => x.email === e.toLowerCase())

/** Mesmas regras do servidor (hiadv80_validar). Devolve o erro ou null. */
export function validarRegra(r: Regra, p: PainelMotor): string | null {
  const nome = r.nome.trim()
  if (nome.length < 2 || nome.length > 80) return 'Dê um nome de 2 a 80 letras.'
  if (r.area && !p.areas.some((a) => a.area === r.area)) return 'Escolha uma área ligada no escritório.'
  const g = gatilhoDe(r.gatilho.tipo)
  if (!g) return 'Escolha o que dispara a automação.'
  if (g.ajustes.includes('dias')) {
    const n = Number(r.gatilho.dias)
    if (!Number.isInteger(n) || n < 0 || n > 365) return 'Os dias do gatilho vão de 0 a 365.'
  }
  const etapas = etapasDa(p, r.area)
  if (r.gatilho.tipo === 'caso_etapa') {
    for (const k of ['para', 'de'] as const) {
      const v = r.gatilho[k]
      if (v && !etapas.includes(String(v))) return `A etapa “${v}” não existe ${r.area ? 'nesta área' : 'nas áreas do escritório'}.`
    }
  }
  if (r.gatilho.tipo === 'caso_campo' && !r.gatilho.chave) return 'Escolha qual campo do caso.'
  if (r.gatilho.tipo === 'compromisso_perto' && !['pericia', 'audiencia'].includes(String(r.gatilho.qual ?? ''))) return 'Escolha perícia ou audiência.'
  if (String(r.gatilho.contem ?? '').length > 120) return 'O texto procurado vai até 120 letras.'
  if (r.condicoes.itens.length > 10) return 'Até 10 condições por automação.'
  for (const c of r.condicoes.itens) {
    const op = OPERADORES.find((o) => o.op === c.op)
    if (!op) return 'Condição com comparação desconhecida.'
    if (!CAMPOS_FIXOS.some((x) => x.campo === c.campo) && !/^campo\.[a-z0-9_]{1,40}$/.test(c.campo)) return 'Condição com campo desconhecido.'
    if (op.numero && !/^-?\d{1,9}([.,]\d{1,4})?$/.test(String(c.valor ?? '').trim())) return 'Maior e menor pedem um número.'
    if (String(c.valor ?? '').length > 200) return 'O valor da condição vai até 200 letras.'
  }
  if (!r.acoes.length) return 'Coloque pelo menos uma ação.'
  if (r.acoes.length > 12) return 'Até 12 ações por automação.'
  for (const [i, a] of r.acoes.entries()) {
    const n = i + 1
    if (['criar_tarefa', 'avisar', 'mensagem_cliente', 'nota'].includes(a.tipo)) {
      const t = (a.texto ?? '').trim()
      if (t.length < 2 || t.length > (a.tipo === 'criar_tarefa' ? 160 : 1500)) return `Ação ${n}: escreva o texto.`
    }
    if (['criar_tarefa', 'avisar', 'mensagem_cliente', 'trocar_responsavel'].includes(a.tipo)) {
      const para = (a.para ?? (a.tipo === 'trocar_responsavel' ? '' : 'responsavel')).toLowerCase()
      if (para === 'rodizio') {
        const lista = a.rodizio ?? []
        if (lista.length < 2 || lista.length > 20) return `Ação ${n}: o rodízio pede de 2 a 20 pessoas.`
        if (lista.some((e) => !emailOk(p, e))) return `Ação ${n}: o rodízio só aceita gente da equipe.`
      } else if (para !== 'responsavel' && para !== 'gestor' && !emailOk(p, para)) return `Ação ${n}: escolha alguém da equipe.`
    }
    if (['criar_tarefa', 'avisar', 'mensagem_cliente', 'esperar'].includes(a.tipo)) {
      const d = Number(a.dias ?? 0)
      if (!Number.isInteger(d) || d < 0 || d > (a.tipo === 'esperar' ? 180 : 365)) return `Ação ${n}: confira os dias.`
      if (a.tipo === 'esperar' && d === 0) return `Ação ${n}: esperar pede pelo menos 1 dia útil.`
    }
    if (a.tipo === 'aplicar_workflow' && !p.workflows.some((w) => w.id === a.sequencia_id)) return `Ação ${n}: escolha um workflow ativo.`
    if (a.tipo === 'mover_etapa' && !etapas.includes(a.etapa ?? '')) return `Ação ${n}: a etapa não existe ${r.area ? 'nesta área' : 'nas áreas do escritório'}.`
    if (a.tipo === 'preencher_campo' && (!/^[a-z0-9_]{1,40}$/.test(a.chave ?? '') || (a.valor ?? '').length > 200)) return `Ação ${n}: escolha o campo e o valor.`
    if (a.tipo === 'criar_tarefa' && a.tipo_id && !p.tipos.some((t) => t.id === a.tipo_id)) return `Ação ${n}: tipo de tarefa não encontrado.`
  }
  if (r.acoes[r.acoes.length - 1].tipo === 'esperar') return 'A última ação não pode ser “Esperar”.'
  return null
}

/** Uma regra de gatilho de tempo sem caso (ex.: honorário sem caso) pula as ações que pedem caso. */
export function avisosDaRegra(r: Regra): string[] {
  const fora: string[] = []
  if (r.gatilho.tipo === 'lead_etapa' && r.acoes.some((a) => ACOES.find((x) => x.tipo === a.tipo)?.precisaCaso)) {
    fora.push('Contatos do funil ainda não têm caso: as ações de caso serão puladas.')
  }
  if (r.acoes.some((a) => a.tipo === 'mover_etapa') && r.gatilho.tipo === 'caso_etapa' && !r.gatilho.para) {
    fora.push('Mover de etapa quando “o caso muda de etapa” pode ir e voltar. O HiAdv para a cadeia em 5 passos.')
  }
  return fora
}

/** Pode ligar: simulou esta mesma definição nas últimas 24 horas (o servidor confere de novo). */
export function podeLigar(r: Pick<RegraSalva, 'simuladaEm' | 'simuladaOk'>, agora = Date.now()): boolean {
  return !!r.simuladaEm && r.simuladaOk && agora - new Date(r.simuladaEm).getTime() <= 24 * 3600_000
}

const lerAcoes = (x: unknown): Acao[] => (Array.isArray(x) ? x : []) as Acao[]

export function lerPainelMotor(d: Record<string, unknown> | null): PainelMotor {
  const regras = ((d?.regras ?? []) as Record<string, unknown>[]).map((x): RegraSalva => ({
    id: String(x.id), nome: String(x.nome ?? ''), area: (x.area as string) ?? null,
    gatilho: (x.gatilho ?? { tipo: 'caso_etapa' }) as Gatilho,
    condicoes: (x.condicoes ?? { modo: 'todas', itens: [] }) as Condicoes,
    acoes: lerAcoes(x.acoes), ativo: x.ativo === true,
    simuladaEm: (x.simulada_em as string) ?? null, simuladaOk: x.simulada_ok === true,
    simuladaTotal: x.simulada_total == null ? null : Number(x.simulada_total),
    ligadaEm: (x.ligada_em as string) ?? null, ligadaPor: (x.ligada_por as string) ?? null,
    rodouEm: (x.rodou_em as string) ?? null, execucoesTotal: Number(x.execucoes_total ?? 0), ultimoErro: (x.ultimo_erro as string) ?? null,
  }))
  return {
    gestor: d?.gestor === true, regras,
    areas: ((d?.areas ?? []) as Record<string, unknown>[]).map((a) => ({
      area: String(a.area), etapas: ((a.etapas ?? []) as string[]).map(String),
      campos: ((a.campos ?? []) as Record<string, unknown>[]).map((c) => ({ chave: String(c.chave), rotulo: String(c.rotulo ?? c.chave), tipo: String(c.tipo ?? 'texto'), opcoes: (c.opcoes as string[] | null) ?? null })),
    })),
    equipe: ((d?.equipe ?? []) as Pessoa[]).map((e) => ({ email: String(e.email), nome: String(e.nome ?? e.email) })),
    tipos: ((d?.tipos ?? []) as Opcao[]).map((t) => ({ id: String(t.id), nome: String(t.nome) })),
    workflows: ((d?.workflows ?? []) as Opcao[]).map((t) => ({ id: String(t.id), nome: String(t.nome) })),
  }
}

export function lerSimulacaoMotor(d: Record<string, unknown>): SimulacaoMotor {
  return {
    total: Number(d.total ?? 0), tempo: d.tempo === true,
    itens: ((d.itens ?? []) as Record<string, unknown>[]).map((i) => ({
      quando: (i.quando as string) ?? null, cliente: (i.cliente as string) ?? null, etapa: (i.etapa as string) ?? null, texto: (i.texto as string) ?? null,
    })),
  }
}

export function lerExecucoes(d: unknown): Execucao[] {
  return ((Array.isArray(d) ? d : []) as Record<string, unknown>[]).map((x) => ({
    id: Number(x.id), regraId: String(x.regra_id), regra: String(x.regra ?? ''), casoId: (x.caso_id as string) ?? null, cliente: (x.cliente as string) ?? null,
    situacao: String(x.situacao ?? 'feito') as Execucao['situacao'], retomarEm: (x.retomar_em as string) ?? null,
    log: (Array.isArray(x.log) ? x.log : []) as Execucao['log'], criadoEm: String(x.criado_em ?? ''),
  }))
}

/** O que vai para o servidor (sem campos vazios). */
export function paraServidor(r: Regra): Record<string, unknown> {
  const g: Record<string, unknown> = { tipo: r.gatilho.tipo }
  for (const k of gatilhoDe(r.gatilho.tipo).ajustes) {
    const v = r.gatilho[k]
    if (v !== undefined && v !== null && v !== '') g[k] = k === 'dias' ? Number(v) : String(v).trim()
  }
  return {
    id: r.id ?? null, nome: r.nome.trim(), area: r.area || null, gatilho: g,
    condicoes: { modo: r.condicoes.modo, itens: r.condicoes.itens.map((c) => ({ campo: c.campo, op: c.op, valor: OPERADORES.find((o) => o.op === c.op)?.semValor ? null : String(c.valor ?? '').trim() })) },
    acoes: r.acoes.map((a) => Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined && v !== ''))),
  }
}
