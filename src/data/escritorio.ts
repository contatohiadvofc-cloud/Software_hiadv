/** Wiki (antiga Biblioteca), integrações e agentes: tudo é do escritório em uso. */
export type TipoBiblioteca = 'modelo' | 'jurisprudencia' | 'referencia' | 'tese' | 'procedimento'
export const TIPOS_BIBLIOTECA: Array<{ tipo: TipoBiblioteca; rotulo: string; plural: string; ajuda: string }> = [
  { tipo: 'tese', rotulo: 'Tese', plural: 'Teses', ajuda: 'Linhas de argumentação do escritório para cada situação.' },
  { tipo: 'modelo', rotulo: 'Modelo', plural: 'Modelos', ajuda: 'Peças e documentos que servem de base: kit do cliente, requerimento, inicial, quesitos, recursos.' },
  { tipo: 'jurisprudencia', rotulo: 'Jurisprudência', plural: 'Jurisprudência', ajuda: 'Precedentes que o escritório aceita citar, com ementa e link.' },
  { tipo: 'referencia', rotulo: 'Referência', plural: 'Referências', ajuda: 'Doutrina, artigos, notas técnicas e trechos de fundamentação.' },
  { tipo: 'procedimento', rotulo: 'Procedimento', plural: 'Procedimentos', ajuda: 'Passo a passo da equipe: protocolo no Meu INSS, checklist de perícia, rotina de prazos.' },
]
/** Abas da Wiki: os tipos e, por último, Arquivos (tudo o que tem arquivo anexado, de qualquer tipo). */
export type AbaWiki = TipoBiblioteca | 'arquivos'
export const ABA_ARQUIVOS = { rotulo: 'Arquivos', ajuda: 'Tudo o que tem arquivo anexado (Word, PDF, planilha), de qualquer tipo.' }
export const naAba = (b: Pick<ItemBiblioteca, 'tipo' | 'arquivo' | 'arquivoNome'>, aba: AbaWiki) => (aba === 'arquivos' ? !!(b.arquivo || b.arquivoNome) : b.tipo === aba)

export type ItemBiblioteca = {
  id: string; tipo: TipoBiblioteca; titulo: string; area: string | null; peca: string | null
  conteudo: string | null; link: string | null; arquivo: string | null; arquivoNome: string | null; tamanho: number | null
  criadoPor: string | null; criadoEm: string
  /** Wiki (hiadv74): pasta, etiquetas e a última alteração. Sem o script, vêm vazias. */
  pasta: string | null; etiquetas: string[]; atualizadoEm: string | null
}
/** Versão anterior de um item da Wiki (hiadv74). */
export type VersaoWiki = { id: string; titulo: string; tipo: TipoBiblioteca; conteudo: string | null; arquivoNome: string | null; salvoPor: string | null; salvoEm: string }
/** Pacote de roteiros pronto (núcleo do HiAdv) que o gestor copia para a biblioteca do escritório. */
export type PacoteBiblioteca = { slug: string; nome: string; descricao: string; areas: string[]; itens: number; adicionados: number; titulos: string[] }

export function situacaoPacote(p: Pick<PacoteBiblioteca, 'itens' | 'adicionados'>): { pronto: boolean; botao: string } {
  if (p.adicionados >= p.itens) return { pronto: true, botao: 'Já está na sua Wiki' }
  if (p.adicionados > 0) return { pronto: false, botao: `Adicionar os ${p.itens - p.adicionados} que faltam` }
  return { pronto: false, botao: `Adicionar ${p.itens} roteiros` }
}

export type NovoItemBiblioteca = { tipo: TipoBiblioteca; titulo: string; area: string; peca: string; conteudo: string; link: string; pasta: string; etiquetas: string[] }

/** "INSS, perícia ,  inss" vira ["INSS", "perícia"]: até 10, até 30 letras cada, sem repetir (maiúscula não conta). */
export function lerEtiquetas(texto: string): string[] {
  const out: string[] = []
  for (const parte of texto.split(',')) {
    const e = parte.replace(/\s+/g, ' ').trim().slice(0, 30)
    if (e && !out.some((x) => x.toLowerCase() === e.toLowerCase())) out.push(e)
  }
  return out.slice(0, 10)
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
/** Cada palavra do filtro precisa aparecer no título, texto, peça, pasta, etiquetas ou nome do arquivo (sem acento). */
export function casaWiki(b: ItemBiblioteca, filtro: string): boolean {
  const palavras = semAcento(filtro).split(/\s+/).filter(Boolean)
  if (!palavras.length) return true
  const alvo = semAcento([b.titulo, b.peca, b.conteudo, b.pasta, b.arquivoNome, ...b.etiquetas].filter(Boolean).join(' '))
  return palavras.every((p) => alvo.includes(p))
}

/** Pastas em uso, em ordem alfabética (para o filtro e para sugerir ao salvar). */
export const pastasDe = (lista: ItemBiblioteca[]) => [...new Set(lista.map((b) => b.pasta).filter((p): p is string => !!p))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
/** Etiquetas em uso, as mais usadas primeiro. */
export function etiquetasDe(lista: ItemBiblioteca[]): string[] {
  const n = new Map<string, number>()
  for (const b of lista) for (const e of b.etiquetas) n.set(e, (n.get(e) ?? 0) + 1)
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')).map(([e]) => e)
}

/** Texto do modelo com CPF, NB ou número de processo escrito (dado real de cliente não deve ficar no modelo). */
export function dadoRealNoTexto(texto: string): string | null {
  if (/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/.test(texto)) return 'um CPF'
  if (/\b\d{7}-?\d{2}\.?\d{4}\.?\d\.?\d{2}\.?\d{4}\b/.test(texto)) return 'um número de processo'
  if (/\bNB\s*:?\s*\d{3}\.?\d{3}\.?\d{3}-?\d\b/i.test(texto)) return 'um número de benefício'
  return null
}

export type Servico = 'claude' | 'zapsign' | 'google_drive' | 'escavador' | 'judit' | 'clicksign' | 'd4sign' | 'asaas'
export type Integracao = {
  servico: Servico; ativo: boolean; modo: string | null; limiteMensal: number | null
  temChave: boolean; chaveFinal: string | null; configuradoEm: string | null; configuradoPor: string | null
}
export const SERVICOS: Record<Servico, { nome: string; descricao: string; usaChave: boolean; dicaChave?: string }> = {
  claude: { nome: 'IA própria do escritório (Claude)', descricao: 'Motor dos agentes: leitura de documentos, minutas, quesitos e mensagens. O consumo é cobrado na conta do escritório.', usaChave: true, dicaChave: 'Chave da API Anthropic do escritório (começa com sk-ant-).' },
  zapsign: { nome: 'ZapSign (assinatura)', descricao: 'Envia o kit do cliente (contrato, procuração, declaração) preenchido para assinatura pelo WhatsApp. Cada envio é cobrado na conta ZapSign do escritório.', usaChave: true, dicaChave: 'Token da API da ZapSign do escritório.' },
  google_drive: { nome: 'Google Drive', descricao: 'Lê a pasta de clientes compartilhada com o HiAdv para relacionar pastas aos clientes. Nada é lido sem aprovação.', usaChave: false },
  escavador: { nome: 'Escavador', descricao: 'Monitoramento de processos e publicações pela API do Escavador. As consultas são cobradas na conta do escritório.', usaChave: true, dicaChave: 'Token da API do Escavador (painel do Escavador → API).' },
  judit: { nome: 'JUDIT', descricao: 'Consulta e monitoramento processual por número, OAB e CPF. As consultas são cobradas na conta do escritório.', usaChave: true, dicaChave: 'Chave da API da JUDIT (api-key).' },
  clicksign: { nome: 'Clicksign', descricao: 'Assinatura eletrônica do kit do cliente pela Clicksign.', usaChave: true, dicaChave: 'Access token da API da Clicksign.' },
  d4sign: { nome: 'D4Sign', descricao: 'Assinatura eletrônica do kit do cliente pela D4Sign.', usaChave: true, dicaChave: 'Token da API e cryptKey da D4Sign, separados por dois-pontos (token:cryptKey).' },
  asaas: { nome: 'Asaas', descricao: 'Boleto e Pix das parcelas de honorários, com baixa automática.', usaChave: true, dicaChave: 'Chave da API do Asaas (Minha conta → Integrações).' },
}

export type Agente = {
  agente: string; nome: string; descricao: string; areas: string[] | null; precisa: string[]; usaModelo: boolean
  /** Funciona por regras, sem IA e sem custo: liga sem chave. */
  semCusto: boolean
  /** Tem modo básico: funciona por regras, sem IA, quando o caso entra na etapa. */
  modoBasico: boolean
  /** Por que o plano não libera cada modo (null = liberado). */
  bloqueioBasico: string | null; bloqueioCompleto: string | null
  /** Ordem no fluxo da etapa (menor roda antes). */
  ordem: number
  ativo: boolean; etapas: string[]; modeloId: string | null; modeloTitulo: string | null
  parametros: Record<string, unknown>
}

/** Agentes que ainda não estão prontos para ligar. */
/** Agentes do catálogo que ainda não executam nada sozinhos: ficam fora da tela (sem função só de aparência). */
export const AGENTES_EM_BREVE = ['organizadora', 'verbas', 'leitora', 'cnis', 'quesitos', 'laudo', 'conferente', 'intimacoes']
export type EtapaEscritorio = { area: string; areaNome: string; status: string }

/** O que falta para o agente poder ser ligado (mostrado como aviso, o servidor confere de novo). */
export type ModoAgente = 'basico' | 'completo'
/** Modo salvo do agente; sem nada salvo, o básico quando existe. */
export function modoDoAgente(a: Pick<Agente, 'parametros' | 'modoBasico' | 'semCusto'>): ModoAgente {
  if (a.semCusto) return 'basico'
  const m = a.parametros?.modo
  if (m === 'basico' || m === 'completo') return m
  return a.modoBasico ? 'basico' : 'completo'
}
const SERVICOS_IA = ['claude', 'ia_openai', 'ia_gemini', 'ia_compat']
export function faltasDoAgente(a: Agente, integracoes: Integracao[], modeloEscolhido: string | null, modo: ModoAgente = modoDoAgente(a)): string[] {
  const f: string[] = []
  const bloqueio = modo === 'basico' ? a.bloqueioBasico : a.bloqueioCompleto
  if (bloqueio) return [bloqueio]
  if (modo === 'completo') {
    const ia = integracoes.some((i) => SERVICOS_IA.includes(i.servico) && i.ativo && i.temChave)
    if (a.precisa.includes('claude') && !ia) f.push('Conectar a IA própria em Integrações')
    if (a.usaModelo && !modeloEscolhido) f.push('Escolher o modelo da Wiki')
  }
  if (modo === 'basico' && !AGENTES_EM_BREVE.includes(a.agente) && a.etapas.length === 0) f.push('Escolher em quais etapas entra')
  return f
}
/** Etapas que já estão no limite do plano (contando os outros agentes ligados). */
export function etapasCheias(agentes: Agente[], agente: string, limite: number | null): string[] {
  if (limite == null) return []
  const conta = new Map<string, number>()
  for (const a of agentes) if (a.ativo && a.agente !== agente) for (const e of a.etapas) conta.set(e, (conta.get(e) ?? 0) + 1)
  return [...conta].filter(([, n]) => n >= limite).map(([e]) => e)
}

export function tamanhoTela(b: number | null): string {
  if (!b) return ''
  return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

/** Nome seguro para guardar o arquivo: sem acentos e símbolos, mantendo a extensão. */
export function nomeArquivoSeguro(nome: string): string {
  const semAcento = nome.normalize('NFD').replace(/[̀-ͯ]/g, '')
  const limpo = semAcento.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '')
  return (limpo || 'arquivo').slice(-120)
}

export const EXTENSOES_BIBLIOTECA = ['.docx', '.doc', '.pdf', '.txt', '.odt', '.rtf']
export const LIMITE_ARQUIVO = 25 * 1024 * 1024
export function validarArquivo(f: { name: string; size: number }): string | null {
  const ext = f.name.toLowerCase().slice(f.name.lastIndexOf('.'))
  if (!EXTENSOES_BIBLIOTECA.includes(ext)) return 'Envie Word, PDF, ODT, RTF ou texto.'
  if (f.size > LIMITE_ARQUIVO) return 'O arquivo passa de 25 MB.'
  return null
}
