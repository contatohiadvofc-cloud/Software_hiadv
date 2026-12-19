import { describe, expect, test } from 'vitest'
import { createHash } from 'node:crypto'
import { ESCOPOS, OPENAPI, caminhoCurto, chaveDoCabecalho, hashDaChave, ipDe, lerCorpo, lerFiltros, respostaDoBanco, rotear } from '../../supabase/functions/api/nucleo'
import { ESCOPOS_API } from '../../src/data/apiPublica'
import { readFileSync } from 'node:fs'

// Dados fictícios. Nenhum teste chama a internet nem o banco.
const K = 'hiadv_live_' + 'ab12'.repeat(12)
const u = (p: string) => new URL('https://exemplo.supabase.co/functions/v1/api' + p)

describe('chave', () => {
  test('só aceita Bearer hiadv_live_ + 48 hex no cabeçalho', () => {
    expect(chaveDoCabecalho(`Bearer ${K}`)).toBe(K)
    expect(chaveDoCabecalho(`bearer ${K}`)).toBe(K)
    expect(chaveDoCabecalho(K)).toBeNull()
    expect(chaveDoCabecalho('Bearer eyJhbGciOi.jwt.do.supabase')).toBeNull()
    expect(chaveDoCabecalho(`Bearer ${K.toUpperCase()}`)).toBeNull()
    expect(chaveDoCabecalho(null)).toBeNull()
  })
  test('o hash é o mesmo SHA-256 hex do Postgres', async () => {
    expect(await hashDaChave(K)).toBe(createHash('sha256').update(K, 'utf8').digest('hex'))
  })
})

describe('rotas', () => {
  test('listas e caso por id', () => {
    expect(rotear('GET', u('/v1/casos'))).toMatchObject({ tipo: 'ler', recurso: 'casos', escopo: 'casos:ler' })
    expect(rotear('GET', u('/v1/financeiro/lancamentos'))).toMatchObject({ tipo: 'ler', recurso: 'lancamentos', escopo: 'financeiro:ler' })
    expect(rotear('GET', u('/v1/casos/AAAAAAAA-3333-0000-0000-000000000001'))).toMatchObject({ tipo: 'ler', recurso: 'caso', params: { id: 'aaaaaaaa-3333-0000-0000-000000000001' } })
    expect(rotear('GET', u('/v1/casos/123'))).toMatchObject({ tipo: 'erro', status: 400 })
    expect(rotear('GET', u('/v1/escritorios'))).toMatchObject({ tipo: 'erro', status: 404 })
    expect(rotear('GET', new URL('https://x/api/v1/prazos'))).toMatchObject({ tipo: 'ler', recurso: 'prazos' })
  })
  test('escrita só em tarefas e anotações; nada de apagar', () => {
    expect(rotear('POST', u('/v1/tarefas'))).toMatchObject({ tipo: 'escrever', acao: 'tarefa_criar', escopo: 'tarefas:escrever' })
    expect(rotear('POST', u('/v1/casos/aaaaaaaa-3333-0000-0000-000000000001/anotacoes'))).toMatchObject({ tipo: 'escrever', acao: 'caso_anotar', params: { caso_id: 'aaaaaaaa-3333-0000-0000-000000000001' } })
    expect(rotear('DELETE', u('/v1/tarefas'))).toMatchObject({ tipo: 'erro', status: 405 })
    expect(rotear('PATCH', u('/v1/casos'))).toMatchObject({ tipo: 'erro', status: 405 })
    expect(rotear('POST', u('/v1/clientes'))).toMatchObject({ tipo: 'erro', status: 404 })
  })
  test('o escritório nunca vem do pedido', () => {
    const r = rotear('GET', u('/v1/casos?escritorio_id=bbbbbbbb-0000-0000-0000-000000000002&cliente_id=aaaaaaaa-1111-0000-0000-000000000001'))
    expect(r).toMatchObject({ tipo: 'ler', params: { cliente_id: 'aaaaaaaa-1111-0000-0000-000000000001' } })
    expect(JSON.stringify(r)).not.toContain('escritorio')
  })
  test('índice e documentação sem chave', () => {
    expect(rotear('GET', u('/v1'))).toEqual({ tipo: 'indice' })
    expect(rotear('GET', u('/v1/openapi.json'))).toEqual({ tipo: 'openapi' })
    expect(rotear('GET', u('/'))).toMatchObject({ tipo: 'erro', status: 404 })
  })
  test('caminho curto para o registro', () => {
    expect(caminhoCurto('/functions/v1/api/v1/casos/abc')).toBe('/v1/casos/abc')
    expect(caminhoCurto('/api/v1/prazos')).toBe('/v1/prazos')
  })
})

describe('filtros', () => {
  const q = (s: string) => new URLSearchParams(s)
  test('limite, página, datas e ids', () => {
    expect(lerFiltros('prazos', q('limite=10&pagina=2&de=2026-12-01&ate=2026-12-31&responsavel=ana@x.br'))).toEqual({ limite: '10', pagina: '2', de: '2026-12-01', ate: '2026-12-31', responsavel: 'ana@x.br' })
    expect(lerFiltros('casos', q('limite=101'))).toMatch(/1 a 100/)
    expect(lerFiltros('casos', q('pagina=0'))).toMatch(/começa em 1/)
    expect(lerFiltros('agenda', q('de=18/12/2026'))).toMatch(/AAAA-MM-DD/)
    expect(lerFiltros('casos', q('cliente_id=1;drop'))).toMatch(/UUID/)
    expect(lerFiltros('tarefas', q("status=aberta' or 1=1"))).toMatch(/status inválido/)
  })
  test('filtro que a lista não tem é ignorado', () => {
    expect(lerFiltros('clientes', q('status=aberta&de=2026-01-01'))).toEqual({})
  })
})

describe('corpo do POST', () => {
  test('tarefa: título obrigatório, tamanhos, datas, e-mail', () => {
    expect(lerCorpo('tarefa_criar', { titulo: '  Juntar quesitos ', prazo_fatal: '2027-01-10', responsavel: 'Bia@SilvaPrado.exemplo.br' }))
      .toEqual({ titulo: 'Juntar quesitos', prazo_fatal: '2027-01-10', responsavel: 'bia@silvaprado.exemplo.br' })
    expect(lerCorpo('tarefa_criar', {})).toMatch(/titulo/)
    expect(lerCorpo('tarefa_criar', { titulo: 'x'.repeat(161) })).toMatch(/160/)
    expect(lerCorpo('tarefa_criar', { titulo: 'x', prazo: '10/01/2027' })).toMatch(/AAAA-MM-DD/)
    expect(lerCorpo('tarefa_criar', { titulo: 'x', caso_id: 'abc' })).toMatch(/UUID/)
    expect(lerCorpo('tarefa_criar', { titulo: 'x', responsavel: 'ninguém' })).toMatch(/e-mail/)
    expect(lerCorpo('tarefa_criar', { titulo: 42 })).toMatch(/texto/)
    expect(lerCorpo('tarefa_criar', [])).toMatch(/objeto/)
  })
  test('campos fora da lista não passam (nem escritorio_id, nem status)', () => {
    expect(lerCorpo('tarefa_criar', { titulo: 'x', escritorio_id: 'bbbbbbbb-0000-0000-0000-000000000002', status: 'feita', origem: 'manual' })).toEqual({ titulo: 'x' })
  })
  test('anotação', () => {
    expect(lerCorpo('caso_anotar', { texto: ' Cliente enviou o CAT. ' })).toEqual({ texto: 'Cliente enviou o CAT.' })
    expect(lerCorpo('caso_anotar', { texto: '' })).toMatch(/texto/)
    expect(lerCorpo('caso_anotar', { texto: 'x'.repeat(2001) })).toMatch(/2.000/)
  })
})

describe('resposta', () => {
  test('lista paginada', () => {
    expect(respostaDoBanco({ ok: true, status: 200, dados: [{ id: 1 }], pagina: 1, proxima: 2 })).toEqual({ status: 200, corpo: { dados: [{ id: 1 }], pagina: 1, proxima: 2 }, cabecalhos: {} })
  })
  test('401, 403 com o escopo, 429 com Retry-After', () => {
    expect(respostaDoBanco({ ok: false, status: 401, erro: 'Chave inválida.' }).cabecalhos['WWW-Authenticate']).toContain('invalid_token')
    const r403 = respostaDoBanco({ ok: false, status: 403, erro: 'Falta o escopo', escopo: 'prazos:ler', escritorio: 'e', chave: 'c' })
    expect(r403.corpo).toEqual({ erro: 'Falta o escopo', escopo: 'prazos:ler' })
    expect(r403.cabecalhos['WWW-Authenticate']).toContain('scope="prazos:ler"')
    expect(respostaDoBanco({ ok: false, status: 429, erro: 'Limite', tentar_em: 12 }).cabecalhos['Retry-After']).toBe('12')
  })
  test('o id interno do escritório e da chave não saem na resposta', () => {
    expect(JSON.stringify(respostaDoBanco({ ok: false, status: 403, erro: 'x', escritorio: 'aaaa', chave: 'bbbb' }).corpo)).not.toMatch(/aaaa|bbbb/)
  })
  test('erro do banco vira 500 sem detalhe', () => {
    expect(respostaDoBanco(null)).toMatchObject({ status: 500 })
  })
  test('IP do x-forwarded-for', () => {
    expect(ipDe(new Headers({ 'x-forwarded-for': '200.1.2.3, 10.0.0.1' }))).toBe('200.1.2.3')
    expect(ipDe(new Headers())).toBeNull()
  })
})

describe('mesma lista de escopos no banco, na função e no app', () => {
  test('nucleo.ts, apiPublica.ts e hiadv73', () => {
    expect([...ESCOPOS]).toEqual(ESCOPOS_API.map((e) => e.id))
    const sql = readFileSync('docs/sql/hiadv73-api-publica.sql', 'utf8')
    const m = /api_escopos_validos\(\) returns text\[\][^$]*\$\$\s*select array\[([^\]]+)\]/.exec(sql)
    expect(m?.[1].split(',').map((s) => s.trim().replace(/'/g, ''))).toEqual([...ESCOPOS])
  })
  test('a documentação cobre todas as rotas', () => {
    expect(Object.keys(OPENAPI.paths)).toEqual(['/v1/casos', '/v1/casos/{id}', '/v1/clientes', '/v1/prazos', '/v1/tarefas', '/v1/casos/{id}/anotacoes', '/v1/publicacoes', '/v1/agenda', '/v1/financeiro/lancamentos'])
  })
})
