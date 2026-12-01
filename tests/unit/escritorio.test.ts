import { etapasCheias, faltasDoAgente, modoDoAgente, nomeArquivoSeguro, tamanhoTela, validarArquivo, type Agente, type Integracao } from '../../src/data/escritorio'

const redatora: Agente = { agente: 'redatora', nome: 'Redatora', descricao: '', areas: null, precisa: ['claude', 'relato', 'modelo'], usaModelo: true, semCusto: false, modoBasico: false, bloqueioBasico: null, bloqueioCompleto: null, ordem: 0, ativo: false, etapas: [], modeloId: null, modeloTitulo: null, parametros: {} }
const claude = (ativo: boolean, temChave: boolean): Integracao => ({ servico: 'claude', ativo, modo: null, limiteMensal: null, temChave, chaveFinal: null, configuradoEm: null, configuradoPor: null })

describe('escritorio', () => {
  it('diz o que falta para ligar o agente', () => {
    expect(faltasDoAgente(redatora, [claude(false, true)], null)).toEqual(['Conectar a IA própria em Integrações', 'Escolher o modelo da Biblioteca'])
    expect(faltasDoAgente(redatora, [claude(true, true)], 'm1')).toEqual([])
  })
  it('agente sem custo só pede as etapas', () => {
    const conf = { ...redatora, agente: 'conferente_dados', precisa: [], usaModelo: false, semCusto: true }
    expect(faltasDoAgente(conf, [claude(false, false)], null)).toEqual(['Escolher em quais etapas entra'])
    expect(faltasDoAgente({ ...conf, etapas: ['protocolado'] }, [], null)).toEqual([])
  })
  it('modo básico e completo', () => {
    const triagem = { ...redatora, agente: 'triagem', precisa: ['claude'], usaModelo: false, modoBasico: true }
    expect(modoDoAgente(triagem)).toBe('basico')
    expect(modoDoAgente({ ...triagem, parametros: { modo: 'completo' } })).toBe('completo')
    expect(faltasDoAgente(triagem, [], null, 'basico')).toEqual(['Escolher em quais etapas entra'])
    expect(faltasDoAgente(triagem, [], null, 'completo')).toEqual(['Conectar a IA própria em Integrações'])
    expect(faltasDoAgente({ ...triagem, bloqueioBasico: 'O modo básico deste agente faz parte do plano Pleno.' }, [], null, 'basico')).toEqual(['O modo básico deste agente faz parte do plano Pleno.'])
  })
  it('etapas cheias pelo limite do plano', () => {
    const lig = (agente: string, etapas: string[]) => ({ ...redatora, agente, ativo: true, etapas })
    const lista = [lig('a', ['x', 'y']), lig('b', ['x']), { ...lig('c', ['y']), ativo: false }]
    expect(etapasCheias(lista, 'novo', 1).sort()).toEqual(['x', 'y'])
    expect(etapasCheias(lista, 'novo', 2)).toEqual(['x'])
    expect(etapasCheias(lista, 'a', 1)).toEqual(['x'])
    expect(etapasCheias(lista, 'novo', null)).toEqual([])
  })
  it('nome de arquivo seguro', () => {
    expect(nomeArquivoSeguro('Petição inicial — auxílio (1).docx')).toBe('Peticao_inicial_auxilio_1_.docx')
  })
  it('valida arquivo', () => {
    expect(validarArquivo({ name: 'modelo.docx', size: 1000 })).toBeNull()
    expect(validarArquivo({ name: 'foto.exe', size: 10 })).toBe('Envie Word, PDF, ODT, RTF ou texto.')
    expect(validarArquivo({ name: 'g.pdf', size: 30 * 1024 * 1024 })).toBe('O arquivo passa de 25 MB.')
  })
  it('tamanho legível', () => expect(tamanhoTela(2.5 * 1024 * 1024)).toBe('2,5 MB'))
})

describe('pacotes da biblioteca', () => {
  it('diz o que o botão faz conforme o que já foi adicionado', async () => {
    const { situacaoPacote } = await import('../../src/data/escritorio')
    expect(situacaoPacote({ itens: 14, adicionados: 0 })).toEqual({ pronto: false, botao: 'Adicionar 14 roteiros' })
    expect(situacaoPacote({ itens: 14, adicionados: 10 })).toEqual({ pronto: false, botao: 'Adicionar os 4 que faltam' })
    expect(situacaoPacote({ itens: 8, adicionados: 8 })).toEqual({ pronto: true, botao: 'Já está na sua biblioteca' })
  })
})
