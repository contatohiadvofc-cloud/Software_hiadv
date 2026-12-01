import { chromium } from '@playwright/test'
const URL = 'http://localhost:4173'
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: '/home/claude/video/raw', size: { width: 1440, height: 900 } }, reducedMotion: 'no-preference' })
const page = await ctx.newPage()
const log = []
const espera = (ms) => page.waitForTimeout(ms)
async function legenda(t, sub = '') {
  await page.evaluate(([t, sub]) => {
    let c = document.getElementById('__leg')
    if (!c) { c = document.createElement('div'); c.id = '__leg'; c.style.cssText = 'position:fixed;left:24px;bottom:24px;z-index:2147483647;max-width:620px;background:rgba(122,31,43,.96);color:#fff;padding:14px 18px;border-radius:12px;font:600 20px/1.3 system-ui;box-shadow:0 8px 24px rgba(0,0,0,.35);pointer-events:none'; document.body.appendChild(c) }
    c.innerHTML = t + (sub ? `<div style="font:400 15px/1.35 system-ui;opacity:.92;margin-top:4px">${sub}</div>` : '')
  }, [t, sub]).catch(() => {})
}
async function ir(rota) { await page.evaluate((r) => { history.pushState(null, '', r); dispatchEvent(new PopStateEvent('popstate')) }, rota); await espera(1200) }
async function clicar(nome, papel = 'button', ms = 2500) {
  try { const el = page.getByRole(papel, { name: nome }).first(); await el.scrollIntoViewIfNeeded({ timeout: ms }); await el.hover({ timeout: ms }); await espera(350); await el.click({ timeout: ms }); await espera(1100); return true }
  catch { log.push(`não achei ${papel} ${nome}`); return false }
}
async function rolar(px = 500) { await page.mouse.move(900, 500); for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, px / 4); await espera(180) } await espera(500) }
async function fechar() { await page.keyboard.press('Escape'); await espera(600) }
async function etapa(t, sub, fn) { await legenda(t, sub); try { await fn() } catch (e) { log.push(`${t}: ${e.message.split('\n')[0]}`) } await espera(900) }

await page.goto(URL + '/experimentar'); await page.waitForURL(/seu-dia/, { timeout: 20000 }); await espera(1500)
await etapa('Seu dia', 'Atrasados, o que vence hoje e os próximos 7 dias de cada pessoa', async () => { await rolar(400); await rolar(-400) })
await etapa('Publicações (intimações capturadas pela OAB)', 'Cada publicação vira prazo ou tarefa', async () => { await ir('/publicacoes'); await rolar(300); await clicar(/Calcular prazo e criar tarefa/); await espera(2200); await fechar() })
await etapa('Processo na íntegra', 'Capa, andamentos completos com busca, tarefas e casos ligados', async () => { await ir('/processos/p1'); await rolar(500); await page.getByRole('searchbox').first().fill('laudo').catch(() => {}); await espera(1200); await page.getByRole('searchbox').first().fill('').catch(() => {}); await rolar(-500) })
await etapa('Processo: explicar ao cliente', 'Rascunho em linguagem simples, revisado antes de ir ao Meu Processo', async () => { await clicar(/Explicar ao cliente/); await espera(1800); await fechar() })
await etapa('Casos por área (workflow em etapas)', 'Cada área tem o seu quadro; arrastar muda a etapa com checklist', async () => { await ir('/areas'); await espera(800); const a = page.locator('a[href^="/area/"]').first(); if (await a.count()) { await a.click(); await espera(1500) } await rolar(400) })
await etapa('Ficha do caso', 'Checklist de documentos, histórico e passagem de bastão', async () => { const c = page.locator('.quadro-cartao, [data-caso], .kanban-card, button.hv-row').first(); if (await c.count()) { await c.click(); await espera(1800); await rolar(400); await fechar() } })
await etapa('Atendimentos (funil comercial)', 'Do primeiro contato até virar cliente, com origem marcada', async () => { await ir('/atendimentos'); await rolar(300); await clicar(/Novo atendimento/); await espera(1200); await fechar() })
await etapa('Clientes', 'Lista com busca; cada cliente abre a ficha completa', async () => { await ir('/clientes'); await rolar(300) })
await etapa('Ficha do cliente', 'Dados, processos, casos, documentos, tarefas e histórico em abas', async () => { await ir('/clientes/c1'); await espera(800); for (const a of ['Processos', 'Casos', 'Tarefas']) { await clicar(new RegExp('^' + a), 'tab'); } })
await etapa('Documentos pedidos ao cliente', 'A equipe pede, o cliente envia foto/PDF pelo Meu Processo, a equipe confere', async () => { await clicar(/^Documentos/, 'tab'); await rolar(200); await clicar('Pedir de novo'); await page.getByLabel('O que o cliente precisa corrigir').fill('A foto ficou escura, mande de novo com mais luz').catch(() => {}); await espera(800); await clicar('Pedir de novo'); await clicar('Pedir documento'); await page.getByLabel('Qual documento').fill('Comprovante de residência').catch(() => {}); await espera(600); await clicar('Criar pedido') })
await etapa('Meu Processo: link do cliente', 'O link pessoal abre o app do cliente, com a marca do escritório', async () => { await clicar(/^Dados/, 'tab'); await rolar(500); await clicar(/Gerar link do Meu Processo/); await espera(1200); await fechar() })
await etapa('Tarefas', 'Lista da equipe com responsável, prazo e prazo fatal conferido', async () => { await ir('/tarefas'); await rolar(300); await clicar(/Nova tarefa/); await espera(1200); await fechar() })
await etapa('Agenda', 'Prazos, audiências e perícias da equipe, em lista ou calendário', async () => { await ir('/agenda'); await rolar(300); await rolar(300) })
await etapa('Conversas: chat interno da equipe', 'Conversa direta, grupos, áudio e reações', async () => { await ir('/conversas'); await espera(800); const c = page.locator('[role="listitem"] button, .conv-item, li button').first(); if (await c.count()) { await c.click(); await espera(800) } const t = page.getByRole('textbox').last(); await t.fill('Bom dia, equipe! Prazo do processo da Rita conferido.').catch(() => {}); await espera(700); await page.keyboard.press('Enter'); await espera(1200) })
await etapa('Conversas: contato externo pelo número', 'Adicionar número de cliente ou parceiro, com etiquetas', async () => { await clicar(/^Contatos/, 'tab', 1500) || await clicar(/^Contatos/, 'button', 1500); await clicar('Novo contato externo'); await espera(600); await page.getByLabel(/Nome/).first().fill('Carlos Mendes (fictício)').catch(() => {}); await page.getByLabel(/WhatsApp|Telefone|Número/).first().fill('49999990000').catch(() => {}); await espera(800); await rolar(400); await espera(1500) })
await etapa('Suporte ao cliente (mesa do Meu Processo)', 'Andamentos viram textos simples; a equipe edita e publica em um clique', async () => { await ir('/suporte'); await rolar(400); await rolar(-400) })
await etapa('Financeiro', 'Honorários fixos, de êxito ou mistos, parcelas e atrasos', async () => { await ir('/financeiro'); await rolar(400) })
await etapa('Relatórios e gráficos', 'Funil, gargalos por etapa, produtividade e carga da equipe', async () => { await ir('/relatorios'); await rolar(400); await rolar(400); await rolar(400) })
await etapa('Biblioteca de modelos', 'Modelos do escritório para gerar documentos com os dados do cliente', async () => { await ir('/biblioteca'); await rolar(300) })
await etapa('Integrações', 'Meios de intimação, IA própria e ferramentas do escritório', async () => { await ir('/integracoes'); await rolar(400) })
await etapa('Configurações e acessos', 'Equipe, papéis e o que cada pessoa pode ver', async () => { await ir('/configuracoes'); await rolar(400) })
await etapa('Tema claro e escuro', 'Um toque, em qualquer aparelho', async () => { await clicar(/tema/i); await espera(1200); await clicar(/tema/i) })
await page.goto(URL + '/mp/demo'); await espera(1500)
await etapa('App do cliente: Meu Processo', 'Etapa do caso, compromissos, novidades e documentos pedidos', async () => { await rolar(500); await clicar(/Pôr na agenda/); await rolar(400) })
await etapa('Meu Processo: enviar documento', 'Foto conferida (luz e foco) e entregue em PDF com data no nome', async () => { await clicar('Enviar este documento'); await espera(1500) })
await etapa('Meu Processo: conversa com o escritório', 'O cliente pergunta; a equipe responde pelo HiAdv', async () => { await clicar(/Conversa|Falar com/); await espera(1500) })
await legenda('Fim da demonstração', 'Escritório e clientes fictícios. Nada foi salvo.'); await espera(2500)
await ctx.close(); await b.close()
console.log(JSON.stringify(log, null, 1))
