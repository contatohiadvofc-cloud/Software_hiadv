// Função "api" do HiAdv: API pública, versão 1 (docs/sql/hiadv73-api-publica.sql).
// Publicar com "Verify JWT" DESLIGADO: quem autentica é a chave do escritório (Authorization: Bearer hiadv_live_...).
// A chave vira hash aqui e o banco decide tudo (escritório, plano, escopo, limite, registro). Esta função nunca
// recebe o escritório do pedido e não tem CORS: a chave é para servidor (Make, n8n, sistemas), não para navegador.
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { OPENAPI, caminhoCurto, chaveDoCabecalho, hashDaChave, ipDe, lerCorpo, respostaDoBanco, rotear } from './nucleo.ts'

const URL_SB = Deno.env.get('SUPABASE_URL')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const resp = (c: unknown, s = 200, h: Record<string, string> = {}) =>
  new Response(JSON.stringify(c), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...h } })

Deno.serve(async (req) => {
  const url = new URL(req.url)
  const rota = rotear(req.method, url)
  if (rota.tipo === 'openapi') return resp(OPENAPI)
  if (rota.tipo === 'erro') return resp({ erro: rota.erro }, rota.status)
  if (rota.tipo === 'indice') return resp({ versao: 1, documentacao: 'v1/openapi.json' })

  const chave = chaveDoCabecalho(req.headers.get('authorization'))
  if (!chave) return resp({ erro: 'Envie a chave no cabeçalho Authorization: Bearer hiadv_live_...' }, 401, { 'WWW-Authenticate': 'Bearer realm="hiadv"' })
  const hash = await hashDaChave(chave)
  const sb = createClient(URL_SB, SERVICE, { auth: { persistSession: false } })
  const caminho = caminhoCurto(url.pathname)
  const ip = ipDe(req.headers)

  let r
  if (rota.tipo === 'ler') {
    r = await sb.rpc('api_ler', { p_hash: hash, p_recurso: rota.recurso, p: rota.params, p_ip: ip, p_caminho: caminho })
  } else {
    if (Number(req.headers.get('content-length') ?? 0) > 16_000) return resp({ erro: 'Corpo grande demais.' }, 413)
    const texto = await req.text()
    if (texto.length > 16_000) return resp({ erro: 'Corpo grande demais.' }, 413)
    let corpo: unknown
    try { corpo = JSON.parse(texto) } catch { return resp({ erro: 'Envie um JSON válido.' }, 400) }
    const campos = lerCorpo(rota.acao, corpo)
    if (typeof campos === 'string') return resp({ erro: campos }, 400)
    r = await sb.rpc('api_escrever', { p_hash: hash, p_acao: rota.acao, p: { ...campos, ...rota.params }, p_ip: ip, p_caminho: caminho })
  }
  const saida = respostaDoBanco(r.error ? null : (r.data as Record<string, unknown> | null))
  return resp(saida.corpo, saida.status, saida.cabecalhos)
})
