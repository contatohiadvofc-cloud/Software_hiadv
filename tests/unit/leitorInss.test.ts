import { describe, expect, it } from 'vitest'
import '../../extensao-inss/leitor.js'
import type * as Tipos from './leitorInssTipos'
const { lerTela, lerCodigo } = (globalThis as unknown as { HiAdvLeitor: typeof Tipos }).HiAdvLeitor

const lista = `Meu INSS
Consultar pedidos
Protocolo: 1234567890
Auxílio-Acidente
Situação: Em análise
Protocolo nº 987.654.321-0
Benefício: Aposentadoria por Idade
Concluída`

const detalhe = `Detalhes do requerimento
Protocolo 1234567890
Serviço: Auxílio-Acidente
Situação: Exigência
Comentários
20/11/2026 14:32 - Tarefa encaminhada para avaliação médica.
25/11/2026 09:10 - Apresentar a CAT e o laudo do acidente
no prazo de 30 dias.
28/11/2026 Perícia agendada para 10/12/2026 na APS Joaçaba.`

describe('leitor do INSS (extensão)', () => {
  it('lê a lista: protocolo, serviço e situação', () => {
    const r = lerTela(lista)
    expect(r).toHaveLength(2)
    expect(r[0]).toMatchObject({ protocolo: '1234567890', servico: 'Auxílio-Acidente', situacao: 'Em análise' })
    expect(r[1]).toMatchObject({ protocolo: '9876543210', servico: 'Aposentadoria por Idade', situacao: 'Concluída' })
  })
  it('lê os comentários com data, junta linhas quebradas e classifica', () => {
    const [r] = lerTela(detalhe)
    expect(r.situacao).toBe('Exigência')
    expect(r.eventos).toEqual([
      { tipo: 'comentario', quando: '2026-11-20', texto: 'Tarefa encaminhada para avaliação médica.' },
      { tipo: 'exigencia', quando: '2026-11-25', texto: 'Apresentar a CAT e o laudo do acidente no prazo de 30 dias.' },
      { tipo: 'agendamento', quando: '2026-11-28', texto: 'Perícia agendada para 10/12/2026 na APS Joaçaba.' },
    ])
  })
  it('tela sem requerimento não inventa nada', () => {
    expect(lerTela('Bem-vindo ao Meu INSS. Faça login.')).toEqual([])
    expect(lerTela('')).toEqual([])
  })
  it('código da extensão: aceita só o formato do HiAdv', () => {
    const t = 'a'.repeat(64)
    const ok = 'HIADV1.' + btoa(JSON.stringify({ u: 'https://abc.supabase.co', k: 'sb_publishable_x', t }))
    expect(lerCodigo(ok)).toMatchObject({ t })
    expect(lerCodigo('HIADV1.' + btoa(JSON.stringify({ u: 'https://mal.com', k: 'x', t })))).toBeNull()
    expect(lerCodigo('qualquer')).toBeNull()
  })
})

import { codigoExtensao, lerLinhaInss } from '../../src/data/inss'
describe('linha do tempo do INSS no HiAdv', () => {
  it('descarta o que não reconhece e mantém a ordem', () => {
    const r = lerLinhaInss([{ protocolo: '1', servico: null, situacao: 'Exigência', atualizado: 'x', eventos: [{ tipo: 'exigencia', quando: '2026-11-25', texto: 'Apresentar CAT' }, { tipo: 'hack', texto: 'x' }] }, { nada: 1 }])
    expect(r).toHaveLength(1)
    expect(r[0].eventos.map((e) => e.tipo)).toEqual(['exigencia'])
  })
  it('o código da extensão só aceita token de 64 hex', () => {
    expect(() => codigoExtensao('https://a.supabase.co', 'pk', 'curto')).toThrow()
    expect(codigoExtensao('https://a.supabase.co/', 'pk', 'b'.repeat(64))).toMatch(/^HIADV1\./)
  })
})
