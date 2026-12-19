import { describe, expect, test } from 'vitest'
import { ESCOPOS_PADRAO, enderecoApi, exemploCurl, lerChamadas, lerChaves, rotuloStatus, situacaoChave, validarNovaChave } from '../../src/data/apiPublica'

// Dados fictícios.
const linha = { id: 'k1', nome: 'Make', prefixo: 'hiadv_live_ab12', escopos: ['casos:ler', 'inventado'], criado_por: 'ana@x.br', criado_em: '2026-12-10T12:00:00Z', expira_em: '2027-01-10T12:00:00Z', revogada_em: null, ultimo_uso_em: null, chamadas_30d: '3' }

describe('API do escritório no app', () => {
  test('lê as chaves e descarta escopo desconhecido', () => {
    const [c] = lerChaves([linha])
    expect(c).toMatchObject({ id: 'k1', escopos: ['casos:ler'], chamadas30d: 3, expiraEm: '2027-01-10T12:00:00Z' })
    expect(lerChaves(null)).toEqual([])
  })
  test('situação: ativa, vencida e revogada', () => {
    const [c] = lerChaves([linha])
    expect(situacaoChave(c, new Date('2026-12-19'))).toBe('ativa')
    expect(situacaoChave(c, new Date('2027-02-01'))).toBe('vencida')
    expect(situacaoChave({ ...c, revogadaEm: '2026-12-11T00:00:00Z' }, new Date('2026-12-19'))).toBe('revogada')
  })
  test('nova chave: nome e ao menos uma permissão', () => {
    expect(validarNovaChave('  ', ESCOPOS_PADRAO)).toMatch(/nome/)
    expect(validarNovaChave('x'.repeat(61), ESCOPOS_PADRAO)).toMatch(/60/)
    expect(validarNovaChave('Make', [])).toMatch(/permissão/)
    expect(validarNovaChave('Make', ESCOPOS_PADRAO)).toBeNull()
  })
  test('o padrão é só leitura, sem dados sensíveis e sem escrita', () => {
    expect(ESCOPOS_PADRAO.every((e) => e.endsWith(':ler'))).toBe(true)
  })
  test('endereço e exemplo', () => {
    expect(enderecoApi('https://abc.supabase.co/')).toBe('https://abc.supabase.co/functions/v1/api/v1')
    expect(exemploCurl('https://abc.supabase.co/functions/v1/api/v1')).toBe('curl -H "Authorization: Bearer SUA_CHAVE" https://abc.supabase.co/functions/v1/api/v1/prazos')
  })
  test('chamadas e rótulos', () => {
    expect(lerChamadas([{ quando: '2026-12-18T15:00:00Z', metodo: 'GET', caminho: '/v1/prazos', status: 200, itens: 4, chave: 'Make' }])[0]).toMatchObject({ status: 200, itens: 4 })
    expect([200, 201, 401, 403, 404, 429, 500].map(rotuloStatus)).toEqual(['ok', 'ok', 'chave recusada', 'sem permissão', 'não encontrado', 'limite', 'erro'])
  })
})
