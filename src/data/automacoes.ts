// Galeria de automações prontas (hiadv72): receitas declarativas do HiAdv que o escritório liga quando quiser.
// Toda automação nasce pausada; para ligar é preciso simular com os mesmos ajustes e confirmar.
// As regras são só dados (gatilho fixo + ajustes validados por schema): nada aqui vira código executável.

export type TipoCampo = 'numero' | 'pessoa' | 'etapa'
export type CampoAutomacao = { campo: string; rotulo: string; tipo: TipoCampo; min?: number; max?: number; padrao: number | string }
export type GrupoAutomacao = 'agenda' | 'prazos' | 'casos' | 'atendimentos' | 'financeiro'
export type Parametros = Record<string, number | string>

export type Automacao = {
  modelo: string
  nome: string
  quando: string
  faz: string
  grupo: GrupoAutomacao
  campos: CampoAutomacao[]
  ativo: boolean
  parametros: Parametros
  simuladaEm: string | null
  simuladaParametros: Parametros | null
  simuladaTotal: number | null
  ligadaEm: string | null
  ligadaPor: string | null
  rodouEm: string | null
  criouTotal: number
  ultimoErro: string | null
}

export type GaleriaAutomacoes = {
  /** null = sem limite (Sênior). */
  limite: number | null
  gestor: boolean
  itens: Automacao[]
  equipe: { email: string; nome: string }[]
  etapas: string[]
}

export type ItemSimulado = { titulo: string; detalhe: string; responsavel: string | null; prazo: string | null; quando: string | null; ja: boolean }
export type Simulacao = { total: number; itens: ItemSimulado[]; parametros: Parametros }

export const NOME_GRUPO: Record<GrupoAutomacao, string> = { agenda: 'Agenda', prazos: 'Prazos', casos: 'Casos', atendimentos: 'Atendimentos', financeiro: 'Financeiro' }

/** Limite de automações ligadas por plano (decisão de 18/12/2026). */
export const LIMITE_POR_PLANO = { junior: 3, pleno: 10, senior: null } as const

/** O mesmo catálogo do hiadv72, para a demonstração e para conferir o schema no aparelho. */
export const CATALOGO_AUTOMACOES: Omit<Automacao, 'ativo' | 'parametros' | 'simuladaEm' | 'simuladaParametros' | 'simuladaTotal' | 'ligadaEm' | 'ligadaPor' | 'rodouEm' | 'criouTotal' | 'ultimoErro'>[] = [
  { modelo: 'pericia_preparo', nome: 'Preparar a perícia', quando: 'Quando uma perícia é marcada', faz: 'cria a tarefa de preparar o cliente, com o roteiro, na antecedência das Regras de atenção', grupo: 'agenda', campos: [] },
  { modelo: 'audiencia_preparo', nome: 'Preparar a audiência', quando: 'Quando uma audiência é marcada', faz: 'cria a tarefa de preparo e do rol de testemunhas, na antecedência das Regras de atenção', grupo: 'agenda', campos: [] },
  { modelo: 'caso_parado', nome: 'Caso parado', quando: 'Quando um caso fica parado', faz: 'cria uma tarefa para o responsável revisar', grupo: 'casos', campos: [{ campo: 'dias', rotulo: 'Dias parado', tipo: 'numero', min: 5, max: 180, padrao: 30 }] },
  { modelo: 'prazo_fatal_perto', nome: 'Prazo fatal chegando', quando: 'Quando o prazo fatal fica perto e a tarefa ainda está aberta', faz: 'cria uma tarefa de hoje para o gestor conferir', grupo: 'prazos', campos: [{ campo: 'dias', rotulo: 'Dias úteis antes', tipo: 'numero', min: 1, max: 10, padrao: 2 }, { campo: 'para', rotulo: 'Quem confere', tipo: 'pessoa', padrao: 'gestor' }] },
  { modelo: 'caso_novo_conferir', nome: 'Conferir caso novo', quando: 'Quando um caso novo é aberto', faz: 'cria a tarefa de conferir dados e documentos', grupo: 'casos', campos: [{ campo: 'dias', rotulo: 'Prazo em dias úteis', tipo: 'numero', min: 0, max: 10, padrao: 1 }] },
  { modelo: 'atendimento_sem_resposta', nome: 'Atendimento sem resposta', quando: 'Quando um atendimento fica sem resposta', faz: 'cria uma tarefa de hoje para o responsável responder', grupo: 'atendimentos', campos: [{ campo: 'horas', rotulo: 'Horas sem resposta', tipo: 'numero', min: 2, max: 72, padrao: 24 }] },
  { modelo: 'honorario_vencido', nome: 'Honorário vencido', quando: 'Quando uma parcela de honorário vence e não é paga', faz: 'cria a tarefa de cobrança com a mensagem pronta para revisar', grupo: 'financeiro', campos: [{ campo: 'dias', rotulo: 'Dias depois do vencimento', tipo: 'numero', min: 1, max: 60, padrao: 3 }, { campo: 'para', rotulo: 'Quem cobra', tipo: 'pessoa', padrao: 'gestor' }] },
  { modelo: 'cliente_sem_novidade', nome: 'Cliente sem novidade', quando: 'Quando o cliente passa um tempo sem novidade do caso', faz: 'deixa uma atualização pronta para revisar e enviar', grupo: 'casos', campos: [{ campo: 'dias', rotulo: 'Dias sem novidade', tipo: 'numero', min: 15, max: 120, padrao: 30 }] },
  { modelo: 'beneficio_concedido', nome: 'Benefício concedido', quando: 'Quando o caso chega na etapa escolhida', faz: 'cria a tarefa de conferir a implantação e o cálculo', grupo: 'casos', campos: [{ campo: 'etapa', rotulo: 'Etapa', tipo: 'etapa', padrao: 'Concedido' }] },
  { modelo: 'caso_concluido', nome: 'Caso concluído', quando: 'Quando o caso é concluído', faz: 'cria a tarefa de conferir o pagamento final e arquivar', grupo: 'casos', campos: [] },
]

/** Os ajustes com os padrões preenchidos (o que vale quando o gestor não mexe). */
export function parametrosIniciais(a: Pick<Automacao, 'campos' | 'parametros'>): Parametros {
  const p: Parametros = {}
  for (const c of a.campos) p[c.campo] = a.parametros[c.campo] ?? c.padrao
  return p
}

/**
 * Confere os ajustes contra o schema da receita, como o servidor faz (hiadv_automacao_parametros).
 * Devolve o texto do erro ou null.
 */
export function validarParametros(campos: CampoAutomacao[], p: Parametros, ctx: { equipe: string[]; etapas: string[] }): string | null {
  for (const k of Object.keys(p)) if (!campos.some((c) => c.campo === k)) return `Ajuste "${k}" não existe nesta automação.`
  for (const c of campos) {
    const v = p[c.campo] ?? c.padrao
    if (c.tipo === 'numero') {
      const n = typeof v === 'number' ? v : Number(String(v).trim())
      if (String(v).trim() === '' || !Number.isInteger(n)) return `${c.rotulo} precisa ser um número.`
      if ((c.min != null && n < c.min) || (c.max != null && n > c.max)) return `${c.rotulo} vai de ${c.min} a ${c.max}.`
    } else if (c.tipo === 'pessoa') {
      const s = String(v).trim().toLowerCase()
      if (s !== 'gestor' && s !== 'responsavel' && !ctx.equipe.includes(s)) return `Escolha alguém da equipe em "${c.rotulo}".`
    } else if (c.tipo === 'etapa') {
      if (!ctx.etapas.includes(String(v).trim())) return `A etapa "${String(v)}" não existe nas áreas do escritório.`
    }
  }
  return null
}

/** Normaliza para enviar (números como número). */
export function normalizarParametros(campos: CampoAutomacao[], p: Parametros): Parametros {
  const out: Parametros = {}
  for (const c of campos) {
    const v = p[c.campo] ?? c.padrao
    out[c.campo] = c.tipo === 'numero' ? Number(v) : c.tipo === 'pessoa' ? String(v).trim().toLowerCase() : String(v).trim()
  }
  return out
}

const chaveDe = (p: Parametros | null) => JSON.stringify(Object.keys(p ?? {}).sort().map((k) => [k, (p ?? {})[k]]))
export const mesmosParametros = (a: Parametros | null, b: Parametros | null) => chaveDe(a) === chaveDe(b)

/** Pode ligar: simulou nas últimas 24 horas com estes mesmos ajustes (o servidor confere de novo). */
export function simulacaoValida(a: Pick<Automacao, 'simuladaEm' | 'simuladaParametros'>, p: Parametros, agora = Date.now()): boolean {
  if (!a.simuladaEm) return false
  if (agora - new Date(a.simuladaEm).getTime() > 24 * 3600_000) return false
  return mesmosParametros(a.simuladaParametros, p)
}

/** Ainda cabe mais uma ligada no plano? */
export function cabeNoPlano(g: Pick<GaleriaAutomacoes, 'limite' | 'itens'>, modelo: string): boolean {
  if (g.limite == null) return true
  const ligadas = g.itens.filter((i) => i.ativo && i.modelo !== modelo).length
  return ligadas < g.limite
}

/** "Ligadas 2 de 3" ou "Ligadas 4" (sem limite). */
export function textoLimite(g: Pick<GaleriaAutomacoes, 'limite' | 'itens'>): string {
  const n = g.itens.filter((i) => i.ativo).length
  return g.limite == null ? `${n} ${n === 1 ? 'ligada' : 'ligadas'}, sem limite no seu plano` : `${n} de ${g.limite} ligadas no seu plano`
}

/** Frase curta do ajuste para o cartão: "30 dias parado · Quem confere: gestor". */
export function resumoAjustes(campos: CampoAutomacao[], p: Parametros, equipe: { email: string; nome: string }[]): string {
  return campos.map((c) => {
    const v = p[c.campo] ?? c.padrao
    if (c.tipo === 'pessoa') {
      const s = String(v)
      const nome = s === 'gestor' ? 'o gestor' : s === 'responsavel' ? 'o responsável' : equipe.find((e) => e.email === s)?.nome ?? s
      return `${c.rotulo}: ${nome}`
    }
    if (c.tipo === 'etapa') return `${c.rotulo}: ${String(v)}`
    return `${c.rotulo}: ${String(v)}`
  }).join(' · ')
}

/** Lê o retorno de automacoes_listar. */
export function lerGaleria(d: Record<string, unknown> | null): GaleriaAutomacoes {
  const itens = ((d?.itens ?? []) as Record<string, unknown>[]).map((x): Automacao => ({
    modelo: String(x.modelo), nome: String(x.nome ?? ''), quando: String(x.quando ?? ''), faz: String(x.faz ?? ''),
    grupo: (String(x.grupo ?? 'casos') as GrupoAutomacao), campos: (Array.isArray(x.campos) ? x.campos : []) as CampoAutomacao[],
    ativo: x.ativo === true, parametros: (x.parametros ?? {}) as Parametros,
    simuladaEm: (x.simulada_em as string) ?? null, simuladaParametros: (x.simulada_parametros as Parametros) ?? null,
    simuladaTotal: x.simulada_total == null ? null : Number(x.simulada_total),
    ligadaEm: (x.ligada_em as string) ?? null, ligadaPor: (x.ligada_por as string) ?? null,
    rodouEm: (x.rodou_em as string) ?? null, criouTotal: Number(x.criou_total ?? 0), ultimoErro: (x.ultimo_erro as string) ?? null,
  }))
  return {
    limite: d?.limite == null ? null : Number(d.limite), gestor: d?.gestor === true, itens,
    equipe: ((d?.equipe ?? []) as { email: string; nome: string }[]).map((e) => ({ email: String(e.email), nome: String(e.nome ?? e.email) })),
    etapas: ((d?.etapas ?? []) as string[]).map(String),
  }
}

export function lerSimulacao(d: Record<string, unknown>): Simulacao {
  return {
    total: Number(d.total ?? 0),
    parametros: (d.parametros ?? {}) as Parametros,
    itens: ((d.itens ?? []) as Record<string, unknown>[]).map((i) => ({
      titulo: String(i.titulo ?? ''), detalhe: String(i.detalhe ?? ''), responsavel: (i.responsavel as string) ?? null,
      prazo: (i.prazo as string) ?? null, quando: (i.quando as string) ?? null, ja: i.ja === true,
    })),
  }
}
