/** Leitura de planilha do Excel (.xlsx) no navegador, sem biblioteca nova: o .xlsx é um ZIP de XML (pizzip já é usado nos .docx). */

const desfazerEntidades = (s: string) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&')

/** Junta os pedaços <t> de um texto (o Excel divide o texto quando há formatação no meio). */
function textoDe(xml: string): string {
  let s = ''
  for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g)) s += m[1] ?? ''
  return desfazerEntidades(s)
}

/** "AB12" vira 27 (coluna, contando de 0). */
export function colunaDaReferencia(ref: string): number {
  const letras = /^[A-Z]+/i.exec(ref)?.[0].toUpperCase() ?? 'A'
  let n = 0
  for (const l of letras) n = n * 26 + (l.charCodeAt(0) - 64)
  return n - 1
}

type Arquivos = { file: (nome: string) => { asText: () => string } | null }

/** Caminho da primeira aba da pasta de trabalho (respeita a ordem das abas, não o nome do arquivo). */
function primeiraAba(zip: Arquivos): string | null {
  const wb = zip.file('xl/workbook.xml')?.asText() ?? ''
  const rid = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(wb)?.[1] ?? /<sheet\b[^>]*\bid="([^"]+)"/.exec(wb)?.[1]
  const rels = zip.file('xl/_rels/workbook.xml.rels')?.asText() ?? ''
  if (rid) {
    for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
      if (!m[0].includes(`Id="${rid}"`)) continue
      const alvo = /Target="([^"]+)"/.exec(m[0])?.[1]
      if (alvo) return alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo.replace(/^\.\//, '')}`
    }
  }
  return zip.file('xl/worksheets/sheet1.xml') ? 'xl/worksheets/sheet1.xml' : null
}

/** Primeira aba do .xlsx como tabela de textos. Números ficam como o Excel guardou (datas viram número de série). */
export async function lerXlsx(bytes: ArrayBuffer, limiteLinhas = 5000): Promise<string[][]> {
  const { default: PizZip } = await import('pizzip')
  let zip: Arquivos
  try { zip = new PizZip(bytes) as unknown as Arquivos } catch { throw new Error('Não consegui abrir este arquivo do Excel.') }
  const compartilhados: string[] = []
  const ss = zip.file('xl/sharedStrings.xml')?.asText() ?? ''
  for (const m of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) compartilhados.push(textoDe(m[1]))
  const caminho = primeiraAba(zip)
  const aba = caminho ? zip.file(caminho)?.asText() : null
  if (!aba) throw new Error('A planilha não tem nenhuma aba com dados.')
  const linhas: string[][] = []
  for (const m of aba.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    if (linhas.length >= limiteLinhas) break
    const linha: string[] = []
    for (const c of (m[1] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1]; const corpo = c[2] ?? ''
      const ref = /\br="([A-Z]+\d+)"/i.exec(attrs)?.[1]
      const col = ref ? colunaDaReferencia(ref) : linha.length
      const tipo = /\bt="([^"]+)"/.exec(attrs)?.[1]
      const v = /<v>([\s\S]*?)<\/v>/.exec(corpo)?.[1]
      let valor = ''
      if (tipo === 's') valor = compartilhados[Number(v)] ?? ''
      else if (tipo === 'inlineStr') valor = textoDe(corpo)
      else if (tipo === 'b') valor = v === '1' ? 'VERDADEIRO' : 'FALSO'
      else if (v !== undefined) valor = desfazerEntidades(v)
      while (linha.length < col) linha.push('')
      linha[col] = valor.trim()
    }
    linhas.push(linha)
  }
  return linhas.filter((l) => l.some((c) => c))
}
