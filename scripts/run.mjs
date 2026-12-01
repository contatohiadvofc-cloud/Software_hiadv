import { chromium } from '/home/claude/hiadv/node_modules/playwright/index.mjs'
const b = await chromium.launch()
const out = {}
for (const [n, w, h] of [['390', 390, 844], ['1440', 1440, 900], ['375', 375, 812]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } })
  await p.addInitScript(() => localStorage.setItem('hiadv-aviso-cookies', '1'))
  await p.goto('http://localhost:5721/', { waitUntil: 'networkidle' })
  out[n] = await p.evaluate(() => ({ lat: document.documentElement.scrollWidth - innerWidth, imgs: [...document.images].filter(i => !i.getAttribute('src') || i.getAttribute('alt') === null).length, broken: [...document.images].filter(i => i.complete && i.naturalWidth === 0 && !i.loading.includes('lazy')).map(i=>i.src) }))
  if (n !== '375') {
    await p.screenshot({ path: `/tmp/shots/topo-${n}.png` })
    await p.locator('#o-que-faz').screenshot({ path: `/tmp/shots/o-que-faz-${n}.png` })
    await p.locator('#planos').screenshot({ path: `/tmp/shots/planos-${n}.png` })
    await p.locator('#duvidas').screenshot({ path: `/tmp/shots/duvidas-${n}.png` })
  }
}
const p = await (await b.newContext()).newPage(); const { default: AxeBuilder } = await import('/home/claude/hiadv/node_modules/@axe-core/playwright/dist/index.mjs')
await p.goto('http://localhost:5721/'); const r = await new AxeBuilder({ page: p }).analyze(); out.axe = r.violations.map(v => v.id + ':' + v.nodes.map(n=>n.target).join('|'))
const hrefs = await p.locator('a[href]').evaluateAll(as => as.map(a => a.getAttribute('href')))
out.badAnchors = hrefs.filter(h => h.startsWith('#') && h.length>1).filter(h => 0)
const bad = []
for (const h of [...new Set(hrefs.filter(h => h.startsWith('/')))]) { const res = await p.request.get('http://localhost:5721' + h.split('#')[0]); if (res.status() >= 400) bad.push(h + ' ' + res.status()) }
for (const h of hrefs.filter(h => h.startsWith('#') && h.length > 1)) if (!(await p.locator(h).count())) bad.push(h)
out.bad = bad; out.http = hrefs.filter(h => h.startsWith('http://'))
console.log(JSON.stringify(out, null, 1)); await b.close()
