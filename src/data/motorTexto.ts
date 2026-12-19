/**
 * "Escreva o que você quer": transforma uma frase do gestor numa automação do motor (hiadv80).
 * Sem IA: procura na frase as opções que o próprio escritório tem (áreas, etapas, equipe, tipos de tarefa,
 * workflows e campos) e as palavras dos gatilhos e das ações. O resultado é só um rascunho declarativo:
 * abre no construtor para o gestor conferir, e a validação de sempre (validarRegra) vale antes de salvar.
 */
import { ETAPAS_FUNIL, acaoVazia, camposDa, etapasDa, regraVazia } from './motor'
import type { Acao, Gatilho, PainelMotor, Regra } from './motor'

export type Interpretacao = { regra: Regra; faltou: string[] }

export const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const radical = (w: string) => w.slice(0, 5)
const palavras = (s: string) => norm(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 3)

/** Acha a opção mais parecida citada no trecho (nome inteiro ou as palavras principais). */
export function acharOpcao<T>(trecho: string, opcoes: T[], nome: (o: T) => string): T | null {
  const t = norm(trecho)
  const raizes = new Set(palavras(trecho).map(radical))
  let melhor: { o: T; nota: number; tam: number } | null = null
  for (const o of opcoes) {
    const n = norm(nome(o)).trim()
    if (!n) continue
    let nota = 0
    if (new RegExp(`(^|[^a-z0-9])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(t)) nota = 2
    else {
      const ws = palavras(nome(o))
      if (!ws.length) continue
      const achou = ws.filter((w) => raizes.has(radical(w))).length
      if (achou === ws.length) nota = 1
      else if (ws.length > 1 && achou / ws.length >= 0.5 && ws.some((w) => w.length >= 5 && raizes.has(radical(w)))) nota = 0.5
    }
    if (nota > 0 && (!melhor || nota > melhor.nota || (nota === melhor.nota && n.length > melhor.tam))) melhor = { o, nota, tam: n.length }
  }
  return melhor?.o ?? null
}

const entreAspas = (s: string) => s.match(/["“”']([^"“”']{3,200})["“”']/)?.[1]?.trim() ?? null
const numeroDias = (s: string) => { const m = norm(s).match(/(\d{1,3})\s*(dias?|d\b)/); return m ? Number(m[1]) : null }

/** Separa "quando…" de "então…". */
function partes(texto: string): { quando: string; entao: string } {
  const t = texto.replace(/\s+/g, ' ').trim()
  const n = norm(t)
  const ini = n.search(/\b(quando|toda vez que|sempre que|assim que|se)\b/)
  if (ini < 0) return { quando: '', entao: t }
  const resto = n.slice(ini)
  const corte = resto.search(/,|;| entao | eu quero | quero | queria | preciso | o sistema | que o caso | que o hiadv | o hiadv | deve /)
  if (corte < 0) return { quando: t.slice(ini), entao: '' }
  return { quando: t.slice(ini, ini + corte), entao: t.slice(ini + corte) }
}

function gatilhoDoTexto(q: string, p: PainelMotor, area: string | null, faltou: string[]): Gatilho {
  const n = norm(q)
  const dias = numeroDias(q)
  const etapas = etapasDa(p, area)
  if (/perici|audienc/.test(n) && /(falt|antes|cheg|perto|vesper)/.test(n)) return { tipo: 'compromisso_perto', qual: /audienc/.test(n) ? 'audiencia' : 'pericia', dias: dias ?? 2 }
  if (/perici/.test(n)) return { tipo: 'pericia_marcada' }
  if (/audienc/.test(n)) return { tipo: 'audiencia_marcada' }
  if (/prazo/.test(n)) return { tipo: 'prazo_fatal_perto', dias: dias ?? 2 }
  if (/parad|sem movimen|sem andamen|sem novidad/.test(n)) return { tipo: 'caso_parado', dias: dias ?? 15 }
  if (/publica|intima/.test(n)) { const c = entreAspas(q); return c ? { tipo: 'publicacao_recebida', contem: c } : { tipo: 'publicacao_recebida' } }
  if (/\binss\b/.test(n)) { const c = entreAspas(q); return c ? { tipo: 'inss_andamento', contem: c } : { tipo: 'inss_andamento' } }
  if (/honorar|parcela|pagament|boleto/.test(n)) return /venc|atras|nao pag|sem pag/.test(n) ? { tipo: 'honorario_vencido', dias: dias ?? 1 } : { tipo: 'honorario_pago' }
  if (/tarefa/.test(n)) {
    const tipo = acharOpcao(q.replace(/tarefas?/gi, ''), p.tipos, (t) => t.nome)
    const g: Gatilho = { tipo: /conclu|feit|termin|finaliz|cumpri/.test(n) ? 'tarefa_feita' : 'tarefa_criada' }
    if (tipo) g.tipo_id = tipo.id
    return g
  }
  if (/lead|funil|atendiment|contato/.test(n)) {
    const e = acharOpcao(q, ETAPAS_FUNIL, (x) => x.nome)
    return e ? { tipo: 'lead_etapa', para: e.id } : { tipo: 'lead_etapa' }
  }
  if (/responsavel/.test(n)) return { tipo: 'caso_responsavel' }
  const m = n.match(/\b(sai|sair|saindo|deixa|deixar)\s+(de|do|da)\s+/)
  let de: string | null = null
  let para: string | null
  if (m && m.index != null) {
    const [ori, dest] = q.slice(m.index + m[0].length).split(/\b(?:para|pra|e entra|e vai)\b/i)
    de = acharOpcao(ori, etapas, (x) => x)
    para = dest ? acharOpcao(dest, etapas, (x) => x) : acharOpcao(q.slice(0, m.index), etapas, (x) => x)
  } else para = acharOpcao(q, etapas, (x) => x)
  if (de || para) {
    const g: Gatilho = { tipo: 'caso_etapa' }
    if (para && para !== de) g.para = para
    if (de) g.de = de
    return g
  }
  const campo = acharOpcao(q, camposDa(p, area), (c) => c.rotulo)
  if (campo) return { tipo: 'caso_campo', chave: campo.chave }
  if (/caso novo|novo caso|abr|cadastr|criad|entr(a|ar) um caso|contrat/.test(n)) return { tipo: 'caso_criado' }
  if (/etapa|status|fase/.test(n)) return { tipo: 'caso_etapa' }
  faltou.push('o que dispara a automação (o “quando”)')
  return { tipo: 'caso_etapa' }
}

/** Quem: alguém da equipe pelo nome, o gestor, rodízio ou o responsável. */
function pessoaDoTrecho(t: string, p: PainelMotor): string | null {
  const n = norm(t)
  if (/rodizio|revez|alternad|distribu/.test(n)) return 'rodizio'
  const m = p.equipe.find((x) => {
    const primeiro = palavras(x.nome)[0]
    return (primeiro && new RegExp(`\\b${primeiro}\\b`).test(n)) || n.includes(norm(x.email))
  })
  if (m) return m.email
  if (/gestor|adm\b|socio|chefe/.test(n)) return 'gestor'
  return null
}

type Achado = { em: number; a: Acao }

function acoesDoTexto(e: string, p: PainelMotor, area: string | null, faltou: string[]): Acao[] {
  // Texto entre aspas não conta como palavra-chave (ex.: "Avisar o cliente" numa tarefa) nem separa cláusulas.
  const n = norm(e).replace(/["“”']([^"“”']{3,200})["“”']/g, (x) => ' '.repeat(x.length))
  const achados: Achado[] = []
  const pos = (re: RegExp) => n.search(re)
  /** Limites da cláusula (entre vírgulas, "e depois"…) em volta da posição i. */
  const limites = (i: number): [number, number] => {
    const sep = /[,;]| e depois | depois | e entao /g
    let ini = 0
    let fim = n.length
    for (let m = sep.exec(n); m; m = sep.exec(n)) { if (m.index < i) ini = m.index + m[0].length; else { fim = m.index; break } }
    return [ini, fim]
  }
  const clausula = (i: number) => { const [a, b] = limites(i); return e.slice(a, b) }
  const trecho = (i: number) => e.slice(i, limites(i)[1])

  let i = pos(/\b(mov|mova|mude|mud|pass|leve|lev|jog|coloq|ir |vai |va |volt)\w*\b[^,;]*?\b(para|pra|pro|em|na|no)\b|\b(mov|mud|troq|alter)\w* (o caso )?de (etapa|status|fase)/)
  if (i >= 0) {
    const resto = clausula(i).replace(/^.*?\b(para|pra|pro|em|na|no)\b/i, '')
    const etapa = /\bde (etapa|status|fase)\b/.test(norm(clausula(i))) && !/\b(para|pra|pro)\b/.test(norm(clausula(i))) ? null : acharOpcao(resto, etapasDa(p, area), (x) => x)
    if (etapa) achados.push({ em: i, a: { tipo: 'mover_etapa', etapa } })
    else if (/etapa|status|fase/.test(n)) { achados.push({ em: i, a: { tipo: 'mover_etapa', etapa: '' } }); faltou.push('para qual etapa mover o caso') }
  }
  i = pos(/\b(cri\w*|abr\w*|gere|gerar|lanc\w*|nova)\b[^,;]*\btarefas?\b|\btarefas?\b/)
  if (i >= 0) {
    const t = trecho(i)
    const texto = entreAspas(t) ?? t.replace(/^.*?\btarefas?\b\s*(de|para|pra|:)?\s*/i, '').replace(/\b(para|pra) (o|a) [^ ]+$/i, '').replace(/\s*\bem \d+ dias?\b.*/i, '').trim()
    const tipo = acharOpcao(t.replace(/tarefas?/gi, ''), p.tipos, (x) => x.nome)
    const a: Acao = { ...acaoVazia('criar_tarefa'), texto: texto.slice(0, 120) }
    const quem = pessoaDoTrecho(clausula(i).replace(/^.*?\btarefas?\b/i, '').replace(/["“”'][^"“”']*["“”']/g, ''), p)
    if (quem && quem !== 'rodizio') a.para = quem
    const d = numeroDias(t)
    if (d != null) a.dias = d
    if (tipo) a.tipo_id = tipo.id
    if (/urgent|priorid\w* alta|importante/.test(norm(t))) a.prioridade = 'alta'
    if (!a.texto) faltou.push('o que a tarefa pede')
    achados.push({ em: i, a })
  }
  i = pos(/\b(avis|notifiq|notific|alert)\w*/)
  if (i >= 0) {
    const t = clausula(i)
    achados.push({ em: i, a: { ...acaoVazia('avisar'), texto: entreAspas(e.slice(i)) ?? 'Conferir o caso de {{cliente}} ({{etapa}})', para: pessoaDoTrecho(t, p) ?? 'gestor' } })
  }
  i = pos(/\b(mensage\w*|whats\w*|zap)\b/)
  if (i >= 0) {
    const q = entreAspas(e.slice(i))
    achados.push({ em: i, a: { ...acaoVazia('mensagem_cliente'), ...(q ? { texto: q } : {}) } })
  }
  i = pos(/\b(responsavel|atribu\w*|distribu\w*|rodizio|encaminh\w*)\b/)
  if (i >= 0) {
    const t = clausula(i)
    const quem = pessoaDoTrecho(t, p)
    const a: Acao = { tipo: 'trocar_responsavel', para: quem ?? '' }
    if (quem === 'rodizio') { a.rodizio = p.equipe.filter((x) => norm(t).includes(palavras(x.nome)[0] ?? '\u0000')).map((x) => x.email); if ((a.rodizio?.length ?? 0) < 2) faltou.push('quem entra no rodízio') }
    else if (!quem) faltou.push('quem passa a ser o responsável')
    achados.push({ em: i, a })
  }
  i = pos(/\b(workflow|sequencia)\w*\b/)
  if (i >= 0) {
    const w = acharOpcao(trecho(i).replace(/workflow|sequ[eê]ncia/gi, ''), p.workflows, (x) => x.nome) ?? (p.workflows.length === 1 ? p.workflows[0] : null)
    if (!w) faltou.push('qual workflow aplicar')
    achados.push({ em: i, a: { tipo: 'aplicar_workflow', sequencia_id: w?.id ?? '' } })
  }
  i = pos(/\b(anot\w*|nota)\b/)
  if (i >= 0) { const t = trecho(i); achados.push({ em: i, a: { tipo: 'nota', texto: entreAspas(t) ?? t.replace(/^\S+\s*(na linha do tempo|no caso)?\s*(que|:)?\s*/i, '').trim() } }) }
  const re = /\b(esper\w*|aguard\w*)\b\s*(\d{1,3})\s*dias?/g
  for (let m = re.exec(n); m; m = re.exec(n)) achados.push({ em: m.index, a: { tipo: 'esperar', dias: Number(m[2]), reconferir: true } })

  achados.sort((x, y) => x.em - y.em)
  return achados.map((x) => x.a)
}

export function interpretarTexto(texto: string, p: PainelMotor): Interpretacao {
  const faltou: string[] = []
  const base = regraVazia()
  const limpo = texto.replace(/\s+/g, ' ').trim()
  const area = acharOpcao(limpo, p.areas, (a) => a.area)?.area ?? null
  const { quando, entao } = partes(limpo)
  const gatilho = gatilhoDoTexto(quando || limpo, p, area, faltou)
  const acoes = acoesDoTexto(entao || (quando ? '' : limpo), p, area, faltou)
  // A etapa que dispara não pode ser a mesma para onde o caso vai.
  for (const a of acoes) if (a.tipo === 'mover_etapa' && a.etapa && a.etapa === gatilho.para) delete gatilho.para
  if (!acoes.length) faltou.push('o que o HiAdv deve fazer (o “então”)')
  // "esperar" não fecha a lista.
  while (acoes.length && acoes[acoes.length - 1].tipo === 'esperar') acoes.pop()
  const nome = limpo.replace(/^(quando|toda vez que|sempre que|assim que)\s+/i, '').slice(0, 60)
  return {
    regra: { ...base, nome: nome.charAt(0).toUpperCase() + nome.slice(1), area, gatilho, acoes: acoes.length ? acoes : base.acoes },
    faltou: [...new Set(faltou)],
  }
}
