import { describe, expect, it } from 'vitest'
import { siglaArea } from '../../src/shell/Sidebar'
import { abrirAba, aoNavegar, fecharAba, MAX_ABAS, tituloDaRota, type Aba } from '../../src/shell/Abas'

const aba = (id: string, caminho: string, pilha: string[] = []): Aba => ({ id, caminho, titulo: tituloDaRota(caminho), pilha })

describe('abas internas', () => {
  it('navegar muda só a aba ativa e guarda a tela anterior para o Voltar', () => {
    const e = aoNavegar({ abas: [aba('a', '/seu-dia'), aba('b', '/agenda')], ativa: 'a' }, '/clientes')
    expect(e.abas[0]).toMatchObject({ caminho: '/clientes', titulo: 'Clientes', pilha: ['/seu-dia'] })
    expect(e.abas[1]!.caminho).toBe('/agenda')
  })

  it('Voltar do navegador desempilha em vez de empilhar', () => {
    const e = aoNavegar({ abas: [aba('a', '/clientes', ['/seu-dia'])], ativa: 'a' }, '/seu-dia')
    expect(e.abas[0]).toMatchObject({ caminho: '/seu-dia', pilha: [] })
  })

  it('fechar a aba ativa passa para a vizinha; a última aba não fecha', () => {
    const base = { abas: [aba('a', '/seu-dia'), aba('b', '/agenda'), aba('c', '/tarefas')], ativa: 'b' }
    expect(fecharAba(base, 'b')).toMatchObject({ ativa: 'c' })
    expect(fecharAba({ ...base, ativa: 'c' }, 'c').ativa).toBe('b')
    const uma = { abas: [aba('a', '/seu-dia')], ativa: 'a' }
    expect(fecharAba(uma, 'a')).toBe(uma)
  })

  it('Ctrl+clique abre ao lado da aba de origem, sem trocar; respeita o limite', () => {
    const e = abrirAba({ abas: [aba('a', '/seu-dia'), aba('b', '/agenda')], ativa: 'a' }, '/clientes/7', false, 'a')
    expect(e.abas.map((x) => x.caminho)).toEqual(['/seu-dia', '/clientes/7', '/agenda'])
    expect(e.ativa).toBe('a')
    expect(e.abas[1]!.titulo).toBe('Cliente')
    const cheio = { abas: Array.from({ length: MAX_ABAS }, (_, i) => aba(String(i), '/seu-dia')), ativa: '0' }
    expect(abrirAba(cheio, '/agenda', true)).toBe(cheio)
  })
})

describe('largura do painel da ficha', async () => {
  const { limitarLargura, LARGURA_MIN } = await import('../../src/routes/FichaCaso')
  it('fica entre o mínimo e o que deixa 420 px para o resto do sistema', () => {
    expect(limitarLargura(100, 1440)).toBe(LARGURA_MIN)
    expect(limitarLargura(1300, 1440)).toBe(1020)
    expect(limitarLargura(600, 1440)).toBe(600)
  })
})

describe('largura do menu da esquerda', async () => {
  const { limitarMenu, MENU_MIN, MENU_MAX } = await import('../../src/shell/Sidebar')
  it('fica entre 200 e 420 px', () => {
    expect(limitarMenu(50)).toBe(MENU_MIN)
    expect(limitarMenu(900)).toBe(MENU_MAX)
    expect(limitarMenu(300)).toBe(300)
  })
})

describe('link de um item', async () => {
  const { linkInterno } = await import('../../src/shell/Abas')
  it('usa o endereço do HiAdv e, na prévia, o #', () => {
    expect(linkInterno('/clientes/c1', { origin: 'https://hiadv.com.br', hash: '' })).toBe('https://hiadv.com.br/clientes/c1')
    expect(linkInterno('/tarefas?abrir=t1', { origin: 'https://x.pages.dev', hash: '#/seu-dia' })).toBe('https://x.pages.dev/#/tarefas?abrir=t1')
  })
})

describe('siglaArea (menu recolhido)', () => {
  it('usa as iniciais das duas primeiras palavras, ou as duas primeiras letras', () => {
    expect(siglaArea('Previdenciário judicial')).toBe('PJ')
    expect(siglaArea('Previdenciário administrativo')).toBe('PA')
    expect(siglaArea('Trabalhista')).toBe('TR')
    expect(siglaArea('Direito de família')).toBe('DF')
  })
})
