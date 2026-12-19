import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  ACOES, GATILHOS, acaoVazia, avisosDaRegra, frase, lerExecucoes, lerPainelMotor, paraServidor, podeLigar, regraVazia, validarRegra,
  type PainelMotor, type Regra,
} from '../../src/data/motor'

const painel: PainelMotor = {
  gestor: true,
  regras: [],
  areas: [{ area: 'previdenciario', etapas: ['Novo cliente', 'Ag. docs', 'Fazendo inicial'], campos: [{ chave: 'cid', rotulo: 'CID', tipo: 'texto', opcoes: null }] }],
  equipe: [{ email: 'ana@ficticio.dev', nome: 'Ana' }, { email: 'bia@ficticio.dev', nome: 'Bia' }],
  tipos: [{ id: 't1', nome: 'Petição inicial' }],
  workflows: [{ id: 'w1', nome: 'Perícia' }],
}

const boa = (): Regra => ({
  nome: 'Pedir documentos', area: 'previdenciario',
  gatilho: { tipo: 'caso_etapa', para: 'Ag. docs' },
  condicoes: { modo: 'todas', itens: [{ campo: 'caso.produto', op: 'igual', valor: 'Auxílio-acidente' }] },
  acoes: [
    { tipo: 'criar_tarefa', texto: 'Conferir documentos', dias: 5, para: 'responsavel', prioridade: 'normal' },
    { tipo: 'esperar', dias: 10, reconferir: true },
    { tipo: 'avisar', texto: 'Documentos de {{cliente}} ainda não chegaram', para: 'gestor', dias: 0 },
  ],
})

describe('catálogo do motor', () => {
  it('bate com o catálogo do servidor (hiadv80): mesmos gatilhos, ajustes e ações', () => {
    const sql = readFileSync('docs/sql/hiadv80-motor-automacoes.sql', 'utf8')
    const bloco = sql.slice(sql.indexOf('hiadv80_gatilhos()'), sql.indexOf('}\'::jsonb $$;'))
    for (const g of GATILHOS) {
      const linha = bloco.split('\n').find((l) => l.includes(`"${g.tipo}"`))
      expect(linha, g.tipo).toBeTruthy()
      expect(linha!.includes(`"tempo": ${g.tempo}`) || linha!.includes(`"tempo": ${g.tempo} `), g.tipo).toBe(true)
      for (const a of g.ajustes) expect(linha, `${g.tipo}.${a}`).toContain(`"${a}"`)
    }
    for (const a of ACOES) expect(sql).toContain(`'${a.tipo}'`)
  })
})

describe('validação da regra', () => {
  it('aceita a regra completa', () => { expect(validarRegra(boa(), painel)).toBeNull() })
  it('pede nome, etapa existente, ação e não termina em esperar', () => {
    expect(validarRegra({ ...boa(), nome: 'x' }, painel)).toMatch(/nome/)
    expect(validarRegra({ ...boa(), gatilho: { tipo: 'caso_etapa', para: 'Inventada' } }, painel)).toMatch(/não existe nesta área/)
    expect(validarRegra({ ...boa(), acoes: [] }, painel)).toMatch(/pelo menos uma ação/)
    expect(validarRegra({ ...boa(), acoes: [boa().acoes[0], { tipo: 'esperar', dias: 2 }] }, painel)).toMatch(/última ação/)
  })
  it('rodízio só com gente da equipe e pelo menos 2 pessoas', () => {
    const r = boa()
    r.acoes = [{ tipo: 'trocar_responsavel', para: 'rodizio', rodizio: ['ana@ficticio.dev'] }]
    expect(validarRegra(r, painel)).toMatch(/2 a 20/)
    r.acoes = [{ tipo: 'trocar_responsavel', para: 'rodizio', rodizio: ['ana@ficticio.dev', 'fora@x.dev'] }]
    expect(validarRegra(r, painel)).toMatch(/equipe/)
    r.acoes = [{ tipo: 'trocar_responsavel', para: 'rodizio', rodizio: ['ana@ficticio.dev', 'bia@ficticio.dev'] }]
    expect(validarRegra(r, painel)).toBeNull()
  })
  it('maior e menor pedem número; workflow e etapa precisam existir', () => {
    const r = boa()
    r.condicoes.itens = [{ campo: 'caso.dias_na_etapa', op: 'maior', valor: 'dez' }]
    expect(validarRegra(r, painel)).toMatch(/número/)
    r.condicoes.itens = [{ campo: 'campo.cid', op: 'vazio', valor: null }]
    expect(validarRegra(r, painel)).toBeNull()
    expect(validarRegra({ ...boa(), acoes: [{ tipo: 'aplicar_workflow', sequencia_id: 'nao' }] }, painel)).toMatch(/workflow/)
    expect(validarRegra({ ...boa(), acoes: [{ tipo: 'mover_etapa', etapa: 'Fazendo inicial' }] }, painel)).toBeNull()
  })
  it('a regra vazia ainda não vale (falta nome e texto), e cada ação nova tem os campos certos', () => {
    expect(validarRegra(regraVazia(), painel)).toMatch(/nome/)
    for (const a of ACOES) expect(acaoVazia(a.tipo).tipo).toBe(a.tipo)
  })
})

describe('frase da regra', () => {
  it('lê a regra em português, com condições e ações em ordem', () => {
    expect(frase(boa(), painel)).toBe('Quando o caso entrar em “Ag. docs”, se Benefício ou tipo de ação é “Auxílio-acidente”, então criar a tarefa “Conferir documentos” para o responsável, prazo em 5 dias úteis, depois esperar 10 dias úteis, depois avisar o gestor.')
  })
  it('junta com "ou" quando basta qualquer uma, e nomeia o rodízio', () => {
    const r = boa()
    r.condicoes = { modo: 'qualquer', itens: [{ campo: 'caso.etapa', op: 'igual', valor: 'A' }, { campo: 'campo.cid', op: 'preenchido', valor: null }] }
    r.acoes = [{ tipo: 'trocar_responsavel', para: 'rodizio', rodizio: ['ana@ficticio.dev', 'bia@ficticio.dev'] }]
    expect(frase(r, painel)).toContain('“A” ou CID está preenchido')
    expect(frase(r, painel)).toContain('passar o caso para rodízio entre Ana, Bia')
  })
  it('gatilhos de tempo dizem os dias', () => {
    expect(frase({ ...boa(), gatilho: { tipo: 'caso_parado', dias: 15 }, condicoes: { modo: 'todas', itens: [] } }, painel)).toMatch(/^Quando o caso ficar 15 dias parado/)
    expect(frase({ ...boa(), gatilho: { tipo: 'compromisso_perto', qual: 'audiencia', dias: 1 }, condicoes: { modo: 'todas', itens: [] } }, painel)).toMatch(/1 dia útil para a audiência/)
  })
})

describe('servidor', () => {
  it('manda só os ajustes do gatilho escolhido e tira valor de "vazio"', () => {
    const r = boa()
    r.gatilho = { tipo: 'caso_parado', dias: '7' as unknown as number, para: 'sobrou' }
    r.condicoes.itens = [{ campo: 'campo.cid', op: 'vazio', valor: 'x' }]
    const s = paraServidor(r) as { gatilho: Record<string, unknown>; condicoes: { itens: { valor: unknown }[] } }
    expect(s.gatilho).toEqual({ tipo: 'caso_parado', dias: 7 })
    expect(s.condicoes.itens[0].valor).toBeNull()
  })
  it('lê o painel e as execuções', () => {
    const p = lerPainelMotor({ gestor: true, regras: [{ id: 'r1', nome: 'X', gatilho: { tipo: 'caso_criado' }, acoes: [{ tipo: 'nota', texto: 'oi' }], ativo: true, simulada_ok: true, execucoes_total: 3 }], areas: [], equipe: [], tipos: [], workflows: [] })
    expect(p.regras[0]).toMatchObject({ id: 'r1', ativo: true, simuladaOk: true, execucoesTotal: 3, condicoes: { modo: 'todas', itens: [] } })
    const e = lerExecucoes([{ id: 5, regra_id: 'r1', regra: 'X', situacao: 'esperando', log: [{ em: 'a', texto: 'esperando' }], criado_em: '2026-12-19T00:00:00Z' }])
    expect(e[0]).toMatchObject({ id: 5, situacao: 'esperando', log: [{ texto: 'esperando' }] })
  })
  it('só libera ligar com simulação desta definição nas últimas 24 horas', () => {
    const agora = Date.parse('2026-12-19T12:00:00Z')
    expect(podeLigar({ simuladaEm: '2026-12-19T10:00:00Z', simuladaOk: true }, agora)).toBe(true)
    expect(podeLigar({ simuladaEm: '2026-12-19T10:00:00Z', simuladaOk: false }, agora)).toBe(false)
    expect(podeLigar({ simuladaEm: '2026-12-17T10:00:00Z', simuladaOk: true }, agora)).toBe(false)
  })
  it('avisa do vaivém e de ação de caso em contato do funil', () => {
    expect(avisosDaRegra({ ...boa(), gatilho: { tipo: 'caso_etapa' }, acoes: [{ tipo: 'mover_etapa', etapa: 'Ag. docs' }] })[0]).toMatch(/ir e voltar/)
    expect(avisosDaRegra({ ...boa(), gatilho: { tipo: 'lead_etapa' }, acoes: [{ tipo: 'nota', texto: 'oi' }] })[0]).toMatch(/funil/)
  })
})
