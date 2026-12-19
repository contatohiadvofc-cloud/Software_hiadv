// Adesão ao HiAdv: questionário curto, plano recomendado e pedido. Também as indicações com cortesia.
export type PlanoId = 'pro' | 'premium' | 'senior' | 'supremo'
export type Respostas = { atuacao?: string; processos?: string; oabs?: string; areas?: string[]; prioridades?: string[]; implantacao?: 'assistida' | 'sozinho' }

export type Pergunta = { id: keyof Respostas; titulo: string; dica?: string; multipla?: boolean; max?: number; opcoes: { valor: string; rotulo: string }[] }

export const PERGUNTAS: Pergunta[] = [
  { id: 'atuacao', titulo: 'Como você trabalha hoje?', opcoes: [
    { valor: 'sozinho', rotulo: 'Sozinho(a)' },
    { valor: 'dupla', rotulo: 'Com 1 assistente ou sócio' },
    { valor: 'equipe', rotulo: 'Com equipe de 3 a 10 pessoas' },
    { valor: 'grande', rotulo: 'Com mais de 10 pessoas' },
  ] },
  { id: 'processos', titulo: 'Quantos processos ativos, mais ou menos?', opcoes: [
    { valor: 'ate100', rotulo: 'Até 100' },
    { valor: '100a500', rotulo: 'De 100 a 500' },
    { valor: '500mais', rotulo: 'Mais de 500' },
  ] },
  { id: 'oabs', titulo: 'Quantas OABs o escritório precisa acompanhar nas publicações?', opcoes: [
    { valor: '1', rotulo: 'Uma' },
    { valor: '2a3', rotulo: 'Duas ou três' },
    { valor: '4mais', rotulo: 'Quatro ou mais' },
  ] },
  { id: 'areas', titulo: 'Em quais áreas você atua?', dica: 'Pode marcar mais de uma.', multipla: true, opcoes: [
    { valor: 'previdenciario', rotulo: 'Previdenciário' }, { valor: 'trabalhista', rotulo: 'Trabalhista' },
    { valor: 'civel', rotulo: 'Cível' }, { valor: 'familia', rotulo: 'Família' },
    { valor: 'bancario', rotulo: 'Bancário' }, { valor: 'criminal', rotulo: 'Criminal' },
    { valor: 'tributario', rotulo: 'Tributário' }, { valor: 'outra', rotulo: 'Outra' },
  ] },
  { id: 'prioridades', titulo: 'O que mais pesa no seu dia hoje?', dica: 'Escolha até três.', multipla: true, max: 3, opcoes: [
    { valor: 'prazos', rotulo: 'Não perder prazos e intimações' },
    { valor: 'organizar', rotulo: 'Organizar casos e documentos' },
    { valor: 'contatos', rotulo: 'Responder e converter novos contatos' },
    { valor: 'cliente', rotulo: 'Manter o cliente informado' },
    { valor: 'financeiro', rotulo: 'Controlar financeiro e honorários' },
    { valor: 'equipe', rotulo: 'Acompanhar a produtividade da equipe' },
    { valor: 'ia', rotulo: 'Usar IA para peças e documentos' },
  ] },
]

export type Plano = { id: PlanoId; nome: string; preco: number; fundador: number; resumo: string; limites: string; destaques: string[]; emBreve?: boolean; aPartirDe?: boolean
  /** Acessos: gestores, colaboradores e o total que o plano permite (Júnior: 2 no total, em qualquer combinação). */
  acessos: { gestores: number; colaboradores: number; total: number }
}

export const PLANOS: Plano[] = [
  { id: 'pro', nome: 'Júnior', preco: 99.9, fundador: 99.9, resumo: 'O básico para o advogado autônomo não perder prazo e manter o cliente informado.', limites: '2 acessos (2 gestores, ou 1 gestor e 1 colaborador) e 1 OAB acompanhada',
    acessos: { gestores: 2, colaboradores: 1, total: 2 },
    destaques: ['Casos por área, em etapas, com o que falta para avançar', 'Prazos com feriados nacionais, recesso forense e os feriados da comarca que o escritório cadastrar', 'Publicações do diário oficial pela OAB', 'App Meu Processo para o cliente acompanhar o caso', 'Atendimentos com cadastro manual ou por planilha', 'Agentes sem IA: um por etapa confere os dados, pede documentos, deixa o aviso ao cliente pronto e agenda o retorno', 'Conversas da equipe: chat, áudio e grupos', 'Financeiro básico: honorário de valor fixo, parcelas e atrasos', 'Intimações também pelo Escavador ou pela JUDIT, com a conta do escritório', 'Integrações básicas: DJEN, e-mail de intimações, planilha e Google Agenda', 'Monitor GERID com 15 protocolos do INSS: cada andamento lido vira a tarefa certa, sem pedir a senha do gov.br'] },
  { id: 'premium', nome: 'Pleno', preco: 184.5, fundador: 184.5, resumo: 'Para o escritório com equipe, atendimento e financeiro.', limites: '3 gestores, 6 colaboradores e 3 OABs',
    acessos: { gestores: 3, colaboradores: 6, total: 9 },
    destaques: ['Tudo do Júnior', 'WhatsApp vinculado: quem chama no número do escritório vira um card de atendimento, com a Triagem logo em seguida', 'Agentes sem IA em todos os modos básicos, até 3 por etapa', 'Financeiro completo: honorários de êxito e mistos, além do valor fixo', 'Relatórios, horas e rodízio da equipe', 'Monitor GERID com 50 protocolos do INSS', 'IA própria: o escritório conecta a chave da IA que já usa (Claude, OpenAI ou Gemini) e os agentes trabalham dentro do que o plano libera', 'Redatora: com dados e checklist completos, a IA do escritório escreve o rascunho da peça com o modelo e as teses da Biblioteca, para revisão', 'Mais integrações: webhook e ZapSign'] },
  { id: 'senior', nome: 'Sênior', preco: 328.79, fundador: 328.79, resumo: 'Tudo o que o HiAdv faz, com todas as integrações e as automações do escritório.', limites: 'Até 4 gestores e 20 acessos no total, com as permissões que o gestor escolher, e 10 OABs',
    acessos: { gestores: 4, colaboradores: 16, total: 20 },
    destaques: ['Tudo do Pleno', 'Todas as integrações do HiAdv', 'Protocolo pela automação do escritório: a peça aprovada segue, depois de duas confirmações, com os PDFs na ordem de juntada, e o número do protocolo volta para o caso', 'Captação unificada: site, formulário do anúncio e WhatsApp no mesmo funil, com a origem de cada contato', 'Chatbot de primeiro atendimento, com roteiro montado junto com o escritório, que passa o caso ao responsável com o resumo', 'Fluxos de agentes sem limite por etapa', 'Monitor GERID com 150 protocolos do INSS', 'API', 'Pode contratar o Pacote Sara: a assistente que executa as ações pedidas pela equipe, por R$ 139,99 a mais por mês'] },
  { id: 'supremo', nome: 'Master', preco: 524.5, fundador: 524.5, aPartirDe: true, resumo: 'Plano antigo, mantido só para quem já é cliente.', limites: 'Os mesmos acessos do contrato', emBreve: true,
    acessos: { gestores: 5, colaboradores: 8, total: 13 },
    destaques: ['O mesmo que o Sênior'] },
]

/** Teste grátis: 30 dias com tudo do Sênior (sem o Pacote Sara), até 60 processos, 1 gestor e 2 pessoas da equipe. */
export const TESTE = { dias: 30, processos: 60, gestores: 1, colaboradores: 2, plano: 'senior' as PlanoId }

/** Quantas pessoas cabem numa chamada de voz ou vídeo: o total de acessos do plano (no Master, o contratado). */
export function limiteChamada(plano: PlanoId | null | undefined, contratado?: number | null): number {
  if (!plano) return 13
  if (plano === 'supremo' && contratado && contratado > 0) return contratado
  return PLANOS.find((p) => p.id === plano)!.acessos.total
}

/** Planos exibidos no /aderir e no site: o Master, que não é mais oferecido, fica só nos dados. */
export const PLANOS_VISIVEIS: Plano[] = PLANOS.filter((p) => !p.emBreve)

/** Preço como aparece no site: "a partir de" no Master. */
export const precoTela = (p: Plano, brl: (v: number) => string) => (p.aPartirDe ? `a partir de ${brl(p.preco)}` : brl(p.preco))
export const plano = (id: PlanoId) => PLANOS.find((p) => p.id === id)!

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const preco = (v: number) => BRL.format(v)

/** Recomendação simples e explicada. Sênior vem com "comece pelo Pleno" enquanto não é liberado. */
export function recomendar(r: Respostas): { plano: PlanoId; motivos: string[]; comecarCom: PlanoId | null } {
  const pr = r.prioridades ?? []
  const motivos: string[] = []
  const temEquipe = r.atuacao === 'equipe' || r.atuacao === 'grande'
  if (r.atuacao === 'grande' || r.oabs === '4mais') {
    if (pr.includes('ia')) motivos.push('A IA própria já vem a partir do Pleno. A Sara, que executa as ações pedidas pela equipe, é o Pacote Sara, contratado à parte no Sênior.')
    if (r.atuacao === 'grande') motivos.push('O Sênior tem até 20 acessos, com as permissões que você escolher.')
    if (r.oabs === '4mais') motivos.push('O Sênior acompanha até 10 OABs nas publicações.')
    return { plano: 'senior', motivos, comecarCom: null }
  }
  if (pr.includes('ia')) motivos.push('No Pleno, o escritório conecta a IA que já usa e os agentes trabalham com ela.')
  if (temEquipe) motivos.push('Com equipe, você acompanha quem faz o quê e a carga de cada pessoa.')
  if (r.oabs && r.oabs !== '1') motivos.push('O Pleno acompanha até 3 OABs nas publicações.')
  if (pr.includes('financeiro')) motivos.push('Honorários de êxito e mistos estão no Pleno.')
  if (pr.includes('equipe')) motivos.push('Produtividade da equipe está no Pleno.')
  if (pr.includes('contatos')) motivos.push('No Pleno, quem chama no WhatsApp do escritório vira atendimento sozinho.')
  if (motivos.length) {
    return { plano: 'premium', motivos, comecarCom: null }
  }
  if (pr.includes('prazos') || !pr.length) motivos.push('Prazos, publicações e intimações já vêm no Júnior.')

  if (pr.includes('cliente')) motivos.push('O app Meu Processo, para o cliente acompanhar o caso, já vem no Júnior.')
  if (pr.includes('organizar')) motivos.push('Casos por área e documentos a partir de modelos já vêm no Júnior.')
  return { plano: 'pro', motivos, comecarCom: null }
}

export type FormAdesao = { nome: string; email: string; whatsapp: string; oab: string; escritorio: string; cidade: string; uf: string; consentimento: boolean }

export function validarAdesao(f: FormAdesao): string | null {
  if (f.nome.trim().length < 2) return 'Informe o seu nome.'
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) return 'E-mail inválido.'
  const w = f.whatsapp.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  if (!/^\d{10,11}$/.test(w)) return 'WhatsApp com DDD e número.'
  if (f.uf && !/^[A-Za-z]{2}$/.test(f.uf.trim())) return 'UF com duas letras.'
  if (!f.consentimento) return 'Marque que concorda com o uso dos dados para o contato.'
  return null
}

/** Todos os erros de uma vez, por campo (na ordem do formulário), para mostrar junto de cada campo. */
export type ErrosAdesao = Partial<Record<'nome' | 'email' | 'whatsapp' | 'uf' | 'consentimento', string>>
export function errosAdesao(f: FormAdesao): ErrosAdesao {
  const e: ErrosAdesao = {}
  if (f.nome.trim().length < 2) e.nome = 'Informe o seu nome.'
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) e.email = f.email.trim() ? 'E-mail inválido. Confira se tem @ e o domínio (ex.: nome@escritorio.com.br).' : 'Informe o seu e-mail.'
  const w = f.whatsapp.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  if (!/^\d{10,11}$/.test(w)) e.whatsapp = 'WhatsApp com DDD e número.'
  if (f.uf && !/^[A-Za-z]{2}$/.test(f.uf.trim())) e.uf = 'UF com duas letras.'
  if (!f.consentimento) e.consentimento = 'Marque que concorda com o uso dos dados para o contato.'
  return e
}

/** Máscara do WhatsApp enquanto digita: (49) 99999-0000. */
export function mascaraWhatsapp(v: string): string {
  const d = v.replace(/\D/g, '').replace(/^55(?=\d{11}$)/, '').slice(0, 11)
  if (d.length <= 2) return d.length ? `(${d}` : ''
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

export function respostasCompletas(r: Respostas): boolean {
  return PERGUNTAS.every((p) => (p.multipla ? (r[p.id] as string[] | undefined)?.length : r[p.id]))
}

/** Marca ou desmarca uma opção, respeitando o máximo. */
export function alternar(lista: string[] | undefined, valor: string, max?: number): string[] {
  const l = lista ?? []
  if (l.includes(valor)) return l.filter((x) => x !== valor)
  if (max && l.length >= max) return l
  return [...l, valor]
}

// ---------- Indicações ----------
export const REGRA_CORTESIA = 'Cada escritório que aderir pelo seu link e pagar a primeira mensalidade vale 20% de desconto em uma mensalidade do seu escritório. Os descontos somam mês a mês: quem indica 3 tem 3 mensalidades com 20% de desconto, até 12 por ano.'
export const WHATSAPP_HIADV = '49999730572'

export function codigoValido(c: string): boolean {
  return /^[A-Z2-9]{7}$/.test(c.trim().toUpperCase())
}

export function linkIndicacao(origem: string, codigo: string, hash = false): string {
  return `${origem.replace(/\/$/, '')}/${hash ? '#/' : ''}aderir?ref=${codigo}`
}

export function mensagemIndicacao(link: string): string {
  return `Uso o HiAdv no escritório para prazos, publicações, atendimentos e acompanhamento dos clientes. Se quiser conhecer, responda 5 perguntas e veja o plano que combina com você: ${link}`
}

export type Indicacao = { id: string; primeiroNome: string; plano: PlanoId; status: StatusAdesao; cortesia: Cortesia; criadoEm: string; quem: string | null; minha: boolean }
export type StatusAdesao = 'nova' | 'em_contato' | 'ativada' | 'recusada'
export type Cortesia = 'nenhuma' | 'pendente' | 'aplicada'
export const NOMES_STATUS: Record<StatusAdesao, string> = { nova: 'Pedido recebido', em_contato: 'Em contato', ativada: 'Ativado', recusada: 'Não seguiu' }
export const NOMES_CORTESIA: Record<Cortesia, string> = { nenhuma: '', pendente: '20% de desconto a aplicar', aplicada: '20% de desconto aplicado' }

export function resumoIndicacoes(l: Pick<Indicacao, 'status' | 'cortesia'>[]): { total: number; ativadas: number; meses: number } {
  return { total: l.length, ativadas: l.filter((x) => x.status === 'ativada').length, meses: l.filter((x) => x.cortesia !== 'nenhuma').length }
}

export type Adesao = {
  id: string; nome: string; email: string; whatsapp: string; oab: string | null; escritorio: string | null; cidade: string | null; uf: string | null
  plano: PlanoId; recomendado: PlanoId | null; respostas: Respostas; indicadorEmail: string | null; indicadorEscritorio: string | null
  status: StatusAdesao; fundador: boolean; cortesia: Cortesia; obs: string | null; criadoEm: string
}

/** Implantação assistida: opcional, só no plano Master. 7 dias com o fundador Deividy configurando, integrando e treinando a equipe. */
export const IMPLANTACAO = {
  valor: 800,
  dias: 7,
  plano: 'supremo' as PlanoId,
  /** O que a implantação inclui, além da configuração. */
  inclui: 'Configuração do sistema e treinamento da equipe: como usar o HiAdv, estratégias comerciais, planejamento organizacional e tudo o que o sistema consegue fazer, com o fundador Deividy acompanhando o escritório pessoalmente durante 7 dias.',
  pagamento: 'Dinheiro, cartão de débito, Pix, até 10x no cartão de crédito ou 3x no boleto',
  etapas: [
    { titulo: 'Dia 1 · Diagnóstico e planejamento', itens: ['Reunião com os gestores e planejamento organizacional: áreas, funções, metas e capacidade da equipe', 'Dados do escritório, logo, OABs e equipe cadastrados; papéis e acessos de cada pessoa', 'Treino 1: navegação, Seu dia, busca global, atalhos e aplicativo no celular (Android e iPhone)'] },
    { titulo: 'Dia 2 · Fluxos e áreas', itens: ['Áreas, etapas e modelos de caso montados por tipo de benefício ou ação', 'Campos personalizados, checklists de entrada e saída e responsáveis por área', 'Treino 2: casos, tarefas, passagem de bastão e prazos com feriados'] },
    { titulo: 'Dia 3 · Migração dos dados', itens: ['Importação de clientes, casos e prazos da planilha ou do sistema anterior, com conferência', 'Publicações pela OAB ligadas e conferidas com o escritório', 'Treino 3: clientes, documentos, agenda e o app Meu Processo do cliente'] },
    { titulo: 'Dia 4 · Integrações e financeiro', itens: ['Conexões ativadas: cobrança, assinatura digital, Google Drive, consulta processual', 'Financeiro e honorários configurados com as regras do escritório', 'Treino 4: financeiro, relatórios, conversas e chamadas da equipe'] },
    { titulo: 'Dia 5 · Estratégia comercial', itens: ['Estratégias comerciais: do primeiro contato ao contrato, com o funil de atendimentos e a origem de cada lead', 'Mesa do Suporte e Meu Processo: como manter o cliente informado depois do contrato', 'Treino 5: atendimentos, suporte ao cliente e indicadores comerciais'] },
    { titulo: 'Dia 6 · Automações e Sara', itens: ['Automações montadas e simuladas antes de ligar', 'Sara configurada com os limites definidos pelos gestores', 'Treino 6: automações, Sara e recrutamento'] },
    { titulo: 'Dia 7 · Rodagem assistida e entrega', itens: ['Dia de uso real com acompanhamento e ajustes finos', 'Revisão de acessos, segurança e cópias de segurança', 'Treino 7: dúvidas finais, gestor responsável pelo sistema e entrega do roteiro do escritório'] },
  ],
} as const
