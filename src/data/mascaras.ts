// Máscaras de digitação para campos de código (CPF, CNPJ, CEP, telefone, NB).
// O campo de documento descobre sozinho se é CPF (até 11 dígitos) ou CNPJ (mais de 11, ou com letras:
// o CNPJ alfanumérico da Receita, a partir de 07/2026, tem letras nas 12 primeiras posições).
import { mascaraCpf, mascaraTelefone } from './clientes'

export { mascaraCpf, mascaraTelefone }

export type TipoDocumento = 'cpf' | 'cnpj'

const limpar = (v: string) => v.toUpperCase().replace(/[^0-9A-Z]/g, '')

export function tipoDocumento(v: string): TipoDocumento | null {
  const t = limpar(v)
  if (!t) return null
  return /[A-Z]/.test(t) || t.length > 11 ? 'cnpj' : 'cpf'
}

/** 00.000.000/0000-00; aceita letras nas 12 primeiras posições (CNPJ alfanumérico). */
export function mascaraCnpj(v: string): string {
  const t = limpar(v).slice(0, 14)
  const base = t.slice(0, 12), dv = t.slice(12).replace(/\D/g, '')
  const partes = [base.slice(0, 2), base.slice(2, 5), base.slice(5, 8), base.slice(8, 12)]
  let s = partes[0]
  if (partes[1]) s += `.${partes[1]}`
  if (partes[2]) s += `.${partes[2]}`
  if (partes[3]) s += `/${partes[3]}`
  if (dv) s += `-${dv}`
  return s
}

/** CPF ou CNPJ, conforme o que a pessoa digita. */
export function mascaraDocumento(v: string): string {
  return tipoDocumento(v) === 'cnpj' ? mascaraCnpj(v) : mascaraCpf(v)
}

/** Dígitos verificadores do CNPJ (numérico ou alfanumérico: cada caractere vale o código ASCII menos 48). */
export function cnpjValido(v: string): boolean {
  const t = limpar(v)
  if (!/^[0-9A-Z]{12}\d{2}$/.test(t) || /^(\d)\1{13}$/.test(t)) return false
  const n = t.split('').map((c) => c.charCodeAt(0) - 48)
  const dv = (ate: number) => {
    const pesos = ate === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const r = pesos.reduce((a, p, i) => a + n[i] * p, 0) % 11
    return r < 2 ? 0 : 11 - r
  }
  return dv(12) === n[12] && dv(13) === n[13]
}

/** 00000-000 */
export function mascaraCep(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 8)
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d
}

/** Número de benefício do INSS: 000.000.000-0 */
export function mascaraNb(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 10)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}
