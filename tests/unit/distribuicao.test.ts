import { escolher, lerDistribuicao, minutosAteInicio, noHorario, paraSalvar, resumoHorario, rotuloMotivo, validarDistribuicao, EXPEDIENTE_PADRAO, type Distribuicao, type PessoaDistribuicao } from '../../src/data/distribuicao'

// 2026-12-16 é quarta-feira. Horários em São Paulo (UTC-3).
const qua10h = new Date('2026-12-16T13:00:00Z')
const qua20h = new Date('2026-12-16T23:00:00Z')
const sex19h = new Date('2026-12-18T22:00:00Z')

const p = (email: string, abertas = 0, horario: PessoaDistribuicao['horario'] = null, incluida = true): PessoaDistribuicao => ({ email, nome: email.split('@')[0], incluida, horario, abertas })
const base: Distribuicao = {
  configurado: true, modo: 'vez', retornoDias: 90, expediente: { ...EXPEDIENTE_PADRAO }, ultimo: null, agora: null,
  pessoas: [p('ana@x.br', 3), p('bia@x.br', 1), p('caio@x.br', 2)],
}

describe('distribuição das conversas', () => {
  it('confere o horário em São Paulo', () => {
    expect(noHorario(EXPEDIENTE_PADRAO, qua10h)).toBe(true)
    expect(noHorario(EXPEDIENTE_PADRAO, qua20h)).toBe(false)
    expect(minutosAteInicio(EXPEDIENTE_PADRAO, qua20h)).toBe(12 * 60)
    // sexta 19h: próximo começo é segunda 8h
    expect(minutosAteInicio(EXPEDIENTE_PADRAO, sex19h)).toBe(5 * 60 + 24 * 60 * 2 + 8 * 60)
    expect(minutosAteInicio({ dias: [], inicio: '08:00', fim: '18:00' }, qua10h)).toBeNull()
    // turno de terça 22h às 6h: quarta 5h ainda conta; quarta 7h não
    const noite = { dias: [2], inicio: '22:00', fim: '06:00' }
    expect(noHorario(noite, new Date('2026-12-16T08:00:00Z'))).toBe(true)
    expect(noHorario(noite, new Date('2026-12-16T10:00:00Z'))).toBe(false)
  })

  it('um de cada vez segue a ordem e volta ao começo', () => {
    expect(escolher(base, qua10h)).toEqual({ email: 'ana@x.br', motivo: 'vez' })
    expect(escolher({ ...base, ultimo: 'ana@x.br' }, qua10h).email).toBe('bia@x.br')
    expect(escolher({ ...base, ultimo: 'caio@x.br' }, qua10h).email).toBe('ana@x.br')
    expect(escolher({ ...base, ultimo: 'saiu@x.br' }, qua10h).email).toBe('ana@x.br')
  })

  it('menos conversas abertas escolhe a menor carga', () => {
    expect(escolher({ ...base, modo: 'carga' }, qua10h)).toEqual({ email: 'bia@x.br', motivo: 'carga' })
  })

  it('só recebe quem está no horário', () => {
    const tarde = { dias: [1, 2, 3, 4, 5], inicio: '13:00', fim: '18:00' }
    const d = { ...base, modo: 'carga' as const, pessoas: [p('ana@x.br', 3), p('bia@x.br', 0, tarde)] }
    expect(escolher(d, qua10h).email).toBe('ana@x.br')
  })

  it('fora do expediente vai para quem começa primeiro', () => {
    const cedo = { dias: [1, 2, 3, 4, 5], inicio: '07:00', fim: '12:00' }
    const d = { ...base, pessoas: [p('ana@x.br'), p('bia@x.br', 5, cedo), p('caio@x.br')] }
    expect(escolher(d, qua20h)).toEqual({ email: 'bia@x.br', motivo: 'fora' })
  })

  it('ignora quem não está na lista', () => {
    const d = { ...base, pessoas: [p('ana@x.br', 0, null, false), p('bia@x.br', 9)] }
    expect(escolher(d, qua10h).email).toBe('bia@x.br')
    expect(escolher({ ...base, pessoas: [p('ana@x.br', 0, null, false)] }, qua10h)).toEqual({ email: null, motivo: null })
  })

  it('valida a tela', () => {
    expect(validarDistribuicao(base)).toBeNull()
    expect(validarDistribuicao({ ...base, retornoDias: 400 })).toMatch(/0 a 365/)
    expect(validarDistribuicao({ ...base, expediente: { dias: [], inicio: '08:00', fim: '18:00' } })).toMatch(/ao menos um dia/)
    expect(validarDistribuicao({ ...base, expediente: { dias: [1], inicio: '08:00', fim: '08:00' } })).toMatch(/diferentes/)
    expect(validarDistribuicao({ ...base, expediente: { dias: [1], inicio: '22:00', fim: '06:00' } })).toBeNull()
    expect(validarDistribuicao({ ...base, pessoas: base.pessoas.map((x) => ({ ...x, incluida: false })) })).toMatch(/ao menos uma pessoa/)
    expect(validarDistribuicao({ ...base, pessoas: [p('ana@x.br', 0, { dias: [1], inicio: '8h', fim: '18:00' })] })).toMatch(/ana: use horas/)
  })

  it('monta o corpo do salvar só com quem está incluído', () => {
    const d = { ...base, pessoas: [p('ana@x.br', 0, { dias: [3, 1, 1], inicio: '13:00', fim: '18:00' }), p('bia@x.br', 0, null, false), p('caio@x.br')] }
    expect(paraSalvar(d)).toEqual({
      modo: 'vez', retorno_dias: 90, expediente: { dias: [1, 2, 3, 4, 5], inicio: '08:00', fim: '18:00' },
      pessoas: [{ email: 'ana@x.br', dias: [1, 3], inicio: '13:00', fim: '18:00' }, { email: 'caio@x.br' }],
    })
  })

  it('explica o motivo em uma linha', () => {
    expect(rotuloMotivo('vez')).toBe('Na vez do rodízio')
    expect(rotuloMotivo('carga')).toBe('Menos conversas abertas')
    expect(rotuloMotivo('fora')).toBe('Fora do expediente')
    expect(rotuloMotivo('retorno:40')).toBe('Voltou em 40 dias, mesmo atendente')
    expect(rotuloMotivo('retorno:1')).toBe('Voltou em 1 dia, mesmo atendente')
    expect(rotuloMotivo('retorno:0')).toBe('Voltou hoje, mesmo atendente')
    expect(rotuloMotivo(null)).toBeNull()
    expect(rotuloMotivo('outra')).toBeNull()
  })

  it('resume o horário', () => {
    expect(resumoHorario(EXPEDIENTE_PADRAO)).toBe('Seg a Sex, 08:00–18:00')
    expect(resumoHorario({ dias: [1, 3], inicio: '13:00', fim: '18:00' })).toBe('Seg, Qua, 13:00–18:00')
    expect(resumoHorario({ dias: [1, 2, 3, 4, 5, 6, 7], inicio: '00:00', fim: '23:59' })).toBe('Todos os dias, 00:00–23:59')
  })

  it('lê a resposta do servidor', () => {
    const d = lerDistribuicao({
      configurado: true, modo: 'vez', retorno_dias: 60, ultimo: 'ana@x.br',
      expediente: { dias: [1, 2, 3], inicio: '09:00', fim: '17:00' },
      pessoas: [{ email: 'ana@x.br', nome: 'Ana', incluida: true, dias: [6], inicio: '08:00', fim: '12:00', abertas: 2 }, { email: 'bia@x.br', nome: 'Bia', incluida: false, dias: null, inicio: null, fim: null, abertas: 0 }],
      agora: { email: 'ana@x.br', motivo: 'vez' },
    })
    expect(d.modo).toBe('vez')
    expect(d.retornoDias).toBe(60)
    expect(d.expediente).toEqual({ dias: [1, 2, 3], inicio: '09:00', fim: '17:00' })
    expect(d.pessoas[0].horario).toEqual({ dias: [6], inicio: '08:00', fim: '12:00' })
    expect(d.pessoas[1].horario).toBeNull()
    expect(d.agora).toEqual({ email: 'ana@x.br', motivo: 'vez' })
    expect(lerDistribuicao({}).expediente).toEqual(EXPEDIENTE_PADRAO)
  })
})
