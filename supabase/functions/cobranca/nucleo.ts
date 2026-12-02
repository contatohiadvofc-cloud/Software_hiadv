// Núcleo da função "cobranca" (Asaas do HiAdv): código puro, testado em tests/unit/cobranca-nucleo.test.ts.

export type Pagador = { nome: string; documento: string; email: string; telefone?: string | null; cep?: string | null; numero?: string | null; asaas_cliente?: string | null }
export type Cobranca = { id: string; escritorio: string; descricao: string; valor: number; vencimento: string; status: string }

export const baseAsaas = (ambiente: string | null | undefined) => ambiente === 'producao' ? 'https://api.asaas.com/v3' : 'https://api-sandbox.asaas.com/v3'

export function corpoCliente(p: Pagador, escritorio: string) {
  const fone = (p.telefone ?? '').replace(/\D/g, '')
  return {
    name: p.nome.slice(0, 120), cpfCnpj: p.documento.replace(/\D/g, ''), email: p.email,
    ...(fone.length >= 10 ? { mobilePhone: fone.replace(/^55(?=\d{10,11}$)/, '') } : {}),
    ...(p.cep ? { postalCode: p.cep.replace(/\D/g, '') } : {}), ...(p.numero ? { addressNumber: p.numero } : {}),
    externalReference: escritorio, notificationDisabled: false,
  }
}

/** Boleto com Pix junto (UNDEFINED deixa o pagador escolher boleto, Pix ou cartão na fatura). */
export function corpoCobranca(c: Cobranca, cliente: string, nomeEscritorio: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.vencimento)) throw new Error('Vencimento inválido.')
  if (!(c.valor >= 5)) throw new Error('Valor mínimo de R$ 5,00.')
  return {
    customer: cliente, billingType: 'UNDEFINED', value: Math.round(c.valor * 100) / 100, dueDate: c.vencimento,
    description: `${c.descricao} · ${nomeEscritorio}`.slice(0, 500), externalReference: c.id,
    fine: { value: 2 }, interest: { value: 1 },
  }
}

export function lerPagamento(d: unknown): { asaas_id: string; link_fatura: string | null; link_boleto: string | null } | null {
  const o = (d ?? {}) as Record<string, unknown>
  const id = typeof o.id === 'string' && /^pay_[A-Za-z0-9]{6,60}$/.test(o.id) ? o.id : null
  if (!id) return null
  const url = (v: unknown) => typeof v === 'string' && /^https:\/\//.test(v) ? v : null
  return { asaas_id: id, link_fatura: url(o.invoiceUrl), link_boleto: url(o.bankSlipUrl) }
}

export function erroAsaas(d: unknown, status: number): string {
  const e = ((d ?? {}) as { errors?: { description?: string }[] }).errors?.[0]?.description
  if (status === 401) return 'O Asaas recusou a chave. Confira a chave e o ambiente (sandbox ou produção) na Central.'
  return (e ? `Asaas: ${e}` : `O Asaas respondeu ${status}.`).slice(0, 300)
}

/** Eventos do webhook que mudam a cobrança. */
export const EVENTOS_ASAAS = new Set(['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED_IN_CASH', 'PAYMENT_OVERDUE', 'PAYMENT_DELETED', 'PAYMENT_REFUNDED'])
