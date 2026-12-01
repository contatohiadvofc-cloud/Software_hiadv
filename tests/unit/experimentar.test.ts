import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'

describe('site sem a seção Experimente; palco de telas', () => {
  const html = readFileSync('index.html', 'utf8')
  it('a seção Experimente saiu e nenhum link aponta para ela', () => {
    expect(html).not.toContain('id="experimentar"')
    expect(html).not.toContain('href="#experimentar"')
  })
  it('o palco tem 8 telas que existem, cada uma com o seu ponto', () => {
    const telas = [...html.matchAll(/<figure class="quadro" data-i="\d+"><div class="quadro-tela"><img src="(\/site\/[^"]+)"/g)].map((m) => m[1])
    expect(telas).toHaveLength(8)
    for (const t of telas) expect(existsSync(`public${t}`), t).toBe(true)
    expect(html.match(/class="palco-ponto"/g)).toHaveLength(8)
  })
})
