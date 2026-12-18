/** Migração assistida: planilha de clientes, casos e prazos do sistema anterior, conferida antes de gravar (hiadv71). */
import { CATALOGO_AREAS } from './areas'
import { PRODUTOS_PREV, areaPrevidenciaria, soDigitos, validarCliente } from './cadastro'
import { cnjValido } from './processos'
import type { Pessoa } from './tarefas'

export type TipoMigracao = 'clientes' | 'casos' | 'prazos'
export type CampoMigracao = { chave: string; nome: string; obrigatorio?: boolean; nomes: RegExp; exemplo: string }

const PASTA = /^(codigo|cod|pasta|codigo da pasta|n(o|º|°)? ?(da )?pasta|numero da pasta|n(o|º|°)? cliente|codigo do cliente)$/
const CPF = /^(cpf|documento|cpf do cliente|cpf\/cnpj)$/
const NOME = /^(nome( completo)?|cliente|nome do cliente|segurado|autor|parte)$/
const PROCESSO = /^(processo|n(o|º|°)? ?(do )?processo|numero( do processo)?|cnj|numero cnj|autos)$/
const RESP = /^(responsavel|advogado|advogada|responsavel pelo caso|quem)$/

export const CAMPOS: Record<TipoMigracao, CampoMigracao[]> = {
  clientes: [
    { chave: 'nome', nome: 'Nome', obrigatorio: true, nomes: NOME, exemplo: 'Maria Fictícia' },
    { chave: 'cpf', nome: 'CPF', nomes: CPF, exemplo: '529.982.247-25' },
    { chave: 'telefone', nome: 'Telefone', nomes: /^(telefone|celular|whatsapp|whats|fone|contato|tel)$/, exemplo: '(49) 99999-0000' },
    { chave: 'email', nome: 'E-mail', nomes: /^(e-?mail|correio)$/, exemplo: 'maria@exemplo.com.br' },
    { chave: 'codigo', nome: 'Código da pasta', nomes: PASTA, exemplo: '02739' },
  ],
  casos: [
    { chave: 'cpf', nome: 'CPF do cliente', nomes: CPF, exemplo: '529.982.247-25' },
    { chave: 'codigo', nome: 'Código da pasta', nomes: PASTA, exemplo: '02739' },
    { chave: 'nome', nome: 'Nome do cliente', nomes: NOME, exemplo: 'Maria Fictícia' },
    { chave: 'area', nome: 'Área', obrigatorio: true, nomes: /^(area|area do caso|materia|tipo de acao|tipo)$/, exemplo: 'Previdenciário judicial' },
    { chave: 'beneficio', nome: 'Benefício', nomes: /^(beneficio|especie|produto|objeto|pedido)$/, exemplo: 'Auxílio-acidente (B94)' },
    { chave: 'processo', nome: 'Número do processo', nomes: PROCESSO, exemplo: '5001234-91.2026.4.04.7203' },
    { chave: 'responsavel', nome: 'Responsável', nomes: RESP, exemplo: 'E-mail ou nome de quem é da equipe' },
    { chave: 'relato', nome: 'Observação', nomes: /^(relato|observacao|observacoes|obs|resumo|descricao|historico)$/, exemplo: 'Acidente de moto em 2024' },
  ],
  prazos: [
    { chave: 'processo', nome: 'Número do processo', nomes: PROCESSO, exemplo: '5001234-91.2026.4.04.7203' },
    { chave: 'cpf', nome: 'CPF do cliente', nomes: CPF, exemplo: '529.982.247-25' },
    { chave: 'codigo', nome: 'Código da pasta', nomes: PASTA, exemplo: '02739' },
    { chave: 'nome', nome: 'Nome do cliente', nomes: NOME, exemplo: 'Maria Fictícia' },
    { chave: 'titulo', nome: 'O que fazer', obrigatorio: true, nomes: /^(titulo|tarefa|prazo para|providencia|o que fazer|descricao|ato)$/, exemplo: 'Manifestar sobre o laudo' },
    { chave: 'fatal', nome: 'Prazo fatal', obrigatorio: true, nomes: /^(prazo fatal|fatal|data fatal|vencimento|prazo|data( do prazo)?|data limite)$/, exemplo: '20/01/2027' },
    { chave: 'interno', nome: 'Prazo interno', nomes: /^(prazo interno|interno|prazo de seguranca|data interna|fazer ate)$/, exemplo: '16/01/2027' },
    { chave: 'responsavel', nome: 'Responsável', nomes: RESP, exemplo: 'E-mail ou nome de quem é da equipe' },
    { chave: 'detalhe', nome: 'Detalhe', nomes: /^(detalhe|detalhes|observacao|observacoes|obs|anotacao)$/, exemplo: 'Laudo juntado no evento 45' },
  ],
}

export const TITULO_MIGRACAO: Record<TipoMigracao, { um: string; varios: string }> = {
  clientes: { um: 'cliente', varios: 'clientes' },
  casos: { um: 'caso', varios: 'casos' },
  prazos: { um: 'prazo', varios: 'prazos' },
}

export const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[_:]+/g, ' ').replace(/\s+/g, ' ').trim()

/** Coluna → campo (null = ignorar). Acha pelo cabeçalho; sem nenhum título reconhecido, segue a ordem do modelo. */
export function adivinharMapa(cabecalho: string[], tipo: TipoMigracao): { mapa: (string | null)[]; comCabecalho: boolean } {
  const campos = CAMPOS[tipo]
  const usados = new Set<string>()
  const mapa = cabecalho.map((c) => {
    const n = normal(c)
    const campo = campos.find((k) => !usados.has(k.chave) && k.nomes.test(n))
    if (campo) usados.add(campo.chave)
    return campo?.chave ?? null
  })
  // basta reconhecer um título para saber que a primeira linha é o cabeçalho (o resto se escolhe à mão)
  const comCabecalho = usados.size > 0
  if (comCabecalho) return { mapa, comCabecalho }
  return { mapa: cabecalho.map((_, i) => campos[i]?.chave ?? null), comCabecalho: false }
}

export type ItemMigracao = Record<string, string> & { linha: string }

/** Linhas da planilha viram itens com o número da linha na planilha (o cabeçalho é a linha 1). */
export function montarItens(tabela: string[][], mapa: (string | null)[], comCabecalho: boolean): ItemMigracao[] {
  const corpo = comCabecalho ? tabela.slice(1) : tabela
  const base = comCabecalho ? 2 : 1
  return corpo.map((l, i) => {
    const it: ItemMigracao = { linha: String(i + base) }
    mapa.forEach((chave, col) => { if (chave && !it[chave]) it[chave] = (l[col] ?? '').trim() })
    return it
  })
}

/** "20/01/2027", "20/01/27", "2027-01-20", "20.01.2027" ou número de série do Excel viram "2027-01-20". */
export function lerData(s: string | undefined): string | null {
  const t = (s ?? '').trim()
  if (!t) return null
  let a: number, m: number, d: number
  let r: RegExpExecArray | null
  if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(t))) { a = +r[1]; m = +r[2]; d = +r[3] }
  else if ((r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?:\s.*)?$/.exec(t))) { d = +r[1]; m = +r[2]; a = r[3].length === 2 ? 2000 + +r[3] : +r[3] }
  else if (/^\d{4,5}(\.\d+)?$/.test(t)) {
    // série do Excel: 1 = 01/01/1900, com o falso 29/02/1900
    const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(t)) * 86_400_000)
    a = dt.getUTCFullYear(); m = dt.getUTCMonth() + 1; d = dt.getUTCDate()
  } else return null
  const dt = new Date(Date.UTC(a, m - 1, d))
  if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || a < 1990 || a > 2100) return null
  return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

const SINONIMOS_AREA: [RegExp, string][] = [
  [/^(inss|administrativo|previdenciario administrativo|prev adm|requerimento)$/, 'administrativo'],
  [/^(judicial|previdenciario judicial|prev judicial|previdenciario|acidentario)$/, 'judicial'],
  [/^(trabalho|trabalhista|reclamatoria|reclamacao trabalhista)$/, 'trabalhista'],
  [/^(civel|civil|familia|consumidor)$/, 'civel'],
  [/^(bancario|banco|consignado|revisional)$/, 'bancario'],
  [/^(penal|criminal)$/, 'penal'],
  [/^(extrajudicial|cartorio)$/, 'extrajudicial'],
]
/** Nome da área como o escritório escreve vira a chave do HiAdv; não reconhecida: null. */
export function lerArea(s: string | undefined): string | null {
  const n = normal(s ?? '')
  if (!n) return null
  const doCatalogo = CATALOGO_AREAS.find((a) => a.area === n || normal(a.nome) === n)
  if (doCatalogo) return doCatalogo.area
  return SINONIMOS_AREA.find(([re]) => re.test(n))?.[1] ?? null
}

/** Benefício pela espécie (B36, 94...) ou pelo nome; texto não reconhecido vira "outro". */
export function lerBeneficio(s: string | undefined): string | null {
  const n = normal(s ?? '')
  if (!n) return null
  const especie = /\bb? ?(\d{2})\b/.exec(n)?.[1]
  const porEspecie: Record<string, string> = { 36: 'auxilio_acidente', 94: 'auxilio_acidente', 31: 'incapacidade_temporaria', 91: 'incapacidade_temporaria', 32: 'incapacidade_permanente', 92: 'incapacidade_permanente', 87: 'bpc', 88: 'bpc', 41: 'aposentadoria_idade', 42: 'aposentadoria_tempo', 46: 'aposentadoria_especial', 21: 'pensao_morte', 25: 'auxilio_reclusao', 80: 'salario_maternidade' }
  if (especie && porEspecie[especie]) return porEspecie[especie]
  if (/reclusao/.test(n)) return 'auxilio_reclusao'
  if (/maternidade/.test(n)) return 'salario_maternidade'
  if (/pensao/.test(n)) return 'pensao_morte'
  if (/acidente/.test(n)) return 'auxilio_acidente'
  if (/doenca|incapacidade temporaria/.test(n)) return 'incapacidade_temporaria'
  if (/invalidez|incapacidade permanente/.test(n)) return 'incapacidade_permanente'
  if (/bpc|loas|assistencial/.test(n)) return 'bpc'
  if (/aposentadoria especial/.test(n)) return 'aposentadoria_especial'
  if (/tempo de contribuicao|aposentadoria por tempo/.test(n)) return 'aposentadoria_tempo'
  if (/aposentadoria por idade|idade/.test(n)) return 'aposentadoria_idade'
  const exato = PRODUTOS_PREV.find((p) => p.valor === n.replace(/ /g, '_'))
  return exato?.valor ?? 'outro'
}

/** Responsável pelo e-mail ou pelo nome (sem acento, sem diferença de maiúsculas). */
export function lerResponsavel(s: string | undefined, equipe: Pessoa[]): { email: string | null; erro: string | null } {
  const t = (s ?? '').trim()
  if (!t) return { email: null, erro: null }
  const n = normal(t)
  const achado = equipe.find((p) => p.email.toLowerCase() === t.toLowerCase())
    ?? equipe.find((p) => normal(p.nome) === n)
    ?? (equipe.filter((p) => normal(p.nome).split(' ')[0] === n).length === 1 ? equipe.find((p) => normal(p.nome).split(' ')[0] === n) : undefined)
  return achado ? { email: achado.email, erro: null } : { email: null, erro: `Responsável "${t}" não está na equipe.` }
}

const temCliente = (it: ItemMigracao) => !!(soDigitos(it.cpf) || (it.codigo ?? '').trim() || (it.nome ?? '').trim())

/**
 * Confere cada linha antes de mandar ao servidor e devolve o item pronto (com a chave da área, o benefício,
 * o CNJ só com números e as datas em AAAA-MM-DD). A linha com problema leva "erro" e o servidor só a devolve.
 */
export function prepararItens(tipo: TipoMigracao, itens: ItemMigracao[], equipe: Pessoa[]): ItemMigracao[] {
  return itens.map((it0) => {
    const it: ItemMigracao = { ...it0 }
    const erro = (m: string) => ({ ...it, erro: m })
    if (tipo === 'clientes') {
      const e = validarCliente({ nome: it.nome ?? '', cpf: it.cpf, telefone: it.telefone, email: it.email, codigo: it.codigo })
      return e ? erro(e === 'Informe o nome.' ? 'Nome em branco ou curto demais.' : e) : it
    }
    if (!temCliente(it) && !(tipo === 'prazos' && soDigitos(it.processo))) return erro(tipo === 'prazos' ? 'Informe o processo ou o cliente (CPF, código ou nome).' : 'Informe o cliente (CPF, código da pasta ou nome).')
    if (it.cpf && soDigitos(it.cpf)) it.cpf = soDigitos(it.cpf).padStart(11, '0')
    if (it.processo) {
      const d = soDigitos(it.processo)
      if (d && d.length !== 20) return erro('Número do processo incompleto (o CNJ tem 20 números).')
      if (d && !cnjValido(d)) return erro('Número do processo com dígito errado.')
      it.processo = d
    }
    const r = lerResponsavel(it.responsavel, equipe)
    if (r.erro) return erro(r.erro)
    it.responsavel = r.email ?? ''
    if (tipo === 'casos') {
      const area = lerArea(it.area)
      if (!area) return erro(it.area ? `Área "${it.area}" não reconhecida.` : 'Informe a área.')
      it.area = area
      it.produto = areaPrevidenciaria(area) ? (lerBeneficio(it.beneficio) ?? '') : ''
      if ((it.relato ?? '').length > 2000) it.relato = it.relato.slice(0, 2000)
      return it
    }
    if ((it.titulo ?? '').trim().length < 3) return erro('Diga o que fazer (pelo menos 3 letras).')
    if ((it.titulo ?? '').length > 200) it.titulo = it.titulo.slice(0, 200)
    const fatal = lerData(it.fatal)
    if (!fatal) return erro(it.fatal ? `Data "${it.fatal}" não reconhecida (use dia/mês/ano).` : 'Informe o prazo fatal.')
    const interno = it.interno ? lerData(it.interno) : null
    if (it.interno && !interno) return erro(`Prazo interno "${it.interno}" não reconhecido.`)
    if (interno && interno > fatal) return erro('O prazo interno fica depois do fatal.')
    it.fatal = fatal; it.interno = interno ?? ''
    return it
  })
}

export type LinhaMigracao = { linha: number; nome: string; resultado: 'novo' | 'ja' | 'erro'; motivo: string | null }
export type ResultadoMigracao = { simulado: boolean; novos: number; existentes: number; erros: number; linhas: LinhaMigracao[]; lote: string | null }
export type LoteMigracao = { id: string; tipo: TipoMigracao; quem: string; criadoEm: string; criados: number; desfeitoEm: string | null; podeDesfazer: boolean }

/** CSV (com ; e BOM, abre direto no Excel) a partir de linhas de texto. */
export function paraCsvSimples(linhas: string[][]): string {
  const cel = (s: string) => (/[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
  return '\uFEFF' + linhas.map((l) => l.map(cel).join(';')).join('\r\n') + '\r\n'
}

/** Modelo para baixar: cabeçalho com os nomes dos campos e uma linha de exemplo fictícia. */
export function modeloCsv(tipo: TipoMigracao): string {
  const campos = CAMPOS[tipo]
  return paraCsvSimples([campos.map((c) => c.nome), campos.map((c) => c.exemplo)])
}

/** As linhas com problema, como vieram da planilha, com uma coluna "Problema" no fim, para corrigir e importar de novo. */
export function csvComProblemas(tabela: string[][], comCabecalho: boolean, linhas: LinhaMigracao[]): string {
  const erros = linhas.filter((l) => l.resultado === 'erro')
  const cab = comCabecalho ? [...tabela[0], 'Problema'] : [...(tabela[0] ?? []).map((_, i) => `Coluna ${i + 1}`), 'Problema']
  // a linha L da planilha é tabela[L - 1], com ou sem cabeçalho
  return paraCsvSimples([cab, ...erros.map((l) => [...(tabela[l.linha - 1] ?? []), l.motivo ?? ''])])
}
