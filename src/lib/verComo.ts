/** "Ver como" da demonstração: troca o papel de teste para conferir a visão de cada pessoa. Só no modo demo. */
export type PapelDemo = 'fundador' | 'master' | 'colaborador' | 'parceiro'
export const CHAVE_VER_COMO = 'hiadv-demo-papel'
export const NOMES_VER_COMO: Record<PapelDemo, string> = { fundador: 'Fundador', master: 'ADM do escritório', colaborador: 'Equipe (Marcos, advogado)', parceiro: 'Parceiro (Paulo)' }

export function papelDemo(): PapelDemo {
  try { const v = sessionStorage.getItem(CHAVE_VER_COMO); if (v === 'fundador' || v === 'colaborador' || v === 'parceiro') return v } catch { /* sem armazenamento */ }
  return 'master'
}

export function emDemo(): boolean {
  if (import.meta.env.VITE_DEMO === '1') return true
  try { return sessionStorage.getItem('hiadv-modo-demo') === '1' } catch { return false }
}

export function definirPapelDemo(p: PapelDemo) {
  try { if (p === 'master') sessionStorage.removeItem(CHAVE_VER_COMO); else sessionStorage.setItem(CHAVE_VER_COMO, p) } catch { /* sem armazenamento */ }
}
