// Núcleo dos conectores do HiAdv: código puro (sem Deno, sem Supabase), testado com Vitest em tests/unit/conectores-nucleo.test.ts.
// A edge function (index.ts) só faz a ponte: confere quem pede, busca a credencial no cofre e grava o resultado.
// Regra 3 do projeto: a IA nunca gera código executável; aqui ela só devolve texto, e blocos de código são removidos.

export type Busca = (url: string, init?: RequestInit) => Promise<Response>

/** Publicação/intimação já no formato do HiAdv, pronta para `conector_publicacoes_gravar`. */
export type ItemPublicacao = {
  fonte: FonteIntimacao
  /** `fonte:id` (ou `fonte:h<hash>` quando a origem não tem id): chave da deduplicação. */
  hash: string
  numeroCnj: string | null
  dataHora: string
  tipo: string
  texto: string
  tribunal: string | null
}

export type FonteIntimacao = 'djen' | 'escavador' | 'judit' | 'email' | 'webhook' | 'csv'
export type ProvedorIA = 'openai' | 'openai_compat' | 'anthropic' | 'gemini'
export type ResultadoTeste = { ok: boolean; mensagem: string }

const LIMITE_TEXTO = 6000

// ---------------------------------------------------------------- utilidades

export const digitos = (s: unknown) => String(s ?? '').replace(/\D/g, '')

/** CNJ com 20 dígitos ou null. */
export function cnjOuNulo(s: unknown): string | null {
  const d = digitos(s)
  return d.length === 20 ? d : null
}

/** Todos os números CNJ (com ou sem máscara) achados num texto, sem repetir. */
export function extrairCnjs(texto: string): string[] {
  const achados = String(texto ?? '').match(/\b\d{7}-?\d{2}\.?\d{4}\.?\d\.?\d{2}\.?\d{4}\b/g) ?? []
  return [...new Set(achados.map(digitos).filter((d) => d.length === 20))]
}

const ENTIDADES: Record<string, string> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ordm: 'º', ordf: 'ª', deg: '°', sect: '§', ndash: '–', mdash: '—', hellip: '…',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', agrave: 'à', Agrave: 'À',
  acirc: 'â', ecirc: 'ê', ocirc: 'ô', Acirc: 'Â', Ecirc: 'Ê', Ocirc: 'Ô', atilde: 'ã', otilde: 'õ', Atilde: 'Ã', Otilde: 'Õ', ccedil: 'ç', Ccedil: 'Ç', uuml: 'ü', Uuml: 'Ü',
}

export function semHtml(t: unknown): string {
  return String(t ?? '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d{1,6}|#x[0-9a-f]{1,6}|[a-z]{2,8});/gi, (m, e: string) => {
      if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m }
      return ENTIDADES[e] ?? m
    })
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim()
}

/** FNV-1a 32 bits: só para deduplicar itens sem id; não é segurança. */
export function fnv(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return h.toString(16).padStart(8, '0')
}

function dataIso(v: unknown): string | null {
  const s = String(v ?? '').trim()
  if (!s) return null
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?/)
  const d = br ? new Date(`${br[3]}-${br[2]}-${br[1]}T${br[4] ?? '12'}:${br[5] ?? '00'}:00-03:00`)
    : /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T12:00:00-03:00`) : new Date(s)
  return isNaN(d.getTime()) ? null : d.toISOString()
}

function item(fonte: FonteIntimacao, id: unknown, cnj: unknown, data: unknown, tipo: unknown, texto: unknown, tribunal?: unknown): ItemPublicacao | null {
  const dataHora = dataIso(data)
  const t = semHtml(texto).slice(0, LIMITE_TEXTO)
  if (!dataHora || (!t && !cnjOuNulo(cnj))) return null
  const numeroCnj = cnjOuNulo(cnj) ?? extrairCnjs(t)[0] ?? null
  const idTxt = id == null || id === '' ? null : String(id).slice(0, 120)
  return {
    fonte,
    hash: `${fonte}:${idTxt ?? 'h' + fnv([numeroCnj, dataHora.slice(0, 10), t].join('|'))}`,
    numeroCnj, dataHora,
    tipo: String(tipo ?? '').trim().slice(0, 120) || 'comunicação',
    texto: t,
    tribunal: tribunal ? String(tribunal).slice(0, 30) : null,
  }
}

export function deduplicar(itens: (ItemPublicacao | null)[]): ItemPublicacao[] {
  const m = new Map<string, ItemPublicacao>()
  for (const i of itens) if (i && !m.has(i.hash)) m.set(i.hash, i)
  return [...m.values()]
}

/** OAB "12.345/SC", "SC 12345", "OAB/SC 12.345" → { numero: '12345', uf: 'SC' }. */
export function lerOab(s: string): { numero: string; uf: string } | null {
  const t = String(s ?? '').toUpperCase()
  const uf = t.match(/\b(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\b/)?.[1]
  const numero = digitos(t.replace(/\b[A-Z]{2,}\b/g, '')).replace(/^0+/, '')
  return uf && numero.length >= 3 && numero.length <= 7 ? { numero, uf } : null
}

/**
 * Endereço base informado pelo escritório (IA compatível com OpenAI): só https e nunca rede interna,
 * para a função do servidor não virar ponte para dentro da infraestrutura (SSRF).
 */
export function urlBaseSegura(url: string): string | null {
  let u: URL
  try { u = new URL(String(url ?? '').trim()) } catch { return null }
  if (u.protocol !== 'https:' || u.username || u.password) return null
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (!h.includes('.') || h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.supabase.co') || h.endsWith('.supabase.in')) return null
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
    const [a, b] = h.split('.').map(Number)
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return null
  }
  if (h.includes(':')) return null // IPv6 literal: recusado por simplicidade
  return u.toString().replace(/\/+$/, '')
}

async function comTempo(buscar: Busca, url: string, init: RequestInit = {}, ms = 20000): Promise<Response> {
  const c = new AbortController()
  const t = setTimeout(() => c.abort(), ms)
  try { return await buscar(url, { ...init, signal: c.signal }) } finally { clearTimeout(t) }
}

const ymd = (d: Date) => d.toISOString().slice(0, 10)

// ---------------------------------------------------------------- intimações: normalizadores

/** Item da API pública do DJEN (comunicaapi.pje.jus.br). Nomes conferidos na função Consutar_processos que já roda. */
export function normalizarDjen(p: Record<string, unknown>): ItemPublicacao | null {
  return item('djen', p.id ?? p.hash,
    p.numero_processo ?? p.numeroProcesso ?? p.numeroprocessocommascara,
    p.data_disponibilizacao ?? p.dataDisponibilizacao ?? p.datadisponibilizacao,
    p.tipoDocumento ?? p.tipo_documento ?? p.tipoComunicacao,
    p.texto, p.siglaTribunal ?? p.sigla_tribunal)
}

/** Escavador (API v2): processo do advogado com a última movimentação. Feito pela documentação; não testado com conta real. */
export function normalizarEscavador(p: Record<string, unknown>): ItemPublicacao | null {
  const mov = (p.ultima_movimentacao ?? p.movimentacao ?? p) as Record<string, unknown>
  const fonte = (Array.isArray(p.fontes) ? p.fontes[0] : null) as Record<string, unknown> | null
  return item('escavador', mov.id ?? null, p.numero_cnj ?? p.numero, mov.data ?? p.data_ultima_movimentacao,
    mov.tipo ?? mov.titulo ?? 'movimentação', mov.conteudo ?? mov.texto ?? mov.descricao, fonte?.sigla ?? p.tribunal)
}

/** JUDIT: esquema "communication" (docs.judit.io/en/schemas/communication). Não testado com conta real. */
export function normalizarJudit(p: Record<string, unknown>): ItemPublicacao | null {
  if (p.active === false) return null
  return item('judit', p.communication_id ?? p.hash, p.lawsuit_code, p.date_availability ?? p.date_shipping,
    p.communication_type ?? p.document_type, p.text, p.tribunal_acronym)
}

/**
 * E-mail encaminhado (Legal Mail, push do tribunal, AASP, caixa do escritório): o provedor de entrada
 * (ex.: Cloudflare Email Routing, Postmark, Mailgun) faz POST com assunto e texto. Um item por CNJ achado.
 */
export function normalizarEmail(e: { assunto?: unknown; texto?: unknown; html?: unknown; data?: unknown; id?: unknown }): ItemPublicacao[] {
  const corpo = semHtml(e.texto || e.html || '')
  const assunto = semHtml(e.assunto).slice(0, 120)
  const tudo = `${assunto}\n${corpo}`
  const data = e.data ?? new Date().toISOString()
  const cnjs = extrairCnjs(tudo)
  const base = e.id ? String(e.id) : 'h' + fnv(tudo)
  if (!cnjs.length) return deduplicar([item('email', base, null, data, assunto || 'e-mail', tudo)])
  if (cnjs.length === 1) return deduplicar([item('email', `${base}:${cnjs[0]}`, cnjs[0], data, assunto || 'e-mail', tudo)])
  // E-mail com várias publicações (Advise, Legal Mail, AASP): cada processo fica só com o seu trecho.
  // Antes cada processo recebia o e-mail inteiro, e o resumo de um falava da publicação de outro.
  const trechos = trechosPorProcesso(corpo)
  return deduplicar(cnjs.map((c) => item('email', `${base}:${c}`, c, data, assunto || 'e-mail', trechos.get(c) || tudo)))
}

/** Divide um texto com várias publicações: do primeiro aparecimento de cada processo até o do processo seguinte. */
export function trechosPorProcesso(texto: string): Map<string, string> {
  const re = /\b\d{7}-?\d{2}\.?\d{4}\.?\d\.?\d{2}\.?\d{4}\b/g
  const inicios: { cnj: string; pos: number }[] = []
  for (const m of texto.matchAll(re)) {
    const c = digitos(m[0]); if (c.length !== 20) continue
    if (inicios.length && inicios[inicios.length - 1].cnj === c) continue
    // recua até o começo da linha ("Processo: …", "Diário da Justiça …")
    const linha = texto.lastIndexOf('\n', m.index ?? 0)
    inicios.push({ cnj: c, pos: linha >= 0 ? linha + 1 : (m.index ?? 0) })
  }
  const out = new Map<string, string>()
  inicios.forEach((x, i) => {
    const fim = i + 1 < inicios.length ? inicios[i + 1].pos : texto.length
    const parte = texto.slice(x.pos, fim).trim()
    out.set(x.cnj, out.has(x.cnj) ? `${out.get(x.cnj)}\n${parte}` : parte)
  })
  return out
}

/** Webhook genérico: { itens: [{ id?, numero_processo, data, tipo?, texto, tribunal? }] } ou um item só. */
export function normalizarWebhook(corpo: unknown): ItemPublicacao[] {
  const c = (corpo ?? {}) as Record<string, unknown>
  const lista = Array.isArray(c.itens) ? c.itens : Array.isArray(corpo) ? corpo : [c]
  return deduplicar(lista.slice(0, 500).map((x) => {
    const p = (x ?? {}) as Record<string, unknown>
    return item('webhook', p.id, p.numero_processo ?? p.processo ?? p.cnj, p.data ?? p.data_disponibilizacao, p.tipo, p.texto ?? p.conteudo, p.tribunal)
  }))
}

/** CSV/planilha colada: colunas numero_processo; data; tipo; texto (separador ; , ou tab, aspas aceitas). */
export function lerCsv(texto: string): { itens: ItemPublicacao[]; erros: string[] } {
  const linhas = linhasCsv(String(texto ?? '').replace(/^\uFEFF/, ''))
  if (linhas.length < 2) return { itens: [], erros: ['A planilha precisa do cabeçalho e de ao menos uma linha.'] }
  const n = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z]/g, '')
  const cab = linhas[0].map(n)
  const col = (...nomes: string[]) => cab.findIndex((c) => nomes.includes(c))
  const iProc = col('numeroprocesso', 'processo', 'numero', 'cnj')
  const iData = col('data', 'datadisponibilizacao', 'disponibilizacao', 'datapublicacao')
  const iTipo = col('tipo', 'tipocomunicacao')
  const iTexto = col('texto', 'conteudo', 'teor', 'publicacao')
  if (iData < 0 || (iTexto < 0 && iProc < 0)) return { itens: [], erros: ['Faltam colunas: use numero_processo; data; tipo; texto.'] }
  const erros: string[] = []
  const itens: (ItemPublicacao | null)[] = []
  linhas.slice(1, 2001).forEach((l, k) => {
    if (l.every((x) => !x.trim())) return
    const it = item('csv', null, iProc >= 0 ? l[iProc] : null, l[iData], iTipo >= 0 ? l[iTipo] : 'importação', iTexto >= 0 ? l[iTexto] : '')
    if (!it) erros.push(`Linha ${k + 2}: data ou texto inválido.`)
    itens.push(it)
  })
  return { itens: deduplicar(itens), erros: erros.slice(0, 20) }
}

function linhasCsv(t: string): string[][] {
  const primeira = t.split(/\r?\n/, 1)[0] ?? ''
  const sep = primeira.includes('\t') ? '\t' : (primeira.split(';').length >= primeira.split(',').length ? ';' : ',')
  const linhas: string[][] = []
  let campo = '', linha: string[] = [], aspas = false
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]
    if (aspas) {
      if (ch === '"' && t[i + 1] === '"') { campo += '"'; i++ } else if (ch === '"') aspas = false; else campo += ch
    } else if (ch === '"') aspas = true
    else if (ch === sep) { linha.push(campo); campo = '' }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; linha.push(campo); linhas.push(linha); linha = []; campo = '' }
    else campo += ch
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha) }
  return linhas
}

// ---------------------------------------------------------------- intimações: buscadores

/** DJEN por OAB, janela de dias (API pública do CNJ, sem chave). Até 10 páginas de 100. */
export async function buscarDjen(buscar: Busca, oab: { numero: string; uf: string }, dias = 7, hoje = new Date()): Promise<{ itens: ItemPublicacao[]; falhou: boolean }> {
  const ini = new Date(hoje.getTime() - Math.min(Math.max(dias, 1), 30) * 864e5)
  const brutos: Record<string, unknown>[] = []
  for (let pagina = 1; pagina <= 10; pagina++) {
    const u = new URL('https://comunicaapi.pje.jus.br/api/v1/comunicacao')
    u.searchParams.set('numeroOab', oab.numero); u.searchParams.set('ufOab', oab.uf)
    u.searchParams.set('dataDisponibilizacaoInicio', ymd(ini)); u.searchParams.set('dataDisponibilizacaoFim', ymd(hoje))
    u.searchParams.set('itensPorPagina', '100'); u.searchParams.set('pagina', String(pagina))
    const r = await comTempo(buscar, u.toString(), { headers: { Accept: 'application/json' } }).catch(() => null)
    if (!r || !r.ok) return { itens: deduplicar(brutos.map(normalizarDjen)), falhou: true }
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>
    const lista = (j.items ?? j.itens ?? j.data ?? []) as Record<string, unknown>[]
    if (!Array.isArray(lista) || !lista.length) break
    brutos.push(...lista)
    if (lista.length < 100) break
  }
  return { itens: deduplicar(brutos.map(normalizarDjen)), falhou: false }
}

export async function testarDjen(buscar: Busca, oab: string): Promise<ResultadoTeste> {
  const o = lerOab(oab)
  if (!o) return { ok: false, mensagem: 'OAB não entendida. Use número e estado, por exemplo 12.345/SC.' }
  const r = await buscarDjen(buscar, o, 7)
  return r.falhou ? { ok: false, mensagem: 'A fonte pública do CNJ não respondeu agora. Tente mais tarde.' }
    : { ok: true, mensagem: `DJEN respondeu: ${r.itens.length} publicação(ões) nos últimos 7 dias para ${o.numero}/${o.uf}.` }
}

const ESCAVADOR = 'https://api.escavador.com/api/v2'
const cabEscavador = (token: string) => ({ Authorization: `Bearer ${token}`, 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' })

export async function testarEscavador(buscar: Busca, token: string, oab: string): Promise<ResultadoTeste> {
  const o = lerOab(oab)
  if (!o) return { ok: false, mensagem: 'Informe a OAB acompanhada (ex.: 12.345/SC).' }
  const u = `${ESCAVADOR}/advogado/resumo?oab_estado=${o.uf}&oab_numero=${o.numero}`
  const r = await comTempo(buscar, u, { headers: cabEscavador(token) }).catch(() => null)
  if (!r) return { ok: false, mensagem: 'O Escavador não respondeu.' }
  if (r.status === 401 || r.status === 403) return { ok: false, mensagem: 'O Escavador recusou o token.' }
  if (r.status === 402) return { ok: false, mensagem: 'A conta do Escavador está sem créditos.' }
  return r.ok ? { ok: true, mensagem: 'Token aceito pelo Escavador.' } : { ok: false, mensagem: `O Escavador respondeu ${r.status}.` }
}

export async function buscarEscavador(buscar: Busca, token: string, oab: string, dias = 7, hoje = new Date()): Promise<{ itens: ItemPublicacao[]; falhou: boolean }> {
  const o = lerOab(oab)
  if (!o) return { itens: [], falhou: true }
  const u = new URL(`${ESCAVADOR}/advogado/processos`)
  u.searchParams.set('oab_estado', o.uf); u.searchParams.set('oab_numero', o.numero)
  u.searchParams.set('data_minima', ymd(new Date(hoje.getTime() - dias * 864e5)))
  const r = await comTempo(buscar, u.toString(), { headers: cabEscavador(token) }).catch(() => null)
  if (!r || !r.ok) return { itens: [], falhou: true }
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>
  const lista = (j.items ?? j.data ?? []) as Record<string, unknown>[]
  return { itens: deduplicar((Array.isArray(lista) ? lista : []).map(normalizarEscavador)), falhou: false }
}

const JUDIT_REQ = 'https://requests.production.judit.io'

export async function testarJudit(buscar: Busca, chave: string): Promise<ResultadoTeste> {
  // Listar pedidos não gasta consulta: só confere se a api-key é aceita.
  const r = await comTempo(buscar, `${JUDIT_REQ}/requests?page=1&page_size=1`, { headers: { 'api-key': chave, Accept: 'application/json' } }).catch(() => null)
  if (!r) return { ok: false, mensagem: 'A JUDIT não respondeu.' }
  if (r.status === 401 || r.status === 403) return { ok: false, mensagem: 'A JUDIT recusou a api-key.' }
  return r.ok ? { ok: true, mensagem: 'api-key aceita pela JUDIT.' } : { ok: false, mensagem: `A JUDIT respondeu ${r.status}.` }
}

/**
 * JUDIT é assíncrona: cria o pedido por OAB (POST /requests), espera concluir e lê /responses.
 * As comunicações vêm no formato "communication". Feito pela documentação; não testado com conta real.
 */
export async function buscarJudit(buscar: Busca, chave: string, oab: string, esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms))): Promise<{ itens: ItemPublicacao[]; falhou: boolean }> {
  const o = lerOab(oab)
  if (!o) return { itens: [], falhou: true }
  const cab = { 'api-key': chave, 'Content-Type': 'application/json', Accept: 'application/json' }
  const r = await comTempo(buscar, `${JUDIT_REQ}/requests`, { method: 'POST', headers: cab, body: JSON.stringify({ search: { search_type: 'oab', search_key: `${o.numero}${o.uf}` } }) }).catch(() => null)
  if (!r || !r.ok) return { itens: [], falhou: true }
  const id = String(((await r.json().catch(() => ({}))) as Record<string, unknown>).request_id ?? '')
  if (!id) return { itens: [], falhou: true }
  for (let t = 0; t < 6; t++) {
    const s = await comTempo(buscar, `${JUDIT_REQ}/requests/${encodeURIComponent(id)}`, { headers: cab }).catch(() => null)
    const st = s && s.ok ? String(((await s.json().catch(() => ({}))) as Record<string, unknown>).status ?? '') : ''
    if (st === 'completed') break
    if (st === 'cancelled' || t === 5) return { itens: [], falhou: true }
    await esperar(5000)
  }
  const resp = await comTempo(buscar, `${JUDIT_REQ}/responses?request_id=${encodeURIComponent(id)}&page=1`, { headers: cab }).catch(() => null)
  if (!resp || !resp.ok) return { itens: [], falhou: true }
  const pagina = (((await resp.json().catch(() => ({}))) as Record<string, unknown>).page_data ?? []) as Record<string, unknown>[]
  const comunicacoes: Record<string, unknown>[] = []
  for (const x of Array.isArray(pagina) ? pagina : []) {
    const dados = (x.response_data ?? x) as Record<string, unknown>
    if (Array.isArray(dados.communications)) comunicacoes.push(...(dados.communications as Record<string, unknown>[]))
    else if (dados.communication_id) comunicacoes.push(dados)
  }
  return { itens: deduplicar(comunicacoes.map(normalizarJudit)), falhou: false }
}

// ---------------------------------------------------------------- IA do escritório

export const MODELO_PADRAO: Record<ProvedorIA, string> = {
  openai: 'gpt-4.1-mini', openai_compat: '', anthropic: 'claude-sonnet-5-5', gemini: 'gemini-2.5-flash',
}

export const REGRAS_IA = [
  'Você ajuda um escritório de advocacia brasileiro. Escreva em português do Brasil, linguagem técnica e clara.',
  'Tudo o que você escreve é rascunho para o advogado revisar e decidir. Não prometa resultado, não dê parecer definitivo e não oriente o cliente diretamente.',
  'Use somente os fatos fornecidos. Nunca invente datas, números de processo, CIDs, nomes ou jurisprudência. Onde faltar informação, escreva [completar: o que falta].',
  'Não escreva código de programação, comandos, scripts nem instruções para sistemas. Responda apenas com texto.',
  'Os dados do escritório abaixo são só os que a pessoa que pergunta pode ver. Não peça nem repita CPF, endereço, dados de saúde ou senhas.',
].join('\n')

/** Chaves do contexto que podem ir para a IA (padrão negar: o que não estiver aqui não sai do servidor). */
const CONTEXTO_PERMITIDO: Record<string, readonly string[]> = {
  tarefas: ['titulo', 'prazo', 'tipo', 'status'],
  publicacoes: ['quando', 'tipo', 'processo'],
  resumo: ['tarefas_abertas', 'tarefas_atrasadas', 'publicacoes_7_dias', 'prazos_7_dias'],
}

/** Filtra o contexto vindo do banco: só listas e campos permitidos, textos curtos, no máximo 20 itens por lista. */
export function contextoSeguro(bruto: unknown): Record<string, unknown> {
  const b = (bruto ?? {}) as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const [k, campos] of Object.entries(CONTEXTO_PERMITIDO)) {
    const v = b[k]
    const limpar = (o: Record<string, unknown>) => Object.fromEntries(campos.filter((c) => o[c] != null).map((c) => [c, typeof o[c] === 'number' ? o[c] : String(o[c]).slice(0, 160)]))
    if (Array.isArray(v)) out[k] = v.slice(0, 20).map((x) => limpar((x ?? {}) as Record<string, unknown>))
    else if (v && typeof v === 'object') out[k] = limpar(v as Record<string, unknown>)
  }
  return out
}

export function limparRespostaIA(t: string): string {
  return String(t ?? '').replace(/```[\s\S]*?```/g, '[trecho removido]').replace(/<script[\s\S]*?<\/script>/gi, '[trecho removido]').trim()
}

export type CfgIA = { provedor: ProvedorIA; chave: string; modelo?: string | null; baseUrl?: string | null }

/** Monta a chamada HTTP de cada provedor. Lança erro se a configuração não for segura/válida. */
export function chamadaIA(cfg: CfgIA, sistema: string, mensagem: string, maxTokens = 2000): { url: string; init: RequestInit } {
  const modelo = (cfg.modelo || MODELO_PADRAO[cfg.provedor] || '').trim()
  if (!modelo) throw new Error('Informe o modelo da IA.')
  const json = { 'Content-Type': 'application/json' }
  if (cfg.provedor === 'anthropic') {
    return { url: 'https://api.anthropic.com/v1/messages', init: { method: 'POST', headers: { ...json, 'x-api-key': cfg.chave, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: modelo, max_tokens: maxTokens, system: sistema, messages: [{ role: 'user', content: mensagem }] }) } }
  }
  if (cfg.provedor === 'gemini') {
    return { url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`, init: { method: 'POST', headers: { ...json, 'x-goog-api-key': cfg.chave }, body: JSON.stringify({ systemInstruction: { parts: [{ text: sistema }] }, contents: [{ role: 'user', parts: [{ text: mensagem }] }], generationConfig: { maxOutputTokens: maxTokens } }) } }
  }
  const base = cfg.provedor === 'openai' ? 'https://api.openai.com/v1' : urlBaseSegura(cfg.baseUrl ?? '')
  if (!base) throw new Error('Endereço da IA inválido: use https e um domínio público.')
  return { url: `${base}/chat/completions`, init: { method: 'POST', headers: { ...json, Authorization: `Bearer ${cfg.chave}` }, body: JSON.stringify({ model: modelo, max_tokens: maxTokens, messages: [{ role: 'system', content: sistema }, { role: 'user', content: mensagem }] }) } }
}

export function textoDaIA(provedor: ProvedorIA, d: unknown): { texto: string; entrada: number; saida: number } {
  const j = (d ?? {}) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any -- formatos de 3 provedores
  let texto = ''
  let entrada = 0, saida = 0
  if (provedor === 'anthropic') {
    texto = (j.content ?? []).filter((c: { type: string }) => c.type === 'text').map((c: { text: string }) => c.text).join('\n')
    entrada = j.usage?.input_tokens ?? 0; saida = j.usage?.output_tokens ?? 0
  } else if (provedor === 'gemini') {
    texto = (j.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('')
    entrada = j.usageMetadata?.promptTokenCount ?? 0; saida = j.usageMetadata?.candidatesTokenCount ?? 0
  } else {
    texto = j.choices?.[0]?.message?.content ?? ''
    entrada = j.usage?.prompt_tokens ?? 0; saida = j.usage?.completion_tokens ?? 0
  }
  return { texto: limparRespostaIA(texto), entrada, saida }
}

/** Teste sem gastar tokens: lista os modelos do provedor com a chave do escritório. */
export async function testarIA(buscar: Busca, cfg: CfgIA): Promise<ResultadoTeste> {
  let url: string, headers: Record<string, string>
  if (cfg.provedor === 'anthropic') { url = 'https://api.anthropic.com/v1/models?limit=1'; headers = { 'x-api-key': cfg.chave, 'anthropic-version': '2023-06-01' } }
  else if (cfg.provedor === 'gemini') { url = 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1'; headers = { 'x-goog-api-key': cfg.chave } }
  else {
    const base = cfg.provedor === 'openai' ? 'https://api.openai.com/v1' : urlBaseSegura(cfg.baseUrl ?? '')
    if (!base) return { ok: false, mensagem: 'Endereço da IA inválido: use https e um domínio público.' }
    url = `${base}/models`; headers = { Authorization: `Bearer ${cfg.chave}` }
  }
  const r = await comTempo(buscar, url, { headers }).catch(() => null)
  if (!r) return { ok: false, mensagem: 'O provedor de IA não respondeu.' }
  if (r.status === 401 || r.status === 403) return { ok: false, mensagem: 'A chave foi recusada pelo provedor.' }
  if (r.status === 429) return { ok: false, mensagem: 'A conta atingiu o limite de uso do provedor.' }
  return r.ok ? { ok: true, mensagem: 'Chave aceita pelo provedor.' } : { ok: false, mensagem: `O provedor respondeu ${r.status}.` }
}

export function mensagemConversa(pergunta: string, contexto: Record<string, unknown>): string {
  const p = String(pergunta ?? '').trim().slice(0, 4000)
  if (!p) throw new Error('Escreva a pergunta.')
  return `DADOS DO ESCRITÓRIO VISÍVEIS PARA QUEM PERGUNTA (JSON):\n${JSON.stringify(contexto)}\n\nPERGUNTA:\n${p}`
}

// ---------------------------------------------------------------- WhatsApp (Cloud API da Meta)

/** Mensagem recebida no número do escritório, pronta para `conector_whatsapp_receber`. */
export type MensagemWhatsapp = { id: string; telefone: string; nome: string | null; tipo: string; texto: string | null; quando: string | null }

const ROTULO_MIDIA: Record<string, string> = { image: '[foto]', audio: '[áudio]', video: '[vídeo]', document: '[documento]', sticker: '[figurinha]', location: '[localização]', contacts: '[contato]' }

/** Lê o corpo do webhook "messages" da Meta. Ignora status de entrega e o que não for mensagem recebida. */
export function normalizarWhatsapp(corpo: unknown): MensagemWhatsapp[] {
  const out: MensagemWhatsapp[] = []
  const c = corpo as { object?: string; entry?: Array<{ changes?: Array<{ field?: string; value?: Record<string, unknown> }> }> } | null
  if (!c || c.object !== 'whatsapp_business_account' || !Array.isArray(c.entry)) return out
  for (const e of c.entry) for (const ch of e.changes ?? []) {
    if (ch.field !== 'messages' || !ch.value) continue
    const contatos = (ch.value.contacts as Array<{ wa_id?: string; profile?: { name?: string } }>) ?? []
    for (const m of (ch.value.messages as Array<Record<string, unknown>>) ?? []) {
      const tel = digitos(m.from)
      const id = String(m.id ?? '')
      if (!/^\d{10,15}$/.test(tel) || !id || id.length > 200) continue
      const tipo = String(m.type ?? 'text')
      let texto: string | null = null
      if (tipo === 'text') texto = String((m.text as { body?: string })?.body ?? '')
      else if (tipo === 'button') texto = String((m.button as { text?: string })?.text ?? '')
      else if (tipo === 'interactive') {
        const it = m.interactive as { button_reply?: { title?: string }; list_reply?: { title?: string } } | undefined
        texto = it?.button_reply?.title ?? it?.list_reply?.title ?? null
      } else {
        const legenda = (m[tipo] as { caption?: string } | undefined)?.caption
        texto = [ROTULO_MIDIA[tipo] ?? `[${tipo}]`, legenda].filter(Boolean).join(' ')
      }
      const nome = contatos.find((x) => digitos(x.wa_id) === tel)?.profile?.name ?? null
      out.push({ id, telefone: tel, nome: nome ? nome.slice(0, 120) : null, tipo: tipo === 'text' ? 'texto' : tipo.slice(0, 20), texto: texto ? texto.slice(0, 4000) : null,
        quando: /^\d{9,11}$/.test(String(m.timestamp ?? '')) ? String(m.timestamp) : null })
    }
  }
  return out.slice(0, 50)
}

/** Confere o cabeçalho X-Hub-Signature-256 (HMAC-SHA256 do corpo com o App Secret), em tempo constante. */
export async function assinaturaMetaValida(appSecret: string, corpo: string, cabecalho: string | null): Promise<boolean> {
  if (!appSecret || !cabecalho?.startsWith('sha256=')) return false
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(appSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(corpo)))
  const esperado = [...sig].map((x) => x.toString(16).padStart(2, '0')).join('')
  const recebido = cabecalho.slice(7).toLowerCase()
  if (recebido.length !== esperado.length) return false
  let dif = 0
  for (let i = 0; i < esperado.length; i++) dif |= esperado.charCodeAt(i) ^ recebido.charCodeAt(i)
  return dif === 0
}

// ---------------------------------------------------------------- Captação (site, formulário do anúncio, Make/Zapier)

export type ContatoCaptado = { nome: string; telefone: string; origem: string; campanha: string | null; assunto: string | null }

const ORIGENS_CAPTACAO: Record<string, string> = {
  site: 'Site', website: 'Site', formulario: 'Site', form: 'Site', landing: 'Site',
  facebook: 'Facebook', fb: 'Facebook', instagram: 'Instagram', ig: 'Instagram', meta: 'Anúncio Meta', meta_ads: 'Anúncio Meta', lead_ads: 'Anúncio Meta',
  google: 'Google', google_ads: 'Google', tiktok: 'TikTok', indicacao: 'Indicação', whatsapp: 'WhatsApp',
}

/** Aceita JSON simples ({nome, telefone, origem, campanha, mensagem}), nomes em inglês e o field_data do Lead Ads da Meta. */
export function normalizarCaptacao(corpo: unknown): ContatoCaptado | null {
  if (!corpo || typeof corpo !== 'object') return null
  const c = corpo as Record<string, unknown>
  const campos: Record<string, string> = {}
  for (const [k, v] of Object.entries(c)) if (typeof v === 'string' || typeof v === 'number') campos[k.toLowerCase()] = String(v)
  if (Array.isArray(c.field_data)) for (const f of c.field_data as Array<{ name?: string; values?: unknown[] }>) {
    if (f?.name && Array.isArray(f.values) && f.values.length) campos[String(f.name).toLowerCase()] = String(f.values[0])
  }
  const pega = (...ks: string[]) => ks.map((k) => campos[k]).find((v) => v && v.trim())?.trim() ?? ''
  const nome = pega('nome', 'name', 'full_name', 'nome_completo').slice(0, 120)
  let tel = digitos(pega('telefone', 'phone', 'phone_number', 'whatsapp', 'celular'))
  tel = tel.replace(/^55(?=\d{10,11}$)/, '')
  if (nome.length < 2 || !/^\d{10,11}$/.test(tel)) return null
  const bruta = pega('origem', 'source', 'utm_source', 'platform', 'canal').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, '_')
  const origem = ORIGENS_CAPTACAO[bruta] ?? (c.field_data ? 'Anúncio Meta' : bruta ? bruta.slice(0, 40) : 'Site')
  const campanha = pega('campanha', 'utm_campaign', 'campaign_name', 'campaign', 'ad_name').slice(0, 120) || null
  const assunto = pega('mensagem', 'assunto', 'message', 'descricao', 'comentario').slice(0, 2000) || null
  return { nome, telefone: tel, origem, campanha, assunto }
}

// ---------------------------------------------------------------- Envio pelo WhatsApp e chatbot de primeiro atendimento

/** Chamada da Cloud API para enviar texto (só dentro das 24 horas da última mensagem do contato). */
export function envioWhatsapp(phoneNumberId: string, token: string, para: string, texto: string): { url: string; init: RequestInit } {
  if (!/^\d{6,20}$/.test(phoneNumberId)) throw new Error('ID do número inválido.')
  if (!token) throw new Error('Cadastre o token de acesso do WhatsApp em Integrações.')
  const tel = digitos(para)
  if (!/^\d{12,15}$/.test(tel)) throw new Error('Telefone inválido.')
  const corpo = texto.trim().slice(0, 4000)
  if (!corpo) throw new Error('Escreva a mensagem.')
  return {
    url: `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
    init: { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: tel, type: 'text', text: { preview_url: false, body: corpo } }) },
  }
}
export function idEnviado(d: unknown): string | null {
  const id = (d as { messages?: Array<{ id?: string }> } | null)?.messages?.[0]?.id
  return typeof id === 'string' && id.length <= 200 ? id : null
}

// Mesmo roteiro e mesmas frases de src/data/chatbot.ts (o editor confere o roteiro; aqui ele só é executado).
export const CHATBOT_ABERTURA = 'Este é o atendimento automático do escritório. Um advogado vai analisar o seu caso pessoalmente.'
export const CHATBOT_FINAL = 'Obrigado! Um advogado da equipe vai analisar as informações e falar com você. Não é possível dizer agora se há direito ao benefício nem valores.'
export const CHATBOT_REPASSE = 'Vou passar a sua conversa para a equipe do escritório, que continua daqui.'
type PassoBot = { id: string; pergunta: string; tipo: 'texto' | 'opcoes' | 'fim'; campo: 'nome' | 'assunto' | 'area' | 'nenhum'; opcoes?: { rotulo: string; proximo: string }[]; proximo?: string }
export type RoteiroBot = { versao: 1; inicio: string; passos: PassoBot[] }
export type EstadoBot = { passo: string | null; respostas: Record<string, string>; tentativas: number }
export type SaidaBot = { enviar: string[]; estado: EstadoBot; terminou: boolean; resumo: string }

function perguntaBot(p: PassoBot): string {
  return p.tipo === 'opcoes' ? `${p.pergunta}\n${(p.opcoes ?? []).map((o, i) => `${i + 1}. ${o.rotulo}`).join('\n')}\nResponda com o número.` : p.pergunta
}
function resumoBot(r: Record<string, string>): string {
  return [r.nome && `Nome: ${r.nome}`, r.area && `Assunto: ${r.area}`, r.assunto && `Relato: ${r.assunto}`].filter(Boolean).join('\n') || 'Sem respostas.'
}

/** Um passo do chatbot: recebe a mensagem do contato (null no início) e devolve o que enviar e o novo estado. */
export function passoChatbot(rot: RoteiroBot, estado: EstadoBot, entrada: string | null): SaidaBot {
  const mapa = new Map((rot?.passos ?? []).map((p) => [p.id, p]))
  const respostas = { ...(estado.respostas ?? {}) }
  const enviar: string[] = []
  const chegar = (p: PassoBot | undefined, tentativas: number): SaidaBot => {
    if (!p) { enviar.push(CHATBOT_REPASSE); return { enviar, estado: { passo: null, respostas, tentativas }, terminou: true, resumo: resumoBot(respostas) } }
    enviar.push(perguntaBot(p))
    if (p.tipo === 'fim') { enviar.push(CHATBOT_FINAL); return { enviar, estado: { passo: p.id, respostas, tentativas: 0 }, terminou: true, resumo: resumoBot(respostas) } }
    return { enviar, estado: { passo: p.id, respostas, tentativas }, terminou: false, resumo: '' }
  }
  if (!estado.passo) { enviar.push(CHATBOT_ABERTURA); return chegar(mapa.get(rot.inicio), 0) }
  const atual = mapa.get(estado.passo)
  if (!atual || atual.tipo === 'fim') return { enviar, estado, terminou: true, resumo: resumoBot(respostas) }
  const e = (entrada ?? '').trim().slice(0, 1000)
  if (atual.tipo === 'texto') {
    if (!e) return chegar(atual, estado.tentativas)
    if (atual.campo !== 'nenhum') respostas[atual.campo] = e
    return chegar(mapa.get(atual.proximo ?? ''), 0)
  }
  const ops = atual.opcoes ?? []
  const n = Number(e)
  const escolha = Number.isInteger(n) && n >= 1 && n <= ops.length ? ops[n - 1] : ops.find((o) => o.rotulo.toLowerCase() === e.toLowerCase())
  if (!escolha) {
    const tentativas = (estado.tentativas ?? 0) + 1
    if (tentativas >= 3) { enviar.push(CHATBOT_REPASSE); return { enviar, estado: { passo: atual.id, respostas, tentativas }, terminou: true, resumo: resumoBot(respostas) } }
    enviar.push('Não entendi. Responda com o número de uma das opções.')
    return chegar(atual, tentativas)
  }
  if (atual.campo !== 'nenhum') respostas[atual.campo] = escolha.rotulo
  return chegar(mapa.get(escolha.proximo), 0)
}

// ---------------------------------------------------------------- Redatora (rascunho de peça) e envio para protocolo

export const REGRAS_REDATORA = [
  REGRAS_IA,
  'Tarefa: redigir o RASCUNHO de uma peça jurídica preenchendo o MODELO do escritório com os DADOS do caso.',
  'Mantenha a estrutura, os títulos e o estilo do modelo. Não acrescente seções que o modelo não tem, salvo a fundamentação pedida por ele.',
  'Use como fundamento SOMENTE as teses, jurisprudências e referências da lista do escritório. Cite-as como estão; não crie números de processo, ementas ou datas.',
  'Se faltar um dado, ou se nenhuma tese da lista servir, escreva [completar: o que falta] no lugar. Nunca invente.',
  'Entregue apenas o texto da peça, sem comentários antes ou depois.',
].join('\n')

type CtxRedatora = {
  modelo?: { titulo?: string; conteudo?: string } | null
  teses?: Array<{ tipo?: string; titulo?: string; conteudo?: string; link?: string | null }>
  escritorio_dados?: unknown; cliente?: unknown; caso_dados?: unknown; processo?: unknown; documentos?: unknown
}

/** Mensagem para a IA: modelo + dados do caso + teses do escritório (tudo vem só do escritório do caso). */
export function mensagemRedatora(c: CtxRedatora): string {
  const modelo = String(c.modelo?.conteudo ?? '').trim()
  if (modelo.length < 20) throw new Error('O modelo de peça está vazio.')
  const teses = (c.teses ?? []).slice(0, 12).map((t, i) => `${i + 1}. [${t.tipo ?? 'tese'}] ${t.titulo ?? ''}\n${String(t.conteudo ?? '').slice(0, 3000)}${t.link ? `\nFonte: ${t.link}` : ''}`).join('\n\n')
  const dados = JSON.stringify({ escritorio: c.escritorio_dados, cliente: c.cliente, caso: c.caso_dados, processo: c.processo, documentos_juntados: c.documentos })
  return `MODELO DO ESCRITÓRIO (${c.modelo?.titulo ?? 'peça'}):\n${modelo.slice(0, 30000)}\n\nDADOS DO CASO (JSON):\n${dados.slice(0, 20000)}\n\nTESES E REFERÊNCIAS DO ESCRITÓRIO:\n${teses || '(nenhuma cadastrada: marque a fundamentação com [completar: tese])'}`
}

/** HMAC-SHA256 do corpo, em hex, para o cabeçalho X-HiAdv-Assinatura (o receptor confere com a mesma chave). */
export async function assinarCorpo(chave: string, corpo: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(chave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(corpo)))
  return [...sig].map((x) => x.toString(16).padStart(2, '0')).join('')
}

/** Lê o número de protocolo devolvido pela automação (aceita {protocolo}, {numero} ou {numero_protocolo}). */
export function numeroProtocolo(d: unknown): string | null {
  const o = (d ?? {}) as Record<string, unknown>
  const v = o.protocolo ?? o.numero ?? o.numero_protocolo
  const s = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''
  return /^[0-9A-Za-z./ -]{4,60}$/.test(s) ? s : null
}

// ---------------------------------------------------------------- Juntada e preferências do protocolo

/**
 * Ordem padrão de juntada (regra do escritório): a peça vai primeiro (é o texto), depois procuração, declaração de pobreza,
 * documentos pessoais, processo administrativo, documentos do INSS, os demais e, por último, a memória de cálculo.
 */
const ORDEM_JUNTADA: Array<[number, RegExp]> = [
  [1, /procura[cç][aã]o/],
  [2, /pobreza|hipossufici|gratuidade/],
  [3, /\b(rg|cnh|cpf|identidade|certid[aã]o|comprovante de (resid|endere)|titulo de eleitor|ctps)\b/],
  [4, /processo administrativo|\bpa\b|indeferiment|requerimento|carta de (decis|concess)/],
  [5, /\b(cnis|rais|caged|hiscre|ppp|ltcat)\b|hist[oó]rico de cr[eé]ditos|extrato previdenci/],
  [7, /c[aá]lculo|planilha/],
]
export function ordemJuntada(nome: string): number {
  const n = String(nome ?? '').toLowerCase().normalize('NFC').replace(/[_\-.]+/g, ' ')
  for (const [ordem, re] of ORDEM_JUNTADA) if (re.test(n)) return ordem
  return 6
}
export function ordenarJuntada<T extends { nome: string }>(docs: T[]): T[] {
  return docs.map((d, i) => ({ d, i, o: ordemJuntada(d.nome) })).sort((a, b) => a.o - b.o || a.i - b.i).map((x) => x.d)
}

/** Escolhas fixas do escritório no protocolo (padrão: dispensa conciliação, Juízo 100% Digital, sem tramitação ágil). */
export function preferenciasProtocolo(cfg: Record<string, string>): { audiencia_conciliacao: boolean; juizo_100_digital: boolean; tramitacao_agil: boolean } {
  const sim = (v: string | undefined, padrao: boolean) => v == null || v === '' ? padrao : /^(sim|s|true|1)$/i.test(v.trim())
  return { audiencia_conciliacao: sim(cfg.conciliacao, false), juizo_100_digital: sim(cfg.juizo_digital, true), tramitacao_agil: sim(cfg.tramitacao_agil, false) }
}

// ---------------------------------------------------------------- Asaas do escritório (boleto + Pix das parcelas de honorários)
// Mesmos endereços e leitura de resposta da cobrança do HiAdv (supabase/functions/cobranca/nucleo.ts). Ficam repetidos aqui
// porque cada função é publicada sozinha.
export const baseAsaas = (ambiente: string | null | undefined) => ambiente === 'producao' ? 'https://api.asaas.com/v3' : 'https://api-sandbox.asaas.com/v3'

export function lerPagamento(d: unknown): { asaas_id: string; link_fatura: string | null; link_boleto: string | null } | null {
  const o = (d ?? {}) as Record<string, unknown>
  const id = typeof o.id === 'string' && /^pay_[A-Za-z0-9]{6,60}$/.test(o.id) ? o.id : null
  if (!id) return null
  const url = (v: unknown) => typeof v === 'string' && /^https:\/\//.test(v) ? v : null
  return { asaas_id: id, link_fatura: url(o.invoiceUrl), link_boleto: url(o.bankSlipUrl) }
}

export type PagadorEscritorio = { id: string; nome: string; documento: string; email?: string | null; telefone?: string | null; asaas_cliente?: string | null }
export type ParcelaAsaas = { cobranca: string; valor: number; vencimento: string; titulo: string; escritorio_nome: string }

export const EVENTOS_ASAAS_ESCRITORIO = new Set(['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED_IN_CASH', 'PAYMENT_OVERDUE', 'PAYMENT_DELETED', 'PAYMENT_REFUNDED'])

/** Cliente do escritório no Asaas. O Asaas não avisa o cliente sozinho: quem envia o link é a equipe, depois de revisar. */
export function corpoClienteEscritorio(p: PagadorEscritorio) {
  const doc = digitos(p.documento)
  if (!/^(\d{11}|\d{14})$/.test(doc)) throw new Error('Cadastre o CPF ou CNPJ do cliente para gerar o boleto.')
  const fone = digitos(p.telefone ?? '').replace(/^55(?=\d{10,11}$)/, '')
  const email = (p.email ?? '').trim()
  return {
    name: p.nome.trim().slice(0, 120) || 'Cliente', cpfCnpj: doc,
    ...(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? { email } : {}),
    ...(fone.length >= 10 && fone.length <= 11 ? { mobilePhone: fone } : {}),
    externalReference: p.id, notificationDisabled: true,
  }
}

/** Cobrança da parcela: boleto com Pix (UNDEFINED deixa o cliente escolher na fatura). Sem multa e juros automáticos: o contrato é do escritório. */
export function corpoCobrancaEscritorio(p: ParcelaAsaas, cliente: string) {
  if (!/^cus_[A-Za-z0-9]{6,60}$/.test(cliente)) throw new Error('Cliente do Asaas inválido.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.vencimento)) throw new Error('Vencimento inválido.')
  if (!(p.valor >= 5)) throw new Error('O Asaas só emite a partir de R$ 5,00.')
  return {
    customer: cliente, billingType: 'UNDEFINED', value: Math.round(p.valor * 100) / 100, dueDate: p.vencimento,
    description: `${p.titulo} · ${p.escritorio_nome}`.slice(0, 500), externalReference: p.cobranca,
  }
}

/** Erro do Asaas em linguagem simples, apontando para Integrações (e não para a Central do HiAdv). */
export function erroAsaasEscritorio(d: unknown, status: number): string {
  if (status === 401) return 'O Asaas recusou a chave. Confira a chave e o ambiente (sandbox ou produção) em Integrações.'
  if (status === 0) return 'O Asaas não respondeu. Tente de novo em instantes.'
  const e = ((d ?? {}) as { errors?: { description?: string }[] }).errors?.[0]?.description
  return (e ? `Asaas: ${e}` : `O Asaas respondeu ${status}.`).slice(0, 300)
}

/** Aviso de pagamento do Asaas: evento, id da cobrança e dia do pagamento (quando houver). */
export function lerEventoAsaas(d: unknown): { evento: string; asaas_id: string; data: string | null } | null {
  const o = (d ?? {}) as { event?: unknown; payment?: { id?: unknown; paymentDate?: unknown; clientPaymentDate?: unknown } }
  const evento = String(o.event ?? ''), id = String(o.payment?.id ?? '')
  if (!EVENTOS_ASAAS_ESCRITORIO.has(evento) || !/^pay_[A-Za-z0-9]{6,60}$/.test(id)) return null
  const dia = [o.payment?.paymentDate, o.payment?.clientPaymentDate].map((v) => String(v ?? '')).find((v) => /^\d{4}-\d{2}-\d{2}$/.test(v)) ?? null
  return { evento, asaas_id: id, data: dia }
}

/** Compara o token do aviso sem vazar tempo (o Asaas manda no cabeçalho asaas-access-token). */
export function tokenAsaasConfere(esperado: string, recebido: string | null): boolean {
  if (!esperado || !recebido || esperado.length !== recebido.length) return false
  let d = 0
  for (let i = 0; i < esperado.length; i++) d |= esperado.charCodeAt(i) ^ recebido.charCodeAt(i)
  return d === 0
}

/** Teste da chave sem criar nada: consulta o saldo da conta. */
export async function testarAsaas(busca: Busca, chave: string, ambiente: string | null | undefined): Promise<ResultadoTeste> {
  if (!/^\$aact_/.test(chave)) return { ok: false, mensagem: 'A chave da API do Asaas começa com $aact_.' }
  const r = await busca(`${baseAsaas(ambiente)}/finance/balance`, { headers: { access_token: chave, 'User-Agent': 'HiAdv' } }).catch(() => null)
  if (!r) return { ok: false, mensagem: 'O Asaas não respondeu.' }
  if (r.status === 401) return { ok: false, mensagem: `O Asaas recusou a chave no ambiente ${ambiente === 'producao' ? 'de produção' : 'sandbox'}.` }
  if (!r.ok) return { ok: false, mensagem: `O Asaas respondeu ${r.status}.` }
  return { ok: true, mensagem: `Chave aceita pelo Asaas (${ambiente === 'producao' ? 'produção' : 'sandbox'}).` }
}

// ---------------------------------------------------------------- NFS-e da parcela recebida (hiadv70)
export type NotaAsaas = {
  nota: string; valor: number; descricao: string; iss: number; titulo: string; hoje: string
  pagamento?: string | null
  config: { nfse_servico_id?: string; nfse_servico_codigo?: string; nfse_servico_nome?: string; nfse_nbs?: string }
}

/** Corpo do agendamento da nota (POST /invoices). Com cobrança paga no Asaas a nota vai ligada a ela; sem, vai para o cliente. */
export function corpoNotaEscritorio(n: NotaAsaas, cliente: string | null) {
  const pagamento = /^pay_[A-Za-z0-9]{6,60}$/.test(n.pagamento ?? '') ? n.pagamento! : null
  if (!pagamento && !/^cus_[A-Za-z0-9]{6,60}$/.test(cliente ?? '')) throw new Error('Cliente do Asaas inválido.')
  const id = (n.config.nfse_servico_id ?? '').trim(), codigo = (n.config.nfse_servico_codigo ?? '').trim(), nome = (n.config.nfse_servico_nome ?? '').trim()
  if (!nome || (!id && !codigo)) throw new Error('Preencha o serviço municipal da nota no Asaas, em Integrações.')
  if (!(n.valor > 0)) throw new Error('Valor inválido.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(n.hoje)) throw new Error('Data inválida.')
  const descricao = n.descricao.trim().slice(0, 1000)
  if (descricao.length < 5) throw new Error('Descreva o serviço.')
  const iss = Number.isFinite(n.iss) && n.iss >= 0 && n.iss <= 100 ? Math.round(n.iss * 100) / 100 : 0
  const nbs = (n.config.nfse_nbs ?? '').replace(/\D/g, '')
  return {
    ...(pagamento ? { payment: pagamento } : { customer: cliente }),
    serviceDescription: descricao, observations: n.titulo.trim().slice(0, 250) || 'Honorários advocatícios', externalReference: n.nota,
    value: Math.round(n.valor * 100) / 100, deductions: 0, effectiveDate: n.hoje,
    ...(id ? { municipalServiceId: id } : { municipalServiceCode: codigo }), municipalServiceName: nome.slice(0, 250),
    ...(pagamento ? { updatePayment: false } : {}),
    taxes: { retainIss: false, iss, cofins: 0, csll: 0, inss: 0, ir: 0, pis: 0, ...(nbs ? { nbsCode: nbs } : {}) },
  }
}

export function lerNota(d: unknown): { asaas_id: string } | null {
  const id = String(((d ?? {}) as { id?: unknown }).id ?? '')
  return /^inv_[A-Za-z0-9]{6,60}$/.test(id) ? { asaas_id: id } : null
}

export const EVENTOS_NOTA_ESCRITORIO = new Set(['INVOICE_SYNCHRONIZED', 'INVOICE_AUTHORIZED', 'INVOICE_ERROR', 'INVOICE_PROCESSING_CANCELLATION', 'INVOICE_CANCELED', 'INVOICE_CANCELLATION_DENIED'])

/** Aviso de nota do Asaas: evento, id da nota, número, PDF, XML e o motivo do erro. Campos desconhecidos são ignorados. */
export function lerEventoNota(d: unknown): { evento: string; asaas_id: string; dados: { numero: string | null; link_pdf: string | null; link_xml: string | null; erro: string | null } } | null {
  const o = (d ?? {}) as { event?: unknown; invoice?: Record<string, unknown> }
  const evento = String(o.event ?? ''), inv = o.invoice ?? {}, id = String(inv.id ?? '')
  if (!EVENTOS_NOTA_ESCRITORIO.has(evento) || !/^inv_[A-Za-z0-9]{6,60}$/.test(id)) return null
  const url = (v: unknown) => typeof v === 'string' && /^https:\/\//.test(v) ? v.slice(0, 500) : null
  const numero = inv.number == null || inv.number === '' ? null : String(inv.number).slice(0, 40)
  const erro = evento === 'INVOICE_ERROR' && typeof inv.statusDescription === 'string' ? inv.statusDescription.slice(0, 300) : null
  return { evento, asaas_id: id, dados: { numero, link_pdf: url(inv.pdfUrl), link_xml: url(inv.xmlUrl), erro } }
}
