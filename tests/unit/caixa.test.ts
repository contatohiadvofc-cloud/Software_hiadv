import { expect, test } from 'vitest'
import { contarPorTipo, montarCaixa } from '../../src/data/caixa'

test('junta só o que pede alguém, urgente primeiro e depois o mais recente', () => {
  const itens = montarCaixa({
    publicacoes: [
      { id: 1, quando: '2026-12-01T10:00:00Z', publicacao: true, titulo: 'Intimação', texto: 'Manifestar-se em 15 dias', processoId: 'p1', numeroCnj: null, clienteId: 'c1', cliente: 'Ana', tarefa: null },
      { id: 2, quando: '2026-12-01T11:00:00Z', publicacao: true, titulo: 'Intimação', texto: 'x', processoId: 'p2', numeroCnj: null, clienteId: null, cliente: null, tarefa: { id: 't', prazo: null, feita: false } },
    ],
    leads: [
      { id: 'l1', nome: 'Joana', telefone: null, origem: 'WhatsApp', area: null, assunto: 'Acidente', etapa: 'novo', motivoPerda: null, responsavel: null, proximoContato: null, clienteId: null, criadoEm: '2026-12-01T12:00:00Z' },
      { id: 'l2', nome: 'Velho', telefone: null, origem: null, area: null, assunto: null, etapa: 'conversa', motivoPerda: null, responsavel: null, proximoContato: null, clienteId: null, criadoEm: '2026-11-01T12:00:00Z' },
    ],
    clientes: [{ clienteId: 'c2', nome: 'Bruno', ultimaEm: '2026-12-01T09:00:00Z', ultima: 'Mandei o laudo', naoLidas: 2 }, { clienteId: 'c3', nome: 'Lido', ultimaEm: '2026-12-01T09:00:00Z', ultima: 'ok', naoLidas: 0 }],
    equipe: [{ id: 'g1', titulo: 'Equipe previdenciário', naoLidas: 1, ultimaEm: '2026-12-01T08:00:00Z' }],
    inss: [
      { protocolo: '111', servico: 'B94', situacao: 'Exigência', caso: 'k', cliente: 'Ana', ultimoTipo: 'exigencia', ultimoTexto: null, ultimoQuando: '2026-11-30', paradoDias: 1, exigencias: 1 },
      { protocolo: '222', servico: null, situacao: 'Em análise', caso: 'k2', cliente: 'Caio', ultimoTipo: 'situacao', ultimoTexto: null, ultimoQuando: '2026-11-29', paradoDias: 2, exigencias: 0 },
    ],
  })
  expect(itens.map((i) => i.id)).toEqual(['pub-1', 'inss-111', 'lead-l1', 'cli-c2', 'eq-g1'])
  expect(itens[3].detalhe).toBe('2 mensagens novas: Mandei o laudo')
  expect(contarPorTipo(itens)).toEqual({ mencao: 0, publicacao: 1, contato: 1, cliente: 1, equipe: 1, inss: 1 })
})

test('sem fontes, caixa vazia', () => expect(montarCaixa({})).toEqual([]))

test('menção não lida entra na caixa; a lida fica só no filtro Menções', () => {
  const base = { origem: 'tarefa' as const, origemId: 't1', de: 'f@x.br', deNome: 'Felipe Lanhi', titulo: 'Contestação', trecho: '@danielelanhi revisa', criadoEm: '2026-12-18T01:00:00Z' }
  const itens = montarCaixa({ mencoes: [{ ...base, id: 'm1', lidaEm: null }, { ...base, id: 'm2', lidaEm: '2026-12-18T02:00:00Z' }] })
  expect(itens).toHaveLength(1)
  expect(itens[0]).toMatchObject({ tipo: 'mencao', titulo: 'Felipe mencionou você', rota: '/tarefas?t=t1', lida: false })
  expect(itens[0].detalhe).toBe('Tarefa · Contestação: “@danielelanhi revisa”')
  expect(contarPorTipo(itens).mencao).toBe(1)
})
