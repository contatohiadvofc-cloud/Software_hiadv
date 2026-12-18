import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { INSTRUCAO_TRIAGEM, diasNoTexto, justicaDoCnj, lerTriagem, tituloComCliente, ESQUEMA_TRIAGEM } from '../../src/data/triagemPublicacao'
import { montarPedidoIA } from '../../src/data/iaPrompts'

const PUB = 'Fica a parte autora intimada para, no prazo de 15 (quinze) dias, manifestar-se sobre o laudo pericial.'
const TIPOS = ['Manifestação', 'Ligar para o cliente', 'Conferir']
const tarefa = (x: Record<string, unknown>) => ({ tipo: null, titulo: 'Manifestar sobre o laudo', detalhe: '', prazo_dias: null, contagem: 'uteis', fatal: false, ...x })

describe('Resumo da publicação em três blocos', () => {
  it('lê os três blocos e as tarefas, com o tipo do escritório', () => {
    const t = lerTriagem({ aconteceu: ' Intimou  para falar do laudo. ', importa: 'Última chance antes da sentença.', proximo: 'Ler o laudo.', tarefas: [tarefa({ tipo: 'manifestacao', prazo_dias: 15, fatal: true })] }, TIPOS, PUB)
    expect(t.aconteceu).toBe('Intimou para falar do laudo.')
    expect(t.tarefas[0]).toMatchObject({ tipo: 'Manifestação', prazoDias: 15, fatal: true, contagem: 'uteis' })
  })
  it('só é prazo fatal quando os dias estão escritos na publicação', () => {
    const t = lerTriagem({ aconteceu: 'a', importa: '', proximo: 'b', tarefas: [tarefa({ prazo_dias: 10, fatal: true }), tarefa({ titulo: 'Ligar', prazo_dias: 2, fatal: true })] }, TIPOS, PUB)
    expect(t.tarefas[0]).toMatchObject({ prazoDias: null, fatal: false }) // 10 dias não está no texto e passa do preparo interno
    expect(t.tarefas[1]).toMatchObject({ prazoDias: 2, fatal: false }) // preparo interno curto, nunca fatal
  })
  it('tipo que o escritório não tem vira "sem tipo"; repetidas e vazias saem; no máximo 5', () => {
    const muitas = Array.from({ length: 8 }, (_, i) => tarefa({ titulo: `Tarefa ${i}`, tipo: 'Inventado' }))
    const t = lerTriagem({ aconteceu: 'a', importa: 'b', proximo: 'c', tarefas: [tarefa({}), tarefa({}), tarefa({ titulo: ' ' }), ...muitas] }, TIPOS, PUB)
    expect(t.tarefas).toHaveLength(5)
    expect(t.tarefas.map((x) => x.titulo).filter((x) => x === 'Manifestar sobre o laudo')).toHaveLength(1)
    expect(t.tarefas[1].tipo).toBeNull()
  })
  it('resposta fora do formato é recusada', () => {
    expect(() => lerTriagem(null, TIPOS, PUB)).toThrow(/fora do formato/)
    expect(() => lerTriagem([], TIPOS, PUB)).toThrow(/fora do formato/)
    expect(() => lerTriagem({ aconteceu: '', proximo: 'x', tarefas: [] }, TIPOS, PUB)).toThrow(/fora do formato/)
    expect(lerTriagem({ aconteceu: 'a', proximo: 'b', tarefas: 'x' }, TIPOS, PUB).tarefas).toEqual([])
  })
  it('acha os dias no texto, com ou sem o número por extenso', () => {
    expect(diasNoTexto(PUB, 15)).toBe(true)
    expect(diasNoTexto('prazo de 5 dias úteis', 5)).toBe(true)
    expect(diasNoTexto('prazo de 15 dias', 5)).toBe(false)
    expect(diasNoTexto('audiência em 10/12 às 14h', 10)).toBe(false)
  })
  it('justiça pelo número CNJ e título no padrão do HiAdv', () => {
    expect(justicaDoCnj('5001234-56.2026.4.04.7212')).toBe('federal')
    expect(justicaDoCnj('00004567820265120001')).toBe('trabalho')
    expect(justicaDoCnj('50000000020268240000')).toBe('estadual')
    expect(justicaDoCnj(null)).toBeNull()
    expect(tituloComCliente('Manifestar sobre o laudo ', 'Rita Moura')).toBe('Manifestar sobre o laudo · Rita Moura')
  })
  it('o esquema não usa recursos que a API recusa (tamanho de texto e limites numéricos)', () => {
    const s = JSON.stringify(ESQUEMA_TRIAGEM)
    expect(s).not.toMatch(/minLength|maxLength|minimum|maximum|maxItems/)
  })
  it('o pedido em blocos leva a instrução própria e os tipos do escritório', () => {
    const { mensagem } = montarPedidoIA({ acao: 'resumo_intimacao', formato: 'blocos', texto: PUB, tipos: TIPOS })
    expect(mensagem).toMatch(/"aconteceu"/)
    expect(mensagem).toContain('TIPOS DE TAREFA DO ESCRITÓRIO:\n- Manifestação')
    expect(mensagem).toMatch(/Não calcule datas/)
    const texto = montarPedidoIA({ acao: 'resumo_intimacao', texto: PUB, tipos: TIPOS }).mensagem
    expect(texto).not.toMatch(/TIPOS DE TAREFA/)
    expect(texto).toMatch(/texto corrido/)
  })
  it('a função ia do servidor usa a mesma instrução e o mesmo esquema', () => {
    const f = readFileSync('supabase/functions/ia/index.ts', 'utf8')
    for (const linha of INSTRUCAO_TRIAGEM.split('\n').filter((l) => !l.includes('de 0 a'))) expect(f).toContain(JSON.stringify(linha).slice(1, -1).replace(/\\"/g, '"'))
    for (const campo of ['aconteceu', 'importa', 'proximo', 'prazo_dias', "enum: ['uteis', 'corridos']"]) expect(f).toContain(campo)
    expect(f).toContain("output_config: { format: { type: 'json_schema', schema: ESQUEMA_TRIAGEM } }")
  })
})

describe('Demonstração: tarefa criada da publicação aparece no processo', () => {
  it('a tarefa confirmada entra em "Prazos e tarefas" do processo', async () => {
    const { criarApiDemo } = await import('../../src/data/apiDemo')
    const api = criarApiDemo()
    await api.criarTarefa({ titulo: 'Manifestação sobre o laudo · Rita Moura', responsavel: '', prazo: '2027-01-11', fatal: true, detalhe: '', processoId: 'p1' })
    const p = await api.processo('p1')
    expect(p.tarefas.some((t) => t.titulo === 'Manifestação sobre o laudo · Rita Moura' && t.prazoFatal === '2027-01-11')).toBe(true)
  })
})
