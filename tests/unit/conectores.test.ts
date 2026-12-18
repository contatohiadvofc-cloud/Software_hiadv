import { expect, test } from 'vitest'
import { CATEGORIAS, CONECTORES, filtrarConectores, lerEstadoConector, situacao, validarCampos } from '../../src/data/conectores'

test('busca ignora acento e categoria filtra', () => {
  expect(filtrarConectores(CONECTORES, 'publicacoes', 'todas').map((c) => c.id)).toContain('djen_oab')
  expect(filtrarConectores(CONECTORES, '', 'documentos').map((c) => c.id)).toContain('protocolo')
  // Só aparece o que funciona: ferramentas que só guardariam a chave ficam fora, e categoria vazia some.
  expect(CONECTORES.some((c) => c.leituraPendente)).toBe(false)
  // Financeiro voltou com o Asaas do próprio escritório (hiadv50), que lê e envia de verdade.
  expect(filtrarConectores(CONECTORES, '', 'financeiro').map((c) => c.id)).toEqual(['asaas'])
  expect(CATEGORIAS.map((c) => c.id)).toContain('financeiro')
  expect(filtrarConectores(CONECTORES, 'xyz', 'todas')).toEqual([])
})

test('todo conector diz o que faz, como conectar e quem responde; nada de "em breve"', () => {
  for (const c of CONECTORES) {
    expect(c.servicos.length).toBeGreaterThan(0)
    expect(c.comoConectar.length).toBeGreaterThan(0)
    expect(c.responsavel.length).toBeGreaterThan(10)
    expect(JSON.stringify(c)).not.toMatch(/em breve|quando for lançad/i)
  }
  expect(new Set(CONECTORES.map((c) => c.id)).size).toBe(CONECTORES.length)
})

test('ao menos 5 meios de intimação e 4 provedores de IA na camada nova', () => {
  const novos = CONECTORES.filter((c) => c.conector)
  expect(novos.filter((c) => c.categoria === 'intimacoes').length).toBeGreaterThanOrEqual(5)
  expect(novos.filter((c) => c.categoria === 'ia').map((c) => c.conector).sort()).toEqual(['ia_anthropic', 'ia_compat', 'ia_gemini', 'ia_openai'])
  for (const c of novos) expect(c.implementacao).toBeTruthy()
  // nada foi provado com conta real nesta sessão: ninguém pode estar marcado como testado
  expect(novos.filter((c) => c.implementacao === 'testado')).toEqual([])
})

test('validação declarativa dos campos', () => {
  const ant = CONECTORES.find((c) => c.conector === 'ia_anthropic')!
  expect(validarCampos(ant, {}, false)).toBe('Preencha: Chave da API.')
  expect(validarCampos(ant, {}, true)).toBeNull() // chave já no cofre: pode só trocar o modelo
  expect(validarCampos(ant, { chave: 'sk-errada-0000000000' }, false)).toMatch(/formato/)
  const compat = CONECTORES.find((c) => c.conector === 'ia_compat')!
  expect(validarCampos(compat, { chave: 'k'.repeat(20), base_url: 'http://x', modelo: 'm' }, false)).toMatch(/Endereço base/)
  const djen = CONECTORES.find((c) => c.conector === 'djen_oab')!
  expect(validarCampos(djen, { oab: '12.345/SC' }, false)).toBeNull()
})

test('estado vindo do servidor nunca carrega segredo', () => {
  const e = lerEstadoConector({ conector: 'judit', ativo: true, config: { oab: '1/SC' }, tem_segredo: true, final: 'WXYZ', segredo: 'NAO-PODE' })
  expect(JSON.stringify(e)).not.toContain('NAO-PODE')
  expect(situacao(e)).toBe('Conectado')
  expect(situacao({ ...e, ultimoTesteOk: false })).toBe('Falhou no teste')
})
