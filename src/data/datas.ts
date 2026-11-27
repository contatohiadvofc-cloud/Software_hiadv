// Datas sempre em pt-BR e no fuso de Brasília, qualquer que seja o idioma do navegador ou do aparelho.
// O campo <input type="date"> segue o idioma do navegador (sai "mm/dd/yyyy" num Chrome em inglês);
// por isso os formulários usam CampoData, que digita dd/mm/aaaa e guarda AAAA-MM-DD.

export const TZ = 'America/Sao_Paulo'
const fmtDia = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' })
const fmtDiaHora = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const fmtMes = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' })
const fmtSemana = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' })

const ehIso = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s)

/** "2026-11-27" (dia) ou um instante ISO → "27/11/2026". Vazio/indefinido → "". */
export function dataBR(v: string | null | undefined): string {
  if (!v) return ''
  if (ehIso(v)) return `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}`
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '' : fmtDia.format(d)
}

export function dataHoraBR(v: string | null | undefined): string {
  if (!v) return ''
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '' : fmtDiaHora.format(d).replace(',', ' às')
}

/** "novembro de 2026" a partir de ano e mês (1-12). */
export const mesBR = (ano: number, mes: number) => fmtMes.format(new Date(Date.UTC(ano, mes - 1, 1)))
/** "sexta-feira, 27 de novembro" a partir de AAAA-MM-DD. */
export const diaSemanaBR = (iso: string) => fmtSemana.format(new Date(`${iso}T12:00:00Z`))

/** Máscara de digitação: só dígitos, vira dd/mm/aaaa aos poucos. */
export function mascaraData(t: string): string {
  const d = t.replace(/\D/g, '').slice(0, 8)
  if (d.length <= 2) return d
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`
}

/** "27/11/2026" → "2026-11-27"; data impossível (31/02) ou incompleta → null. */
export function lerDataBR(t: string): string | null {
  const m = t.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (!m) return null
  const [dd, mm, aa] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (aa < 1900 || aa > 2100 || mm < 1 || mm > 12) return null
  const d = new Date(Date.UTC(aa, mm - 1, dd))
  if (d.getUTCDate() !== dd || d.getUTCMonth() !== mm - 1) return null
  return `${m[3]}-${m[2]}-${m[1]}`
}

export function somarDias(iso: string, n: number): string {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10)
}

/** Semanas (domingo a sábado) do mês, para a visão calendário. Dias de fora do mês vêm com fora = true. */
export function semanasDoMes(ano: number, mes: number): { iso: string; fora: boolean }[][] {
  const primeiro = new Date(Date.UTC(ano, mes - 1, 1))
  const inicio = somarDias(primeiro.toISOString().slice(0, 10), -primeiro.getUTCDay())
  const semanas: { iso: string; fora: boolean }[][] = []
  let dia = inicio
  for (let s = 0; s < 6; s++) {
    const semana = []
    for (let i = 0; i < 7; i++) { semana.push({ iso: dia, fora: Number(dia.slice(5, 7)) !== mes }); dia = somarDias(dia, 1) }
    semanas.push(semana)
    if (Number(dia.slice(5, 7)) !== mes && s >= 3) break
  }
  return semanas
}
