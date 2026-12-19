import { diaSP } from './seuDia'
import type { TipoTarefa } from './tarefas'

export type Prioridade = 'alta' | 'normal' | 'baixa'
export const ROTULO_PRIORIDADE: Record<Prioridade, string> = { alta: 'Alta', normal: 'Normal', baixa: 'Baixa' }

/** Um passo do modelo (hiadv62). dias = prazo relativo à data de referência (negativo = antes). responsavel null = tipo ou quem aplica. */
export type PassoSequencia = { tipoId: string | null; titulo: string | null; dias: number; prioridade: Prioridade; responsavel: string | null; detalhe: string | null }
export type Sequencia = { id: string; nome: string; referencia: string; passos: PassoSequencia[]; ativo: boolean; ordem: number }
export type EdicaoSequencia = { id?: string; nome: string; referencia: string; passos: PassoSequencia[]; ativo?: boolean }

/** Passo pronto para virar tarefa, como aparece na prévia (a pessoa pode desmarcar, trocar responsável e data). */
export type TarefaPrevista = { n: number; incluir: boolean; tipoId: string | null; /** sem o cliente (o servidor junta) */ nome: string; titulo: string; prazo: string; responsavel: string; prioridade: Prioridade; detalhe: string | null; dias: number }

function somaDias(dia: string, n: number): string {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10)
}

/** Mesma regra do servidor (hiadv_seq_dia): passo "antes" que cai no fim de semana volta para a sexta; "depois" vai para a segunda. */
export function diaDoPasso(base: string, dias: number): string {
  const alvo = somaDias(base, dias)
  const [a, m, d] = alvo.split('-').map(Number)
  const dow = new Date(Date.UTC(a, m - 1, d)).getUTCDay()
  if (dow === 6) return somaDias(alvo, dias < 0 ? -1 : 2)
  if (dow === 0) return somaDias(alvo, dias < 0 ? -2 : 1)
  return alvo
}

/** "10 dias antes", "No dia", "1 dia depois". */
export function textoPrazoRelativo(dias: number, referencia = ''): string {
  if (dias === 0) return referencia ? `No dia (${referencia.toLowerCase()})` : 'No dia'
  const n = Math.abs(dias)
  return `${n} ${n === 1 ? 'dia' : 'dias'} ${dias < 0 ? 'antes' : 'depois'}`
}

/** Nome da tarefa do passo, sem o cliente: o título escrito ou o nome do tipo. */
export function nomeDoPasso(p: Pick<PassoSequencia, 'titulo' | 'tipoId'>, tipos: TipoTarefa[]): string {
  return p.titulo?.trim() || tipos.find((t) => t.id === p.tipoId)?.nome || 'Tarefa'
}

/** Monta a prévia: título com o cliente, data a partir da referência e responsável (passo → tipo → quem aplica). */
export function preverSequencia(s: Sequencia, base: string, tipos: TipoTarefa[], cliente: string | null, eu: string): TarefaPrevista[] {
  return s.passos.map((p, i) => {
    const tipo = tipos.find((t) => t.id === p.tipoId) ?? null
    const nome = nomeDoPasso(p, tipos)
    return {
      n: i + 1, incluir: true, tipoId: p.tipoId, dias: p.dias, prioridade: p.prioridade, nome,
      titulo: cliente?.trim() ? `${nome} · ${cliente.trim()}` : nome,
      prazo: diaDoPasso(base, p.dias),
      responsavel: p.responsavel ?? tipo?.responsavel ?? eu,
      detalhe: p.detalhe ?? tipo?.modelo ?? null,
    }
  })
}

/** Datas que já passaram na prévia (a pessoa decide se mantém). */
export function prazosNoPassado(lista: TarefaPrevista[], hoje: string = diaSP(new Date())): number {
  return lista.filter((t) => t.incluir && t.prazo < hoje).length
}

export function validarSequencia(s: EdicaoSequencia, existentes: Sequencia[]): string | null {
  const nome = s.nome.trim()
  if (nome.length < 2 || nome.length > 60) return 'Dê um nome de 2 a 60 letras ao workflow.'
  if (existentes.some((x) => x.id !== s.id && x.nome.trim().toLowerCase() === nome.toLowerCase())) return 'Já existe um workflow com esse nome.'
  const ref = s.referencia.trim()
  if (ref.length < 2 || ref.length > 40) return 'Diga qual é a data de referência (ex.: Data da perícia).'
  if (!s.passos.length) return 'Coloque pelo menos uma tarefa no workflow.'
  if (s.passos.length > 30) return 'Um workflow vai até 30 tarefas.'
  for (const [i, p] of s.passos.entries()) {
    if (!p.tipoId && !p.titulo?.trim()) return `Tarefa ${i + 1}: escolha o tipo ou escreva o que fazer.`
    if ((p.titulo ?? '').trim().length > 120) return `Tarefa ${i + 1}: o título passa de 120 letras.`
    if (!Number.isInteger(p.dias) || p.dias < -365 || p.dias > 365) return `Tarefa ${i + 1}: o prazo vai de 365 dias antes a 365 dias depois.`
  }
  return null
}

/** Passos em ordem de data (o que vem antes primeiro). */
export function ordenarPassos(passos: PassoSequencia[]): PassoSequencia[] {
  return passos.map((p, i) => [p, i] as const).sort((a, b) => a[0].dias - b[0].dias || a[1] - b[1]).map(([p]) => p)
}

const PRIORIDADES = new Set(['alta', 'normal', 'baixa'])
/** Lê um passo vindo do servidor (snake_case). */
export function lerPasso(x: Record<string, unknown>): PassoSequencia {
  const pr = String(x.prioridade ?? 'normal')
  return {
    tipoId: (x.tipo_id as string) || null, titulo: (x.titulo as string) || null, dias: Number(x.dias ?? 0) || 0,
    prioridade: (PRIORIDADES.has(pr) ? pr : 'normal') as Prioridade, responsavel: (x.responsavel as string) || null, detalhe: (x.detalhe as string) || null,
  }
}
export function passoParaServidor(p: PassoSequencia): Record<string, unknown> {
  return { tipo_id: p.tipoId, titulo: p.titulo?.trim() || null, dias: p.dias, prioridade: p.prioridade, responsavel: p.responsavel || null, detalhe: p.detalhe?.trim() || null }
}
