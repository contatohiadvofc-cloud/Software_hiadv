// Função "lembretes" do HiAdv: manda pelo WhatsApp os lembretes de perícia e audiência (7 dias, 1 dia e no dia).
// Só o agendador chama (cabeçalho x-hiadv-agenda = HIADV_AGENDA_SEGREDO). Nenhuma ação de usuário passa por aqui.
// Quem decide o que mandar é o banco (lembretes_whatsapp_pendentes, docs/sql/hiadv63): escritório ligou,
// cliente aceitou no Meu Processo, provedor pronto e lembrete ainda não registrado.
// Dois provedores, sempre com o modelo aprovado pela Meta (nunca texto livre):
//   meta        Cloud API com a credencial do conector WhatsApp do escritório (cofre)
//   conversapp  API do Conversapp (WTS Chat) com a chave salva em Configurações (cofre)
// As credenciais são lidas só aqui, com service_role do ambiente. Esta função não mexe na "conectores".
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { canalDoNumero, ehIdDeCanal, envioConversapp, envioModelo, erroDaMeta, erroDoConversapp, lerModelosConversapp, listaCanaisConversapp, listaModelosConversapp, type Pendente } from './nucleo.ts'

const URL_SB = Deno.env.get('SUPABASE_URL')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const AGENDA = Deno.env.get('HIADV_AGENDA_SEGREDO') || ''

const resp = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { 'Content-Type': 'application/json' } })
type Sb = ReturnType<typeof createClient>
type Resultado = { ok: boolean; wa: string | null; erro: string | null }

async function credMeta(sb: Sb, esc: string): Promise<{ phone: string; token: string } | null> {
  const r = await sb.rpc('conector_credencial_servidor', { p_escritorio: esc, p_conector: 'whatsapp' })
  const d = r.data as { segredo?: string; config?: Record<string, string> } | null
  if (r.error || !d) return null
  let s: Record<string, string> = {}
  try { s = d.segredo ? JSON.parse(d.segredo) : {} } catch { s = {} }
  return s.token && d.config?.phone_number_id ? { phone: d.config.phone_number_id, token: s.token } : null
}

async function credConversapp(sb: Sb, esc: string): Promise<{ chave: string; canal: string } | null> {
  const r = await sb.rpc('lembretes_conversapp_credencial', { p_escritorio: esc })
  const d = r.data as { chave?: string; canal?: string } | null
  if (r.error || !d?.chave || !d.canal) return null
  if (ehIdDeCanal(d.canal)) return { chave: d.chave, canal: d.canal }
  // informado o número: acha o id do canal na conta do Conversapp
  const ch = listaCanaisConversapp(d.chave)
  const lr = await fetch(ch.url, ch.init)
  const id = lr.ok ? canalDoNumero(await lr.json().catch(() => null), d.canal) : null
  return id ? { chave: d.chave, canal: id } : null
}

async function idModeloConversapp(chave: string, canal: string, nome: string): Promise<string | null> {
  for (let pagina = 1; pagina <= 20; pagina++) {
    const ch = listaModelosConversapp(chave, canal, pagina)
    const r = await fetch(ch.url, ch.init)
    if (!r.ok) return null
    const { id, mais } = lerModelosConversapp(await r.json().catch(() => null), nome)
    if (id || !mais) return id
  }
  return null
}

async function enviarMeta(sb: Sb, p: Pendente, cache: Map<string, unknown>): Promise<Resultado> {
  const k = `meta:${p.escritorio_id}`
  if (!cache.has(k)) cache.set(k, await credMeta(sb, p.escritorio_id).catch(() => null))
  const c = cache.get(k) as Awaited<ReturnType<typeof credMeta>>
  if (!c) return { ok: false, wa: null, erro: 'WhatsApp do escritório sem token.' }
  const ch = envioModelo(c.phone, c.token, p)
  const r = await fetch(ch.url, ch.init)
  const d = await r.json().catch(() => null)
  return { ok: r.ok, wa: (d as { messages?: { id?: string }[] } | null)?.messages?.[0]?.id ?? null, erro: r.ok ? null : erroDaMeta(d, r.status) }
}

async function enviarConversapp(sb: Sb, p: Pendente, cache: Map<string, unknown>): Promise<Resultado> {
  const k = `cv:${p.escritorio_id}`
  if (!cache.has(k)) cache.set(k, await credConversapp(sb, p.escritorio_id).catch(() => null))
  const c = cache.get(k) as Awaited<ReturnType<typeof credConversapp>>
  if (!c) return { ok: false, wa: null, erro: 'Conversapp: chave recusada ou número não encontrado na conta.' }
  const km = `cvm:${p.escritorio_id}:${p.modelo}`
  if (!cache.has(km)) cache.set(km, await idModeloConversapp(c.chave, c.canal, p.modelo).catch(() => null))
  const modeloId = cache.get(km) as string | null
  if (!modeloId) return { ok: false, wa: null, erro: `Modelo ${p.modelo} não encontrado no Conversapp.` }
  const ch = envioConversapp(c.chave, c.canal, modeloId, p)
  const r = await fetch(ch.url, ch.init)
  const d = await r.json().catch(() => null)
  const id = (d as { id?: unknown } | null)?.id
  return { ok: r.ok, wa: typeof id === 'string' ? id : null, erro: r.ok ? null : erroDoConversapp(d, r.status) }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return resp({ ok: false }, 405)
  if (!AGENDA || req.headers.get('x-hiadv-agenda') !== AGENDA) return resp({ ok: false }, 401)
  const sb = createClient(URL_SB, SERVICE, { auth: { persistSession: false } })
  const lista = await sb.rpc('lembretes_whatsapp_pendentes')
  if (lista.error) return resp({ ok: false, erro: 'Lista indisponível.' }, 500)
  const cache = new Map<string, unknown>()
  let enviados = 0, falhas = 0
  for (const p of (lista.data ?? []) as Pendente[]) {
    let r: Resultado
    try { r = p.provedor === 'conversapp' ? await enviarConversapp(sb, p, cache) : await enviarMeta(sb, p, cache) }
    catch (e) { r = { ok: false, wa: null, erro: (e as Error).message } }
    await sb.rpc('lembrete_registrar', { p_escritorio: p.escritorio_id, p_cliente: p.cliente_id, p_origem: p.origem, p_ref: p.ref, p_data_hora: p.data_hora, p_marco: p.marco, p_ok: r.ok, p_wa_id: r.wa, p_erro: r.erro })
    if (r.ok) enviados++; else falhas++
  }
  return resp({ ok: true, enviados, falhas })
})
