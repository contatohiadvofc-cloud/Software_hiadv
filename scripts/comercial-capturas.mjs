import { chromium } from '@playwright/test'
const URL = 'http://localhost:4173', OUT = '/home/claude/comercial/cap/'
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5, colorScheme: 'light' })
const p = await ctx.newPage()
const ir = async (r) => { await p.evaluate((r) => { history.pushState(null, '', r); dispatchEvent(new PopStateEvent('popstate')) }, r); await p.waitForTimeout(1600) }
await p.goto(URL + '/experimentar'); await p.waitForURL(/seu-dia/, { timeout: 20000 }); await p.waitForTimeout(2000)
for (const [n, r] of [['seudia', '/seu-dia'], ['publicacoes', '/publicacoes'], ['areas', '/areas'], ['atendimentos', '/atendimentos'], ['inss', '/inss'], ['processo', '/processos/p1'], ['tarefas', '/tarefas'], ['caixa', '/caixa'], ['relatorios', '/relatorios'], ['agenda', '/agenda']]) {
  await ir(r); await p.screenshot({ path: OUT + n + '.png' })
}
await ir('/areas'); const a = p.locator('a[href^="/area/"]').first(); if (await a.count()) { await a.click(); await p.waitForTimeout(1800); await p.screenshot({ path: OUT + 'kanban.png' }) }
const m = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); const mp = await m.newPage()
await mp.goto(URL + '/mp/demo'); await mp.waitForTimeout(2500); await mp.screenshot({ path: OUT + 'mp.png' })
await b.close()
