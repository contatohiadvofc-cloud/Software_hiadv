/** Lembretes de perícia e audiência ao cliente (hiadv63). O Meu Processo lembra sempre; o WhatsApp é opcional. */
import { mascaraTelefone } from './clientes'
export type ConfigLembretes = {
  whatsapp: boolean; modelo: string; idioma: string; alteradoPor: string | null; alteradoEm: string | null
  whatsappConectado: boolean; clientesAceitaram: number; enviados30d: number; falhas30d: number
  /** Por onde sai: direto pela Meta (conector WhatsApp) ou pelo Conversapp do escritório. */
  provedor: Provedor; conversappCanal: string | null; conversappFinal: string | null
}
export type Provedor = 'meta' | 'conversapp'
/**
 * Campo "Número do WhatsApp no Conversapp": aceita o número do jeito que vier (colado com +55,
 * espaço, traço ou ponto) e mostra no formato (49) 3555-6767 ou (49) 98817-0499.
 * Se a pessoa colar o código do canal do Conversapp (tem letras), fica como está.
 */
export function mascaraCanal(v: string): string {
  const t = v.trim()
  if (/[A-Za-z]/.test(t)) return t.replace(/\s+/g, '').slice(0, 64)
  return mascaraTelefone(v)
}

/** Número com DDD (10 ou 11 dígitos, sem o 55) ou código do canal do Conversapp. */
export function canalValido(v: string): boolean {
  const t = v.trim()
  if (/[A-Za-z]/.test(t)) return /^[A-Za-z0-9-]{8,64}$/.test(t)
  let d = t.replace(/\D/g, '')
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2)
  return d.length === 10 || d.length === 11
}

export type EdicaoLembretes = { whatsapp: boolean; modelo: string; idioma: string; confirmo: boolean; provedor: Provedor; canal: string }

export const MODELO_PADRAO = 'lembrete_compromisso'

/** Mesmo texto de supabase/functions/lembretes/nucleo.ts (MODELO_LEMBRETE), para o escritório cadastrar na Meta. */
export const TEXTO_MODELO = 'Olá, {{nome}}! Lembrete do escritório {{escritorio}}: a sua {{tipo}} é {{quando}}, dia {{dia}}, às {{hora}}. Local: {{local}}. Leve documento com foto. Dúvidas? Fale com a equipe pelo Meu Processo.'

export function validarLembretes(e: EdicaoLembretes): string | null {
  const m = e.modelo.trim().toLowerCase()
  if (!/^[a-z0-9_]{1,512}$/.test(m)) return 'Use o nome do modelo exatamente como está na Meta (letras minúsculas, números e _).'
  if (!/^[a-z]{2}(_[A-Z]{2})?$/.test(e.idioma.trim())) return 'Idioma inválido. Use pt_BR.'
  if (e.provedor === 'conversapp' && e.canal.trim() && !canalValido(e.canal)) return 'Confira o número do WhatsApp do escritório: DDD e número, como (49) 3555-6767.'
  if (e.whatsapp && e.provedor === 'conversapp' && !e.canal.trim()) return 'Informe o número do WhatsApp do escritório no Conversapp.'
  if (e.whatsapp && !e.confirmo) return 'Confirme que o modelo já foi aprovado pela Meta.'
  return null
}

/** Chave da API do Conversapp: vazia apaga; senão, inteira e sem espaços. */
export function validarChaveConversapp(k: string): string | null {
  const t = k.trim()
  if (!t) return null
  return t.length < 16 || t.length > 4000 || /\s/.test(t) ? 'Cole a chave da API inteira, sem espaços.' : null
}
