// Regera as telas da vitrine do site (public/site/novo) em alta resolução (2x), tema claro (padrão do app), dados fictícios da prévia.
// Rodar: npx playwright test --config scripts/site.config.ts scripts/site-imagens-novo.spec.ts
import { test, type Page } from '@playwright/test'
import sharp from 'sharp'

const esconder = '.previa-barra, .previa-cartao, .previa-fim { display: none !important; } *, *::before, *::after { transition: none !important; animation: none !important; }'
async function ir(page: Page, r: string) {
  await page.evaluate((r) => { history.pushState(null, '', r); dispatchEvent(new PopStateEvent('popstate')) }, r)
  await page.waitForTimeout(1400); await page.addStyleTag({ content: esconder })
}
const webp = (buf: Buffer, arq: string, w: number, h: number) =>
  sharp(buf).resize(w, h, { fit: 'cover', position: 'top', kernel: 'lanczos3' }).webp({ quality: 90, effort: 6, smartSubsample: true }).toFile(`public/site/novo/${arq}.webp`)

test('vitrine do site em alta resolução', async ({ browser }) => {
  test.setTimeout(240000)
  const ctx = await browser.newContext({ viewport: { width: 1032, height: 800 }, deviceScaleFactor: 2, colorScheme: 'light', baseURL: 'http://127.0.0.1:4173' })
  const page = await ctx.newPage()
  await page.goto('/experimentar'); await page.waitForTimeout(1800)
  const rotas: [string, string][] = [['seu-dia', '/seu-dia'], ['publicacoes', '/publicacoes'], ['quadro', '/area/administrativo'], ['agenda', '/agenda'],
    ['financeiro', '/financeiro'], ['relatorios', '/relatorios'], ['atendimentos', '/atendimentos']]
  for (const [n, r] of rotas) { await ir(page, r); await webp(await page.screenshot(), n, 2064, 1600) }
  await ir(page, '/clientes'); await page.locator('a[href^="/clientes/"]').first().click(); await page.waitForTimeout(1400); await page.addStyleTag({ content: esconder })
  await webp(await page.screenshot(), 'cliente', 2064, 1600)
  await ctx.close()

  const cel = await browser.newContext({ viewport: { width: 420, height: 855 }, deviceScaleFactor: 3, colorScheme: 'light', baseURL: 'http://127.0.0.1:4173', isMobile: true, hasTouch: true })
  const p2 = await cel.newPage()
  await p2.goto('/experimentar'); await p2.waitForTimeout(1800)
  await ir(p2, '/atendimentos'); await webp(await p2.screenshot(), 'celular', 840, 1710)
  await cel.close()
})
