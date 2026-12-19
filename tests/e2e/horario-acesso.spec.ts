import { test, expect } from '@playwright/test'
import { simularSupabase, entrar } from './mock'

test.use({ viewport: { width: 1440, height: 900 } })

// Horário de acesso da equipe (src/data/horario.ts + docs/sql/hiadv65-horario-acesso.sql). Dados fictícios.
const EQUIPE = [
  { email: 'ana@silvaprado.exemplo.br', nome: 'Ana Prado', papel: 'master', fundador: false, ativo: true, preset: 'personalizado', permissoes: {}, ultimo_acesso: null },
  { email: 'bia@silvaprado.exemplo.br', nome: 'Bia Rocha', papel: 'colaborador', fundador: false, ativo: true, preset: 'leitura', permissoes: { seu_dia: { acoes: ['ver'], escopo: 'todos' } }, ultimo_acesso: null },
]
/** Uma janela de uma hora que começa daqui a duas horas, em Brasília: agora está sempre fora. */
function janelaFora() {
  const h = (Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' }).format(new Date())) + 2) % 24
  const hh = (n: number) => `${String(n % 24).padStart(2, '0')}:00`
  return { ligado: true, dias: [1, 2, 3, 4, 5, 6, 7], inicio: hh(h), fim: hh(h + 1), fuso: 'America/Sao_Paulo' }
}

test('equipe fora do horário não entra e vê quando o acesso volta', async ({ page }) => {
  await simularSupabase(page, { papel: 'colaborador', permissoes: {}, meuHorario: { sujeito: true, liberado: false, expediente: janelaFora() } })
  await entrar(page)
  await expect(page.getByText(/Fora do horário de acesso do escritório\. Volta (hoje|amanhã), às \d+h\./)).toBeVisible()
  await expect(page).toHaveURL(/\/login/)
})

test('ADM fica livre do horário e o configura em Equipe e acessos', async ({ page }) => {
  const estado = await simularSupabase(page, { papel: 'master', acessosEquipe: EQUIPE, meuHorario: { sujeito: false, liberado: true, expediente: janelaFora() } })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
  await page.goto('/configuracoes#equipe-acessos')
  const form = page.getByRole('form', { name: 'Horário de acesso' })
  await expect(form.getByText('Desligado: a equipe entra a qualquer hora.')).toBeVisible()
  await form.getByRole('switch', { name: 'Ligar o horário de acesso' }).check()
  await form.getByRole('checkbox', { name: 'sexta' }).uncheck()
  await form.getByRole('button', { name: 'Salvar horário' }).click()
  await expect.poll(() => estado.rpcs.find((x) => x.nome === 'hiadv_expediente_salvar')?.corpo).toMatchObject({ p_ligado: true, p_dias: [1, 2, 3, 4], p_inicio: '08:00', p_fim: '18:00' })
  await expect(page.getByText('Horário de acesso salvo: Seg a qui, das 8h às 18h.')).toBeVisible()

  // exceção por pessoa
  await page.getByRole('button', { name: 'Editar acesso de Bia Rocha' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Acesso de Bia Rocha' })
  await dialogo.getByRole('switch', { name: 'Pode entrar fora do horário de acesso' }).check()
  await dialogo.getByRole('button', { name: 'Salvar acesso' }).click()
  await expect.poll(() => estado.rpcs.find((x) => x.nome === 'hiadv_acesso_livre_horario')?.corpo).toMatchObject({ p_email: 'bia@silvaprado.exemplo.br', p_livre: true })
})

test('sem o SQL hiadv65 ninguém é travado', async ({ page }) => {
  await simularSupabase(page, { papel: 'colaborador', permissoes: { seu_dia: { acoes: ['ver'], escopo: 'todos' } } })
  await entrar(page)
  await expect(page).toHaveURL(/\/seu-dia$/)
})
