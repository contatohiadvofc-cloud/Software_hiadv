import {
  EXPEDIENTE_PADRAO, estaLiberado, fimDoExpediente, horaLocal, mensagemAviso, mensagemFora, noExpediente, resumoExpediente,
  validarExpediente, voltaDoExpediente, type Expediente,
} from '../../src/data/horario'

// Brasília é UTC-3 o ano todo (sem horário de verão desde 2019).
const br = (iso: string) => new Date(`${iso}-03:00`)
const comercial: Expediente = { ...EXPEDIENTE_PADRAO, ligado: true } // seg a sex, 8h às 18h
const noite: Expediente = { ...EXPEDIENTE_PADRAO, ligado: true, inicio: '22:00', fim: '06:00', dias: [1, 2, 3, 4, 5] }

describe('horaLocal', () => {
  it('usa a hora de Brasília, não a do aparelho', () => {
    // 18/12/2026 é sexta; 02:30 UTC de sábado = 23:30 de sexta em Brasília
    expect(horaLocal(new Date('2026-12-19T02:30:00Z'))).toEqual({ dia: 5, min: 23 * 60 + 30 })
  })
})

describe('noExpediente', () => {
  it('dentro e fora do horário comercial', () => {
    expect(noExpediente(comercial, br('2026-12-18T08:00'))).toBe(true)
    expect(noExpediente(comercial, br('2026-12-18T17:59'))).toBe(true)
    expect(noExpediente(comercial, br('2026-12-18T18:00'))).toBe(false)
    expect(noExpediente(comercial, br('2026-12-18T07:59'))).toBe(false)
    expect(noExpediente(comercial, br('2026-12-19T10:00'))).toBe(false) // sábado
  })
  it('turno que vira a meia-noite', () => {
    expect(noExpediente(noite, br('2026-12-18T23:00'))).toBe(true) // sexta à noite
    expect(noExpediente(noite, br('2026-12-19T05:59'))).toBe(true) // madrugada de sábado, começou na sexta
    expect(noExpediente(noite, br('2026-12-19T23:00'))).toBe(false) // sábado à noite não está marcado
    expect(noExpediente(noite, br('2026-12-14T03:00'))).toBe(false) // madrugada de segunda: domingo não está marcado
  })
  it('sem dias marcados nunca está dentro', () => {
    expect(noExpediente({ ...comercial, dias: [] }, br('2026-12-18T10:00'))).toBe(false)
  })
})

describe('estaLiberado', () => {
  const agoraFora = br('2026-12-18T20:00')
  it('ADM, fundador e exceção ficam livres', () => {
    expect(estaLiberado({ sujeito: false, expediente: comercial }, agoraFora)).toBe(true)
  })
  it('horário desligado ou sem configuração libera', () => {
    expect(estaLiberado(null, agoraFora)).toBe(true)
    expect(estaLiberado({ sujeito: true, expediente: null }, agoraFora)).toBe(true)
    expect(estaLiberado({ sujeito: true, expediente: { ...comercial, ligado: false } }, agoraFora)).toBe(true)
  })
  it('equipe fora do horário fica travada', () => {
    expect(estaLiberado({ sujeito: true, expediente: comercial }, agoraFora)).toBe(false)
    expect(estaLiberado({ sujeito: true, expediente: comercial }, br('2026-12-18T10:00'))).toBe(true)
  })
})

describe('fim, volta e mensagens', () => {
  it('fim do expediente de hoje', () => {
    expect(fimDoExpediente(comercial, br('2026-12-18T17:45'))?.getTime()).toBe(br('2026-12-18T18:00').getTime())
    expect(fimDoExpediente(comercial, br('2026-12-18T19:00'))).toBeNull()
  })
  it('sexta à noite volta na segunda às 8h', () => {
    expect(voltaDoExpediente(comercial, br('2026-12-18T19:00'))?.getTime()).toBe(br('2026-12-21T08:00').getTime())
    expect(mensagemFora(comercial, br('2026-12-18T19:00'))).toBe('Fora do horário de acesso do escritório. Volta segunda, às 8h.')
  })
  it('de madrugada volta hoje; à noite volta amanhã', () => {
    expect(mensagemFora(comercial, br('2026-12-17T06:00'))).toBe('Fora do horário de acesso do escritório. Volta hoje, às 8h.')
    expect(mensagemFora(comercial, br('2026-12-16T21:00'))).toBe('Fora do horário de acesso do escritório. Volta amanhã, às 8h.')
  })
  it('minutos aparecem quando existem', () => {
    const e = { ...comercial, inicio: '08:30', fim: '17:45' }
    expect(mensagemFora(e, br('2026-12-16T21:00'))).toBe('Fora do horário de acesso do escritório. Volta amanhã, às 8h30.')
    expect(mensagemAviso(br('2026-12-16T17:45'))).toBe('O horário de acesso do escritório termina às 17h45. Salve o que estiver fazendo.')
  })
})

describe('resumo e validação', () => {
  it('resumo curto para a tela do ADM', () => {
    expect(resumoExpediente(comercial)).toBe('Seg a sex, das 8h às 18h')
    expect(resumoExpediente({ ...comercial, dias: [1, 3, 5], inicio: '09:30' })).toBe('Seg, Qua, Sex, das 9h30 às 18h')
    expect(resumoExpediente(EXPEDIENTE_PADRAO)).toBe('Desligado: a equipe entra a qualquer hora.')
  })
  it('valida horas e dias', () => {
    expect(validarExpediente(comercial)).toBeNull()
    expect(validarExpediente({ ...comercial, inicio: '8h' })).toMatch(/formato/)
    expect(validarExpediente({ ...comercial, fim: '08:00' })).toMatch(/iguais/)
    expect(validarExpediente({ ...comercial, dias: [] })).toMatch(/dia/)
    expect(validarExpediente(noite)).toBeNull()
  })
})
