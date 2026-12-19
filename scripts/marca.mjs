// Gera os ícones do app, o favicon, o ícone da extensão e a imagem de compartilhamento a partir da marca
// "Hi ligado" (12/2026): o h e o i num traço só, em branco, com o pingo em Azul Claro, sobre o quadrado Azul Real.
// Uso: node scripts/marca.mjs   (precisa do Playwright e do Pillow do Python para o favicon.ico; os arquivos vão para public/)
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const raiz = fileURLToPath(new URL('..', import.meta.url))
const fonte = (p) => `data:font/woff2;base64,${readFileSync(`${raiz}node_modules/@fontsource/inter/files/inter-latin-${p}-normal.woff2`).toString('base64')}`
export const COR = { fundo: '#0b1b33', azul: '#1d4ed8', claro: '#6f9bff', texto: '#f4f7fc', apoio: '#9fb0cf' }
const css = `@font-face{font-family:I;font-weight:800;src:url(${fonte(800)}) format('woff2')}@font-face{font-family:I;font-weight:400;src:url(${fonte(400)}) format('woff2')}
html,body{margin:0;background:transparent}body{font-family:I,sans-serif}`

// O mesmo desenho do componente Marca (src/shell/Marca.tsx), numa caixa de 100×100.
export const TRACO = 'M37.25 29V71M37.25 48.5H56.75Q62.75 48.5 62.75 54.5V71'
const simbolo = (l, { fundo = COR.azul, raio = 24 } = {}) => `<svg width="${l}" height="${l}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <rect width="100" height="100" rx="${raio}" fill="${fundo}"/>
  <path d="${TRACO}" fill="none" stroke="#ffffff" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="62.75" cy="32" r="6" fill="${COR.claro}"/></svg>`

// Ícone do app: o quadrado Azul Real ocupa a peça inteira (cantos arredondados); no maskable e no da Apple, sem cantos (o sistema recorta).
const icone = (l, { cheio = false } = {}) => `<!doctype html><html><head><style>${css}</style></head><body>${simbolo(l, { raio: cheio ? 0 : 22 })}</body></html>`
// Favicon e ícones pequenos: o desenho um pouco maior dentro da peça para ler bem em 16 px.
const pequeno = (l) => `<!doctype html><html><head><style>${css}</style></head><body><svg width="${l}" height="${l}" viewBox="12 12 76 76" xmlns="http://www.w3.org/2000/svg">
  <rect x="12" y="12" width="76" height="76" rx="18" fill="${COR.azul}"/>
  <path d="${TRACO}" fill="none" stroke="#ffffff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="62.75" cy="32" r="6.5" fill="${COR.claro}"/></svg></body></html>`

const og = `<!doctype html><html><head><style>${css}
  body{width:1200px;height:630px;background:${COR.fundo};color:${COR.texto};position:relative;overflow:hidden}
  .c{position:absolute;left:96px;top:92px;right:110px}.m{display:flex;align-items:center;gap:28px;font-weight:800;font-size:132px;line-height:1;letter-spacing:-.05em}
  h1{margin:64px 0 0;font-size:56px;font-weight:800;line-height:1.08;letter-spacing:-.035em;max-width:980px}
  p{margin:22px 0 0;font-size:28px;color:${COR.apoio}}.u{position:absolute;left:96px;bottom:58px;font-size:26px;font-weight:800;color:${COR.claro}}
  .f{position:absolute;right:0;top:0;bottom:0;width:16px;background:${COR.claro}}
</style></head><body><div class="f"></div><div class="c"><div class="m">${simbolo(150)}<span style="margin-top:-14px">hiadv</span></div>
  <h1>Software jurídico para escritórios de advocacia</h1><p>Prazos, publicações, casos, atendimentos e financeiro num só lugar.</p></div><div class="u">hiadv.com.br</div></body></html>`

const b = await chromium.launch()
async function png(html, w, h, arquivo, transparente = false) {
  const p = await b.newPage({ viewport: { width: w, height: h } })
  await p.setContent(html); await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: `${raiz}${arquivo}`, omitBackground: transparente, clip: { x: 0, y: 0, width: w, height: h } })
  await p.close()
}
await png(icone(512), 512, 512, 'public/icons/icon-512.png', true)
await png(icone(192), 192, 192, 'public/icons/icon-192.png', true)
await png(pequeno(96), 96, 96, 'public/icons/favicon-96.png', true)
await png(pequeno(48), 48, 48, 'public/icons/favicon-48.png', true)
await png(pequeno(256), 256, 256, 'scripts/.favicon-256.png', true)
await png(icone(512, { cheio: true }), 512, 512, 'public/icons/maskable-512.png')
await png(icone(180, { cheio: true }), 180, 180, 'public/icons/apple-touch-icon.png')
await png(icone(128), 128, 128, 'extensao-inss/icone-128.png', true)
await png(og, 1200, 630, 'public/og-hiadv.png')
await b.close()
// favicon.ico com 16, 32 e 48 px, a partir da versão de 256 px
execFileSync('python3', ['-I', '-c', `from PIL import Image; import os
a = '${raiz}scripts/.favicon-256.png'
Image.open(a).save('${raiz}public/favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)]); os.remove(a)`])
console.log('ok')
