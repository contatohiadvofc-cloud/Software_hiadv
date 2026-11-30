import { describe, expect, it } from 'vitest'
import { lerPedidos, pedidosDemo, validarPedido } from '../../src/data/pedidos'
import { conferirLista, medidas } from '../../src/mp/fotos'
import { limparInicio } from '../../src/mp/dados'

describe('pedidos de documento', () => {
  it('valida título, tamanho e prazo', () => {
    expect(validarPedido('', '', '')).toMatch(/qual documento/)
    expect(validarPedido('x'.repeat(121), '', '')).toMatch(/120/)
    expect(validarPedido('Laudo', '', '2020-01-01', '2026-11-30')).toMatch(/passado/)
    expect(validarPedido('Laudo', '', '2026-12-05', '2026-11-30')).toBeNull()
  })
  it('lê o retorno do banco sem campos estranhos', () => {
    const [p] = lerPedidos([{ id: 'a', titulo: 'Laudo', status: 'xyz', criado_em: '2026-11-30', arquivos: [{ id: 'f', caminho: 'c/p/f.jpg', nome: 'P1', tamanho: '10' }], segredo: 1 }])
    expect(p.status).toBe('aberta'); expect(p.arquivos[0].tamanho).toBe(10); expect(p).not.toHaveProperty('segredo')
    expect(lerPedidos(null)).toEqual([])
  })
  it('prévia: criar, pedir de novo exige motivo, aceitar', async () => {
    const api = pedidosDemo()
    const id = await api.pedidoCriar('c9', 'RG', null, null)
    expect((await api.pedidos('c9'))[0].status).toBe('aberta')
    await expect(api.pedidoConferir(id, false, '')).rejects.toThrow(/Explique/)
    await api.pedidoConferir(id, false, 'foto tremida')
    expect((await api.pedidos('c9'))[0].motivo).toBe('foto tremida')
    await api.pedidoCancelar(id); expect(await api.pedidos('c9')).toEqual([])
  })
})

describe('fotos do Meu Processo', () => {
  it('reduz mantendo proporção', () => {
    expect(medidas(4000, 3000)).toEqual({ l: 2400, a: 1800 })
    expect(medidas(800, 600)).toEqual({ l: 800, a: 600 })
  })
  it('confere a lista', () => {
    expect(conferirLista([])).toMatch(/ao menos/)
    expect(conferirLista(Array(11).fill({ size: 1, type: 'image/jpeg' }))).toMatch(/até 10/)
    expect(conferirLista([{ size: 1, type: 'text/html' }])).toMatch(/não é foto/)
    expect(conferirLista([{ size: 16 * 1024 * 1024, type: 'image/jpeg' }])).toMatch(/15 MB/)
    expect(conferirLista([{ size: 9, type: 'application/pdf' }])).toBeNull()
  })
  it('início traz prazo e quantidade de arquivos', () => {
    const d = limparInicio({ pendencias: [{ id: 'p', titulo: 'RG', status: 'enviada', prazo: '2026-12-01', arquivos: 2 }] })
    expect(d.pendencias[0]).toMatchObject({ prazo: '2026-12-01', arquivos: 2 })
  })
})
