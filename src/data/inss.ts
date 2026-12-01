// Leitor do INSS: o que a extensão do Chrome registrou (requerimentos, situações e comentários), em linha do tempo.
export type TipoEventoInss = 'situacao' | 'comentario' | 'exigencia' | 'decisao' | 'agendamento'
export type EventoInss = { tipo: TipoEventoInss; quando: string | null; texto: string; capturado: string; por: string }
export type RequerimentoInss = { protocolo: string; servico: string | null; situacao: string | null; atualizado: string; eventos: EventoInss[] }
export type ChaveInss = { ativa: boolean; criada?: string; ultimoUso?: string | null }

export const ROTULO_EVENTO_INSS: Record<TipoEventoInss, string> = {
  situacao: 'Situação', comentario: 'Comentário', exigencia: 'Exigência', decisao: 'Decisão', agendamento: 'Agendamento',
}

const TIPOS = new Set<TipoEventoInss>(['situacao', 'comentario', 'exigencia', 'decisao', 'agendamento'])

export function lerLinhaInss(v: unknown): RequerimentoInss[] {
  if (!Array.isArray(v)) return []
  return v.filter((r) => r && typeof r.protocolo === 'string').map((r) => ({
    protocolo: r.protocolo, servico: r.servico ?? null, situacao: r.situacao ?? null, atualizado: String(r.atualizado ?? ''),
    eventos: (Array.isArray(r.eventos) ? r.eventos : []).filter((e: { tipo: TipoEventoInss; texto: unknown }) => TIPOS.has(e.tipo) && typeof e.texto === 'string')
      .map((e: EventoInss) => ({ tipo: e.tipo, quando: e.quando ?? null, texto: e.texto, capturado: String(e.capturado ?? ''), por: String(e.por ?? '') })),
  }))
}

/** Código que a pessoa cola na extensão: o endereço do banco, a chave publicável e o token pessoal (nunca a chave secreta). */
export function codigoExtensao(url: string, chavePublica: string, token: string): string {
  if (!/^[0-9a-f]{64}$/.test(token)) throw new Error('Token inválido.')
  return 'HIADV1.' + btoa(JSON.stringify({ u: url.replace(/\/$/, ''), k: chavePublica, t: token }))
}

/** Dias desde a última leitura: para o aviso "lido há 12 dias". */
export function diasDesde(iso: string, agora = new Date()): number {
  return Math.max(0, Math.floor((agora.getTime() - new Date(iso).getTime()) / 864e5))
}

export function inssDemo(): RequerimentoInss[] {
  const d = (n: number) => { const x = new Date(); x.setDate(x.getDate() - n); return x.toISOString() }
  const dia = (n: number) => d(n).slice(0, 10)
  return [{
    protocolo: '1234567890', servico: 'Auxílio-Acidente', situacao: 'Exigência', atualizado: d(1),
    eventos: [
      { tipo: 'agendamento', quando: dia(2), texto: 'Perícia agendada na APS Joaçaba.', capturado: d(1), por: 'ana@exemplo.test' },
      { tipo: 'exigencia', quando: dia(5), texto: 'Apresentar a CAT e o laudo do acidente no prazo de 30 dias.', capturado: d(1), por: 'ana@exemplo.test' },
      { tipo: 'situacao', quando: dia(5), texto: 'Exigência', capturado: d(1), por: 'ana@exemplo.test' },
      { tipo: 'comentario', quando: dia(10), texto: 'Tarefa encaminhada para avaliação médica.', capturado: d(8), por: 'ana@exemplo.test' },
      { tipo: 'situacao', quando: dia(12), texto: 'Em análise', capturado: d(8), por: 'ana@exemplo.test' },
    ],
  }]
}
