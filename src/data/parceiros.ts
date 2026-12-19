/**
 * Parceiros do escritório (hiadv84): cadastro, compartilhamento por caso, termo de sigilo e rateio.
 *
 * Quem decide o que o parceiro vê é o servidor (docs/sql/hiadv84-parceiros.sql). Aqui ficam os tipos,
 * as validações dos formulários e as contas do rateio que a tela mostra.
 */
import { lerValor, moeda } from './financeiro'

export type Parceiro = {
  id: string
  nome: string
  /** Contatos e percentual só chegam para o ADM. */
  email: string | null
  oab: string | null
  telefone: string | null
  areas: string[]
  percentualPadrao: number | null
  observacao: string | null
  ativo: boolean
  /** Tem login no HiAdv (convidado como parceiro em Equipe e acessos com o mesmo e-mail). */
  temLogin: boolean
  /** Quando aceitou o termo de sigilo da versão atual. */
  aceitouEm: string | null
  casosAtivos: number
}

export type EdicaoParceiro = {
  id?: string
  nome: string
  email: string
  oab: string
  telefone: string
  areas: string[]
  percentualPadrao: string
  observacao: string
}

export type SituacaoCompartilhamento = 'ativo' | 'vencido' | 'revogado' | 'inativo'
export type Compartilhamento = {
  id: string
  parceiroId: string
  nome: string
  email: string | null
  percentual: number | null
  veDocumentos: boolean
  veFinanceiro: boolean
  expiraEm: string | null
  compartilhadoEm: string
  compartilhadoPor: string | null
  revogadoEm: string | null
  situacao: SituacaoCompartilhamento
  temLogin: boolean
  /** Última vez que ele abriu ou baixou algo deste caso (auditoria). */
  ultimoAcesso: string | null
}

export type NovoCompartilhamento = {
  caso: string
  parceiro: string
  percentual: string
  veDocumentos: boolean
  veFinanceiro: boolean
  expiraEm: string
}

/** Uma linha do histórico de acesso do parceiro (para o ADM). */
export interface AcessoParceiro { em: string; acao: string; caso: string | null; ip: string | null; navegador: string | null }

/** Erro do servidor quando o parceiro tenta usar o sistema sem o termo aceito (hiadv84_portao). */
export function erroDoTermo(e: unknown): boolean {
  return e instanceof Error && /termo de sigilo/i.test(e.message)
}

/** "Chrome no Windows" a partir do user-agent; curto e sem versão. */
export function navegadorCurto(ua: string | null): string | null {
  if (!ua) return null
  const nav = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : null
  const so = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : null
  if (!nav && !so) return 'Outro navegador'
  return [nav ?? 'Navegador', so && `no ${so}`].filter(Boolean).join(' ')
}

export type EstadoParceiro = { parceiro: false } | { parceiro: true; versao: number; escritorio: string | null; aceitoEm: string | null; casos: number }

export type MinhaParte = { percentual: number | null; recebido: number; aReceber: number; repassado: number }

export type CasoRateio = { casoId: string; cliente: string | null; percentual: number | null; entrou: number; parte: number }
export type RateioParceiro = { parceiroId: string; nome: string; telefone: string | null; entrou: number; parte: number; repassado: number; casos: CasoRateio[] }
export type NovoRepasse = { parceiro: string; valor: string; data: string; descricao: string }

export const VERSAO_TERMO = 1
export const ROTULO_SITUACAO: Record<SituacaoCompartilhamento, string> = { ativo: 'Com acesso', vencido: 'Acesso vencido', revogado: 'Sem acesso', inativo: 'Parceiro desativado' }

/** Texto do termo de sigilo que o parceiro aceita no primeiro acesso (versão VERSAO_TERMO). */
export function textoTermo(escritorio: string | null): string[] {
  const esc = escritorio?.trim() || 'o escritório'
  return [
    `Você vai ver casos que ${esc} compartilhou com você, como parceiro. Eles contêm dados pessoais e, às vezes, dados de saúde dos clientes, protegidos pela LGPD e pelo sigilo profissional.`,
    'Use as informações só para trabalhar nesses casos. Não copie, não repasse e não guarde fora do HiAdv o que não for necessário.',
    'Cada caso aberto e cada documento baixado fica registrado. O escritório pode tirar o seu acesso a qualquer momento, e ele também vence na data combinada.',
  ]
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** "30", "30,5", "12.5%" → número de 0 a 100; null se vazio; NaN se inválido. */
export function lerPercentual(t: string): number | null {
  const s = t.replace('%', '').trim().replace(',', '.')
  if (!s) return null
  const n = Number(s)
  return Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n * 100) / 100 : NaN
}

export function validarParceiro(p: EdicaoParceiro): string | null {
  if (p.nome.trim().length < 2) return 'Informe o nome do parceiro.'
  if (p.nome.trim().length > 120) return 'Nome com até 120 letras.'
  if (p.email.trim() && !EMAIL.test(p.email.trim())) return 'Confira o e-mail.'
  const tel = p.telefone.replace(/\D/g, '')
  if (tel && (tel.length < 10 || tel.length > 13)) return 'Confira o WhatsApp com DDD.'
  if (p.oab.trim().length > 30) return 'OAB com até 30 letras.'
  if (Number.isNaN(lerPercentual(p.percentualPadrao))) return 'Percentual de 0 a 100.'
  if (p.observacao.trim().length > 500) return 'Observação com até 500 letras.'
  return null
}

export function validarCompartilhamento(n: NovoCompartilhamento, hoje: string, outros: number): string | null {
  if (!n.parceiro) return 'Escolha o parceiro.'
  const pct = lerPercentual(n.percentual)
  if (Number.isNaN(pct)) return 'Percentual de 0 a 100.'
  if (pct !== null && pct + outros > 100) return 'Os percentuais dos parceiros deste caso passam de 100%.'
  if (n.expiraEm && !/^\d{4}-\d{2}-\d{2}$/.test(n.expiraEm)) return 'Confira a data de fim.'
  if (n.expiraEm && n.expiraEm < hoje) return 'A data de fim não pode ser no passado.'
  return null
}

export function validarRepasse(r: NovoRepasse, hoje: string): string | null {
  if (!r.parceiro) return 'Escolha o parceiro.'
  if (!lerValor(r.valor)) return 'Informe o valor.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.data)) return 'Informe a data do repasse.'
  if (r.data > hoje) return 'O repasse é registrado depois de feito: hoje ou antes.'
  if (r.descricao.trim().length > 200) return 'Observação com até 200 letras.'
  return null
}

/** Soma dos percentuais dos outros parceiros com acesso no caso (para não passar de 100%). */
export function percentualOutros(lista: Compartilhamento[], parceiro: string): number {
  return lista.filter((c) => c.parceiroId !== parceiro && c.situacao !== 'revogado').reduce((s, c) => s + (c.percentual ?? 0), 0)
}

/** Parceiros ativos ligados à área (para perguntar no caso novo). */
export function parceirosDaArea(lista: Parceiro[], area: string): Parceiro[] {
  return lista.filter((p) => p.ativo && p.areas.includes(area))
}

/** Quanto falta repassar ao parceiro no período (nunca negativo). */
export const aRepassar = (r: RateioParceiro) => Math.max(0, Math.round((r.parte - r.repassado) * 100) / 100)

export function totaisRateio(lista: RateioParceiro[]) {
  return lista.reduce((t, r) => ({ entrou: t.entrou + r.entrou, parte: t.parte + r.parte, repassado: t.repassado + r.repassado, falta: t.falta + aRepassar(r) }),
    { entrou: 0, parte: 0, repassado: 0, falta: 0 })
}

/** Mensagem cordial para avisar o parceiro do repasse (o advogado revisa e envia no WhatsApp). */
export function mensagemRepasse(r: RateioParceiro, valor: number, escritorio: string): string {
  const nome = r.nome.split(' ')[0]
  return `Olá, ${nome}! Aqui é do ${escritorio}. Registramos o repasse de ${moeda(valor)} referente à sua parte nos casos em parceria. Qualquer dúvida, estamos à disposição.`
}

/** Linha curta do compartilhamento para a ficha do caso. */
export function resumoCompartilhamento(c: Compartilhamento): string {
  const partes = [c.percentual !== null ? `${String(c.percentual).replace('.', ',')}%` : null, c.veDocumentos ? 'vê documentos' : 'sem documentos',
    c.veFinanceiro ? 'vê a parte dele' : 'sem financeiro']
  if (c.expiraEm) partes.push(`até ${c.expiraEm.slice(8, 10)}/${c.expiraEm.slice(5, 7)}/${c.expiraEm.slice(0, 4)}`)
  return partes.filter(Boolean).join(' · ')
}
