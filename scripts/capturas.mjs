import { chromium } from '@playwright/test'
const fase = process.argv[2] ?? 'antes'
const b = await chromium.launch()
for (const [tam, w, h] of [['pc', 1440, 900], ['cel', 390, 844]]) {
  for (const tema of ['dark', 'light']) {
    const p = await b.newPage({ viewport: { width: w, height: h }, colorScheme: tema })
    await p.addInitScript((t) => { try { localStorage.setItem('hiadv-tema', t); localStorage.setItem('mpTema', t === 'dark' ? 'escuro' : 'claro') } catch {} }, tema)
    await p.goto('http://localhost:4173/experimentar'); await p.waitForURL(/seu-dia/, { timeout: 20000 }); await p.waitForTimeout(1200)
    for (const r of ['/seu-dia', '/clientes/c1', '/processos/p1', '/conversas']) {
      await p.evaluate((r) => { history.pushState(null, '', r); dispatchEvent(new PopStateEvent('popstate')) }, r); await p.waitForTimeout(1200)
      await p.screenshot({ path: `/home/claude/video/cap/${fase}-${tam}-${tema}-${r.replace(/\W+/g, '_')}.png` })
    }
    await p.goto('http://localhost:4173/mp/demo'); await p.waitForTimeout(1200)
    await p.screenshot({ path: `/home/claude/video/cap/${fase}-${tam}-${tema}-mp.png` })
    await p.close()
  }
}
await b.close()
