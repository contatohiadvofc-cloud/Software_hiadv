import { chromium } from '/home/claude/hiadv/node_modules/playwright/index.mjs'
const b = await chromium.launch()
for (const [w,h] of [[390,844],[1440,900]]) { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.addInitScript(() => localStorage.setItem('hiadv-aviso-cookies','1')); await p.goto('http://localhost:5721/', { waitUntil: 'networkidle' }); await p.screenshot({ path: `/tmp/shots/pagina-${w}.png`, fullPage: true }) }
await b.close()
