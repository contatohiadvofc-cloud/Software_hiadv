import { test, expect, type Page } from '@playwright/test'

async function demo(page: Page, papel?: 'parceiro') {
  await page.goto('/experimentar')
  await expect(page).toHaveURL(/\/seu-dia/)
  if (papel) {
    await page.evaluate((p) => sessionStorage.setItem('hiadv-demo-papel', p), papel)
    await page.reload()
  }
}
async function abrirCaso(page: Page, area: string, cliente: string) {
  await page.goto(`/area/${area}`)
  await page.getByRole('button', { name: cliente, exact: true }).first().click()
  return page.getByRole('dialog', { name: cliente })
}

test('ADM compartilha o caso com o parceiro, tira o acesso e desfaz (hiadv84)', async ({ page }, info) => {
  test.skip(info.project.name !== 'computador', 'o quadro do celular mostra uma etapa por vez; a ficha é a mesma')
  await demo(page)
  const f = await abrirCaso(page, 'trabalhista', 'Bruno Teixeira')
  const secao = f.getByRole('region', { name: 'Parceiros' })
  await expect(secao.getByText('Só a equipe do escritório vê este caso.')).toBeVisible()
  await secao.getByRole('button', { name: 'Compartilhar com parceiro' }).click()
  const form = secao.getByRole('form', { name: 'Compartilhar com parceiro' })
  await expect(form.getByLabel('Parceiro')).toHaveValue(/.+/)
  await expect(form.getByLabel('Percentual neste caso')).toHaveValue('40')
  await form.getByLabel('Vê os documentos e as peças do caso').uncheck()
  await form.getByRole('button', { name: 'Compartilhar' }).click()
  await expect(page.getByText(/Caso compartilhado com Marina Costa/)).toBeVisible()
  await expect(secao.getByText('40% · sem documentos · vê a parte dele')).toBeVisible()
  await expect(secao.getByText('Ainda sem login')).toBeVisible()
  await secao.getByRole('button', { name: 'Tirar acesso' }).click()
  await expect(secao.getByText('Sem acesso', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(secao.getByText('Com acesso')).toBeVisible()
})

test('cadastro de parceiros em Configurações e a aba Parcerias no Financeiro (hiadv84)', async ({ page }, info) => {
  test.skip(info.project.name === 'iphone', 'celular e computador bastam')
  await demo(page)
  await page.goto('/configuracoes')
  await page.getByRole('button', { name: /Equipe e acessos/ }).first().click()
  await expect(page.locator('#parceiros').getByText('Paulo Nunes')).toBeVisible()
  await page.getByRole('button', { name: 'Novo parceiro' }).click()
  const d = page.getByRole('dialog', { name: 'Novo parceiro' })
  await d.getByLabel('Nome').fill('Carlos Prev')
  await d.getByLabel('E-mail').fill('carlos@exemplo.br')
  await d.getByLabel('Percentual padrão dos honorários').fill('25')
  await d.getByRole('button', { name: 'Salvar parceiro' }).click()
  await expect(page.getByText('Carlos Prev cadastrado.')).toBeVisible()
  await page.locator('#parceiros').getByRole('button', { name: 'Acessos' }).first().click()
  const ac = page.getByRole('dialog', { name: 'Acessos de Paulo Nunes' })
  await expect(ac.getByText('Nenhum acesso registrado ainda.')).toBeVisible()

  await page.goto('/financeiro')
  await page.getByRole('button', { name: 'Parcerias' }).click()
  const painel = page.getByRole('region', { name: /Parcerias em/ })
  await expect(painel.getByText('Paulo Nunes')).toBeVisible()
  await painel.getByRole('button', { name: 'Registrar repasse' }).first().click()
  const rep = page.getByRole('dialog', { name: /Repasse a/ })
  await rep.getByLabel('Valor').fill('150')
  await rep.getByRole('button', { name: 'Registrar repasse' }).click()
  await expect(page.getByText(/Repasse de R\$\s?150,00 registrado/)).toBeVisible()
})

test('parceiro aceita o termo de sigilo e vê a parte dele no caso (hiadv84)', async ({ page }, info) => {
  test.skip(info.project.name !== 'computador', 'um projeto basta')
  await demo(page, 'parceiro')
  // sem o aceite, o sistema não aparece: só o termo
  const termo = page.getByRole('heading', { name: 'Termo de sigilo' })
  await expect(termo).toBeVisible()
  await expect(page.getByText(/LGPD/).first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Previdenciário administrativo' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Buscar no sistema' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Li e aceito' }).click()
  await expect(termo).toHaveCount(0)
  // sem recarregar a página: a demonstração guarda o aceite só na memória
  await page.getByRole('link', { name: 'Previdenciário administrativo' }).first().click()
  await page.getByRole('button', { name: 'Rita Moura', exact: true }).first().click()
  const f = page.getByRole('dialog', { name: 'Rita Moura' })
  const secao = f.getByRole('region', { name: 'Parceria' })
  await expect(secao.getByText('Sua parte')).toBeVisible()
  await expect(secao.getByText('30%')).toBeVisible()
})

test('parceiro que não aceita o termo sai do sistema (hiadv84)', async ({ page }, info) => {
  test.skip(info.project.name !== 'computador', 'um projeto basta')
  await demo(page, 'parceiro')
  await expect(page.getByRole('heading', { name: 'Termo de sigilo' })).toBeVisible()
  await page.getByRole('button', { name: 'Não aceito, sair' }).click()
  await expect(page).toHaveURL(/\/login/)
})
