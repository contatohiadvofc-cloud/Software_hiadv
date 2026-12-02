// Pós-venda do HiAdv: suporte aos ADM, implantação em 7 dias, contratação e cobranças (Asaas).
// O servidor é a fonte da verdade (docs/sql/hiadv48-posvenda-suporte-cobranca.sql); aqui ficam tipos, rótulos e regras de tela.

export type CategoriaChamado = 'duvida' | 'problema' | 'pedido' | 'financeiro' | 'implantacao'
export type StatusChamado = 'aberto' | 'respondido' | 'resolvido'
export type MsgChamado = { autor: string; hiadv: boolean; texto: string; em: string }
export type Chamado = {
  id: string; escritorio: string; escritorioNome: string; assunto: string; categoria: CategoriaChamado; status: StatusChamado
  abertoPor: string; criadoEm: string; prazoResposta: string; respondidoEm: string | null; resolvidoEm: string | null; mensagens: MsgChamado[]
}
export const NOMES_CATEGORIA: Record<CategoriaChamado, string> = { duvida: 'Dúvida', problema: 'Algo não funciona', pedido: 'Pedido de ajuste', financeiro: 'Pagamento', implantacao: 'Implantação' }
export const NOMES_STATUS_CHAMADO: Record<StatusChamado, string> = { aberto: 'Aguardando o HiAdv', respondido: 'Respondido', resolvido: 'Resolvido' }

export type StatusCobranca = 'rascunho' | 'emitida' | 'paga' | 'vencida' | 'cancelada' | 'erro'
export type Cobranca = {
  id: string; escritorio: string; descricao: string; valor: number; vencimento: string; referencia: string | null; status: StatusCobranca
  linkFatura: string | null; linkBoleto: string | null; linhaDigitavel: string | null; pixCopia: string | null; erro: string | null; pagoEm: string | null
}
export const NOMES_STATUS_COBRANCA: Record<StatusCobranca, string> = { rascunho: 'A emitir', emitida: 'Aguardando pagamento', paga: 'Paga', vencida: 'Vencida', cancelada: 'Cancelada', erro: 'Não emitida' }
export const TOM_COBRANCA: Record<StatusCobranca, 'neutral' | 'info' | 'success' | 'danger' | 'warning'> = { rascunho: 'neutral', emitida: 'info', paga: 'success', vencida: 'danger', cancelada: 'neutral', erro: 'warning' }

export type DadosCobranca = { nome: string; documento: string; email: string; telefone: string; cep: string; numero: string }
export type ConfigCobranca = { ambiente: 'sandbox' | 'producao' | null; temChave: boolean; temWebhook: boolean }

export type PosVendaEscritorio = {
  id: string; nome: string; plano: string | null; situacao: string | null; testeAte: string | null; pagoAte: string | null
  implantacaoFeitos: number; implantacaoInicio: string | null; implantacaoConcluida: string | null
  chamadosAbertos: number; chamadosAtrasados: number; cobrancaAberta: Cobranca | null; temDadosCobranca: boolean; ultimoAcesso: string | null
}
export type Implantacao = { feitos: Record<string, { em: string; por: string }>; agenda: { inicio: string | null; fundador: string | null; obs: string | null; concluidaEm: string | null } | null }

/** Roteiro da implantação em 7 dias, do lado do escritório. Os ids ficam gravados: não renomear. */
export const IMPLANTACAO: { dia: string; titulo: string; itens: { id: string; texto: string }[] }[] = [
  { dia: 'd1', titulo: 'Dia 1 · Diagnóstico', itens: [
    { id: 'd1-reuniao', texto: 'Reunião de diagnóstico com o fundador: áreas, quem faz o quê, gargalos e metas dos próximos 3 meses' },
    { id: 'd1-dados', texto: 'Dados do escritório, logo, cidade, WhatsApp e OABs acompanhadas' },
    { id: 'd1-equipe', texto: 'Equipe cadastrada com o papel certo e acessos conferidos' },
    { id: 'd1-app', texto: 'App instalado nos celulares e computadores da equipe' },
  ] },
  { dia: 'd2', titulo: 'Dia 2 · Áreas e etapas', itens: [
    { id: 'd2-areas', texto: 'Áreas ligadas e etapas ajustadas, com os responsáveis' },
    { id: 'd2-checklist', texto: 'Checklists e campos de cada tipo de caso' },
    { id: 'd2-feriados', texto: 'Feriados da comarca cadastrados' },
  ] },
  { dia: 'd3', titulo: 'Dia 3 · Migração', itens: [
    { id: 'd3-importar', texto: 'Clientes, casos e prazos importados da planilha' },
    { id: 'd3-conferir', texto: 'Conferência por amostragem (mínimo 20 casos)' },
    { id: 'd3-publicacoes', texto: 'Publicações da semana conferidas com o que o escritório já tinha' },
  ] },
  { dia: 'd4', titulo: 'Dia 4 · Integrações e financeiro', itens: [
    { id: 'd4-integracoes', texto: 'Integrações ligadas pelos próprios gestores (chaves coladas em Integrações)' },
    { id: 'd4-financeiro', texto: 'Honorários e regras do financeiro configurados' },
  ] },
  { dia: 'd5', titulo: 'Dia 5 · Atendimento e cliente', itens: [
    { id: 'd5-funil', texto: 'Funil de atendimentos e origem de cada contato' },
    { id: 'd5-meu-processo', texto: 'Meu Processo testado com um cliente (CPF cadastrado na ficha)' },
  ] },
  { dia: 'd6', titulo: 'Dia 6 · Automações', itens: [
    { id: 'd6-agentes', texto: 'Agentes e automações simulados antes de ligar' },
    { id: 'd6-ia', texto: 'IA do escritório e Redatora configuradas (quando o plano tem)' },
  ] },
  { dia: 'd7', titulo: 'Dia 7 · Rodagem e entrega', itens: [
    { id: 'd7-uso-real', texto: 'Um dia de uso real com o fundador acompanhando' },
    { id: 'd7-gestor', texto: 'Gestor que cuida do sistema no dia a dia treinado' },
    { id: 'd7-entrega', texto: 'Roteiro do escritório entregue e implantação concluída' },
  ] },
]
export const TOTAL_IMPLANTACAO = IMPLANTACAO.reduce((n, d) => n + d.itens.length, 0)
export const progressoImplantacao = (feitos: number) => Math.round((Math.min(feitos, TOTAL_IMPLANTACAO) / TOTAL_IMPLANTACAO) * 100)

/** "Resposta até hoje, 16:00" / "até amanhã, 11:00" / "atrasado". */
export function prazoTexto(prazo: string, agora = new Date()): { texto: string; atrasado: boolean } {
  const p = new Date(prazo)
  if (p.getTime() < agora.getTime()) return { texto: 'Resposta atrasada', atrasado: true }
  const dia = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
  const hora = p.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
  const amanha = new Date(agora.getTime() + 864e5)
  const quando = dia(p) === dia(agora) ? 'hoje' : dia(p) === dia(amanha) ? 'amanhã' : p.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })
  return { texto: `Resposta até ${quando}, ${hora}`, atrasado: false }
}

/** CPF (11) ou CNPJ (14) com dígitos verificadores válidos. */
export function documentoValido(doc: string): boolean {
  const d = doc.replace(/\D/g, '')
  if (!/^(\d{11}|\d{14})$/.test(d) || /^(\d)\1+$/.test(d)) return false
  const dv = (base: string, pesos: number[]) => { const s = pesos.reduce((a, p, i) => a + Number(base[i]) * p, 0) % 11; return s < 2 ? 0 : 11 - s }
  if (d.length === 11) {
    const p1 = [10, 9, 8, 7, 6, 5, 4, 3, 2], p2 = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]
    return dv(d, p1) === Number(d[9]) && dv(d, p2) === Number(d[10])
  }
  const q1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], q2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  return dv(d, q1) === Number(d[12]) && dv(d, q2) === Number(d[13])
}

export const lerCobranca = (c: Record<string, unknown>): Cobranca => ({
  id: String(c.id), escritorio: String(c.escritorio ?? ''), descricao: String(c.descricao ?? ''), valor: Number(c.valor ?? 0), vencimento: String(c.vencimento ?? ''),
  referencia: (c.referencia as string) ?? null, status: (c.status as StatusCobranca) ?? 'rascunho', linkFatura: (c.link_fatura as string) ?? null, linkBoleto: (c.link_boleto as string) ?? null,
  linhaDigitavel: (c.linha_digitavel as string) ?? null, pixCopia: (c.pix_copia as string) ?? null, erro: (c.erro as string) ?? null, pagoEm: (c.pago_em as string) ?? null,
})
export const lerChamado = (c: Record<string, unknown>): Chamado => ({
  id: String(c.id), escritorio: String(c.escritorio ?? ''), escritorioNome: String(c.escritorio_nome ?? ''), assunto: String(c.assunto ?? ''),
  categoria: (c.categoria as CategoriaChamado) ?? 'duvida', status: (c.status as StatusChamado) ?? 'aberto', abertoPor: String(c.aberto_por ?? ''),
  criadoEm: String(c.criado_em ?? ''), prazoResposta: String(c.prazo_resposta ?? ''), respondidoEm: (c.respondido_em as string) ?? null, resolvidoEm: (c.resolvido_em as string) ?? null,
  mensagens: ((c.mensagens as Record<string, unknown>[]) ?? []).map((m) => ({ autor: String(m.autor ?? ''), hiadv: m.hiadv === true, texto: String(m.texto ?? ''), em: String(m.em ?? '') })),
})
