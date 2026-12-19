import { describe, expect, it } from 'vitest'
import {
  CATALOGO_AUTOMACOES, cabeNoPlano, lerGaleria, lerSimulacao, mesmosParametros, normalizarParametros, parametrosIniciais,
  resumoAjustes, simulacaoValida, textoLimite, validarParametros, type Automacao,
} from '../../src/data/automacoes'

const campos = CATALOGO_AUTOMACOES.find((c) => c.modelo === 'prazo_fatal_perto')!.campos
const ctx = { equipe: ['ana@ficticio.dev'], etapas: ['Triagem', 'Concedido'] }
const item = (modelo: string, ativo: boolean): Automacao => ({
  ...CATALOGO_AUTOMACOES.find((c) => c.modelo === modelo)!, ativo, parametros: {}, simuladaEm: null, simuladaParametros: null, simuladaTotal: null,
  ligadaEm: null, ligadaPor: null, rodouEm: null, criouTotal: 0, ultimoErro: null,
})

describe('catálogo de automações prontas', () => {
  it('tem as 10 receitas, sem nome repetido, e todo campo numérico tem padrão dentro do limite', () => {
    expect(CATALOGO_AUTOMACOES).toHaveLength(10)
    expect(new Set(CATALOGO_AUTOMACOES.map((c) => c.modelo)).size).toBe(10)
    for (const c of CATALOGO_AUTOMACOES) for (const f of c.campos) {
      if (f.tipo === 'numero') { expect(Number(f.padrao)).toBeGreaterThanOrEqual(f.min!); expect(Number(f.padrao)).toBeLessThanOrEqual(f.max!) }
    }
  })
  it('é o mesmo catálogo do hiadv72', async () => {
    const { readFileSync } = await import('node:fs')
    const sql = readFileSync('docs/sql/hiadv72-automacoes-prontas.sql', 'utf8')
    for (const c of CATALOGO_AUTOMACOES) {
      expect(sql).toContain(`('${c.modelo}', '${c.nome}', '${c.quando}', '${c.faz}'`)
      if (c.campos.length) expect(sql).toContain(JSON.stringify(c.campos).replace(/"min":(\d+),"max":(\d+),"padrao"/g, '"min":$1,"max":$2,"padrao"'))
    }
  })
  it('nenhuma receita envia mensagem nem muda fase sozinha', () => {
    for (const c of CATALOGO_AUTOMACOES) expect(c.faz).not.toMatch(/\benvia\b|muda a fase|move o caso/i)
  })
})

describe('validação dos ajustes (schema)', () => {
  it('aceita os padrões', () => expect(validarParametros(campos, parametrosIniciais({ campos, parametros: {} }), ctx)).toBeNull())
  it('recusa campo desconhecido, fora do limite, não numérico e pessoa de fora', () => {
    expect(validarParametros(campos, { dias: 2, para: 'gestor', script: 'x' }, ctx)).toMatch(/não existe/)
    expect(validarParametros(campos, { dias: 11 }, ctx)).toBe('Dias úteis antes vai de 1 a 10.')
    expect(validarParametros(campos, { dias: '2a' }, ctx)).toMatch(/número/)
    expect(validarParametros(campos, { dias: '' }, ctx)).toMatch(/número/)
    expect(validarParametros(campos, { para: 'intruso@fora.dev' }, ctx)).toMatch(/Escolha alguém da equipe/)
    expect(validarParametros(campos, { para: 'ANA@ficticio.dev' }, ctx)).toBeNull()
  })
  it('etapa precisa existir nas áreas', () => {
    const c = CATALOGO_AUTOMACOES.find((x) => x.modelo === 'beneficio_concedido')!.campos
    expect(validarParametros(c, { etapa: 'Concedido' }, ctx)).toBeNull()
    expect(validarParametros(c, { etapa: 'Inventada' }, ctx)).toMatch(/não existe nas áreas/)
  })
  it('normaliza números e e-mails', () => {
    expect(normalizarParametros(campos, { dias: '3', para: ' ANA@ficticio.dev ' })).toEqual({ dias: 3, para: 'ana@ficticio.dev' })
  })
})

describe('simulação antes de ligar', () => {
  const agora = Date.parse('2026-12-18T12:00:00Z')
  it('vale por 24 horas e só com os mesmos ajustes, em qualquer ordem', () => {
    const a = { simuladaEm: '2026-12-18T02:00:00Z', simuladaParametros: { para: 'gestor', dias: 2 } }
    expect(simulacaoValida(a, { dias: 2, para: 'gestor' }, agora)).toBe(true)
    expect(simulacaoValida(a, { dias: 3, para: 'gestor' }, agora)).toBe(false)
    expect(simulacaoValida({ ...a, simuladaEm: '2026-12-17T11:00:00Z' }, { dias: 2, para: 'gestor' }, agora)).toBe(false)
    expect(simulacaoValida({ simuladaEm: null, simuladaParametros: null }, {}, agora)).toBe(false)
    expect(mesmosParametros({}, null)).toBe(true)
  })
})

describe('limite por plano', () => {
  it('Júnior para em 3; a que já está ligada pode mudar de ajuste; Sênior sem limite', () => {
    const itens = [item('caso_parado', true), item('caso_novo_conferir', true), item('honorario_vencido', true), item('caso_concluido', false)]
    expect(cabeNoPlano({ limite: 3, itens }, 'caso_concluido')).toBe(false)
    expect(cabeNoPlano({ limite: 3, itens }, 'caso_parado')).toBe(true)
    expect(cabeNoPlano({ limite: 10, itens }, 'caso_concluido')).toBe(true)
    expect(cabeNoPlano({ limite: null, itens }, 'caso_concluido')).toBe(true)
    expect(textoLimite({ limite: 3, itens })).toBe('3 de 3 ligadas no seu plano')
    expect(textoLimite({ limite: null, itens: [item('caso_parado', true)] })).toBe('1 ligada, sem limite no seu plano')
  })
})

describe('leitura do servidor', () => {
  it('lê a galeria e a simulação', () => {
    const g = lerGaleria({ limite: null, gestor: true, etapas: ['Concedido'], equipe: [{ email: 'ana@ficticio.dev', nome: 'Ana' }],
      itens: [{ modelo: 'caso_parado', nome: 'Caso parado', quando: 'Quando', faz: 'faz', grupo: 'casos', campos: campos, ativo: true, parametros: { dias: 2, para: 'ana@ficticio.dev' }, criou_total: 4, simulada_em: '2026-12-18T00:00:00Z' }] })
    expect(g.limite).toBeNull()
    expect(g.itens[0]).toMatchObject({ ativo: true, criouTotal: 4, simuladaEm: '2026-12-18T00:00:00Z', ultimoErro: null })
    expect(resumoAjustes(campos, g.itens[0].parametros, g.equipe)).toBe('Dias úteis antes: 2 · Quem confere: Ana')
    expect(lerGaleria({ limite: 3, itens: [] }).limite).toBe(3)
    const s = lerSimulacao({ total: 3, itens: [{ titulo: 'T', detalhe: 'D', ja: true }], parametros: { dias: 2 } })
    expect(s).toMatchObject({ total: 3, parametros: { dias: 2 } })
    expect(s.itens[0]).toMatchObject({ titulo: 'T', ja: true, prazo: null })
  })
})
