import { chromium } from '@playwright/test'
const b = await chromium.launch()
for (const [nome, vp] of [['pc', { width: 1280, height: 800 }], ['cel', { width: 390, height: 800 }]]) {
  const p = await b.newPage({ viewport: vp })
  await p.goto('http://localhost:5179/login?demo')
  await p.getByLabel('E-mail').fill('ana@x.br'); await p.getByLabel('Senha').fill('demo')
  await p.getByRole('button', { name: 'Entrar' }).click(); await p.waitForURL(/seu-dia/)
  await p.goto('http://localhost:5179/area/trabalhista')
  await p.getByRole('button', { name: 'Bruno Teixeira' }).click()
  await p.getByRole('dialog').getByText('Soldador').waitFor()
  await p.screenshot({ path: `/tmp/shots/${nome}.png` })
  await p.getByRole('button', { name: 'Editar' }).click()
  await p.screenshot({ path: `/tmp/shots/${nome}-edit.png` })
}
await b.close()
