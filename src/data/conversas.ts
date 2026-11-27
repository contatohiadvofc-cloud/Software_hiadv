// Conversas da equipe (por escritório) e Comunidades HiAdv (entre escritórios).
// Tipos e regras puras: o que é mostrado na lista, como os anexos são tratados e os limites de envio.

export type Anexo = { path: string; nome: string; tipo: string; tamanho: number; duracao?: number; largura?: number; altura?: number; /** transcrição feita antes do envio */ texto?: string }
export type Reacoes = Record<string, string>

export type Mensagem = {
  id: string
  autor: string
  autorNome?: string | null
  autorEscritorio?: string | null
  texto: string | null
  anexo: Anexo | null
  respostaA: string | null
  reacoes: Reacoes
  criadoEm: string
  editadoEm: string | null
  /** Texto do áudio, quando transcrito. */
  transcricao?: string | null
  /** só na tela, enquanto o envio não termina */
  enviando?: boolean
  /** Apagada: o balão vira "Mensagem apagada" (o registro fica no histórico). */
  apagadaEm?: string | null
}

export type TipoConversa = 'equipe' | 'direta' | 'grupo'
export type Conversa = {
  id: string
  tipo: TipoConversa
  titulo: string | null
  membros: string[]
  ultima: { autor: string; texto: string | null; anexo: Anexo | null; criadoEm: string } | null
  naoLidas: number
  ultimaEm: string
  /** Quando a pessoa fixou a conversa no topo (null = não fixada). */
  fixadaEm?: string | null
  /** Até quando as notificações estão silenciadas: data, 'sempre' ou null. */
  silenciadaAte?: string | null
  /** Arquivada por quem está vendo: sai da lista principal e fica em "Arquivadas" (não volta sozinha). */
  arquivadaEm?: string | null
  icone?: string | null
  cor?: string | null
}

export type Comunidade = {
  id: string
  nome: string
  descricao: string | null
  areas: string[] | null
  soMasters: boolean
  quemPosta: 'todos' | 'moderadores'
  anexos: boolean
  audios: boolean
  ativa: boolean
  ordem: number
  ultima: { autorNome: string | null; texto: string | null; anexo: Anexo | null; criadoEm: string } | null
  naoLidas: number
  ultimaEm: string
  podePostar: boolean
  moderador: boolean
  /** Segundos mínimos entre mensagens da mesma pessoa (0 = livre). */
  intervaloSeg: number
  /** Aceita links externos. */
  links: boolean
  /** Escritório só entra depois de aprovado pela moderação. */
  aprovacao: boolean
  /** O escritório de quem está vendo já participa. */
  participo: boolean
  /** Situação do pedido de entrada deste escritório. */
  entrada: 'pendente' | 'aprovado' | 'recusado' | null
  /** Pedidos esperando decisão (só a moderação vê). */
  pedidos: number
  /** Ícone (emoji) e cor da comunidade; vazio = iniciais. */
  icone?: string | null
  cor?: string | null
  /** Comunidade oficial do núcleo HiAdv (Novidades, Mestres...): só quem tem papel de gestão edita; remover é mais restrito. */
  oficial?: boolean
  /** Arquivada para todos (só gestão vê, em "Arquivadas"). */
  arquivadaEm?: string | null
  /** Preferências só de quem está logado, como nas conversas. */
  fixadaEm?: string | null
  silenciadaAte?: string | null
  /** "Sair": tirou a comunidade da própria lista. */
  ocultaEm?: string | null
  /** O servidor diz quem pode; sem a informação, vale a regra de papel de comunidadeRegras. */
  podeEditar?: boolean
  podeRemover?: boolean
  /** Quantas pessoas enxergam a comunidade. */
  membros?: number
}
export type MembroComunidade = { nome: string; escritorio: string | null; papel: string | null; email: string | null; silenciadoAte: string | null }
export type PreferenciaComunidade = { fixada?: boolean; silenciar?: 'nao' | '8h' | '1sem' | 'sempre'; ocultar?: boolean }
export type DadosComunidade = { nome: string; descricao: string; icone: string; cor: string }

export type ComunidadeForm = {
  id?: string; nome: string; descricao: string; areas: string[]; soMasters: boolean
  quemPosta: 'todos' | 'moderadores'; anexos: boolean; audios: boolean; ativa: boolean
  intervaloSeg: number; links: boolean; aprovacao: boolean
}
export type PedidoEntrada = { escritorioId: string; escritorio: string; status: 'pendente' | 'aprovado' | 'recusado'; pedidoPor: string | null; pedidoEm: string }
/** Até quantas pessoas por chamada: acima disso a qualidade cai em internet de celular. */
export const LIMITE_CHAMADA = 6
export const INTERVALOS = [{ seg: 0, rotulo: 'Livre' }, { seg: 30, rotulo: '30 s' }, { seg: 120, rotulo: '2 min' }, { seg: 600, rotulo: '10 min' }] as const
const LINK = /(https?:\/\/|www\.|[a-z0-9-]+\.(com|br|net|org|io|me|app|site|link|ly)(\/|\s|$))/i
/** Mesmo critério do servidor: avisa antes de enviar. */
export const temLink = (t: string) => LINK.test(t)
export type PessoaComunidade = { email: string; nome: string; escritorio: string | null; silenciadoAte: string | null }
export type PessoaEquipe = { email: string; nome: string; papel: string | null; vistoEm?: string | null }

/** Online = HiAdv aberto nos últimos 2 minutos (o app avisa a cada minuto). */
export const estaOnline = (vistoEm?: string | null, agora = Date.now()) => !!vistoEm && agora - new Date(vistoEm).getTime() < 2 * 60_000
export function vistoTela(vistoEm?: string | null, agora = new Date()): string {
  if (!vistoEm) return 'offline'
  if (estaOnline(vistoEm, agora.getTime())) return 'online'
  const d = new Date(vistoEm), min = Math.round((agora.getTime() - d.getTime()) / 60_000)
  if (min < 60) return `visto há ${min} min`
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  if (diaChave(d) === diaChave(agora)) return `visto hoje às ${hora}`
  const ontem = new Date(agora); ontem.setDate(ontem.getDate() - 1)
  if (diaChave(d) === diaChave(ontem)) return `visto ontem às ${hora}`
  return `visto em ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${hora}`
}

export const REACOES = ['❤️', '👍', '😂', '😮', '🙏', '🔥', '✅', '😢'] as const
export const LIMITE_ARQUIVO = 25 * 1024 * 1024
export const LIMITE_TEXTO = 4000
export const LIMITE_AUDIO_SEG = 5 * 60

export const iniciais = (n: string) => {
  const p = n.replace(/\(.*?\)/g, '').replace(/@.*/, '').split(/[\s._-]+/).filter((x) => x.length > 1)
  return (p.slice(0, 2).map((x) => x[0]!.toUpperCase()).join('') || n.slice(0, 2).toUpperCase())
}

export const primeiroNome = (n: string) => n.replace(/@.*/, '').split(/\s+/)[0] ?? n

/** Nome que aparece na lista: a equipe, o grupo ou a outra pessoa da conversa direta. */
export function tituloConversa(c: Pick<Conversa, 'tipo' | 'titulo' | 'membros'>, eu: string, nomes: Map<string, string>): string {
  if (c.tipo === 'equipe') return c.titulo || 'Equipe'
  if (c.tipo === 'grupo') return c.titulo || 'Grupo'
  const outro = c.membros.find((m) => m !== eu) ?? eu
  return nomes.get(outro) ?? outro.replace(/@.*/, '')
}

export type TipoAnexo = 'imagem' | 'audio' | 'video' | 'pdf' | 'arquivo'
export function tipoAnexo(mime: string): TipoAnexo {
  if (mime.startsWith('image/')) return 'imagem'
  if (mime.startsWith('audio/')) return 'audio'
  if (mime.startsWith('video/')) return 'video'
  if (mime === 'application/pdf') return 'pdf'
  return 'arquivo'
}

/** Prévia curta da última mensagem (lista de conversas). */
export function resumo(u: { texto: string | null; anexo: Anexo | null } | null): string {
  if (!u) return 'Nenhuma mensagem ainda'
  if (u.anexo) {
    const t = tipoAnexo(u.anexo.tipo)
    const rot = { imagem: 'Foto', audio: 'Áudio', video: 'Vídeo', pdf: 'PDF', arquivo: 'Arquivo' }[t]
    const dur = t === 'audio' && u.anexo.duracao ? ` · ${duracaoTela(u.anexo.duracao)}` : ''
    return u.texto ? `${rot}: ${u.texto}` : `${rot}${dur}`
  }
  return (u.texto ?? '').replace(/\s+/g, ' ')
}

export function duracaoTela(seg: number): string {
  const s = Math.max(0, Math.round(seg))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function tamanhoTela(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

const TZ = 'America/Sao_Paulo'
const diaChave = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: TZ })

/** Hora curta da lista: hoje mostra a hora; ontem, "Ontem"; nesta semana, o dia; depois, a data. */
export function quandoCurto(iso: string, agora = new Date()): string {
  const d = new Date(iso)
  const hoje = diaChave(agora), dia = diaChave(d)
  if (dia === hoje) return d.toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
  const ontem = diaChave(new Date(agora.getTime() - 864e5))
  if (dia === ontem) return 'Ontem'
  if (agora.getTime() - d.getTime() < 6 * 864e5) return d.toLocaleDateString('pt-BR', { timeZone: TZ, weekday: 'short' }).replace('.', '')
  return d.toLocaleDateString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit' })
}

export function horaMensagem(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
}

/** Separador de dia dentro da conversa. */
export function rotuloDia(iso: string, agora = new Date()): string {
  const d = new Date(iso)
  const dia = diaChave(d)
  if (dia === diaChave(agora)) return 'Hoje'
  if (dia === diaChave(new Date(agora.getTime() - 864e5))) return 'Ontem'
  return d.toLocaleDateString('pt-BR', { timeZone: TZ, day: 'numeric', month: 'long', year: d.getFullYear() === agora.getFullYear() ? undefined : 'numeric' })
}

export type EventoChamada = { id: string; quando: string; video: boolean; estado: 'andamento' | 'concluida' | 'perdida' | 'recusada' | 'sem-resposta' | 'recusaram'; minutos: number; iniciadaPor: string }
export type Bloco = { tipo: 'dia'; rotulo: string; chave: string } | { tipo: 'msg'; m: Mensagem; agrupada: boolean; ultimaDoGrupo: boolean } | { tipo: 'chamada'; e: EventoChamada }

/** Como a chamada aparece na conversa, do ponto de vista de quem está vendo. */
export function eventoChamada(r: { id: string; video: boolean; iniciadaPor: string; inicio: string; fim: string | null; participantes: string[]; recusados?: string[] }, eu: string, agora = Date.now()): EventoChamada {
  const outros = r.participantes.filter((p) => p !== r.iniciadaPor)
  const minutos = r.fim ? Math.max(1, Math.round((new Date(r.fim).getTime() - new Date(r.inicio).getTime()) / 60_000)) : 0
  const base = { id: r.id, quando: r.inicio, video: r.video, minutos, iniciadaPor: r.iniciadaPor }
  if (!r.fim && agora - new Date(r.inicio).getTime() < 2 * 3600_000) return { ...base, estado: 'andamento' }
  if (outros.length) return { ...base, estado: 'concluida' }
  const recusou = r.recusados ?? []
  if (r.iniciadaPor === eu) return { ...base, estado: recusou.length ? 'recusaram' : 'sem-resposta' }
  return { ...base, estado: recusou.includes(eu) ? 'recusada' : 'perdida' }
}
export function textoChamada(e: EventoChamada, nomeQuem: string): string {
  const tipo = e.video ? 'Chamada de vídeo' : 'Chamada de voz'
  switch (e.estado) {
    case 'andamento': return `${tipo} em andamento`
    case 'concluida': return `${tipo} · ${e.minutos} min`
    case 'perdida': return `${tipo} perdida de ${nomeQuem}`
    case 'recusada': return `Você recusou a ${tipo.toLowerCase()}`
    case 'sem-resposta': return `${tipo} não atendida`
    case 'recusaram': return `${tipo} recusada`
  }
}

/** Separa por dia e junta mensagens seguidas da mesma pessoa (até 5 min), como nos apps de mensagem. */
export function montarBlocos(msgs: Mensagem[], agora = new Date(), chamadas: EventoChamada[] = []): Bloco[] {
  const out: Bloco[] = []
  let diaAnt = ''
  const fila = [...chamadas].sort((a, b) => a.quando.localeCompare(b.quando))
  const dia = (iso: string) => { const k = diaChave(new Date(iso)); if (k !== diaAnt) { out.push({ tipo: 'dia', rotulo: rotuloDia(iso, agora), chave: k }); diaAnt = k } }
  msgs.forEach((m, i) => {
    while (fila.length && fila[0]!.quando <= m.criadoEm) { const e = fila.shift()!; dia(e.quando); out.push({ tipo: 'chamada', e }) }
    dia(m.criadoEm)
    const ant = msgs[i - 1], prox = msgs[i + 1]
    const junto = (a?: Mensagem, b?: Mensagem) => !!a && !!b && a.autor === b.autor && diaChave(new Date(a.criadoEm)) === diaChave(new Date(b.criadoEm))
      && Math.abs(new Date(b.criadoEm).getTime() - new Date(a.criadoEm).getTime()) < 5 * 60e3
    out.push({ tipo: 'msg', m, agrupada: junto(ant, m), ultimaDoGrupo: !junto(m, prox) })
  })
  for (const e of fila) { dia(e.quando); out.push({ tipo: 'chamada', e }) }
  return out
}

/** Contagem das reações para mostrar embaixo da mensagem: [emoji, quantas, eu reagi]. */
export function contarReacoes(r: Reacoes, eu: string): [string, number, boolean][] {
  const mapa = new Map<string, { n: number; meu: boolean }>()
  for (const [quem, e] of Object.entries(r)) {
    const v = mapa.get(e) ?? { n: 0, meu: false }
    v.n++; if (quem === eu) v.meu = true
    mapa.set(e, v)
  }
  return [...mapa.entries()].sort((a, b) => b[1].n - a[1].n).map(([e, v]) => [e, v.n, v.meu])
}

/** Confere o arquivo antes de subir. Devolve a mensagem de erro ou null. */
export function validarArquivo(f: { size: number; type: string; name?: string }, permite: { anexos: boolean; audios: boolean } = { anexos: true, audios: true }): string | null {
  const qual = f.name ? `"${f.name}"` : 'O arquivo'
  if (f.name && extensaoPerigosa(f.name)) return `${qual} não pode ser enviado: programas e scripts (.exe, .bat, .js, .apk...) são bloqueados por segurança.`
  if (f.size > LIMITE_ARQUIVO) return `${qual} passa de 25 MB. Envie um menor ou um link.`
  if (f.size === 0) return `${qual} está vazio.`
  const audio = f.type.startsWith('audio/')
  if (audio && !permite.audios) return 'Esta conversa não aceita áudios.'
  if (!audio && !permite.anexos) return 'Esta conversa não aceita arquivos.'
  return null
}

/** Caminho do arquivo no armazenamento: pasta da conversa + nome seguro, sem acento nem espaço. */
export function caminhoAnexo(pasta: string, nome: string, agora = Date.now()): string {
  const limpo = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').slice(-80) || 'arquivo'
  return `${pasta}/${agora.toString(36)}-${Math.random().toString(36).slice(2, 7)}-${limpo}`
}

/** Formato de áudio que o aparelho grava, do mais leve ao mais compatível (iPhone grava em mp4). */
export function formatoAudio(suporta: (t: string) => boolean): string | undefined {
  // AAC (mp4) primeiro: toca em todo aparelho, inclusive iPhone; webm/opus só onde mp4 não grava
  return ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/ogg;codecs=opus'].find(suporta)
}

export const NOMES_AREAS: Record<string, string> = {
  administrativo: 'Previdenciário administrativo', judicial: 'Previdenciário judicial', trabalhista: 'Trabalhista',
  civel: 'Cível e família', bancario: 'Bancário', penal: 'Penal', extrajudicial: 'Extrajudicial',
}

export function validarComunidade(f: ComunidadeForm): string | null {
  const n = f.nome.trim()
  if (n.length < 2 || n.length > 60) return 'O nome precisa ter entre 2 e 60 caracteres.'
  if (f.descricao.trim().length > 200) return 'A descrição pode ter até 200 caracteres.'
  return null
}

/** Quem pode ver a comunidade, em uma frase. */
export function publicoComunidade(c: Pick<Comunidade, 'soMasters' | 'areas'>): string {
  const quem = c.soMasters ? 'Gestores' : 'Equipes'
  if (!c.areas?.length) return c.soMasters ? 'Gestores de todos os escritórios' : 'Todas as equipes de todos os escritórios'
  return `${quem} que atuam em ${c.areas.map((a) => NOMES_AREAS[a] ?? a).join(', ').replace(/, ([^,]*)$/, ' ou $1')}`
}

// ---------- contatos do escritório ----------
export type Contato = { id: string; tipo: 'equipe' | 'externo'; email: string | null; telefone: string | null; emailContato?: string | null; nome: string; obs: string | null; editadoPor: string | null; editadoEm: string
  /** Ficha no padrão ConversApp (hiadv29): etiquetas coloridas, arquivado e bloqueado (só números externos). */
  etiquetas?: Etiqueta[]; arquivadoEm?: string | null; bloqueadoEm?: string | null }
export type ContatoForm = { id?: string; tipo: 'equipe' | 'externo'; email?: string; telefone?: string; emailContato?: string; nome: string; obs?: string }

/** Mesmo critério do servidor: só dígitos; sem "+" vira Brasil (+55). */
export function normalizarTelefone(t: string): string | null {
  let v = t.replace(/[^0-9+]/g, '')
  if (!v) return null
  if (!v.startsWith('+')) v = '+55' + v.replace(/^0+/, '')
  return /^\+[1-9][0-9]{9,14}$/.test(v) ? v : null
}
/** +5549999990000 → (49) 99999-0000; outros países ficam como vieram. */
export function telefoneTela(t: string): string {
  const m = /^\+55(\d{2})(\d{4,5})(\d{4})$/.exec(t)
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : t
}
export const linkWhatsApp = (t: string) => `https://wa.me/${t.replace(/\D/g, '')}`
/** Nome que a equipe deu ao contato vale sobre o nome do cadastro. */
export function nomesComApelidos(pessoas: { email: string; nome: string }[], contatos: Contato[]): Map<string, string> {
  const m = new Map(pessoas.map((p) => [p.email, p.nome]))
  for (const c of contatos) if (c.tipo === 'equipe' && c.email) m.set(c.email, c.nome)
  return m
}

export type ResultadoBusca = { id: string; reuniaoId?: string | null; conversaId: string; autor: string; texto: string | null; transcricao: string | null; anexo: Anexo | null; criadoEm: string; tipo: TipoConversa; titulo: string | null }
export type ChamadaAtiva = { id: string; conversaId: string; video: boolean; iniciadaPor: string; inicio: string; participantes: string[] }
/** Data e hora completas (para o registro de cada mensagem). */
export const dataHoraCompleta = (iso: string) => new Date(iso).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
/** Trecho em volta do termo encontrado, para mostrar na busca. */
export function trecho(texto: string, termo: string, raio = 50): string {
  const i = texto.toLowerCase().indexOf(termo.toLowerCase())
  if (i < 0) return texto.length > raio * 2 ? texto.slice(0, raio * 2) + '…' : texto
  const ini = Math.max(0, i - raio), fim = Math.min(texto.length, i + termo.length + raio)
  return (ini > 0 ? '…' : '') + texto.slice(ini, fim) + (fim < texto.length ? '…' : '')
}

export type ReuniaoPassada = { id: string; video: boolean; iniciadaPor: string; inicio: string; fim: string | null; participantes: string[]; recusados: string[]; falas: number }
export type Fala = { autor: string; texto: string; faladoEm: string }

// ===== Grupos no padrão do WhatsApp =====
export type MembroGrupo = { email: string; admin: boolean; entrouEm: string }
export type GrupoInfo = { id: string; titulo: string; descricao: string | null; criadoPor: string | null; criadoEm: string; icone?: string | null; cor?: string | null
  soAdminsEnviam: boolean; soAdminsEditam: boolean; euAdmin: boolean; membros: MembroGrupo[] }
export const AUTOR_SISTEMA = 'sistema'
export const ehAviso = (m: Pick<Mensagem, 'autor'>) => m.autor === AUTOR_SISTEMA
/** O que cada um pode fazer no grupo, com as mesmas regras do servidor. */
export function podeNoGrupo(g: Pick<GrupoInfo, 'euAdmin' | 'soAdminsEnviam' | 'soAdminsEditam'>) {
  return { enviar: g.euAdmin || !g.soAdminsEnviam, editarDados: g.euAdmin || !g.soAdminsEditam, gerenciar: g.euAdmin }
}
/** Admins primeiro, depois por ordem de entrada (como a lista de participantes do WhatsApp), com "Você" no topo do seu grupo. */
export function ordenarMembros(lista: MembroGrupo[], eu: string): MembroGrupo[] {
  return [...lista].sort((a, b) => Number(b.email === eu) - Number(a.email === eu) || Number(b.admin) - Number(a.admin) || a.entrouEm.localeCompare(b.entrouEm) || a.email.localeCompare(b.email))
}


// ===== Edição de grupos, contatos e preferências (como no WhatsApp) =====
export const LIMITE_NOME_GRUPO = 80
export const LIMITE_DESC_GRUPO = 500
export const LIMITE_APELIDO = 60
export const LIMITE_OBS_CONTATO = 200
export const LIMITE_EMAIL = 120

/** Mesmas regras do servidor (chat_grupo_editar): devolve a mensagem de erro ou null. */
export function validarDadosGrupo(titulo: string, descricao: string): string | null {
  const t = titulo.trim()
  if (!t) return 'Dê um nome ao grupo.'
  if (t.length < 2 || t.length > LIMITE_NOME_GRUPO) return `O nome do grupo precisa ter entre 2 e ${LIMITE_NOME_GRUPO} caracteres.`
  if (descricao.trim().length > LIMITE_DESC_GRUPO) return `A descrição pode ter até ${LIMITE_DESC_GRUPO} caracteres.`
  return null
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
/** Mesmas regras do servidor (contato_salvar). Telefone e e-mail são opcionais, exceto o telefone de número externo. */
export function validarContato(f: { nome: string; telefone?: string; emailContato?: string; obs?: string }, exigeTelefone: boolean): string | null {
  const n = f.nome.trim()
  if (!n) return 'Dê um nome ao contato.'
  if (n.length > LIMITE_APELIDO) return `O nome pode ter até ${LIMITE_APELIDO} caracteres.`
  const tel = (f.telefone ?? '').trim()
  if ((exigeTelefone || tel) && !normalizarTelefone(tel)) return 'Confira o número: DDD e telefone, como (49) 99999-0000.'
  const mail = (f.emailContato ?? '').trim()
  if (mail && (mail.length > LIMITE_EMAIL || !EMAIL.test(mail))) return 'Confira o e-mail.'
  if ((f.obs ?? '').trim().length > LIMITE_OBS_CONTATO) return `A observação pode ter até ${LIMITE_OBS_CONTATO} caracteres.`
  return null
}

/** Ícones e cores do grupo (no lugar da foto, que precisa de armazenamento próprio). */
export const ICONES_GRUPO = ['⚖️', '📁', '📌', '💬', '📞', '🧾', '🏛️', '🩺', '📅', '⭐', '🔔', '🤝'] as const
export const CORES_GRUPO = ['#2563eb', '#0f766e', '#7c3aed', '#b45309', '#be123c', '#475569'] as const
export const corValida = (c: string | null | undefined): c is string => !!c && /^#[0-9a-fA-F]{6}$/.test(c)

export type Silencio = 'nao' | '8h' | '1sem' | 'sempre'
export const OPCOES_SILENCIO: { valor: Silencio; rotulo: string }[] = [
  { valor: '8h', rotulo: '8 horas' }, { valor: '1sem', rotulo: '1 semana' }, { valor: 'sempre', rotulo: 'Sempre' },
]
/** Está silenciada agora? ("sempre" ou data no futuro). */
export function estaSilenciada(ate: string | null | undefined, agora = Date.now()): boolean {
  if (!ate) return false
  if (ate === 'sempre' || ate === 'infinity') return true
  const t = new Date(ate).getTime()
  return Number.isFinite(t) && t > agora
}
/** "Silenciada até hoje às 18:00" / "Silenciada sempre". */
export function silencioTela(ate: string | null | undefined, agora = new Date()): string {
  if (!estaSilenciada(ate, agora.getTime())) return 'Notificações ligadas'
  if (ate === 'sempre' || ate === 'infinity') return 'Silenciada sempre'
  const d = new Date(ate!)
  const hora = d.toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
  return diaChave(d) === diaChave(agora) ? `Silenciada até hoje às ${hora}` : `Silenciada até ${d.toLocaleDateString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit' })} às ${hora}`
}
/** Fixadas primeiro (a fixada mais recente no topo), depois por última mensagem. */
export function ordenarConversas<T extends Pick<Conversa, 'fixadaEm' | 'ultimaEm'>>(lista: T[]): T[] {
  return [...lista].sort((a, b) => Number(!!b.fixadaEm) - Number(!!a.fixadaEm) || (b.fixadaEm ?? '').localeCompare(a.fixadaEm ?? '') || b.ultimaEm.localeCompare(a.ultimaEm))
}

// ===== Comunidades de verdade: permissões, lista, seleção em massa =====
export const LIMITE_NOME_COMUNIDADE = 60
export const LIMITE_DESC_COMUNIDADE = 200

/** Mesmas regras do servidor (comunidade_editar): devolve a mensagem de erro ou null. */
export function validarDadosComunidade(nome: string, descricao: string): string | null {
  const n = nome.trim()
  if (n.length < 2 || n.length > LIMITE_NOME_COMUNIDADE) return `O nome precisa ter entre 2 e ${LIMITE_NOME_COMUNIDADE} caracteres.`
  if (descricao.trim().length > LIMITE_DESC_COMUNIDADE) return `A descrição pode ter até ${LIMITE_DESC_COMUNIDADE} caracteres.`
  return null
}

/**
 * O que cada pessoa pode fazer numa comunidade.
 * Editar (nome, descrição, ícone): papel code ou master. Remover/arquivar para todos: code sempre; master só se a comunidade
 * NÃO for oficial do núcleo HiAdv. Todos podem fixar, silenciar e sair (tirar da própria lista).
 */
export function comunidadeRegras(c: Pick<Comunidade, 'oficial' | 'podeEditar' | 'podeRemover' | 'moderador'>, papel: string | null | undefined, code = false) {
  const ehCode = code || !!c.moderador
  return {
    editar: c.podeEditar ?? (ehCode || (papel === 'master' && !c.oficial)),
    remover: c.podeRemover ?? (ehCode || (papel === 'master' && !c.oficial)),
    gerirMembros: ehCode,
    verMembros: true,
    sair: true, silenciar: true, fixar: true,
  }
}

/** Lista mostrada: sem as que a pessoa tirou da lista e sem as arquivadas (a gestão pode pedir as arquivadas). Fixadas primeiro. */
export function listaComunidades<T extends Pick<Comunidade, 'ordem' | 'nome' | 'fixadaEm' | 'ocultaEm' | 'arquivadaEm' | 'ultimaEm'>>(lista: T[], opc: { arquivadas?: boolean; ocultas?: boolean } = {}): T[] {
  return lista
    .filter((c) => (opc.arquivadas ? !!c.arquivadaEm : !c.arquivadaEm) && (opc.ocultas ? true : !c.ocultaEm))
    .sort((a, b) => Number(!!b.fixadaEm) - Number(!!a.fixadaEm) || (b.fixadaEm ?? '').localeCompare(a.fixadaEm ?? '') || (b.ultimaEm ?? '').localeCompare(a.ultimaEm ?? '') || a.ordem - b.ordem || a.nome.localeCompare(b.nome))
}

/** Quantas comunidades com mensagem nova contam para o aviso: as silenciadas e as tiradas da lista não contam. */
export function naoLidasComunidades(lista: Pick<Comunidade, 'naoLidas' | 'silenciadaAte' | 'ocultaEm' | 'arquivadaEm'>[], agora = Date.now()): number {
  return lista.filter((c) => !c.ocultaEm && !c.arquivadaEm && !estaSilenciada(c.silenciadaAte, agora)).reduce((n, c) => n + c.naoLidas, 0)
}

/** Seleção em massa (segurar para selecionar): alterna um item e devolve um novo conjunto. */
export function alternarSelecao(sel: ReadonlySet<string>, id: string): Set<string> {
  const n = new Set(sel); if (n.has(id)) n.delete(id); else n.add(id); return n
}

/** O que a seleção permite fazer de uma vez: remover só se TODAS puderem ser removidas; fixar/silenciar/sair sempre. */
export function acoesSelecao(itens: Comunidade[], papel: string | null | undefined, code = false) {
  const regras = itens.map((c) => comunidadeRegras(c, papel, code))
  return {
    sair: itens.length > 0,
    remover: itens.length > 0 && regras.every((r) => r.remover),
    fixar: itens.length > 0,
    silenciar: itens.length > 0,
    todasFixadas: itens.length > 0 && itens.every((c) => !!c.fixadaEm),
    todasSilenciadas: itens.length > 0 && itens.every((c) => estaSilenciada(c.silenciadaAte)),
  }
}

// ===== Busca, anexos perigosos e lista de conversas no padrão WhatsApp =====
/** Tira acentos e caixa: "Júlia" e "julia" se encontram; "Previdenciário" acha "previdenciario". */
export const semAcento = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
/** Mesma regra de busca em todas as listas (conversas, contatos, comunidades, pessoas). */
export function casaBusca(alvo: string | null | undefined, termo: string): boolean {
  const t = semAcento(termo.trim())
  return !t || semAcento(alvo ?? '').includes(t)
}

/** Programas e scripts não entram no chat (WhatsApp faz o mesmo). Vale também no servidor (hiadv29). */
export const EXTENSOES_BLOQUEADAS = ['exe', 'bat', 'cmd', 'com', 'msi', 'scr', 'pif', 'cpl', 'js', 'jse', 'vbs', 'vbe', 'wsf', 'wsh', 'ps1', 'psm1', 'hta', 'jar', 'apk', 'app', 'dmg', 'sh', 'reg', 'lnk', 'dll', 'iso'] as const
export function extensaoPerigosa(nome: string): boolean {
  const partes = nome.trim().toLowerCase().replace(/[\s.]+$/, '').split('.')
  if (partes.length < 2) return false
  return (EXTENSOES_BLOQUEADAS as readonly string[]).includes(partes[partes.length - 1]!)
}
/** Quantos arquivos dá para mandar de uma vez. */
export const LIMITE_ANEXOS_VEZ = 10

export type FiltroConversa = 'todas' | 'nao-lidas' | 'grupos' | 'arquivadas'
export const FILTROS_CONVERSA: { id: FiltroConversa; rotulo: string }[] = [
  { id: 'todas', rotulo: 'Todas' }, { id: 'nao-lidas', rotulo: 'Não lidas' }, { id: 'grupos', rotulo: 'Grupos' }, { id: 'arquivadas', rotulo: 'Arquivadas' },
]
/** Conversas mostradas para o filtro e a busca. Arquivadas só aparecem no filtro "Arquivadas" (ou ao buscar). */
export function filtrarConversas<T extends Pick<Conversa, 'tipo' | 'naoLidas' | 'arquivadaEm'>>(lista: T[], filtro: FiltroConversa, casa: (c: T) => boolean = () => true): T[] {
  return lista.filter((c) => {
    if (!casa(c)) return false
    if (filtro === 'arquivadas') return !!c.arquivadaEm
    if (c.arquivadaEm) return false
    if (filtro === 'nao-lidas') return c.naoLidas > 0
    if (filtro === 'grupos') return c.tipo !== 'direta'
    return true
  })
}
/** O que dá para fazer com as conversas selecionadas: a conversa da equipe toda não pode ser apagada da lista. */
export function acoesSelecaoConversas(itens: Pick<Conversa, 'tipo' | 'fixadaEm' | 'silenciadaAte' | 'arquivadaEm'>[], agora = Date.now()) {
  const tem = itens.length > 0
  return {
    fixar: tem, silenciar: tem, arquivar: tem,
    apagar: tem && itens.every((c) => c.tipo !== 'equipe'),
    todasFixadas: tem && itens.every((c) => !!c.fixadaEm),
    todasSilenciadas: tem && itens.every((c) => estaSilenciada(c.silenciadaAte, agora)),
    todasArquivadas: tem && itens.every((c) => !!c.arquivadaEm),
  }
}

/** Etiquetas do contato (ConversApp): nome curto e cor da paleta. */
export type Etiqueta = { nome: string; cor: string }
export const CORES_ETIQUETA = ['#2563eb', '#0f766e', '#7c3aed', '#b45309', '#be123c', '#475569', '#15803d', '#c2410c'] as const
export const LIMITE_ETIQUETAS = 8
export const LIMITE_NOME_ETIQUETA = 24
export const LIMITE_NOTA = 1000
export function validarEtiquetas(lista: Etiqueta[]): string | null {
  if (lista.length > LIMITE_ETIQUETAS) return `Use até ${LIMITE_ETIQUETAS} etiquetas por contato.`
  const vistos = new Set<string>()
  for (const e of lista) {
    const n = e.nome.trim()
    if (n.length < 1 || n.length > LIMITE_NOME_ETIQUETA) return `Cada etiqueta precisa ter de 1 a ${LIMITE_NOME_ETIQUETA} caracteres.`
    if (!corValida(e.cor)) return 'Escolha uma cor para a etiqueta.'
    const k = semAcento(n)
    if (vistos.has(k)) return `A etiqueta "${n}" está repetida.`
    vistos.add(k)
  }
  return null
}
export function validarNota(texto: string): string | null {
  const t = texto.trim()
  if (!t) return 'Escreva a nota.'
  if (t.length > LIMITE_NOTA) return `A nota pode ter até ${LIMITE_NOTA} caracteres.`
  return null
}
export type NotaContato = { id: string; texto: string; autor: string; criadoEm: string }
export type EventoContato = { quando: string; quem: string | null; oque: string }
/** Mais recentes primeiro, para a aba Histórico. */
export function ordenarHistorico<T extends { quando: string }>(l: T[]): T[] {
  return [...l].sort((a, b) => b.quando.localeCompare(a.quando))
}
