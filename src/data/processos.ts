import { cnjTela, type Publicacao } from './publicacoes'

export const digitosCnj = (n: string | null | undefined): string => (n ?? '').replace(/\D/g, '')

/** Compara dois números de processo ignorando pontos e traços; vazio nunca é igual a nada. */
export function mesmoProcesso(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = digitosCnj(a)
  return x.length > 0 && x === digitosCnj(b)
}

/** Número completo e legível (0000000-00.0000.0.00.0000); fora do padrão CNJ, devolve como veio. */
export function numeroProcessoTela(n: string | null | undefined): string {
  return cnjTela(n ?? null) || 'Sem número'
}

/** Publicações e andamentos de um processo, do mais recente ao mais antigo. */
export function publicacoesDoProcesso(lista: Publicacao[], processoId: string, numeroCnj: string | null): Publicacao[] {
  return lista
    .filter((p) => p.processoId === processoId || mesmoProcesso(p.numeroCnj, numeroCnj))
    .sort((a, b) => b.quando.localeCompare(a.quando))
}

export const situacaoProcesso = (ativo: boolean): string => (ativo ? 'Em andamento' : 'Encerrado')

/** Copia para a área de transferência; devolve false se o navegador não deixar. */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(texto); return true }
  } catch { /* cai no método antigo */ }
  try {
    const t = document.createElement('textarea')
    t.value = texto; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'
    document.body.appendChild(t); t.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(t)
    return ok
  } catch { return false }
}

/** Máscara ao digitar: 0000000-00.0000.0.00.0000. */
export function mascaraCnj(t: string): string {
  const d = t.replace(/\D/g, '').slice(0, 20)
  const partes = [[0, 7], [7, 9], [9, 13], [13, 14], [14, 16], [16, 20]] as const
  const seps = ['', '-', '.', '.', '.', '.']
  let s = ''
  partes.forEach(([a, b], i) => { if (d.length > a) s += seps[i] + d.slice(a, b) })
  return s
}

/** Confere o dígito verificador do CNJ (Resolução CNJ 65/2008, módulo 97). */
export function cnjValido(n: string): boolean {
  const d = n.replace(/\D/g, '')
  if (d.length !== 20) return false
  const nnnnnnn = d.slice(0, 7), dv = d.slice(7, 9), resto = d.slice(9)
  const r1 = BigInt(nnnnnnn) % 97n
  const r2 = BigInt(`${r1}${resto.slice(0, 7)}`) % 97n
  const r3 = BigInt(`${r2}${resto.slice(7)}00`) % 97n
  return 98n - r3 === BigInt(dv)
}

export type AndamentoProcesso = { id: number; quando: string; publicacao: boolean; titulo: string; texto: string | null; grau: string | null; fonte: 'DJEN' | 'Tribunal' | 'Manual'; tarefa: { id: string; prazo: string | null; status: string } | null }
export type TarefaProcesso = { id: string; titulo: string; tipo: string | null; prazo: string | null; prazoFatal: string | null; status: string; responsavel: string | null; conferido: boolean }
export type ProcessoCompleto = {
  processo: { id: string; numeroCnj: string | null; apelido: string | null; ativo: boolean; classe: string | null; orgao: string | null; tribunal: string | null; vinculo: string | null; concluido: boolean; periciaEm: string | null; oabs: string[]; ultimaSincronizacao: string | null; ultimaNovidade: string | null; ultimoErro: string | null; resultado: string | null; captura: { djen: number | 'falhou' | null; em: string | null } }
  cliente: { id: string; nome: string } | null
  andamentos: AndamentoProcesso[]
  tarefas: TarefaProcesso[]
  casos: { id: string; produto: string | null; status: string }[]
}
export type FiltroAndamento = 'tudo' | 'publicacoes' | 'tribunal' | 'semTarefa'

/** Filtra e busca nos andamentos (título e texto, sem acento e sem diferenciar maiúsculas). */
export function filtrarAndamentos(lista: AndamentoProcesso[], filtro: FiltroAndamento, termo: string): AndamentoProcesso[] {
  const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const q = norm(termo.trim())
  return lista.filter((a) =>
    (filtro === 'tudo' || (filtro === 'publicacoes' && a.publicacao) || (filtro === 'tribunal' && !a.publicacao) || (filtro === 'semTarefa' && a.publicacao && !a.tarefa))
    && (!q || norm(`${a.titulo} ${a.texto ?? ''}`).includes(q)))
}

/** Frase curta da última captura: "DJEN conferido em 30/11 às 14:07" ou o aviso de falha. */
export function situacaoCaptura(c: ProcessoCompleto['processo']['captura']): { texto: string; falhou: boolean } {
  if (c.djen === 'falhou') return { texto: 'Não conseguimos consultar o diário oficial (DJEN) na última tentativa. Confira por outra fonte.', falhou: true }
  if (!c.em) return { texto: 'Ainda sem consulta automática ao diário oficial.', falhou: false }
  const d = new Date(c.em)
  const quando = d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }).replace(',', ' às')
  return { texto: `Diário oficial consultado em ${quando}.`, falhou: false }
}
