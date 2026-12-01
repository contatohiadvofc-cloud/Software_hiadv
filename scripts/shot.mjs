import { chromium } from '/home/claude/hiadv/node_modules/@playwright/test/index.mjs'
const b = await chromium.launch()
for (const [nome, vp] of [['cel', { width: 390, height: 844 }], ['pc', { width: 1440, height: 900 }]]) {
  const ctx = await b.newContext({ viewport: vp, hasTouch: nome === 'cel' })
  const page = await ctx.newPage()
  await page.goto('http://127.0.0.1:4173/experimentar'); await page.waitForURL(/seu-dia/); await page.waitForTimeout(1500)
  await page.screenshot({ path: `/tmp/shots/${nome}-seudia.png` })
  for (const [k, u] of [['tarefas', '/tarefas'], ['clientes', '/clientes'], ['conversas', '/conversas']]) {
    await page.goto('http://127.0.0.1:4173' + u).catch(() => {}); await page.waitForTimeout(1200)
    if (!/experimentar|\/(tarefas|clientes|conversas)/.test(page.url())) console.log('url', page.url())
    await page.screenshot({ path: `/tmp/shots/${nome}-${k}.png` })
  }
  await ctx.close()
}
await b.close()
