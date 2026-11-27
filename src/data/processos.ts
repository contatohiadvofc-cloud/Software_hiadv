import { cnjTela, type Publicacao } from './publicacoes'

export const digitosCnj = (n: string | null | undefined): string => (n ?? '').replace(/\D/g, '')

/** Compara dois números de processo ignorando pontos e traços; vazio nunca é igual a nada. */
export function mesmoProcesso(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = digitosCnj(a)
  return x.length > 0 && x === digitosCnj(b)
}

/** Número completo e legível (0000000-00.0000.0.00.0000); fora do padrão CNJ, devolve como veio. */
export function numeroProcessoTela(n: string | null | undefined): string {
  return cnjTela(n ?? null) || 'Sem número'
}

/** Publicações e andamentos de um processo, do mais recente ao mais antigo. */
export function publicacoesDoProcesso(lista: Publicacao[], processoId: string, numeroCnj: string | null): Publicacao[] {
  return lista
    .filter((p) => p.processoId === processoId || mesmoProcesso(p.numeroCnj, numeroCnj))
    .sort((a, b) => b.quando.localeCompare(a.quando))
}

export const situacaoProcesso = (ativo: boolean): string => (ativo ? 'Em andamento' : 'Encerrado')

/** Copia para a área de transferência; devolve false se o navegador não deixar. */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(texto); return true }
  } catch { /* cai no método antigo */ }
  try {
    const t = document.createElement('textarea')
    t.value = texto; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'
    document.body.appendChild(t); t.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(t)
    return ok
  } catch { return false }
}
