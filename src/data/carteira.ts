import { digitosCnj, numeroProcessoTela } from './processos'

/** Carteira de processos (hiadv77): todos os processos do escritório numa tabela, sem substituir o quadro por área. */
export type CasoDaCarteira = { id: string; area: string; produto: string | null; status: string; final: boolean; responsavel: string | null; valorCausa: number | null }
export type ProcessoCarteira = {
  id: string
  numeroCnj: string | null
  apelido: string | null
  classe: string | null
  tribunal: string | null
  orgao: string | null
  fase: string | null
  ativo: boolean
  concluido: boolean
  resultado: string | null
  ultimaNovidade: string | null
  cliente: { id: string; nome: string } | null
  casos: CasoDaCarteira[]
  responsaveis: { email: string; nome: string }[]
  proximoPrazo: { id: string; titulo: string; prazo: string; fatal: boolean } | null
}

/** Sem movimento há este número de dias: o processo aparece em "Parados". */
export const PARADO_PROCESSO_DIAS = 60

export type Situacao = 'andamento' | 'parado' | 'encerrado'
export type AbaCarteira = 'andamento' | 'parados' | 'encerrados' | 'todos'

const DIA = 86_400_000

/** Encerrado: processo inativo ou concluído, ou todos os casos ligados numa etapa final. Parado: sem movimento há 60+ dias. */
export function situacaoDe(p: ProcessoCarteira, agora = Date.now()): Situacao {
  if (!p.ativo || p.concluido || (p.casos.length > 0 && p.casos.every((c) => c.final))) return 'encerrado'
  if (p.ultimaNovidade && agora - new Date(p.ultimaNovidade).getTime() >= PARADO_PROCESSO_DIAS * DIA) return 'parado'
  return 'andamento'
}

export function naAba(p: ProcessoCarteira, aba: AbaCarteira, agora = Date.now()): boolean {
  const s = situacaoDe(p, agora)
  if (aba === 'todos') return true
  if (aba === 'encerrados') return s === 'encerrado'
  if (aba === 'parados') return s === 'parado'
  return s !== 'encerrado'
}

export function contarAbas(lista: ProcessoCarteira[], agora = Date.now()): Record<AbaCarteira, number> {
  const n = { andamento: 0, parados: 0, encerrados: 0, todos: lista.length }
  for (const p of lista) {
    const s = situacaoDe(p, agora)
    if (s === 'encerrado') n.encerrados++
    else { n.andamento++; if (s === 'parado') n.parados++ }
  }
  return n
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Busca por cliente, número (com ou sem pontuação), classe, órgão, tribunal, área, produto, etapa ou responsável. */
export function buscar(lista: ProcessoCarteira[], termo: string): ProcessoCarteira[] {
  const t = semAcento(termo.trim())
  if (!t) return lista
  const dig = digitosCnj(termo)
  return lista.filter((p) => {
    if (dig.length >= 4 && digitosCnj(p.numeroCnj).includes(dig)) return true
    const texto = [p.cliente?.nome, p.apelido, p.classe, p.orgao, p.tribunal, p.fase, p.resultado,
      ...p.casos.flatMap((c) => [c.area, c.produto, c.status]), ...p.responsaveis.map((r) => r.nome)].filter(Boolean).join(' ')
    return semAcento(texto).includes(t)
  })
}

export type Ordem = 'movimento' | 'prazo' | 'cliente'
export function ordenar(lista: ProcessoCarteira[], ordem: Ordem): ProcessoCarteira[] {
  const l = [...lista]
  if (ordem === 'cliente') return l.sort((a, b) => (a.cliente?.nome ?? '\uffff').localeCompare(b.cliente?.nome ?? '\uffff', 'pt-BR'))
  if (ordem === 'prazo') return l.sort((a, b) => (a.proximoPrazo?.prazo ?? '9999').localeCompare(b.proximoPrazo?.prazo ?? '9999'))
  return l.sort((a, b) => (b.ultimaNovidade ?? '').localeCompare(a.ultimaNovidade ?? ''))
}

/** Soma do valor da causa dos casos em andamento (só quando o campo foi preenchido). */
export function valorEmDisputa(lista: ProcessoCarteira[], agora = Date.now()): number | null {
  let soma = 0; let algum = false
  for (const p of lista) {
    if (situacaoDe(p, agora) === 'encerrado') continue
    for (const c of p.casos) if (c.valorCausa != null) { soma += c.valorCausa; algum = true }
  }
  return algum ? soma : null
}

export const tituloProcesso = (p: ProcessoCarteira): string => p.apelido || (p.numeroCnj ? numeroProcessoTela(p.numeroCnj) : 'Sem número')

/** Valor da causa vindo do campo personalizado: aceita número ou texto "R$ 12.345,67". */
export function lerValor(v: unknown): number | null {
  if (v == null || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const s = String(v).replace(/[^\d,.-]/g, '')
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s)
  return Number.isFinite(n) ? n : null
}

/** Converte a resposta do servidor (hiadv_carteira_processos). */
export function lerCarteira(bruto: unknown): ProcessoCarteira[] {
  const lista = Array.isArray(bruto) ? (bruto as Record<string, any>[]) : []
  return lista.map((p) => ({
    id: String(p.id), numeroCnj: p.numero_cnj ?? null, apelido: p.apelido ?? null, classe: p.classe ?? null,
    tribunal: p.tribunal ?? null, orgao: p.orgao ?? null, fase: p.fase ?? null, ativo: p.ativo !== false, concluido: p.concluido === true,
    resultado: p.resultado ?? null, ultimaNovidade: p.ultima_novidade ?? null,
    cliente: p.cliente ? { id: String(p.cliente.id), nome: String(p.cliente.nome ?? '') } : null,
    casos: ((p.casos ?? []) as Record<string, any>[]).map((k) => ({ id: String(k.id), area: String(k.area ?? ''), produto: k.produto ?? null, status: String(k.status ?? ''), final: k.final === true, responsavel: k.responsavel ?? null, valorCausa: lerValor(k.valor_causa) })),
    responsaveis: ((p.responsaveis ?? []) as Record<string, any>[]).map((r) => ({ email: String(r.email ?? ''), nome: String(r.nome ?? r.email ?? '') })),
    proximoPrazo: p.proximo_prazo?.prazo ? { id: String(p.proximo_prazo.id), titulo: String(p.proximo_prazo.titulo ?? ''), prazo: String(p.proximo_prazo.prazo), fatal: p.proximo_prazo.fatal === true } : null,
  }))
}
