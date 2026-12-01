import { expect, test } from 'vitest'
import { FRASE_ABERTURA, FRASE_FINAL, ROTEIRO_PADRAO, resumoChatbot, simularRoteiro, validarRoteiro, type Roteiro } from '../../src/data/chatbot'

const copia = (): Roteiro => structuredClone(ROTEIRO_PADRAO)

test('o roteiro padrão é válido', () => expect(validarRoteiro(ROTEIRO_PADRAO)).toEqual([]))

test('recusa promessa de resultado, código e opção sem destino', () => {
  const r = copia()
  r.passos[0].pergunta = 'Seu benefício é garantido! Qual o seu nome?'
  r.passos[2].pergunta = '<script>x</script>'
  r.passos[1].opcoes![0].proximo = 'nao_existe'
  const e = validarRoteiro(r)
  expect(e).toContain('"nome": tire a promessa de resultado.')
  expect(e).toContain('"relato": use só texto.')
  expect(e).toContain('"assunto": a opção "Acidente ou doença" precisa levar a outra pergunta.')
})

test('recusa ciclo, falta de final e identificador repetido', () => {
  const ciclo = copia(); ciclo.passos[2].proximo = 'nome'
  ciclo.passos[3].opcoes = [{ rotulo: 'Sim', proximo: 'nome' }, { rotulo: 'Não', proximo: 'nome' }]
  expect(validarRoteiro(ciclo)).toEqual(['O roteiro volta para uma pergunta já feita. Ajuste para sempre seguir até o final.'])
  const semFim = copia(); semFim.passos = semFim.passos.filter((p) => p.tipo !== 'fim'); semFim.passos[3].opcoes = [{ rotulo: 'Sim', proximo: 'nome' }, { rotulo: 'Não', proximo: 'nome' }]
  expect(validarRoteiro(semFim)).toContain('Inclua um passo final, que passa o atendimento à equipe.')
  const rep = copia(); rep.passos[1].id = 'nome'
  expect(validarRoteiro(rep)).toContain('Identificador repetido: "nome".')
})

test('simula do começo ao fim com número, texto do botão e resposta inválida', () => {
  const s = simularRoteiro(ROTEIRO_PADRAO, ['Joana Exemplo', '9', 'acidente ou doença', 'Caí da moto em 2024', '1'])
  expect(s.terminou).toBe(true)
  expect(s.falas[0].texto).toBe(FRASE_ABERTURA)
  expect(s.falas.at(-1)!.texto).toBe(FRASE_FINAL)
  expect(s.falas.some((f) => f.texto.startsWith('Não entendi'))).toBe(true)
  expect(s.respostas).toEqual({ nome: 'Joana Exemplo', area: 'Acidente ou doença', assunto: 'Caí da moto em 2024' })
  expect(resumoChatbot(s)).toBe('Nome: Joana Exemplo\nAssunto: Acidente ou doença\nRelato: Caí da moto em 2024')
})

test('simulação parada espera a próxima resposta', () => {
  const s = simularRoteiro(ROTEIRO_PADRAO, ['Joana'])
  expect(s.terminou).toBe(false)
  expect(s.aguardando?.id).toBe('assunto')
})
