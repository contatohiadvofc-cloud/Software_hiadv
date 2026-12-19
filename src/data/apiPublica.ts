// API pública do HiAdv (SQL hiadv73, função supabase/functions/api): chaves do escritório, escopos e uso.
// A chave aparece uma vez só, na criação. Depois a tela mostra só o prefixo.

/** A mesma lista de api_escopos_validos() (hiadv73) e de supabase/functions/api/nucleo.ts, na mesma ordem. */
export const ESCOPOS_API = [
  { id: 'casos:ler', nome: 'Ver casos', grupo: 'ler' },
  { id: 'clientes:ler', nome: 'Ver clientes', grupo: 'ler' },
  { id: 'prazos:ler', nome: 'Ver prazos', grupo: 'ler' },
  { id: 'publicacoes:ler', nome: 'Ver publicações', grupo: 'ler' },
  { id: 'agenda:ler', nome: 'Ver perícias e audiências', grupo: 'ler' },
  { id: 'tarefas:ler', nome: 'Ver tarefas', grupo: 'ler' },
  { id: 'financeiro:ler', nome: 'Ver financeiro', grupo: 'ler' },
  { id: 'tarefas:escrever', nome: 'Criar tarefas e anotar no caso', grupo: 'escrever' },
  { id: 'dados_sensiveis', nome: 'Dados sensíveis (CPF completo e campos da ficha, como CID e NB)', grupo: 'sensivel' },
] as const
export type EscopoApi = (typeof ESCOPOS_API)[number]['id']

/** Marcados ao abrir "Criar chave": só leitura, sem dados sensíveis. */
export const ESCOPOS_PADRAO: EscopoApi[] = ['casos:ler', 'prazos:ler', 'publicacoes:ler', 'agenda:ler', 'tarefas:ler']

export const VALIDADES = [
  { dias: 30, nome: '30 dias' },
  { dias: 90, nome: '90 dias' },
  { dias: 365, nome: '1 ano' },
  { dias: null, nome: 'Sem validade' },
] as const

export type ChaveApi = {
  id: string; nome: string; prefixo: string; escopos: EscopoApi[]
  criadoPor: string; criadoEm: string; expiraEm: string | null; revogadaEm: string | null; ultimoUsoEm: string | null; chamadas30d: number
}
export type ChamadaApi = { quando: string; metodo: string; caminho: string; status: number; itens: number | null; chave: string | null }
export type SituacaoChave = 'ativa' | 'revogada' | 'vencida'

const escopoValido = (e: unknown): e is EscopoApi => ESCOPOS_API.some((x) => x.id === e)

export function lerChaves(d: unknown): ChaveApi[] {
  if (!Array.isArray(d)) return []
  return d.map((x: Record<string, unknown>) => ({
    id: String(x.id), nome: String(x.nome ?? ''), prefixo: String(x.prefixo ?? ''),
    escopos: Array.isArray(x.escopos) ? (x.escopos as unknown[]).filter(escopoValido) : [],
    criadoPor: String(x.criado_por ?? ''), criadoEm: String(x.criado_em ?? ''),
    expiraEm: (x.expira_em as string) ?? null, revogadaEm: (x.revogada_em as string) ?? null, ultimoUsoEm: (x.ultimo_uso_em as string) ?? null,
    chamadas30d: Number(x.chamadas_30d ?? 0) || 0,
  }))
}

export function lerChamadas(d: unknown): ChamadaApi[] {
  if (!Array.isArray(d)) return []
  return d.map((x: Record<string, unknown>) => ({
    quando: String(x.quando ?? ''), metodo: String(x.metodo ?? ''), caminho: String(x.caminho ?? ''), status: Number(x.status) || 0,
    itens: x.itens == null ? null : Number(x.itens), chave: (x.chave as string) ?? null,
  }))
}

export function situacaoChave(c: ChaveApi, agora = new Date()): SituacaoChave {
  if (c.revogadaEm) return 'revogada'
  if (c.expiraEm && new Date(c.expiraEm) <= agora) return 'vencida'
  return 'ativa'
}

/** Mesmas regras de api_chave_criar: nome de 1 a 60 letras e ao menos um escopo. */
export function validarNovaChave(nome: string, escopos: EscopoApi[]): string | null {
  const n = nome.trim()
  if (!n) return 'Dê um nome para a chave, como "Make" ou "Planilha de prazos".'
  if (n.length > 60) return 'Use um nome de até 60 letras.'
  if (escopos.length === 0) return 'Marque pelo menos uma permissão.'
  return null
}

/** Endereço base da API para mostrar ao ADM (o mesmo projeto do Supabase do app). */
export const enderecoApi = (supabaseUrl: string) => `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/api/v1`

/** Exemplo pronto para colar no terminal ou no Make/n8n. */
export const exemploCurl = (endereco: string, chave = 'SUA_CHAVE') => `curl -H "Authorization: Bearer ${chave}" ${endereco}/prazos`

export const rotuloStatus = (s: number) => (s >= 200 && s < 300 ? 'ok' : s === 401 ? 'chave recusada' : s === 403 ? 'sem permissão' : s === 429 ? 'limite' : s === 404 ? 'não encontrado' : 'erro')
