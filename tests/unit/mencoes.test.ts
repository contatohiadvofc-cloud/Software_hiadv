import { expect, test } from 'vitest'
import { aplicarSugestao, citados, citadosNovos, comUsuarios, consultaNoCursor, fraseMencao, naoLidas, partesComMencao, rotaMencao, sugerir, trechoDaMencao, usuarioBase, validarUsuario, type PessoaMencao } from '../../src/data/mencoes'

const EQUIPE: PessoaMencao[] = [
  { email: 'daniele@x.br', nome: 'Daniele Lanhi', usuario: 'danielelanhi', papel: 'master' },
  { email: 'deividy@x.br', nome: 'Deividy Ryan', usuario: 'deividyryan', papel: 'colaborador' },
  { email: 'felipe@x.br', nome: 'Felipe Lanhi', usuario: 'felipelanhi', papel: 'master' },
]

test('nome de usuário sai do nome, sem acento e sem espaço', () => {
  expect(usuarioBase('Daniele Lanhi', 'd@x.br')).toBe('danielelanhi')
  expect(usuarioBase('Júlia Conceição', null)).toBe('juliaconceicao')
  expect(usuarioBase('', 'marcos.lima@x.br')).toBe('marcoslima')
  expect(usuarioBase('  ', '')).toBe('pessoa')
})

test('nomes repetidos ganham número, e quem já tem usuário fica com o seu', () => {
  const r = comUsuarios([{ email: 'a', nome: 'Ana Prado' }, { email: 'b', nome: 'Ana Prado' }, { email: 'c', nome: 'Outro', usuario: 'anaprado3' }])
  expect(r.map((p) => p.usuario)).toEqual(['anaprado', 'anaprado2', 'anaprado3'])
})

test('valida o nome de usuário', () => {
  expect(validarUsuario('danielelanhi')).toBeNull()
  expect(validarUsuario('@dani.lanhi')).toBeNull()
  expect(validarUsuario('da')).not.toBeNull()
  expect(validarUsuario('dani lanhi')).not.toBeNull()
  expect(validarUsuario('daniele.')).not.toBeNull()
  expect(validarUsuario('danié')).not.toBeNull()
})

test('lê as menções do texto e ignora e-mail e ponto final', () => {
  expect(citados('Oi @danielelanhi. Fala com @DeividyRyan, por favor')).toEqual(['danielelanhi', 'deividyryan'])
  expect(citados('mande para felipe@lanhi.adv.br')).toEqual([])
  expect(citados('@a sozinho não conta, @ab conta')).toEqual(['ab'])
})

test('só avisa quem entrou agora no texto', () => {
  expect(citadosNovos('@danielelanhi e @deividyryan', '@danielelanhi revisa')).toEqual(['deividyryan'])
  expect(citadosNovos('@danielelanhi', null)).toEqual(['danielelanhi'])
})

test('acha o @ que está sendo digitado no cursor', () => {
  expect(consultaNoCursor('confere @dan', 12)).toEqual({ inicio: 8, termo: 'dan' })
  expect(consultaNoCursor('@', 1)).toEqual({ inicio: 0, termo: '' })
  expect(consultaNoCursor('email felipe@lanhi', 18)).toBeNull()
  expect(consultaNoCursor('@dan feito', 10)).toBeNull()
})

test('sugere pelo usuário e pelo nome, sem mostrar quem escreve', () => {
  expect(sugerir(EQUIPE, 'd', 'felipe@x.br').map((p) => p.usuario)).toEqual(['danielelanhi', 'deividyryan'])
  expect(sugerir(EQUIPE, 'lanhi', 'felipe@x.br').map((p) => p.usuario)).toEqual(['danielelanhi'])
  expect(sugerir(EQUIPE, 'ryan').map((p) => p.usuario)).toEqual(['deividyryan'])
  expect(sugerir(EQUIPE, '', 'felipe@x.br')).toHaveLength(2)
})

test('escolher a sugestão completa o @ e põe o cursor depois do espaço', () => {
  expect(aplicarSugestao('confere @dan', 12, 'danielelanhi')).toEqual({ texto: 'confere @danielelanhi ', cursor: 22 })
  expect(aplicarSugestao('@de agora', 3, 'deividyryan')).toEqual({ texto: '@deividyryan agora', cursor: 13 })
})

test('destaca só quem é da equipe', () => {
  const p = partesComMencao('Oi @danielelanhi, veja com @fulano.', new Set(['danielelanhi']))
  expect(p).toEqual([{ t: 'Oi ', mencao: false }, { t: '@danielelanhi', mencao: true }, { t: ', veja com @fulano.', mencao: false }])
})

test('trecho, frase e destino da menção', () => {
  const longo = `${'a'.repeat(200)} @danielelanhi ${'b'.repeat(400)}`
  const t = trechoDaMencao(longo, 'danielelanhi')
  expect(t.startsWith('…')).toBe(true)
  expect(t).toContain('@danielelanhi')
  expect(t.endsWith('…')).toBe(true)
  expect(fraseMencao({ deNome: 'Felipe Lanhi', origem: 'tarefa', titulo: 'Contestação' })).toBe('Felipe mencionou você')
  expect(fraseMencao({ deNome: 'Felipe Lanhi', origem: 'caso', titulo: '' })).toBe('Felipe mencionou você num caso')
  expect(rotaMencao({ origem: 'tarefa', origemId: 't 1' })).toBe('/tarefas?t=t%201')
  expect(rotaMencao({ origem: 'conversa', origemId: 'c1' })).toBe('/conversas?c=c1')
  expect(naoLidas([{ lidaEm: null }, { lidaEm: 'x' }] as never)).toBe(1)
})
test('destino separa caminho e busca', async () => { const { destino } = await import('../../src/data/mencoes'); expect(destino('/tarefas?t=t1')).toEqual({ to: '/tarefas', search: { t: 't1' } }); expect(destino('/caixa')).toEqual({ to: '/caixa', search: {} }) })
