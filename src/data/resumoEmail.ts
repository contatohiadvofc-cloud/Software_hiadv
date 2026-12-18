// Resumo do dia e relatório semanal por e-mail (hiadv66). O conteúdo e o HTML vêm do mesmo núcleo da função de envio.
export { emailDaSemana, emailDoDia, lerRelatorioSemana, lerResumoDia, pctNoPrazo, situacaoMeta, type RelatorioSemana, type ResumoDia } from '../../supabase/functions/resumo-email/nucleo'
import { lerRelatorioSemana, lerResumoDia, type RelatorioSemana, type ResumoDia } from '../../supabase/functions/resumo-email/nucleo'

export type MetaPessoa = { email: string; nome: string; tarefasSemana: number | null; noPrazoPct: number | null }
export type ConfigResumo = {
  diario: boolean
  semanal: boolean
  gestor: boolean
  ultimo: { tipo: string; ok: boolean; quando: string } | null
  metas: MetaPessoa[] | null
}
export type TipoResumo = 'diario' | 'semanal'

export function lerConfigResumo(x: unknown): ConfigResumo {
  const o = (x ?? {}) as Record<string, unknown>
  const u = o.ultimo as Record<string, unknown> | null | undefined
  return {
    diario: o.diario === true, semanal: o.semanal === true, gestor: o.gestor === true,
    ultimo: u ? { tipo: String(u.tipo ?? ''), ok: u.ok === true, quando: String(u.quando ?? '') } : null,
    metas: Array.isArray(o.metas) ? (o.metas as Record<string, unknown>[]).map((m) => ({
      email: String(m.email ?? ''), nome: String(m.nome ?? ''),
      tarefasSemana: m.tarefas_semana == null ? null : Number(m.tarefas_semana), noPrazoPct: m.no_prazo_pct == null ? null : Number(m.no_prazo_pct),
    })) : null,
  }
}

export function lerPrevia(tipo: TipoResumo, x: unknown): ResumoDia | RelatorioSemana {
  const o = (x ?? {}) as Record<string, unknown>
  if (o.ok === false) throw new Error(String(o.erro ?? 'Não deu para montar a prévia.'))
  const r = tipo === 'semanal' ? lerRelatorioSemana(x) : lerResumoDia(x)
  if (!r) throw new Error('Não deu para montar a prévia.')
  return r
}

/** Campo de meta: vazio = sem meta; senão inteiro dentro do limite. Devolve o número, null (vazio) ou a mensagem de erro. */
export function lerMeta(v: string, max: number): number | null | { erro: string } {
  const t = v.trim()
  if (!t) return null
  if (!/^\d{1,3}$/.test(t) || Number(t) > max) return { erro: `Use um número de 0 a ${max}.` }
  return Number(t)
}
