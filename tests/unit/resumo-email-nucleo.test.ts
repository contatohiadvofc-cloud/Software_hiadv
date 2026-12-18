import { describe, expect, it } from 'vitest'
import { ddmm, diaPorExtenso, emailDaSemana, emailDoDia, esc, hojeBrasilia, lerRelatorioSemana, lerResumoDia, pctNoPrazo, segundaPassada, situacaoMeta, vazio, type ResumoDia } from '../../supabase/functions/resumo-email/nucleo'
import { lerConfigResumo, lerMeta, lerPrevia } from '../../src/data/resumoEmail'

const APP = 'https://hiadv.com.br/app.html'
const dia: ResumoDia = {
  tipo: 'diario', dia: '2026-12-18', nome: 'Bia', escritorio: 'Escritório Fictício',
  prazos: [{ rotulo: 'Prazo fatal', iniciais: 'M. S.', data: '2026-12-18' }, { rotulo: 'Prazo fatal', iniciais: null, data: '2026-12-19' }],
  hoje: [{ rotulo: 'Perícia médica', iniciais: 'M. S.', data: '2026-12-18' }],
  atrasadas: 7, atrasadas_lista: [{ rotulo: 'Tarefa', iniciais: null, data: '2026-12-15' }],
  pericias: [{ rotulo: 'Perícia médica', iniciais: 'M. S.', hora: '14:30' }], audiencias: [], publicacoes: 2,
}

describe('resumo por e-mail: datas', () => {
  it('formata e acha a semana anterior', () => {
    expect(ddmm('2026-12-18')).toBe('18/12')
    expect(ddmm(null)).toBe('')
    expect(diaPorExtenso('2026-12-18')).toBe('sexta, 18/12')
    expect(segundaPassada('2026-12-21')).toBe('2026-12-14') // segunda -> segunda anterior
    expect(segundaPassada('2026-12-18')).toBe('2026-12-07') // sexta -> segunda da semana anterior
    expect(hojeBrasilia(new Date('2026-12-18T02:00:00Z'))).toBe('2026-12-17') // 23h em Brasília
  })
})

describe('resumo do dia', () => {
  it('assunto conta prazos, compromissos e tarefas', () => {
    const e = emailDoDia(dia, APP)
    expect(e.assunto).toBe('Seu dia 18/12: 2 prazos fatais, 1 compromisso, 1 tarefa')
    expect(e.html).toContain('Hoje · Prazo fatal · M. S.')
    expect(e.html).toContain('Amanhã · Prazo fatal')
    expect(e.html).toContain('14:30 · Perícia médica · M. S.')
    expect(e.html).toContain('e mais 6')
    expect(e.html).toContain('2 publicações novas')
    expect(e.html).toContain(`href="${APP}"`)
    expect(e.texto).toContain('ATRASADAS (7)')
  })
  it('dia vazio diz que está tudo em dia', () => {
    const v: ResumoDia = { ...dia, prazos: [], hoje: [], atrasadas: 0, atrasadas_lista: [], pericias: [], publicacoes: null }
    expect(vazio(v)).toBe(true)
    const e = emailDoDia(v, APP)
    expect(e.assunto).toBe('Seu dia 18/12: tudo em dia')
    expect(e.html).toContain('Tudo em dia.')
  })
  it('escapa o que vem do banco', () => {
    expect(esc('<b>"x"</b>')).toBe('&lt;b&gt;&quot;x&quot;&lt;/b&gt;')
    const e = emailDoDia({ ...dia, nome: '<script>', escritorio: 'A & B' }, APP)
    expect(e.html).not.toContain('<script>')
    expect(e.html).toContain('A &amp; B')
  })
  it('lê o json do banco com campos faltando', () => {
    expect(lerResumoDia(null)).toBeNull()
    expect(lerResumoDia({ tipo: 'semanal' })).toBeNull()
    const d = lerResumoDia({ tipo: 'diario', dia: '2026-12-18' })!
    expect(d.prazos).toEqual([]); expect(d.atrasadas).toBe(0); expect(d.publicacoes).toBeNull()
  })
})

describe('relatório da semana', () => {
  const r = lerRelatorioSemana({
    tipo: 'semanal', inicio: '2026-12-07', fim: '2026-12-13', escritorio: 'Escritório Fictício', prazos_cumpridos: 4, prazos_vencidos: 1, casos_novos: null,
    pessoas: [
      { nome: 'Ana', feitas: 10, no_prazo: 9, atrasadas: 0, meta_tarefas: 8, meta_no_prazo: 90 },
      { nome: 'Bia', feitas: 5, no_prazo: 3, atrasadas: 2, meta_tarefas: 8, meta_no_prazo: null },
      { nome: 'Caio', feitas: 0, no_prazo: 0, atrasadas: 0, meta_tarefas: null, meta_no_prazo: null },
    ],
  })!
  it('compara com a meta', () => {
    expect(pctNoPrazo(r.pessoas[0])).toBe(90)
    expect(pctNoPrazo(r.pessoas[2])).toBeNull()
    expect(situacaoMeta(r.pessoas[0])).toBe('bateu')
    expect(situacaoMeta(r.pessoas[1])).toBe('abaixo')
    expect(situacaoMeta(r.pessoas[2])).toBe('sem_meta')
  })
  it('monta assunto e tabela', () => {
    const e = emailDaSemana(r, APP)
    expect(e.assunto).toBe('Semana 07/12 a 13/12: 1 de 2 na meta, 1 vencidos')
    expect(e.html).toContain('bateu a meta')
    expect(e.html).toContain('abaixo da meta')
    expect(e.html).toContain('meta: 8 tarefas, 90% no prazo')
    expect(e.html).not.toContain('Casos novos')
    expect(e.texto).toContain('- Bia: 5 feitas, 60% no prazo, 2 atrasadas')
  })
})

describe('tela do resumo', () => {
  it('lê a configuração e a prévia', () => {
    const c = lerConfigResumo({ diario: true, gestor: false, metas: null })
    expect(c).toEqual({ diario: true, semanal: false, gestor: false, ultimo: null, metas: null })
    expect(lerConfigResumo({ metas: [{ email: 'a@x', nome: 'A', tarefas_semana: 5, no_prazo_pct: null }] }).metas).toEqual([{ email: 'a@x', nome: 'A', tarefasSemana: 5, noPrazoPct: null }])
    expect(() => lerPrevia('semanal', { ok: false, erro: 'O relatório semanal é do Gestor.' })).toThrow('O relatório semanal é do Gestor.')
    expect(lerPrevia('diario', { tipo: 'diario', dia: '2026-12-18' }).tipo).toBe('diario')
  })
  it('valida a meta', () => {
    expect(lerMeta('', 100)).toBeNull()
    expect(lerMeta(' 12 ', 500)).toBe(12)
    expect(lerMeta('101', 100)).toEqual({ erro: 'Use um número de 0 a 100.' })
    expect(lerMeta('1a', 100)).toEqual({ erro: 'Use um número de 0 a 100.' })
  })
})
