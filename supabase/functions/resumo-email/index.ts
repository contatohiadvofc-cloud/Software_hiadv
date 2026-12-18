// Função "resumo-email": envia o resumo do dia (7h, dias úteis) e o relatório semanal (segunda, 7h) pelo Resend.
// Dois jeitos de chamar:
//  - Agendador (pg_cron + hiadv66_disparar): cabeçalho x-hiadv-segredo igual a HIADV_RESUMO_SEGREDO e corpo { tipo }.
//  - Pessoa logada: { acao: 'teste', tipo } manda a própria prévia só para o próprio e-mail, uma vez por tipo por dia.
// Secrets: RESEND_API_KEY, HIADV_RESUMO_SEGREDO, HIADV_APP_URL (opcional) e RESUMO_REMETENTE (opcional).
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { emailDaSemana, emailDoDia, hojeBrasilia, lerRelatorioSemana, lerResumoDia, segundaPassada, type Email } from './nucleo.ts'

const URL_SB = Deno.env.get('SUPABASE_URL')!
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const RESEND = Deno.env.get('RESEND_API_KEY') ?? ''
const SEGREDO = Deno.env.get('HIADV_RESUMO_SEGREDO') ?? ''
const APP = Deno.env.get('HIADV_APP_URL') ?? 'https://hiadv.com.br/app.html'
const REMETENTE = Deno.env.get('RESUMO_REMETENTE') ?? 'HiAdv <resumo@hiadv.com.br>'
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const resp = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } })

function iguais(a: string, b: string) {
  if (!a || a.length !== b.length) return false
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0
}

async function enviar(para: string, e: Email): Promise<string | null> {
  if (!RESEND) return 'RESEND_API_KEY não cadastrada.'
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${RESEND}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: REMETENTE, to: [para], subject: e.assunto, html: e.html, text: e.texto }),
  }).catch(() => null)
  if (!r) return 'Sem conexão com o Resend.'
  if (r.ok) return null
  const j = await r.json().catch(() => null) as { message?: string } | null
  return `Resend ${r.status}: ${j?.message ?? 'erro'}`
}

const montar = (tipo: string, dados: unknown): Email | null => {
  if (tipo === 'semanal') { const r = lerRelatorioSemana(dados); return r && emailDaSemana(r, APP) }
  const d = lerResumoDia(dados); return d && emailDoDia(d, APP)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resp({ ok: false }, 405)
  const corpo = await req.json().catch(() => ({})) as { tipo?: string; acao?: string }
  const tipo = corpo.tipo === 'semanal' ? 'semanal' : corpo.tipo === 'diario' ? 'diario' : null
  if (!tipo) return resp({ ok: false, erro: 'Tipo inválido.' }, 400)

  // Agendador
  const seg = req.headers.get('x-hiadv-segredo')
  if (seg !== null) {
    if (!iguais(SEGREDO, seg)) return resp({ ok: false }, 401)
    const sb = createClient(URL_SB, SERVICE, { auth: { persistSession: false } })
    const hoje = hojeBrasilia()
    const fila = await sb.rpc('hiadv66_fila', { p_tipo: tipo, p_ref: hoje })
    if (fila.error) return resp({ ok: false, erro: 'Fila indisponível.' }, 500)
    let enviados = 0, falhas = 0
    for (const p of (fila.data ?? []) as { escritorio_id: string; email: string }[]) {
      const dados = tipo === 'semanal'
        ? await sb.rpc('hiadv66_semana', { p_esc: p.escritorio_id, p_inicio: segundaPassada(hoje) })
        : await sb.rpc('hiadv66_dia', { p_esc: p.escritorio_id, p_email: p.email, p_dia: hoje })
      const e = dados.error ? null : montar(tipo, dados.data)
      const erro = e ? await enviar(p.email, e) : 'Sem dados para montar o e-mail.'
      await sb.rpc('hiadv66_registrar', { p_esc: p.escritorio_id, p_email: p.email, p_tipo: tipo, p_ref: hoje, p_ok: !erro, p_erro: erro })
      if (erro) falhas++; else enviados++
    }
    return resp({ ok: true, enviados, falhas })
  }

  // Pessoa logada: teste para o próprio e-mail
  const auth = req.headers.get('Authorization') || ''
  if (!auth.startsWith('Bearer ')) return resp({ ok: false, erro: 'Entre no HiAdv.' }, 401)
  if (corpo.acao !== 'teste') return resp({ ok: false, erro: 'Pedido inválido.' }, 400)
  const usr = createClient(URL_SB, ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } })
  const eu = (await usr.auth.getUser()).data.user?.email?.toLowerCase()
  if (!eu) return resp({ ok: false, erro: 'Entre no HiAdv.' }, 401)
  const previa = await usr.rpc('hiadv_resumo_previa', { p_tipo: tipo })
  const ok = previa.data as { ok?: boolean; erro?: string } | null
  if (previa.error || ok?.ok === false) return resp({ ok: false, erro: ok?.erro ?? 'Não deu para montar a prévia.' })
  const e = montar(tipo, previa.data)
  if (!e) return resp({ ok: false, erro: 'Não deu para montar a prévia.' })
  const reserva = await usr.rpc('hiadv_resumo_teste_reservar', { p_tipo: tipo })
  if (reserva.error) return resp({ ok: false, erro: 'Não deu para registrar o teste.' })
  if (reserva.data !== true) return resp({ ok: false, erro: 'Você já recebeu o teste de hoje. Tente amanhã.' })
  const erro = await enviar(eu, { ...e, assunto: `[Teste] ${e.assunto}` })
  return resp(erro ? { ok: false, erro: 'O e-mail não saiu. Confira a configuração do envio.' } : { ok: true })
})
