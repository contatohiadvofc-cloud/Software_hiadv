import { describe, expect, it } from 'vitest'
import { atalhoChamada, caber, layoutPalco, lerMini, limitarMini, melhorGrade, miniInicial, penalidadePorRede, proporcaoQuadro, qualidadeTela, qualidadeVideo, suavizarPenalidade } from '../../src/data/chamada'

const GAP = 8
// áreas úteis da grade: celular em pé (390x844 menos barras), celular deitado, notebook e monitor grande
const AREAS = [{ w: 374, h: 640 }, { w: 780, h: 330 }, { w: 1100, h: 640 }, { w: 1416, h: 720 }, { w: 1900, h: 900 }]

describe('grade estilo Meet: todos os quadros cabem, sem corte, na proporção certa', () => {
  for (const a of AREAS) for (let n = 1; n <= 13; n++) {
    it(`${a.w}x${a.h} com ${n} quadro(s)`, () => {
      const ar = proporcaoQuadro(a.w, a.h)
      const g = melhorGrade(a.w, a.h, n, ar, GAP)
      expect(g.largura).toBeGreaterThan(0)
      expect(g.cols * g.rows).toBeGreaterThanOrEqual(n)
      expect(g.cols * g.largura + GAP * (g.cols - 1)).toBeLessThanOrEqual(a.w)
      expect(g.rows * g.altura + GAP * (g.rows - 1)).toBeLessThanOrEqual(a.h)
      expect(Math.abs(g.largura / g.altura - ar)).toBeLessThan(0.05) // proporção preservada: o vídeo não é esticado nem cortado por proporção errada
    })
  }
  it('retrato no celular em pé, 16:9 nos demais', () => {
    expect(proporcaoQuadro(390, 700)).toBeCloseTo(3 / 4)
    expect(proporcaoQuadro(1440, 800)).toBeCloseTo(16 / 9)
    expect(proporcaoQuadro(780, 330)).toBeCloseTo(16 / 9)
  })
  it('1 pessoa = um quadro grande; 2 no computador = lado a lado; 2 no celular = um sobre o outro', () => {
    expect(melhorGrade(1416, 720, 1, 16 / 9).cols).toBe(1)
    expect(melhorGrade(1416, 720, 2, 16 / 9).cols).toBe(2)
    expect(melhorGrade(374, 640, 2, 3 / 4).cols).toBe(1)
  })
  it('área vazia não quebra', () => { expect(melhorGrade(0, 0, 3, 16 / 9).largura).toBe(0); expect(melhorGrade(500, 400, 0, 1).largura).toBe(0) })
})

describe('palco (tela compartilhada) com faixa dos participantes', () => {
  for (const a of AREAS) it(`${a.w}x${a.h}: palco e faixa cabem juntos`, () => {
    const l = layoutPalco(a.w, a.h, 4, GAP)
    if (l.lateral) {
      expect(l.palco.w + GAP + l.faixa).toBeLessThanOrEqual(a.w)
      expect(l.palco.h).toBeLessThanOrEqual(a.h)
    } else {
      expect(l.palco.h + GAP + l.faixa).toBeLessThanOrEqual(a.h)
      expect(l.palco.w).toBeLessThanOrEqual(a.w)
    }
    expect(l.palco.w).toBeGreaterThan(0); expect(l.palco.h).toBeGreaterThan(0)
  })
  it('faixa lateral em tela larga, inferior no celular', () => {
    expect(layoutPalco(1416, 720, 3).lateral).toBe(true)
    expect(layoutPalco(374, 640, 3).lateral).toBe(false)
  })
  it('sem ninguém para a faixa, o palco usa a área toda', () => { expect(layoutPalco(500, 300, 0).palco).toEqual({ w: 500, h: 300 }) })
  it('caber mantém a proporção sem estourar a área', () => {
    const c = caber(1000, 300, 16 / 9); expect(c.h).toBeLessThanOrEqual(300); expect(c.w).toBeLessThanOrEqual(1000); expect(c.w / c.h).toBeCloseTo(16 / 9, 1)
  })
})

describe('qualidade adaptativa', () => {
  it('nunca passa de 720p (escala >= 1) e cai com mais gente', () => {
    for (let n = 1; n <= 12; n++) expect(qualidadeVideo(n).escala).toBeGreaterThanOrEqual(1)
    expect(qualidadeVideo(8).maxBitrate).toBeLessThan(qualidadeVideo(2).maxBitrate)
  })
  it('rede ruim reduz banda, resolução e quadros; piso de 10 quadros', () => {
    const base = qualidadeVideo(3)
    const ruim = qualidadeVideo(3, 3)
    expect(ruim.maxBitrate).toBeLessThan(base.maxBitrate / 3)
    expect(ruim.escala).toBeGreaterThan(base.escala)
    expect(ruim.quadros).toBeGreaterThanOrEqual(10)
    expect(qualidadeVideo(3, 99)).toEqual(ruim)
  })
  it('a tela compartilhada tem teto de banda (não afoga a voz) e poucos quadros', () => {
    for (let n = 1; n <= 8; n++) { expect(qualidadeTela(n).maxBitrate).toBeLessThanOrEqual(2_500_000); expect(qualidadeTela(n).quadros).toBeLessThanOrEqual(15) }
  })
  it('lê a rede: boa, regular, ruim, péssima', () => {
    expect(penalidadePorRede({ perda: 0.005, rtt: 60, banda: 3_000_000 })).toBe(0)
    expect(penalidadePorRede({ perda: 0.05 })).toBe(1)
    expect(penalidadePorRede({ perda: 0.1 })).toBe(2)
    expect(penalidadePorRede({ rtt: 900 })).toBe(3)
    expect(penalidadePorRede({ banda: 100_000 })).toBe(3)
    expect(penalidadePorRede({})).toBe(0)
  })
  it('piora na hora e só melhora depois de 3 leituras boas seguidas', () => {
    let e = { penal: 0, boas: 0 }
    e = suavizarPenalidade(e, 3); expect(e.penal).toBe(3)
    e = suavizarPenalidade(e, 0); e = suavizarPenalidade(e, 0); expect(e.penal).toBe(3)
    e = suavizarPenalidade(e, 0); expect(e.penal).toBe(2)
    e = suavizarPenalidade(e, 3); expect(e.penal).toBe(3)
  })
})

describe('atalhos', () => {
  it('M e V (qualquer caixa); ignora campos de texto e combinações com Ctrl/Alt/Cmd', () => {
    expect(atalhoChamada({ key: 'm' })).toBe('mic')
    expect(atalhoChamada({ key: 'M' })).toBe('mic')
    expect(atalhoChamada({ key: 'v' })).toBe('cam')
    expect(atalhoChamada({ key: 'x' })).toBeNull()
    expect(atalhoChamada({ key: 'm', ctrlKey: true })).toBeNull()
    expect(atalhoChamada({ key: 'm', metaKey: true })).toBeNull()
    expect(atalhoChamada({ key: 'm', alvo: { tag: 'TEXTAREA' } })).toBeNull()
    expect(atalhoChamada({ key: 'v', alvo: { tag: 'input' } })).toBeNull()
    expect(atalhoChamada({ key: 'm', alvo: { tag: 'DIV', editavel: true } })).toBeNull()
    expect(atalhoChamada({ key: 'm', alvo: { tag: 'BUTTON' } })).toBe('mic')
  })
})

describe('janela reduzida: posição lembrada e sempre dentro da tela', () => {
  const vp = { w: 1280, h: 800 }
  it('limita à tela e aos tamanhos mínimo e máximo', () => {
    expect(limitarMini({ x: -50, y: -50, w: 340 }, vp, 220)).toEqual({ x: 8, y: 8, w: 340 })
    expect(limitarMini({ x: 5000, y: 5000, w: 340 }, vp, 220)).toEqual({ x: 1280 - 340 - 8, y: 800 - 220 - 8, w: 340 })
    expect(limitarMini({ x: 10, y: 10, w: 50 }, vp, 220).w).toBe(200)
    expect(limitarMini({ x: 10, y: 10, w: 2000 }, vp, 220).w).toBe(520)
    expect(limitarMini({ x: 0, y: 0, w: 400 }, { w: 300, h: 600 }, 200).w).toBeLessThanOrEqual(284)
  })
  it('começa no canto inferior direito; no celular fica acima da barra de baixo', () => {
    const d = miniInicial(vp, 220); expect(d.x + d.w).toBeGreaterThan(vp.w - 30); expect(d.y + 220).toBeLessThanOrEqual(vp.h - 8)
    const c = miniInicial({ w: 390, h: 844 }, 200); expect(c.y + 200).toBeLessThan(844 - 60)
  })
  it('lembra a posição salva e ignora lixo', () => {
    expect(lerMini({ getItem: () => JSON.stringify({ x: 10, y: 20, w: 300 }) })).toEqual({ x: 10, y: 20, w: 300 })
    expect(lerMini({ getItem: () => 'lixo' })).toBeNull()
    expect(lerMini({ getItem: () => JSON.stringify({ x: 'a' }) })).toBeNull()
    expect(lerMini(undefined)).toBeNull()
  })
})
