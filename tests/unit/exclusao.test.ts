import { diasDesde, fraseApagar, fraseParado, nomeConfere, nomeNaEquipe, estaExcluido, podeExcluirMembro, quemRecebe } from '../../src/data/exclusao'
import type { MembroAcesso } from '../../src/data/permissoes'

const m = (email: string, ativo: boolean, fundador = false) => ({ email, nome: email, papel: 'colaborador', fundador, ativo, preset: 'personalizado', permissoes: {}, ultimoAcesso: null }) as MembroAcesso
const hoje = new Date(2026, 11, 19, 10, 0)

describe('Excluir pessoa e escritório de teste', () => {
  it('só desativado, nunca fundador nem a si mesmo', () => {
    expect(podeExcluirMembro(m('a@x.br', true), 'b@x.br')).toBe(false)
    expect(podeExcluirMembro(m('a@x.br', false), 'b@x.br')).toBe(true)
    expect(podeExcluirMembro(m('a@x.br', false, true), 'b@x.br')).toBe(false)
    expect(podeExcluirMembro(m('A@x.br', false), 'a@x.br')).toBe(false)
  })
  it('as tarefas vão para alguém ativo que não é a pessoa', () => {
    expect(quemRecebe([m('a@x.br', false), m('b@x.br', true), m('c@x.br', false)], 'a@x.br').map((x) => x.email)).toEqual(['b@x.br'])
  })
  it('nome no histórico', () => {
    expect(nomeNaEquipe('Ana', true)).toBe('Ana (conta excluída)')
    expect(nomeNaEquipe('Ana', false)).toBe('Ana')
    expect(estaExcluido('Ana (conta excluída)')).toBe(true)
  })
  it('frases de prazo', () => {
    expect(diasDesde('2026-11-09', hoje)).toBe(40)
    expect(fraseParado({ situacao: 'teste', testeAte: '2026-12-18' }, hoje)).toBe('Teste vencido há 1 dia')
    expect(fraseParado({ situacao: 'suspenso', testeAte: null }, hoje)).toBe('Suspenso, sem pagamento')
    expect(fraseApagar('2026-12-20', hoje)).toBe('Apaga de vez amanhã (20/12/2026)')
    expect(fraseApagar('2027-03-19', hoje)).toBe('Apaga de vez em 90 dias (19/03/2027)')
    expect(fraseApagar('2026-12-19', hoje)).toContain('próxima limpeza')
  })
  it('confirmação pelo nome', () => {
    expect(nomeConfere('  silva & prado ', 'Silva & Prado')).toBe(true)
    expect(nomeConfere('Silva', 'Silva & Prado')).toBe(false)
    expect(nomeConfere('', '')).toBe(false)
  })
})
