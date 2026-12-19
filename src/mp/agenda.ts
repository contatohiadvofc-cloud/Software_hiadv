/**
 * Compromisso do cliente (perícia, audiência) como arquivo de agenda (.ics) com TRÊS alarmes:
 * 7 dias antes, na véspera e 3 horas antes. A agenda do celular toca mesmo sem internet e sem permissão de notificação.
 */
const doisDig = (n: number) => String(n).padStart(2, '0')
function utc(d: Date): string {
  return `${d.getUTCFullYear()}${doisDig(d.getUTCMonth() + 1)}${doisDig(d.getUTCDate())}T${doisDig(d.getUTCHours())}${doisDig(d.getUTCMinutes())}00Z`
}
/** Escapa texto para o formato iCalendar (RFC 5545, seção 3.3.11). */
export function escaparIcs(t: string): string {
  return t.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, (c) => `\\${c}`)
}

export function icsCompromisso(c: { tipo: string; quando: string; local: string | null }, escritorio: string, agora = new Date()): string {
  const ini = new Date(c.quando)
  const fim = new Date(ini.getTime() + 60 * 60_000)
  const titulo = `${c.tipo} (${escritorio})`
  const uid = `${utc(ini)}-${c.tipo.toLowerCase().replace(/[^a-z0-9]+/g, '-')}@meu-processo.hiadv.com.br`
  const linhas = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HiAdv//Meu Processo//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${utc(agora)}`, `DTSTART:${utc(ini)}`, `DTEND:${utc(fim)}`,
    `SUMMARY:${escaparIcs(titulo)}`,
    ...(c.local ? [`LOCATION:${escaparIcs(c.local)}`] : []),
    `DESCRIPTION:${escaparIcs(`Leve documento com foto e os exames. Dúvidas: fale com ${escritorio} pelo Meu Processo.`)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escaparIcs(`Daqui a 7 dias: ${c.tipo}`)}`, 'TRIGGER:-P7D', 'END:VALARM',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escaparIcs(`Amanhã: ${c.tipo}`)}`, 'TRIGGER:-P1D', 'END:VALARM',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escaparIcs(`Daqui a 3 horas: ${c.tipo}`)}`, 'TRIGGER:-PT3H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ]
  return linhas.join('\r\n') + '\r\n'
}

/** Link do Google Maps com a rota até o local (abre o app do Maps no celular). Sem chave, sem custo. */
export function linkComoChegar(local: string): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(local)}`
}

/** Baixa o .ics; no celular, abre direto na agenda. */
export function baixarAgenda(conteudo: string, nome: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: 'text/calendar;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Nome de arquivo simples e sem acento: "pericia-medica-2026-12-08.ics". */
export function nomeArquivoAgenda(tipo: string, quando: string): string {
  const base = tipo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'compromisso'
  return `${base}-${quando.slice(0, 10)}.ics`
}
