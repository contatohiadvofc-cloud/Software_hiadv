// Núcleo puro da função "indices": lê as séries do SGS do Banco Central e devolve os meses no formato do quadro.
// Só INPC e Selic vêm daqui. Juros da poupança, taxa legal e salário mínimo são conferidos e gravados pelo fundador
// (RPC indices_gravar), a partir das tabelas do Manual de Cálculos da Justiça Federal.
// Códigos do SGS (conferir no próprio SGS antes de publicar): 188 = INPC, variação mensal; 4390 = Selic acumulada no mês.
export const SERIES_SGS = { inpc: 188, selic: 4390 } as const
export type SerieSgs = keyof typeof SERIES_SGS

export function urlSgs(codigo: number, de: Date, ate: Date): string {
  const f = (d: Date) => `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`
  return `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${codigo}/dados?formato=json&dataInicial=${f(de)}&dataFinal=${f(ate)}`
}

/** [{ data: '01/09/2025', valor: '0.52' }] → [{ competencia: '2025-09', valor: 0.52 }]. Ignora o que não for mês válido. */
export function lerSgs(dados: unknown): { competencia: string; valor: number }[] {
  if (!Array.isArray(dados)) return []
  const vistos = new Map<string, number>()
  for (const d of dados) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String((d as { data?: unknown })?.data ?? ''))
    const v = Number(String((d as { valor?: unknown })?.valor ?? '').replace(',', '.'))
    if (!m || !Number.isFinite(v) || Math.abs(v) > 100 || Number(m[2]) < 1 || Number(m[2]) > 12) continue
    vistos.set(`${m[3]}-${m[2]}`, v)
  }
  return [...vistos].sort(([a], [b]) => a.localeCompare(b)).map(([competencia, valor]) => ({ competencia, valor }))
}
