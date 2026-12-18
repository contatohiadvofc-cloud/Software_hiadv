// Função "indices": uma vez por mês, o agendador busca INPC e Selic no SGS do Banco Central e grava no quadro
// public.indices_mensais (hiadv75). Só o agendador chama (cabeçalho x-hiadv-agenda); não há dado de escritório aqui.
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { lerSgs, SERIES_SGS, urlSgs } from './nucleo.ts'

const URL_SB = Deno.env.get('SUPABASE_URL')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const AGENDA = Deno.env.get('HIADV_AGENDA_SEGREDO') || ''
const resp = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return resp({ ok: false }, 405)
  if (!AGENDA || req.headers.get('x-hiadv-agenda') !== AGENDA) return resp({ ok: false }, 401)
  const sb = createClient(URL_SB, SERVICE, { auth: { persistSession: false } })
  const ate = new Date(); const de = new Date(Date.UTC(ate.getUTCFullYear() - 1, ate.getUTCMonth(), 1))
  const feito: Record<string, number | string> = {}
  for (const [serie, codigo] of Object.entries(SERIES_SGS)) {
    const r = await fetch(urlSgs(codigo, de, ate), { headers: { Accept: 'application/json', 'User-Agent': 'HiAdv' } }).catch(() => null)
    if (!r?.ok) { feito[serie] = 'falhou'; continue }
    const linhas = lerSgs(await r.json().catch(() => null))
    if (!linhas.length) { feito[serie] = 0; continue }
    const g = await sb.from('indices_mensais').upsert(linhas.map((l) => ({ serie, ...l, fonte: `BCB SGS ${codigo}`, obtido_em: new Date().toISOString() })), { onConflict: 'serie,competencia' })
    feito[serie] = g.error ? 'falhou' : linhas.length
  }
  return resp({ ok: true, feito })
})
