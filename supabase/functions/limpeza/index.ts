// Função "limpeza" do HiAdv: apaga de vez os escritórios de teste excluídos na Central há 90 dias (docs/sql/hiadv85).
// Só o agendador chama (cabeçalho x-hiadv-agenda = HIADV_AGENDA_SEGREDO), uma vez por dia. Nenhuma ação de usuário passa por aqui.
// Ordem: arquivos do Storage (pela API, que o banco não deixa apagar por SQL) e depois os dados e logins (limpeza_apagar_escritorio).
// Quem decide o que apagar é o banco: só escritório excluído, com o prazo vencido e sem nenhum pagamento.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const URL_SB = Deno.env.get('SUPABASE_URL')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const AGENDA = Deno.env.get('HIADV_AGENDA_SEGREDO') || ''
const resp = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return resp({ ok: false }, 405)
  if (!AGENDA || req.headers.get('x-hiadv-agenda') !== AGENDA) return resp({ ok: false }, 401)
  const sb = createClient(URL_SB, SERVICE, { auth: { persistSession: false } })

  const v = await sb.rpc('limpeza_escritorios_vencidos')
  if (v.error) return resp({ ok: false, erro: v.error.message }, 500)
  const ids = ((v.data ?? []) as string[]).filter((x) => /^[0-9a-f-]{36}$/.test(String(x)))
  const feitos: { id: string; arquivos: number; ok: boolean; erro?: string }[] = []

  for (const id of ids) {
    let arquivos = 0
    const a = await sb.rpc('limpeza_arquivos', { p_esc: id })
    if (a.error) { feitos.push({ id, arquivos, ok: false, erro: a.error.message }); continue }
    const porBalde = new Map<string, string[]>()
    for (const f of (a.data ?? []) as { bucket: string; nome: string }[]) {
      if (!f.nome.startsWith(`${id}/`)) continue // conferência dupla: só o que é do escritório
      porBalde.set(f.bucket, [...(porBalde.get(f.bucket) ?? []), f.nome])
    }
    let falhou = false
    for (const [balde, nomes] of porBalde) {
      for (let i = 0; i < nomes.length; i += 100) {
        const r = await sb.storage.from(balde).remove(nomes.slice(i, i + 100))
        if (r.error) { falhou = true; break }
        arquivos += r.data?.length ?? 0
      }
    }
    // Se algum arquivo não saiu, tenta de novo amanhã antes de apagar os dados (senão o arquivo fica sem dono).
    if (falhou) { feitos.push({ id, arquivos, ok: false, erro: 'Arquivos não saíram; tenta de novo amanhã.' }); continue }
    const d = await sb.rpc('limpeza_apagar_escritorio', { p_esc: id })
    const ok = !d.error && (d.data as { ok?: boolean } | null)?.ok === true
    feitos.push({ id, arquivos, ok, erro: ok ? undefined : d.error?.message ?? String((d.data as { erro?: string } | null)?.erro ?? '') })
  }
  return resp({ ok: feitos.every((f) => f.ok), feitos })
})
