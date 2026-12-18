import { describe, it, expect } from 'vitest'
import { escaparIcs, icsCompromisso, linkComoChegar } from '../../src/mp/agenda'

describe('Meu Processo: agenda com três alarmes', () => {
  const c = { tipo: 'Perícia médica', quando: '2026-12-08T17:30:00Z', local: 'Agência do INSS de Joaçaba, Rua Getúlio Vargas, 100' }
  const ics = icsCompromisso(c, 'Silva & Prado Advocacia', new Date('2026-11-30T12:00:00Z'))
  it('tem o evento no horário certo (UTC) e duração de 1 hora', () => {
    expect(ics).toContain('DTSTART:20261208T173000Z')
    expect(ics).toContain('DTEND:20261208T183000Z')
    expect(ics.split('\r\n')[0]).toBe('BEGIN:VCALENDAR')
  })
  it('tem exatamente três alarmes: 7 dias, véspera e 3 horas antes', () => {
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(3)
    expect(ics).toContain('TRIGGER:-P7D')
    expect(ics).toContain('TRIGGER:-P1D')
    expect(ics).toContain('TRIGGER:-PT3H')
  })
  it('escapa vírgula, ponto e vírgula e quebra de linha no local', () => {
    expect(ics).toContain('LOCATION:Agência do INSS de Joaçaba\\, Rua Getúlio Vargas\\, 100')
    expect(escaparIcs('a;b' + String.fromCharCode(10) + 'c')).toBe(String.raw`a\;b\nc`)
  })
  it('monta a rota do Google Maps com o endereço codificado', () => {
    expect(linkComoChegar('Rua XV, 308')).toBe('https://www.google.com/maps/dir/?api=1&destination=Rua%20XV%2C%20308')
  })
})
