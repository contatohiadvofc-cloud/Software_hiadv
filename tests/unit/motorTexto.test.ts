import { describe, expect, it } from 'vitest'
import { interpretarTexto } from '../../src/data/motorTexto'
import { validarRegra } from '../../src/data/motor'
import type { PainelMotor } from '../../src/data/motor'

// Escritório fictício.
const p: PainelMotor = {
  gestor: true, regras: [],
  areas: [
    { area: 'Previdenciário', etapas: ['Ag. documentos', 'Fazendo inicial', 'Protocolado', 'Perícia marcada', 'Concedido'], campos: [{ chave: 'nb', rotulo: 'Número do benefício', tipo: 'texto', opcoes: null }] },
    { area: 'Trabalhista', etapas: ['Triagem', 'Petição inicial', 'Audiência'], campos: [] },
  ],
  equipe: [{ email: 'rafael@silvaprado.exemplo.br', nome: 'Rafael Souza' }, { email: 'bia@silvaprado.exemplo.br', nome: 'Beatriz Lima' }],
  tipos: [{ id: 't-doc', nome: 'Documento' }, { id: 't-per', nome: 'Perícia' }],
  workflows: [{ id: 'w-per', nome: 'Preparo de perícia' }, { id: 'w-ini', nome: 'Petição inicial' }],
}

describe('interpretarTexto', () => {
  it('quando entra numa etapa, move para outra', () => {
    const { regra, faltou } = interpretarTexto('Quando o caso entrar em aguardando documentos, quero que o caso vá para Fazendo inicial', p)
    expect(regra.gatilho).toEqual({ tipo: 'caso_etapa', para: 'Ag. documentos' })
    expect(regra.acoes).toEqual([{ tipo: 'mover_etapa', etapa: 'Fazendo inicial' }])
    expect(faltou).toEqual([])
    expect(validarRegra(regra, p)).toBeNull()
  })

  it('perícia marcada: cria tarefa para alguém, espera e aplica workflow', () => {
    const { regra } = interpretarTexto('Toda vez que uma perícia for marcada, criar tarefa "Avisar o cliente da perícia" para o Rafael em 2 dias, esperar 3 dias e aplicar o workflow preparo de perícia', p)
    expect(regra.gatilho).toEqual({ tipo: 'pericia_marcada' })
    expect(regra.acoes.map((a) => a.tipo)).toEqual(['criar_tarefa', 'esperar', 'aplicar_workflow'])
    expect(regra.acoes[0]).toMatchObject({ texto: 'Avisar o cliente da perícia', para: 'rafael@silvaprado.exemplo.br', dias: 2 })
    expect(regra.acoes[1]).toMatchObject({ dias: 3 })
    expect(regra.acoes[2]).toMatchObject({ sequencia_id: 'w-per' })
    expect(validarRegra(regra, p)).toBeNull()
  })

  it('caso parado há N dias avisa o gestor', () => {
    const { regra } = interpretarTexto('Se o caso ficar parado 20 dias, avise o gestor', p)
    expect(regra.gatilho).toEqual({ tipo: 'caso_parado', dias: 20 })
    expect(regra.acoes[0]).toMatchObject({ tipo: 'avisar', para: 'gestor' })
  })

  it('saindo de uma etapa para outra, só na área citada', () => {
    const { regra } = interpretarTexto('Quando no trabalhista o caso sair de triagem para petição inicial, coloque a Beatriz como responsável', p)
    expect(regra.area).toBe('Trabalhista')
    expect(regra.gatilho).toEqual({ tipo: 'caso_etapa', de: 'Triagem', para: 'Petição inicial' })
    expect(regra.acoes).toEqual([{ tipo: 'trocar_responsavel', para: 'bia@silvaprado.exemplo.br' }])
  })

  it('diz o que faltou em vez de inventar', () => {
    const { regra, faltou } = interpretarTexto('quando chegar uma publicação, mova o caso de etapa', p)
    expect(regra.gatilho).toEqual({ tipo: 'publicacao_recebida' })
    expect(faltou).toContain('para qual etapa mover o caso')
    expect(validarRegra(regra, p)).not.toBeNull()
  })

  it('tarefa concluída do tipo documento move o caso', () => {
    const { regra } = interpretarTexto('Quando a tarefa de documento for concluída, passar o caso para protocolado', p)
    expect(regra.gatilho).toEqual({ tipo: 'tarefa_feita', tipo_id: 't-doc' })
    expect(regra.acoes).toEqual([{ tipo: 'mover_etapa', etapa: 'Protocolado' }])
  })

  it('honorário pago e mensagem ao cliente para revisar', () => {
    const { regra } = interpretarTexto('Quando o honorário for pago, mandar mensagem ao cliente "Recebemos, obrigado!"', p)
    expect(regra.gatilho).toEqual({ tipo: 'honorario_pago' })
    expect(regra.acoes[0]).toMatchObject({ tipo: 'mensagem_cliente', texto: 'Recebemos, obrigado!' })
  })

  it('do jeito que se fala: "quando X, eu quero que o caso vá para tal status!"', () => {
    const a = interpretarTexto('quando a perícia for marcada, eu quero que o caso vá para perícia marcada!', p).regra
    expect(a.gatilho).toEqual({ tipo: 'pericia_marcada' })
    expect(a.acoes).toEqual([{ tipo: 'mover_etapa', etapa: 'Perícia marcada' }])
    const b = interpretarTexto('Quando o INSS tiver andamento, quero que vá para Concedido e avise a Beatriz', p).regra
    expect(b.gatilho).toEqual({ tipo: 'inss_andamento' })
    expect(b.acoes).toEqual([{ tipo: 'mover_etapa', etapa: 'Concedido' }, expect.objectContaining({ tipo: 'avisar', para: 'bia@silvaprado.exemplo.br' })])
  })
})
