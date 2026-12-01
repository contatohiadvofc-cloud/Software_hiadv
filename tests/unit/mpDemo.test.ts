import { describe, expect, it } from 'vitest'
import { criarMpDemo, respostaDemo } from '../../src/mp/demo'

describe('Meu Processo de demonstração responde', () => {
  it('responde por assunto, sem acento e sem maiúscula importar', () => {
    expect(respostaDemo('Onde fica a agência?')).toContain('Rua Getúlio Vargas, 100')
    expect(respostaDemo('o que levo na PERICIA')).toContain('documento com foto')
    expect(respostaDemo('como mando o raio x')).toContain('aba Documentos')
    expect(respostaDemo('quanto vou receber')).not.toMatch(/garant|R\$/)
    expect(respostaDemo('xyz')).toContain('Recebemos a sua mensagem')
  })
  it('a resposta da equipe entra na conversa depois da mensagem do cliente', async () => {
    const api = criarMpDemo()
    await api.enviar('onde fica a agencia')
    const m = await api.mensagens()
    expect(m.at(-2)?.autor).toBe('cliente')
    expect(m.at(-1)?.autor).toBe('equipe')
    expect(m.at(-1)?.texto).toContain('Joaçaba')
  })
})
