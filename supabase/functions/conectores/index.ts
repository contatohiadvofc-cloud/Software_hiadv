// Função "conectores" do HiAdv: testa, captura e usa as integrações que o PRÓPRIO escritório conectou.
// Credenciais ficam no Supabase Vault (docs/sql/hiadv31-conectores.sql) e só são lidas aqui, com service_role do ambiente.
// Ações:
//   POST {acao:'testar', conector}            ADM/fundador: testa a credencial e registra o resultado
//   POST {acao:'capturar', conector}          ADM/fundador: busca intimações agora (DJEN, Escavador, JUDIT)
//   POST {acao:'importar_csv', texto}         quem pode criar em Publicações: importa planilha
//   POST {acao:'conversar', pergunta}         quem pode usar a IA: pergunta à IA do escritório com contexto restrito
//   POST {agendado:true} + x-hiadv-agenda     agendador: captura de todos os escritórios com conector ativo
//   POST ?w=<token> (webhook/e-mail)          sem login: o token identifica o escritório (só o hash fica no banco)
//   GET/POST ?w=<token> (WhatsApp da Meta)     verificação do webhook (hub.challenge) e mensagens recebidas, com assinatura conferida
//   POST ?w=<token> (aviso do Asaas)          pagamento das parcelas; o cabeçalho asaas-access-token precisa ser o mesmo token
//   POST {acao:'asaas_cobrar', lancamento}    quem pode editar o Financeiro: boleto + Pix da parcela no Asaas do escritório
//   POST {acao:'asaas_cancelar', cobranca}    quem pode editar o Financeiro: cancela no Asaas o boleto em aberto
//   POST {acao:'asaas_nota', lancamento}      quem pode editar o Financeiro: agenda a NFS-e da parcela recebida (hiadv70)
//   POST {acao:'asaas_nota_cancelar', nota}   quem pode editar o Financeiro: pede ao Asaas o cancelamento da nota
import { createClient } from 'jsr:@supabase/supabase-js@2'
import {
  buscarDjen, buscarEscavador, buscarJudit, chamadaIA, contextoSeguro, lerCsv, lerOab, mensagemConversa, normalizarEmail,
  normalizarWebhook, normalizarWhatsapp, normalizarCaptacao, envioWhatsapp, idEnviado, passoChatbot, type EstadoBot, type RoteiroBot, assinaturaMetaValida, REGRAS_IA, testarDjen, testarEscavador, testarIA, testarJudit, textoDaIA,
  type ItemPublicacao, type ProvedorIA, type ResultadoTeste, REGRAS_REDATORA, mensagemRedatora, assinarCorpo, numeroProtocolo, urlBaseSegura, ordenarJuntada, preferenciasProtocolo,
  baseAsaas, corpoClienteEscritorio, corpoCobrancaEscritorio, erroAsaasEscritorio, lerEventoAsaas, lerPagamento, testarAsaas, tokenAsaasConfere, type PagadorEscritorio,
  corpoNotaEscritorio, lerNota, lerEventoNota, type NotaAsaas,
} from './nucleo.ts'

const URL_SB = Deno.env.get('SUPABASE_URL')!
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const AGENDA = Deno.env.get('HIADV_AGENDA_SEGREDO') || ''

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' }
const resp = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } })
const adm = () => createClient(URL_SB, SERVICE, { auth: { persistSession: false } })

const IA: Record<string, ProvedorIA> = { ia_openai: 'openai', ia_compat: 'openai_compat', ia_anthropic: 'anthropic', ia_gemini: 'gemini' }

type Cred = { segredo: Record<string, string>; config: Record<string, string> }
async function credencial(sb: ReturnType<typeof adm>, esc: string, conector: string): Promise<Cred | null> {
  const r = await sb.rpc('conector_credencial_servidor', { p_escritorio: esc, p_conector: conector })
  if (r.error || !r.data) return null
  const d = r.data as { segredo?: string; config?: Record<string, string> }
  let segredo: Record<string, string> = {}
  try { segredo = d.segredo ? JSON.parse(d.segredo) : {} } catch { segredo = {} }
  return { segredo, config: d.config ?? {} }
}

async function sha256(t: string) {
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
}

async function gravar(sb: ReturnType<typeof adm>, esc: string, fonte: string, itens: ItemPublicacao[]) {
  if (!itens.length) return { inseridas: 0, duplicadas: 0, sem_processo: 0 }
  const r = await sb.rpc('conector_publicacoes_gravar', { p_escritorio: esc, p_fonte: fonte, p_itens: itens })
  if (r.error) throw new Error('Não foi possível gravar as publicações.')
  return r.data
}

/** Envia um texto pelo WhatsApp do escritório e registra na conversa do atendimento. */
async function enviarWhatsapp(sb: ReturnType<typeof adm>, esc: string, c: Cred, lead: string, para: string, texto: string, autor: string): Promise<boolean> {
  let ch
  try { ch = envioWhatsapp(c.config.phone_number_id ?? '', c.segredo.token ?? '', para, texto) } catch { return false }
  const r = await fetch(ch.url, ch.init).catch(() => null)
  if (!r || !r.ok) return false
  const id = idEnviado(await r.json().catch(() => null))
  await sb.rpc('conector_whatsapp_registrar_saida', { p_escritorio: esc, p_lead: lead, p_texto: texto, p_wa_id: id ?? '', p_autor: autor })
  return true
}

async function asaas(ambiente: string, chave: string, caminho: string, metodo: 'GET' | 'POST' | 'DELETE' = 'GET', corpo?: unknown) {
  const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 20000)
  const r = await fetch(`${baseAsaas(ambiente)}${caminho}`, { method: metodo, signal: ctrl.signal, headers: { access_token: chave, 'Content-Type': 'application/json', 'User-Agent': 'HiAdv' }, body: corpo ? JSON.stringify(corpo) : undefined }).catch(() => null)
  clearTimeout(tm)
  if (!r) return { ok: false, status: 0, dados: null as unknown }
  return { ok: r.ok, status: r.status, dados: await r.json().catch(() => null) as unknown }
}

/** Boleto + Pix da parcela no Asaas do escritório. A cobrança já foi travada pelo banco ("emitindo"), com permissão e plano conferidos. */
async function emitirAsaas(sb: ReturnType<typeof adm>, cobranca: string) {
  const ctx = await sb.rpc('conector_asaas_contexto', { p_cobranca: cobranca })
  const d = ctx.data as { cobranca: string; escritorio: string; ambiente: string; status: string; valor: number; vencimento: string; titulo: string; escritorio_nome: string; pagador: PagadorEscritorio } | null
  if (ctx.error || !d?.cobranca || d.status !== 'emitindo') return { ok: false, erro: 'Cobrança não encontrada.' }
  const falhar = async (erro: string) => { await sb.rpc('conector_asaas_gravar', { p_cobranca: cobranca, p_ok: false, p_dados: {}, p_erro: erro }); return { ok: false, erro } }
  const c = await credencial(sb, d.escritorio, 'asaas')
  const chave = c?.segredo.chave ?? ''
  if (!chave) return falhar('Cadastre a chave do Asaas em Integrações.')
  if ((c?.config.ambiente ?? '') !== d.ambiente) return falhar('O ambiente do Asaas mudou. Gere o boleto de novo.')
  const extra: Record<string, string> = {}
  let cliente = d.pagador.asaas_cliente ?? ''
  if (!/^cus_[A-Za-z0-9]{6,60}$/.test(cliente)) {
    let corpoCli
    try { corpoCli = corpoClienteEscritorio(d.pagador) } catch (e) { return falhar((e as Error).message) }
    const r = await asaas(d.ambiente, chave, '/customers', 'POST', corpoCli)
    const id = (r.dados as { id?: string } | null)?.id
    if (!r.ok || !id) return falhar(erroAsaasEscritorio(r.dados, r.status))
    cliente = id; extra.asaas_cliente = id
  }
  let corpoPg
  try { corpoPg = corpoCobrancaEscritorio({ cobranca, valor: Number(d.valor), vencimento: String(d.vencimento), titulo: d.titulo, escritorio_nome: d.escritorio_nome }, cliente) } catch (e) { return falhar((e as Error).message) }
  const p = await asaas(d.ambiente, chave, '/payments', 'POST', corpoPg)
  const pg = lerPagamento(p.dados)
  if (!p.ok || !pg) {
    if (extra.asaas_cliente) await sb.rpc('conector_asaas_gravar', { p_cobranca: cobranca, p_ok: false, p_dados: extra, p_erro: erroAsaasEscritorio(p.dados, p.status) })
    else await falhar(erroAsaasEscritorio(p.dados, p.status))
    return { ok: false, erro: erroAsaasEscritorio(p.dados, p.status) }
  }
  const linha = await asaas(d.ambiente, chave, `/payments/${pg.asaas_id}/identificationField`)
  const pix = await asaas(d.ambiente, chave, `/payments/${pg.asaas_id}/pixQrCode`)
  const dados = { ...extra, ...pg,
    linha_digitavel: String((linha.dados as { identificationField?: string } | null)?.identificationField ?? '').slice(0, 80) || null,
    pix_copia: String((pix.dados as { payload?: string } | null)?.payload ?? '').slice(0, 600) || null }
  await sb.rpc('conector_asaas_gravar', { p_cobranca: cobranca, p_ok: true, p_dados: dados, p_erro: null })
  return { ok: true, mensagem: 'Boleto e Pix gerados no Asaas.', link_fatura: pg.link_fatura }
}

/** NFS-e da parcela recebida no Asaas do escritório. A nota já foi travada pelo banco ("agendando"), com permissão, plano e tomador conferidos. */
async function emitirNota(sb: ReturnType<typeof adm>, nota: string) {
  const ctx = await sb.rpc('conector_nota_contexto', { p_nota: nota })
  const d = ctx.data as { nota: string; escritorio: string; ambiente: string; status: string; valor: number; descricao: string; iss: number; titulo: string;
    config: NotaAsaas['config'] & { ambiente?: string }; pagamento: string | null; tomador: PagadorEscritorio } | null
  if (ctx.error || !d?.nota || d.status !== 'agendando') return { ok: false, erro: 'Nota não encontrada.' }
  const falhar = async (erro: string, extra: Record<string, string> = {}) => { await sb.rpc('conector_nota_gravar', { p_nota: nota, p_ok: false, p_dados: extra, p_erro: erro }); return { ok: false, erro } }
  const c = await credencial(sb, d.escritorio, 'asaas')
  const chave = c?.segredo.chave ?? ''
  if (!chave) return falhar('Cadastre a chave do Asaas em Integrações.')
  if ((c?.config.ambiente ?? '') !== d.ambiente) return falhar('O ambiente do Asaas mudou. Emita a nota de novo.')
  const extra: Record<string, string> = {}
  let cliente: string | null = d.tomador.asaas_cliente ?? null
  if (!d.pagamento && !/^cus_[A-Za-z0-9]{6,60}$/.test(cliente ?? '')) {
    let corpoCli
    try { corpoCli = corpoClienteEscritorio(d.tomador) } catch (e) { return falhar((e as Error).message) }
    const r = await asaas(d.ambiente, chave, '/customers', 'POST', corpoCli)
    const id = (r.dados as { id?: string } | null)?.id
    if (!r.ok || !id) return falhar(erroAsaasEscritorio(r.dados, r.status))
    cliente = id; extra.asaas_cliente = id
  }
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
  let corpoNf
  try { corpoNf = corpoNotaEscritorio({ nota, valor: Number(d.valor), descricao: d.descricao, iss: Number(d.iss), titulo: d.titulo, hoje, pagamento: d.pagamento, config: d.config ?? {} }, cliente) }
  catch (e) { return falhar((e as Error).message, extra) }
  const r = await asaas(d.ambiente, chave, '/invoices', 'POST', corpoNf)
  const nf = lerNota(r.dados)
  if (!r.ok || !nf) return falhar(erroAsaasEscritorio(r.dados, r.status), extra)
  await sb.rpc('conector_nota_gravar', { p_nota: nota, p_ok: true, p_dados: { ...extra, asaas_id: nf.asaas_id }, p_erro: null })
  return { ok: true, mensagem: 'Nota agendada no Asaas. O número chega quando a prefeitura autorizar.' }
}

/** Chatbot de primeiro atendimento: só para contato novo, com o roteiro ligado e o token cadastrado. */
async function rodarChatbot(sb: ReturnType<typeof adm>, esc: string, c: Cred, item: { lead: string; telefone: string; texto: string | null; novo: boolean }) {
  if (!c.segredo.token) return
  const ctx = await sb.rpc('conector_chatbot_contexto', { p_escritorio: esc, p_lead: item.lead, p_novo: item.novo })
  const d = ctx.data as { roteiro: RoteiroBot; passo: string | null; respostas: Record<string, string>; tentativas: number } | null
  if (ctx.error || !d?.roteiro) return
  const estado: EstadoBot = { passo: d.passo, respostas: d.respostas ?? {}, tentativas: d.tentativas ?? 0 }
  const saida = passoChatbot(d.roteiro, estado, item.texto)
  const para = item.telefone.length <= 11 ? `55${item.telefone}` : item.telefone
  // Se a Meta recusar algum envio, o passo não avança: na próxima mensagem do contato o chatbot tenta de novo.
  for (const t of saida.enviar) if (!(await enviarWhatsapp(sb, esc, c, item.lead, para, t, 'chatbot'))) return
  await sb.rpc('conector_chatbot_gravar', { p_escritorio: esc, p_lead: item.lead, p_passo: saida.estado.passo, p_respostas: saida.estado.respostas,
    p_tentativas: saida.estado.tentativas, p_terminou: saida.terminou, p_resumo: saida.resumo })
}

/** Redatora: lê o contexto pelo token de uso único, chama a IA própria do escritório e grava o rascunho para revisão. */
async function rodarRedatora(sb: ReturnType<typeof adm>, token: string): Promise<{ ok: boolean; erro?: string; minuta?: string }> {
  if (!/^[a-f0-9]{48}$/.test(token)) return { ok: false }
  const r = await sb.rpc('conector_redatora_contexto', { p_token: token })
  const ctx = r.data as ({ fila: string; escritorio: string; ia: string | null } & Record<string, unknown>) | null
  if (r.error || !ctx?.fila) return { ok: false, erro: 'Pedido não encontrado.' }
  const falhar = async (erro: string) => { await sb.rpc('conector_redatora_gravar', { p_fila: ctx.fila, p_texto: null, p_erro: erro }); return { ok: false, erro } }
  if (!ctx.ia || !IA[ctx.ia]) return falhar('O escritório não tem IA própria ligada.')
  const c = await credencial(sb, ctx.escritorio, ctx.ia)
  if (!c) return falhar('Credencial da IA não encontrada.')
  let ch
  try { ch = chamadaIA({ provedor: IA[ctx.ia], chave: c.segredo.chave ?? '', modelo: c.config.modelo, baseUrl: c.config.base_url }, REGRAS_REDATORA, mensagemRedatora(ctx as never), 8000) } catch (e) { return falhar((e as Error).message) }
  const resp = await fetch(ch.url, ch.init).catch(() => null)
  if (!resp) return falhar('A IA não respondeu.')
  if (resp.status === 401 || resp.status === 403) return falhar('A chave da IA foi recusada.')
  if (resp.status === 429) return falhar('A conta da IA atingiu o limite.')
  if (!resp.ok) return falhar(`A IA respondeu ${resp.status}.`)
  const t = textoDaIA(IA[ctx.ia], await resp.json())
  const g = await sb.rpc('conector_redatora_gravar', { p_fila: ctx.fila, p_texto: t.texto, p_erro: null, p_entrada: t.entrada, p_saida: t.saida })
  const d = g.data as { ok?: boolean; minuta?: string } | null
  return d?.ok ? { ok: true, minuta: d.minuta } : { ok: false, erro: 'Não foi possível gravar o rascunho.' }
}

/** Envia a peça aprovada (depois das duas confirmações) para a automação de protocolo do escritório. */
async function enviarProtocolo(sb: ReturnType<typeof adm>, d: { escritorio: string; titulo: string; cliente: string | null; processo: string | null; sistema: string | null; texto: string; caso: string; aprovado_por: string | null; documentos?: Array<{ nome: string; caminho: string }> | null }, id: string) {
  const c = await credencial(sb, d.escritorio, 'protocolo')
  const url = urlBaseSegura(c?.config.base_url ?? '')
  const fim = async (ok: boolean, numero: string | null, msg: string) => { await sb.rpc('conector_minuta_protocolo_resultado', { p_id: id, p_ok: ok, p_numero: numero, p_msg: msg }); return { ok, numero, mensagem: msg } }
  if (!c || !url || !c.segredo.chave) return fim(false, null, 'Automação de protocolo sem endereço https ou sem chave.')
  // Anexos do cliente (só PDF) na ordem de juntada do escritório, com link temporário de 1 hora para a automação baixar.
  const documentos: Array<{ ordem: number; nome: string; url: string }> = []
  for (const doc of ordenarJuntada(d.documentos ?? []).slice(0, 40)) {
    const u = await sb.storage.from('documentos-clientes').createSignedUrl(doc.caminho, 3600)
    if (u.data?.signedUrl) documentos.push({ ordem: documentos.length + 2, nome: doc.nome, url: u.data.signedUrl })
  }
  const corpo = JSON.stringify({ evento: 'protocolo', minuta: id, caso: d.caso, titulo: d.titulo, cliente: d.cliente, processo: d.processo, sistema: d.sistema, aprovado_por: d.aprovado_por, texto: d.texto,
    documentos, preferencias: preferenciasProtocolo(c.config), retorno: `${URL_SB}/functions/v1/conectores` })
  const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 30000)
  const r = await fetch(url, { method: 'POST', signal: ctrl.signal, headers: { 'Content-Type': 'application/json', 'X-HiAdv-Assinatura': 'sha256=' + await assinarCorpo(c.segredo.chave, corpo) }, body: corpo }).catch(() => null)
  clearTimeout(tm)
  if (!r) return fim(false, null, 'A automação de protocolo não respondeu.')
  if (!r.ok) return fim(false, null, `A automação de protocolo respondeu ${r.status}.`)
  const n = numeroProtocolo(await r.json().catch(() => null))
  return fim(true, n, n ? 'Protocolado pela automação do escritório.' : 'Recebido pela automação; o número do protocolo será registrado quando ela devolver.')
}

async function testar(conector: string, c: Cred): Promise<ResultadoTeste> {
  if (IA[conector]) return testarIA(fetch, { provedor: IA[conector], chave: c.segredo.chave ?? '', modelo: c.config.modelo, baseUrl: c.config.base_url })
  if (conector === 'djen_oab') return testarDjen(fetch, c.config.oab ?? '')
  if (conector === 'escavador') return testarEscavador(fetch, c.segredo.chave ?? '', c.config.oab ?? '')
  if (conector === 'judit') return testarJudit(fetch, c.segredo.chave ?? '')
  if (conector === 'asaas') return testarAsaas(fetch, c.segredo.chave ?? '', c.config.ambiente)
  if (conector === 'whatsapp') return { ok: true, mensagem: 'Credencial guardada. Para testar, envie uma mensagem para o número do escritório e veja o atendimento chegar.' }
  if (conector === 'webhook_intimacoes' || conector === 'email_intimacoes') return { ok: true, mensagem: 'Endereço gerado. O teste é enviar uma publicação de exemplo para ele.' }
  return { ok: false, mensagem: 'Este conector não tem teste automático.' }
}

async function capturar(sb: ReturnType<typeof adm>, esc: string, conector: string) {
  const c = await credencial(sb, esc, conector)
  if (!c) return { ok: false, erro: 'Conector não configurado ou desligado.' }
  const oabs = String(c.config.oab ?? '').split(/[,;\n]/).map((s) => s.trim()).filter((s) => lerOab(s)).slice(0, 10)
  if (!oabs.length) return { ok: false, erro: 'Informe ao menos uma OAB no conector.' }
  const itens: ItemPublicacao[] = []
  let falhas = 0
  for (const oab of oabs) {
    const r = conector === 'djen_oab' ? await buscarDjen(fetch, lerOab(oab)!, 7)
      : conector === 'escavador' ? await buscarEscavador(fetch, c.segredo.chave ?? '', oab)
      : conector === 'judit' ? await buscarJudit(fetch, c.segredo.chave ?? '', oab)
      : { itens: [], falhou: true }
    itens.push(...r.itens); if (r.falhou) falhas++
  }
  const fonte = conector === 'djen_oab' ? 'djen' : conector
  const g = await gravar(sb, esc, fonte, itens)
  const msg = falhas ? `${falhas} de ${oabs.length} consulta(s) falharam.` : 'ok'
  await sb.rpc('conector_registrar_captura', { p_escritorio: esc, p_conector: conector, p_ok: falhas === 0, p_msg: msg, p_qtd: itens.length })
  return { ok: falhas === 0, encontradas: itens.length, ...g, aviso: falhas ? msg : undefined }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const url = new URL(req.url)
  const sb = adm()

  // 0) WhatsApp: a Meta confere o endereço com um GET (hub.verify_token = o próprio token do endereço).
  if (req.method === 'GET') {
    const w = url.searchParams.get('w') ?? ''
    const desafio = url.searchParams.get('hub.challenge') ?? ''
    if (url.searchParams.get('hub.mode') !== 'subscribe' || !/^[a-f0-9]{48}$/.test(w) || url.searchParams.get('hub.verify_token') !== w || !/^[\w-]{1,100}$/.test(desafio)) return new Response('', { status: 403 })
    const alvo = await sb.rpc('conector_webhook_escritorio', { p_hash: await sha256(w) })
    if (alvo.error || (alvo.data as { conector?: string } | null)?.conector !== 'whatsapp') return new Response('', { status: 403 })
    return new Response(desafio, { status: 200, headers: { 'Content-Type': 'text/plain' } })
  }
  if (req.method !== 'POST') return resp({ ok: false, erro: 'Método não permitido.' }, 405)

  // 1) Webhook genérico / e-mail encaminhado: sem login, o token define o escritório.
  const w = url.searchParams.get('w')
  if (w) {
    if (!/^[a-f0-9]{48}$/.test(w)) return resp({ ok: false }, 404)
    const alvo = await sb.rpc('conector_webhook_escritorio', { p_hash: await sha256(w) })
    const a = alvo.data as { escritorio?: string; conector?: string; ativo?: boolean } | null
    if (alvo.error || !a?.escritorio) return resp({ ok: false }, 404)
    if (a.conector === 'whatsapp') {
      const bruto = (await req.text().catch(() => '')).slice(0, 1_000_000)
      const c = await credencial(sb, a.escritorio, 'whatsapp')
      if (!c || !(await assinaturaMetaValida(c.segredo.chave ?? '', bruto, req.headers.get('x-hub-signature-256')))) return resp({ ok: false }, 401)
      if (!a.ativo) return resp({ ok: true, ignorado: 'desligado' })
      let corpoW: unknown = null
      try { corpoW = JSON.parse(bruto) } catch { return resp({ ok: false }, 400) }
      const itens = normalizarWhatsapp(corpoW)
      if (!itens.length) return resp({ ok: true, recebidas: 0 })
      const g = await sb.rpc('conector_whatsapp_receber', { p_escritorio: a.escritorio, p_itens: itens })
      const recebidos = ((g.data as { itens?: Array<{ lead: string; telefone: string; texto: string | null; novo: boolean }> } | null)?.itens) ?? []
      for (const item of recebidos) await rodarChatbot(sb, a.escritorio, c, item).catch(() => null)
      await sb.rpc('conector_registrar_captura', { p_escritorio: a.escritorio, p_conector: 'whatsapp', p_ok: !g.error, p_msg: g.error ? 'falhou ao gravar' : 'recebido', p_qtd: itens.length })
      return resp({ ok: !g.error, recebidas: itens.length })
    }
    if (a.conector === 'asaas') {
      // O Asaas manda o token de autenticação do webhook no cabeçalho: cadastre lá o mesmo código que vem depois de "w=".
      if (!tokenAsaasConfere(w, req.headers.get('asaas-access-token'))) return resp({ ok: false }, 401)
      const corpoA = await req.json().catch(() => null)
      const ev = lerEventoAsaas(corpoA)
      if (!ev) {
        const nf = lerEventoNota(corpoA)
        if (!nf) return resp({ ok: true, ignorado: true })
        const gn = await sb.rpc('conector_nota_evento', { p_escritorio: a.escritorio, p_asaas_id: nf.asaas_id, p_evento: nf.evento, p_dados: nf.dados })
        return resp({ ok: !gn.error }, gn.error ? 500 : 200)
      }
      const g = await sb.rpc('conector_asaas_evento', { p_escritorio: a.escritorio, p_asaas_id: ev.asaas_id, p_evento: ev.evento, p_data: ev.data })
      return resp({ ok: !g.error }, g.error ? 500 : 200)
    }
    if (a.conector === 'captacao') {
      const tipo = req.headers.get('content-type') ?? ''
      let corpoC: unknown = null
      if (tipo.includes('application/x-www-form-urlencoded') || tipo.includes('multipart/form-data')) corpoC = Object.fromEntries(((await req.formData().catch(() => null)) ?? new FormData()).entries())
      else corpoC = await req.json().catch(() => null)
      const contato = normalizarCaptacao(corpoC)
      if (!contato) return resp({ ok: false, erro: 'Informe nome e telefone com DDD.' }, 400)
      const g = await sb.rpc('conector_captacao_receber', { p_escritorio: a.escritorio, p_item: contato })
      await sb.rpc('conector_registrar_captura', { p_escritorio: a.escritorio, p_conector: 'captacao', p_ok: !g.error, p_msg: g.error ? 'falhou ao gravar' : `recebido de ${contato.origem}`, p_qtd: 1 })
      return resp({ ok: !g.error })
    }
    const corpo = await req.json().catch(() => null)
    if (!corpo) return resp({ ok: false, erro: 'JSON inválido.' }, 400)
    const itens = a.conector === 'email_intimacoes'
      ? normalizarEmail({ assunto: corpo.assunto ?? corpo.subject, texto: corpo.texto ?? corpo.text ?? corpo['stripped-text'] ?? corpo.TextBody, html: corpo.html ?? corpo.HtmlBody, data: corpo.data ?? corpo.date ?? corpo.Date, id: corpo.id ?? corpo['Message-Id'] ?? corpo.MessageID })
      : normalizarWebhook(corpo)
    const g = await gravar(sb, a.escritorio, a.conector === 'email_intimacoes' ? 'email' : 'webhook', itens)
    await sb.rpc('conector_registrar_captura', { p_escritorio: a.escritorio, p_conector: a.conector, p_ok: true, p_msg: 'recebido', p_qtd: itens.length })
    return resp({ ok: true, recebidas: itens.length, ...g })
  }

  const bruto = (await req.text().catch(() => '')).slice(0, 2_000_000)
  let corpo: Record<string, unknown> = {}
  try { corpo = JSON.parse(bruto || '{}') } catch { corpo = {} }

  // 1a) Retorno da automação de protocolo: { protocolo_retorno: { minuta, numero } }, assinado com a mesma chave do envio.
  if (corpo.protocolo_retorno && typeof corpo.protocolo_retorno === 'object') {
    const r = corpo.protocolo_retorno as { minuta?: string; numero?: unknown }
    const id = String(r.minuta ?? '')
    if (!/^[0-9a-f-]{36}$/.test(id)) return resp({ ok: false }, 400)
    const e = await sb.rpc('conector_minuta_escritorio', { p_id: id })
    const esc = e.data as string | null
    if (e.error || !esc) return resp({ ok: false }, 404)
    const c = await credencial(sb, esc, 'protocolo')
    if (!c?.segredo.chave || !(await assinaturaMetaValida(c.segredo.chave, bruto, req.headers.get('x-hiadv-assinatura')))) return resp({ ok: false }, 401)
    const numero = numeroProtocolo({ numero: r.numero })
    if (!numero) return resp({ ok: false, erro: 'Número do protocolo inválido.' }, 400)
    const g = await sb.rpc('conector_minuta_protocolo_retorno', { p_id: id, p_numero: numero })
    return resp({ ok: !g.error && g.data === true })
  }

  // 1b) Redatora disparada pelo banco (gatilho): o token de uso único é a autorização; responde já e trabalha em segundo plano.
  if (typeof corpo.redatora === 'string') {
    const trabalho = rodarRedatora(sb, corpo.redatora).catch(() => null)
    const er = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } }).EdgeRuntime
    if (er) er.waitUntil(trabalho); else await trabalho
    return resp({ ok: true })
  }

  // 2) Agendador (cron do Supabase): segredo próprio, nunca o service_role.
  if (corpo.agendado) {
    if (!AGENDA || req.headers.get('x-hiadv-agenda') !== AGENDA) return resp({ ok: false }, 401)
    const lista = await sb.rpc('conectores_para_capturar')
    const saida = []
    for (const x of (lista.data ?? []) as { escritorio: string; conector: string }[]) saida.push({ ...x, r: await capturar(sb, x.escritorio, x.conector).catch(() => ({ ok: false })) })
    return resp({ ok: true, rodadas: saida.length })
  }

  // 3) Ações de quem está logado: o banco confere papel e permissão com o login da pessoa.
  const auth = req.headers.get('Authorization') || ''
  if (!auth.startsWith('Bearer ')) return resp({ ok: false, erro: 'Entre no HiAdv.' }, 401)
  const usr = createClient(URL_SB, ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } })
  const acao = String(corpo.acao ?? '')

  // Resposta da equipe pelo card do atendimento: o banco confere permissão, plano, conector ligado e a janela de 24 horas.
  if (acao === 'whatsapp_responder') {
    const lead = String(corpo.lead ?? '')
    const texto = String(corpo.texto ?? '').trim()
    if (!texto || texto.length > 4000) return resp({ ok: false, erro: 'Escreva a mensagem (até 4.000 letras).' })
    const prep = await usr.rpc('hiadv_whatsapp_responder_preparar', { p_lead: lead })
    const pd = prep.data as { ok: boolean; erro?: string; escritorio?: string; telefone?: string; autor?: string } | null
    if (prep.error || !pd?.ok || !pd.escritorio) return resp({ ok: false, erro: pd?.erro ?? 'Sem acesso.' })
    const c = await credencial(sb, pd.escritorio, 'whatsapp')
    if (!c?.segredo.token) return resp({ ok: false, erro: 'Cadastre o token de acesso do WhatsApp em Integrações.' })
    const ok = await enviarWhatsapp(sb, pd.escritorio, c, lead, pd.telefone ?? '', texto, pd.autor ?? 'equipe')
    return resp(ok ? { ok: true } : { ok: false, erro: 'A Meta não aceitou o envio. Confira o token e tente de novo.' })
  }

  // Boleto + Pix da parcela: o banco confere permissão (Financeiro, editar), plano, Asaas ligado, parcela em aberto e CPF/CNPJ.
  if (acao === 'asaas_cobrar') {
    if (corpo.confirmo !== true) return resp({ ok: false, erro: 'Confirme a emissão.' })
    const p = await usr.rpc('hiadv_fin_asaas_preparar', { p_lancamento: String(corpo.lancamento ?? '') })
    const pd = p.data as { ok: boolean; erro?: string; cobranca?: string } | null
    if (p.error || !pd?.ok || !pd.cobranca) return resp({ ok: false, erro: pd?.erro ?? p.error?.message ?? 'Sem acesso.' })
    return resp(await emitirAsaas(sb, pd.cobranca))
  }
  if (acao === 'asaas_cancelar') {
    if (corpo.confirmo !== true) return resp({ ok: false, erro: 'Confirme o cancelamento.' })
    const p = await usr.rpc('hiadv_fin_asaas_cancelar_preparar', { p_cobranca: String(corpo.cobranca ?? '') })
    const pd = p.data as { ok: boolean; erro?: string; escritorio?: string; asaas_id?: string; ambiente?: string } | null
    if (p.error || !pd?.ok || !pd.escritorio || !pd.asaas_id) return resp({ ok: false, erro: pd?.erro ?? p.error?.message ?? 'Sem acesso.' })
    const c = await credencial(sb, pd.escritorio, 'asaas')
    if (!c?.segredo.chave) return resp({ ok: false, erro: 'Cadastre a chave do Asaas em Integrações.' })
    const r = await asaas(pd.ambiente ?? 'sandbox', c.segredo.chave, `/payments/${pd.asaas_id}`, 'DELETE')
    if (!r.ok) return resp({ ok: false, erro: erroAsaasEscritorio(r.dados, r.status) })
    const quem = await usr.auth.getUser().then((u) => u.data.user?.email ?? null, () => null)
    await sb.rpc('conector_asaas_cancelado', { p_escritorio: pd.escritorio, p_asaas_id: pd.asaas_id, p_quem: quem })
    return resp({ ok: true, mensagem: 'Boleto cancelado no Asaas.' })
  }

  // NFS-e da parcela recebida: o banco confere permissão (Financeiro, editar), plano, Asaas ligado com o serviço municipal, baixa e CPF/CNPJ.
  if (acao === 'asaas_nota') {
    if (corpo.confirmo !== true) return resp({ ok: false, erro: 'Confirme a emissão da nota.' })
    const p = await usr.rpc('hiadv_fin_nota_preparar', { p_lancamento: String(corpo.lancamento ?? ''), p_descricao: String(corpo.descricao ?? '') })
    const pd = p.data as { ok: boolean; erro?: string; nota?: string } | null
    if (p.error || !pd?.ok || !pd.nota) return resp({ ok: false, erro: pd?.erro ?? p.error?.message ?? 'Sem acesso.' })
    return resp(await emitirNota(sb, pd.nota))
  }
  if (acao === 'asaas_nota_cancelar') {
    if (corpo.confirmo !== true) return resp({ ok: false, erro: 'Confirme o cancelamento da nota.' })
    const p = await usr.rpc('hiadv_fin_nota_cancelar_preparar', { p_nota: String(corpo.nota ?? '') })
    const pd = p.data as { ok: boolean; erro?: string; escritorio?: string; asaas_id?: string; ambiente?: string } | null
    if (p.error || !pd?.ok || !pd.escritorio || !pd.asaas_id) return resp({ ok: false, erro: pd?.erro ?? p.error?.message ?? 'Sem acesso.' })
    const c = await credencial(sb, pd.escritorio, 'asaas')
    if (!c?.segredo.chave) return resp({ ok: false, erro: 'Cadastre a chave do Asaas em Integrações.' })
    const r = await asaas(pd.ambiente ?? 'sandbox', c.segredo.chave, `/invoices/${pd.asaas_id}/cancel`, 'POST', {})
    if (!r.ok) return resp({ ok: false, erro: erroAsaasEscritorio(r.dados, r.status) })
    const quem = await usr.auth.getUser().then((u) => u.data.user?.email ?? null, () => null)
    await sb.rpc('conector_nota_cancelando', { p_escritorio: pd.escritorio, p_asaas_id: pd.asaas_id, p_quem: quem })
    return resp({ ok: true, mensagem: 'Cancelamento pedido. A prefeitura confirma em seguida.' })
  }

  // "Gerar peça agora": o banco confere permissão, plano, Redatora ligada, modelo, IA e dados completos.
  if (acao === 'redatora_gerar') {
    const p = await usr.rpc('hiadv_redatora_pedir', { p_caso: String(corpo.caso ?? '') })
    const pd = p.data as { ok: boolean; erro?: string; token?: string } | null
    if (p.error || !pd?.ok || !pd.token) return resp({ ok: false, erro: pd?.erro ?? 'Sem acesso.' })
    return resp(await rodarRedatora(sb, pd.token))
  }
  // Envio para protocolo: só depois de aprovada e com a segunda confirmação (o banco marca "enviando" e registra quem confirmou).
  if (acao === 'protocolo_enviar') {
    if (corpo.confirmo !== true) return resp({ ok: false, erro: 'Confirme o envio.' })
    const id = String(corpo.minuta ?? '')
    const p = await usr.rpc('hiadv_minuta_protocolo', { p_id: id, p_confirmar: true })
    const pd = p.data as ({ ok: boolean; erro?: string } & Record<string, unknown>) | null
    if (p.error || !pd?.ok) return resp({ ok: false, erro: pd?.erro ?? 'Sem acesso.' })
    return resp(await enviarProtocolo(sb, pd as never, id))
  }

  const conector = String(corpo.conector ?? '')
  const pode = await usr.rpc('conector_preparar', { p_acao: acao, p_conector: conector || null })
  const ctx = pode.data as { ok: boolean; erro?: string; escritorio?: string } | null
  if (pode.error || !ctx?.ok || !ctx.escritorio) return resp({ ok: false, erro: ctx?.erro ?? 'Sem acesso.' }, 403)
  const esc = ctx.escritorio

  if (acao === 'testar') {
    const c = await credencial(sb, esc, conector)
    if (!c) return resp({ ok: false, erro: 'Salve a credencial antes de testar.' })
    const r = await testar(conector, c).catch(() => ({ ok: false, mensagem: 'Falha inesperada no teste.' }))
    await sb.rpc('conector_registrar_teste', { p_escritorio: esc, p_conector: conector, p_ok: r.ok, p_msg: r.mensagem })
    return resp({ ok: r.ok, mensagem: r.mensagem })
  }
  if (acao === 'capturar') return resp(await capturar(sb, esc, conector))
  if (acao === 'importar_csv') {
    const { itens, erros } = lerCsv(String(corpo.texto ?? '').slice(0, 2_000_000))
    const g = await gravar(sb, esc, 'csv', itens)
    return resp({ ok: true, lidas: itens.length, erros, ...g })
  }
  if (acao === 'conversar') {
    const c = await credencial(sb, esc, conector)
    if (!c || !IA[conector]) return resp({ ok: false, erro: 'O escritório não tem IA própria ligada.' })
    const brutoIA = await usr.rpc('conector_ia_contexto') // com o login da pessoa: só o que ela pode ver
    let mensagem: string
    try { mensagem = mensagemConversa(String(corpo.pergunta ?? ''), contextoSeguro(brutoIA.data)) } catch (e) { return resp({ ok: false, erro: (e as Error).message }) }
    let ch
    try { ch = chamadaIA({ provedor: IA[conector], chave: c.segredo.chave ?? '', modelo: c.config.modelo, baseUrl: c.config.base_url }, REGRAS_IA, mensagem) } catch (e) { return resp({ ok: false, erro: (e as Error).message }) }
    const r = await fetch(ch.url, ch.init).catch(() => null)
    if (!r) return resp({ ok: false, erro: 'A IA não respondeu.' })
    if (r.status === 401 || r.status === 403) return resp({ ok: false, erro: 'A chave da IA foi recusada.' })
    if (r.status === 429) return resp({ ok: false, erro: 'A conta da IA atingiu o limite.' })
    if (!r.ok) return resp({ ok: false, erro: 'A IA não conseguiu responder agora.' })
    const t = textoDaIA(IA[conector], await r.json())
    await usr.rpc('hiadv_ia_registrar', { p_acao: 'conversa', p_entrada: t.entrada, p_saida: t.saida }).then(() => null, () => null)
    return resp({ ok: true, texto: t.texto })
  }
  return resp({ ok: false, erro: 'Ação desconhecida.' }, 400)
})
