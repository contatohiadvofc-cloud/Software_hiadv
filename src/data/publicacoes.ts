import { diaSP } from './seuDia'

export type Publicacao = {
  id: number
  quando: string // ISO
  publicacao: boolean // true = DJEN; false = andamento do tribunal (DataJud)
  titulo: string
  texto: string | null
  processoId: string
  numeroCnj: string | null
  clienteId: string | null
  cliente: string | null
  tarefa: { id: string; prazo: string | null; feita: boolean } | null
}

export type Oabs = { oabs: string[]; daEquipe: { nome: string; oab: string }[] }

export type Contagem = 'uteis' | 'corridos'
export type Justica = 'federal' | 'estadual' | 'trabalho'
export type PedidoPrazo = { inicio: string; dias: number; contagem: Contagem; justica: Justica; disponibilizacao: boolean }
export type ResultadoPrazo = { publicacao: string; fim: string; coberturaAte: string | null; pulados: { dia: string; nome: string }[] }

/** 0000000-00.0000.0.00.0000 */
export function cnjTela(n: string | null): string {
  const d = (n ?? '').replace(/\D/g, '')
  if (d.length !== 20) return n ?? ''
  return `${d.slice(0, 7)}-${d.slice(7, 9)}.${d.slice(9, 13)}.${d.slice(13, 14)}.${d.slice(14, 16)}.${d.slice(16)}`
}

export const dataTela = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

/** Agrupa por dia (fuso de Brasília), do mais recente ao mais antigo. */
export function porDia(itens: Publicacao[]): { dia: string; itens: Publicacao[] }[] {
  const m = new Map<string, Publicacao[]>()
  for (const p of itens) {
    const d = diaSP(new Date(p.quando))
    m.set(d, [...(m.get(d) ?? []), p])
  }
  return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([dia, itens]) => ({ dia, itens }))
}

/** Prazo sugerido pelo texto da publicação ("prazo de 15 dias"). */
export function prazoNoTexto(texto: string | null): number | null {
  const t = (texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
  const m = t.match(/PRAZO (?:LEGAL )?(?:COMUM )?(?:SUCESSIVO )?(?:DE )?(\d{1,3})\s*(?:\(?[A-Z]+(?: [A-Z]+)?\)?\s*)?DIAS?/)
    ?? t.match(/PRAZO (?:LEGAL )?(?:COMUM )?(?:SUCESSIVO )?(?:DE )?[A-Z]+(?: [A-Z]+)? \((\d{1,3})\)\s*DIAS?/)
    ?? t.match(/\bEM (\d{1,3})\s*(?:\([A-Z ]+\)\s*)?DIAS? (?:UTEIS|CORRIDOS)?/)
  const n = m ? Number(m[1]) : NaN
  return n > 0 && n <= 365 ? n : null
}

/** Junta os dias pulados: dias seguidos de suspensão viram um período; feriado e suspensão no mesmo dia aparecem uma vez. */
export function resumirPulados(p: { dia: string; nome: string }[]): string[] {
  const porDiaUnico = new Map<string, string>()
  for (const x of p) if (!porDiaUnico.has(x.dia) || /suspens/i.test(x.nome)) porDiaUnico.set(x.dia, x.nome)
  const dias = [...porDiaUnico.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  const saida: string[] = []
  let i = 0
  while (i < dias.length) {
    const [dia, nome] = dias[i]
    if (/suspens/i.test(nome)) {
      let j = i
      while (j + 1 < dias.length && /suspens/i.test(dias[j + 1][1]) && diasEntre(dias[j][0], dias[j + 1][0]) <= 4) j++
      saida.push(j > i ? `${dataTela(dia)} a ${dataTela(dias[j][0])}: suspensão de prazos` : `${dataTela(dia)}: ${nome}`)
      i = j + 1
    } else { saida.push(`${dataTela(dia)}: ${nome}`); i++ }
  }
  return saida
}
function diasEntre(a: string, b: string) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5) }

export function validarPrazo(p: PedidoPrazo): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.inicio)) return 'Informe a data.'
  if (!Number.isInteger(p.dias) || p.dias < 1 || p.dias > 365) return 'Informe de 1 a 365 dias.'
  return null
}

/** Normaliza uma OAB digitada ("12345/sc", "OAB/SC 12.345") como o servidor faz. */
export function oabTela(t: string): string | null {
  const s = t.toUpperCase()
  const uf = s.match(/\b(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\b/)?.[1]
  const num = s.replace(/\b[A-Z]{2,}\b/g, '').replace(/\D/g, '').replace(/^0+/, '')
  if (!uf || num.length < 1 || num.length > 7 || s.replace(/\D/g, '').length < 3) return null
  return `OAB/${uf} ${num.length > 3 ? `${num.slice(0, -3)}.${num.slice(-3)}` : num}`
}

// ---------------------------------------------------------------- Leitura do texto da publicação
// O diário entrega o teor com entidades HTML (&oacute;), às vezes com o CSS da página colado no início e sempre
// com o cabeçalho (classe, partes, advogados). Mostrar os primeiros caracteres crus fazia o "resumo" da tela
// falar do cabeçalho, e não do que foi decidido ou pedido. Aqui o texto é limpo e começa no ato.

const ENTIDADES: Record<string, string> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ordm: 'º', ordf: 'ª', deg: '°', sect: '§', ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú',
  agrave: 'à', Agrave: 'À', acirc: 'â', ecirc: 'ê', ocirc: 'ô', Acirc: 'Â', Ecirc: 'Ê', Ocirc: 'Ô', atilde: 'ã', otilde: 'õ', Atilde: 'Ã', Otilde: 'Õ',
  ccedil: 'ç', Ccedil: 'Ç', uuml: 'ü', Uuml: 'Ü',
}
export function decodificarEntidades(t: string): string {
  return t.replace(/&(#\d{1,6}|#x[0-9a-f]{1,6}|[a-z]{2,8});/gi, (m, e: string) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m }
    return ENTIDADES[e] ?? m
  })
}

/** Texto limpo: sem tags, sem CSS colado, entidades decodificadas e espaços normalizados. */
export function limparTextoPublicacao(texto: string | null): string {
  let t = decodificarEntidades(String(texto ?? '').replace(/<[^>]+>/g, ' '))
  t = t.replace(/^\s*(?:[#.]?[\w-]+\s*\{[^}]*\}\s*;?\s*)+/, '') // "body{ … }; #divHeader{ … }" do início
  return t.replace(/\s+/g, ' ').trim()
}

const ATOS = /\b(ATO ORDINAT[ÓO]RIO|DESPACHO\s*\/\s*DECIS[ÃA]O|DESPACHO|DECIS[ÃA]O|SENTEN[ÇC]A|AC[ÓO]RD[ÃA]O|INTIMA[ÇC][ÃA]O|EDITAL|CITA[ÇC][ÃA]O|CERTID[ÃA]O|ATA DE AUDI[ÊE]NCIA)\b/

/** Onde começa o conteúdo (o ato), depois do cabeçalho com classe, partes e advogados. */
export function teorDaPublicacao(texto: string | null): string {
  const t = limparTextoPublicacao(texto)
  const fimCabecalho = Math.max(t.lastIndexOf('ADVOGADO(A)'), t.lastIndexOf('ADVOGADO :'), t.lastIndexOf('Advogado(s):'))
  const depois = fimCabecalho >= 0 ? t.slice(fimCabecalho) : t
  const m = ATOS.exec(depois)
  if (m) return depois.slice(m.index).trim()
  const m2 = ATOS.exec(t)
  return (m2 ? t.slice(m2.index) : t).trim()
}

/** Uma frase do que a publicação pede ou decide (a da intimação, se houver), para a lista e para a tarefa. */
export function resumoDaPublicacao(texto: string | null): string {
  const teor = teorDaPublicacao(texto)
  const corpo = teor.replace(ATOS, '').replace(/^[\s:.-]+/, '')
  const frases = corpo.split(/(?<=[.;])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/)
  const alvo = frases.find((f) => /intimad[oa]s?\b|fica(m)? intimad|manifest|apresent|junt|pagamento|comparec|cumpr|prazo/i.test(f)) ?? frases[0] ?? ''
  const r = alvo.trim()
  return r.length > 260 ? r.slice(0, 257).trimEnd() + '…' : r
}

/** Junta o texto de uma nova intimação ao de uma tarefa de prazo já aberta, sem repetir o mesmo trecho. */
export function juntarDetalhe(atual: string | null, novo: string): string {
  const a = (atual ?? '').trim(); const n = novo.trim()
  if (!n || a.includes(n)) return a
  return (a ? `${a}\n\nOutra intimação com o mesmo prazo:\n${n}` : n).slice(0, 4000)
}

// ---------- Fila de triagem (hiadv76) ----------

export type Decisao = 'cumprir' | 'recorrer' | 'nao_recorrer' | 'ciencia' | 'descartar'
export type DecisaoPublicacao = { id: number; decisao: Decisao; motivo: string | null; porEmail: string; porNome: string; em: string }
export type Situacao = 'triar' | 'decidida'

export const ROTULO_DECISAO: Record<Decisao, string> = {
  cumprir: 'Cumprir', recorrer: 'Recorrer', nao_recorrer: 'Não recorrer', ciencia: 'Apenas ciência', descartar: 'Descartada',
}
/** Cumprir e recorrer viram tarefa com prazo; as outras só ficam registradas. */
export const DECISAO_COM_TAREFA: Decisao[] = ['cumprir', 'recorrer']
export const MOTIVOS_DESCARTE = ['Duplicada', 'Não é processo do escritório', 'Já tratada fora do sistema', 'Só informativa, sem ato'] as const

/** A triar: publicação do DJEN sem decisão e sem tarefa. Andamentos do tribunal não entram na fila. */
export function situacaoDe(p: Publicacao, d: DecisaoPublicacao | undefined): Situacao | null {
  if (!p.publicacao) return null
  return d || p.tarefa ? 'decidida' : 'triar'
}

export function contarATriar(lista: Publicacao[], decisoes: Map<number, DecisaoPublicacao>): number {
  return lista.filter((p) => situacaoDe(p, decisoes.get(p.id)) === 'triar').length
}

/** Próxima publicação a triar depois de `atual` (na ordem da lista), voltando ao começo; null quando acabou. */
export function proximaATriar(lista: Publicacao[], decisoes: Map<number, DecisaoPublicacao>, atual: number | null, pular: Set<number> = new Set()): Publicacao | null {
  const fila = lista.filter((p) => situacaoDe(p, decisoes.get(p.id)) === 'triar' && p.id !== atual && !pular.has(p.id))
  if (!fila.length) return null
  const i = atual == null ? -1 : lista.findIndex((p) => p.id === atual)
  return fila.find((p) => lista.indexOf(p) > i) ?? fila[0]
}

/** Onde está o prazo dentro do texto, para grifar: [início, fim) no próprio texto, ou null. */
export function trechoDoPrazo(texto: string | null): [number, number] | null {
  if (!texto) return null
  // uma letra por letra (sem acento, em maiúscula), para as posições baterem com o texto original
  const t = Array.from(texto).map((c) => (c.normalize('NFD')[0] ?? c).toUpperCase().charAt(0) || c).join('')
  if (t.length !== texto.length) return null
  const m = /PRAZO (?:LEGAL )?(?:COMUM )?(?:SUCESSIVO )?(?:DE )?(?:\d{1,3}\s*(?:\(\s*[A-Z]+(?: [A-Z]+)?\s*\)\s*)?|[A-Z]+(?: [A-Z]+)? \(\d{1,3}\)\s*)DIAS?(?: UTEIS| CORRIDOS)?/.exec(t)
    ?? /\bEM \d{1,3}\s*(?:\([A-Z ]+\)\s*)?DIAS?(?: UTEIS| CORRIDOS)?/.exec(t)
  return m ? [m.index, m.index + m[0].length] : null
}
