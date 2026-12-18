import { diasAte, horaCurta, type MpCompromisso } from './dados'

/** Lembrete que aparece no topo do Meu Processo: 7 dias antes (a semana inteira), na véspera e no dia. */
export type MpLembrete = { marco: 'semana' | 'amanha' | 'hoje'; compromisso: MpCompromisso; titulo: string; texto: string; levar: string[] }

const LEVAR: Record<string, string[]> = {
  Perícia: ['Documento com foto (RG ou CNH)', 'Carteira de trabalho', 'Todos os exames, laudos e atestados, os antigos também', 'Receitas e a lista dos remédios que você usa'],
  Audiência: ['Documento com foto (RG ou CNH)', 'Os documentos que a equipe pediu', 'Se for por vídeo: celular carregado e internet boa'],
}

/** O compromisso mais próximo dentro de 7 dias vira lembrete. Mais longe, já passou ou sem compromisso: nada. */
export function lembreteDoDia(compromissos: MpCompromisso[], agora = new Date()): MpLembrete | null {
  const proximo = compromissos
    .filter((c) => new Date(c.quando).getTime() > agora.getTime() && diasAte(c.quando, agora) <= 7)
    .sort((a, b) => a.quando.localeCompare(b.quando))[0]
  if (!proximo) return null
  const n = diasAte(proximo.quando, agora)
  const tipo = proximo.tipo
  const marco = n === 0 ? 'hoje' : n === 1 ? 'amanha' : 'semana'
  const titulo = marco === 'hoje' ? `Hoje é a sua ${tipo.toLowerCase()}, às ${horaCurta(proximo.quando)}`
    : marco === 'amanha' ? `Amanhã é a sua ${tipo.toLowerCase()}, às ${horaCurta(proximo.quando)}`
    : `Falta${n === 7 ? ' 1 semana' : `m ${n} dias`} para a sua ${tipo.toLowerCase()}`
  const texto = marco === 'hoje' ? 'Saia com folga e chegue 30 minutos antes. Se surgir um imprevisto, avise a equipe agora pela conversa.'
    : marco === 'amanha' ? 'Separe hoje o que levar e confira o endereço. Se não puder ir, avise a equipe ainda hoje.'
    : 'Já dá para separar os documentos. Se faltar algum exame, avise a equipe pela conversa.'
  return { marco, compromisso: proximo, titulo, texto, levar: LEVAR[tipo] ?? LEVAR.Audiência! }
}
