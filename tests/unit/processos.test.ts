import { copiarTexto, digitosCnj, mesmoProcesso, numeroProcessoTela, publicacoesDoProcesso, situacaoProcesso } from '../../src/data/processos'
import type { Publicacao } from '../../src/data/publicacoes'

const pub = (id: number, quando: string, processoId: string, numeroCnj: string | null): Publicacao =>
  ({ id, quando, publicacao: true, titulo: 't', texto: null, processoId, numeroCnj, clienteId: null, cliente: null, tarefa: null })

describe('processos', () => {
  it('número completo no padrão CNJ, sem cortar', () => {
    expect(numeroProcessoTela('00001234520265120001')).toBe('0000123-45.2026.5.12.0001')
    expect(numeroProcessoTela('0000123-45.2026.5.12.0001')).toBe('0000123-45.2026.5.12.0001')
    expect(numeroProcessoTela('ABC-1')).toBe('ABC-1')
    expect(numeroProcessoTela(null)).toBe('Sem número')
  })
  it('compara ignorando pontuação; vazio nunca é igual', () => {
    expect(mesmoProcesso('0000123-45.2026.5.12.0001', '00001234520265120001')).toBe(true)
    expect(mesmoProcesso(null, null)).toBe(false)
    expect(mesmoProcesso('', '')).toBe(false)
    expect(digitosCnj('0000123-45')).toBe('000012345')
  })
  it('filtra pelo processo (id ou número) e ordena do mais recente', () => {
    const l = [pub(1, '2026-11-01T10:00:00Z', 'p1', null), pub(2, '2026-11-05T10:00:00Z', 'p9', '0000123-45.2026.5.12.0001'), pub(3, '2026-11-09T10:00:00Z', 'p2', 'x'), pub(4, '2026-11-03T10:00:00Z', 'p1', null)]
    expect(publicacoesDoProcesso(l, 'p1', '00001234520265120001').map((p) => p.id)).toEqual([2, 4, 1])
  })
  it('situação', () => { expect(situacaoProcesso(true)).toBe('Em andamento'); expect(situacaoProcesso(false)).toBe('Encerrado') })
  it('copiar usa a área de transferência', async () => {
    let copiado = ''
    Object.defineProperty(globalThis, 'navigator', { value: { clipboard: { writeText: async (t: string) => { copiado = t } } }, configurable: true })
    expect(await copiarTexto('123')).toBe(true)
    expect(copiado).toBe('123')
  })
})

import { filtrarAndamentos, situacaoCaptura, type AndamentoProcesso } from '../../src/data/processos'

describe('processo na íntegra', () => {
  const and = (id: number, publicacao: boolean, titulo: string, texto: string | null, tarefa = false): AndamentoProcesso =>
    ({ id, quando: '2026-11-30T12:00:00Z', publicacao, titulo, texto, grau: 'G1', fonte: publicacao ? 'DJEN' : 'Tribunal', tarefa: tarefa ? { id: 't', prazo: null, status: 'aberta' } : null })
  const lista = [and(1, true, 'Intimação', 'Manifestar-se sobre o LAUDO pericial'), and(2, false, 'Juntada de perícia', null), and(3, true, 'Sentença', 'Julgo procedente', true)]

  it('filtra por tipo e por tarefa pendente', () => {
    expect(filtrarAndamentos(lista, 'publicacoes', '').map((a) => a.id)).toEqual([1, 3])
    expect(filtrarAndamentos(lista, 'tribunal', '').map((a) => a.id)).toEqual([2])
    expect(filtrarAndamentos(lista, 'semTarefa', '').map((a) => a.id)).toEqual([1])
  })
  it('busca sem acento e sem diferenciar maiúsculas, no título e no texto', () => {
    expect(filtrarAndamentos(lista, 'tudo', 'laudo').map((a) => a.id)).toEqual([1])
    expect(filtrarAndamentos(lista, 'tudo', 'PERÍCIA').map((a) => a.id)).toEqual([1, 2])
    expect(filtrarAndamentos(lista, 'tudo', 'nada disso')).toEqual([])
  })
  it('diz quando a captura falhou, em vez de mostrar zero', () => {
    expect(situacaoCaptura({ djen: 'falhou', em: '2026-11-30T14:07:00Z' }).falhou).toBe(true)
    expect(situacaoCaptura({ djen: 3, em: '2026-11-30T14:07:00Z' }).texto).toMatch(/30\/11 às 11:07/)
    expect(situacaoCaptura({ djen: null, em: null }).falhou).toBe(false)
  })
})
