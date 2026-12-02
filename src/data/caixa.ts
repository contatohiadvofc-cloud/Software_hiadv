// Caixa de entrada única: o que chegou de fora e pede alguém (publicação sem tarefa, contato novo,
// mensagem de cliente, conversa da equipe e INSS), num lugar só. Montada no aparelho a partir das telas que já existem.
import type { Lead } from './atendimentos'
import type { ConversaCliente } from './suporte'
import type { Publicacao } from './publicacoes'
import { resumoDaPublicacao, teorDaPublicacao } from './publicacoes'
import type { ItemPainelInss } from './inss'
import { DIAS_PARADO_INSS } from './inss'

export type TipoCaixa = 'publicacao' | 'contato' | 'cliente' | 'equipe' | 'inss'
export type ItemCaixa = { id: string; tipo: TipoCaixa; titulo: string; detalhe: string; quando: string | null; urgente: boolean; rota: string }
export type FontesCaixa = {
  publicacoes?: Publicacao[]
  leads?: Lead[]
  clientes?: ConversaCliente[]
  equipe?: { id: string; titulo: string; naoLidas: number; ultimaEm: string | null }[]
  inss?: ItemPainelInss[]
}
export const NOME_TIPO_CAIXA: Record<TipoCaixa, string> = { publicacao: 'Publicações', contato: 'Contatos novos', cliente: 'Clientes', equipe: 'Equipe', inss: 'INSS' }

const curto = (t: string | null | undefined, n = 140) => { const s = (t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s }

/** Junta as fontes, mais urgente primeiro e depois o mais recente. */
export function montarCaixa(f: FontesCaixa): ItemCaixa[] {
  const itens: ItemCaixa[] = []
  for (const p of f.publicacoes ?? []) {
    if (p.tarefa) continue
    itens.push({ id: `pub-${p.id}`, tipo: 'publicacao', titulo: p.cliente ? `${p.titulo} · ${p.cliente}` : p.titulo, detalhe: curto(resumoDaPublicacao(p.texto) || teorDaPublicacao(p.texto)) || (p.numeroCnj ?? ''), quando: p.quando, urgente: p.publicacao, rota: '/publicacoes' })
  }
  for (const l of f.leads ?? []) {
    if (l.etapa !== 'novo') continue
    itens.push({ id: `lead-${l.id}`, tipo: 'contato', titulo: l.nome, detalhe: [l.origem, curto(l.assunto, 100)].filter(Boolean).join(' · '), quando: l.criadoEm, urgente: false, rota: '/atendimentos' })
  }
  for (const c of f.clientes ?? []) {
    if (!c.naoLidas) continue
    itens.push({ id: `cli-${c.clienteId}`, tipo: 'cliente', titulo: c.nome, detalhe: `${c.naoLidas} ${c.naoLidas === 1 ? 'mensagem nova' : 'mensagens novas'}: ${curto(c.ultima, 100)}`, quando: c.ultimaEm, urgente: false, rota: '/suporte' })
  }
  for (const e of f.equipe ?? []) {
    if (!e.naoLidas) continue
    itens.push({ id: `eq-${e.id}`, tipo: 'equipe', titulo: e.titulo, detalhe: `${e.naoLidas} ${e.naoLidas === 1 ? 'mensagem nova' : 'mensagens novas'}`, quando: e.ultimaEm, urgente: false, rota: '/conversas' })
  }
  for (const i of f.inss ?? []) {
    const exig = i.ultimoTipo === 'exigencia' || /exig/i.test(i.situacao ?? '')
    const parado = i.paradoDias >= DIAS_PARADO_INSS
    if (!exig && !parado && i.caso) continue
    const motivo = exig ? 'Em exigência' : parado ? `Parado há ${i.paradoDias} dias` : 'Sem caso ligado'
    itens.push({ id: `inss-${i.protocolo}`, tipo: 'inss', titulo: `${i.cliente ?? 'Requerimento'} · ${i.protocolo}`, detalhe: `${motivo}${i.servico ? ` · ${i.servico}` : ''}`, quando: i.ultimoQuando, urgente: exig, rota: '/inss' })
  }
  return itens.sort((a, b) => Number(b.urgente) - Number(a.urgente) || (b.quando ?? '').localeCompare(a.quando ?? ''))
}

export function contarPorTipo(itens: ItemCaixa[]): Record<TipoCaixa, number> {
  const r: Record<TipoCaixa, number> = { publicacao: 0, contato: 0, cliente: 0, equipe: 0, inss: 0 }
  for (const i of itens) r[i.tipo]++
  return r
}
