import { corpoEvento, emailDoIdToken, iniciais, textoAssinatura, tituloEvento, tokenPerdido, urlConsentimento } from '../../supabase/functions/google-agenda/nucleo'

describe('google agenda: o que vai para o Google', () => {
  it('iniciais sem as ligações do nome', () => {
    expect(iniciais('Maria da Silva Souza')).toBe('M. S. S.')
    expect(iniciais('  ')).toBe('')
    expect(iniciais(null)).toBe('')
  })
  it('título discreto por padrão; nome só quando o ADM liberou', () => {
    expect(tituloEvento('pericia', { tipo: 'medica', cliente: 'Rita Moura' }, 'iniciais')).toBe('Perícia médica · R. M.')
    expect(tituloEvento('audiencia', { tipo: 'instrucao', cliente: 'Rita Moura' }, 'nome')).toBe('Audiência instrução · Rita Moura')
    expect(tituloEvento('prazo', { titulo: 'Réplica · Rita Moura' }, 'iniciais')).toBe('Prazo fatal')
    expect(tituloEvento('prazo', { titulo: 'Réplica' }, 'nome')).toBe('Prazo fatal · Réplica')
  })
  it('perícia com horário, local, lembretes e link; sem dado sensível', () => {
    const c = corpoEvento('pericia', 'abc', { tipo: 'medica', quando: '2026-12-21T12:30:00Z', local: 'Central de Perícias', cliente: 'Rita Moura' }, 'iniciais', 'https://hiadv.com.br/agenda')!
    expect(c.summary).toBe('Perícia médica · R. M.')
    expect(c.start).toEqual({ dateTime: '2026-12-21T12:30:00.000Z', timeZone: 'America/Sao_Paulo' })
    expect(c.end).toEqual({ dateTime: '2026-12-21T13:30:00.000Z', timeZone: 'America/Sao_Paulo' })
    expect(c.location).toBe('Central de Perícias')
    expect(c.visibility).toBe('private')
    expect(String(c.description)).toContain('https://hiadv.com.br/agenda')
    expect(JSON.stringify(c)).not.toContain('Rita')
  })
  it('prazo é de dia inteiro e não leva o detalhe da tarefa', () => {
    const c = corpoEvento('prazo', 't1', { titulo: 'Réplica', dia: '2026-12-31' }, 'iniciais', 'x')!
    expect(c.start).toEqual({ date: '2026-12-31' })
    expect(c.end).toEqual({ date: '2027-01-01' })
    expect(c.location).toBeUndefined()
  })
  it('cancelado, apagado ou sem data sai da agenda', () => {
    expect(corpoEvento('pericia', 'a', { cancelado: true, quando: '2026-12-21T12:30:00Z' }, 'iniciais', 'x')).toBeNull()
    expect(corpoEvento('pericia', 'a', null, 'iniciais', 'x')).toBeNull()
    expect(corpoEvento('prazo', 'a', { dia: null }, 'iniciais', 'x')).toBeNull()
  })
  it('assinatura não depende da ordem das chaves', () => {
    expect(textoAssinatura({ a: 1, b: { d: 2, c: 3 } })).toBe(textoAssinatura({ b: { c: 3, d: 2 }, a: 1 }))
  })
  it('consentimento pede só a agenda criada pelo HiAdv, com token offline', () => {
    const u = new URL(urlConsentimento('id', 'https://x.supabase.co/functions/v1/google-agenda', 'est'))
    expect(u.searchParams.get('scope')).toBe('openid email https://www.googleapis.com/auth/calendar.app.created')
    expect(u.searchParams.get('access_type')).toBe('offline')
    expect(u.searchParams.get('state')).toBe('est')
  })
  it('token perdido e e-mail do id_token', () => {
    expect(tokenPerdido(400, '{"error":"invalid_grant"}')).toBe(true)
    expect(tokenPerdido(500, '')).toBe(false)
    const payload = btoa(JSON.stringify({ email: 'Ana@Exemplo.br' })).replace(/=+$/, '')
    expect(emailDoIdToken(`h.${payload}.s`)).toBe('ana@exemplo.br')
    expect(emailDoIdToken('lixo')).toBeNull()
  })
})
