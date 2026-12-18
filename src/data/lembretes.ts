/** Lembretes de perícia e audiência ao cliente (hiadv63). O Meu Processo lembra sempre; o WhatsApp é opcional. */
export type ConfigLembretes = {
  whatsapp: boolean; modelo: string; idioma: string; alteradoPor: string | null; alteradoEm: string | null
  whatsappConectado: boolean; clientesAceitaram: number; enviados30d: number; falhas30d: number
}
export type EdicaoLembretes = { whatsapp: boolean; modelo: string; idioma: string; confirmo: boolean }

export const MODELO_PADRAO = 'lembrete_compromisso'

/** Mesmo texto de supabase/functions/lembretes/nucleo.ts (MODELO_LEMBRETE), para o escritório cadastrar na Meta. */
export const TEXTO_MODELO = 'Olá, {{nome}}! Lembrete do escritório {{escritorio}}: a sua {{tipo}} é {{quando}}, dia {{dia}}, às {{hora}}. Local: {{local}}. Leve documento com foto. Dúvidas? Fale com a equipe pelo Meu Processo.'

export function validarLembretes(e: EdicaoLembretes): string | null {
  const m = e.modelo.trim().toLowerCase()
  if (!/^[a-z0-9_]{1,512}$/.test(m)) return 'Use o nome do modelo exatamente como está na Meta (letras minúsculas, números e _).'
  if (!/^[a-z]{2}(_[A-Z]{2})?$/.test(e.idioma.trim())) return 'Idioma inválido. Use pt_BR.'
  if (e.whatsapp && !e.confirmo) return 'Confirme que o modelo já foi aprovado pela Meta.'
  return null
}
