// Fonte única do que cada plano inclui. A mesma lista vai para o banco (docs/sql/hiadv3-planos.sql).
import type { PlanoId } from './adesao'

export const RECURSOS_POR_PLANO: Record<PlanoId, string[]> = {
  // Júnior (o básico): prazos, publicações, casos e o cliente informado. Integrações básicas: DJEN, e-mail de intimações, planilha e Google Agenda.
  pro: ['casos', 'clientes', 'prazos', 'publicacoes', 'agenda', 'acompanhamento', 'documentos', 'celular',
    'intimacoes_conectadas', 'calc_prazos', 'conversas'],
  premium: [],
  senior: [],
  supremo: [],
}
// Pleno: atendimentos, equipe, dinheiro, calculadoras, captura avançada (Escavador, JUDIT, webhook), ZapSign, Asaas, Leitor do INSS e IA própria (a chave que o escritório já usa).
RECURSOS_POR_PLANO.premium = [...RECURSOS_POR_PLANO.pro, 'atendimentos', 'financeiro', 'relatorios', 'horas', 'atencao',
  'calculadoras', 'assinatura', 'cobranca', 'recrutamento', 'intimacoes_avancadas', 'webhook', 'leitor_inss', 'ia']
// Sênior: todas as integrações e as automações sem IA (conferência de dados, pedido de documentos, retorno agendado).
RECURSOS_POR_PLANO.senior = [...RECURSOS_POR_PLANO.premium, 'assinatura_plus', 'drive', 'identificador', 'whatsapp', 'api', 'automacoes']
// Master: não é mais oferecido; quem já tem mantém o que contratou (inclui a IA).
RECURSOS_POR_PLANO.supremo = [...RECURSOS_POR_PLANO.senior, 'sara']

/** Pacote Sara: a assistente do HiAdv que executa as ações pedidas pela equipe. Contratado à parte, só no Sênior, com implantação; não entra no teste grátis. */
export const PACOTE_IA = { nome: 'Pacote Sara', preco: 139.99, plano: 'senior' as PlanoId, recursos: ['sara'] }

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
  escavador: 'intimacoes_avancadas', judit: 'intimacoes_avancadas', webhook_intimacoes: 'webhook', zapsign: 'assinatura', asaas: 'cobranca',
  clicksign: 'assinatura_plus', d4sign: 'assinatura_plus', google_drive: 'drive',
  claude: 'ia', ia_openai: 'ia', ia_gemini: 'ia', ia_compat: 'ia', ia_anthropic: 'sara', whatsapp: 'whatsapp', gmail: 'sara', meta_ads: 'api',
}
