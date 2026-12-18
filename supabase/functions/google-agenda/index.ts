// Função "google-agenda" do HiAdv: envia perícias, audiências e prazos à agenda "HiAdv" no Google de cada pessoa.
// Só ida. Escopo calendar.app.created: o HiAdv só mexe na agenda que ele mesmo criou (docs/sql/hiadv52-google-agenda.sql).
// Ações:
//   POST {acao:'conectar'}                  logado: devolve o endereço do consentimento do Google
//   GET  ?code=…&state=…                    volta do Google: guarda o token no Vault, cria a agenda "HiAdv" e volta ao app
//   POST {acao:'desligar', remover:boolean}  logado: revoga o token, apaga a conexão e, se pedido, a agenda "HiAdv"
//   POST {agendado:true} + x-hiadv-agenda   agendador (a cada minuto): envia o que mudou
// Variáveis: GOOGLE_AGENDA_CLIENT_ID, GOOGLE_AGENDA_CLIENT_SECRET, HIADV_APP_URL, HIADV_AGENDA_SEGREDO.
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corpoEvento, emailDoIdToken, textoAssinatura, tokenPerdido, urlConsentimento, type Dado, type Nivel, type Origem } from './nucleo.ts'

const URL_SB = Deno.env.get('SUPABASE_URL')!
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const AGENDA = Deno.env.get('HIADV_AGENDA_SEGREDO') || ''
const CLIENT_ID = Deno.env.get('GOOGLE_AGENDA_CLIENT_ID') || ''
const CLIENT_SECRET = Deno.env.get('GOOGLE_AGENDA_CLIENT_SECRET') || ''
const APP = (Deno.env.get('HIADV_APP_URL') || 'https://hiadv.com.br').replace(/\/$/, '')
const VOLTA = `${URL_SB}/functions/v1/google-agenda`
const API = 'https://www.googleapis.com/calendar/v3'

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' }
const resp = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } })
const voltar = (r: string) => Response.redirect(`${APP}/configuracoes?google=${r}`, 302)
const adm = () => createClient(URL_SB, SERVICE, { auth: { persistSession: false } })

async function sha256(t: string) {
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
}

async function tokenDeAcesso(refresh: string): Promise<{ token?: string; perdido?: boolean }> {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, refresh_token: refresh, grant_type: 'refresh_token' }),
  })
  const t = await r.text()
  if (!r.ok) return { perdido: tokenPerdido(r.status, t) }
  return { token: (JSON.parse(t) as { access_token?: string }).access_token }
}

type Para = { email: string; calendario_id: string; evento_id: string | null; assinatura: string | null }
type Item = { escritorio_id: string; origem: Origem; ref_id: string; nivel: Nivel; dado: Dado | null; para: Para[] }

async function enviarLote(sb: ReturnType<typeof adm>) {
  const lote = await sb.rpc('google_agenda_lote', { p_limite: 100 })
  const itens = (lote.data ?? []) as Item[]
  const tokens = new Map<string, string | null>()
  let enviados = 0
  for (const it of itens) {
    const corpo = corpoEvento(it.origem, it.ref_id, it.dado, it.nivel, `${APP}/agenda`)
    const assinatura = corpo ? await sha256(textoAssinatura(corpo)) : null
    for (const p of it.para) {
      if (corpo && assinatura === p.assinatura) continue
      const chave = `${it.escritorio_id}|${p.email}`
      if (!tokens.has(chave)) {
        const c = await sb.rpc('google_agenda_conta_servidor', { p_escritorio: it.escritorio_id, p_email: p.email })
        const refresh = (c.data as { refresh?: string } | null)?.refresh
        const t = refresh ? await tokenDeAcesso(refresh) : { perdido: true }
        if (!t.token) await sb.rpc('google_agenda_erro', { p_escritorio: it.escritorio_id, p_email: p.email, p_erro: t.perdido ? 'O Google pediu para conectar de novo.' : 'O Google não respondeu. Tentamos de novo em seguida.', p_desligar: !!t.perdido })
        tokens.set(chave, t.token ?? null)
      }
      const token = tokens.get(chave)
      if (!token) continue
      const h = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
      const cal = encodeURIComponent(p.calendario_id)
      if (!corpo) {
        if (p.evento_id) {
          const r = await fetch(`${API}/calendars/${cal}/events/${encodeURIComponent(p.evento_id)}`, { method: 'DELETE', headers: h })
          if (r.ok || r.status === 404 || r.status === 410) await sb.rpc('google_agenda_evento_apagar', { p_escritorio: it.escritorio_id, p_email: p.email, p_origem: it.origem, p_ref: it.ref_id })
        }
        continue
      }
      let r = p.evento_id
        ? await fetch(`${API}/calendars/${cal}/events/${encodeURIComponent(p.evento_id)}`, { method: 'PUT', headers: h, body: JSON.stringify(corpo) })
        : null
      if (!r || r.status === 404 || r.status === 410) r = await fetch(`${API}/calendars/${cal}/events`, { method: 'POST', headers: h, body: JSON.stringify(corpo) })
      if (r.ok) {
        const ev = await r.json() as { id: string }
        await sb.rpc('google_agenda_evento_gravar', { p_escritorio: it.escritorio_id, p_email: p.email, p_origem: it.origem, p_ref: it.ref_id, p_evento: ev.id, p_assinatura: assinatura })
        enviados++
      } else if (r.status === 404) {
        // a pessoa apagou a agenda "HiAdv" no Google: desliga e pede para conectar de novo
        await sb.rpc('google_agenda_erro', { p_escritorio: it.escritorio_id, p_email: p.email, p_erro: 'A agenda HiAdv foi apagada no Google. Conecte de novo.', p_desligar: true })
        tokens.set(chave, null)
      } else {
        await sb.rpc('google_agenda_erro', { p_escritorio: it.escritorio_id, p_email: p.email, p_erro: `O Google recusou o envio (${r.status}).`, p_desligar: false })
      }
    }
  }
  return { itens: itens.length, enviados }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const sb = adm()
  const url = new URL(req.url)

  // 1) Volta do consentimento do Google
  if (req.method === 'GET') {
    const code = url.searchParams.get('code'), estado = url.searchParams.get('state')
    if (!code || !estado) return voltar(url.searchParams.get('error') === 'access_denied' ? 'cancelado' : 'erro')
    const ped = await sb.rpc('google_agenda_pedido_usar', { p_hash: await sha256(estado) })
    const quem = ped.data as { escritorio_id: string; email: string } | null
    if (!quem) return voltar('expirou')
    const t = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: CLIENT_ID, client_secret: CLIENT_SECRET, redirect_uri: VOLTA, grant_type: 'authorization_code' }),
    })
    if (!t.ok) return voltar('erro')
    const tk = await t.json() as { access_token: string; refresh_token?: string; id_token?: string; scope?: string }
    if (!tk.refresh_token || !(tk.scope ?? '').includes('calendar.app.created')) return voltar('permissao')
    const c = await fetch(`${API}/calendars`, { method: 'POST', headers: { Authorization: `Bearer ${tk.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ summary: 'HiAdv', description: 'Compromissos enviados pelo HiAdv. Mudanças feitas aqui não voltam para o HiAdv.', timeZone: 'America/Sao_Paulo' }) })
    if (!c.ok) return voltar('erro')
    const cal = await c.json() as { id: string }
    const g = await sb.rpc('google_agenda_conta_gravar', { p_escritorio: quem.escritorio_id, p_email: quem.email, p_google_email: emailDoIdToken(tk.id_token), p_calendario: cal.id, p_refresh: tk.refresh_token })
    return voltar(g.error ? 'erro' : 'ok')
  }

  let corpo: Record<string, unknown> = {}
  try { corpo = await req.json() } catch { corpo = {} }

  // 2) Agendador: segredo próprio, nunca o service_role
  if (corpo.agendado) {
    if (!AGENDA || req.headers.get('x-hiadv-agenda') !== AGENDA) return resp({ ok: false }, 401)
    return resp({ ok: true, ...(await enviarLote(sb)) })
  }

  // 3) Pessoa logada
  const auth = req.headers.get('Authorization') || ''
  if (!auth.startsWith('Bearer ')) return resp({ ok: false, erro: 'Entre no HiAdv.' }, 401)
  const usr = createClient(URL_SB, ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } })
  const eu = (await usr.rpc('google_agenda_eu')).data as { escritorio_id: string; email: string } | null
  if (!eu) return resp({ ok: false, erro: 'Sem acesso.' }, 403)
  if (!CLIENT_ID || !CLIENT_SECRET) return resp({ ok: false, erro: 'A conexão com o Google ainda não foi configurada pela equipe HiAdv.' })

  if (corpo.acao === 'conectar') {
    const estado = [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, '0')).join('')
    await sb.rpc('google_agenda_pedido_gravar', { p_escritorio: eu.escritorio_id, p_email: eu.email, p_hash: await sha256(estado) })
    return resp({ ok: true, url: urlConsentimento(CLIENT_ID, VOLTA, estado) })
  }

  if (corpo.acao === 'desligar') {
    const c = (await sb.rpc('google_agenda_conta_servidor', { p_escritorio: eu.escritorio_id, p_email: eu.email })).data as { refresh?: string; calendario_id?: string } | null
    if (c?.refresh) {
      if (corpo.remover && c.calendario_id) {
        const t = await tokenDeAcesso(c.refresh)
        if (t.token) await fetch(`${API}/calendars/${encodeURIComponent(c.calendario_id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${t.token}` } })
      }
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(c.refresh)}`, { method: 'POST' })
    }
    await sb.rpc('google_agenda_conta_apagar', { p_escritorio: eu.escritorio_id, p_email: eu.email })
    return resp({ ok: true })
  }

  return resp({ ok: false, erro: 'Ação desconhecida.' }, 400)
})
