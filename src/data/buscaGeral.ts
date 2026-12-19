/**
 * Buscador geral (Ctrl K): junta numa lista só o que a pessoa pode ver — clientes, processos, tarefas e prazos,
 * perícias e audiências, mensagens das Conversas, páginas da Wiki e as telas do sistema.
 * Aqui ficam só as regras (casar o termo, montar o item, para onde ele leva); quem busca é o CommandSearch,
 * com as listas que o app já lê, sempre dentro das permissões e do escopo de cada pessoa.
 */
import type { Achado } from './api'
import type { Tarefa } from './tarefas'
import type { Compromisso } from './agenda'
import type { ItemBiblioteca } from './escritorio'
import type { ResultadoBusca } from './conversas'
import { trecho } from './conversas'
import { nomeLimpo, rotuloPasta } from './clientes'

export type TipoBusca = 'cliente' | 'processo' | 'caso' | 'publicacao' | 'documento' | 'tarefa' | 'prazo' | 'pericia' | 'audiencia' | 'conversa' | 'modelo' | 'tela' | 'atalho'
export type Destino = { to: string; params?: Record<string, string>; search?: Record<string, string> }
export type ItemBusca = { chave: string; tipo: TipoBusca; titulo: string; trecho: string; destino: Destino | null }

export type Filtro = 'tudo' | 'clientes' | 'processos' | 'publicacoes' | 'documentos' | 'tarefas' | 'agenda' | 'conversas' | 'modelos' | 'telas'
export const FILTROS: ReadonlyArray<{ id: Filtro; rotulo: string; tipos: readonly TipoBusca[] }> = [
  { id: 'tudo', rotulo: 'Tudo', tipos: [] },
  { id: 'clientes', rotulo: 'Clientes', tipos: ['cliente'] },
  { id: 'processos', rotulo: 'Casos e processos', tipos: ['caso', 'processo'] },
  { id: 'publicacoes', rotulo: 'Publicações', tipos: ['publicacao'] },
  { id: 'documentos', rotulo: 'Documentos', tipos: ['documento'] },
  { id: 'tarefas', rotulo: 'Tarefas e prazos', tipos: ['tarefa', 'prazo'] },
  { id: 'agenda', rotulo: 'Agenda', tipos: ['pericia', 'audiencia'] },
  { id: 'conversas', rotulo: 'Conversas', tipos: ['conversa'] },
  { id: 'modelos', rotulo: 'Wiki', tipos: ['modelo'] },
  { id: 'telas', rotulo: 'Telas', tipos: ['tela', 'atalho'] },
]

export const NOME_TIPO: Record<TipoBusca, string> = {
  cliente: 'Cliente', processo: 'Processo', caso: 'Caso', publicacao: 'Publicação', documento: 'Documento', tarefa: 'Tarefa', prazo: 'Prazo', pericia: 'Perícia', audiencia: 'Audiência',
  conversa: 'Mensagem', modelo: 'Wiki', tela: 'Tela', atalho: 'Atalho',
}

/** Quantos itens cada grupo mostra em "Tudo" (o resto aparece ao tocar no filtro do grupo). */
export const POR_GRUPO = 5
export const MAX_ITENS = 30

export const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const digitos = (s: string) => s.replace(/\D/g, '')

/**
 * O texto casa com o termo quando cada palavra do termo aparece nele, sem ligar para acento e maiúscula.
 * Termo com 5 ou mais dígitos (CPF, número do processo, NB) também casa pelos dígitos, com ou sem pontuação.
 */
export function casa(texto: string, termo: string): boolean {
  const t = semAcento(termo).trim()
  if (!t) return false
  const alvo = semAcento(texto)
  if (t.split(/\s+/).every((p) => alvo.includes(p))) return true
  const d = digitos(termo)
  return d.length >= 5 && d.length >= t.replace(/\s/g, '').length - 4 && digitos(texto).includes(d)
}

const dataCurta = (dia: string | null) => (dia && /^\d{4}-\d{2}-\d{2}/.test(dia) ? `${dia.slice(8, 10)}/${dia.slice(5, 7)}` : '')

/**
 * Vêm do servidor: cliente e processo (busca_geral) e, com o hiadv54, caso, publicação e documento (hiadv_busca_tudo).
 * Processo e publicação abrem o próprio processo; caso e documento abrem a pasta do cliente.
 */
export function deAchados(lista: Achado[]): ItemBusca[] {
  return lista.map((a, i): ItemBusca => {
    if (a.tipo === 'cliente') {
      const pasta = rotuloPasta(a.titulo)
      return { chave: `cliente:${a.clienteId ?? i}`, tipo: 'cliente', titulo: nomeLimpo(a.titulo), trecho: [pasta, a.trecho].filter(Boolean).join(' · '), destino: a.clienteId ? { to: '/clientes/$id', params: { id: a.clienteId } } : null }
    }
    const doCliente: Destino | null = a.clienteId ? { to: '/clientes/$id', params: { id: a.clienteId } } : null
    if (a.tipo === 'caso' || a.tipo === 'documento') return { chave: `${a.tipo}:${a.clienteId ?? ''}:${a.titulo}:${i}`, tipo: a.tipo, titulo: a.titulo, trecho: a.trecho, destino: doCliente }
    if (a.tipo === 'publicacao') return { chave: `publicacao:${a.processoId ?? ''}:${i}`, tipo: 'publicacao', titulo: a.titulo, trecho: a.trecho, destino: a.processoId ? { to: '/processos/$id', params: { id: a.processoId } } : doCliente }
    const destino: Destino | null = a.processoId ? { to: '/processos/$id', params: { id: a.processoId } } : a.clienteId ? { to: '/clientes/$id', params: { id: a.clienteId } } : null
    return { chave: `processo:${a.processoId ?? a.clienteId ?? i}`, tipo: 'processo', titulo: a.titulo, trecho: a.trecho, destino }
  })
}

export function deTarefas(lista: Tarefa[], termo: string): ItemBusca[] {
  return lista.filter((t) => casa(`${t.titulo} ${t.detalhe ?? ''}`, termo)).slice(0, MAX_ITENS).map((t) => ({
    chave: `tarefa:${t.id}`, tipo: t.fatal ? 'prazo' : 'tarefa', titulo: t.titulo,
    trecho: [t.prazo ? `${t.fatal ? 'Prazo fatal' : 'Prazo'} ${dataCurta(t.prazo)}` : '', t.detalhe ?? ''].filter(Boolean).join(' · '),
    destino: { to: '/tarefas', search: { t: t.id } },
  }))
}

/** Só perícias e audiências: os prazos da agenda já vêm pelas tarefas. */
export function deAgenda(lista: Compromisso[], termo: string): ItemBusca[] {
  return lista.filter((c) => c.tipo !== 'prazo' && casa(`${c.titulo} ${c.cliente} ${c.local}`, termo)).slice(0, MAX_ITENS).map((c) => ({
    chave: `agenda:${c.id}`, tipo: c.tipo, titulo: c.titulo,
    trecho: [`${dataCurta(c.dia)}${c.hora ? ' ' + c.hora : ''}`, c.cliente, c.local].filter(Boolean).join(' · '),
    destino: c.clienteId ? { to: '/clientes/$id', params: { id: c.clienteId } } : { to: '/agenda' },
  }))
}

export function deConversas(lista: ResultadoBusca[], termo: string): ItemBusca[] {
  return lista.slice(0, MAX_ITENS).map((m) => ({
    chave: `conversa:${m.id}`, tipo: 'conversa', titulo: m.titulo || 'Conversa',
    trecho: trecho(m.texto ?? m.transcricao ?? m.anexo?.nome ?? '', termo, 40),
    destino: { to: '/conversas', search: { c: m.conversaId } },
  }))
}

/** Páginas da Wiki (teses, modelos, procedimentos...): casa também pelo texto, pela pasta e pelas etiquetas. */
export function deModelos(lista: ItemBiblioteca[], termo: string): ItemBusca[] {
  return lista.filter((b) => casa(`${b.titulo} ${b.peca ?? ''} ${b.area ?? ''} ${b.arquivoNome ?? ''} ${b.pasta ?? ''} ${(b.etiquetas ?? []).join(' ')} ${b.conteudo ?? ''}`, termo)).slice(0, MAX_ITENS).map((b) => ({
    chave: `modelo:${b.id}`, tipo: 'modelo', titulo: b.titulo,
    trecho: [ROTULO_WIKI[b.tipo], b.pasta ?? b.peca, b.area].filter(Boolean).join(' · '),
    destino: { to: '/wiki', search: { item: b.id } },
  }))
}
const ROTULO_WIKI: Record<string, string> = { tese: 'Tese', modelo: 'Modelo', jurisprudencia: 'Jurisprudência', referencia: 'Referência', procedimento: 'Procedimento' }

export type TelaBusca = { id: string; rota: string; rotulo: string; descricao?: string }
/** Atalhos que só levam a uma tela já existente (nada é feito sem a pessoa confirmar lá). */
export const ATALHOS: ReadonlyArray<{ id: string; rotulo: string; palavras: string; tela: string; destino: Destino }> = [
  { id: 'nova-tarefa', rotulo: 'Nova tarefa', palavras: 'criar adicionar tarefa prazo', tela: 'tarefas', destino: { to: '/tarefas', search: { nova: 'sim' } } },
]

/** Telas do menu que a pessoa vê e os atalhos ligados a elas. */
export function deTelas(telas: TelaBusca[], termo: string): ItemBusca[] {
  const ids = new Set(telas.map((t) => t.id))
  const atalhos = ATALHOS.filter((a) => ids.has(a.tela) && casa(`${a.rotulo} ${a.palavras}`, termo))
    .map((a): ItemBusca => ({ chave: `atalho:${a.id}`, tipo: 'atalho', titulo: a.rotulo, trecho: 'Atalho', destino: a.destino }))
  const lista = telas.filter((t) => casa(`${t.rotulo} ${t.descricao ?? ''}`, termo))
    .map((t): ItemBusca => ({ chave: `tela:${t.id}`, tipo: 'tela', titulo: t.rotulo, trecho: t.descricao && t.descricao !== t.rotulo ? t.descricao : 'Ir para a tela', destino: { to: t.rota } }))
  return [...atalhos, ...lista]
}

export type Grupo = { filtro: Filtro; rotulo: string; itens: ItemBusca[]; total: number }

/** Telas cujo nome começa pelo termo sobem para o topo ("finan" -> Financeiro); as outras ficam no fim. */
export function agrupar(itens: ItemBusca[], termo: string, filtro: Filtro = 'tudo'): Grupo[] {
  const t = semAcento(termo).trim()
  const grupos: Grupo[] = []
  for (const f of FILTROS) {
    if (f.id === 'tudo' || (filtro !== 'tudo' && filtro !== f.id)) continue
    const doGrupo = itens.filter((it) => f.tipos.includes(it.tipo))
    if (!doGrupo.length) continue
    grupos.push({ filtro: f.id, rotulo: f.rotulo, itens: filtro === 'tudo' ? doGrupo.slice(0, POR_GRUPO) : doGrupo, total: doGrupo.length })
  }
  const telas = grupos.findIndex((g) => g.filtro === 'telas')
  if (filtro === 'tudo' && telas > 0 && grupos[telas].itens.some((it) => semAcento(it.titulo).startsWith(t))) grupos.unshift(...grupos.splice(telas, 1))
  return grupos
}

export function contarPorFiltro(itens: ItemBusca[]): Record<Filtro, number> {
  const r = Object.fromEntries(FILTROS.map((f) => [f.id, 0])) as Record<Filtro, number>
  for (const it of itens) {
    r.tudo++
    const f = FILTROS.find((x) => x.tipos.includes(it.tipo))
    if (f) r[f.id]++
  }
  return r
}

/* ---------- Abertos por último (só neste aparelho; apagados ao sair, junto com as buscas recentes) ---------- */
export const CHAVE_ABERTOS = 'hiadv-abertos-recentes'
export const MAX_ABERTOS = 6

export function lerAbertos(armazem: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null): ItemBusca[] {
  try {
    const v = JSON.parse(armazem?.getItem(CHAVE_ABERTOS) ?? '[]')
    if (!Array.isArray(v)) return []
    return v.filter((x): x is ItemBusca => !!x && typeof x.chave === 'string' && typeof x.titulo === 'string' && typeof x.tipo === 'string' && x.tipo in NOME_TIPO
      && (x.destino === null || (typeof x.destino === 'object' && typeof x.destino.to === 'string' && x.destino.to.startsWith('/')))).slice(0, MAX_ABERTOS)
  } catch { return [] }
}

export function juntarAberto(lista: ItemBusca[], item: ItemBusca): ItemBusca[] {
  return [item, ...lista.filter((x) => x.chave !== item.chave)].slice(0, MAX_ABERTOS)
}

export function guardarAbertos(lista: ItemBusca[], armazem: Pick<Storage, 'setItem' | 'removeItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null) {
  try { if (lista.length) armazem?.setItem(CHAVE_ABERTOS, JSON.stringify(lista)); else armazem?.removeItem(CHAVE_ABERTOS) } catch { /* sem armazenamento */ }
}
