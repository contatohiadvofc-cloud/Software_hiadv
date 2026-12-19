/** Resumo da publicação em três blocos e tarefas sugeridas pela IA (função "ia", formato "blocos").
 *  A IA só devolve dados (JSON validado aqui e no servidor); nada vira tarefa sem o "Confirmar" do advogado.
 *  O prazo de cada tarefa é calculado pela calculadora do HiAdv (feriados e suspensões), nunca pela IA. */
import { limparTextoPublicacao, type Contagem, type Justica } from './publicacoes'

export type TarefaSugerida = {
  /** nome de um dos tipos de tarefa do escritório, ou null */
  tipo: string | null
  titulo: string
  detalhe: string
  /** dias escritos no texto da publicação (ou um prazo interno curto, se não for fatal) */
  prazoDias: number | null
  contagem: Contagem
  /** só é fatal quando o número de dias está escrito no texto da publicação */
  fatal: boolean
}

export type TriagemPublicacao = { aconteceu: string; importa: string; proximo: string; tarefas: TarefaSugerida[] }

export const MAX_TAREFAS_SUGERIDAS = 5

/** O que a IA deve fazer (o servidor usa o mesmo texto; mantenha os dois iguais). */
export const INSTRUCAO_TRIAGEM = [
  'Leia a publicação abaixo e preencha os campos pedidos, em português do Brasil, frases curtas e diretas.',
  '"aconteceu": em até duas frases, o que o juízo decidiu, determinou ou intimou.',
  '"importa": em até duas frases, por que isso importa para o cliente e para o processo (efeito, risco ou ônus).',
  '"proximo": a providência que o advogado deve conferir e decidir.',
  `"tarefas": de 0 a ${MAX_TAREFAS_SUGERIDAS} tarefas internas do escritório para cumprir a providência, na ordem em que devem ser feitas. Não repita a mesma tarefa.`,
  '"tipo": exatamente um dos TIPOS DE TAREFA DO ESCRITÓRIO listados, ou null se nenhum servir.',
  '"titulo": o que precisa ser feito, em até 80 caracteres, sem o nome do cliente.',
  '"prazo_dias": o número de dias do prazo SOMENTE quando ele estiver escrito no texto da publicação; para uma tarefa interna de preparo, no máximo 5 dias; nos outros casos, null.',
  '"fatal": true somente para o prazo processual escrito no texto da publicação.',
  '"contagem": "uteis" para prazo processual em dias úteis; "corridos" quando o texto disser dias corridos.',
  'Não calcule datas, não invente prazo, evento, documento ou fato que não esteja no texto.',
].join('\n')

/** Formato que a IA precisa devolver (structured outputs da API da Claude). */
export const ESQUEMA_TRIAGEM = {
  type: 'object',
  additionalProperties: false,
  required: ['aconteceu', 'importa', 'proximo', 'tarefas'],
  properties: {
    aconteceu: { type: 'string' },
    importa: { type: 'string' },
    proximo: { type: 'string' },
    tarefas: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['tipo', 'titulo', 'detalhe', 'prazo_dias', 'contagem', 'fatal'],
        properties: {
          tipo: { anyOf: [{ type: 'string' }, { type: 'null' }] },
          titulo: { type: 'string' },
          detalhe: { type: 'string' },
          prazo_dias: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
          contagem: { type: 'string', enum: ['uteis', 'corridos'] },
          fatal: { type: 'boolean' },
        },
      },
    },
  },
} as const

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '').slice(0, max)
const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** O número de dias aparece no texto da publicação ("15 (quinze) dias", "prazo de 5 dias")? */
export function diasNoTexto(publicacao: string | null, dias: number): boolean {
  const t = semAcento(limparTextoPublicacao(publicacao))
  return new RegExp(`(^|\\D)${dias}\\s*(\\([a-z ]+\\)\\s*)?(dias?|horas?)\\b`).test(t)
}

/** Confere a resposta da IA campo a campo. Lança erro com mensagem pronta para a tela. */
export function lerTriagem(bruto: unknown, tiposDoEscritorio: string[], publicacao: string | null): TriagemPublicacao {
  const o = (bruto && typeof bruto === 'object' && !Array.isArray(bruto) ? bruto : null) as Record<string, unknown> | null
  if (!o) throw new Error('A IA respondeu fora do formato. Tente de novo.')
  const aconteceu = texto(o.aconteceu, 600); const importa = texto(o.importa, 600); const proximo = texto(o.proximo, 600)
  if (!aconteceu || !proximo) throw new Error('A IA respondeu fora do formato. Tente de novo.')
  const tipos = new Map(tiposDoEscritorio.map((t) => [semAcento(t), t]))
  const vistas = new Set<string>()
  const tarefas: TarefaSugerida[] = []
  for (const item of Array.isArray(o.tarefas) ? o.tarefas : []) {
    if (tarefas.length >= MAX_TAREFAS_SUGERIDAS) break
    const t = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    const titulo = texto(t.titulo, 120)
    if (titulo.length < 2 || vistas.has(semAcento(titulo))) continue
    vistas.add(semAcento(titulo))
    const n = typeof t.prazo_dias === 'number' && Number.isInteger(t.prazo_dias) && t.prazo_dias > 0 && t.prazo_dias <= 365 ? t.prazo_dias : null
    const escrito = n != null && diasNoTexto(publicacao, n)
    // prazo que não está no texto só vale como preparo interno curto, e nunca é fatal
    const prazoDias = n != null && (escrito || n <= 5) ? n : null
    tarefas.push({
      tipo: typeof t.tipo === 'string' ? tipos.get(semAcento(t.tipo)) ?? null : null,
      titulo,
      detalhe: texto(t.detalhe, 600),
      prazoDias,
      contagem: t.contagem === 'corridos' ? 'corridos' : 'uteis',
      fatal: t.fatal === true && escrito,
    })
  }
  return { aconteceu, importa, proximo, tarefas }
}

/** Justiça pelo número CNJ (dígito J): 4 federal, 5 trabalho, 8 estadual. */
export function justicaDoCnj(cnj: string | null): Justica | null {
  const d = (cnj ?? '').replace(/\D/g, '')
  if (d.length !== 20) return null
  return d[13] === '4' ? 'federal' : d[13] === '5' ? 'trabalho' : d[13] === '8' ? 'estadual' : null
}

/** Rascunho editável na tela, antes do "Confirmar". */
export type RascunhoTarefa = TarefaSugerida & { incluir: boolean; tipoId: string | null; prazo: string; responsavel: string }

/** Título da tarefa no padrão do HiAdv ("O que fazer · Cliente"). */
export function tituloComCliente(titulo: string, cliente: string | null): string {
  const t = titulo.trim()
  return (cliente ? `${t} · ${cliente}` : t).slice(0, 200)
}
