import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { montarPedidoIA } from '../../src/data/iaPrompts'
import {
  ESQUEMA_LAUDO, INSTRUCAO_LAUDO, lerSugestaoLaudo, preparoFeito,
  conferirEspecialidade, diasAteLaudo, especialidadesDoCid, laudosDoMesmoPerito, lerCids, lerPericiaFicha, normalizarCid, notaLaudo,
  resumirPeritos, validarPerito, varasDe, type LinhaPerito, type Perito,
} from '../../src/data/pericias'

const perito = (o: Partial<Perito> = {}): Perito => ({ id: 'pe1', nome: 'Perito Fictício', crm: '1', crmUf: 'SC', rqe: null, especialidades: ['ortopedia'], atuacao: null, observacao: null, ativo: true, pericias: 0, ...o })
const linha = (o: Partial<LinhaPerito> = {}): LinhaPerito => ({ id: 'l', peritoId: 'pe1', vara: 'V1', dataHora: '2026-10-01T12:00:00Z', casoId: null, cliente: 'Maria', cids: [], entregueEm: null, conclusao: null, avaliacao: null, impugnacao: null, ...o })

describe('CIDs', () => {
  it('normaliza e recusa o que não é CID-10', () => {
    expect(normalizarCid(' s82.1 ')).toBe('S82.1')
    expect(normalizarCid('S821')).toBe('S82.1')
    expect(normalizarCid('m75')).toBe('M75')
    expect(normalizarCid('XX')).toBeNull()
    expect(normalizarCid('S8')).toBeNull()
  })
  it('lê vários separados por vírgula, ponto e vírgula ou espaço, sem repetir', () => {
    expect(lerCids('S82.1, m75; G56.0 S82.1')).toEqual({ cids: ['S82.1', 'M75', 'G56.0'], invalidos: [] })
    expect(lerCids('S82.1, joelho')).toEqual({ cids: ['S82.1'], invalidos: ['joelho'] })
    expect(lerCids('  ')).toEqual({ cids: [], invalidos: [] })
  })
})

describe('especialidade x CID', () => {
  it('mapeia capítulos e grupos', () => {
    expect(especialidadesDoCid('S82.1')).toContain('ortopedia')
    expect(especialidadesDoCid('S62.3')).toEqual(['ortopedia', 'cirurgia_mao'])
    expect(especialidadesDoCid('S06.0')).toContain('neurologia')
    expect(especialidadesDoCid('F32.2')).toEqual(['psiquiatria'])
    expect(especialidadesDoCid('G56.0')).toContain('cirurgia_mao')
    expect(especialidadesDoCid('M05')[0]).toBe('reumatologia')
    expect(especialidadesDoCid('H54')).toEqual(['oftalmologia'])
    expect(especialidadesDoCid('H90')).toEqual(['otorrino'])
    expect(especialidadesDoCid('Z00')).toEqual([])
  })
  it('perito do trabalho num caso ortopédico: diferente, com as esperadas', () => {
    const c = conferirEspecialidade(['medicina_trabalho'], ['S82.1', 'M23.2'])
    expect(c.situacao).toBe('diferente')
    if (c.situacao === 'diferente') expect(c.esperadas[0]).toBe('ortopedia')
  })
  it('ortopedista em caso ortopédico: confere', () => {
    expect(conferirEspecialidade(['ortopedia', 'pericia_medica'], ['S82.1'])).toEqual({ situacao: 'bate', comum: ['ortopedia'] })
  })
  it('sem CID, sem especialidade ou CID sem referência: sem dados', () => {
    expect(conferirEspecialidade(['ortopedia'], []).situacao).toBe('sem_dados')
    expect(conferirEspecialidade([], ['S82.1']).situacao).toBe('sem_dados')
    expect(conferirEspecialidade(['ortopedia'], ['Z00']).situacao).toBe('sem_dados')
  })
})

describe('laudo e painel', () => {
  it('nota conta só as perguntas respondidas', () => {
    expect(notaLaudo({ respondeu_quesitos: true, examinou_membro: false })).toEqual({ sim: 1, total: 2 })
    expect(notaLaudo({})).toBeNull()
    expect(notaLaudo(null)).toBeNull()
  })
  it('dias até o laudo', () => {
    expect(diasAteLaudo('2026-10-01T12:00:00Z', '2026-10-21')).toBe(20)
    expect(diasAteLaudo('2026-10-01T12:00:00Z', null)).toBeNull()
    expect(diasAteLaudo('2026-10-01T12:00:00Z', '2026-09-01')).toBeNull()
  })
  it('resume por perito: taxa (parcial conta meio), dias, qualidade e impugnações', () => {
    const ls = [
      linha({ id: 'a', conclusao: 'favoravel', entregueEm: '2026-10-11', avaliacao: { respondeu_quesitos: true, examinou_membro: true }, impugnacao: 'nao_impugnado' }),
      linha({ id: 'b', conclusao: 'parcial', entregueEm: '2026-10-31', avaliacao: { respondeu_quesitos: false, examinou_membro: true }, impugnacao: 'rejeitada' }),
      linha({ id: 'c', conclusao: 'desfavoravel', vara: 'V2', impugnacao: 'acolhida' }),
      linha({ id: 'd' }),
      linha({ id: 'e', peritoId: 'pe2', conclusao: 'favoravel' }),
    ]
    const [r] = resumirPeritos([perito()], ls)
    expect(r).toMatchObject({ pericias: 4, laudos: 3, favoraveis: 1, parciais: 1, desfavoraveis: 1, taxaFavoravel: 50, diasMedios: 20, qualidade: 75, impugnadas: 2, acolhidas: 1 })
    expect(resumirPeritos([perito()], ls, 'V2')[0]).toMatchObject({ pericias: 1, taxaFavoravel: 0 })
    expect(resumirPeritos([perito({ id: 'pe9' })], ls, 'V1')).toEqual([])
    expect(varasDe(ls)).toEqual(['V1', 'V2'])
  })
  it('laudos do mesmo perito: sem a própria perícia, só com laudo, mais recentes primeiro', () => {
    const ls = [linha({ id: 'a', conclusao: 'favoravel', dataHora: '2026-01-01T12:00:00Z' }), linha({ id: 'b', conclusao: 'parcial', dataHora: '2026-05-01T12:00:00Z' }), linha({ id: 'c' }), linha({ id: 'x', conclusao: 'favoravel' })]
    expect(laudosDoMesmoPerito(ls, 'pe1', 'x').map((l) => l.id)).toEqual(['b', 'a'])
    expect(laudosDoMesmoPerito(ls, null, 'x')).toEqual([])
  })
})

describe('cadastro e leitura', () => {
  const base = { nome: 'Perito Fictício', crm: '123', crmUf: 'SC', rqe: '', especialidades: ['ortopedia'], atuacao: '', observacao: '' }
  it('valida o rascunho', () => {
    expect(validarPerito(base)).toBeNull()
    expect(validarPerito({ ...base, nome: 'a' })).toMatch(/nome/)
    expect(validarPerito({ ...base, especialidades: [] })).toMatch(/especialidade/)
    expect(validarPerito({ ...base, crmUf: '' })).toMatch(/UF/)
    expect(validarPerito({ ...base, crm: '', crmUf: '' })).toBeNull()
  })
  it('lê a ficha do servidor ignorando valores estranhos', () => {
    const f = lerPericiaFicha({ id: 'p', tipo: 'medica', data_hora: '2026-10-01T12:00:00Z', area: 'judicial', cids: ['S82.1', 3], preparo: { quesitos: true, lixo: true, cat: 'sim' },
      laudo_conclusao: 'otimo', laudo_avaliacao: { examinou_membro: false, nota: 'x' }, impugnacao_resultado: 'acolhida', tarefas: [{ tipo: 'quesitos', id: 't', prazo: '2026-10-22', status: 'aberta' }, { tipo: 'outra', id: 'u' }] })
    expect(f.cids).toEqual(['S82.1'])
    expect(f.preparo).toEqual({ quesitos: true })
    expect(f.conclusao).toBeNull()
    expect(f.avaliacao).toEqual({ examinou_membro: false, nota: 'x' })
    expect(f.tarefas.map((t) => t.tipo)).toEqual(['quesitos'])
  })
})

describe('preparo marcado sozinho', () => {
  it('lê do servidor só itens conhecidos e conta com o que foi marcado à mão', () => {
    const f = lerPericiaFicha({ id: 'p', preparo: { orientado: true }, preparo_auto: { quesitos: 'Tarefa concluída', exames: 'Raio-X.pdf', lixo: 'x', cat: '  ' } })
    expect(f.preparoAuto).toEqual({ quesitos: 'Tarefa concluída', exames: 'Raio-X.pdf' })
    expect(preparoFeito(f, f.preparo, 'quesitos')).toBe(true)
    expect(preparoFeito(f, f.preparo, 'orientado')).toBe(true)
    expect(preparoFeito(f, f.preparo, 'cat')).toBe(false)
  })
})

describe('leitura do laudo pela IA', () => {
  it('confere a resposta e descarta o que vem fora do formato', () => {
    const s = lerSugestaoLaudo({
      conclusao: 'parcial', resumo: '  Reconhece   redução temporária. ',
      perguntas: { respondeu_quesitos: { resposta: 'sim', motivo: 'Respondeu os 12 quesitos.' }, examinou_membro: { resposta: 'nao', motivo: 'x'.repeat(300) },
        conclusao_coerente: { resposta: 'incerto', motivo: '' }, considerou_exames: { resposta: 'talvez' }, inventada: { resposta: 'sim' } },
    })
    expect(s.conclusao).toBe('parcial')
    expect(s.resumo).toBe('Reconhece redução temporária.')
    expect(s.respostas).toEqual({ respondeu_quesitos: true, examinou_membro: false })
    expect(s.motivos.examinou_membro).toHaveLength(200)
    expect(lerSugestaoLaudo({ conclusao: 'procedente', perguntas: {} }).conclusao).toBeNull()
    expect(() => lerSugestaoLaudo('texto')).toThrow()
  })
  it('pede o PDF ou o texto e recusa PDF grande', () => {
    expect(() => montarPedidoIA({ acao: 'resumo_documento', formato: 'laudo' })).toThrow('Escolha o PDF do laudo ou cole o texto.')
    expect(() => montarPedidoIA({ acao: 'resumo_documento', formato: 'laudo', pdf: { nome: 'l.pdf', base64: 'A'.repeat(15_000_000) } })).toThrow('10 MB')
    const m = montarPedidoIA({ acao: 'resumo_documento', formato: 'laudo', pdf: { nome: 'laudo.pdf', base64: 'JVBERi0=' } }).mensagem
    expect(m).toContain('O LAUDO ESTÁ NO PDF ANEXO "laudo.pdf"')
    expect(m).toContain(INSTRUCAO_LAUDO.split('\n')[0])
  })
  it('servidor usa a mesma instrução e as mesmas perguntas', () => {
    const f = readFileSync('supabase/functions/ia/index.ts', 'utf8')
    for (const linha of INSTRUCAO_LAUDO.split('\n')) expect(f).toContain(JSON.stringify(linha).slice(1, -1).replace(/\\"/g, '"'))
    for (const k of (ESQUEMA_LAUDO.properties.perguntas as { required: string[] }).required) expect(f).toContain(`'${k}'`)
  })
})
