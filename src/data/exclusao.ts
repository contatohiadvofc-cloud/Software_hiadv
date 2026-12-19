/**
 * Excluir pessoa da equipe e escritório de teste (docs/sql/hiadv85).
 * A trava de verdade é do servidor; aqui ficam só as regras para mostrar o botão certo e a frase certa.
 */
import type { MembroAcesso } from './permissoes'

/** Quem foi excluído continua na lista da equipe só para o nome aparecer no histórico. */
export const SUFIXO_EXCLUIDO = ' (conta excluída)'
export const nomeNaEquipe = (nome: string, excluido: boolean) => (excluido ? `${nome}${SUFIXO_EXCLUIDO}` : nome)
export const estaExcluido = (nome: string) => nome.endsWith(SUFIXO_EXCLUIDO)

/** Excluir aparece só para quem já está desativado, nunca para fundador nem para si mesmo. */
export function podeExcluirMembro(m: Pick<MembroAcesso, 'ativo' | 'fundador' | 'email'>, meuEmail: string | null | undefined): boolean {
  return !m.ativo && !m.fundador && m.email.toLowerCase() !== (meuEmail ?? '').toLowerCase()
}

/** Quem pode receber as tarefas abertas: ativo, não é a própria pessoa. */
export function quemRecebe(membros: MembroAcesso[], saindo: string): MembroAcesso[] {
  return membros.filter((m) => m.ativo && m.email !== saindo)
}

export type TesteParado = {
  id: string; nome: string; cidade: string | null; situacao: 'teste' | 'suspenso'; testeAte: string | null
  ultimoUso: string | null; pessoas: number; clientes: number
}
export type EscritorioExcluido = { id: string; nome: string; cidade: string | null; excluidoEm: string; excluidoPor: string | null; apagarEm: string }
export type TestesCentral = { parados: TesteParado[]; excluidos: EscritorioExcluido[] }

const DIA = 86_400_000
const meiaNoite = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())

/** Dias inteiros desde uma data (aaaa-mm-dd ou ISO) até hoje. */
export function diasDesde(iso: string | null | undefined, hoje = new Date()): number | null {
  if (!iso) return null
  return Math.round((meiaNoite(hoje).getTime() - meiaNoite(new Date(iso.length === 10 ? `${iso}T00:00:00` : iso)).getTime()) / DIA)
}

/** "Teste vencido há 42 dias", "Suspenso" etc. */
export function fraseParado(t: Pick<TesteParado, 'situacao' | 'testeAte'>, hoje = new Date()): string {
  if (t.situacao === 'suspenso') return 'Suspenso, sem pagamento'
  const d = diasDesde(t.testeAte, hoje)
  if (d == null) return 'Teste vencido'
  return d === 1 ? 'Teste vencido há 1 dia' : `Teste vencido há ${d} dias`
}

/** "Apaga de vez em 12 dias (02/03/2027)". */
export function fraseApagar(apagarEm: string, hoje = new Date()): string {
  const falta = -(diasDesde(apagarEm, hoje) ?? 0)
  const data = apagarEm.slice(0, 10).split('-').reverse().join('/')
  if (falta <= 0) return `Será apagado de vez na próxima limpeza (${data})`
  return falta === 1 ? `Apaga de vez amanhã (${data})` : `Apaga de vez em ${falta} dias (${data})`
}

/** O nome digitado bate com o do escritório (sem diferença de maiúsculas e espaços nas pontas). */
export const nomeConfere = (digitado: string, nome: string) => digitado.trim().toLowerCase() === nome.trim().toLowerCase() && nome.trim().length > 0
