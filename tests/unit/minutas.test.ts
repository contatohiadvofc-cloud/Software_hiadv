import { describe, expect, it } from 'vitest'
import { faltasDoTexto, lerMinuta, nomeArquivoMinuta, podeAprovar, podeEditar, podeProtocolar } from '../../src/data/minutas'

describe('Peças da Redatora', () => {
  it('acha os trechos a completar sem repetir', () => {
    expect(faltasDoTexto('Vara [completar: comarca] e [Completar: CPF] e [completar: comarca]')).toEqual(['comarca', 'CPF'])
    expect(faltasDoTexto('Tudo preenchido.')).toEqual([])
  })
  it('só aprova rascunho sem trechos pendentes', () => {
    expect(podeAprovar({ status: 'rascunho', texto: 'ok' })).toBe(true)
    expect(podeAprovar({ status: 'rascunho', texto: '[completar: x]' })).toBe(false)
    expect(podeAprovar({ status: 'aprovada', texto: 'ok' })).toBe(false)
    expect(podeAprovar({ status: 'erro_envio', texto: 'ok' })).toBe(true)
  })
  it('protocolo só depois de aprovada; edição volta para revisão', () => {
    expect(podeProtocolar('rascunho')).toBe(false)
    expect(podeProtocolar('aprovada')).toBe(true)
    expect(podeProtocolar('protocolada')).toBe(false)
    expect(podeEditar('protocolada')).toBe(false)
    expect(podeEditar('aprovada')).toBe(true)
  })
  it('lê o formato do servidor e nomeia o arquivo com data invertida', () => {
    const m = lerMinuta({ id: 'm1', caso: 'c1', cliente: 'João', titulo: 'Resposta à acusação · João', texto: 't', faltas: ['x'], status: 'rascunho', criado_em: '2026-12-01' })
    expect(m.casoId).toBe('c1'); expect(m.faltas).toEqual(['x'])
    expect(nomeArquivoMinuta(m, new Date(2026, 11, 1))).toBe('2026_12_01-resposta-a-acusacao-joao.txt')
  })
})
