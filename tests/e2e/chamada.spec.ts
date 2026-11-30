import { test, expect, type Page } from '@playwright/test'
import { RECURSO_CHAMADAS, RECURSO_VIDEO } from '../../src/lib/recursos'

test.skip(!RECURSO_CHAMADAS, 'congelado: chamadas de voz/vídeo fora do app (src/lib/recursos.ts)')

// Chamada de vídeo de verdade (WebRTC) entre duas abas, com câmera e microfone de teste do Chromium.
test.use({ launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] }, permissions: ['camera', 'microphone'] })

async function abrirChamada(page: Page, nome?: string) {
  // a prévia abre uma vez por dia em cada aparelho; a segunda aba do teste é "outra pessoa"
  await page.addInitScript((n) => { localStorage.removeItem('hiadv-previa-ultima'); if (n) sessionStorage.setItem('hiadv-demo-nome', n) }, nome ?? '')
  await page.goto('/experimentar')
  await page.getByRole('link', { name: /^Conversas/ }).first().click()
  await page.getByText(/Equipe Silva/).first().click()
  await page.getByRole('button', { name: RECURSO_VIDEO ? 'Chamada de vídeo' : 'Chamada de voz' }).click()
  await expect(page.locator('.ch-tile[data-eu]')).toBeVisible()
}

test('chamada de vídeo entre duas pessoas: conecta, mostra vídeo, mudo e alto-falante', async ({ context }, info) => {
  test.skip(!RECURSO_VIDEO, 'vídeo desligado (src/lib/recursos.ts): coberto pelo teste de voz')
  test.skip(info.project.name !== 'computador', 'um projeto basta: as duas abas dividem o mesmo navegador')
  test.setTimeout(90_000)
  const ana = await context.newPage()
  const julia = await context.newPage()
  await abrirChamada(ana)
  await abrirChamada(julia, 'Júlia Ramos')

  // cada lado vê o outro com vídeo chegando
  await expect(ana.locator('.ch-tile:not([data-eu])')).toHaveCount(1, { timeout: 20_000 })
  await expect(julia.locator('.ch-tile:not([data-eu])')).toHaveCount(1, { timeout: 20_000 })
  await expect.poll(() => julia.locator('.ch-tile:not([data-eu]) video').evaluate((v: HTMLVideoElement) => v.videoWidth), { timeout: 20_000 }).toBeGreaterThan(0)
  await expect.poll(() => ana.locator('.ch-tile:not([data-eu]) video').evaluate((v: HTMLVideoElement) => v.videoWidth), { timeout: 20_000 }).toBeGreaterThan(0)
  // áudio chegando de verdade (faixa de áudio ao vivo do outro lado)
  expect(await julia.locator('.ch-tile:not([data-eu]) video').evaluate((v: HTMLVideoElement) => (v.srcObject as MediaStream).getAudioTracks().filter((t) => t.readyState === 'live').length)).toBe(1)
  await expect(julia.locator('.ch-tile:not([data-eu]) .ch-nome')).toContainText('Ana')

  await julia.waitForTimeout(1500)
  await julia.screenshot({ path: 'test-results/chamada-video-computador.png' })

  // mudo de um lado aparece no outro
  // botões de estado (C-006): o nome não muda, aria-pressed diz se está no mudo
  await ana.getByRole('button', { name: 'Silenciar microfone' }).click()
  await expect(ana.getByRole('button', { name: 'Silenciar microfone' })).toHaveAttribute('aria-pressed', 'true')
  await expect(julia.locator('.ch-tile:not([data-eu]) .ch-nome svg[aria-label="microfone desligado"]')).toBeVisible({ timeout: 10_000 })
  // câmera desligada vira iniciais
  await ana.getByRole('button', { name: 'Desligar câmera' }).click()
  await expect(julia.locator('.ch-tile:not([data-eu]) .ch-av')).toBeVisible({ timeout: 10_000 })
  await julia.screenshot({ path: 'test-results/chamada-mudo-sem-camera.png' })
  await ana.getByRole('button', { name: 'Desligar câmera' }).click()
  await ana.getByRole('button', { name: 'Silenciar microfone' }).click()
  await expect(ana.getByRole('button', { name: 'Silenciar microfone' })).toHaveAttribute('aria-pressed', 'false')

  // alto-falante: o som passa a sair reforçado (o vídeo fica mudo e o reforço toca)
  await julia.getByRole('button', { name: 'Alto-falante: som mais alto' }).click()
  await expect(julia.getByRole('button', { name: 'Voltar ao som normal' })).toHaveAttribute('aria-pressed', 'true')
  expect(await julia.locator('.ch-tile:not([data-eu]) video').evaluate((v: HTMLVideoElement) => v.muted)).toBe(true)

  // reduzir a chamada e continuar usando o HiAdv
  await julia.getByRole('button', { name: 'Reduzir a chamada' }).click()
  await expect(julia.locator('.ch[data-mini]')).toBeVisible()
  const caixa = await julia.locator('.ch').boundingBox()
  expect(caixa!.width).toBeLessThan(400)
  await julia.screenshot({ path: 'test-results/chamada-reduzida.png' })
  // ir para outra tela do HiAdv: a chamada continua no canto, com vídeo
  await julia.getByRole('link', { name: /^Tarefas/ }).first().click()
  await expect(julia).toHaveURL(/tarefas/)
  await expect(julia.locator('.ch[data-mini] .ch-tile:not([data-eu]) video')).toHaveCount(1)
  await julia.screenshot({ path: 'test-results/chamada-outra-tela.png' })
  await julia.getByRole('button', { name: 'Ampliar a chamada' }).click()
  await expect(julia.locator('.ch[data-mini]')).toHaveCount(0)
  await expect(julia.getByRole('button', { name: 'Gravar a chamada' })).toBeVisible()

  // celular
  await julia.setViewportSize({ width: 390, height: 844 })
  await julia.waitForTimeout(1200)
  await julia.screenshot({ path: 'test-results/chamada-video-celular.png' })

  // tela bloqueada: o microfone do celular é desligado; ao voltar, o HiAdv religa e o outro lado segue ouvindo
  await ana.evaluate(() => (window as unknown as { __mic?: MediaStreamTrack }).__mic = undefined)
  await ana.locator('.ch-tile[data-eu] video').evaluate((v: HTMLVideoElement) => (v.srcObject as MediaStream).getAudioTracks()[0]!.stop())
  await ana.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(ana.getByText('Microfone religado. A chamada continua.')).toBeVisible({ timeout: 10_000 })
  await expect.poll(() => ana.locator('.ch-tile[data-eu] video').evaluate((v: HTMLVideoElement) => (v.srcObject as MediaStream).getAudioTracks().filter((t) => t.readyState === 'live').length)).toBe(1)
  await expect.poll(() => julia.locator('.ch-tile:not([data-eu]) video').evaluate((v: HTMLVideoElement) => (v.srcObject as MediaStream).getAudioTracks().some((t) => t.readyState === 'live' && !t.muted)), { timeout: 10_000 }).toBe(true)

  // sair: o outro lado fica sozinho
  await ana.getByRole('button', { name: 'Sair da chamada' }).click()
  await expect(julia.locator('.ch-tile:not([data-eu])')).toHaveCount(0, { timeout: 15_000 })
})

test('chamada de voz entre duas pessoas: conecta, ouve, mudo, alto-falante, reduz, religa o microfone e sai; sem botões de vídeo', async ({ context }, info) => {
  test.skip(RECURSO_VIDEO || info.project.name !== 'computador', 'um projeto basta: as duas abas dividem o mesmo navegador')
  test.setTimeout(90_000)
  const ana = await context.newPage()
  const julia = await context.newPage()
  await abrirChamada(ana)
  await expect(ana.getByRole('button', { name: 'Chamada de vídeo' })).toHaveCount(0)
  await abrirChamada(julia, 'Júlia Ramos')
  await expect(ana.locator('.ch-tile:not([data-eu])')).toHaveCount(1, { timeout: 20_000 })
  await expect(julia.locator('.ch-tile:not([data-eu])')).toHaveCount(1, { timeout: 20_000 })
  await expect.poll(() => julia.locator('.ch-tile:not([data-eu]) video').evaluate((v: HTMLVideoElement) => ((v.srcObject as MediaStream | null)?.getAudioTracks() ?? []).filter((t) => t.readyState === 'live').length), { timeout: 20_000 }).toBe(1)
  expect(await julia.locator('.ch-tile:not([data-eu]) video').evaluate((v: HTMLVideoElement) => (v.srcObject as MediaStream).getVideoTracks().length)).toBe(0)
  await expect(julia.locator('.ch-tile:not([data-eu]) .ch-nome')).toContainText('Ana')
  for (const n of ['Desligar câmera', 'Compartilhar tela', 'Gravar a chamada', 'Virar câmera', 'Janela flutuante do navegador']) await expect(ana.getByRole('button', { name: n })).toHaveCount(0)
  await ana.getByRole('button', { name: 'Silenciar microfone' }).click()
  await expect(julia.locator('.ch-tile:not([data-eu]) .ch-nome svg[aria-label="microfone desligado"]')).toBeVisible({ timeout: 10_000 })
  await ana.getByRole('button', { name: 'Silenciar microfone' }).click()
  await julia.getByRole('button', { name: 'Alto-falante: som mais alto' }).click()
  await expect(julia.getByRole('button', { name: 'Voltar ao som normal' })).toHaveAttribute('aria-pressed', 'true')
  await julia.getByRole('button', { name: 'Reduzir a chamada' }).click()
  await julia.getByRole('link', { name: /^Tarefas/ }).first().click()
  await expect(julia.locator('.ch[data-mini]')).toBeVisible()
  await julia.getByRole('button', { name: 'Ampliar a chamada' }).click()
  await ana.locator('.ch-tile[data-eu] video').evaluate((v: HTMLVideoElement) => (v.srcObject as MediaStream).getAudioTracks()[0]!.stop())
  await ana.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(ana.getByText('Microfone religado. A chamada continua.')).toBeVisible({ timeout: 10_000 })
  await ana.getByRole('button', { name: 'Sair da chamada' }).click()
  await expect(julia.locator('.ch-tile:not([data-eu])')).toHaveCount(0, { timeout: 15_000 })
})

test('tela compartilhada: o microfone e o som seguem funcionando, palco sem cortes e janela reduzida arrastável', async ({ context }, info) => {
  test.skip(!RECURSO_VIDEO, 'vídeo desligado: compartilhar tela fica fora')
  test.skip(info.project.name !== 'computador', 'um projeto basta: as duas abas dividem o mesmo navegador')
  test.setTimeout(120_000)
  const ana = await context.newPage()
  const julia = await context.newPage()
  await abrirChamada(ana)
  await abrirChamada(julia, 'Júlia Ramos')
  await expect(ana.locator('.ch-tile:not([data-eu])')).toHaveCount(1, { timeout: 20_000 })
  await expect(julia.locator('.ch-tile:not([data-eu])')).toHaveCount(1, { timeout: 20_000 })
  const audioVivo = (pg: Page, seletor: string) => pg.locator(seletor).evaluate((v: HTMLVideoElement) => (v.srcObject as MediaStream).getAudioTracks().some((t) => t.readyState === 'live' && t.enabled && !t.muted))

  // quem compartilha continua falando e ouvindo
  await ana.getByRole('button', { name: 'Compartilhar tela' }).click()
  await expect(julia.locator('.ch-tile[data-tipo="tela"]')).toHaveCount(1, { timeout: 20_000 })
  await expect(ana.locator('.ch-grade[data-modo="palco"]')).toBeVisible()
  await ana.waitForTimeout(1500)
  expect(await audioVivo(ana, '.ch-tile[data-eu] video')).toBe(true)                 // microfone de quem compartilha
  await expect.poll(() => audioVivo(ana, '.ch-tile[data-tipo="cam"]:not([data-eu]) video'), { timeout: 10_000 }).toBe(true) // ele ainda recebe o áudio da Júlia
  await expect.poll(() => audioVivo(julia, '.ch-tile[data-tipo="cam"]:not([data-eu]) video'), { timeout: 10_000 }).toBe(true) // a Júlia ainda recebe o áudio dele
  // o som fica num elemento próprio, tocando
  expect(await ana.locator('audio.ch-voz').evaluate((a: HTMLAudioElement) => !a.paused && !a.muted)).toBe(true)
  // tela aparece inteira (contain) e dentro da área
  expect(await julia.locator('.ch-tile[data-tipo="tela"] video').evaluate((v) => getComputedStyle(v).objectFit)).toBe('contain')
  const cx = await julia.locator('.ch-grade').boundingBox(); const tx = await julia.locator('.ch-tile[data-tipo="tela"]').boundingBox()
  expect(tx!.x).toBeGreaterThanOrEqual(cx!.x - 1); expect(tx!.x + tx!.width).toBeLessThanOrEqual(cx!.x + cx!.width + 1)
  await julia.screenshot({ path: 'test-results/chamada-palco-computador.png' })
  await julia.setViewportSize({ width: 390, height: 844 })
  await julia.waitForTimeout(800)
  const rolagem = await julia.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
  expect(rolagem).toBe(true)
  await julia.screenshot({ path: 'test-results/chamada-palco-celular.png' })
  await julia.setViewportSize({ width: 1440, height: 900 })

  // parar a tela: o áudio dos dois lados segue
  await ana.getByRole('button', { name: 'Compartilhar tela' }).click()
  await expect(julia.locator('.ch-tile[data-tipo="tela"]')).toHaveCount(0, { timeout: 15_000 })
  expect(await audioVivo(ana, '.ch-tile[data-eu] video')).toBe(true)
  await expect.poll(() => audioVivo(julia, '.ch-tile[data-tipo="cam"]:not([data-eu]) video'), { timeout: 10_000 }).toBe(true)

  // janela reduzida: arrasta, lembra a posição e continua dentro da tela
  await julia.getByRole('button', { name: 'Reduzir a chamada' }).click()
  const topo = julia.locator('.ch[data-mini] .ch-topo')
  const antes = await julia.locator('.ch').boundingBox()
  await topo.hover(); await julia.mouse.down(); await julia.mouse.move(antes!.x - 300, antes!.y - 200, { steps: 8 }); await julia.mouse.up()
  const depois = await julia.locator('.ch').boundingBox()
  expect(depois!.x).toBeLessThan(antes!.x - 100)
  expect(await julia.evaluate(() => JSON.parse(localStorage.getItem('hiadv-chamada-mini') ?? 'null')?.x)).toBeLessThan(antes!.x - 100)
})

test('áudio: grava, ouve e lê a transcrição antes de enviar, ou exclui', async ({ page }, info) => {
  test.skip(info.project.name !== 'celular', 'conferido no celular')
  await page.addInitScript(() => localStorage.removeItem('hiadv-previa-ultima'))
  await page.goto('/experimentar')
  await page.getByRole('link', { name: /^Conversas/ }).first().click()
  await page.getByText(/Equipe Silva/).first().click()
  await page.screenshot({ path: 'test-results/conversa-registros-chamada.png' })
  await expect(page.locator('.cv-chamada-ev').first()).toBeVisible()
  await page.getByRole('button', { name: /Gravar áudio/ }).click()
  await page.waitForTimeout(2000)
  await page.getByRole('button', { name: 'Parar e ouvir antes de enviar' }).click()
  await expect(page.getByRole('group', { name: 'Revisar áudio antes de enviar' })).toBeVisible()
  await expect(page.getByText(/O texto do áudio aparece logo depois do envio/)).toBeVisible()
  const rev = page.getByRole('group', { name: 'Revisar áudio antes de enviar' })
  const barra = rev.getByRole('slider', { name: 'Posição do áudio' })
  await expect(barra).toBeVisible()
  await expect(rev.locator('.cv-onda i')).toHaveCount(32)
  // velocidade fica lembrada para os próximos áudios, como nos mensageiros
  await rev.getByRole('button', { name: /^Velocidade 1 vezes/ }).click()
  await expect(rev.getByRole('button', { name: /^Velocidade 1,5 vezes/ })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('hiadv-audio-vel'))).toBe('1.5')
  await page.screenshot({ path: 'test-results/audio-revisao.png' })
  await page.getByRole('button', { name: 'Excluir' }).click()
  await expect(page.getByRole('group', { name: 'Revisar áudio antes de enviar' })).toHaveCount(0)
})
