import type { Tarefa } from './tarefas'

export type ClienteResumo = { id: string; nome: string; telefone: string | null; origem: string | null; desde: string | null }
export type CasoDoCliente = { id: string; area: string; status: string; produto: string | null }
export type ProcessoDoCliente = { id: string; numeroCnj: string | null; classe: string | null; orgao: string | null; ativo: boolean }
export type ClienteFicha = { cliente: ClienteResumo; casos: CasoDoCliente[]; processos: ProcessoDoCliente[]; tarefas: Tarefa[] }

/** Termo seguro para o filtro "contém" do servidor (tira curingas e vírgulas que quebram o filtro). */
export function termoBusca(t: string): string {
  return t.replace(/[%_,()*\\]/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Link de WhatsApp só com dígitos; acrescenta o 55 quando o número é brasileiro sem DDI. */
export function linkWhatsapp(telefone: string | null): string | null {
  const d = (telefone ?? '').replace(/\D/g, '')
  if (d.length < 10) return null
  return `https://wa.me/${d.length <= 11 ? '55' + d : d}`
}

export function telefoneTela(telefone: string | null): string {
  const d = (telefone ?? '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return telefone ?? ''
}

/**
 * Alguns nomes chegam do cadastro/importação com o código do escritório colado ("02739 MARIA SOUZA",
 * "02739 - MARIA SOUZA" ou "MARIA SOUZA (02739)"). Na tela mostramos só o nome; o código vai à parte.
 * Só se separa número de 3 a 7 dígitos quando sobra um nome com letras; "3M do Brasil" ou "2 Irmãos" ficam como estão.
 */
export function separarCodigoNome(bruto: string | null | undefined): { codigo: string | null; nome: string } {
  const t = (bruto ?? '').replace(/\s+/g, ' ').trim()
  const temLetra = (s: string) => /\p{L}/u.test(s)
  const ini = t.match(/^(?:n[ºo°]\.?\s*)?#?(\d{3,7})\s*(?:[-–—.:)/]\s*|\s)(.+)$/iu)
  if (ini && temLetra(ini[2])) return { codigo: ini[1], nome: ini[2].trim() }
  const fim = t.match(/^(.+?)\s*(?:[-–—:]\s*|\(\s*|#\s*)(\d{3,7})\s*\)?$/u)
  if (fim && temLetra(fim[1])) return { codigo: fim[2], nome: fim[1].trim() }
  return { codigo: null, nome: t }
}

export const nomeLimpo = (bruto: string | null | undefined): string => separarCodigoNome(bruto).nome

/** Inicial para o avatar: primeira letra do nome já sem o código (nunca um dígito do código). */
export function inicialDoNome(bruto: string | null | undefined): string {
  const n = nomeLimpo(bruto)
  return (n.match(/\p{L}/u)?.[0] ?? n.charAt(0) ?? '').toUpperCase()
}

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/**
 * A busca de clientes acha por nome E por código, mesmo com o código colado no nome salvo ("02739 - MARIA").
 * Cada palavra digitada precisa aparecer no nome ou no código (sem diferenciar acento ou maiúscula).
 */
export function casaBuscaCliente(nomeBruto: string | null | undefined, termo: string): boolean {
  const t = semAcento(termoBusca(termo))
  if (!t) return true
  const { codigo, nome } = separarCodigoNome(nomeBruto)
  const alvo = `${semAcento(nome)} ${codigo ?? ''} ${semAcento(nomeBruto ?? '')}`
  return t.split(' ').every((p) => alvo.includes(p))
}

/** Rótulo curto para o selo do código do escritório ("Pasta 02739"); vazio quando não há código. */
export const rotuloPasta = (bruto: string | null | undefined): string | null => {
  const c = separarCodigoNome(bruto).codigo
  return c ? `Pasta ${c}` : null
}
