// Função "anexos" do HiAdv: abre um documento da aba Documentos do caso.
// Com o login de quem pediu, o banco confere a permissão e registra a abertura na auditoria (hiadv_documentos_abrir).
// Só depois o link temporário (5 minutos) é assinado aqui, com service_role do ambiente. O navegador não lê o bucket direto.
// POST {origem: 'anexo' | 'cliente' | 'autos', id}
import { createClient } from 'jsr:@supabase/supabase-js@2'

const URL_SB = Deno.env.get('SUPABASE_URL')!
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
// Só o app do HiAdv (site, prévias do Cloudflare Pages e o computador de quem desenvolve) chama esta função.
const ORIGENS = /^https:\/\/((www\.)?hiadv\.com\.br|[a-z0-9-]+\.hiadv\.pages\.dev)$|^http:\/\/localhost(:\d+)?$/
const cors = (origem: string | null) => ({ 'Access-Control-Allow-Origin': origem && ORIGENS.test(origem) ? origem : 'https://hiadv.com.br',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' })
const BUCKETS = ['anexos', 'documentos-clientes', 'autos']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

Deno.serve(async (req) => {
  const CORS = cors(req.headers.get('Origin'))
  const resp = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } })
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resp({ ok: false, erro: 'Método não permitido.' }, 405)
  const auth = req.headers.get('Authorization') || ''
  if (!auth.startsWith('Bearer ')) return resp({ ok: false, erro: 'Entre no HiAdv para abrir o documento.' }, 401)
  let p: { origem?: string; id?: string }
  try { p = await req.json() } catch { return resp({ ok: false, erro: 'Pedido inválido.' }, 400) }
  if (!['anexo', 'cliente', 'autos'].includes(String(p.origem)) || !UUID.test(String(p.id))) return resp({ ok: false, erro: 'Pedido inválido.' }, 400)

  const usr = createClient(URL_SB, ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } })
  const r = await usr.rpc('hiadv_documentos_abrir', { p_itens: [{ origem: p.origem, id: p.id }], p_motivo: 'abrir' })
  if (r.error) return resp({ ok: false, erro: r.error.message?.slice(0, 160) || 'Sem acesso a este documento.' }, 403)
  const doc = (Array.isArray(r.data) ? r.data[0] : null) as { bucket?: string; caminho?: string; nome?: string } | null
  if (!doc?.bucket || !doc.caminho || !BUCKETS.includes(doc.bucket) || doc.caminho.includes('..')) return resp({ ok: false, erro: 'Documento não encontrado.' }, 404)

  const adm = createClient(URL_SB, SERVICE, { auth: { persistSession: false } })
  const u = await adm.storage.from(doc.bucket).createSignedUrl(doc.caminho, 300)
  if (u.error || !u.data?.signedUrl) return resp({ ok: false, erro: 'Não foi possível abrir o documento.' }, 500)
  return resp({ ok: true, url: u.data.signedUrl, nome: doc.nome ?? 'Documento' })
})
