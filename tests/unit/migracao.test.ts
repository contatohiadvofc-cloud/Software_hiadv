import { describe, expect, test } from 'vitest'
import PizZip from 'pizzip'
import {
  adivinharMapa, csvComProblemas, lerArea, lerBeneficio, lerData, lerResponsavel, modeloCsv, montarItens, prepararItens, type ItemMigracao,
} from '../../src/data/migracao'
import { colunaDaReferencia, lerXlsx } from '../../src/lib/xlsx'
import { decodificarTexto } from '../../src/routes/Migracao'
import { criarApiDemo } from '../../src/data/apiDemo'

const EQUIPE = [{ email: 'ana@silvaprado.exemplo.br', nome: 'Ana Prado' }, { email: 'rafael@silvaprado.exemplo.br', nome: 'Rafael Souza' }]
const CNJ_OK = '50012349120264047203'

describe('colunas', () => {
  test('acha pelo cabeçalho, com acento e nomes do sistema anterior', () => {
    const r = adivinharMapa(['Nº da pasta', 'Segurado', 'CPF', 'Espécie', 'Área', 'Nº do processo', 'Advogado', 'Coluna estranha'], 'casos')
    expect(r.comCabecalho).toBe(true)
    expect(r.mapa).toEqual(['codigo', 'nome', 'cpf', 'beneficio', 'area', 'processo', 'responsavel', null])
  })
  test('sem cabeçalho reconhecido segue a ordem do modelo', () => {
    const r = adivinharMapa(['Maria', '52998224725', '49999990000'], 'clientes')
    expect(r).toEqual({ mapa: ['nome', 'cpf', 'telefone'], comCabecalho: false })
  })
  test('o mesmo campo não é usado duas vezes', () => {
    expect(adivinharMapa(['Nome', 'Cliente'], 'clientes').mapa).toEqual(['nome', null])
  })
  test('itens levam o número da linha na planilha', () => {
    const t = [['Nome', 'CPF'], ['Ana', '1'], ['Bia', '2']]
    expect(montarItens(t, ['nome', 'cpf'], true)).toEqual([{ linha: '2', nome: 'Ana', cpf: '1' }, { linha: '3', nome: 'Bia', cpf: '2' }])
    expect(montarItens(t.slice(1), ['nome', null], false)[0]).toEqual({ linha: '1', nome: 'Ana' })
  })
})

describe('conversões', () => {
  test('datas do Brasil, ISO e número de série do Excel', () => {
    expect(lerData('20/01/2027')).toBe('2027-01-20')
    expect(lerData('5/2/27')).toBe('2027-02-05')
    expect(lerData('2027-01-20')).toBe('2027-01-20')
    expect(lerData('20.01.2027')).toBe('2027-01-20')
    expect(lerData('46407')).toBe('2027-01-20')
    expect(lerData('31/02/2027')).toBeNull()
    expect(lerData('amanhã')).toBeNull()
    expect(lerData('')).toBeNull()
  })
  test('área pelo nome, pela chave ou por sinônimo', () => {
    expect(lerArea('Previdenciário judicial')).toBe('judicial')
    expect(lerArea('INSS')).toBe('administrativo')
    expect(lerArea('Criminal')).toBe('penal')
    expect(lerArea('civel')).toBe('civel')
    expect(lerArea('Tributário')).toBeNull()
  })
  test('benefício pela espécie ou pelo nome', () => {
    expect(lerBeneficio('B94')).toBe('auxilio_acidente')
    expect(lerBeneficio('Auxílio-doença (91)')).toBe('incapacidade_temporaria')
    expect(lerBeneficio('B42')).toBe('aposentadoria_tempo')
    expect(lerBeneficio('Pensão por morte')).toBe('pensao_morte')
    expect(lerBeneficio('Auxílio-reclusão')).toBe('auxilio_reclusao')
    expect(lerBeneficio('Aposentadoria por idade')).toBe('aposentadoria_idade')
    expect(lerBeneficio('Aposentadoria por invalidez')).toBe('incapacidade_permanente')
    expect(lerBeneficio('LOAS deficiente')).toBe('bpc')
    expect(lerBeneficio('Revisão da vida toda')).toBe('outro')
    expect(lerBeneficio('')).toBeNull()
  })
  test('responsável pelo e-mail, nome completo ou primeiro nome único', () => {
    expect(lerResponsavel('ANA@silvaprado.exemplo.br', EQUIPE).email).toBe('ana@silvaprado.exemplo.br')
    expect(lerResponsavel('Rafael', EQUIPE).email).toBe('rafael@silvaprado.exemplo.br')
    expect(lerResponsavel('Dr. Fulano', EQUIPE).erro).toMatch(/não está na equipe/)
    expect(lerResponsavel('', EQUIPE)).toEqual({ email: null, erro: null })
  })
})

describe('conferência no app', () => {
  const it = (o: Record<string, string>): ItemMigracao => ({ linha: '2', ...o })
  test('casos: área, benefício só no previdenciário, CNJ só números', () => {
    const [a, b] = prepararItens('casos', [
      it({ cpf: '529.982.247-25', area: 'Previdenciário judicial', beneficio: 'B94', processo: '5001234-91.2026.4.04.7203', responsavel: 'Ana Prado' }),
      it({ nome: 'Bruno', area: 'Trabalhista', beneficio: 'B94' }),
    ], EQUIPE)
    expect(a).toMatchObject({ cpf: '52998224725', area: 'judicial', produto: 'auxilio_acidente', processo: CNJ_OK, responsavel: 'ana@silvaprado.exemplo.br' })
    expect(a.erro).toBeUndefined()
    expect(b).toMatchObject({ area: 'trabalhista', produto: '' })
  })
  test('casos: aponta o problema de cada linha', () => {
    const r = prepararItens('casos', [
      it({ area: 'Cível' }),
      it({ cpf: '1', area: 'Tributário' }),
      it({ cpf: '1', area: 'Cível', processo: '123' }),
      it({ cpf: '1', area: 'Cível', processo: '50012349220264047203' }),
      it({ cpf: '1', area: 'Cível', responsavel: 'Fulano' }),
    ], EQUIPE)
    expect(r.map((x) => x.erro)).toEqual([
      'Informe o cliente (CPF, código da pasta ou nome).',
      'Área "Tributário" não reconhecida.',
      'Número do processo incompleto (o CNJ tem 20 números).',
      'Número do processo com dígito errado.',
      'Responsável "Fulano" não está na equipe.',
    ])
  })
  test('prazos: datas, interno antes do fatal e processo no lugar do cliente', () => {
    const r = prepararItens('prazos', [
      it({ processo: CNJ_OK, titulo: 'Manifestar sobre o laudo', fatal: '20/01/2027', interno: '16/01/2027' }),
      it({ cpf: '52998224725', titulo: 'Recurso', fatal: '32/01/2027' }),
      it({ cpf: '52998224725', titulo: 'Recurso', fatal: '20/01/2027', interno: '21/01/2027' }),
      it({ cpf: '52998224725', titulo: 'ok', fatal: '20/01/2027' }),
    ], EQUIPE)
    expect(r[0]).toMatchObject({ fatal: '2027-01-20', interno: '2027-01-16' }); expect(r[0].erro).toBeUndefined()
    expect(r[1].erro).toMatch(/não reconhecida/)
    expect(r[2].erro).toBe('O prazo interno fica depois do fatal.')
    expect(r[3].erro).toMatch(/pelo menos 3 letras/)
  })
  test('clientes: as mesmas regras do cadastro', () => {
    const r = prepararItens('clientes', [it({ nome: 'X' }), it({ nome: 'Ana', cpf: '123' }), it({ nome: 'Ana Fictícia' })], [])
    expect(r.map((x) => x.erro)).toEqual(['Nome em branco ou curto demais.', 'CPF inválido.', undefined])
  })
})

describe('arquivos', () => {
  test('modelo com cabeçalho e exemplo, separado por ponto e vírgula', () => {
    const m = modeloCsv('prazos')
    expect(m.startsWith('\uFEFFNúmero do processo;CPF do cliente;')).toBe(true)
    expect(m.split('\r\n')[1]).toContain('20/01/2027')
  })
  test('linhas com problema saem como vieram, mais a coluna Problema', () => {
    const t = [['Nome', 'CPF'], ['Ana', '1'], ['Bia; Souza', '2']]
    const csv = csvComProblemas(t, true, [{ linha: 2, nome: 'Ana', resultado: 'novo', motivo: null }, { linha: 3, nome: 'Bia', resultado: 'erro', motivo: 'CPF inválido.' }])
    expect(csv).toBe('\uFEFFNome;CPF;Problema\r\n"Bia; Souza";2;CPF inválido.\r\n')
  })
  test('CSV em Windows-1252 (Excel brasileiro) mantém os acentos', () => {
    const latin = new Uint8Array([0x4a, 0x6f, 0xe3, 0x6f]) // "João"
    expect(decodificarTexto(latin.buffer)).toBe('João')
    expect(decodificarTexto(new TextEncoder().encode('Ação').buffer as ArrayBuffer)).toBe('Ação')
  })
  test('referência de célula vira coluna', () => {
    expect(colunaDaReferencia('A1')).toBe(0)
    expect(colunaDaReferencia('Z9')).toBe(25)
    expect(colunaDaReferencia('AB12')).toBe(27)
  })
  test('lê a primeira aba do .xlsx: textos compartilhados, inline, números e células puladas', async () => {
    const zip = new PizZip()
    zip.file('xl/workbook.xml', '<workbook xmlns:r="r"><sheets><sheet name="Clientes" sheetId="1" r:id="rId1"/></sheets></workbook>')
    zip.file('xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Type="worksheet" Target="worksheets/aba.xml"/></Relationships>')
    zip.file('xl/sharedStrings.xml', '<sst><si><t>Nome</t></si><si><t>CPF</t></si><si><r><t>Jo</t></r><r><t xml:space="preserve">ão &amp; Cia</t></r></si></sst>')
    zip.file('xl/worksheets/aba.xml', '<worksheet><sheetData>'
      + '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>Prazo</t></is></c></row>'
      + '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="C2"><v>46407</v></c></row>'
      + '<row r="3"/></sheetData></worksheet>')
    const bytes = zip.generate({ type: 'arraybuffer' })
    expect(await lerXlsx(bytes)).toEqual([['Nome', 'CPF', 'Prazo'], ['João & Cia', '', '46407']])
  })
  test('arquivo que não é .xlsx dá mensagem clara', async () => {
    await expect(lerXlsx(new TextEncoder().encode('nao é zip').buffer as ArrayBuffer)).rejects.toThrow(/Não consegui abrir/)
  })
})

describe('demonstração: conferir, gravar e desfazer', () => {
  test('clientes, depois casos e prazos do mesmo cliente', async () => {
    const api = criarApiDemo()
    const cli = prepararItens('clientes', [{ linha: '2', nome: 'Marta Fictícia', cpf: '111.444.777-35' }, { linha: '3', nome: 'Rita Moura', cpf: '529.982.247-25' }], [])
    const sim = await api.migracaoImportar('clientes', cli, true)
    expect(sim).toMatchObject({ simulado: true, novos: 1, existentes: 1, erros: 0, lote: null })
    const g = await api.migracaoImportar('clientes', cli, false)
    expect(g.novos).toBe(1); expect(g.lote).toBeTruthy()
    // gravar de novo não duplica
    expect((await api.migracaoImportar('clientes', cli, true)).existentes).toBe(2)

    const casos = prepararItens('casos', [{ linha: '2', cpf: '11144477735', area: 'Trabalhista', processo: CNJ_OK }], EQUIPE)
    expect((await api.migracaoImportar('casos', casos, false)).novos).toBe(1)
    expect((await api.migracaoImportar('casos', casos, true)).existentes).toBe(1)

    const prazos = prepararItens('prazos', [
      { linha: '2', processo: CNJ_OK, titulo: 'Contestação', fatal: '20/01/2099' },
      { linha: '3', processo: '00000014720264047203', titulo: 'Outro', fatal: '20/01/2099' },
    ], EQUIPE)
    const p = await api.migracaoImportar('prazos', prazos, false)
    expect(p.novos).toBe(1)
    expect(p.linhas[1]).toMatchObject({ resultado: 'erro' })

    const lotes = (await api.migracaoLotes())!
    expect(lotes.map((l) => l.tipo)).toEqual(['prazos', 'casos', 'clientes'])
    await api.migracaoDesfazer(lotes[0].id)
    const depois = (await api.migracaoLotes())!
    expect(depois[0]).toMatchObject({ podeDesfazer: false })
    expect(depois[0].desfeitoEm).toBeTruthy()
    await expect(api.migracaoDesfazer(lotes[0].id)).rejects.toThrow(/já foi desfeita/)
  })
})
