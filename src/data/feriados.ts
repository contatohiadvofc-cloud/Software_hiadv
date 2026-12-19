/**
 * Feriados nacionais e recesso forense para MOSTRAR no calendário (a contagem oficial de prazo é do servidor,
 * com a tabela de feriados do escritório). Recesso de 20/12 a 20/01: CPC, art. 220.
 */
const FIXOS: Record<string, string> = {
  '01-01': 'Confraternização Universal', '04-21': 'Tiradentes', '05-01': 'Dia do Trabalho', '09-07': 'Independência',
  '10-12': 'Nossa Senhora Aparecida', '11-02': 'Finados', '11-15': 'Proclamação da República', '11-20': 'Consciência Negra', '12-25': 'Natal',
}

/** Carnaval (segunda e terça), Sexta-feira Santa e Corpus Christi, contados a partir da Páscoa. */
export function feriadosMoveis(ano: number): Record<string, string> {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31), diaP = ((h + l - 7 * m + 114) % 31) + 1
  const pascoa = Date.UTC(ano, mes - 1, diaP, 12)
  const em = (n: number) => new Date(pascoa + n * 86400000).toISOString().slice(0, 10)
  return { [em(-48)]: 'Carnaval', [em(-47)]: 'Carnaval', [em(-2)]: 'Sexta-feira Santa', [em(60)]: 'Corpus Christi' }
}

/** Nome do feriado nacional do dia (AAAA-MM-DD), ou null. */
export function feriadoNacional(dia: string): string | null {
  return FIXOS[dia.slice(5)] ?? feriadosMoveis(Number(dia.slice(0, 4)))[dia] ?? null
}

/** Dia dentro do recesso forense (20/12 a 20/01). */
export const emRecesso = (dia: string): boolean => { const md = dia.slice(5); return md >= '12-20' || md <= '01-20' }

export type MarcaDia = { feriado: string | null; recesso: boolean }
/** O que o calendário mostra no dia: feriado (nacional ou do escritório) e recesso. */
export function marcaDoDia(dia: string, locais: { dia: string; nome: string }[] = []): MarcaDia {
  return { feriado: feriadoNacional(dia) ?? locais.find((x) => x.dia === dia)?.nome ?? null, recesso: emRecesso(dia) }
}
