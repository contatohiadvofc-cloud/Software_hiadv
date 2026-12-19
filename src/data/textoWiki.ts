/**
 * Texto das páginas da Wiki: formatação simples, digitada no próprio texto (sem editor especial e sem HTML).
 *   # Título, ## Subtítulo, ### Seção · - item ou * item · 1. item numerado · **negrito** · links http(s) · {{variavel}}
 * Aqui só se lê o texto e se monta a estrutura; quem desenha é TextoWiki.tsx, sempre como texto (nada vira HTML).
 */
export type Trecho = { t: 'texto' | 'negrito' | 'variavel'; v: string } | { t: 'link'; v: string; href: string }
export type BlocoWiki =
  | { t: 'titulo'; nivel: 2 | 3 | 4; trechos: Trecho[] }
  | { t: 'paragrafo'; linhas: Trecho[][] }
  | { t: 'lista'; numerada: boolean; itens: Trecho[][] }

function semNegrito(texto: string): Trecho[] {
  const out: Trecho[] = []
  const re = /\{\{\s*([a-z_]+\.[a-z_]+)\s*\}\}|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/gi
  let i = 0
  for (const m of texto.matchAll(re)) {
    if (m.index! > i) out.push({ t: 'texto', v: texto.slice(i, m.index) })
    if (m[1]) out.push({ t: 'variavel', v: `{{${m[1]}}}` })
    else out.push({ t: 'link', v: m[2]!, href: m[2]! })
    i = m.index! + m[0].length
  }
  if (i < texto.length) out.push({ t: 'texto', v: texto.slice(i) })
  return out
}

/** Uma linha em trechos: **negrito**, links e variáveis. */
export function trechos(linha: string): Trecho[] {
  const out: Trecho[] = []
  const partes = linha.split(/\*\*(.+?)\*\*/g)
  partes.forEach((p, n) => {
    if (!p) return
    if (n % 2 === 1) out.push({ t: 'negrito', v: p })
    else out.push(...semNegrito(p))
  })
  return out
}

export function lerTextoWiki(texto: string): BlocoWiki[] {
  const blocos: BlocoWiki[] = []
  let par: Trecho[][] = []
  let lista: { numerada: boolean; itens: Trecho[][] } | null = null
  const fecharPar = () => { if (par.length) blocos.push({ t: 'paragrafo', linhas: par }); par = [] }
  const fecharLista = () => { if (lista) blocos.push({ t: 'lista', ...lista }); lista = null }
  for (const bruta of texto.replace(/\r\n?/g, '\n').split('\n')) {
    const linha = bruta.trimEnd()
    const titulo = /^(#{1,3})\s+(.+)$/.exec(linha)
    const item = /^\s*[-*•]\s+(.+)$/.exec(linha)
    const num = /^\s*\d{1,3}[.)]\s+(.+)$/.exec(linha)
    if (!linha.trim()) { fecharPar(); fecharLista(); continue }
    if (titulo) { fecharPar(); fecharLista(); blocos.push({ t: 'titulo', nivel: (titulo[1]!.length + 1) as 2 | 3 | 4, trechos: trechos(titulo[2]!) }); continue }
    if (item || num) {
      fecharPar()
      const numerada = !item
      if (lista && lista.numerada !== numerada) fecharLista()
      ;(lista ??= { numerada, itens: [] }).itens.push(trechos((item ?? num)![1]!))
      continue
    }
    fecharLista()
    par.push(trechos(linha.trim()))
  }
  fecharPar(); fecharLista()
  return blocos
}

/** Primeira frase do texto, sem as marcas de formatação (para o resumo na lista). */
export function resumoWiki(texto: string | null, max = 140): string {
  const limpo = (texto ?? '').replace(/^#{1,3}\s+.*$/gm, '').replace(/\*\*/g, '').replace(/^\s*([-*•]|\d{1,3}[.)])\s+/gm, '').replace(/\s+/g, ' ').trim()
  return limpo.length > max ? `${limpo.slice(0, max - 1).trimEnd()}…` : limpo
}
