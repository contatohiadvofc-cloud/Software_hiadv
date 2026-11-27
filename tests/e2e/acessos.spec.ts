import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

// o menu lateral (Navegação principal) só existe em tela larga; no celular os itens ficam na barra inferior e em "Mais"
test.use({ viewport: { width: 1440, height: 900 } })

// Controladoria de acessos (src/data/permissoes.ts + docs/sql/hiadv26-acessos.sql). Dados fictícios.
const SO_O_BASICO = {
  seu_dia: { acoes: ['ver'], escopo: 'todos' },
  tarefas: { acoes: ['ver', 'criar', 'editar'], escopo: 'meus' },
  clientes: { acoes: ['ver'], escopo: 'todos' },
  conversas: { acoes: ['ver', 'criar'], escopo: 'todos' },
}
const EQUIPE = [
  { email: 'ana@silvaprado.exemplo.br', nome: 'Ana Prado', papel: 'master', fundador: false, ativo: true, preset: 'personalizado', permissoes: {}, ultimo_acesso: '2026-11-27T08:00:00Z' },
  { email: 'bia@silvaprado.exemplo.br', nome: 'Bia Rocha', papel: 'colaborador', fundador: false, ativo: true, preset: 'personalizado', permissoes: SO_O_BASICO, ultimo_acesso: null },
]

test('colaborador sem Financeiro não vê o menu nem abre pela URL direta', async ({ page }) => {
  await simularSupabase(page, { papel: 'colaborador', permissoes: SO_O_BASICO })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  const menu = page.getByRole('navigation', { name: 'Navegação principal' })
  await expect(menu.getByRole('link', { name: 'Clientes' })).toBeVisible()
  await expect(menu.getByRole('link', { name: 'Financeiro' })).toHaveCount(0)
  await expect(menu.getByRole('link', { name: 'Central HiAdv' })).toHaveCount(0)
  await page.goto('/financeiro')
  await expect(page.getByText('Sem acesso a esta área. Peça ao administrador do escritório.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Financeiro' })).toHaveCount(0)
  await page.goto('/central')
  await expect(page.getByText('Sem acesso a esta área. Peça ao administrador do escritório.')).toBeVisible()
})

test('ADM libera o Financeiro para a colaboradora e ela passa a ver', async ({ page, browser }) => {
  const estado = await simularSupabase(page, { papel: 'master', acessosEquipe: EQUIPE })
  await entrar(page)
  await page.goto('/configuracoes#equipe-acessos')
  await expect(page.getByRole('heading', { name: 'Equipe e acessos' }).first()).toBeVisible()
  await expect(page.getByText('Bia Rocha')).toBeVisible()
  await page.getByRole('button', { name: 'Editar acesso de Bia Rocha' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Acesso de Bia Rocha' })
  await dialogo.getByRole('switch', { name: 'Ver em Financeiro/Honorários' }).check()
  await expect(dialogo.getByRole('note').filter({ hasText: /Libera dados sensíveis: .*Financeiro\/Honorários/ })).toBeVisible()
  await dialogo.getByRole('button', { name: 'Salvar acesso' }).click()
  await expect.poll(() => estado.rpcs.find((x) => x.nome === 'hiadv_acesso_salvar')?.corpo).toMatchObject({
    p_email: 'bia@silvaprado.exemplo.br', p_papel: 'colaborador', p_permissoes: { financeiro: { acoes: ['ver'], escopo: 'todos' } },
  })

  // a colaboradora, com a matriz nova que o servidor devolve
  const salvo = estado.rpcs.find((x) => x.nome === 'hiadv_acesso_salvar')!.corpo.p_permissoes as Record<string, unknown>
  const outra = await browser.newPage()
  await simularSupabase(outra, { papel: 'colaborador', permissoes: salvo, lancamentos: [] })
  await entrar(outra)
  await expect(outra.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Financeiro' })).toBeVisible()
  await outra.goto('/financeiro')
  await expect(outra.getByRole('heading', { name: 'Financeiro' })).toBeVisible()
  await expect(outra.getByRole('button', { name: 'Novo contrato' })).toHaveCount(0) // só "ver": sem botão de criar
  await outra.close()
})

test('ADM não desativa o último ADM; desativar tem confirmação e desfazer', async ({ page }) => {
  const estado = await simularSupabase(page, { papel: 'master', acessosEquipe: EQUIPE })
  await entrar(page)
  await page.goto('/configuracoes#equipe-acessos')
  await page.getByRole('button', { name: 'Desativar Ana Prado' }).click()
  await page.getByRole('dialog', { name: /Desativar Ana Prado/ }).getByRole('button', { name: 'Desativar' }).click()
  await expect(page.getByText('O escritório precisa de pelo menos um ADM ativo. Promova outra pessoa antes.')).toBeVisible()
  expect(estado.rpcs.find((x) => x.nome === 'hiadv_acesso_ativo')).toBeUndefined()

  await page.getByRole('button', { name: 'Desativar Bia Rocha' }).click()
  await page.getByRole('dialog', { name: /Desativar Bia Rocha/ }).getByRole('button', { name: 'Desativar' }).click()
  await expect.poll(() => estado.rpcs.find((x) => x.nome === 'hiadv_acesso_ativo')?.corpo).toMatchObject({ p_email: 'bia@silvaprado.exemplo.br', p_ativo: false })
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect.poll(() => estado.rpcs.filter((x) => x.nome === 'hiadv_acesso_ativo').at(-1)?.corpo).toMatchObject({ p_ativo: true })
})

test('fundador vê a Central e ajusta os acessos de outro escritório', async ({ page }) => {
  const estado = await simularSupabase(page, {
    papel: 'code', acessosEquipe: EQUIPE,
    central: [{ id: 'esc-2', nome: 'Rocha Advocacia', cidade: 'Chapecó/SC', ativo: true, oabs_master: [], plano: 'pro', situacao: 'teste', fundador: false,
      teste_ate: '2027-01-20', pago_ate: null, obs: null, limites: { masters: 1, colaboradores: 3, oabs: 1, ia_mensal: 0 },
      uso: { masters: 1, colaboradores: 1, oabs: 1, ia_mes: 0 }, ajustes: 0, saude: 60, preco: 119.9, master_nome: 'Lia Rocha' }],
  })
  await entrar(page)
  await expect(page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Central HiAdv' })).toBeVisible()
  await page.goto('/central')
  await expect(page.getByRole('heading', { name: 'Central HiAdv' })).toBeVisible()
  await page.getByRole('button', { name: /Rocha Advocacia/ }).click()
  const ficha = page.getByRole('dialog', { name: 'Rocha Advocacia' })
  await ficha.getByRole('tab', { name: 'Acessos' }).click()
  await expect(ficha.getByText('Bia Rocha')).toBeVisible()
  await expect.poll(() => estado.rpcs.filter((x) => x.nome === 'hiadv_acessos_equipe').at(-1)?.corpo).toMatchObject({ p_escritorio: 'esc-2' })
})
