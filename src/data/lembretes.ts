/** Lembretes de perícia e audiência ao cliente (hiadv63). O Meu Processo lembra sempre; o WhatsApp é opcional. */
export type ConfigLembretes = {
  whatsapp: boolean; modelo: string; idioma: string; alteradoPor: string | null; alteradoEm: string | null
  whatsappConectado: boolean; clientesAceitaram: number; enviados30d: number; falhas30d: number
  /** Por onde sai: direto pela Meta (conector WhatsApp) ou pelo Conversapp do escritório. */
  provedor: Provedor; conversappCanal: string | null; conversappFinal: string | null
}
export type Provedor = 'meta' | 'conversapp'
export type EdicaoLembretes = { whatsapp: boolean; modelo: string; idioma: string; confirmo: boolean; provedor: Provedor; canal: string }

export const MODELO_PADRAO = 'lembrete_compromisso'

/** Mesmo texto de supabase/functions/lembretes/nucleo.ts (MODELO_LEMBRETE), para o escritório cadastrar na Meta. */
export const TEXTO_MODELO = 'Olá, {{nome}}! Lembrete do escritório {{escritorio}}: a sua {{tipo}} é {{quando}}, dia {{dia}}, às {{hora}}. Local: {{local}}. Leve documento com foto. Dúvidas? Fale com a equipe pelo Meu Processo.'

export function validarLembretes(e: EdicaoLembretes): string | null {
  const m = e.modelo.trim().toLowerCase()
  if (!/^[a-z0-9_]{1,512}$/.test(m)) return 'Use o nome do modelo exatamente como está na Meta (letras minúsculas, números e _).'
  if (!/^[a-z]{2}(_[A-Z]{2})?$/.test(e.idioma.trim())) return 'Idioma inválido. Use pt_BR.'
  if (e.provedor === 'conversapp' && e.canal.trim() && !/^[A-Za-z0-9-]{8,64}$/.test(e.canal.trim())) return 'O canal do Conversapp é o código do número (letras, números e traços).'
  if (e.whatsapp && e.provedor === 'conversapp' && !e.canal.trim()) return 'Informe o canal (número) do Conversapp.'
  if (e.whatsapp && !e.confirmo) return 'Confirme que o modelo já foi aprovado pela Meta.'
  return null
}

/** Chave da API do Conversapp: vazia apaga; senão, inteira e sem espaços. */
export function validarChaveConversapp(k: string): string | null {
  const t = k.trim()
  if (!t) return null
  return t.length < 16 || t.length > 4000 || /\s/.test(t) ? 'Cole a chave da API inteira, sem espaços.' : null
}
