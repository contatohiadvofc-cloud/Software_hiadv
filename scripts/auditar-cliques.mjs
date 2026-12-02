// Varre cada tela da prévia e clica em cada botão/link; lista os que não fazem nada visível.
import { chromium } from '@playwright/test'
const URL = 'http://localhost:4173'
const ROTAS = ['/seu-dia','/atendimentos','/tarefas','/agenda','/clientes','/clientes/c1','/processos/p1','/conversas','/areas','/publicacoes','/financeiro','/relatorios','/suporte','/biblioteca','/integracoes','/configuracoes','/indicar','/manual','/pecas','/caixa','/inss'] 
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } })
const page = await ctx.newPage()
await page.goto(URL + '/experimentar'); await page.waitForURL(/seu-dia/, { timeout: 20000 })
const mortos = []; let total = 0
async function ir(r) { await page.evaluate((r) => { history.pushState(null, '', r); dispatchEvent(new PopStateEvent('popstate')) }, r); await page.waitForTimeout(700) }
for (const rota of ROTAS) {
  await ir(rota)
  const n = await page.locator('main button:visible, main a[href]:visible, main [role=tab]:visible, main summary:visible').count()
  for (let i = 0; i < Math.min(n, 60); i++) {
    await ir(rota)
    const els = page.locator('main button:visible, main a[href]:visible, main [role=tab]:visible, main summary:visible')
    if (i >= await els.count()) break
    const el = els.nth(i)
    const nome = ((await el.getAttribute('aria-label')) || (await el.innerText().catch(() => '')) || '').trim().replace(/\s+/g, ' ').slice(0, 60)
    if (!nome || /Sair|Excluir|Apagar|Arquivar/i.test(nome)) continue
    total++
    const antes = await page.evaluate(() => [location.href, document.body.innerHTML.length, document.querySelectorAll('dialog[open],[role=dialog],[role=alertdialog]').length, document.activeElement?.outerHTML?.length ?? 0].join('|'))
    try { await el.click({ timeout: 1500 }) } catch { mortos.push(`${rota} · ${nome} · não clicável`); continue }
    await page.waitForTimeout(500)
    const depois = await page.evaluate(() => [location.href, document.body.innerHTML.length, document.querySelectorAll('dialog[open],[role=dialog],[role=alertdialog]').length, document.activeElement?.outerHTML?.length ?? 0].join('|'))
    if (antes === depois) mortos.push(`${rota} · ${nome}`)
    await page.keyboard.press('Escape').catch(() => {})
  }
}
console.log('clicáveis testados:', total); console.log(mortos.join('\n') || 'nenhum morto')
await b.close()
