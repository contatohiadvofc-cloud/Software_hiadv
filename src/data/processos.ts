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

/** Máscara ao digitar: 0000000-00.0000.0.00.0000. */
export function mascaraCnj(t: string): string {
  const d = t.replace(/\D/g, '').slice(0, 20)
  const partes = [[0, 7], [7, 9], [9, 13], [13, 14], [14, 16], [16, 20]] as const
  const seps = ['', '-', '.', '.', '.', '.']
  let s = ''
  partes.forEach(([a, b], i) => { if (d.length > a) s += seps[i] + d.slice(a, b) })
  return s
}

/** Confere o dígito verificador do CNJ (Resolução CNJ 65/2008, módulo 97). */
export function cnjValido(n: string): boolean {
  const d = n.replace(/\D/g, '')
  if (d.length !== 20) return false
  const nnnnnnn = d.slice(0, 7), dv = d.slice(7, 9), resto = d.slice(9)
  const r1 = BigInt(nnnnnnn) % 97n
  const r2 = BigInt(`${r1}${resto.slice(0, 7)}`) % 97n
  const r3 = BigInt(`${r2}${resto.slice(7)}00`) % 97n
  return 98n - r3 === BigInt(dv)
}
