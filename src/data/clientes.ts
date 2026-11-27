import type { Tarefa } from './tarefas'

export type ClienteResumo = {
  id: string; nome: string; telefone: string | null; origem: string | null; desde: string | null
  /** Código da pasta no escritório (campo próprio). Clientes antigos podem ter o código colado no nome. */
  codigo?: string | null; cpf?: string | null; email?: string | null
  casos?: number; processos?: number
}
export type EdicaoCliente = { nome: string; codigo: string; cpf: string; telefone: string; email: string }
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

/** Código da pasta: o campo próprio vale mais; senão, o que vier colado no nome. */
export function codigoDoCliente(c: Pick<ClienteResumo, 'nome' | 'codigo'>): string | null {
  return (c.codigo ?? '').trim() || separarCodigoNome(c.nome).codigo
}

/**
 * Busca local de clientes: por nome (sem acento), código da pasta, CPF ou telefone (só dígitos, com ou sem DDD/55).
 * Cada palavra precisa casar com algum desses campos.
 */
export function casaClienteCompleto(c: ClienteResumo, termo: string): boolean {
  const t = semAcento(termoBusca(termo))
  if (!t) return true
  const dig = t.replace(/\D/g, '')
  const tel = (c.telefone ?? '').replace(/\D/g, '')
  const cpf = (c.cpf ?? '').replace(/\D/g, '')
  const cod = codigoDoCliente(c) ?? ''
  // Termo que é número (CPF, telefone, código com pontos e traços): compara só os dígitos.
  if (dig.length >= 3 && /^[\d\s().\-/+]+$/.test(t)) {
    return cod.includes(dig) || cpf.includes(dig) || tel.includes(dig) || ('55' + tel).includes(dig)
  }
  const alvo = `${semAcento(nomeLimpo(c.nome))} ${cod} ${semAcento(c.nome)} ${semAcento(c.email ?? '')}`
  return t.split(' ').every((p) => alvo.includes(p))
}

export type OrdemClientes = 'nome' | 'recentes' | 'antigos'
export function ordenarClientes(lista: ClienteResumo[], ordem: OrdemClientes): ClienteResumo[] {
  const l = [...lista]
  if (ordem === 'nome') return l.sort((a, b) => nomeLimpo(a.nome).localeCompare(nomeLimpo(b.nome), 'pt-BR'))
  const t = (c: ClienteResumo) => c.desde ?? ''
  return l.sort((a, b) => (ordem === 'recentes' ? t(b).localeCompare(t(a)) : t(a).localeCompare(t(b))))
}

/** Máscara de CPF ao digitar: 000.000.000-00. */
export function mascaraCpf(t: string): string {
  const d = t.replace(/\D/g, '').slice(0, 11)
  return d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2')
}

/** Máscara de telefone ao digitar: (00) 00000-0000 ou (00) 0000-0000. */
export function mascaraTelefone(t: string): string {
  let d = t.replace(/\D/g, '')
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2)
  d = d.slice(0, 11)
  if (d.length <= 2) return d.length ? `(${d}` : ''
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

/** Erro de um campo do cliente (para mostrar junto do campo), ou null. */
export function erroCampoCliente(campo: keyof EdicaoCliente, v: string, cpfOk: (s: string) => boolean): string | null {
  const d = v.replace(/\D/g, '')
  if (campo === 'nome') return v.replace(/\s+/g, ' ').trim().length < 2 ? 'Informe o nome.' : v.length > 160 ? 'Nome com mais de 160 letras.' : null
  if (campo === 'codigo') return v.trim() && !/^[\p{L}\d./-]{1,20}$/u.test(v.trim()) ? 'Use até 20 letras ou números (sem espaço).' : null
  if (campo === 'cpf') return d && !cpfOk(d) ? 'CPF inválido: confira os números.' : null
  if (campo === 'telefone') { const t = d.startsWith('55') && d.length >= 12 ? d.slice(2) : d; return t && !/^\d{10,11}$/.test(t) ? 'Telefone precisa de DDD e número.' : null }
  if (campo === 'email') return v.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.trim()) ? 'E-mail inválido.' : null
  return null
}

/** Link "tel:" com DDI 55. */
export function linkLigar(telefone: string | null): string | null {
  const d = (telefone ?? '').replace(/\D/g, '')
  if (d.length < 10) return null
  return `tel:+${d.length <= 11 ? '55' + d : d}`
}

/** Dados que ajudam a decidir se dois cadastros são a mesma pessoa: código, CPF (parcial), telefone e desde quando. */
export function dadosParaComparar(c: Partial<ClienteResumo> | undefined, fmtDesde: (iso: string) => string): string[] {
  if (!c) return []
  const cpf = (c.cpf ?? '').replace(/\D/g, '')
  const cod = c.nome !== undefined ? codigoDoCliente({ nome: c.nome ?? '', codigo: c.codigo }) : c.codigo
  return [
    cod ? `Pasta ${cod}` : null,
    cpf.length === 11 ? `CPF ${cpf.slice(0, 3)}.***.***-${cpf.slice(9)}` : null,
    c.telefone ? telefoneTela(c.telefone) : 'Sem telefone',
    c.desde ? `Desde ${fmtDesde(c.desde)}` : null,
  ].filter((x): x is string => !!x)
}
