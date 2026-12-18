export type EtapaLead = 'novo' | 'conversa' | 'proposta' | 'contratou' | 'perdido'
export type Lead = {
  id: string; nome: string; telefone: string | null; origem: string | null; area: string | null; assunto: string | null
  etapa: EtapaLead; motivoPerda: string | null; responsavel: string | null; proximoContato: string | null; clienteId: string | null; criadoEm: string
  /** Por que foi para o responsável (hiadv68): 'vez', 'carga', 'fora' ou 'retorno:<dias>'. */
  distribuicao?: string | null
}
export type NovoLead = { nome: string; telefone: string; origem: string; area: string; assunto: string; responsavel: string; proximoContato: string }

export const ETAPAS_LEAD: { etapa: EtapaLead; nome: string }[] = [
  { etapa: 'novo', nome: 'Novo contato' },
  { etapa: 'conversa', nome: 'Em conversa' },
  { etapa: 'proposta', nome: 'Proposta enviada' },
  { etapa: 'contratou', nome: 'Virou cliente' },
  { etapa: 'perdido', nome: 'Não fechou' },
]
export const nomeEtapaLead = (e: EtapaLead) => ETAPAS_LEAD.find((x) => x.etapa === e)?.nome ?? e

export const ORIGENS = ['WhatsApp', 'Instagram', 'Facebook', 'Google', 'Site', 'Indicação', 'Telefone', 'Presencial', 'Outro']
export const MOTIVOS_PERDA = ['Sem direito ao benefício', 'Achou caro', 'Fechou com outro escritório', 'Parou de responder', 'Desistiu', 'Outro']

/** Quem ainda está no funil, na ordem das colunas. */
export const ETAPAS_ABERTAS: EtapaLead[] = ['novo', 'conversa', 'proposta']

export function validarLead(l: NovoLead): string | null {
  if (l.nome.trim().length < 2) return 'Informe o nome.'
  const t = l.telefone.replace(/\D/g, '')
  if (t && !/^(55)?\d{10,11}$/.test(t)) return 'Telefone com DDD (10 ou 11 números).'
  if (l.assunto.length > 2000) return 'Assunto com até 2.000 letras.'
  if (l.proximoContato && !/^\d{4}-\d{2}-\d{2}$/.test(l.proximoContato)) return 'Data do próximo contato inválida.'
  return null
}

/** Contato atrasado: a data combinada já passou e o atendimento segue aberto. */
export function contatoAtrasado(l: Pick<Lead, 'etapa' | 'proximoContato'>, hoje: string): boolean {
  return ETAPAS_ABERTAS.includes(l.etapa) && !!l.proximoContato && l.proximoContato < hoje
}

/** Agrupa por etapa aberta, na ordem das colunas (mais urgente primeiro). */
export function colunasDoFunil(leads: Lead[]): Record<EtapaLead, Lead[]> {
  const r = { novo: [], conversa: [], proposta: [], contratou: [], perdido: [] } as Record<EtapaLead, Lead[]>
  for (const l of leads) r[l.etapa].push(l)
  for (const e of ETAPAS_ABERTAS) r[e].sort((a, b) => (a.proximoContato ?? '9999').localeCompare(b.proximoContato ?? '9999') || b.criadoEm.localeCompare(a.criadoEm))
  return r
}

/** Taxa de conversão (contratou / (contratou + não fechou)), em %; null sem base. */
export function taxaConversao(contratou: number, perdido: number): number | null {
  const base = contratou + perdido
  return base ? Math.round((contratou / base) * 100) : null
}

const semAcentoLead = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
/** Busca por nome, assunto ou telefone (só dígitos) e filtro por origem ('' = todas). */
export function filtrarLeads(lista: Lead[], busca: string, origem = ''): Lead[] {
  const t = semAcentoLead(busca.trim())
  const dig = t.replace(/\D/g, '')
  return lista.filter((l) => {
    if (origem && (l.origem ?? '') !== origem) return false
    if (!t) return true
    if (dig.length >= 3 && /^[\d\s().\-+]+$/.test(t)) return (l.telefone ?? '').replace(/\D/g, '').includes(dig)
    const alvo = semAcentoLead(`${l.nome} ${l.assunto ?? ''}`)
    return t.split(/\s+/).every((p) => alvo.includes(p))
  })
}

/** Uma linha da planilha de atendimentos, já conferida. */
export type LinhaPlanilha = { nome: string; telefone: string; origem: string; assunto: string }
export type LeituraPlanilha = { linhas: LinhaPlanilha[]; erros: { linha: number; erro: string }[] }

/** Colunas aceitas (sem acento e minúsculas); a primeira linha precisa ter ao menos "nome". */
const COLUNAS: Record<string, keyof LinhaPlanilha> = {
  nome: 'nome', cliente: 'nome', telefone: 'telefone', whatsapp: 'telefone', celular: 'telefone', fone: 'telefone',
  origem: 'origem', canal: 'origem', assunto: 'assunto', observacao: 'assunto', observacoes: 'assunto', descricao: 'assunto',
}
export const MODELO_PLANILHA = 'nome;telefone;origem;assunto\nMaria Exemplo;(49) 99999-0000;Instagram;Acidente de moto em 2024\n'

function quebrarLinha(linha: string, sep: string): string[] {
  const out: string[] = []; let atual = ''; let aspas = false
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i]
    if (c === '"') { if (aspas && linha[i + 1] === '"') { atual += '"'; i++ } else aspas = !aspas }
    else if (c === sep && !aspas) { out.push(atual); atual = '' }
    else atual += c
  }
  out.push(atual)
  return out.map((x) => x.trim())
}

/** Lê CSV (vírgula ou ponto e vírgula, como o Excel salva), confere e devolve até 500 linhas. */
export function lerPlanilhaAtendimentos(texto: string): LeituraPlanilha {
  const linhasTexto = texto.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim())
  if (!linhasTexto.length) return { linhas: [], erros: [{ linha: 1, erro: 'Planilha vazia.' }] }
  const sep = (linhasTexto[0].match(/;/g)?.length ?? 0) >= (linhasTexto[0].match(/,/g)?.length ?? 0) ? ';' : ','
  const cab = quebrarLinha(linhasTexto[0], sep).map((c) => COLUNAS[semAcentoLead(c).replace(/\s+/g, '')])
  if (!cab.includes('nome')) return { linhas: [], erros: [{ linha: 1, erro: 'A primeira linha precisa ter a coluna "nome".' }] }
  const linhas: LinhaPlanilha[] = []; const erros: LeituraPlanilha['erros'] = []
  const vistos = new Set<string>()
  linhasTexto.slice(1).forEach((l, i) => {
    const n = i + 2
    const v = quebrarLinha(l, sep)
    const r: LinhaPlanilha = { nome: '', telefone: '', origem: '', assunto: '' }
    cab.forEach((k, j) => { if (k && v[j]) r[k] = r[k] ? `${r[k]} ${v[j]}` : v[j] })
    const erro = validarLead({ nome: r.nome, telefone: r.telefone, origem: r.origem, area: '', assunto: r.assunto, responsavel: '', proximoContato: '' })
    if (erro) { erros.push({ linha: n, erro }); return }
    const tel = r.telefone.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
    if (tel && vistos.has(tel)) { erros.push({ linha: n, erro: 'Telefone repetido na planilha.' }); return }
    if (tel) vistos.add(tel)
    linhas.push(r)
  })
  if (linhas.length > 500) return { linhas: linhas.slice(0, 500), erros: [...erros, { linha: 502, erro: 'Só as primeiras 500 linhas entram por vez.' }] }
  return { linhas, erros }
}

/** Mensagem recebida pelo WhatsApp vinculado, anexada ao atendimento. */
export type MensagemLead = { id: string; tipo: string; texto: string | null; enviadaEm: string; direcao: 'entrada' | 'saida'; autor: string | null }
