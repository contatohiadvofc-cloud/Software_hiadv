import { datasDoPrazo, internoDe, tarefasPorDia, validarInterno, type Tarefa } from '../../src/data/tarefas'
import { prazoInterno } from '../../src/data/ficha'
import { marcosDoPrazo, refDoCompromisso, type Compromisso } from '../../src/data/agenda'
import { REGRAS_PADRAO, validarRegras } from '../../src/data/atencao'

const t = (id: string, prazo: string | null, fatal = false, interno: string | null = null): Tarefa => ({ id, titulo: id, detalhe: null, prazo, fatal, interno, responsavel: null })

describe('prazo interno ao lado do fatal', () => {
  it('lê o interno do banco só quando vem antes do fatal', () => {
    expect(internoDe('2026-12-16', '2026-12-18')).toBe('2026-12-16')
    expect(internoDe('2026-12-18', '2026-12-18')).toBeNull()
    expect(internoDe('2026-12-16', null)).toBeNull()
    expect(internoDe(null, '2026-12-18')).toBeNull()
  })
  it('mostra as duas datas, ou só o fatal', () => {
    expect(datasDoPrazo(t('a', '2026-12-18', true, '2026-12-16'))).toBe('Interno 16/12 · Fatal 18/12')
    expect(datasDoPrazo(t('a', '2026-12-18', true))).toBe('Fatal 18/12')
    expect(datasDoPrazo(t('a', '2026-12-18'))).toBe('')
  })
  it('no calendário o prazo aparece no dia do interno e no do fatal', () => {
    const m = tarefasPorDia([t('a', '2026-12-18', true, '2026-12-16'), t('b', '2026-12-16')])
    expect(m.get('2026-12-16')!.map((x) => x.id).sort()).toEqual(['a', 'b'])
    expect(m.get('2026-12-18')!.map((x) => x.id)).toEqual(['a'])
  })
  it('o interno não passa do fatal', () => {
    expect(validarInterno('2026-12-19', '2026-12-18')).toMatch(/não pode passar/)
    expect(validarInterno('2026-12-18', '2026-12-18')).toBeNull()
    expect(validarInterno('', '2026-12-18')).toBeNull()
  })
  it('volta N dias úteis pulando fim de semana e feriado da contagem', () => {
    // fatal segunda 28/12/2026; 25/12 (sexta) é feriado
    expect(prazoInterno('2026-12-28', 2, '2026-12-01', ['2026-12-25'])).toBe('2026-12-23')
    expect(prazoInterno('2026-12-28', 2, '2026-12-01')).toBe('2026-12-24')
    expect(prazoInterno('2026-12-28', 0, '2026-12-01')).toBe('2026-12-28')
  })
  it('na Agenda vira dois itens que citam um ao outro', () => {
    const f: Compromisso = { id: 't:x1', tipo: 'prazo', titulo: 'Recurso', cliente: '', clienteId: null, dia: '2026-12-18', hora: '', local: 'JEF', quem: 'Ana' }
    const [i, fa] = marcosDoPrazo(f, '2026-12-16')
    expect(i).toMatchObject({ dia: '2026-12-16', marco: 'interno', local: 'Fatal 18/12 · JEF' })
    expect(fa).toMatchObject({ dia: '2026-12-18', marco: 'fatal', local: 'Interno 16/12 · JEF' })
    expect(refDoCompromisso(i.id)).toBe('x1')
    expect(marcosDoPrazo(f, null)).toHaveLength(1)
  })
  it('a regra vem com 2 dias úteis e aceita de 0 a 10', () => {
    expect(REGRAS_PADRAO.prazoInternoDias).toBe(2)
    expect(validarRegras({ ...REGRAS_PADRAO, prazoInternoDias: 11 })).toMatch(/Prazo interno/)
    expect(validarRegras({ ...REGRAS_PADRAO, prazoInternoDias: 0 })).toBeNull()
  })
})
