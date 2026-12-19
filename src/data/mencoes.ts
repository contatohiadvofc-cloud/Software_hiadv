// Menções com @usuario (hiadv55): regras puras usadas no campo de texto, na Caixa de entrada e no modo demonstração.
// O servidor repete a mesma leitura (hiadv_usuarios_citados) e só ele grava a menção.

export type OrigemMencao = 'tarefa' | 'caso' | 'conversa'
/** Pessoa que pode ser chamada com @. */
export type PessoaMencao = { email: string; nome: string; usuario: string; papel?: string | null }
export type Mencao = {
  id: string
  origem: OrigemMencao
  origemId: string
  de: string
  deNome: string
  /** Vazio quando quem recebeu não tem acesso ao lugar: só aparece "mencionou você numa tarefa". */
  titulo: string
  trecho: string
  criadoEm: string
  lidaEm: string | null
}
export type NovaMencao = { origem: OrigemMencao; origemId: string; titulo: string; texto: string; antes?: string | null }

export const NOME_ORIGEM: Record<OrigemMencao, string> = { tarefa: 'Tarefa', caso: 'Caso', conversa: 'Conversa' }
const ONDE: Record<OrigemMencao, string> = { tarefa: 'numa tarefa', caso: 'num caso', conversa: 'numa conversa' }

const ACENTOS: Record<string, string> = { á: 'a', à: 'a', â: 'a', ã: 'a', ä: 'a', é: 'e', è: 'e', ê: 'e', ë: 'e', í: 'i', ì: 'i', î: 'i', ï: 'i', ó: 'o', ò: 'o', ô: 'o', õ: 'o', ö: 'o', ú: 'u', ù: 'u', û: 'u', ü: 'u', ç: 'c', ñ: 'n' }
const semAcento = (s: string) => s.toLowerCase().replace(/[áàâãäéèêëíìîïóòôõöúùûüçñ]/g, (c) => ACENTOS[c] ?? c)

/** "Daniele Lanhi" vira "danielelanhi" (igual ao hiadv_usuario_base do servidor). */
export function usuarioBase(nome: string | null | undefined, email: string | null | undefined): string {
  const fonte = (nome ?? '').trim() || (email ?? '').split('@')[0]
  return semAcento(fonte).replace(/[^a-z0-9]/g, '').slice(0, 24) || 'pessoa'
}

/** Garante um nome de usuário para cada pessoa, sem repetir (como o servidor faz ao rodar o hiadv55). */
export function comUsuarios<T extends { email: string; nome: string; usuario?: string | null }>(lista: T[]): (T & { usuario: string })[] {
  const usados = new Set(lista.map((p) => p.usuario).filter(Boolean) as string[])
  return lista.map((p) => {
    if (p.usuario) return { ...p, usuario: p.usuario }
    const base = usuarioBase(p.nome, p.email)
    let cand = base, n = 1
    while (usados.has(cand)) cand = `${base}${++n}`
    usados.add(cand)
    return { ...p, usuario: cand }
  })
}

/** Regra do nome de usuário: 3 a 30, letras sem acento, números, ponto e _; não termina em ponto ou _. */
export function validarUsuario(u: string): string | null {
  const v = u.trim().replace(/^@/, '').toLowerCase()
  if (!/^[a-z0-9][a-z0-9._]{2,29}$/.test(v) || /[._]$/.test(v)) return 'Use de 3 a 30 letras sem acento, números, ponto ou _. Sem espaço.'
  return null
}

const CITACAO = /(^|[^a-z0-9_.@])@([a-z0-9][a-z0-9._]{1,29})/g
/** Nomes citados num texto ("@danielelanhi." conta como danielelanhi). */
export function citados(texto: string | null | undefined): string[] {
  const s = (texto ?? '').toLowerCase(), r = new Set<string>()
  for (const m of s.matchAll(CITACAO)) r.add(m[2].replace(/[._]+$/, ''))
  return [...r]
}

/** Quem foi citado agora e não estava no texto de antes (só esses são avisados). */
export function citadosNovos(texto: string | null | undefined, antes: string | null | undefined): string[] {
  const velhos = new Set(citados(antes))
  return citados(texto).filter((u) => !velhos.has(u))
}

/** O "@algo" que está sendo digitado bem no cursor, ou null. */
export function consultaNoCursor(texto: string, cursor: number): { inicio: number; termo: string } | null {
  const antes = texto.slice(0, cursor)
  const m = /(^|[^A-Za-z0-9_.@])@([A-Za-z0-9._]{0,30})$/.exec(antes)
  if (!m) return null
  return { inicio: cursor - m[2].length - 1, termo: m[2] }
}

/** Sugestões para o termo digitado: começa pelo nome de usuário, depois qualquer parte do nome. */
export function sugerir(pessoas: PessoaMencao[], termo: string, eu?: string | null, max = 6): PessoaMencao[] {
  const t = semAcento(termo)
  const outros = pessoas.filter((p) => p.email !== eu)
  if (!t) return outros.slice(0, max)
  const nota = (p: PessoaMencao) => {
    const nome = semAcento(p.nome)
    if (p.usuario.startsWith(t)) return 0
    if (nome.split(/\s+/).some((w) => w.startsWith(t))) return 1
    if (p.usuario.includes(t) || nome.includes(t)) return 2
    return 9
  }
  return outros.map((p) => [nota(p), p] as const).filter(([n]) => n < 9).sort((a, b) => a[0] - b[0] || a[1].nome.localeCompare(b[1].nome)).slice(0, max).map(([, p]) => p)
}

/** Troca o "@termo" do cursor por "@usuario " e devolve o texto e a nova posição do cursor. */
export function aplicarSugestao(texto: string, cursor: number, usuario: string): { texto: string; cursor: number } {
  const c = consultaNoCursor(texto, cursor)
  if (!c) return { texto, cursor }
  const depois = texto.slice(cursor)
  const espaco = depois.startsWith(' ') ? '' : ' '
  const novo = `${texto.slice(0, c.inicio)}@${usuario}${espaco}${depois}`
  return { texto: novo, cursor: c.inicio + usuario.length + 2 }
}

/** Partes do texto para mostrar a menção em destaque (o que não é de ninguém da equipe fica como texto comum). */
export function partesComMencao(texto: string, usuarios: Set<string>): { t: string; mencao: boolean }[] {
  const r: { t: string; mencao: boolean }[] = []
  let ult = 0
  for (const m of texto.matchAll(/(^|[^A-Za-z0-9_.@])@([A-Za-z0-9][A-Za-z0-9._]{1,29})/g)) {
    const u = m[2].replace(/[._]+$/, '')
    if (!usuarios.has(u.toLowerCase())) continue
    const ini = m.index! + m[1].length
    if (ini > ult) r.push({ t: texto.slice(ult, ini), mencao: false })
    r.push({ t: `@${u}`, mencao: true })
    ult = ini + 1 + u.length
  }
  if (ult < texto.length) r.push({ t: texto.slice(ult), mencao: false })
  return r
}

/** Trecho em volta da primeira menção (igual ao hiadv_trecho_mencao). */
export function trechoDaMencao(texto: string, usuario: string): string {
  const s = texto.replace(/\s+/g, ' ')
  const ini = Math.max(s.toLowerCase().indexOf(`@${usuario}`) - 120, 0)
  return `${ini > 0 ? '…' : ''}${s.slice(ini, ini + 280)}${s.length > ini + 280 ? '…' : ''}`
}

/** Frase da Caixa: "Felipe mencionou você" e, sem acesso ao lugar, "… numa tarefa". */
export function fraseMencao(m: Pick<Mencao, 'deNome' | 'origem' | 'titulo'>): string {
  const quem = m.deNome.split(/\s+/)[0] || m.deNome
  return m.titulo ? `${quem} mencionou você` : `${quem} mencionou você ${ONDE[m.origem]}`
}

/** Para onde a menção leva. O caso abre a ficha na própria Caixa. */
export function rotaMencao(m: Pick<Mencao, 'origem' | 'origemId'>): string {
  if (m.origem === 'tarefa') return `/tarefas?t=${encodeURIComponent(m.origemId)}`
  if (m.origem === 'conversa') return `/conversas?c=${encodeURIComponent(m.origemId)}`
  return '/caixa'
}

/** Rota separada em caminho e busca, do jeito que o roteador pede. */
export function destino(rota: string): { to: string; search: Record<string, string> } {
  const [to, q = ''] = rota.split('?')
  return { to, search: Object.fromEntries(new URLSearchParams(q)) }
}

export const naoLidas = (lista: Mencao[] | undefined) => (lista ?? []).filter((m) => !m.lidaEm).length
