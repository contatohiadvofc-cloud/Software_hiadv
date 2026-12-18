import { aplicarTipo, tituloDoTipo, validarTipoTarefa, type TipoTarefa } from '../../src/data/tarefas'

const tipo = (o: Partial<TipoTarefa>): TipoTarefa => ({ id: 'x', nome: 'Conferir', prazoDias: 1, responsavel: null, modelo: null, processual: false, ativo: true, ordem: 10, ...o })
const vazio = { titulo: '', prazo: '', responsavel: 'ana@x.br', detalhe: '' }
const hoje = '2026-12-18' // sexta

describe('aplicarTipo', () => {
  it('preenche título com o cliente, prazo sugerido (fim de semana vai para segunda) e modelo', () => {
    const n = aplicarTipo(vazio, tipo({ modelo: 'Ver o laudo' }), null, 'LUCIA TERESINHA FERRARI', hoje)
    expect(n).toEqual({ titulo: 'Conferir · LUCIA TERESINHA FERRARI', prazo: '2026-12-21', responsavel: 'ana@x.br', detalhe: 'Ver o laudo' })
  })
  it('não apaga o que a pessoa já escreveu', () => {
    const n = aplicarTipo({ ...vazio, titulo: 'Meu título', detalhe: 'minhas notas', prazo: '2026-12-30' }, tipo({ modelo: 'x' }), null, null, hoje)
    expect(n).toMatchObject({ titulo: 'Meu título', detalhe: 'minhas notas', prazo: '2026-12-30' })
  })
  it('trocar de tipo troca o que o tipo anterior tinha preenchido', () => {
    const a = tipo({ id: 'a', nome: 'Conferir', prazoDias: 1, modelo: 'm1' })
    const b = tipo({ id: 'b', nome: 'Diligência', prazoDias: 3, modelo: 'm2', responsavel: 'joao@x.br' })
    const n1 = aplicarTipo(vazio, a, null, 'Rita', hoje)
    const n2 = aplicarTipo(n1, b, a, 'Rita', hoje)
    expect(n2).toEqual({ titulo: 'Diligência · Rita', prazo: '2026-12-21', responsavel: 'joao@x.br', detalhe: 'm2' })
  })
  it('prazo processual não ganha data sugerida', () => {
    expect(aplicarTipo(vazio, tipo({ nome: 'Manifestação', processual: true, prazoDias: null }), null, null, hoje).prazo).toBe('')
  })
  it('tirar o tipo limpa só o que ele preencheu', () => {
    const a = tipo({ modelo: 'm1' })
    const n1 = aplicarTipo(vazio, a, null, null, hoje)
    expect(aplicarTipo({ ...n1, detalhe: 'escrevi' }, null, a, null, hoje)).toEqual({ titulo: '', prazo: '', responsavel: 'ana@x.br', detalhe: 'escrevi' })
  })
})

describe('tipos', () => {
  it('título sem cliente', () => { expect(tituloDoTipo({ nome: 'Protocolar' })).toBe('Protocolar') })
  it('valida nome, repetido e prazo', () => {
    const lista = [tipo({ id: 'a', nome: 'Conferir' })]
    expect(validarTipoTarefa({ nome: 'c', prazoDias: '', responsavel: '', modelo: '', processual: false }, lista)).toMatch(/nome/)
    expect(validarTipoTarefa({ nome: 'conferir ', prazoDias: '', responsavel: '', modelo: '', processual: false }, lista)).toMatch(/Já existe/)
    expect(validarTipoTarefa({ id: 'a', nome: 'Conferir', prazoDias: '2', responsavel: '', modelo: '', processual: false }, lista)).toBeNull()
    expect(validarTipoTarefa({ nome: 'Réplica', prazoDias: '400', responsavel: '', modelo: '', processual: false }, lista)).toMatch(/365/)
  })
})
