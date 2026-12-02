// Função "mp-documento": o cliente envia, pelo Meu Processo, o documento que o escritório pediu.
// Sem login: o link pessoal (token) identifica o cliente; tudo é conferido no banco (mp_pendencia_validar/receber).
// Os arquivos vão para o bucket privado "documentos-clientes", na pasta {cliente}/pendencias/{pedido}/, sem link público.
// POST multipart: token, pendencia, arquivo (1 a 10 arquivos; JPG, PNG, WEBP, HEIC ou PDF; até 15 MB cada).
import { createClient } from 'jsr:@supabase/supabase-js@2'

const URL_SB = Deno.env.get('SUPABASE_URL')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const resp = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } })

export const TIPOS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heic', 'application/pdf': 'pdf' }
export const MAX_BYTES = 15 * 1024 * 1024
export const MAX_ARQUIVOS = 10
/** Nome que o app monta ("aaaa_mm_dd - Nome do documento.pdf"); qualquer outro vira "Página N". */
export function nomeSeguro(nome: string, tipo: string, i: number): string {
  const limpo = nome.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim()
  if (tipo === 'application/pdf' && /^\d{4}_\d{2}_\d{2} - .{1,80}\.pdf$/.test(limpo)) return limpo
  return `Página ${i + 1}.${TIPOS[tipo]}`
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** Confere o conteúdo pelos primeiros bytes, não só pelo tipo declarado (evita arquivo disfarçado). */
export function tipoReal(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png'
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'application/pdf'
  const t = new TextDecoder().decode(b.slice(0, 12))
  if (t.startsWith('RIFF') && t.slice(8, 12) === 'WEBP') return 'image/webp'
  if (t.slice(4, 8) === 'ftyp' && /heic|heix|hevc|mif1|msf1/.test(new TextDecoder().decode(b.slice(8, 12)))) return 'image/heic'
  return null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resp({ ok: false, erro: 'Método não permitido.' }, 405)
  let form: FormData
  try { form = await req.formData() } catch { return resp({ ok: false, erro: 'Envio inválido.' }, 400) }
  const token = String(form.get('token') ?? '')
  const pendencia = String(form.get('pendencia') ?? '')
  const arquivos = form.getAll('arquivo').filter((x): x is File => x instanceof File)
  if (!/^[0-9a-f]{64}(\.[0-9a-f]{48})?$/.test(token) || !UUID.test(pendencia)) return resp({ ok: false, erro: 'Link ou pedido inválido.' }, 400)
  if (!arquivos.length) return resp({ ok: false, erro: 'Escolha ao menos uma foto ou arquivo.' }, 400)
  if (arquivos.length > MAX_ARQUIVOS) return resp({ ok: false, erro: `Envie até ${MAX_ARQUIVOS} páginas de cada vez.` }, 400)

  const sb = createClient(URL_SB, SERVICE, { auth: { persistSession: false } })
  const v = await sb.rpc('mp_pendencia_validar', { p_token: token, p_pendencia: pendencia })
  const ok = v.data as { ok?: boolean; erro?: string; cliente?: string } | null
  if (v.error || !ok?.ok || !ok.cliente) return resp({ ok: false, erro: ok?.erro ?? 'Não foi possível conferir o seu link.' }, 403)

  const gravados: { caminho: string; nome: string; tipo: string; tamanho: number }[] = []
  for (const [i, f] of arquivos.entries()) {
    if (f.size <= 0 || f.size > MAX_BYTES) return resp({ ok: false, erro: `A página ${i + 1} passou de 15 MB. Tire a foto de novo, um pouco mais longe.` }, 400)
    const bytes = new Uint8Array(await f.arrayBuffer())
    const tipo = tipoReal(bytes)
    if (!tipo || !TIPOS[tipo]) return resp({ ok: false, erro: `A página ${i + 1} não é foto nem PDF. Envie JPG, PNG, HEIC ou PDF.` }, 400)
    const caminho = `${ok.cliente}/pendencias/${pendencia}/${crypto.randomUUID()}.${TIPOS[tipo]}`
    const up = await sb.storage.from('documentos-clientes').upload(caminho, bytes, { contentType: tipo, upsert: false })
    if (up.error) {
      if (gravados.length) await sb.storage.from('documentos-clientes').remove(gravados.map((g) => g.caminho))
      return resp({ ok: false, erro: 'Não conseguimos guardar o arquivo. Tente de novo em instantes.' }, 500)
    }
    gravados.push({ caminho, nome: nomeSeguro(f.name, tipo, i), tipo, tamanho: f.size })
  }
  const r = await sb.rpc('mp_pendencia_receber', { p_token: token, p_pendencia: pendencia, p_arquivos: gravados })
  const res = r.data as { ok?: boolean; erro?: string; arquivos?: number } | null
  if (r.error || !res?.ok) {
    await sb.storage.from('documentos-clientes').remove(gravados.map((g) => g.caminho))
    return resp({ ok: false, erro: res?.erro ?? 'Não foi possível registrar o envio.' }, 400)
  }
  return resp({ ok: true, arquivos: res.arquivos })
})
