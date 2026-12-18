// Meu Processo: o que o cliente vê. Lógica pura (testada) e acesso ao banco só por funções públicas com o link pessoal.

export type MpCaso = { area: string; fase: string; etapa: number | null; etapas: number | null; desde: string | null; concluido: boolean }
export type MpCompromisso = { tipo: string; quando: string; local: string | null }
export type MpAtualizacao = { id: string; titulo: string; texto: string; em: string; lida: boolean }
export type MpPendencia = { id: string; titulo: string; detalhe: string | null; status: 'aberta' | 'reenviar' | 'enviada'; motivo: string | null; prazo: string | null; arquivos: number }
export type MpInicio = {
  escritorio: { nome: string; whatsapp: string | null; cidade: string | null }
  cliente: string
  casos: MpCaso[]
  compromissos: MpCompromisso[]
  atualizacoes: MpAtualizacao[]
  pendencias: MpPendencia[]
  naoLidas: number
  expiraEm: string
}
export type MpMensagem = { id: string; autor: 'cliente' | 'equipe' | 'sara'; texto: string; em: string }

/** O caminho que o cliente entende, do começo ao fim, para mostrar "onde está o seu caso". */
export const CAMINHO = ['Preparando o seu pedido', 'Pedido protocolado', 'Perícia ou audiência', 'Aguardando decisão', 'Pagamento', 'Concluído'] as const

/** Em que ponto do caminho está a fase (texto que o banco devolve) e se ela depende do cliente. */
export function pontoNoCaminho(fase: string, concluido: boolean): { indice: number; precisaDeVoce: boolean } {
  if (concluido || /conclu/i.test(fase)) return { indice: 5, precisaDeVoce: false }
  if (/seus documentos/i.test(fase)) return { indice: 0, precisaDeVoce: true }
  if (/prepar/i.test(fase)) return { indice: 0, precisaDeVoce: false }
  if (/exig/i.test(fase)) return { indice: 1, precisaDeVoce: false }
  if (/protocol|an[aá]lise/i.test(fase)) return { indice: 1, precisaDeVoce: false }
  if (/per[ií]cia|audi[eê]ncia/i.test(fase)) return { indice: 2, precisaDeVoce: false }
  if (/decis/i.test(fase)) return { indice: 3, precisaDeVoce: false }
  if (/pagamento/i.test(fase)) return { indice: 4, precisaDeVoce: false }
  return { indice: 1, precisaDeVoce: false }
}

/** O link do escritório tem o token de 64 caracteres; aceita /mp/<token>, #<token> ou ?t=<token>. */
export function tokenDoEndereco(caminho: string, hash: string, busca: string): string | null {
  const candidatos = [caminho.replace(/^\/mp\/?/, '').split('/')[0], hash.replace(/^#\/?/, ''), new URLSearchParams(busca).get('t') ?? '']
  for (const c of candidatos) if (/^[0-9a-f]{64}$/.test(c) || c === 'demo') return c
  return null
}

export const dataLonga = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: 'numeric', month: 'long' })
export const horaCurta = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })

/** "hoje", "ontem" ou a data curta, como nas conversas do celular. */
export function quandoFoi(iso: string, agora = new Date()): string {
  const fuso = (d: Date) => d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  const d = new Date(iso)
  if (fuso(d) === fuso(agora)) return `hoje, ${horaCurta(iso)}`
  if (fuso(d) === fuso(new Date(agora.getTime() - 864e5))) return `ontem, ${horaCurta(iso)}`
  return d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric', month: 'short' })
}

/** Dias até o compromisso (0 = hoje), para destacar o que está perto. */
export function diasAte(iso: string, agora = new Date()): number {
  const dia = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  return Math.round((dia(new Date(iso)) - dia(agora)) / 864e5)
}

export function linkWhats(numero: string | null, texto: string): string | null {
  if (!numero) return null
  let n = numero.replace(/\D/g, ''); if (n.length === 10 || n.length === 11) n = '55' + n
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`
}

const txt = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v))
const txtOuNull = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null)
const lista = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]).filter((x) => x && typeof x === 'object') : [])

/**
 * Só o que o cliente pode ver: cada campo é copiado pelo nome. Qualquer coisa a mais que o servidor mande
 * (responsável, anotação interna, e-mail da equipe, valores) fica de fora, mesmo que um SQL futuro devolva.
 */
export function limparInicio(r: Record<string, unknown>): MpInicio {
  const e = (r.escritorio ?? {}) as Record<string, unknown>
  const pend = (s: unknown): MpPendencia['status'] => (s === 'reenviar' || s === 'enviada' ? s : 'aberta')
  return {
    escritorio: { nome: txt(e.nome) || 'Seu escritório', whatsapp: txtOuNull(e.whatsapp), cidade: txtOuNull(e.cidade) },
    cliente: txt(r.cliente),
    casos: lista(r.casos).map((c) => ({ area: txt(c.area), fase: txt(c.fase), etapa: typeof c.etapa === 'number' ? c.etapa : null, etapas: typeof c.etapas === 'number' ? c.etapas : null, desde: txtOuNull(c.desde), concluido: c.concluido === true })),
    compromissos: lista(r.compromissos).filter((c) => txt(c.quando)).map((c) => ({ tipo: txt(c.tipo), quando: txt(c.quando), local: txtOuNull(c.local) })),
    atualizacoes: lista(r.atualizacoes).map((a) => ({ id: txt(a.id), titulo: txt(a.titulo), texto: txt(a.texto), em: txt(a.em), lida: a.lida === true })),
    pendencias: lista(r.pendencias).map((p) => ({ id: txt(p.id), titulo: txt(p.titulo), detalhe: txtOuNull(p.detalhe), status: pend(p.status), motivo: txtOuNull(p.motivo), prazo: txtOuNull(p.prazo), arquivos: Number.isFinite(Number(p.arquivos)) ? Number(p.arquivos) : 0 })),
    naoLidas: Number.isFinite(Number(r.naoLidas ?? r.nao_lidas)) ? Number(r.naoLidas ?? r.nao_lidas ?? 0) : 0,
    expiraEm: txt(r.expiraEm ?? r.expira_em),
  }
}

/** Mensagens que o cliente vê: só as dele, da equipe e da assistente. Nota interna nunca aparece. */
export function limparMensagens(ms: unknown): MpMensagem[] {
  return lista(ms).filter((m) => m.autor === 'cliente' || m.autor === 'equipe' || m.autor === 'sara')
    .map((m) => ({ id: txt(m.id), autor: m.autor as MpMensagem['autor'], texto: txt(m.texto), em: txt(m.em) }))
}

type Rpc = (fn: string, args: Record<string, unknown>) => Promise<unknown>

export type MpApi = {
  inicio(): Promise<MpInicio | null>
  lidas(ids: string[]): Promise<void>
  mensagens(): Promise<MpMensagem[]>
  enviar(texto: string): Promise<void>
  /** Envia as fotos/PDF de um documento pedido pelo escritório. */
  enviarDocumento(pendencia: string, arquivos: Blob[]): Promise<void>
  /** Lembretes pelo WhatsApp: null = escritório ainda sem essa função no servidor. */
  lembretes(): Promise<MpLembretesWhats | null>
  /** O próprio cliente aceita ou recusa os lembretes pelo WhatsApp. */
  aceitarLembretes(whatsapp: boolean): Promise<void>
}

/** disponivel = o escritório ligou os lembretes pelo WhatsApp (modelo aprovado pela Meta). */
export type MpLembretesWhats = { disponivel: boolean; temTelefone: boolean; whatsapp: boolean }

type Envio = (form: FormData) => Promise<{ ok?: boolean; erro?: string }>

/** Envio de arquivos pela função "mp-documento" (o banco confere o link antes de guardar). */
export function criarEnvio(url: string, chave: string): Envio {
  return async (form) => {
    let r: Response
    try {
      r = await fetch(`${url.replace(/\/$/, '')}/functions/v1/mp-documento`, { method: 'POST', headers: { apikey: chave, Authorization: `Bearer ${chave}` }, body: form })
    } catch { throw new Error('Sem conexão agora. Confira a internet e tente de novo.') }
    return (await r.json().catch(() => ({ ok: false }))) as { ok?: boolean; erro?: string }
  }
}

/** Chamadas diretas às funções públicas do banco (sem o pacote do app da equipe). */
export function criarRpc(url: string, chave: string): Rpc {
  return async (fn, args) => {
    const r = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/${fn}`, {
      method: 'POST', headers: { apikey: chave, Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    })
    if (!r.ok) throw new Error('Sem conexão com o escritório agora. Tente de novo em instantes.')
    return r.json()
  }
}

export function criarMpApi(rpc: Rpc, token: string, envio?: Envio): MpApi {
  return {
    async inicio() {
      let r: Record<string, unknown> & { ok?: boolean }
      try { r = (await rpc('mp_inicio', { p_token: token })) as typeof r } catch (e) {
        // banco ainda sem o Meu Processo completo: mostra o acompanhamento básico (fase e compromissos)
        const b = (await rpc('hiadv_portal', { p_token: token }).catch(() => { throw e })) as Record<string, unknown> & { ok?: boolean }
        if (!b?.ok) return null
        return limparInicio({ escritorio: b.escritorio, cliente: b.cliente, casos: b.casos, compromissos: b.compromissos, expira_em: b.expira_em })
      }
      if (!r?.ok) return null
      return limparInicio(r)
    },
    async lidas(ids) { if (ids.length) await rpc('mp_lida', { p_token: token, p_ids: ids }) },
    async mensagens() {
      const r = (await rpc('mp_mensagens_ler', { p_token: token })) as { ok?: boolean; mensagens?: MpMensagem[] }
      return r?.ok ? limparMensagens(r.mensagens) : []
    },
    async enviar(texto) {
      const r = (await rpc('mp_enviar', { p_token: token, p_texto: texto })) as { ok?: boolean; erro?: string }
      if (!r?.ok) throw new Error(r?.erro ?? 'Não deu para enviar agora.')
    },
    async enviarDocumento(pendencia, arquivos) {
      if (!envio) throw new Error('Envio de documentos indisponível agora.')
      const f = new FormData(); f.append('token', token); f.append('pendencia', pendencia)
      arquivos.forEach((a, i) => f.append('arquivo', a, a instanceof File ? a.name : `pagina-${i + 1}.jpg`))
      const r = await envio(f)
      if (!r?.ok) throw new Error(r?.erro ?? 'Não deu para enviar agora. Tente de novo.')
    },
    async lembretes() {
      let r: { ok?: boolean; disponivel?: unknown; temTelefone?: unknown; whatsapp?: unknown }
      try { r = (await rpc('mp_lembretes', { p_token: token })) as typeof r } catch { return null }
      if (!r?.ok) return null
      return { disponivel: r.disponivel === true, temTelefone: r.temTelefone === true, whatsapp: r.whatsapp === true }
    },
    async aceitarLembretes(whatsapp) {
      const r = (await rpc('mp_lembretes_aceitar', { p_token: token, p_whatsapp: whatsapp })) as { ok?: boolean; erro?: string }
      if (!r?.ok) throw new Error(r?.erro ?? 'Não deu para salvar agora. Tente de novo.')
    },
  }
}
