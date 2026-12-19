/**
 * Prazos fatais cumpridos no prazo (item 5 do estudo dos prints).
 * Conta as tarefas com prazo fatal que venceram no período (até hoje): feitas até o dia do fatal,
 * feitas depois dele e ainda abertas com o fatal já passado. A data de conclusão é tarefas.feito_em
 * (conferido no banco de teste em 19/12/2026). Sem ela, a tarefa feita fica de fora da conta ("sem data")
 * para não inventar resultado.
 */
export type TarefaFatal = { responsavel: string | null; prazoFatal: string; status: string; concluidaEm: string | null }
export type ContaFatais = { noPrazo: number; atrasados: number; vencidos: number; semData: number }
export type ResumoFatais = { total: ContaFatais; pessoas: Map<string, ContaFatais> }

const vazio = (): ContaFatais => ({ noPrazo: 0, atrasados: 0, vencidos: 0, semData: 0 })

/** AAAA-MM-DD em Brasília de um instante ISO (ou do próprio dia). */
export function diaDe(v: string | null): string | null {
  if (!v) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d)
}

/** Lê a linha da tabela tarefas (responsavel, prazo_fatal, status, feito_em). */
export function lerTarefaFatal(t: Record<string, unknown>): TarefaFatal | null {
  const fatal = typeof t.prazo_fatal === 'string' ? t.prazo_fatal.slice(0, 10) : ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fatal)) return null
  const status = String(t.status ?? '')
  const data = (status === 'feita' ? t.feito_em : null) as string | null | undefined
  return { responsavel: t.responsavel ? String(t.responsavel).toLowerCase() : null, prazoFatal: fatal, status, concluidaEm: data ?? null }
}

/** Fatais que venceram de `desde` até `hoje` (inclusive o de hoje só quando já foi feito). */
export function resumirFatais(lista: TarefaFatal[], desde: string, hoje: string): ResumoFatais {
  const total = vazio()
  const pessoas = new Map<string, ContaFatais>()
  for (const t of lista) {
    if (t.prazoFatal < desde || t.prazoFatal > hoje || t.status === 'arquivada') continue
    let campo: keyof ContaFatais | null = null
    if (t.status === 'feita') {
      const dia = diaDe(t.concluidaEm)
      campo = !dia ? 'semData' : dia <= t.prazoFatal ? 'noPrazo' : 'atrasados'
    } else if (t.status === 'aberta' && t.prazoFatal < hoje) campo = 'vencidos'
    if (!campo) continue
    total[campo]++
    const k = t.responsavel ?? ''
    if (!pessoas.has(k)) pessoas.set(k, vazio())
    pessoas.get(k)![campo]++
  }
  return { total, pessoas }
}

/** % cumpridos no prazo entre os que já tinham de estar prontos; null quando não há nenhum. */
export function percentualNoPrazo(c: ContaFatais): number | null {
  const base = c.noPrazo + c.atrasados + c.vencidos
  return base ? Math.round((c.noPrazo / base) * 100) : null
}
