// Núcleo do resumo por e-mail: monta assunto, HTML e texto a partir do que o hiadv66 devolve.
// Sem dependências (roda no Deno da função e no app, na prévia). Nada de nome completo, CPF, CID ou notas: só tipo, iniciais e data.

export type ItemTarefa = { rotulo: string; iniciais: string | null; data: string | null }
export type ItemHora = { rotulo: string; iniciais: string | null; hora: string }
export type ResumoDia = {
  tipo: 'diario'; dia: string; nome: string; escritorio: string | null
  prazos: ItemTarefa[]; hoje: ItemTarefa[]; atrasadas: number; atrasadas_lista: ItemTarefa[]
  pericias: ItemHora[]; audiencias: ItemHora[]; publicacoes: number | null
}
export type PessoaSemana = { nome: string; feitas: number; no_prazo: number; atrasadas: number; meta_tarefas: number | null; meta_no_prazo: number | null }
export type RelatorioSemana = {
  tipo: 'semanal'; inicio: string; fim: string; escritorio: string | null
  pessoas: PessoaSemana[]; prazos_cumpridos: number; prazos_vencidos: number; casos_novos: number | null
}
export type Email = { assunto: string; html: string; texto: string }

const COR = { fundo: '#F4F7FC', cartao: '#FFFFFF', texto: '#0B1B33', suave: '#55647A', linha: '#E1E8F2', marinho: '#0B1B33', acao: '#1D4ED8', alerta: '#C8243A', aviso: '#9A5B00', feito: '#0B7A4B' }

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** "2026-12-18" -> "18/12". */
export const ddmm = (d: string | null) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '')

const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
export function diaPorExtenso(d: string): string {
  const [a, m, dd] = d.slice(0, 10).split('-').map(Number)
  return `${SEMANA[new Date(Date.UTC(a, m - 1, dd)).getUTCDay()]}, ${ddmm(d)}`
}

/** % no prazo das feitas; null sem tarefas feitas. */
export const pctNoPrazo = (p: { feitas: number; no_prazo: number }) => (p.feitas ? Math.round((p.no_prazo / p.feitas) * 100) : null)

/** Situação da pessoa diante da meta: 'bateu', 'abaixo' ou 'sem_meta'. */
export function situacaoMeta(p: PessoaSemana): 'bateu' | 'abaixo' | 'sem_meta' {
  if (p.meta_tarefas == null && p.meta_no_prazo == null) return 'sem_meta'
  const pct = pctNoPrazo(p)
  const tarefasOk = p.meta_tarefas == null || p.feitas >= p.meta_tarefas
  const prazoOk = p.meta_no_prazo == null || (pct ?? 0) >= p.meta_no_prazo
  return tarefasOk && prazoOk ? 'bateu' : 'abaixo'
}

const quem = (i: string | null) => (i ? ` · ${i}` : '')
const linhaTarefa = (t: ItemTarefa, comData: boolean) => `${t.rotulo}${quem(t.iniciais)}${comData && t.data ? ` · ${ddmm(t.data)}` : ''}`
const linhaHora = (t: ItemHora) => `${t.hora} · ${t.rotulo}${quem(t.iniciais)}`

export function vazio(d: ResumoDia): boolean {
  return !d.prazos.length && !d.hoje.length && !d.atrasadas && !d.pericias.length && !d.audiencias.length && !d.publicacoes
}

function moldura(titulo: string, subtitulo: string, corpo: string, botao: { texto: string; url: string }, rodape: string): string {
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titulo)}</title></head>
<body style="margin:0;padding:0;background:${COR.fundo};font-family:'Inter Tight',Arial,Helvetica,sans-serif;color:${COR.texto}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COR.fundo}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="background:${COR.marinho};border-radius:14px 14px 0 0;padding:18px 22px;color:#FFFFFF">
<div style="font-size:13px;opacity:.8">HiAdv</div><div style="font-size:20px;font-weight:700;margin-top:2px">${esc(titulo)}</div><div style="font-size:14px;opacity:.85;margin-top:2px">${esc(subtitulo)}</div></td></tr>
<tr><td style="background:${COR.cartao};border-radius:0 0 14px 14px;padding:8px 22px 22px">${corpo}
<div style="padding-top:18px"><a href="${esc(botao.url)}" style="display:inline-block;background:${COR.acao};color:#FFFFFF;text-decoration:none;font-weight:600;padding:11px 20px;border-radius:999px">${esc(botao.texto)}</a></div></td></tr>
<tr><td style="padding:14px 6px;font-size:12px;color:${COR.suave};line-height:1.5">${rodape}</td></tr>
</table></td></tr></table></body></html>`
}

/** Seção do e-mail. contador null esconde o número ao lado do título. */
function bloco(titulo: string, linhas: string[], cor: string = COR.texto, contador?: number | null): string {
  if (!linhas.length && !contador) return ''
  const n = contador === undefined ? linhas.length : contador
  return `<div style="padding-top:16px"><div style="font-size:13px;font-weight:700;color:${cor};text-transform:uppercase;letter-spacing:.04em">${esc(titulo)}${n === null ? '' : ` <span style="font-variant-numeric:tabular-nums">(${n})</span>`}</div>
<ul style="margin:6px 0 0;padding:0 0 0 18px;font-size:15px;line-height:1.6">${linhas.map((l) => `<li style="font-variant-numeric:tabular-nums">${esc(l)}</li>`).join('')}</ul></div>`
}

const RODAPE = 'Você recebe este e-mail porque ligou o resumo em Configurações do HiAdv. Para parar, desligue lá. O e-mail leva só o tipo, as iniciais do cliente e a data; os detalhes ficam no sistema.'

export function emailDoDia(d: ResumoDia, appUrl: string): Email {
  const titulo = d.nome ? `Bom dia, ${d.nome}` : 'Bom dia'
  const sub = `Seu dia · ${diaPorExtenso(d.dia)}${d.escritorio ? ` · ${d.escritorio}` : ''}`
  const prazos = d.prazos.map((t) => `${t.data === d.dia ? 'Hoje' : 'Amanhã'} · ${linhaTarefa(t, false)}`)
  const atrasadasMais = d.atrasadas > d.atrasadas_lista.length ? [`e mais ${d.atrasadas - d.atrasadas_lista.length}`] : []
  const publicacoes = d.publicacoes ? [`${d.publicacoes} ${d.publicacoes === 1 ? 'publicação nova' : 'publicações novas'} nas últimas 24h`] : []
  const corpo = vazio(d)
    ? `<p style="font-size:15px;padding-top:14px;margin:0">Nenhum prazo nem compromisso hoje. Tudo em dia.</p>`
    : [
        bloco('Prazos fatais', prazos, COR.alerta),
        bloco('Perícias de hoje', d.pericias.map(linhaHora)),
        bloco('Audiências de hoje', d.audiencias.map(linhaHora)),
        bloco('Tarefas de hoje', d.hoje.map((t) => linhaTarefa(t, false))),
        bloco('Atrasadas', [...d.atrasadas_lista.map((t) => linhaTarefa(t, true)), ...atrasadasMais], COR.aviso, d.atrasadas),
        bloco('Publicações', publicacoes),
      ].join('')
  const partes: string[] = []
  if (d.prazos.length) partes.push(`${d.prazos.length} ${d.prazos.length === 1 ? 'prazo fatal' : 'prazos fatais'}`)
  const comp = d.pericias.length + d.audiencias.length
  if (comp) partes.push(`${comp} ${comp === 1 ? 'compromisso' : 'compromissos'}`)
  if (d.hoje.length) partes.push(`${d.hoje.length} ${d.hoje.length === 1 ? 'tarefa' : 'tarefas'}`)
  const assunto = `Seu dia ${ddmm(d.dia)}: ${partes.length ? partes.join(', ') : 'tudo em dia'}`
  const texto = [titulo, sub, '',
    ...(vazio(d) ? ['Nenhum prazo nem compromisso hoje. Tudo em dia.'] : [
      ...(prazos.length ? ['PRAZOS FATAIS', ...prazos.map((l) => `- ${l}`), ''] : []),
      ...(d.pericias.length ? ['PERÍCIAS DE HOJE', ...d.pericias.map((t) => `- ${linhaHora(t)}`), ''] : []),
      ...(d.audiencias.length ? ['AUDIÊNCIAS DE HOJE', ...d.audiencias.map((t) => `- ${linhaHora(t)}`), ''] : []),
      ...(d.hoje.length ? ['TAREFAS DE HOJE', ...d.hoje.map((t) => `- ${linhaTarefa(t, false)}`), ''] : []),
      ...(d.atrasadas ? [`ATRASADAS (${d.atrasadas})`, ...d.atrasadas_lista.map((t) => `- ${linhaTarefa(t, true)}`), ...atrasadasMais.map((l) => `- ${l}`), ''] : []),
      ...publicacoes,
    ]), '', `Abrir o HiAdv: ${appUrl}`, '', RODAPE].join('\n')
  return { assunto, html: moldura(titulo, sub, corpo, { texto: 'Abrir o HiAdv', url: appUrl }, esc(RODAPE)), texto }
}

export function emailDaSemana(r: RelatorioSemana, appUrl: string): Email {
  const titulo = 'Relatório da semana'
  const sub = `${ddmm(r.inicio)} a ${ddmm(r.fim)}${r.escritorio ? ` · ${r.escritorio}` : ''}`
  const marca = { bateu: { t: 'bateu a meta', c: COR.feito }, abaixo: { t: 'abaixo da meta', c: COR.aviso }, sem_meta: { t: 'sem meta', c: COR.suave } }
  const linhas = r.pessoas.map((p) => {
    const pct = pctNoPrazo(p), s = marca[situacaoMeta(p)]
    const meta = [p.meta_tarefas != null ? `${p.meta_tarefas} tarefas` : '', p.meta_no_prazo != null ? `${p.meta_no_prazo}% no prazo` : ''].filter(Boolean).join(', ')
    return { p, pct, s, meta }
  })
  const tabela = linhas.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:14px;border-collapse:collapse;font-variant-numeric:tabular-nums">
<tr style="color:${COR.suave};font-size:12px;text-align:left"><th style="padding:6px 4px;border-bottom:1px solid ${COR.linha}">Pessoa</th><th style="padding:6px 4px;border-bottom:1px solid ${COR.linha}">Feitas</th><th style="padding:6px 4px;border-bottom:1px solid ${COR.linha}">No prazo</th><th style="padding:6px 4px;border-bottom:1px solid ${COR.linha}">Atrasadas</th></tr>
${linhas.map(({ p, pct, s, meta }) => `<tr><td style="padding:8px 4px;border-bottom:1px solid ${COR.linha}"><div style="font-weight:600">${esc(p.nome)}</div><div style="font-size:12px;color:${s.c}">${esc(s.t)}${meta ? ` · meta: ${esc(meta)}` : ''}</div></td>
<td style="padding:8px 4px;border-bottom:1px solid ${COR.linha}">${p.feitas}</td><td style="padding:8px 4px;border-bottom:1px solid ${COR.linha}">${pct == null ? '—' : `${pct}%`}</td><td style="padding:8px 4px;border-bottom:1px solid ${COR.linha};color:${p.atrasadas ? COR.alerta : COR.texto}">${p.atrasadas}</td></tr>`).join('')}
</table>` : `<p style="font-size:15px;padding-top:14px;margin:0">Nenhuma pessoa ativa na equipe.</p>`
  const gerais = [
    `Prazos fatais cumpridos: ${r.prazos_cumpridos}`,
    `Prazos fatais vencidos sem baixa: ${r.prazos_vencidos}`,
    ...(r.casos_novos != null ? [`Casos novos: ${r.casos_novos}`] : []),
  ]
  const corpo = tabela + bloco('Escritório', gerais, COR.texto, null)
  const batidas = linhas.filter((l) => l.s.t === 'bateu a meta').length
  const comMeta = linhas.filter((l) => l.s.t !== 'sem meta').length
  const assunto = `Semana ${ddmm(r.inicio)} a ${ddmm(r.fim)}: ${comMeta ? `${batidas} de ${comMeta} na meta` : `${r.prazos_cumpridos} prazos cumpridos`}${r.prazos_vencidos ? `, ${r.prazos_vencidos} vencidos` : ''}`
  const texto = [titulo, sub, '',
    ...linhas.map(({ p, pct, s, meta }) => `- ${p.nome}: ${p.feitas} feitas, ${pct == null ? '—' : `${pct}%`} no prazo, ${p.atrasadas} atrasadas (${s.t}${meta ? `; meta: ${meta}` : ''})`),
    '', ...gerais, '', `Abrir o HiAdv: ${appUrl}`, '', RODAPE.replace('o resumo', 'o relatório semanal')].join('\n')
  return { assunto, html: moldura(titulo, sub, corpo, { texto: 'Abrir os relatórios', url: appUrl }, esc(RODAPE.replace('o resumo', 'o relatório semanal'))), texto }
}

/** Lê o json do banco com segurança (campos que faltam viram vazio). */
export function lerResumoDia(x: unknown): ResumoDia | null {
  const o = (x ?? null) as Record<string, unknown> | null
  if (!o || o.tipo !== 'diario' || typeof o.dia !== 'string') return null
  const lista = <T,>(v: unknown) => (Array.isArray(v) ? (v as T[]) : [])
  return {
    tipo: 'diario', dia: o.dia, nome: String(o.nome ?? ''), escritorio: (o.escritorio as string) ?? null,
    prazos: lista<ItemTarefa>(o.prazos), hoje: lista<ItemTarefa>(o.hoje), atrasadas: Number(o.atrasadas ?? 0), atrasadas_lista: lista<ItemTarefa>(o.atrasadas_lista),
    pericias: lista<ItemHora>(o.pericias), audiencias: lista<ItemHora>(o.audiencias), publicacoes: o.publicacoes == null ? null : Number(o.publicacoes),
  }
}

export function lerRelatorioSemana(x: unknown): RelatorioSemana | null {
  const o = (x ?? null) as Record<string, unknown> | null
  if (!o || o.tipo !== 'semanal' || typeof o.inicio !== 'string' || typeof o.fim !== 'string') return null
  const num = (v: unknown) => Number(v ?? 0)
  const opc = (v: unknown) => (v == null ? null : Number(v))
  return {
    tipo: 'semanal', inicio: o.inicio, fim: o.fim, escritorio: (o.escritorio as string) ?? null,
    pessoas: (Array.isArray(o.pessoas) ? o.pessoas : []).map((p: Record<string, unknown>) => ({
      nome: String(p.nome ?? ''), feitas: num(p.feitas), no_prazo: num(p.no_prazo), atrasadas: num(p.atrasadas), meta_tarefas: opc(p.meta_tarefas), meta_no_prazo: opc(p.meta_no_prazo),
    })),
    prazos_cumpridos: num(o.prazos_cumpridos), prazos_vencidos: num(o.prazos_vencidos), casos_novos: opc(o.casos_novos),
  }
}

/** Hoje no fuso de Brasília (AAAA-MM-DD). */
export function hojeBrasilia(agora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora)
}

/** Segunda-feira da semana anterior a uma data AAAA-MM-DD. */
export function segundaPassada(dia: string): string {
  const [a, m, d] = dia.split('-').map(Number)
  const t = new Date(Date.UTC(a, m - 1, d))
  const dow = (t.getUTCDay() + 6) % 7 // 0 = segunda
  t.setUTCDate(t.getUTCDate() - dow - 7)
  return t.toISOString().slice(0, 10)
}
