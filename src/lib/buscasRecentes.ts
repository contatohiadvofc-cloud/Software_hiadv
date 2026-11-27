/** Buscas recentes da busca global (só neste aparelho; apagadas ao sair junto com o resto). */
export const CHAVE_RECENTES = 'hiadv-buscas-recentes'
export const MAX_RECENTES = 6

export function lerRecentes(armazem: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null): string[] {
  try {
    const v = JSON.parse(armazem?.getItem(CHAVE_RECENTES) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, MAX_RECENTES) : []
  } catch { return [] }
}

/** Põe o termo no topo, sem repetir (ignora maiúsculas) e guardando no máximo 6. */
export function juntarRecente(lista: string[], termo: string): string[] {
  const t = termo.trim()
  if (t.length < 2) return lista
  return [t, ...lista.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, MAX_RECENTES)
}

export function guardarRecentes(lista: string[], armazem: Pick<Storage, 'setItem' | 'removeItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null) {
  try { if (lista.length) armazem?.setItem(CHAVE_RECENTES, JSON.stringify(lista)); else armazem?.removeItem(CHAVE_RECENTES) } catch { /* sem armazenamento */ }
}
