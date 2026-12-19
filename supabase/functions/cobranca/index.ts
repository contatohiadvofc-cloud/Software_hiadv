// Função "cobranca": emite boleto + Pix no Asaas do HiAdv e recebe os avisos de pagamento.
// A chave do Asaas fica no cofre do banco (cadastrada pelo fundador na Central) e só é lida aqui, com service_role do ambiente.
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { baseAsaas, corpoCliente, corpoCobranca, erroAsaas, EVENTOS_ASAAS, lerPagamento, type Cobranca, type Pagador } from './nucleo.ts'

const URL_SB = Deno.env.get('SUPABASE_URL')!
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const resp = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } })

function iguais(a: string, b: string) {
  if (!a || a.length !== b.length) return false
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0
}

async function asaas(base: string, chave: string, caminho: string, corpo?: unknown, metodo?: 'DELETE') {
  const r = await fetch(`${base}${caminho}`, { method: metodo ?? (corpo ? 'POST' : 'GET'), headers: { access_token: chave, 'Content-Type': 'application/json', 'User-Agent': 'HiAdv' }, body: corpo ? JSON.stringify(corpo) : undefined }).catch(() => null)
  if (!r) return { ok: false, status: 0, dados: null as unknown }
  return { ok: r.ok, status: r.status, dados: await r.json().catch(() => null) as unknown }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resp({ ok: false }, 405)
  const sb = createClient(URL_SB, SERVICE, { auth: { persistSession: false } })

  // Aviso do Asaas: confere o token do webhook cadastrado na Central.
  const tokenWh = req.headers.get('asaas-access-token')
  if (tokenWh !== null) {
    const t = await sb.rpc('cobranca_webhook_token')
    if (t.error || !iguais(String(t.data ?? ''), tokenWh)) return resp({ ok: false }, 401)
    const corpo = await req.json().catch(() => null) as { event?: string; payment?: { id?: string } } | null
    const ev = String(corpo?.event ?? ''), id = String(corpo?.payment?.id ?? '')
    if (!EVENTOS_ASAAS.has(ev) || !/^pay_[A-Za-z0-9]{6,60}$/.test(id)) return resp({ ok: true, ignorado: true })
    const r = await sb.rpc('cobranca_evento', { p_asaas_id: id, p_evento: ev })
    return resp({ ok: !r.error })
  }

  const auth = req.headers.get('Authorization') || ''
  if (!auth.startsWith('Bearer ')) return resp({ ok: false, erro: 'Entre no HiAdv.' }, 401)
  const usr = createClient(URL_SB, ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } })
  const corpo = await req.json().catch(() => ({})) as { acao?: string; cobranca?: string; escritorio?: string }

  // Escritório de teste excluído na Central (hiadv85): cancela no Asaas as cobranças que já tinham sido emitidas.
  if (corpo.acao === 'cancelar_escritorio') {
    if (!/^[0-9a-f-]{36}$/.test(String(corpo.escritorio ?? ''))) return resp({ ok: false, erro: 'Pedido inválido.' }, 400)
    const cfgF = await usr.rpc('hiadv_cobranca_config')
    if (cfgF.error || cfgF.data == null) return resp({ ok: false, erro: 'Só a administração do HiAdv cancela cobranças.' }, 403)
    const lista = await sb.rpc('cobranca_abertas_excluido', { p_esc: corpo.escritorio })
    const abertas = (lista.data ?? []) as { id: string; asaas_id: string }[]
    if (lista.error || abertas.length === 0) return resp({ ok: !lista.error, canceladas: 0, falhas: 0 })
    const ctxC = await sb.rpc('cobranca_contexto', { p_id: abertas[0]!.id })
    const dc = ctxC.data as { ambiente: string | null; chave: string | null } | null
    if (ctxC.error || !dc?.chave) return resp({ ok: false, erro: 'A conta do Asaas do HiAdv ainda não foi cadastrada na Central.' })
    const baseC = baseAsaas(dc.ambiente)
    let canceladas = 0, falhas = 0
    for (const c of abertas) {
      if (!/^pay_[A-Za-z0-9]{6,60}$/.test(c.asaas_id)) { falhas++; continue }
      const r = await asaas(baseC, dc.chave, `/payments/${c.asaas_id}`, undefined, 'DELETE')
      // 404 = já não existe no Asaas: conta como cancelada.
      if (r.ok || r.status === 404) { await sb.rpc('cobranca_marcar_cancelada', { p_id: c.id }); canceladas++ } else falhas++
    }
    return resp({ ok: falhas === 0, canceladas, falhas })
  }

  if (corpo.acao !== 'emitir' || !/^[0-9a-f-]{36}$/.test(String(corpo.cobranca ?? ''))) return resp({ ok: false, erro: 'Pedido inválido.' }, 400)
  const id = String(corpo.cobranca)

  // Quem pode emitir: os fundadores (qualquer cobrança) ou o Gestor do próprio escritório (só as dele).
  const cfg = await usr.rpc('hiadv_cobranca_config')
  let pode = !cfg.error && cfg.data != null
  if (!pode) {
    const minhas = await usr.rpc('hiadv_minhas_cobrancas')
    pode = !minhas.error && Array.isArray(minhas.data) && (minhas.data as { id: string }[]).some((c) => c.id === id)
  }
  if (!pode) return resp({ ok: false, erro: 'Sem acesso a esta cobrança.' }, 403)

  const ctx = await sb.rpc('cobranca_contexto', { p_id: id })
  const d = ctx.data as { cobranca: Cobranca; pagador: Pagador | null; escritorio_nome: string; ambiente: string | null; chave: string | null } | null
  if (ctx.error || !d?.cobranca) return resp({ ok: false, erro: 'Cobrança não encontrada.' })
  if (!['rascunho', 'erro'].includes(d.cobranca.status)) return resp({ ok: false, erro: 'Esta cobrança já foi emitida.' })
  const falhar = async (erro: string) => { await sb.rpc('cobranca_gravar', { p_id: id, p_ok: false, p_dados: {}, p_erro: erro }); return resp({ ok: false, erro }) }
  if (!d.chave) return falhar('A conta do Asaas do HiAdv ainda não foi cadastrada na Central.')
  if (!d.pagador) return falhar('Faltam os dados de cobrança do escritório (nome, CPF ou CNPJ e e-mail).')
  const base = baseAsaas(d.ambiente)

  let cliente = d.pagador.asaas_cliente ?? ''
  const extra: Record<string, string> = {}
  if (!/^cus_[A-Za-z0-9]{6,60}$/.test(cliente)) {
    const c = await asaas(base, d.chave, '/customers', corpoCliente(d.pagador, d.cobranca.escritorio))
    const cid = (c.dados as { id?: string } | null)?.id
    if (!c.ok || !cid) return falhar(erroAsaas(c.dados, c.status))
    cliente = cid; extra.asaas_cliente = cid
  }
  let corpoPg
  try { corpoPg = corpoCobranca(d.cobranca, cliente, d.escritorio_nome) } catch (e) { return falhar((e as Error).message) }
  const p = await asaas(base, d.chave, '/payments', corpoPg)
  const pg = lerPagamento(p.dados)
  if (!p.ok || !pg) return falhar(erroAsaas(p.dados, p.status))
  const linha = await asaas(base, d.chave, `/payments/${pg.asaas_id}/identificationField`)
  const pix = await asaas(base, d.chave, `/payments/${pg.asaas_id}/pixQrCode`)
  const dados = { ...extra, ...pg,
    linha_digitavel: String((linha.dados as { identificationField?: string } | null)?.identificationField ?? '').slice(0, 80) || null,
    pix_copia: String((pix.dados as { payload?: string } | null)?.payload ?? '').slice(0, 600) || null }
  await sb.rpc('cobranca_gravar', { p_id: id, p_ok: true, p_dados: dados, p_erro: null })
  return resp({ ok: true, ...dados })
})
