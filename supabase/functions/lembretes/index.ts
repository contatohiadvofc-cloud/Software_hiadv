// Função "lembretes" do HiAdv: manda pelo WhatsApp os lembretes de perícia e audiência (7 dias, 1 dia e no dia).
// Só o agendador chama (cabeçalho x-hiadv-agenda = HIADV_AGENDA_SEGREDO). Nenhuma ação de usuário passa por aqui.
// Quem decide o que mandar é o banco (lembretes_whatsapp_pendentes, docs/sql/hiadv63): escritório ligou,
// cliente aceitou no Meu Processo, WhatsApp conectado e lembrete ainda não registrado.
// A credencial do WhatsApp é a mesma do conector do escritório (cofre), lida só aqui, com service_role do ambiente.
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { envioModelo, erroDaMeta, type Pendente } from './nucleo.ts'

const URL_SB = Deno.env.get('SUPABASE_URL')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const AGENDA = Deno.env.get('HIADV_AGENDA_SEGREDO') || ''

const resp = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { 'Content-Type': 'application/json' } })

type Cred = { phone: string; token: string } | null
async function credencial(sb: ReturnType<typeof createClient>, esc: string): Promise<Cred> {
  const r = await sb.rpc('conector_credencial_servidor', { p_escritorio: esc, p_conector: 'whatsapp' })
  const d = r.data as { segredo?: string; config?: Record<string, string> } | null
  if (r.error || !d) return null
  let s: Record<string, string> = {}
  try { s = d.segredo ? JSON.parse(d.segredo) : {} } catch { s = {} }
  return s.token && d.config?.phone_number_id ? { phone: d.config.phone_number_id, token: s.token } : null
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return resp({ ok: false }, 405)
  if (!AGENDA || req.headers.get('x-hiadv-agenda') !== AGENDA) return resp({ ok: false }, 401)
  const sb = createClient(URL_SB, SERVICE, { auth: { persistSession: false } })
  const lista = await sb.rpc('lembretes_whatsapp_pendentes')
  if (lista.error) return resp({ ok: false, erro: 'Lista indisponível.' }, 500)
  const creds = new Map<string, Cred>()
  let enviados = 0, falhas = 0
  for (const p of (lista.data ?? []) as Pendente[]) {
    if (!creds.has(p.escritorio_id)) creds.set(p.escritorio_id, await credencial(sb, p.escritorio_id).catch(() => null))
    const c = creds.get(p.escritorio_id)
    let ok = false, wa: string | null = null, erro: string | null = null
    if (!c) erro = 'WhatsApp do escritório sem token.'
    else {
      try {
        const ch = envioModelo(c.phone, c.token, p)
        const r = await fetch(ch.url, ch.init)
        const d = await r.json().catch(() => null)
        ok = r.ok
        wa = (d as { messages?: { id?: string }[] } | null)?.messages?.[0]?.id ?? null
        if (!ok) erro = erroDaMeta(d, r.status)
      } catch (e) { erro = (e as Error).message }
    }
    await sb.rpc('lembrete_registrar', { p_escritorio: p.escritorio_id, p_cliente: p.cliente_id, p_origem: p.origem, p_ref: p.ref, p_data_hora: p.data_hora, p_marco: p.marco, p_ok: ok, p_wa_id: wa, p_erro: erro })
    if (ok) enviados++; else falhas++
  }
  return resp({ ok: true, enviados, falhas })
})
