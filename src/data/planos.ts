// Fonte única do que cada plano inclui. A mesma lista vai para o banco (docs/sql/hiadv3-planos.sql).
import type { PlanoId } from './adesao'

export const RECURSOS_POR_PLANO: Record<PlanoId, string[]> = {
  // Júnior (o básico): prazos, publicações, casos, atendimentos (cadastro manual e planilha) e o cliente informado.
  // Integrações básicas: DJEN, e-mail de intimações, planilha e Google Agenda. Agentes em modo básico, um por etapa.
  pro: ['casos', 'clientes', 'prazos', 'publicacoes', 'agenda', 'acompanhamento', 'documentos', 'celular',
    'intimacoes_conectadas', 'calc_prazos', 'conversas', 'atendimentos', 'financeiro', 'intimacoes_avancadas', 'leitor_inss'],
  premium: [],
  senior: [],
  supremo: [],
}
// Monitor GERID (leitor_inss) desde o Júnior, com cota de protocolos por plano (COTA_GERID).
// Júnior também tem o financeiro básico (honorário fixo e parcelas, com boleto e Pix pelo Asaas do escritório) e os andamentos pelo Escavador ou JUDIT (chave do escritório).
// Pleno: WhatsApp vinculado (o contato que chama vira card), equipe, honorários de êxito e mistos, calculadoras, webhook, ZapSign e IA própria (a chave que o escritório já usa).
RECURSOS_POR_PLANO.premium = [...RECURSOS_POR_PLANO.pro, 'whatsapp', 'financeiro_exito', 'relatorios', 'horas', 'atencao',
  'calculadoras', 'assinatura', 'cobranca', 'recrutamento', 'webhook', 'ia']
// Sênior: todas as integrações, captação unificada, chatbot de primeiro atendimento e fluxos de agentes sem limite.
RECURSOS_POR_PLANO.senior = [...RECURSOS_POR_PLANO.premium, 'assinatura_plus', 'drive', 'identificador', 'api', 'automacoes', 'captacao', 'chatbot']
// Master: não é mais oferecido; quem já tem mantém o que contratou (inclui a IA).
RECURSOS_POR_PLANO.supremo = [...RECURSOS_POR_PLANO.senior, 'sara']

/** Pacote Sara: a assistente do HiAdv que executa as ações pedidas pela equipe. Contratado à parte, só no Sênior, com implantação; não entra no teste grátis. */
export const PACOTE_IA = { nome: 'Pacote Sara', preco: 139.99, plano: 'senior' as PlanoId, recursos: ['sara'] }

/**
 * Monitor GERID (Leitor e Painel do INSS): complemento cobrado por protocolo ativo (decisão do Felipe, 18/12/2026).
 * Cada plano inclui uma cota; quem precisa de mais contrata uma faixa. Igual a hiadv_gerid_cota no banco (docs/sql/hiadv88).
 * A leitura é sempre disparada por um clique da pessoa na tela do INSS: o HiAdv nunca pede a senha do gov.br.
 */
export const COTA_GERID: Record<PlanoId, number> = { pro: 15, premium: 50, senior: 150, supremo: 150 }
export const COTA_GERID_TESTE = 60
export type FaixaGerid = { protocolos: 100 | 300 | 1000; preco: number }
export const COMPLEMENTO_GERID = {
  nome: 'Monitor GERID',
  faixas: [{ protocolos: 100, preco: 29.9 }, { protocolos: 300, preco: 59.9 }, { protocolos: 1000, preco: 119.9 }] as FaixaGerid[],
  /** Protocolo conta enquanto não estiver concluído ou enquanto tiver andamento nos últimos N dias. */
  diasAtivo: 60,
  /** Depois de chegar a 100%, a leitura de protocolos novos segue por N dias antes de esperar a troca de faixa. */
  tolerancia: 30,
}
/** Cota total do escritório: a do plano (ou do teste) mais a faixa contratada. */
export function cotaGerid(plano: PlanoId, emTeste: boolean, faixa: number): number {
  return (emTeste ? COTA_GERID_TESTE : COTA_GERID[plano]) + (faixa > 0 ? faixa : 0)
}
/** ok: abaixo de 80%; perto: 80% ou mais; cheia: 100% ou mais. */
export function estadoCotaGerid(usados: number, cota: number): 'ok' | 'perto' | 'cheia' {
  if (cota <= 0 || usados >= cota) return 'cheia'
  return usados >= cota * 0.8 ? 'perto' : 'ok'
}

/** Quantos agentes podem rodar na mesma etapa (null = sem limite). Igual a hiadv_agentes_por_etapa no banco. */
export function agentesPorEtapa(recursos: string[]): number | null {
  if (recursos.includes('automacoes')) return null
  return recursos.includes('ia') ? 3 : 1
}
/** Agentes de modo básico liberados no Júnior; do Pleno em diante, todos os modos básicos. */
export const AGENTES_BASICOS_JUNIOR = ['conferente_dados', 'pedido_documentos', 'mensageira', 'acompanhamento']

/** Plano mínimo que inclui o recurso (para o selo "no plano Pleno"). */
export function planoMinimo(recurso: string): PlanoId | null {
  for (const p of ['pro', 'premium', 'senior'] as PlanoId[]) if (RECURSOS_POR_PLANO[p].includes(recurso)) return p
  return null
}

/** Rótulo de onde o recurso está: "Pleno", "Sênior" ou "Pacote Sara". */
export function ondeEsta(recurso: string): string | null {
  if (PACOTE_IA.recursos.includes(recurso)) return PACOTE_IA.nome
  const p = planoMinimo(recurso)
  return p ? ({ pro: 'Júnior', premium: 'Pleno', senior: 'Sênior', supremo: 'Master' } as const)[p] : null
}

/** Recurso de cada conector da tela Integrações. */
export const RECURSO_DO_CONECTOR: Record<string, string> = {
  cnj: 'publicacoes', djen_oab: 'publicacoes', email_intimacoes: 'intimacoes_conectadas', csv_intimacoes: 'intimacoes_conectadas', google_agenda: 'agenda',
  escavador: 'intimacoes_avancadas', judit: 'intimacoes_avancadas', webhook_intimacoes: 'webhook', zapsign: 'assinatura', asaas: 'financeiro',
  clicksign: 'assinatura_plus', d4sign: 'assinatura_plus', google_drive: 'drive',
  claude: 'ia', ia_openai: 'ia', ia_gemini: 'ia', ia_compat: 'ia', ia_anthropic: 'sara', whatsapp: 'whatsapp', captacao: 'captacao', gmail: 'sara', meta_ads: 'api',
}
