import { chromium } from '/home/claude/hiadv/node_modules/@playwright/test/index.mjs'
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
const page = await ctx.newPage()
await page.goto('http://127.0.0.1:4173/experimentar'); await page.waitForURL(/seu-dia/); await page.waitForTimeout(1200)
const medir = async (rot) => {
  const r = await page.evaluate(() => [...document.querySelectorAll('button, a[href], input, select, textarea, [role=button], [role=tab], [role=switch]')].filter((e) => { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && !e.closest('[aria-hidden=true]') && !e.closest('.previa, [aria-label="Prévia do HiAdv"]') && (b.height < 44 || b.width < 44) && e.type !== 'hidden' && !(e.type === 'checkbox' || e.type==='radio') }).map((e) => { const b = e.getBoundingClientRect(); return `${e.tagName}.${(e.className+'').slice(0,30)} "${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 28)}" ${Math.round(b.width)}x${Math.round(b.height)}` }))
  console.log('== ' + rot + '\n' + [...new Set(r)].join('\n'))
}
await medir('seu-dia')
for (const u of ['/tarefas', '/clientes', '/conversas', '/atendimentos']) { await page.goto('http://127.0.0.1:4173' + u); await page.waitForTimeout(1200); await medir(u) }
await page.goto('http://127.0.0.1:4173/clientes'); await page.waitForTimeout(800)
await page.locator('a.hv-row, .hv-row').first().click(); await page.waitForTimeout(1200); console.log(page.url()); await medir('cliente'); await page.screenshot({ path: '/tmp/shots/cel-cliente.png', fullPage: true })
await b.close()
