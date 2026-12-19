import { COMPLEMENTO_GERID, COTA_GERID, COTA_GERID_TESTE, RECURSOS_POR_PLANO, cotaGerid, estadoCotaGerid } from '../../src/data/planos'
import { lerCotaGerid } from '../../src/data/inss'
import { avisoCotaGerid, fimTolerancia } from '../../src/routes/CotaGerid'

test('Monitor GERID: cotas e faixas decididas pelo Felipe (18/12/2026)', () => {
  expect(COTA_GERID).toEqual({ pro: 15, premium: 50, senior: 150, supremo: 150 })
  expect(COTA_GERID_TESTE).toBe(60)
  expect(COMPLEMENTO_GERID.faixas.map((f) => [f.protocolos, f.preco])).toEqual([[100, 29.9], [300, 59.9], [1000, 119.9]])
  expect(RECURSOS_POR_PLANO.pro).toContain('leitor_inss')
})

test('cota soma plano (ou teste) e faixa', () => {
  expect(cotaGerid('pro', false, 0)).toBe(15)
  expect(cotaGerid('premium', false, 300)).toBe(350)
  expect(cotaGerid('senior', true, 0)).toBe(60)
})

test('estado da cota: aviso aos 80% e aos 100%', () => {
  expect(estadoCotaGerid(39, 50)).toBe('ok')
  expect(estadoCotaGerid(40, 50)).toBe('perto')
  expect(estadoCotaGerid(50, 50)).toBe('cheia')
})

test('leitura do servidor e avisos', () => {
  const c = lerCotaGerid({ cota: 15, usados: 16, faixa: 0, base: 15, cheia_desde: '2026-12-01', bloqueia_novos: false })!
  expect(c.cheiaDesde).toBe('2026-12-01')
  expect(fimTolerancia('2026-12-01')).toBe('2026-12-31')
  expect(avisoCotaGerid(c)).toMatch(/até 31\/12\/2026/)
  expect(avisoCotaGerid({ ...c, bloqueiaNovos: true })).toMatch(/esperam a troca de faixa/)
  expect(avisoCotaGerid({ ...c, cota: null })).toBeNull()
  expect(lerCotaGerid(null)).toBeNull()
})
