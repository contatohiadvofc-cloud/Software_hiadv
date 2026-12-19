// Núcleo da função "api" (API pública do HiAdv, docs/sql/hiadv73-api-publica.sql).
// Fica separado do index.ts para ser testado no Vitest sem Deno, sem banco e sem internet.
// O escritório NUNCA vem do pedido: sai da chave, dentro do banco (api_contexto).

/** A mesma lista de api_escopos_validos() (hiadv73) e de src/data/apiPublica.ts. */
export const ESCOPOS = ['casos:ler', 'clientes:ler', 'prazos:ler', 'publicacoes:ler', 'agenda:ler', 'tarefas:ler', 'financeiro:ler', 'tarefas:escrever', 'dados_sensiveis'] as const
export type Escopo = (typeof ESCOPOS)[number]

export const PREFIXO_CHAVE = 'hiadv_live_'
/** hiadv_live_ + 48 caracteres hexadecimais (24 bytes aleatórios gerados no banco). */
export const chaveValida = (k: string) => /^hiadv_live_[0-9a-f]{48}$/.test(k)

/** Lê a chave do cabeçalho Authorization: Bearer hiadv_live_... (nunca da URL). */
export function chaveDoCabecalho(auth: string | null): string | null {
  const m = /^Bearer\s+(\S+)\s*$/i.exec(auth ?? '')
  return m && chaveValida(m[1]) ? m[1] : null
}

/** SHA-256 em hexadecimal, igual a encode(sha256(convert_to(k, 'UTF8')), 'hex') no Postgres. */
export async function hashDaChave(k: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(k))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
}

type Leitura = { tipo: 'ler'; recurso: string; params: Record<string, string>; escopo: Escopo }
type Escrita = { tipo: 'escrever'; acao: 'tarefa_criar' | 'caso_anotar'; params: Record<string, string>; escopo: Escopo }
type Rota = Leitura | Escrita | { tipo: 'indice' } | { tipo: 'openapi' } | { tipo: 'erro'; status: number; erro: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATA = /^\d{4}-\d{2}-\d{2}$/

/** Filtros aceitos em cada lista (o resto da query string é ignorado). */
export const FILTROS: Record<string, string[]> = {
  casos: ['cliente_id', 'status'],
  clientes: [],
  prazos: ['de', 'ate', 'responsavel', 'status'],
  tarefas: ['status', 'caso_id', 'responsavel'],
  publicacoes: ['de', 'ate'],
  agenda: ['de', 'ate'],
  lancamentos: ['de', 'ate', 'status'],
}
const ESCOPO_DO_RECURSO: Record<string, Escopo> = {
  casos: 'casos:ler', clientes: 'clientes:ler', prazos: 'prazos:ler', tarefas: 'tarefas:ler',
  publicacoes: 'publicacoes:ler', agenda: 'agenda:ler', lancamentos: 'financeiro:ler',
}

/** Confere e copia os filtros: limite 1..100, página >= 1, ids em UUID, datas AAAA-MM-DD. */
export function lerFiltros(recurso: string, q: URLSearchParams): Record<string, string> | string {
  const p: Record<string, string> = {}
  for (const k of ['limite', 'pagina']) {
    const v = q.get(k)
    if (v === null) continue
    if (!/^\d{1,4}$/.test(v) || Number(v) < 1 || (k === 'limite' && Number(v) > 100)) return k === 'limite' ? 'limite vai de 1 a 100.' : 'pagina começa em 1.'
    p[k] = v
  }
  for (const k of FILTROS[recurso] ?? []) {
    const v = q.get(k)?.trim()
    if (!v) continue
    if (k.endsWith('_id') && !UUID.test(v)) return `${k} precisa ser um identificador (UUID).`
    if ((k === 'de' || k === 'ate') && !DATA.test(v)) return `${k} precisa estar no formato AAAA-MM-DD.`
    if (k === 'responsavel' && v.length > 200) return 'responsavel longo demais.'
    if (k === 'status' && !/^[a-z_]{1,30}$/.test(v)) return 'status inválido.'
    p[k] = v
  }
  return p
}

/**
 * Transforma método e caminho em rota. O caminho chega como /functions/v1/api/v1/... ou /api/v1/...
 * (depende de como o Supabase repassa); tudo antes de /v1 é ignorado.
 */
/** Partes do caminho depois de .../api/v1 (ou de /v1 no começo). null = não é a versão 1. */
export function partesV1(caminho: string): string[] | null {
  const seg = caminho.split('/').filter(Boolean)
  let j = seg.findIndex((s, i) => s === 'v1' && seg[i - 1] === 'api')
  if (j < 0 && seg[0] === 'v1') j = 0
  return j < 0 ? null : seg.slice(j + 1)
}
/** Caminho curto para o registro: /v1/... */
export const caminhoCurto = (caminho: string) => '/' + ['v1', ...(partesV1(caminho) ?? [])].join('/')

export function rotear(metodo: string, url: URL): Rota {
  const partes = partesV1(url.pathname)
  const m = metodo.toUpperCase()
  if (!partes) return { tipo: 'erro', status: 404, erro: 'Use /v1. Veja /v1/openapi.json.' }
  if (partes.length === 0 && m === 'GET') return { tipo: 'indice' }
  if (partes.length === 1 && partes[0] === 'openapi.json' && m === 'GET') return { tipo: 'openapi' }
  if (m === 'GET') {
    let recurso = partes[0]
    if (recurso === 'financeiro' && partes[1] === 'lancamentos' && partes.length === 2) recurso = 'lancamentos'
    else if (recurso === 'casos' && partes.length === 2) {
      if (!UUID.test(partes[1])) return { tipo: 'erro', status: 400, erro: 'O id do caso precisa ser um UUID.' }
      return { tipo: 'ler', recurso: 'caso', params: { id: partes[1].toLowerCase() }, escopo: 'casos:ler' }
    } else if (partes.length !== 1) return { tipo: 'erro', status: 404, erro: 'Caminho desconhecido.' }
    const escopo = ESCOPO_DO_RECURSO[recurso]
    if (!escopo) return { tipo: 'erro', status: 404, erro: 'Caminho desconhecido.' }
    const f = lerFiltros(recurso, url.searchParams)
    if (typeof f === 'string') return { tipo: 'erro', status: 400, erro: f }
    return { tipo: 'ler', recurso, params: f, escopo }
  }
  if (m === 'POST') {
    if (partes.length === 1 && partes[0] === 'tarefas') return { tipo: 'escrever', acao: 'tarefa_criar', params: {}, escopo: 'tarefas:escrever' }
    if (partes.length === 3 && partes[0] === 'casos' && partes[2] === 'anotacoes') {
      if (!UUID.test(partes[1])) return { tipo: 'erro', status: 400, erro: 'O id do caso precisa ser um UUID.' }
      return { tipo: 'escrever', acao: 'caso_anotar', params: { caso_id: partes[1].toLowerCase() }, escopo: 'tarefas:escrever' }
    }
    return { tipo: 'erro', status: 404, erro: 'Caminho desconhecido.' }
  }
  return { tipo: 'erro', status: 405, erro: 'Método não aceito. A versão 1 só lê (GET) e cria tarefa ou anotação (POST).' }
}

const TEXTO_CAMPOS: Record<string, { max: number; obrigatorio?: boolean }> = { titulo: { max: 160, obrigatorio: true }, detalhe: { max: 2000 } }

/** Confere o corpo JSON do POST. Devolve os campos limpos ou a mensagem de erro. */
export function lerCorpo(acao: 'tarefa_criar' | 'caso_anotar', corpo: unknown): Record<string, string> | string {
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return 'Envie um objeto JSON.'
  const c = corpo as Record<string, unknown>
  const texto = (k: string) => (typeof c[k] === 'string' ? (c[k] as string).trim() : c[k] == null ? '' : null)
  const p: Record<string, string> = {}
  if (acao === 'caso_anotar') {
    const t = texto('texto')
    if (!t) return 'Informe o texto da anotação.'
    if (t.length > 2000) return 'A anotação vai até 2.000 caracteres.'
    return { texto: t }
  }
  for (const [k, r] of Object.entries(TEXTO_CAMPOS)) {
    const v = texto(k)
    if (v === null) return `${k} precisa ser texto.`
    if (r.obrigatorio && !v) return `Informe o ${k}.`
    if (v.length > r.max) return `${k} vai até ${r.max} caracteres.`
    if (v) p[k] = v
  }
  for (const k of ['caso_id', 'cliente_id']) {
    const v = texto(k)
    if (v === null || (v && !UUID.test(v))) return `${k} precisa ser um identificador (UUID).`
    if (v) p[k] = v.toLowerCase()
  }
  for (const k of ['prazo', 'prazo_fatal']) {
    const v = texto(k)
    if (v === null || (v && (!DATA.test(v) || Number.isNaN(Date.parse(`${v}T12:00:00Z`))))) return `${k} precisa estar no formato AAAA-MM-DD.`
    if (v) p[k] = v
  }
  const r = texto('responsavel')
  if (r === null || (r && (r.length > 200 || !/^[^\s@]+@[^\s@]+$/.test(r)))) return 'responsavel precisa ser o e-mail de alguém da equipe.'
  if (r) p.responsavel = r.toLowerCase()
  return p
}

/** Resposta do banco ({ok, status, erro, dados, ...}) em HTTP. */
export function respostaDoBanco(d: Record<string, unknown> | null): { status: number; corpo: Record<string, unknown>; cabecalhos: Record<string, string> } {
  if (!d) return { status: 500, corpo: { erro: 'Serviço indisponível. Tente de novo em instantes.' }, cabecalhos: {} }
  const status = Number(d.status) || (d.ok ? 200 : 500)
  const cabecalhos: Record<string, string> = {}
  if (status === 429) cabecalhos['Retry-After'] = String(Math.max(1, Number(d.tentar_em) || 60))
  if (status === 401) cabecalhos['WWW-Authenticate'] = 'Bearer realm="hiadv", error="invalid_token"'
  if (status === 403 && d.escopo) cabecalhos['WWW-Authenticate'] = `Bearer realm="hiadv", error="insufficient_scope", scope="${String(d.escopo)}"`
  if (!d.ok) return { status, corpo: { erro: String(d.erro ?? 'Erro.'), ...(d.escopo ? { escopo: d.escopo } : {}) }, cabecalhos }
  const corpo: Record<string, unknown> = { dados: d.dados }
  if (d.pagina != null) corpo.pagina = d.pagina
  if (d.proxima != null) corpo.proxima = d.proxima
  return { status, corpo, cabecalhos }
}

/** IP de quem chamou, para o registro (o Supabase repassa no x-forwarded-for). */
export const ipDe = (h: Headers) => (h.get('x-forwarded-for') ?? '').split(',')[0].trim().slice(0, 64) || null

// Documentação (OpenAPI 3.1). A página de desenvolvedores do site é gerada a partir daqui.
const lista = (resumo: string, escopo: Escopo, filtros: string[]) => ({
  get: {
    summary: resumo, security: [{ chave: [escopo] }],
    parameters: [
      { name: 'limite', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 } },
      { name: 'pagina', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
      ...filtros.map((f) => ({ name: f, in: 'query', schema: f === 'de' || f === 'ate' ? { type: 'string', format: 'date' } : { type: 'string' } })),
    ],
    responses: { 200: { description: 'Lista paginada: { dados: [...], pagina, proxima }' }, 401: { description: 'Chave inválida, revogada ou vencida' }, 403: { description: 'Falta o escopo ou o plano não inclui a API' }, 429: { description: 'Limite de uso (60 por minuto, 10 mil por dia)' } },
  },
})
export const OPENAPI = {
  openapi: '3.1.0',
  info: { title: 'API do HiAdv', version: '1.0.0', description: 'Leitura dos dados do escritório e criação de tarefas e anotações. Chave criada pelo ADM em Integrações › API e MCP. Datas em AAAA-MM-DD; horários em ISO 8601.' },
  servers: [{ url: '/functions/v1/api' }],
  components: { securitySchemes: { chave: { type: 'http', scheme: 'bearer', description: 'Authorization: Bearer hiadv_live_...' } } },
  paths: {
    '/v1/casos': lista('Casos do escritório', 'casos:ler', FILTROS.casos),
    '/v1/casos/{id}': { get: { summary: 'Um caso, com tarefas abertas e histórico (campos da ficha só com dados_sensiveis)', security: [{ chave: ['casos:ler'] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { 200: { description: '{ dados: {...} }' }, 404: { description: 'Não encontrado' } } } },
    '/v1/clientes': lista('Clientes (CPF mascarado sem dados_sensiveis)', 'clientes:ler', FILTROS.clientes),
    '/v1/prazos': lista('Prazos fatais e internos', 'prazos:ler', FILTROS.prazos),
    '/v1/tarefas': {
      ...lista('Tarefas', 'tarefas:ler', FILTROS.tarefas),
      post: {
        summary: 'Criar tarefa (origem api)', security: [{ chave: ['tarefas:escrever'] }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['titulo'], properties: {
          titulo: { type: 'string', maxLength: 160 }, detalhe: { type: 'string', maxLength: 2000 }, caso_id: { type: 'string', format: 'uuid' }, cliente_id: { type: 'string', format: 'uuid' },
          prazo: { type: 'string', format: 'date', description: 'Prazo interno' }, prazo_fatal: { type: 'string', format: 'date' }, responsavel: { type: 'string', format: 'email' },
        } } } } },
        responses: { 201: { description: '{ dados: { id } }' }, 400: { description: 'Campo inválido' }, 404: { description: 'Caso ou cliente não encontrado' } },
      },
    },
    '/v1/casos/{id}/anotacoes': { post: { summary: 'Anotar na linha do tempo do caso', security: [{ chave: ['tarefas:escrever'] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['texto'], properties: { texto: { type: 'string', maxLength: 2000 } } } } } }, responses: { 201: { description: '{ dados: { id } }' } } } },
    '/v1/publicacoes': lista('Publicações e intimações', 'publicacoes:ler', FILTROS.publicacoes),
    '/v1/agenda': lista('Perícias e audiências (a partir de hoje, salvo "de")', 'agenda:ler', FILTROS.agenda),
    '/v1/financeiro/lancamentos': lista('Lançamentos do financeiro', 'financeiro:ler', FILTROS.lancamentos),
  },
} as const
