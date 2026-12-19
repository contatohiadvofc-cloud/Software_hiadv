import { lerChamado, lerCobranca, type Implantacao } from './posvenda'
import { MODELO_PADRAO, validarChaveConversapp, validarLembretes } from './lembretes'
import { juntarDetalhe, type Decisao } from './publicacoes'
import { lerCarteira } from './carteira'
import { lerLinhaPerito, lerPericiaFicha, lerPerito } from './pericias'
import { lerTarefaFatal, type TarefaFatal } from './fatais'
import type { Roteiro } from './chatbot'
import type { AprendizadoIA } from './iaAprendizado'
import { lerPedidos } from './pedidos'
import { contarPaginas, conferirAutos, lerAutos } from './autos'
import { codigoExtensao, lerCotaGerid, lerLinhaInss, lerPainelInss } from './inss'
import { createClient, type SupabaseClient, type PostgrestError } from '@supabase/supabase-js'
import type { Api, Achado, Area, Escritorio, Papel, Perfil } from './api'
import type { LoteMigracao } from './migracao'
import { CredencialInvalida, PrimeiroAcesso, SessaoExpirada } from './api'
import { mensagemLogin, normSenha } from './senha'
import { lerEstadoConector } from './conectores'
import { diaSP, horaSP, type ItemDia } from './seuDia'
import { lerItemAtencao, lerRodizio, ordenarAtencao, REGRAS_PADRAO, type Falha, type RegrasAtencao } from './atencao'
import { destaquesDoCartao, itensDoCartao, registrarRotulos, type AreaEtapas, type CasoCard, type Etapa, type ExtraCartao, type Quadro } from './quadro'
import { AREAS_PREVIDENCIARIAS, BENEFICIO_DEFS, type Ficha } from './ficha'
import type { CampoDef, TipoCampo } from './campos'
import { internoDe, type CasoVinculo, type Pessoa, type Tarefa, type TipoTarefa } from './tarefas'
import { lerPasso, passoParaServidor, type Sequencia } from './sequencias'
import type { Mencao } from './mencoes'
import type { ProcessoCompleto } from './processos'
import type { Situacao } from './central'
import { lerMinuta } from './minutas'
import type { Matriz, PresetId } from './permissoes'
import { EXPEDIENTE_PADRAO, FUSO_PADRAO, type DiaSemana, type Expediente } from './horario'
import { lerPercentual, type Compartilhamento, type Parceiro, type RateioParceiro, type SituacaoCompartilhamento } from './parceiros'
import { enderecoApi, lerChamadas, lerChaves } from './apiPublica'
import { configCompleta } from '../lib/drive'
import { isoDeBrasilia, marcosDoPrazo, nomeTipo, type Compromisso } from './agenda'
import { AGENTES_EM_BREVE, nomeArquivoSeguro, type PacoteBiblioteca, type Agente, type EtapaEscritorio, type Integracao, type ItemBiblioteca, type Servico, type TipoBiblioteca } from './escritorio'
import { lerValor, type CobrancaParcela, type SituacaoCobranca } from './financeiro'
import { SEM_NOTAS, type GrupoDre, type SentidoFin, type SituacaoNota } from './financeiroContabil'
import type { DadosDocumento } from './modelos'
import type { Relatorio } from './relatorios'
import type { IndicadoresFunil, Lead } from './atendimentos'
import { lerDistribuicao, paraSalvar } from './distribuicao'
import type { RegistroHoras } from './horas'
import type { ItemLixeira, RegistroAuditoria, TipoLixeira } from './lixeira'
import type { Portal } from './portal'
import { nomeNaEquipe } from './exclusao'
import type { GrupoAtualizacoes, MensagemCliente } from './suporte'
import type { Adesao, Indicacao, PlanoId } from './adesao'
import type { Candidatura, RespostaPublica, Vaga } from './recrutamento'
import { termoBusca, type ClienteFicha, type ClienteResumo } from './clientes'
import { caminhoAnexo, type Anexo, type Comunidade, type Conversa, type Mensagem, type PedidoEntrada, type Contato, type ResultadoBusca, type ChamadaAtiva, type ReuniaoPassada, type Fala, type GrupoInfo, type Etiqueta, type NotaContato, type EventoContato } from './conversas'
import { ICE, type Presenca, type Sinal } from './chamada'
import { lerGaleria, lerSimulacao } from './automacoes'


function lerDadosVaga(x: Record<string, unknown>) {
  const arr = (k: string) => (Array.isArray(x[k]) ? (x[k] as string[]) : [])
  return { funcao: x.funcao as Vaga['funcao'], titulo: String(x.titulo ?? ''), regime: String(x.regime ?? ''), modalidade: String(x.modalidade ?? ''),
    jornada: (x.jornada as string) ?? '', cidade: (x.cidade as string) ?? '', salario: x.salario === null || x.salario === undefined ? null : Number(x.salario),
    salarioObs: (x.salario_obs as string) ?? '', mostrarSalario: x.mostrar_salario !== false, beneficios: arr('beneficios'), atividades: arr('atividades'),
    requisitos: arr('requisitos'), diferenciais: arr('diferenciais'), perguntas: arr('perguntas'), quantidade: Number(x.quantidade ?? 1), inscricoesAte: (x.inscricoes_ate as string) ?? null }
}

function lerEntrevista(x: unknown) {
  if (!x || typeof x !== 'object') return null
  const e = x as Record<string, unknown>
  return { modo: e.modo === 'presencial' ? 'presencial' as const : 'video' as const, data: String(e.data ?? ''), hora: String(e.hora ?? ''), duracao: Number(e.duracao ?? 45),
    local: (e.local as string) ?? '', link: (e.link as string) ?? '', com: (e.com as string) ?? '', levar: (e.levar as string) ?? '', gravacao: e.gravacao === true }
}
function lerProposta(x: unknown) {
  if (!x || typeof x !== 'object') return null
  const p = x as Record<string, unknown>
  return { cargo: String(p.cargo ?? ''), regime: String(p.regime ?? ''), salario: p.salario === null || p.salario === undefined ? null : Number(p.salario), bonus: (p.bonus as string) ?? '',
    jornada: (p.jornada as string) ?? '', local: (p.local as string) ?? '', beneficios: Array.isArray(p.beneficios) ? (p.beneficios as string[]) : [], inicio: String(p.inicio ?? ''),
    responderAte: String(p.responder_ate ?? ''), mensagem: (p.mensagem as string) ?? '' }
}
function lerAnexo(a: unknown): Anexo | null {
  if (!a || typeof a !== 'object') return null
  const x = a as Record<string, unknown>
  if (!x.path) return null
  return { path: String(x.path), nome: String(x.nome ?? 'arquivo'), tipo: String(x.tipo ?? 'application/octet-stream'), tamanho: Number(x.tamanho ?? 0),
    duracao: x.duracao != null ? Number(x.duracao) : undefined, largura: x.largura != null ? Number(x.largura) : undefined, altura: x.altura != null ? Number(x.altura) : undefined, texto: typeof x.texto === 'string' ? x.texto : undefined }
}
function lerMensagem(m: Record<string, unknown>): Mensagem {
  return { id: String(m.id), autor: String(m.autor), autorNome: (m.autor_nome as string) ?? null, autorEscritorio: (m.autor_esc as string) ?? null,
    texto: (m.texto as string) ?? null, anexo: lerAnexo(m.anexo), respostaA: (m.resposta_a as string) ?? null,
    reacoes: (m.reacoes as Record<string, string>) ?? {}, criadoEm: String(m.criado_em), editadoEm: (m.editado_em as string) ?? null, transcricao: (m.transcricao as string) ?? null, apagadaEm: (m.apagado_em as string) ?? null }
}
function lerConversa(c: Record<string, unknown>): Conversa {
  const u = c.ultima as Record<string, unknown> | null
  return { id: String(c.id), tipo: c.tipo as Conversa['tipo'], titulo: (c.titulo as string) ?? null, membros: (c.membros as string[]) ?? [],
    ultima: u ? { autor: String(u.autor), texto: (u.texto as string) ?? null, anexo: lerAnexo(u.anexo), criadoEm: String(u.criado_em) } : null,
    naoLidas: Number(c.nao_lidas ?? 0), ultimaEm: String(c.ultima_em),
    fixadaEm: (c.fixada_em as string) ?? null, silenciadaAte: c.silenciada_ate === 'infinity' ? 'sempre' : ((c.silenciada_ate as string) ?? null),
    icone: (c.icone as string) ?? null, cor: (c.cor as string) ?? null, arquivadaEm: (c.arquivada_em as string) ?? null }
}
function lerComunidade(c: Record<string, unknown>): Comunidade {
  const u = c.ultima as Record<string, unknown> | null
  return { id: String(c.id), nome: String(c.nome), descricao: (c.descricao as string) ?? null, areas: (c.areas as string[]) ?? null,
    soMasters: !!c.so_masters, quemPosta: c.quem_posta === 'moderadores' ? 'moderadores' : 'todos', anexos: c.anexos !== false, audios: c.audios !== false,
    ativa: c.ativa !== false, ordem: Number(c.ordem ?? 0),
    ultima: u ? { autorNome: (u.autor_nome as string) ?? null, texto: (u.texto as string) ?? null, anexo: lerAnexo(u.anexo), criadoEm: String(u.criado_em) } : null,
    naoLidas: Number(c.nao_lidas ?? 0), ultimaEm: String(c.ultima_em), podePostar: !!c.pode_postar, moderador: !!c.moderador,
    intervaloSeg: Number(c.intervalo_seg ?? 0), links: c.links !== false, aprovacao: !!c.aprovacao, participo: c.participo !== false,
    entrada: (c.entrada as Comunidade['entrada']) ?? null, pedidos: Number(c.pedidos ?? 0) }
}

function verificar<T>(r: { data: T; error: PostgrestError | null; status?: number }): T {
  if (r.error) {
    if (r.status === 401 || r.error.code === 'PGRST301' || /JWT/i.test(r.error.message)) throw new SessaoExpirada()
    throw new Error(r.error.message)
  }
  return r.data
}

const PAPEIS: Papel[] = ['code', 'master', 'colaborador', 'parceiro']

function lerExpediente(x: Record<string, unknown>): Expediente {
  return {
    ligado: !!x.ligado,
    dias: Array.isArray(x.dias) ? (x.dias as unknown[]).map(Number).filter((n): n is DiaSemana => n >= 1 && n <= 7) : [...EXPEDIENTE_PADRAO.dias],
    inicio: typeof x.inicio === 'string' ? x.inicio.slice(0, 5) : EXPEDIENTE_PADRAO.inicio,
    fim: typeof x.fim === 'string' ? x.fim.slice(0, 5) : EXPEDIENTE_PADRAO.fim,
    fuso: typeof x.fuso === 'string' && x.fuso ? x.fuso : FUSO_PADRAO,
  }
}

/** As funções do servidor devolvem {ok, erro}; erro vira mensagem na tela. */
/** Funções novas do hiadv29: enquanto o SQL não for aplicado, avisa em português em vez de mostrar o erro técnico. */
function rpc29<T>(r: { data: T; error: PostgrestError | null; status?: number }): T {
  if (r.error && /Could not find the function|does not exist/i.test(r.error.message)) throw new Error('Este recurso ainda não está ativo no seu escritório (falta a atualização hiadv29 do banco).')
  return verificar(r)
}

/** Função ou coluna nova (SQL hiadv28) ainda não aplicada no banco: a tela cai no caminho antigo. */
const SEM_LIXEIRA = 'A Lixeira e a Auditoria ainda não estão ligadas neste servidor (script hiadv64).'
const faltaNoBanco = (e: PostgrestError | null) => !!e && (e.code === '42703' || e.code === 'PGRST202' || e.code === '42883' || /does not exist|Could not find the function|schema cache/i.test(e.message))
/** Etapas de etapas_lista (hiadv81). */
const lerEtapa = (e: Record<string, unknown>): Etapa => ({
  status: String(e.status), ordem: Number(e.ordem ?? 0), final: e.final === true, pedeMotivo: e.pede_motivo === true,
  nome: (e.nome as string) ?? undefined, oculta: e.oculta === true, propria: e.propria === true, casos: Number(e.casos ?? 0), arquivados: Number(e.arquivados ?? 0),
})
const lerAreasEtapas = (d: unknown): AreaEtapas[] | null => {
  const areas = (d as { areas?: unknown } | null)?.areas
  if (!Array.isArray(areas)) return null
  return areas.map((a: Record<string, unknown>) => {
    const etapas = ((a.etapas as Record<string, unknown>[] | null) ?? []).map(lerEtapa)
    registrarRotulos(String(a.area), etapas)
    return { area: String(a.area), nome: String(a.nome ?? a.area), etapas }
  })
}
const lerClienteRpc = (c: Record<string, unknown>): ClienteResumo => ({
  id: String(c.id), nome: String(c.nome ?? ''), telefone: (c.telefone as string) ?? null, origem: (c.origem as string) ?? null, desde: (c.criado_em as string) ?? null,
  codigo: (c.codigo as string) ?? null, cpf: (c.cpf as string) ?? null, email: (c.email as string) ?? null,
  casos: c.casos === undefined ? undefined : Number(c.casos), processos: c.processos === undefined ? undefined : Number(c.processos),
})

/** hiadv84: parceiros. Banco sem o script: as telas mostram que o recurso não está ligado. */
const SEM_PARCEIROS = 'Os parceiros ainda não estão ligados neste servidor (script hiadv84).'
const nOuNull = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v))
const lerParceiro = (p: Record<string, unknown>): Parceiro => ({
  id: String(p.id), nome: String(p.nome ?? ''), email: (p.email as string) ?? null, oab: (p.oab as string) ?? null, telefone: (p.telefone as string) ?? null,
  areas: Array.isArray(p.areas) ? (p.areas as unknown[]).map(String) : [], percentualPadrao: nOuNull(p.percentual_padrao), observacao: (p.observacao as string) ?? null,
  ativo: p.ativo !== false, temLogin: !!p.tem_login, aceitouEm: (p.aceitou_em as string) ?? null, casosAtivos: Number(p.casos_ativos ?? 0),
})
const SITUACOES: SituacaoCompartilhamento[] = ['ativo', 'vencido', 'revogado', 'inativo']
const lerCompartilhamento = (c: Record<string, unknown>): Compartilhamento => ({
  id: String(c.id), parceiroId: String(c.parceiro_id), nome: String(c.nome ?? ''), email: (c.email as string) ?? null, percentual: nOuNull(c.percentual),
  veDocumentos: c.ve_documentos !== false, veFinanceiro: c.ve_financeiro !== false, expiraEm: (c.expira_em as string) ?? null,
  compartilhadoEm: String(c.compartilhado_em ?? ''), compartilhadoPor: (c.compartilhado_por as string) ?? null, revogadoEm: (c.revogado_em as string) ?? null,
  situacao: SITUACOES.includes(c.situacao as SituacaoCompartilhamento) ? (c.situacao as SituacaoCompartilhamento) : 'ativo',
  temLogin: !!c.tem_login, ultimoAcesso: (c.ultimo_acesso as string) ?? null,
})
const lerRateio = (r: Record<string, unknown>): RateioParceiro => ({
  parceiroId: String(r.parceiro_id), nome: String(r.nome ?? ''), telefone: (r.telefone as string) ?? null,
  entrou: Number(r.entrou ?? 0), parte: Number(r.parte ?? 0), repassado: Number(r.repassado ?? 0),
  casos: (Array.isArray(r.casos) ? (r.casos as Record<string, unknown>[]) : []).map((c) => ({
    casoId: String(c.caso_id), cliente: (c.cliente as string) ?? null, percentual: nOuNull(c.percentual), entrou: Number(c.entrou ?? 0), parte: Number(c.parte ?? 0) })),
})
function rpc84<T>(r: { data: T; error: PostgrestError | null; status?: number }): T {
  if (faltaNoBanco(r.error)) throw new Error(SEM_PARCEIROS)
  return verificar(r)
}

function okOuErro(r: unknown): Record<string, unknown> {
  const v = (r ?? {}) as Record<string, unknown>
  if (v.ok === false) throw new Error(String(v.erro ?? 'Não foi possível concluir.'))
  return v
}

function lerDiasInterno(v: unknown): number {
  const n = Number(v)
  return Number.isInteger(n) && n >= 0 && n <= 10 ? n : REGRAS_PADRAO.prazoInternoDias
}

function lerRegras(d: Record<string, unknown> | null): RegrasAtencao {
  if (!d) return { ...REGRAS_PADRAO }
  return {
    paradoDias: Number(d.parado_dias ?? REGRAS_PADRAO.paradoDias), preparoDias: Number(d.preparo_dias ?? REGRAS_PADRAO.preparoDias),
    fatalAlertaDias: Number(d.fatal_alerta_dias ?? REGRAS_PADRAO.fatalAlertaDias),
    prazoInternoDias: REGRAS_PADRAO.prazoInternoDias,
    paradoIgnorar: Array.isArray(d.parado_ignorar) ? d.parado_ignorar.map(String) : [],
    rodizio: lerRodizio(d.rodizio),
  }
}

export function criarApiSupabase(url: string, chave: string): Api {
  const sb: SupabaseClient = createClient(url, chave, { auth: { persistSession: true, autoRefreshToken: true } })
  /** Chama a função "conectores" com o login da pessoa (o banco confere permissão e plano). */
  async function funcaoCobranca(corpo: Record<string, unknown>): Promise<{ ok?: boolean; erro?: string }> {
    const { data } = await sb.auth.getSession()
    if (!data.session) throw new SessaoExpirada()
    let r: Response
    try {
      r = await fetch(`${url}/functions/v1/cobranca`, { method: 'POST', headers: { apikey: chave, Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
    } catch { throw new Error('Sem conexão com o servidor. Tente de novo.') }
    return ((await r.json().catch(() => null)) as { ok?: boolean; erro?: string } | null) ?? { ok: false, erro: 'O servidor não respondeu.' }
  }
  async function funcaoConectores(corpo: Record<string, unknown>): Promise<unknown> {
    const { data } = await sb.auth.getSession()
    if (!data.session) throw new SessaoExpirada()
    let r: Response
    try {
      r = await fetch(`${url}/functions/v1/conectores`, { method: 'POST', headers: { apikey: chave, Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
    } catch { throw new Error('Sem conexão com o servidor. Tente de novo.') }
    return (await r.json().catch(() => null)) ?? { ok: false, erro: 'O servidor não respondeu.' }
  }
  const respostaAcao = (r: unknown) => {
    const d = (r ?? {}) as { ok?: boolean; mensagem?: string; erro?: string }
    return { ok: d.ok === true, mensagem: d.mensagem ?? d.erro ?? (d.ok ? 'Feito.' : 'Não deu certo.') }
  }
  type RespEquipe = { ok: boolean; motivo?: string; restam?: number | null; erro?: string }
  async function funcaoEquipe(corpo: Record<string, unknown>): Promise<RespEquipe> {
    try {
      const r = await fetch(`${url}/functions/v1/Consutar_processos`, {
        method: 'POST',
        headers: { apikey: chave, Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
      })
      return r.ok ? ((await r.json()) as RespEquipe) : { ok: false, motivo: 'indisponivel' }
    } catch { return { ok: false, motivo: 'indisponivel' } }
  }

  return {
    async temSessao() {
      const { data } = await sb.auth.getSession()
      return !!data.session
    },
    async entrar(email, senha) {
      const e = email.trim().toLowerCase()
      const s = normSenha(senha)
      // Confere no servidor da equipe (senha pessoal) e sincroniza a conta de acesso; depois entra.
      const j = await funcaoEquipe({ equipeEntrar: true, email: e, senha: s })
      if (!j.ok && j.motivo === 'primeiro_acesso') throw new PrimeiroAcesso()
      if (!j.ok && j.motivo !== 'indisponivel') throw new CredencialInvalida(mensagemLogin(j.motivo, j.restam))
      const { error } = await sb.auth.signInWithPassword({ email: e, password: s })
      if (error) {
        if (!j.ok && (error.status === 400 || /invalid/i.test(error.message))) throw new CredencialInvalida()
        throw new Error('Não foi possível entrar agora. Tente de novo em instantes.')
      }
    },
    async criarSenhaPessoal(email, mestra, nova) {
      const e = email.trim().toLowerCase()
      const j = await funcaoEquipe({ equipeNovaSenha: true, email: e, mestra: normSenha(mestra), nova: normSenha(nova) })
      if (!j.ok) throw new Error(j.motivo === 'fraca' && j.erro ? String(j.erro) : mensagemLogin(j.motivo ?? 'mestra', j.restam))
      const { error } = await sb.auth.signInWithPassword({ email: e, password: normSenha(nova) })
      if (error) throw new Error('Senha salva, mas a entrada falhou. Volte e entre com a nova senha.')
    },
    async sair() { await sb.auth.signOut() },
    aoMudarSessao(fn) {
      const { data } = sb.auth.onAuthStateChange((_e, s) => fn(!!s))
      return () => data.subscription.unsubscribe()
    },
    async perfil(): Promise<Perfil> {
      const { data: u } = await sb.auth.getUser()
      const email = u.user?.email?.toLowerCase()
      if (!email) throw new SessaoExpirada()
      const eq = verificar(await sb.from('equipe').select('nome, papel, escritorio_id').eq('email', email).maybeSingle())
      const escId = (eq?.escritorio_id as string | null) ?? null
      let escritorioNome = ''
      if (escId) {
        const e = verificar(await sb.from('escritorios').select('nome').eq('id', escId).maybeSingle())
        escritorioNome = (e?.nome as string) ?? ''
      }
      const papel = PAPEIS.includes(eq?.papel as Papel) ? (eq?.papel as Papel) : null
      // o acesso de Coder vem do servidor (a coluna acesso_code não é legível pela equipe)
      let code = papel === 'code'
      if (!code) { const r = await sb.rpc('hiadv_sou_code'); code = !r.error && r.data === true }
      return { email, nome: (eq?.nome as string) || email, papel, code, escritorioId: escId, escritorioNome }
    },
    async escritorios(): Promise<Escritorio[]> {
      return (verificar(await sb.rpc('hiadv_escritorios_disponiveis')) as Escritorio[] | null) ?? []
    },
    async trocarEscritorio(id) {
      const r = verificar(await sb.rpc('hiadv_trocar_escritorio', { p_escritorio: id })) as { ok: boolean; erro?: string }
      if (!r?.ok) throw new Error(r?.erro ?? 'Não foi possível trocar de escritório.')
    },
    async areas(): Promise<Area[]> {
      const r = await sb.rpc('minhas_areas')
      // Enquanto a migração de áreas não estiver aplicada, a função não existe: tratamos como "sem áreas".
      if (r.error && /minhas_areas|PGRST202|does not exist/i.test(`${r.error.code} ${r.error.message}`)) return []
      return (verificar(r) as Area[] | null) ?? []
    },
    async busca(q): Promise<Achado[]> {
      // hiadv54 (fase 2 do buscador): publicações, documentos e casos. Enquanto o script não for aplicado
      // (ou se falhar), a busca segue só com clientes e processos, sem erro na tela.
      const [geral, tudo] = await Promise.all([
        sb.rpc('busca_geral', { p_q: q }),
        Promise.resolve(sb.rpc('hiadv_busca_tudo', { p_q: q })).then((x) => (x.error ? [] : (x.data as Array<Record<string, unknown>> | null) ?? []), () => []),
      ])
      const r = [...((verificar(geral) as Array<Record<string, unknown>> | null) ?? []), ...(Array.isArray(tudo) ? tudo : [])]
      return r.map((x) => ({
        tipo: String(x.tipo ?? ''), titulo: String(x.titulo ?? ''), trecho: String(x.trecho ?? ''),
        clienteId: (x.cliente_id as string) ?? null, processoId: (x.processo_id as string) ?? null,
      }))
    },
    async itensDoDia(email): Promise<ItemDia[]> {
      const limite = new Date(Date.now() + 8 * 86400000).toISOString()
      const [tarefas, pericias, audiencias] = await Promise.all([
        sb.from('tarefas').select('id, tipo, titulo, detalhe, prazo, prazo_fatal, responsavel, cliente_id').eq('status', 'aberta').eq('responsavel', email).limit(200),
        sb.rpc('pericias_lista', { p_dias: 14 }),
        sb.from('audiencias').select('id, tipo, data_hora, local, responsavel, status').gte('data_hora', new Date(Date.now() - 86400000).toISOString()).lte('data_hora', limite).limit(100),
      ])
      const itens: ItemDia[] = []
      for (const t of verificar(tarefas) ?? []) {
        const prazo = (t.prazo_fatal ?? t.prazo) as string | null
        const interno = internoDe(t.prazo, t.prazo_fatal)
        itens.push({ id: `t:${t.id}`, tipo: t.prazo_fatal ? 'prazo' : 'tarefa', titulo: t.titulo as string, sub: [interno ? `Interno ${interno.slice(8, 10)}/${interno.slice(5, 7)}` : '', (t.detalhe as string) ?? ''].filter(Boolean).join(' · '), dia: prazo, hora: null, quem: '', clienteId: (t.cliente_id as string) ?? null })
      }
      for (const p of (verificar(pericias) as Array<Record<string, unknown>> | null) ?? []) {
        if (p.status === 'cancelada' || p.status === 'realizada' || !p.data_hora) continue
        const d = new Date(p.data_hora as string)
        if (d.getTime() > Date.parse(limite)) continue
        itens.push({ id: `p:${p.id}`, tipo: 'pericia', titulo: `Perícia ${p.tipo ?? ''}`.trim(), sub: `${p.cliente ?? ''}${p.local ? ' · ' + p.local : ''}`, dia: diaSP(d), hora: horaSP(d), quem: (p.responsavel as string) ?? '' })
      }
      for (const a of verificar(audiencias) ?? []) {
        if (a.status === 'cancelada') continue
        const d = new Date(a.data_hora as string)
        itens.push({ id: `a:${a.id}`, tipo: 'audiencia', titulo: `Audiência ${a.tipo ?? ''}`.trim(), sub: (a.local as string) ?? '', dia: diaSP(d), hora: horaSP(d), quem: (a.responsavel as string) ?? '' })
      }
      return itens
    },
    async quadro(area): Promise<Quadro> {
      const [lista, cs, cd, ex] = await Promise.all([
        sb.rpc('etapas_lista', { p_area: area }),
        sb.rpc('casos_quadro', { p_via: area }),
        sb.from('area_campos').select('chave, rotulo, tipo, opcoes, ordem, no_cartao').eq('area', area).eq('ativo', true),
        sb.rpc('casos_quadro_cartao', { p_via: area }),
      ])
      // hiadv28: casos arquivados saem do quadro (sem a coluna, nada muda).
      const arq = await sb.from('casos').select('id').eq('via', area).not('arquivado_em', 'is', null).limit(2000)
      const arquivados = new Set(arq.error ? [] : (arq.data ?? []).map((x) => String(x.id)))
      // hiadv81: as etapas do escritório (nome, ordem e ocultas). Sem a função no servidor, a lista padrão.
      const doEscritorio = lista.error ? null : lerAreasEtapas(lista.data)?.find((a) => a.area === area)?.etapas ?? null
      const etapas: Etapa[] = doEscritorio ?? (verificar(await sb.from('fluxo_status').select('status, ordem, final, pede_motivo').eq('area', area).order('ordem')) ?? [])
        .map((e) => ({ status: e.status as string, ordem: e.ordem as number, final: !!e.final, pedeMotivo: !!e.pede_motivo }))
      // hiadv87: o que mais o cartão mostra e a escolha do escritório. Sem a função, o cartão de sempre (com o responsável que já vem).
      const cartao = ex.error ? null : (ex.data as { itens?: string[] | null; casos?: Array<Record<string, unknown>> } | null)
      const extras = new Map<string, ExtraCartao>((cartao?.casos ?? []).map((x) => [String(x.id), {
        responsavel: (x.responsavel as string) ?? null, responsavelNome: (x.responsavel_nome as string) ?? null,
        prazo: (x.prazo as string) ?? null, prazoFatal: x.prazo_fatal === true, tarefas: x.tarefas == null ? null : Number(x.tarefas),
        agendaTipo: (x.agenda_tipo as string) ?? null, agendaEm: (x.agenda_em as string) ?? null, telefone: (x.telefone as string) ?? null,
        nb: (x.nb as string) ?? null, der: (x.der as string) ?? null, entrada: (x.entrada as string) ?? null,
      }]))
      const casos: CasoCard[] = ((verificar(cs) as Array<Record<string, unknown>> | null) ?? []).filter((c) => !arquivados.has(String(c.id))).map((c) => ({
        id: c.id as string, cliente: (c.cliente as string) ?? '', status: c.status as string, dias: Number(c.dias ?? 0),
        produto: (c.produto as string) ?? null, numeroCnj: (c.numero_cnj as string) ?? null,
        gateOk: Number(c.gate_ok ?? 0), gateTotal: Number(c.gate_total ?? 0),
        extra: extras.get(String(c.id)) ?? { responsavel: (c.responsavel_proximo as string) ?? null },
      }))
      // Campos do cartão: lidos à parte e sem travar o quadro se falharem.
      const defs = cd.error ? [] : (cd.data ?? []).map((x): CampoDef => ({ chave: x.chave as string, rotulo: x.rotulo as string, tipo: x.tipo as TipoCampo, opcoes: (x.opcoes as string[] | null) ?? null, ordem: Number(x.ordem), noCartao: !!x.no_cartao }))
      const itens = itensDoCartao(area, cartao?.itens ?? null, defs)
      const doCartao = itens.filter((i) => i.startsWith('campo:')).map((i) => i.slice(6))
      const defsCartao = defs.filter((d) => doCartao.includes(d.chave)).map((d) => ({ ...d, noCartao: true }))
      if (defsCartao.length && casos.length) {
        const porId = new Map<string, Record<string, unknown>>()
        for (let i = 0; i < casos.length; i += 150) {
          const r = await sb.from('casos').select('id, campos').in('id', casos.slice(i, i + 150).map((c) => c.id))
          if (r.error) break
          for (const x of r.data ?? []) porId.set(x.id as string, (x.campos as Record<string, unknown>) ?? {})
        }
        for (const c of casos) c.destaques = destaquesDoCartao(defsCartao, porId.get(c.id))
      }
      return { etapas, casos, itens }
    },
    async moverCaso(id, status, motivo) {
      verificar(await sb.rpc('caso_status', { p_caso: id, p_status: status, p_motivo: motivo ?? null }))
    },
    async processo(id): Promise<ProcessoCompleto> {
      const r = verificar(await sb.rpc('hiadv_processo', { p_id: id })) as Record<string, any> | null
      if (!r) throw new Error('Processo não encontrado.')
      const p = r.processo ?? {}
      const f = (p.fontes ?? {}) as { djen?: number | string; em?: string }
      return {
        processo: { id: String(p.id), numeroCnj: p.numero_cnj ?? null, apelido: p.apelido ?? null, ativo: p.ativo !== false, classe: p.classe ?? null, orgao: p.orgao ?? null, tribunal: p.tribunal ?? null, vinculo: p.vinculo ?? null, concluido: p.concluido === true, periciaEm: p.pericia_em ?? null, oabs: (p.oabs ?? []).map(String), ultimaSincronizacao: p.ultima_sincronizacao ?? null, ultimaNovidade: p.ultima_novidade ?? null, ultimoErro: p.ultimo_erro ?? null, resultado: p.resultado ?? null, captura: { djen: f.djen === 'falhou' ? 'falhou' : typeof f.djen === 'number' ? f.djen : null, em: f.em ?? null } },
        cliente: r.cliente ? { id: String(r.cliente.id), nome: String(r.cliente.nome ?? '') } : null,
        andamentos: ((r.andamentos ?? []) as Record<string, any>[]).map((a) => ({ id: Number(a.id), quando: String(a.quando), publicacao: a.publicacao === true, titulo: String(a.titulo ?? ''), texto: a.texto ?? null, grau: a.grau ?? null, fonte: a.fonte === 'DJEN' || a.fonte === 'Manual' ? a.fonte : 'Tribunal', tarefa: a.tarefa ? { id: String(a.tarefa.id), prazo: a.tarefa.prazo ?? null, status: String(a.tarefa.status ?? '') } : null })),
        tarefas: ((r.tarefas ?? []) as Record<string, any>[]).map((t) => ({ id: String(t.id), titulo: String(t.titulo ?? ''), tipo: t.tipo ?? null, prazo: t.prazo ?? null, prazoFatal: t.prazo_fatal ?? null, status: String(t.status ?? ''), responsavel: t.responsavel ?? null, conferido: t.conferido === true })),
        casos: ((r.casos ?? []) as Record<string, any>[]).map((k) => ({ id: String(k.id), produto: k.produto ?? null, status: String(k.status ?? '') })),
      }
    },
    async tarefasFatais(desde) {
      // Só as colunas da conta (minimização): a data de conclusão é feito_em.
      const r = await sb.from('tarefas').select('responsavel,prazo_fatal,status,feito_em').not('prazo_fatal', 'is', null).is('arquivado_em', null).gte('prazo_fatal', desde).limit(5000)
      return ((verificar(r) ?? []) as Record<string, unknown>[]).map(lerTarefaFatal).filter((t): t is TarefaFatal => !!t)
    },
    async carteiraProcessos() {
      const r = await sb.rpc('hiadv_carteira_processos')
      if (faltaNoBanco(r.error)) return null
      return lerCarteira(verificar(r))
    },
    async linhaDoTempo(casoId) {
      const r = await sb.rpc('caso_linha_do_tempo', { p_caso: casoId })
      if (faltaNoBanco(r.error)) return { eventos: null, processoId: null }
      const d = verificar(r) as { eventos?: Record<string, unknown>[]; processo?: string | null } | null
      if (!d) return { eventos: null, processoId: null }
      return { eventos: d.eventos ?? [], processoId: d.processo ?? null }
    },
    async tarefaVinculo(tarefaId) {
      const r = await sb.rpc('tarefa_vinculo', { p_tarefa: tarefaId })
      if (faltaNoBanco(r.error)) return null
      const d = verificar(r) as { caso?: Record<string, unknown> | null; opcoes?: Record<string, unknown>[] } | null
      if (!d) return null
      const ler = (c: Record<string, unknown>): CasoVinculo => ({ id: String(c.id), produto: (c.produto as string) ?? null, status: String(c.status ?? ''), area: String(c.area ?? ''), cliente: String(c.cliente ?? '') })
      return { caso: d?.caso ? ler(d.caso) : null, opcoes: (d?.opcoes ?? []).map(ler) }
    },
    async tarefaTipos() {
      const r = await sb.rpc('tarefa_tipos_lista')
      if (faltaNoBanco(r.error)) return null
      return ((verificar(r) ?? []) as Record<string, unknown>[]).map((t): TipoTarefa => ({
        id: String(t.id), nome: String(t.nome ?? ''), prazoDias: t.prazo_dias == null ? null : Number(t.prazo_dias), responsavel: (t.responsavel as string) ?? null,
        modelo: (t.modelo as string) ?? null, processual: t.processual === true, ativo: t.ativo !== false, ordem: Number(t.ordem ?? 0),
      }))
    },
    async lembretesConfig() {
      const r = await sb.rpc('lembretes_config')
      if (faltaNoBanco(r.error)) return null
      const d = (verificar(r) ?? {}) as Record<string, unknown>
      return {
        whatsapp: d.whatsapp === true, modelo: String(d.modelo ?? MODELO_PADRAO), idioma: String(d.idioma ?? 'pt_BR'),
        alteradoPor: (d.alteradoPor as string) ?? null, alteradoEm: (d.alteradoEm as string) ?? null, whatsappConectado: d.whatsappConectado === true,
        clientesAceitaram: Number(d.clientesAceitaram ?? 0), enviados30d: Number(d.enviados30d ?? 0), falhas30d: Number(d.falhas30d ?? 0),
        provedor: d.provedor === 'conversapp' ? 'conversapp' : 'meta', conversappCanal: (d.conversappCanal as string) ?? null, conversappFinal: (d.conversappFinal as string) ?? null,
      }
    },
    async salvarLembretesConfig(e) {
      const msg = validarLembretes(e); if (msg) throw new Error(msg)
      const r = await sb.rpc('lembretes_config_salvar', { p_whatsapp: e.whatsapp, p_modelo: e.modelo.trim().toLowerCase(), p_idioma: e.idioma.trim(), p_confirmo: e.confirmo, p_provedor: e.provedor, p_canal: e.canal.trim() || null })
      if (faltaNoBanco(r.error)) throw new Error('Esta função ainda não foi ativada no servidor.')
      okOuErro(verificar(r))
    },
    async salvarChaveConversapp(chave) {
      const msg = validarChaveConversapp(chave); if (msg) throw new Error(msg)
      const r = await sb.rpc('lembretes_conversapp_chave', { p_chave: chave.trim() })
      if (faltaNoBanco(r.error)) throw new Error('Esta função ainda não foi ativada no servidor.')
      okOuErro(verificar(r))
    },
    async salvarTarefaTipo(t) {
      const r = await sb.rpc('tarefa_tipo_salvar', { p: { id: t.id ?? null, nome: t.nome.trim(), prazo_dias: t.prazoDias.trim() || null, responsavel: t.responsavel || null, modelo: t.modelo.trim() || null, processual: t.processual, ativo: t.ativo ?? true } })
      if (faltaNoBanco(r.error)) throw new Error('Esta função ainda não foi ativada no servidor.')
      okOuErro(verificar(r))
    },
    async tarefaSequencias() {
      const r = await sb.rpc('tarefa_sequencias_lista')
      if (faltaNoBanco(r.error)) return null
      return ((verificar(r) ?? []) as Record<string, unknown>[]).map((s): Sequencia => ({
        id: String(s.id), nome: String(s.nome ?? ''), referencia: String(s.referencia ?? 'Início'), ativo: s.ativo !== false, ordem: Number(s.ordem ?? 0),
        passos: ((s.passos ?? []) as Record<string, unknown>[]).map(lerPasso),
      }))
    },
    async salvarSequencia(s) {
      const r = await sb.rpc('tarefa_sequencia_salvar', { p: { id: s.id ?? null, nome: s.nome.trim(), referencia: s.referencia.trim(), ativo: s.ativo ?? true, passos: s.passos.map(passoParaServidor) } })
      if (faltaNoBanco(r.error)) throw new Error('Esta função ainda não foi ativada no servidor.')
      okOuErro(verificar(r))
    },
    async aplicarSequencia(casoId, sequenciaId, base, tarefas) {
      const passos = tarefas.filter((t) => t.incluir).map((t) => ({ n: t.n, tipo_id: t.tipoId, titulo: t.nome, dias: t.dias, prioridade: t.prioridade, responsavel: t.responsavel || null, detalhe: t.detalhe, prazo: t.prazo }))
      const r = await sb.rpc('caso_aplicar_sequencia', { p_caso: casoId, p_sequencia: sequenciaId, p_data_base: base, p_passos: passos })
      if (faltaNoBanco(r.error)) throw new Error('Esta função ainda não foi ativada no servidor.')
      const d = verificar(r) as { ok?: boolean; erro?: string; criadas?: number; repetidas?: number } | null
      okOuErro(d)
      return { criadas: Number(d?.criadas ?? 0), repetidas: Number(d?.repetidas ?? 0) }
    },
    async definirTipoTarefa(tarefaId, tipoId) {
      const r = await sb.rpc('tarefa_definir_tipo', { p_tarefa: tarefaId, p_tipo: tipoId })
      if (faltaNoBanco(r.error)) throw new Error('Esta função ainda não foi ativada no servidor.')
      okOuErro(verificar(r))
    },
    async vincularTarefaCaso(tarefaId, casoId) {
      const r = await sb.rpc('tarefa_vincular_caso', { p_tarefa: tarefaId, p_caso: casoId })
      if (faltaNoBanco(r.error)) throw new Error('Esta função ainda não foi ativada no servidor.')
      okOuErro(verificar(r))
    },
    async ficha(id): Promise<Ficha> {
      const d = verificar(await sb.rpc('caso_detalhe', { p_caso: id })) as Record<string, any> | null
      const c = d?.caso as Record<string, any> | null
      if (!c) throw new Error('Caso não encontrado.')
      const area = String(c.via ?? '')
      let clienteId = (c.cliente_id as string | undefined) ?? null
      if (!clienteId) { const r = await sb.from('casos').select('cliente_id').eq('id', id).limit(1); clienteId = (r.data?.[0]?.cliente_id as string | undefined) ?? null }
      const defs = (verificar(await sb.from('area_campos').select('chave, rotulo, tipo, opcoes, ordem, no_cartao').eq('area', area).eq('ativo', true).order('ordem')) ?? [])
        .map((x): CampoDef => ({ chave: x.chave as string, rotulo: x.rotulo as string, tipo: x.tipo as TipoCampo, opcoes: (x.opcoes as string[] | null) ?? null, ordem: Number(x.ordem), noCartao: !!x.no_cartao }))
      // hiadv81: nome e ocultas do escritório; a etapa atual fica mesmo se oculta, para nada sumir.
      const etapas = ((d?.status as any[]) ?? []).filter((e) => !e.oculta || String(e.status) === String(c.status ?? ''))
        .map((e, i) => ({ status: String(e.status), ordem: i + 1, final: !!e.final, pedeMotivo: !!e.pede_motivo, nome: (e.nome as string) ?? undefined }))
      registrarRotulos(area, etapas)
      return {
        id, area, cliente: String(c.cliente ?? ''), clienteId, status: String(c.status ?? ''),
        produto: (c.produto as string) ?? null, numeroCnj: (c.numero_cnj as string) ?? null,
        campos: (c.campos as Record<string, unknown>) ?? {}, defs,
        relato: (c.relato as string) ?? null,
        beneficio: AREAS_PREVIDENCIARIAS.includes(area) ? Object.fromEntries(BENEFICIO_DEFS.map((b) => [b.chave, c[b.chave] ?? null])) : null,
        checklist: ((d?.checklist as any[]) ?? []).map((g) => ({ item: String(g.item), rotulo: String(g.rotulo ?? g.item), feito: !!g.data, data: (g.data as string) ?? null })),
        historico: ((d?.historico as any[]) ?? []).map((h) => ({ evento: String(h.evento ?? ''), de: h.de ?? null, para: h.para ?? null, detalhe: h.detalhe ?? null, quem: h.quem ?? null, em: String(h.em ?? '') })),
        // hiadv81: nome e ocultas do escritório; a etapa atual fica mesmo se oculta, para nada sumir.
        etapas,
      }
    },
    async salvarCampos(id, campos) {
      const r = verificar(await sb.rpc('caso_campos_salvar', { p_caso: id, p_campos: campos })) as { ok: boolean; erro?: string; alterados?: number }
      if (!r?.ok) throw new Error(r?.erro ?? 'Não foi possível salvar.')
      return Number(r.alterados ?? 0)
    },
    async salvarBeneficio(id, dados) {
      const r = await sb.rpc('caso_beneficio_salvar', { p_caso: id, p: dados })
      if (r.error && /caso_beneficio_salvar|PGRST202/i.test(`${r.error.code} ${r.error.message}`)) throw new Error('Esta função ainda não foi ativada no servidor.')
      const v = verificar(r) as { ok: boolean; erro?: string; alterados?: number }
      if (!v?.ok) throw new Error(v?.erro ?? 'Não foi possível salvar.')
      return Number(v.alterados ?? 0)
    },
    async marcarChecklist(id, item, data) {
      verificar(await sb.rpc('caso_gate', { p_caso: id, p_item: item, p_data: data }))
    },
    async protocolar(id, numero, data) {
      okOuErro(verificar(await sb.rpc('caso_protocolar', { p_caso: id, p_numero: numero.trim(), p_data: data })))
    },
    async registrarExigencia(id, e) {
      const r = okOuErro(verificar(await sb.rpc('caso_exigencia', { p_caso: id, p_descricao: e.descricao.trim(), p_prazo_fatal: e.prazoFatal, p_folga: e.folga, p_responsavel: e.responsavel || null }))) as Record<string, unknown>
      if (r.ja) throw new Error('Essa exigência já foi registrada.')
      return { interno: String(r.interno ?? ''), fatal: String(r.fatal ?? e.prazoFatal), status: (r.status as string) ?? null }
    },
    async mudarVia(id, via, motivo) {
      const r = okOuErro(verificar(await sb.rpc('caso_mudar_via', { p_caso: id, p_via: via, p_motivo: motivo.trim() || null }))) as Record<string, unknown>
      return String(r.id)
    },
    async equipe(): Promise<Pessoa[]> {
      // hiadv55: nome de usuário para o @; sem a coluna (ou sem a leitura liberada), cai no caminho antigo.
      // hiadv85: quem foi excluído continua aqui só para o nome aparecer no histórico.
      let r = await sb.from('equipe').select('email, nome, usuario, papel, excluido_em').order('nome')
      if (faltaNoBanco(r.error) || r.error?.code === '42501') r = await sb.from('equipe').select('email, nome, usuario, papel').order('nome') as unknown as typeof r
      if (faltaNoBanco(r.error) || r.error?.code === '42501') r = await sb.from('equipe').select('email, nome').order('nome') as unknown as typeof r
      return ((verificar(r) ?? []) as Record<string, unknown>[]).map((p) => ({ email: String(p.email), nome: nomeNaEquipe(String(p.nome || p.email), !!p.excluido_em), usuario: p.excluido_em ? null : (p.usuario as string) ?? null, papel: (p.papel as string) ?? null }))
    },
    async mencionar(n) {
      const r = await sb.rpc('mencao_registrar', { p_origem: n.origem, p_origem_id: n.origemId, p_titulo: n.titulo, p_texto: n.texto, p_antes: n.antes ?? null })
      if (faltaNoBanco(r.error)) throw new Error('As menções ainda não foram ativadas no servidor.')
      return Number(okOuErro(verificar(r)).avisados ?? 0)
    },
    async mencoes() {
      const r = await sb.rpc('mencoes_minhas', { p_limite: 60 })
      if (faltaNoBanco(r.error)) return []
      return ((verificar(r) ?? []) as Record<string, unknown>[]).map((m) => ({
        id: String(m.id), origem: m.origem as Mencao['origem'], origemId: String(m.origem_id), de: String(m.de), deNome: String(m.de_nome || m.de),
        titulo: String(m.titulo ?? ''), trecho: String(m.trecho ?? ''), criadoEm: String(m.criado_em), lidaEm: (m.lida_em as string) ?? null,
      }))
    },
    async mencaoLida(id) { verificar(await sb.rpc('mencao_lida', { p_id: id })) },
    async mencoesLidasTodas() { verificar(await sb.rpc('mencoes_lidas_todas')) },
    async meuUsuarioSalvar(usuario) {
      const r = await sb.rpc('meu_usuario_salvar', { p_usuario: usuario })
      if (faltaNoBanco(r.error)) throw new Error('Esta função ainda não foi ativada no servidor.')
      return String(okOuErro(verificar(r)).usuario)
    },
    async tarefas(pessoa): Promise<Tarefa[]> {
      const ler = (cols: string) => { let q = sb.from('tarefas').select(cols).eq('status', 'aberta').limit(500); if (pessoa) q = q.eq('responsavel', pessoa); return q }
      // hiadv30: conferência do prazo; sem a coluna no banco, cai no caminho antigo.
      // hiadv51: caso da tarefa; sem a coluna, segue sem ela.
      // hiadv62: prioridade; sem a coluna, segue sem ela.
      let r = await ler('id, titulo, detalhe, prazo, prazo_fatal, responsavel, cliente_id, conferido_por, conferido_em, caso_id, tipo_id, prioridade')
      if (faltaNoBanco(r.error)) r = await ler('id, titulo, detalhe, prazo, prazo_fatal, responsavel, cliente_id, conferido_por, conferido_em, caso_id, tipo_id')
      if (faltaNoBanco(r.error)) r = await ler('id, titulo, detalhe, prazo, prazo_fatal, responsavel, cliente_id, conferido_por, conferido_em')
      if (faltaNoBanco(r.error)) r = await ler('id, titulo, detalhe, prazo, prazo_fatal, responsavel, cliente_id')
      return ((verificar(r) ?? []) as unknown as Record<string, unknown>[]).map((t) => ({
        id: t.id as string, titulo: t.titulo as string, detalhe: (t.detalhe as string) ?? null,
        prazo: ((t.prazo_fatal ?? t.prazo) as string | null) ?? null, fatal: !!t.prazo_fatal, interno: internoDe(t.prazo, t.prazo_fatal), responsavel: (t.responsavel as string) ?? null, clienteId: (t.cliente_id as string) ?? null,
        conferidoPor: (t.conferido_por as string) ?? null, conferidoEm: (t.conferido_em as string) ?? null, casoId: (t.caso_id as string) ?? null, tipoId: (t.tipo_id as string) ?? null,
        prioridade: (t.prioridade as Tarefa['prioridade']) ?? null,
      }))
    },
    async criarTarefa(n) {
      // Mesmo processo e mesmo prazo fatal: soma à tarefa aberta em vez de criar outra (regra do escritório).
      if (n.fatal && n.prazo && n.processoId) {
        const ex = await sb.from('tarefas').select('id, titulo, detalhe, responsavel, prazo').eq('status', 'aberta').eq('processo_id', n.processoId).eq('prazo_fatal', n.prazo).limit(1)
        const t0 = (ex.error ? null : (ex.data ?? [])[0]) as { id: string; titulo: string; detalhe: string | null; responsavel: string | null; prazo: string | null } | null
        if (t0) {
          // fica o prazo interno mais cedo entre o que já existia e o novo
          const interno = [internoDe(t0.prazo, n.prazo), internoDe(n.interno, n.prazo)].filter(Boolean).sort()[0] ?? n.prazo
          verificar(await sb.rpc('tarefa_editar', { p_id: t0.id, p_titulo: t0.titulo, p_detalhe: juntarDetalhe(t0.detalhe, n.detalhe), p_prazo: interno, p_responsavel: t0.responsavel }))
          if (n.casoId) { const v = await sb.rpc('tarefa_vincular_caso', { p_tarefa: t0.id, p_caso: n.casoId }); if (!faltaNoBanco(v.error)) okOuErro(verificar(v)) }
          return { juntada: true, id: t0.id }
        }
      }
      // prazo fatal com prazo interno: a coluna prazo guarda o interno e prazo_fatal guarda o fatal (hiadv30 mantém o prazo já gravado)
      const interno = n.fatal ? internoDe(n.interno, n.prazo) : null
      const t = verificar(await sb.rpc('tarefa_criar', { p_titulo: n.titulo.trim(), p_responsavel: n.responsavel || null, p_prazo: interno ?? (n.prazo || null), p_detalhe: n.detalhe.trim() || null, p_processo: n.processoId ?? null })) as { id?: string } | null
      if (n.tipoId && t?.id) {
        const v = await sb.rpc('tarefa_definir_tipo', { p_tarefa: t.id, p_tipo: n.tipoId })
        if (!faltaNoBanco(v.error)) okOuErro(verificar(v))
      }
      // criada de dentro do caso: já nasce ligada a ele (hiadv51)
      if (n.casoId && t?.id) {
        const v = await sb.rpc('tarefa_vincular_caso', { p_tarefa: t.id, p_caso: n.casoId })
        if (!faltaNoBanco(v.error)) okOuErro(verificar(v))
      }
      // prazo de intimação vira prazo fatal (hiadv30). Sem a função no banco, fica como prazo comum.
      if (n.fatal && n.prazo && t?.id) {
        const f = await sb.rpc('hiadv_tarefa_prazo_fatal', { p_id: t.id, p_fatal: n.prazo })
        if (!faltaNoBanco(f.error)) okOuErro(verificar(f))
        // sem a marcação de fatal no banco, a data que fica é a do fatal (nunca só a do interno)
        else if (interno) verificar(await sb.rpc('tarefa_editar', { p_id: t.id, p_titulo: n.titulo.trim(), p_detalhe: n.detalhe.trim() || null, p_prazo: n.prazo, p_responsavel: n.responsavel || null }))
      }
      return { juntada: false, id: t?.id ? String(t.id) : undefined }
    },
    async conferirPrazo(id, desfazer = false) {
      okOuErro(verificar(await sb.rpc('hiadv_prazo_conferir', { p_id: id, p_desfazer: desfazer })))
    },
    async mudarTarefa(id, status) {
      verificar(await sb.rpc('tarefa_atualizar', { p_id: id, p_status: status }))
    },
    async editarTarefa(id, d) {
      verificar(await sb.rpc('tarefa_editar', { p_id: id, p_titulo: d.titulo, p_detalhe: d.detalhe, p_prazo: d.prazo || null, p_responsavel: d.responsavel || null }))
    },
    async clientes(termo): Promise<ClienteResumo[]> {
      // hiadv28: busca no servidor por nome sem acento, código da pasta, CPF e telefone; sem arquivados.
      const r = await sb.rpc('hiadv_clientes_buscar', { p_termo: termoBusca(termo) })
      if (!faltaNoBanco(r.error)) return ((verificar(r) as Record<string, unknown>[] | null) ?? []).map(lerClienteRpc)
      let q = sb.from('clientes').select('id, nome, telefone, origem, criado_em').order('nome').limit(100)
      const t = termoBusca(termo)
      if (t.length >= 2) {
        // Cada palavra (e o código do escritório) precisa aparecer no nome salvo, mesmo com o código colado nele.
        for (const parte of t.split(' ').filter(Boolean)) q = q.ilike('nome', `%${parte}%`)
      }
      return (verificar(await q) ?? []).map((c) => ({ id: c.id as string, nome: String(c.nome ?? ''), telefone: (c.telefone as string) ?? null, origem: (c.origem as string) ?? null, desde: (c.criado_em as string) ?? null }))
    },
    async editarCliente(id, d) {
      okOuErro(verificar(await sb.rpc('hiadv_cliente_editar', { p_id: id, p: { nome: d.nome, codigo: d.codigo, cpf: d.cpf, telefone: d.telefone, email: d.email } })))
    },
    async arquivarCliente(id, desfazer = false) {
      okOuErro(verificar(await sb.rpc('hiadv_cliente_arquivar', { p_id: id, p_desfazer: desfazer })))
    },
    async arquivarCaso(id, desfazer = false) {
      okOuErro(verificar(await sb.rpc('hiadv_caso_arquivar', { p_id: id, p_desfazer: desfazer })))
    },
    async fecharContratoCaso(id, data) {
      okOuErro(verificar(await sb.rpc('hiadv_caso_contrato_fechar', { p_caso: id, p_data: data })))
    },
    async excluirTarefa(id, desfazer = false) {
      okOuErro(verificar(await sb.rpc('hiadv_tarefa_arquivar', { p_id: id, p_desfazer: desfazer })))
    },
    async lixeira(antigos = false) {
      const r = await sb.rpc('hiadv_lixeira', { p_antigos: antigos })
      if (faltaNoBanco(r.error)) throw new Error(SEM_LIXEIRA)
      return ((verificar(r) as Record<string, unknown>[] | null) ?? []).map((i): ItemLixeira => ({
        tipo: String(i.tipo) as TipoLixeira, id: String(i.id), titulo: String(i.titulo ?? ''), detalhe: (i.detalhe as string) || null,
        quem: (i.quem as string) ?? null, em: String(i.em),
      }))
    },
    async lixeiraRestaurar(tipo, id) {
      const r = await sb.rpc('hiadv_lixeira_restaurar', { p_tipo: tipo, p_id: id })
      if (faltaNoBanco(r.error)) throw new Error(SEM_LIXEIRA)
      okOuErro(verificar(r))
    },
    async auditoria(f) {
      const r = await sb.rpc('hiadv_auditoria', { p_quem: f.quem || null, p_tipo: f.tipo || null, p_de: f.de || null, p_ate: f.ate || null, p_antes: f.antes || null, p_limite: 50 })
      if (faltaNoBanco(r.error)) throw new Error(SEM_LIXEIRA)
      const v = okOuErro(verificar(r))
      return {
        itens: ((v.itens as Record<string, unknown>[] | null) ?? []).map((a): RegistroAuditoria => ({
          em: String(a.em), quem: String(a.quem ?? ''), nome: String(a.nome ?? a.quem ?? ''), tipo: String(a.tipo ?? ''), acao: String(a.acao ?? ''),
          alvo: (a.alvo as string) ?? null, alvoNome: (a.alvo_nome as string) ?? null,
        })),
        pessoas: ((v.pessoas as string[] | null) ?? []).map(String).sort(),
        tipos: ((v.tipos as string[] | null) ?? []).map(String).sort(),
      }
    },
    async cliente(id): Promise<ClienteFicha> {
      // A ficha abre com os dados do cliente; casos, processos e tarefas são extras:
      // se um deles falhar, a ficha abre assim mesmo (antes uma falha só derrubava a tela toda).
      const extra = <T,>(nome: string, r: { data: T | null; error: PostgrestError | null; status?: number }): T | null => {
        if (!r.error) return r.data
        if (r.status === 401 || r.error.code === 'PGRST301' || /JWT/i.test(r.error.message)) throw new SessaoExpirada()
        console.warn(`[ficha do cliente] ${nome} não carregou:`, r.error.code, r.error.message)
        return null
      }
      const [c, cs, ps, ts] = await Promise.all([
        sb.from('clientes').select('id, nome, telefone, origem, criado_em, codigo, cpf, email').eq('id', id).maybeSingle()
          // 42501: na produção o papel authenticated não pode ler a coluna "codigo" (permissão por coluna); lê sem ela
          .then((r) => (r.error?.code === '42501' ? sb.from('clientes').select('id, nome, telefone, origem, criado_em, cpf, email').eq('id', id).maybeSingle() : r))
          .then((r) => (faltaNoBanco(r.error) ? sb.from('clientes').select('id, nome, telefone, origem, criado_em').eq('id', id).maybeSingle() : r)),
        sb.from('casos').select('id, via, status, produto').eq('cliente_id', id).is('arquivado_em', null).order('criado_em', { ascending: false })
          .then((r) => (faltaNoBanco(r.error) ? sb.from('casos').select('id, via, status, produto').eq('cliente_id', id).order('criado_em', { ascending: false }) : r)),
        sb.from('processos').select('id, numero_cnj, classe, orgao_julgador, ativo').eq('cliente_id', id).order('criado_em', { ascending: false })
          .then((r) => (faltaNoBanco(r.error) ? sb.from('processos').select('id, numero_cnj, classe, orgao_julgador').eq('cliente_id', id) : r)),
        sb.from('tarefas').select('id, titulo, detalhe, prazo, prazo_fatal, responsavel').eq('cliente_id', id).eq('status', 'aberta').limit(100),
      ])
      if (c.error && /invalid input syntax for type uuid|22P02/i.test(`${c.error.code} ${c.error.message}`)) throw new Error('O endereço deste cliente está errado: o código dele não é válido.')
      const cl = verificar(c)
      if (!cl) throw new Error('Cliente não encontrado. Ele pode ter sido arquivado, excluído ou ser de outro escritório.')
      return {
        cliente: lerClienteRpc({ ...cl, id }),
        casos: (extra('casos', cs) ?? []).map((x) => ({ id: x.id as string, area: String(x.via ?? ''), status: String(x.status ?? ''), produto: (x.produto as string) ?? null })),
        processos: ((extra('processos', ps) ?? []) as Array<Record<string, unknown>>).map((x) => ({ id: x.id as string, numeroCnj: (x.numero_cnj as string) ?? null, classe: (x.classe as string) ?? null, orgao: (x.orgao_julgador as string) ?? null, ativo: x.ativo !== false })),
        tarefas: (extra('tarefas', ts) ?? []).map((t) => ({ id: t.id as string, titulo: t.titulo as string, detalhe: (t.detalhe as string) ?? null, prazo: ((t.prazo_fatal ?? t.prazo) as string | null) ?? null, fatal: !!t.prazo_fatal, interno: internoDe(t.prazo, t.prazo_fatal), responsavel: (t.responsavel as string) ?? null })),
      }
    },
    async agenda(): Promise<Compromisso[]> {
      // 45 dias para trás: o calendário do mês mostra também o que já passou
      const desde = diaSP(new Date(Date.now() - 45 * 86400000))
      const [pe, au, ta] = await Promise.all([
        sb.rpc('pericias_lista', { p_dias: 45 }),
        sb.rpc('audiencias_lista', { p_dias: 45 }),
        sb.from('tarefas').select('id, titulo, detalhe, prazo, prazo_fatal, responsavel, cliente_id, status').in('status', ['aberta', 'feita']).not('prazo_fatal', 'is', null).gte('prazo_fatal', desde).limit(500),
      ])
      const fora: Compromisso[] = []
      const ok = (x: Record<string, unknown>) => x.data_hora && x.status !== 'cancelada'
      for (const p of ((verificar(pe) as Array<Record<string, unknown>> | null) ?? []).filter(ok)) {
        const d = new Date(p.data_hora as string)
        fora.push({ id: `p:${p.id}`, tipo: 'pericia', titulo: `Perícia ${nomeTipo(p.tipo as string, '').toLowerCase()}`.trim(), cliente: String(p.cliente ?? ''), clienteId: (p.cliente_id as string) ?? null, dia: diaSP(d), hora: horaSP(d), local: String(p.local ?? ''), quem: String(p.responsavel ?? ''), responsavel: String(p.responsavel ?? '').includes('@') ? String(p.responsavel).toLowerCase() : undefined, feito: p.status === 'realizada' })
      }
      for (const a of ((verificar(au) as Array<Record<string, unknown>> | null) ?? []).filter(ok)) {
        const d = new Date(a.data_hora as string)
        const local = [a.modo === 'virtual' ? 'Virtual' : null, a.local].filter(Boolean).join(' · ')
        fora.push({ id: `a:${a.id}`, tipo: 'audiencia', titulo: `Audiência ${nomeTipo(a.tipo as string, '').toLowerCase()}`.trim(), cliente: String(a.cliente ?? ''), clienteId: (a.cliente_id as string) ?? null, dia: diaSP(d), hora: horaSP(d), local, quem: String(a.responsavel ?? ''), responsavel: String(a.responsavel ?? '').includes('@') ? String(a.responsavel).toLowerCase() : undefined, feito: a.status === 'realizada' })
      }
      // a lista de tarefas é opcional: se falhar, a agenda mostra ao menos perícias e audiências
      for (const t of ta.error ? [] : (ta.data ?? []) as Array<Record<string, unknown>>) {
        const dia = typeof t.prazo_fatal === 'string' ? t.prazo_fatal.slice(0, 10) : ''
        if ((t.status !== 'aberta' && t.status !== 'feita') || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) continue
        const quem = String(t.responsavel ?? '').split('@')[0].split(/[._-]/)[0]
        fora.push(...marcosDoPrazo({ id: `t:${t.id}`, tipo: 'prazo', titulo: String(t.titulo ?? 'Prazo'), cliente: '', clienteId: (t.cliente_id as string) ?? null, dia, hora: '', local: String(t.detalhe ?? ''), quem: quem ? quem.charAt(0).toUpperCase() + quem.slice(1) : '', responsavel: String(t.responsavel ?? '').toLowerCase() || undefined, feito: t.status === 'feita' || undefined }, internoDe(t.prazo, t.prazo_fatal)))
      }
      return fora
    },
    async criarCompromisso(c) {
      const r = await sb.rpc('agenda_compromisso_criar', { p_origem: c.origem, p_caso: c.casoId, p_tipo: c.tipo, p_data_hora: isoDeBrasilia(c.dia, c.hora), p_local: c.local.trim() || null, p_modo: c.modo, p_responsavel: c.responsavel || null })
      if (faltaNoBanco(r.error)) throw new Error('O servidor não aceitou lançar perícia ou audiência pela Agenda. Avise o suporte do HiAdv.')
      okOuErro(verificar(r))
    },
    async peritos() {
      const r = await sb.rpc('peritos_lista')
      if (faltaNoBanco(r.error)) return null
      return ((verificar(r) as Array<Record<string, unknown>> | null) ?? []).map(lerPerito)
    },
    async salvarPerito(p) {
      const r = await sb.rpc('perito_salvar', { p: { id: p.id ?? null, nome: p.nome.trim(), crm: p.crm, crm_uf: p.crmUf, rqe: p.rqe, especialidades: p.especialidades, atuacao: p.atuacao, observacao: p.observacao, ativo: p.ativo ?? true } })
      if (faltaNoBanco(r.error)) throw new Error('O cadastro de peritos ainda não foi ativado no servidor. Avise o suporte do HiAdv.')
      return String(okOuErro(verificar(r)).id)
    },
    async periciaFicha(id) {
      const r = await sb.rpc('pericia_ficha', { p_id: id })
      if (faltaNoBanco(r.error)) return null
      return lerPericiaFicha(okOuErro(verificar(r)))
    },
    async salvarPericiaPerito(id, d) {
      okOuErro(verificar(await sb.rpc('pericia_perito_salvar', { p_id: id, p: { perito_id: d.peritoId, vara: d.vara, justica: d.justica, cids: d.cids, nomeacao_intimada_em: d.nomeacaoIntimadaEm } })))
    },
    async salvarPreparoPericia(id, preparo) {
      okOuErro(verificar(await sb.rpc('pericia_preparo_salvar', { p_id: id, p: preparo })))
    },
    async avaliarLaudo(id, d) {
      okOuErro(verificar(await sb.rpc('pericia_laudo_avaliar', { p_id: id, p: { conclusao: d.conclusao, entregue_em: d.entregueEm, intimado_em: d.intimadoEm, respostas: d.respostas, nota: d.nota } })))
    },
    async salvarImpugnacaoLaudo(id, resultado) {
      okOuErro(verificar(await sb.rpc('pericia_impugnacao_salvar', { p_id: id, p_resultado: resultado })))
    },
    async criarTarefaPericia(id, tipo, inicio, dias) {
      const r = okOuErro(verificar(await sb.rpc('pericia_tarefa_criar', { p_id: id, p_tipo: tipo, p_inicio: inicio, p_dias: dias })))
      return { ja: r.ja === true, prazo: String(r.prazo ?? '') }
    },
    async periciasDePeritos() {
      const r = await sb.rpc('pericias_de_peritos')
      if (faltaNoBanco(r.error)) return []
      return ((verificar(r) as Array<Record<string, unknown>> | null) ?? []).map(lerLinhaPerito)
    },
    async salvarRelato(id, relato) {
      const r = await sb.rpc('caso_relato_salvar', { p_caso: id, p_relato: relato })
      if (r.error && /caso_relato_salvar|PGRST202/i.test(`${r.error.code} ${r.error.message}`)) throw new Error('Esta função ainda não foi ativada no servidor.')
      okOuErro(verificar(r))
    },
    async biblioteca(): Promise<ItemBiblioteca[]> {
      const base = 'id, tipo, titulo, area, peca, conteudo, link, arquivo, arquivo_nome, tamanho, criado_por, criado_em'
      let r: { data: Array<Record<string, unknown>> | null; error: PostgrestError | null; status?: number } = await sb.from('biblioteca').select(`${base}, pasta, etiquetas, atualizado_em`).eq('ativo', true).order('titulo').limit(1000)
      // Sem o hiadv74 as colunas da Wiki não existem: lê como antes.
      if (r.error && /42703|PGRST204|pasta|etiquetas|atualizado_em/i.test(`${r.error.code} ${r.error.message}`)) r = await sb.from('biblioteca').select(base).eq('ativo', true).order('titulo').limit(1000)
      if (r.error && /biblioteca|42P01|PGRST205/i.test(`${r.error.code} ${r.error.message}`)) return []
      return (verificar(r) ?? []).map((b) => ({
        id: b.id as string, tipo: b.tipo as TipoBiblioteca, titulo: b.titulo as string, area: (b.area as string) ?? null, peca: (b.peca as string) ?? null,
        conteudo: (b.conteudo as string) ?? null, link: (b.link as string) ?? null, arquivo: (b.arquivo as string) ?? null,
        arquivoNome: (b.arquivo_nome as string) ?? null, tamanho: (b.tamanho as number) ?? null, criadoPor: (b.criado_por as string) ?? null, criadoEm: String(b.criado_em),
        pasta: (b.pasta as string) ?? null, etiquetas: Array.isArray(b.etiquetas) ? (b.etiquetas as string[]) : [], atualizadoEm: (b.atualizado_em as string) ?? null,
      }))
    },
    async salvarBiblioteca(id, item, arquivo) {
      let extra: Record<string, unknown> = {}
      if (arquivo) {
        const p = await this.perfil()
        if (!p.escritorioId) throw new Error('Escritório não definido.')
        const caminho = `${p.escritorioId}/${crypto.randomUUID()}-${nomeArquivoSeguro(arquivo.name)}`
        const up = await sb.storage.from('biblioteca').upload(caminho, arquivo, { contentType: arquivo.type || undefined, upsert: false })
        if (up.error) throw new Error('Não foi possível enviar o arquivo.')
        extra = { arquivo: caminho, arquivo_nome: arquivo.name, tamanho: arquivo.size }
      }
      const { pasta, etiquetas, ...resto } = item
      const salvo = okOuErro(verificar(await sb.rpc('biblioteca_salvar', { p_id: id, p: { ...resto, ...extra } })))
      const alvo = id ?? (typeof salvo.id === 'string' ? salvo.id : null)
      if (!alvo) return
      const org = await sb.rpc('wiki_organizar', { p_id: alvo, p_pasta: pasta.trim() || null, p_etiquetas: etiquetas })
      if (org.error && faltaNoBanco(org.error)) {
        if (pasta.trim() || etiquetas.length) throw new Error('O item foi salvo, mas pastas e etiquetas ainda não foram ativadas no servidor.')
        return
      }
      okOuErro(verificar(org))
    },
    async versoesWiki(id) {
      const r = await sb.rpc('wiki_versoes', { p_id: id })
      if (r.error && faltaNoBanco(r.error)) return []
      return ((verificar(r) ?? []) as Array<Record<string, unknown>>).map((v) => ({
        id: String(v.id), titulo: String(v.titulo ?? ''), tipo: v.tipo as TipoBiblioteca, conteudo: (v.conteudo as string) ?? null,
        arquivoNome: (v.arquivo_nome as string) ?? null, salvoPor: (v.salvo_por as string) ?? null, salvoEm: String(v.salvo_em),
      }))
    },
    async restaurarWiki(versaoId) {
      const r = await sb.rpc('wiki_restaurar', { p_versao: versaoId })
      if (r.error && faltaNoBanco(r.error)) throw new Error('O histórico da Wiki ainda não foi ativado no servidor.')
      okOuErro(verificar(r))
    },
    async retirarBiblioteca(id) { okOuErro(verificar(await sb.rpc('biblioteca_retirar', { p_id: id }))) },
    async linkArquivo(caminho) {
      const r = await sb.storage.from('biblioteca').createSignedUrl(caminho, 300)
      if (r.error || !r.data) throw new Error('Não foi possível abrir o arquivo.')
      return r.data.signedUrl
    },
    async autos(processoId) { return lerAutos(verificar(await sb.rpc('hiadv_autos', { p_processo: processoId }))) },
    async autosEnviar(processoId, arquivo) {
      const erro = conferirAutos(arquivo); if (erro) throw new Error(erro)
      const esc = (await this.perfil()).escritorioId
      if (!esc) throw new Error('Escritório não definido.')
      const bytes = new Uint8Array(await arquivo.arrayBuffer())
      const caminho = `${esc}/${processoId}/${crypto.randomUUID()}.pdf`
      const up = await sb.storage.from('autos').upload(caminho, bytes, { contentType: 'application/pdf', upsert: false })
      if (up.error) throw new Error('Não foi possível guardar o PDF. Tente de novo.')
      verificar(await sb.rpc('hiadv_autos_registrar', { p_processo: processoId, p_caminho: caminho, p_nome: arquivo.name, p_tamanho: arquivo.size, p_paginas: await contarPaginas(bytes) }))
    },
    async autosRemover(id) { verificar(await sb.rpc('hiadv_autos_remover', { p_id: id })) },
    async autosLink(caminho) {
      const r = await sb.storage.from('autos').createSignedUrl(caminho, 600)
      if (r.error || !r.data) throw new Error('Não foi possível abrir o PDF.')
      return r.data.signedUrl
    },
    async inssLinha(casoId) { return lerLinhaInss(verificar(await sb.rpc('hiadv_inss_linha', { p_caso: casoId }))) },
    async inssChave() {
      const r = verificar(await sb.rpc('hiadv_inss_chave_situacao')) as { ativa?: boolean; criada?: string; ultimo_uso?: string | null } | null
      return { ativa: !!r?.ativa, criada: r?.criada, ultimoUso: r?.ultimo_uso ?? null }
    },
    async inssChaveGerar() { return codigoExtensao(url, chave, String(verificar(await sb.rpc('hiadv_inss_chave_gerar')))) },
    async inssChaveRevogar() { verificar(await sb.rpc('hiadv_inss_chave_revogar')) },
    async inssPainel() {
      const r = await sb.rpc('hiadv_inss_painel')
      if (r.error && /PGRST202|does not exist/i.test(`${r.error.code} ${r.error.message}`)) return []
      return lerPainelInss(verificar(r))
    },
    async inssVincular(protocolo, casoId) { okOuErro(verificar(await sb.rpc('hiadv_inss_vincular', { p_protocolo: protocolo, p_caso: casoId }))) },
    async geridCota(escritorioId) {
      const r = await sb.rpc('hiadv_gerid_cota', { p_escritorio: escritorioId ?? null })
      if (r.error && /hiadv_gerid_cota|PGRST202|does not exist/i.test(`${r.error.code} ${r.error.message}`)) return null
      return lerCotaGerid(verificar(r))
    },
    async geridContratar(faixa) {
      const r = okOuErro(verificar(await sb.rpc('hiadv_gerid_contratar', { p_faixa: faixa }))) as { cobranca?: string | null; valor?: number; vencimento?: string }
      return { cobranca: r.cobranca ?? null, valor: r.valor == null ? undefined : Number(r.valor), vencimento: r.vencimento }
    },
    async centralGeridFaixa(escritorioId, faixa) { okOuErro(verificar(await sb.rpc('hiadv_central_gerid_faixa', { p_escritorio: escritorioId, p_faixa: faixa }))) },
    async integracoes(): Promise<Integracao[]> {
      const r = await sb.rpc('integracoes_listar')
      if (r.error && /integracoes_listar|PGRST202/i.test(`${r.error.code} ${r.error.message}`)) return []
      return ((verificar(r) as Array<Record<string, unknown>> | null) ?? []).map((i) => ({
        servico: i.servico as Servico, ativo: !!i.ativo, modo: (i.modo as string) ?? null, limiteMensal: i.limite_mensal == null ? null : Number(i.limite_mensal),
        temChave: !!i.tem_chave, chaveFinal: (i.chave_final as string) ?? null, configuradoEm: (i.configurado_em as string) ?? null, configuradoPor: (i.configurado_por as string) ?? null,
      }))
    },
    async salvarIntegracao(servico, ativo, modo, limite) {
      okOuErro(verificar(await sb.rpc('integracao_salvar', { p_servico: servico, p_ativo: ativo, p_modo: modo ?? null, p_limite: limite ?? null })))
    },
    async salvarChave(servico, chave) {
      const r = okOuErro(verificar(await sb.rpc('integracao_chave_salvar', { p_servico: servico, p_chave: chave })))
      return String(r.chave_final ?? '')
    },
    async conectores() {
      const r = await sb.rpc('conectores_listar')
      if (r.error && /conectores_listar|PGRST202/i.test(`${r.error.code} ${r.error.message}`)) return []
      return ((verificar(r) as Array<Record<string, unknown>> | null) ?? []).map(lerEstadoConector)
    },
    async conectorSalvar(id, config, segredo) { okOuErro(verificar(await sb.rpc('conector_salvar', { p_conector: id, p_config: config, p_segredo: segredo }))) },
    async conectorAtivar(id, ativo) { okOuErro(verificar(await sb.rpc('conector_ativar', { p_conector: id, p_ativo: ativo }))) },
    async conectorRemover(id) { okOuErro(verificar(await sb.rpc('conector_remover', { p_conector: id }))) },
    async conectorEndereco(id) {
      const r = okOuErro(verificar(await sb.rpc('conector_webhook_gerar', { p_conector: id })))
      return `${url}/functions/v1/conectores?w=${String(r.token)}`
    },
    async conectorAcao(acao, id, extra) {
      const { data } = await sb.auth.getSession()
      if (!data.session) throw new SessaoExpirada()
      let r: Response
      try {
        r = await fetch(`${url}/functions/v1/conectores`, { method: 'POST', headers: { apikey: chave, Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ acao, conector: id, ...extra }) })
      } catch { throw new Error('Sem conexão com o servidor. Tente de novo.') }
      const d = (await r.json().catch(() => null)) as { ok?: boolean; mensagem?: string; erro?: string; inseridas?: number; sem_processo?: number; duplicadas?: number } | null
      if (!d) return { ok: false, mensagem: 'O servidor não respondeu.' }
      const resumo = d.inseridas != null ? `${d.inseridas} nova(s), ${d.sem_processo ?? 0} sem processo, ${d.duplicadas ?? 0} repetida(s).` : ''
      return { ok: !!d.ok, mensagem: d.mensagem ?? d.erro ?? (resumo || (d.ok ? 'Feito.' : 'Não deu certo.')) }
    },
    async removerChave(servico) { okOuErro(verificar(await sb.rpc('integracao_chave_remover', { p_servico: servico }))) },
    async agentes(): Promise<Agente[]> {
      const r = await sb.rpc('agentes_listar')
      if (r.error && /agentes_listar|PGRST202/i.test(`${r.error.code} ${r.error.message}`)) return []
      return ((verificar(r) as Array<Record<string, unknown>> | null) ?? []).filter((a) => !AGENTES_EM_BREVE.includes(String(a.agente))).map((a) => ({
        agente: a.agente as string, nome: a.nome as string, descricao: a.descricao as string, areas: (a.areas as string[]) ?? null,
        precisa: (a.precisa as string[]) ?? [], usaModelo: !!a.usa_modelo, semCusto: !!a.sem_custo, ativo: !!a.ativo, etapas: (a.etapas as string[]) ?? [],
        modoBasico: a.modo_basico === undefined ? !!a.sem_custo : !!a.modo_basico, ordem: Number(a.ordem ?? 0),
        bloqueioBasico: (a.bloqueio_basico as string) ?? null, bloqueioCompleto: (a.bloqueio_completo as string) ?? null,
        parametros: (a.parametros as Record<string, unknown>) ?? {},
        modeloId: (a.modelo_id as string) ?? null, modeloTitulo: (a.modelo_titulo as string) ?? null,
      }))
    },
    async automacoes() {
      const r = await sb.rpc('automacoes_listar')
      if (faltaNoBanco(r.error)) return null
      const d = verificar(r) as Record<string, unknown> | null
      return d ? lerGaleria(d) : null
    },
    async simularAutomacao(modelo, parametros) {
      const r = await sb.rpc('automacao_simular', { p_modelo: modelo, p_parametros: parametros })
      if (faltaNoBanco(r.error)) throw new Error('Esta função ainda não foi ativada no servidor.')
      return lerSimulacao(okOuErro(verificar(r)))
    },
    async salvarAutomacao(modelo, ativo, parametros, confirmo) {
      const r = await sb.rpc('automacao_salvar', { p_modelo: modelo, p_ativo: ativo, p_parametros: parametros, p_confirmo: confirmo === true })
      if (faltaNoBanco(r.error)) throw new Error('Esta função ainda não foi ativada no servidor.')
      okOuErro(verificar(r))
    },
    async rodarAutomacoes(agora) {
      const r = await sb.rpc('automacoes_rodar', { p_agora: agora === true })
      if (r.error) return 0
      return Number((r.data as Record<string, unknown> | null)?.criou ?? 0)
    },
    async agentesPorEtapa() {
      const r = await sb.rpc('hiadv_agentes_por_etapa')
      if (r.error) return null
      return (r.data as number | null) ?? null
    },
    async chatbotRoteiro() {
      const r = await sb.rpc('hiadv_chatbot_roteiro')
      if (r.error && /PGRST202|does not exist/i.test(`${r.error.code} ${r.error.message}`)) return null
      return (verificar(r) as Roteiro | null) ?? null
    },
    async salvarChatbot(roteiro) {
      const { ativo: _ativo, ...sem } = roteiro as Roteiro & { ativo?: boolean }
      void _ativo
      okOuErro(verificar(await sb.rpc('hiadv_chatbot_salvar', { p_roteiro: sem })))
    },
    async chatbotAtivar(ativo) { okOuErro(verificar(await sb.rpc('hiadv_chatbot_ativar', { p_ativo: ativo }))) },
    async mensagensEtapa() {
      const r = await sb.rpc('hiadv_mensagens_etapa')
      if (r.error && /PGRST202|does not exist/i.test(`${r.error.code} ${r.error.message}`)) return []
      return ((verificar(r) as Array<{ etapa: string; texto: string }> | null) ?? [])
    },
    async salvarMensagemEtapa(etapa, texto) {
      okOuErro(verificar(await sb.rpc('hiadv_mensagem_etapa_salvar', { p_etapa: etapa, p_texto: texto })))
    },
    async configurarAgente(agente, ativo, etapas, modeloId, parametros) {
      okOuErro(verificar(await sb.rpc('agente_configurar', { p_agente: agente, p_ativo: ativo, p_etapas: etapas, p_modelo: modeloId, p_parametros: parametros ?? {} })))
    },
    async atencao() {
      const r = await sb.rpc('atencao_listar')
      if (r.error && /function .*does not exist|Could not find the function/i.test(r.error.message)) return []
      return ordenarAtencao(((verificar(r) as Record<string, unknown>[] | null) ?? []).map(lerItemAtencao))
    },
    async criarPreparo(evento, id) {
      const r = okOuErro(verificar(await sb.rpc('preparo_criar', { p_evento: evento, p_id: id }))) as Record<string, unknown>
      return { ja: r.ja === true, prazo: String(r.prazo ?? '') }
    },
    async regrasAtencao() {
      const [r, pi] = await Promise.all([sb.rpc('regras_obter'), sb.rpc('hiadv_prazo_interno_dias')])
      const base = r.error ? { ...REGRAS_PADRAO } : lerRegras(r.data as Record<string, unknown> | null)
      // hiadv60: dias úteis do prazo interno; sem a função no banco, fica o padrão (2).
      return { ...base, prazoInternoDias: lerDiasInterno(pi.error ? null : pi.data) }
    },
    async salvarRegrasAtencao(x) {
      const r = verificar(await sb.rpc('regras_salvar', { p: { parado_dias: x.paradoDias, preparo_dias: x.preparoDias, fatal_alerta_dias: x.fatalAlertaDias, parado_ignorar: x.paradoIgnorar, rodizio: x.rodizio } }))
      const pi = await sb.rpc('hiadv_prazo_interno_dias_salvar', { p_dias: x.prazoInternoDias })
      if (faltaNoBanco(pi.error)) {
        if (x.prazoInternoDias !== REGRAS_PADRAO.prazoInternoDias) throw new Error('O servidor ainda não guarda o prazo interno. As outras regras foram salvas; avise o suporte do HiAdv.')
        return { ...lerRegras(r as Record<string, unknown> | null), prazoInternoDias: REGRAS_PADRAO.prazoInternoDias }
      }
      const salvo = okOuErro(verificar(pi)) as Record<string, unknown>
      return { ...lerRegras(r as Record<string, unknown> | null), prazoInternoDias: lerDiasInterno(salvo.dias) }
    },
    async duplicados() {
      const r = await sb.rpc('duplicidades_listar')
      if (r.error && /function .*does not exist|Could not find the function/i.test(r.error.message)) return []
      const lado = (x: Record<string, unknown>) => ({ id: String(x.id), nome: String(x.nome ?? ''), telefone: (x.telefone as string) ?? null, cpf: (x.cpf as string) ?? null, codigo: (x.codigo as string) ?? null, desde: (x.criado_em as string) ?? null })
      return ((verificar(r) as Array<{ a: Record<string, unknown>; b: Record<string, unknown>; motivos?: unknown[] }> | null) ?? []).map((p) => ({ a: lado(p.a), b: lado(p.b), motivos: (p.motivos ?? []).map(String) }))
    },
    async ignorarDuplicado(a, b) { okOuErro(verificar(await sb.rpc('duplicidade_ignorar', { p_a: a, p_b: b }))) },
    async cargaEquipe() {
      const r = await sb.rpc('carga_equipe')
      if (r.error) return []
      return ((r.data as Record<string, unknown>[] | null) ?? []).map((x) => ({ email: String(x.email), nome: String(x.nome ?? x.email), tarefas: Number(x.tarefas ?? 0), casos: Number(x.casos ?? 0), total: Number(x.total ?? 0) }))
    },
    async publicacoes(dias, soPublicacoes) {
      const d = verificar(await sb.rpc('hiadv_publicacoes', { p_dias: dias, p_so_publicacoes: soPublicacoes })) as Record<string, unknown>[] | null
      return (d ?? []).map((x) => ({
        id: Number(x.id), quando: String(x.data_hora), publicacao: x.publicacao === true, titulo: String(x.titulo ?? ''), texto: (x.texto as string) ?? null,
        processoId: String(x.processo_id), numeroCnj: (x.numero_cnj as string) ?? null, clienteId: (x.cliente_id as string) ?? null, cliente: (x.cliente as string) ?? null,
        tarefa: x.tarefa_id ? { id: String(x.tarefa_id), prazo: (x.tarefa_prazo as string) ?? null, feita: x.tarefa_status !== 'aberta' } : null,
      }))
    },
    async decisoesPublicacoes(dias) {
      const d = verificar(await sb.rpc('hiadv_publicacoes_decisoes', { p_dias: dias })) as Record<string, unknown>[] | null
      return (d ?? []).map((x) => ({ id: Number(x.id), decisao: x.decisao as Decisao, motivo: (x.motivo as string) ?? null, porEmail: String(x.decidido_por ?? ''), porNome: String(x.decidido_por_nome ?? x.decidido_por ?? ''), em: String(x.decidido_em) }))
    },
    async decidirPublicacao(id, decisao, motivo) {
      okOuErro(verificar(await sb.rpc('hiadv_publicacao_decidir', { p_id: id, p_decisao: decisao, p_motivo: motivo ?? null })))
    },
    async oabs() {
      const d = (verificar(await sb.rpc('hiadv_oabs')) ?? {}) as { oabs?: string[]; da_equipe?: { nome: string; oab: string }[] }
      return { oabs: d.oabs ?? [], daEquipe: d.da_equipe ?? [] }
    },
    async salvarOabs(oabs) {
      const r = okOuErro(verificar(await sb.rpc('hiadv_oabs_salvar', { p_oabs: oabs })))
      return (r.oabs as string[]) ?? []
    },
    async chamados() { return ((verificar(await sb.rpc('hiadv_chamados_lista')) as Record<string, unknown>[] | null) ?? []).map(lerChamado) },
    async abrirChamado(assunto, categoria, texto) { okOuErro(verificar(await sb.rpc('hiadv_chamado_abrir', { p_assunto: assunto, p_categoria: categoria, p_texto: texto }))) },
    async responderChamado(id, texto) { okOuErro(verificar(await sb.rpc('hiadv_chamado_responder', { p_id: id, p_texto: texto }))) },
    async resolverChamado(id) { okOuErro(verificar(await sb.rpc('hiadv_chamado_resolver', { p_id: id }))) },
    async implantacao(escritorioId) {
      const r = (verificar(await sb.rpc('hiadv_implantacao_ver', { p_escritorio: escritorioId ?? null })) ?? {}) as { feitos?: Implantacao['feitos']; agenda?: Record<string, unknown> | null }
      const a = r.agenda
      return { feitos: r.feitos ?? {}, agenda: a ? { inicio: (a.inicio as string) ?? null, fundador: (a.fundador as string) ?? null, obs: (a.obs as string) ?? null, concluidaEm: (a.concluida_em as string) ?? null } : null }
    },
    async marcarImplantacao(item, feito, escritorioId) { okOuErro(verificar(await sb.rpc('hiadv_implantacao_marcar', { p_item: item, p_feito: feito, p_escritorio: escritorioId ?? null }))) },
    async agendarImplantacao(escritorioId, inicio, fundador, obs, concluida) { okOuErro(verificar(await sb.rpc('hiadv_implantacao_agendar', { p_escritorio: escritorioId, p_inicio: inicio, p_fundador: fundador, p_obs: obs, p_concluida: concluida }))) },
    async dadosCobranca() {
      const d = verificar(await sb.rpc('hiadv_cobranca_dados_ver')) as Record<string, string> | null
      return d ? { nome: d.nome ?? '', documento: d.documento ?? '', email: d.email ?? '', telefone: d.telefone ?? '', cep: d.cep ?? '', numero: d.numero ?? '' } : null
    },
    async contratar(plano, d, dia) {
      const r = okOuErro(verificar(await sb.rpc('hiadv_contratar', { p_plano: plano, p_nome: d.nome, p_documento: d.documento, p_email: d.email, p_telefone: d.telefone, p_cep: d.cep, p_numero: d.numero, p_vencimento: dia })))
      return { cobranca: String(r.cobranca), vencimento: String(r.vencimento), valor: Number(r.valor) }
    },
    async minhasCobrancas() { return ((verificar(await sb.rpc('hiadv_minhas_cobrancas')) as Record<string, unknown>[] | null) ?? []).map(lerCobranca) },
    async emitirCobranca(id) { const r = await funcaoCobranca({ acao: 'emitir', cobranca: id }); if (!r.ok) throw new Error(r.erro ?? 'Não foi possível emitir o boleto.') },
    async centralCobrancas() {
      return ((verificar(await sb.rpc('hiadv_central_cobrancas')) as { cobranca: Record<string, unknown>; escritorio_nome: string }[] | null) ?? []).map((x) => ({ ...lerCobranca(x.cobranca), escritorioNome: String(x.escritorio_nome ?? '') }))
    },
    async criarCobranca(esc, descricao, valor, vencimento, referencia) { okOuErro(verificar(await sb.rpc('hiadv_cobranca_criar', { p_escritorio: esc, p_descricao: descricao, p_valor: valor, p_vencimento: vencimento, p_referencia: referencia }))) },
    async cancelarCobranca(id) { okOuErro(verificar(await sb.rpc('hiadv_cobranca_cancelar', { p_id: id }))) },
    async cobrancaConfig() {
      const r = (verificar(await sb.rpc('hiadv_cobranca_config')) ?? {}) as Record<string, unknown>
      return { ambiente: (r.ambiente as 'sandbox' | 'producao') ?? null, temChave: r.tem_chave === true, temWebhook: r.tem_webhook === true }
    },
    async salvarCobrancaConfig(c, amb, wh) { okOuErro(verificar(await sb.rpc('hiadv_cobranca_chave_salvar', { p_chave: c, p_ambiente: amb, p_webhook: wh }))) },
    async centralPosVenda() {
      return ((verificar(await sb.rpc('hiadv_central_posvenda')) as Record<string, unknown>[] | null) ?? []).map((e) => ({
        id: String(e.id), nome: String(e.nome ?? ''), plano: (e.plano as string) ?? null, situacao: (e.situacao as string) ?? null, testeAte: (e.teste_ate as string) ?? null, pagoAte: (e.pago_ate as string) ?? null,
        implantacaoFeitos: Number(e.implantacao_feitos ?? 0), implantacaoInicio: (e.implantacao_inicio as string) ?? null, implantacaoConcluida: (e.implantacao_concluida as string) ?? null,
        chamadosAbertos: Number(e.chamados_abertos ?? 0), chamadosAtrasados: Number(e.chamados_atrasados ?? 0),
        cobrancaAberta: e.cobranca_aberta ? lerCobranca(e.cobranca_aberta as Record<string, unknown>) : null, temDadosCobranca: e.tem_dados_cobranca === true, ultimoAcesso: (e.ultimo_acesso as string) ?? null,
      }))
    },
    async feriadosLocais() {
      const d = verificar(await sb.rpc('hiadv_feriados_locais')) as { id: string; dia: string; nome: string }[] | null
      return (d ?? []).map((x) => ({ id: String(x.id), dia: String(x.dia), nome: String(x.nome) }))
    },
    async salvarFeriadoLocal(dia, nome) { okOuErro(verificar(await sb.rpc('hiadv_feriado_local_salvar', { p_dia: dia, p_nome: nome }))) },
    async removerFeriadoLocal(id) { okOuErro(verificar(await sb.rpc('hiadv_feriado_local_remover', { p_id: id }))) },
    async calcularPrazo(p) {
      const r = okOuErro(verificar(await sb.rpc('hiadv_prazo', { p_inicio: p.inicio, p_dias: p.dias, p_contagem: p.contagem, p_justica: p.justica, p_disponibilizacao: p.disponibilizacao })))
      return { publicacao: String(r.publicacao), fim: String(r.fim), coberturaAte: (r.cobertura_ate as string) ?? null, pulados: (r.pulados as { dia: string; nome: string }[]) ?? [] }
    },
    async finLista(de, ate) {
      const d = verificar(await sb.rpc('hiadv_fin_lista', { p_de: de, p_ate: ate })) as Record<string, unknown>[] | null
      return (d ?? []).map((x) => ({
        id: String(x.id), sentido: x.sentido as 'entrada' | 'saida', etiqueta: String(x.etiqueta ?? ''), titulo: String(x.titulo ?? ''), descricao: (x.descricao as string) ?? null,
        valor: Number(x.valor), vencimento: String(x.vencimento), pagoEm: (x.pago_em as string) ?? null, clienteId: (x.cliente_id as string) ?? null,
        cliente: (x.cliente as string) ?? null, telefone: (x.telefone as string) ?? null, honorarioId: (x.honorario_id as string) ?? null,
      }))
    },
    async finLancar(l) {
      okOuErro(verificar(await sb.rpc('hiadv_fin_lancar', { p: { sentido: l.sentido, titulo: l.titulo.trim(), valor: lerValor(l.valor), vencimento: l.vencimento, etiqueta: l.etiqueta.trim() || null, cliente: l.cliente, pago: l.pago } })))
    },
    async finBaixar(id, pagoEm) {
      okOuErro(verificar(await sb.rpc('hiadv_fin_baixar', { p_id: id, p_pago_em: pagoEm })))
    },
    async finCobrancas(de, ate) {
      const r = await sb.rpc('hiadv_fin_cobrancas', { p_de: de, p_ate: ate })
      // Banco ainda sem o hiadv50: o Financeiro segue sem o botão do boleto.
      if (r.error && /hiadv_fin_cobrancas|PGRST202/i.test(`${r.error.code} ${r.error.message}`)) return { ligado: false, ambiente: null, itens: [] }
      const d = (verificar(r) ?? {}) as { ligado?: boolean; ambiente?: string | null; itens?: Record<string, unknown>[] }
      const amb = (v: unknown) => (v === 'producao' ? 'producao' : 'sandbox') as CobrancaParcela['ambiente']
      return {
        ligado: d.ligado === true, ambiente: d.ambiente === 'producao' || d.ambiente === 'sandbox' ? d.ambiente : null,
        itens: (d.itens ?? []).map((c) => ({
          id: String(c.id), lancamentoId: String(c.lancamento), ambiente: amb(c.ambiente), status: c.status as SituacaoCobranca, valor: Number(c.valor), vencimento: String(c.vencimento),
          linkFatura: (c.link_fatura as string) ?? null, linhaDigitavel: (c.linha_digitavel as string) ?? null, pixCopia: (c.pix_copia as string) ?? null, erro: (c.erro as string) ?? null,
        })),
      }
    },
    async finAsaasCobrar(lancamentoId) { return respostaAcao(await funcaoConectores({ acao: 'asaas_cobrar', lancamento: lancamentoId, confirmo: true })) },
    async finAsaasCancelar(cobrancaId) { return respostaAcao(await funcaoConectores({ acao: 'asaas_cancelar', cobranca: cobrancaId, confirmo: true })) },
    async finCategorias() {
      const r = await sb.rpc('hiadv_fin_categorias')
      // Banco ainda sem o hiadv70: o formulário segue com a etiqueta livre.
      if (r.error && /hiadv_fin_categorias|PGRST202/i.test(`${r.error.code} ${r.error.message}`)) return null
      const d = (verificar(r) ?? []) as Record<string, unknown>[]
      return d.map((c) => ({ id: String(c.id), nome: String(c.nome), sentido: c.sentido as SentidoFin, grupo: c.grupo as GrupoDre, ativo: c.ativo !== false }))
    },
    async finCategoriaSalvar(c) {
      okOuErro(verificar(await sb.rpc('hiadv_fin_categoria_salvar', { p: { id: c.id ?? null, nome: c.nome.trim(), sentido: c.sentido ?? null, grupo: c.grupo ?? null, ativo: c.ativo ?? null } })))
    },
    async finDre(de, ate) {
      const d = (verificar(await sb.rpc('hiadv_fin_dre', { p_de: de, p_ate: ate })) ?? []) as Record<string, unknown>[]
      return d.map((x) => ({ mes: String(x.mes), sentido: x.sentido as SentidoFin, categoria: String(x.categoria), grupo: x.grupo as GrupoDre, total: Number(x.total), qtd: Number(x.qtd) }))
    },
    async finFechamentos(de, ate) {
      const r = await sb.rpc('hiadv_fin_fechamentos', { p_de: de, p_ate: ate })
      if (r.error && /hiadv_fin_fechamentos|PGRST202/i.test(`${r.error.code} ${r.error.message}`)) return []
      const d = (verificar(r) ?? []) as Record<string, unknown>[]
      return d.map((f) => ({ mes: String(f.mes), fechadoPor: String(f.fechado_por ?? ''), fechadoEm: String(f.fechado_em ?? ''), recebido: Number(f.recebido), pago: Number(f.pago), pendentes: Number(f.pendentes) }))
    },
    async finFecharPrevia(mes) {
      const d = (verificar(await sb.rpc('hiadv_fin_fechar_previa', { p_mes: `${mes}-01` })) ?? {}) as Record<string, unknown>
      return { recebido: Number(d.recebido ?? 0), pago: Number(d.pago ?? 0), pendentes: Number(d.pendentes ?? 0), fechado: d.fechado === true, pode: d.pode === true }
    },
    async finFechar(mes) { okOuErro(verificar(await sb.rpc('hiadv_fin_fechar', { p_mes: `${mes}-01` }))) },
    async finReabrir(mes, motivo) { okOuErro(verificar(await sb.rpc('hiadv_fin_reabrir', { p_mes: `${mes}-01`, p_motivo: motivo.trim() }))) },
    async finExportar(de, ate) {
      const d = (verificar(await sb.rpc('hiadv_fin_exportar', { p_de: de, p_ate: ate })) ?? []) as Record<string, unknown>[]
      return d.map((x) => ({
        data: String(x.data), vencimento: String(x.vencimento ?? ''), sentido: x.sentido as SentidoFin, categoria: String(x.categoria ?? ''), grupo: x.grupo as GrupoDre,
        descricao: String(x.descricao ?? ''), cliente: (x.cliente as string) ?? null, documento: (x.documento as string) ?? null, valor: Number(x.valor), forma: String(x.forma ?? ''), nota: (x.nota as string) ?? null,
      }))
    },
    async finNotas(de, ate) {
      const r = await sb.rpc('hiadv_fin_notas', { p_de: de, p_ate: ate })
      if (r.error && /hiadv_fin_notas|PGRST202/i.test(`${r.error.code} ${r.error.message}`)) return SEM_NOTAS
      const d = (verificar(r) ?? {}) as { ligado?: boolean; servico?: string | null; descricao?: string | null; iss?: string | null; ambiente?: string | null; itens?: Record<string, unknown>[] }
      return {
        ligado: d.ligado === true, servico: d.servico ?? null, descricao: d.descricao ?? null, iss: d.iss ?? null,
        ambiente: d.ambiente === 'producao' || d.ambiente === 'sandbox' ? d.ambiente : null,
        itens: (d.itens ?? []).map((n) => ({
          id: String(n.id), lancamentoId: String(n.lancamento), ambiente: n.ambiente === 'producao' ? 'producao' as const : 'sandbox' as const, status: n.status as SituacaoNota,
          valor: Number(n.valor), descricao: String(n.descricao ?? ''), numero: (n.numero as string) ?? null, linkPdf: (n.link_pdf as string) ?? null, linkXml: (n.link_xml as string) ?? null, erro: (n.erro as string) ?? null,
        })),
      }
    },
    async finAsaasNota(lancamentoId, descricao) { return respostaAcao(await funcaoConectores({ acao: 'asaas_nota', lancamento: lancamentoId, descricao, confirmo: true })) },
    async finAsaasNotaCancelar(notaId) { return respostaAcao(await funcaoConectores({ acao: 'asaas_nota_cancelar', nota: notaId, confirmo: true })) },
    async honorarioCriar(h) {
      okOuErro(verificar(await sb.rpc('hiadv_honorario_criar', { p: {
        cliente: h.cliente, caso: h.caso, tipo: h.tipo, descricao: h.descricao.trim() || null,
        valor_fixo: h.tipo === 'exito' ? null : lerValor(h.valorFixo), parcelas: h.tipo === 'exito' ? null : Number(h.parcelas),
        primeiro_vencimento: h.tipo === 'exito' ? null : h.primeiroVencimento, percentual_exito: h.tipo === 'fixo' ? null : lerValor(h.percentualExito),
      } })))
    },
    async honorarioExito(id, valorRecebido) {
      const r = okOuErro(verificar(await sb.rpc('hiadv_honorario_exito', { p_honorario: id, p_valor_recebido: valorRecebido })))
      return Number(r.valor)
    },
    async honorariosCliente(clienteId) {
      const d = (verificar(await sb.rpc('hiadv_honorarios_cliente', { p_cliente: clienteId })) ?? []) as Record<string, unknown>[]
      return d.map((h) => ({
        id: String(h.id), tipo: h.tipo as 'fixo' | 'exito' | 'misto', descricao: (h.descricao as string) ?? null, valorFixo: h.valor_fixo == null ? null : Number(h.valor_fixo),
        parcelas: h.parcelas == null ? null : Number(h.parcelas), percentualExito: h.percentual_exito == null ? null : Number(h.percentual_exito),
        status: h.status as 'ativo' | 'encerrado', criadoEm: String(h.criado_em), recebido: Number(h.recebido), aReceber: Number(h.a_receber), atrasado: Number(h.atrasado),
      }))
    },
    async documentoDados(clienteId, casoId) {
      return verificar(await sb.rpc('hiadv_documento_dados', { p_cliente: clienteId, p_caso: casoId })) as DadosDocumento
    },
    async salvarDadosCliente(clienteId, dados) {
      okOuErro(verificar(await sb.rpc('hiadv_cliente_dados_salvar', { p_cliente: clienteId, p: dados })))
    },
    async arquivoBiblioteca(caminho) {
      const r = await sb.storage.from('biblioteca').download(caminho)
      if (r.error || !r.data) throw new Error('Não foi possível baixar o modelo.')
      return r.data.arrayBuffer()
    },
    async relatorio(dias) {
      return verificar(await sb.rpc('hiadv_relatorio', { p_dias: dias })) as Relatorio
    },
    async ativarArea(area, ativa) {
      okOuErro(verificar(await sb.rpc('area_ativar', { p_area: area, p_ativa: ativa })))
    },
    async criarCliente(c) {
      const { codigo, ...resto } = c
      const r = okOuErro(verificar(await sb.rpc('hiadv_cliente_criar', { p: resto })))
      // hiadv28: código da pasta em campo próprio (sem o SQL aplicado, o cadastro segue sem o código).
      if (codigo?.trim() && r.ja !== true) {
        const k = await sb.rpc('hiadv_cliente_codigo', { p_id: String(r.id), p_codigo: codigo.trim() })
        if (k.error && !faltaNoBanco(k.error)) throw new Error(k.error.message)
      }
      return { id: String(r.id), ja: r.ja === true }
    },
    async criarCaso(c) {
      const r = okOuErro(verificar(await sb.rpc('hiadv_caso_criar', {
        p_cliente: c.cliente, p_area: c.area, p_produto: c.produto, p_relato: c.relato.trim() || null, p_responsavel: c.responsavel,
      })))
      return String(r.id)
    },
    async importarClientes(itens, simular) {
      const r = okOuErro(verificar(await sb.rpc('hiadv_clientes_importar', { p_itens: itens, p_simular: simular })))
      return {
        simulado: r.simulado === true, novos: Number(r.novos ?? 0), existentes: Number(r.existentes ?? 0), erros: Number(r.erros ?? 0),
        linhas: ((r.linhas as Record<string, unknown>[]) ?? []).map((l) => ({ linha: Number(l.linha), nome: String(l.nome ?? ''), resultado: l.resultado as 'novo' | 'ja' | 'erro', motivo: (l.motivo as string) ?? null })),
      }
    },
    async migracaoImportar(tipo, itens, simular) {
      const r0 = await sb.rpc('hiadv_migracao_importar', { p_tipo: tipo, p_itens: itens, p_simular: simular })
      // sem o hiadv71, clientes seguem pela importação antiga; casos e prazos precisam dele
      if (faltaNoBanco(r0.error)) {
        if (tipo !== 'clientes') throw new Error('A importação de casos e prazos ainda não foi ativada no servidor.')
        const comErro = itens.filter((i) => i.erro)
        const limpos = itens.filter((i) => !i.erro)
        const r = limpos.length ? await this.importarClientes(limpos.map((i) => ({ nome: i.nome ?? '', cpf: i.cpf, telefone: i.telefone, email: i.email, codigo: i.codigo })), simular) : { simulado: simular, novos: 0, existentes: 0, erros: 0, linhas: [] }
        const linhas = [...r.linhas.map((l) => ({ ...l, linha: Number(limpos[l.linha - 1]?.linha ?? l.linha) })), ...comErro.map((i) => ({ linha: Number(i.linha), nome: i.nome ?? '', resultado: 'erro' as const, motivo: i.erro }))].sort((a, b) => a.linha - b.linha)
        return { simulado: simular, novos: r.novos, existentes: r.existentes, erros: r.erros + comErro.length, linhas, lote: null }
      }
      const r = okOuErro(verificar(r0))
      return {
        simulado: r.simulado === true, novos: Number(r.novos ?? 0), existentes: Number(r.existentes ?? 0), erros: Number(r.erros ?? 0), lote: (r.lote as string) ?? null,
        linhas: ((r.linhas as Record<string, unknown>[]) ?? []).map((l) => ({ linha: Number(l.linha), nome: String(l.nome ?? ''), resultado: l.resultado as 'novo' | 'ja' | 'erro', motivo: (l.motivo as string) ?? null })),
      }
    },
    async migracaoLotes() {
      const r = await sb.rpc('hiadv_migracao_lotes')
      if (faltaNoBanco(r.error)) return null
      return ((verificar(r) as Record<string, unknown>[] | null) ?? []).map((l) => ({
        id: String(l.id), tipo: l.tipo as LoteMigracao['tipo'], quem: String(l.quem ?? ''), criadoEm: String(l.criado_em), criados: Number(l.criados ?? 0),
        desfeitoEm: (l.desfeito_em as string) ?? null, podeDesfazer: l.pode_desfazer === true,
      }))
    },
    async migracaoDesfazer(lote) {
      okOuErro(verificar(await sb.rpc('hiadv_migracao_desfazer', { p_lote: lote })))
    },
    async leads() {
      const [r, rd] = await Promise.all([sb.rpc('hiadv_leads'), sb.rpc('hiadv_leads_distribuicao')])
      const d = (verificar(r) ?? []) as Record<string, unknown>[]
      // Sem o hiadv68 no banco, a linha do motivo só não aparece.
      const motivos = new Map(((rd.error ? [] : rd.data) as Array<{ id: string; distribuicao: string | null }> | null ?? []).map((m) => [String(m.id), m.distribuicao]))
      return d.map((x): Lead => ({
        id: String(x.id), nome: String(x.nome), telefone: (x.telefone as string) ?? null, origem: (x.origem as string) ?? null, area: (x.area as string) ?? null,
        assunto: (x.assunto as string) ?? null, etapa: x.etapa as Lead['etapa'], motivoPerda: (x.motivo_perda as string) ?? null, responsavel: (x.responsavel as string) ?? null,
        proximoContato: (x.proximo_contato as string) ?? null, clienteId: (x.cliente_id as string) ?? null, criadoEm: String(x.criado_em),
        distribuicao: motivos.get(String(x.id)) ?? null,
      }))
    },
    async distribuicao() {
      const r = await sb.rpc('distribuicao_obter')
      if (r.error && /PGRST202|does not exist|Could not find the function/i.test(`${r.error.code} ${r.error.message}`)) return null
      return lerDistribuicao(okOuErro(verificar(r)))
    },
    async salvarDistribuicao(x) {
      return lerDistribuicao(okOuErro(verificar(await sb.rpc('distribuicao_salvar', { p: paraSalvar(x) }))))
    },
    async funilIndicadores(dias) {
      const r = okOuErro(verificar(await sb.rpc('hiadv_funil_indicadores', { p_dias: dias }))) as Record<string, unknown>
      const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))
      const g = (r.geral ?? {}) as Record<string, unknown>
      return {
        dias: Number(r.dias), desde: (r.desde as string) ?? null,
        etapas: ((r.etapas as Record<string, unknown>[]) ?? []).map((e) => ({ etapa: e.etapa as IndicadoresFunil['etapas'][number]['etapa'], passaram: Number(e.passaram), avancaram: Number(e.avancaram), perderam: Number(e.perderam), aqui: Number(e.aqui), medianaDias: num(e.mediana_dias) })),
        geral: { entraram: Number(g.entraram ?? 0), contratou: Number(g.contratou ?? 0), perdido: Number(g.perdido ?? 0), medianaDiasCliente: num(g.mediana_dias_cliente) },
      }
    },
    async leadMensagens(id) {
      const r = await sb.rpc('hiadv_lead_mensagens', { p_lead: id })
      if (r.error && /PGRST202|does not exist/i.test(`${r.error.code} ${r.error.message}`)) return []
      return ((verificar(r) as Array<Record<string, unknown>> | null) ?? []).map((m) => ({ id: String(m.id), tipo: String(m.tipo ?? 'texto'), texto: (m.texto as string) ?? null, enviadaEm: String(m.enviada_em), direcao: m.direcao === 'saida' ? 'saida' as const : 'entrada' as const, autor: (m.autor as string) ?? null }))
    },
    async minutas(casoId) {
      const d = (verificar(await sb.rpc('hiadv_minutas', casoId ? { p_caso: casoId } : {})) ?? []) as Record<string, unknown>[]
      return d.map(lerMinuta)
    },
    async redatoraGerar(casoId) {
      const d = await funcaoConectores({ acao: 'redatora_gerar', caso: casoId }) as { ok?: boolean; erro?: string }
      if (!d.ok) throw new Error(d.erro ?? 'A Redatora não conseguiu gerar a peça.')
    },
    async minutaSalvar(id, texto) { okOuErro(verificar(await sb.rpc('hiadv_minuta_salvar', { p_id: id, p_texto: texto }))) },
    async minutaAprovar(id) { okOuErro(verificar(await sb.rpc('hiadv_minuta_aprovar', { p_id: id }))) },
    async minutaDescartar(id) { okOuErro(verificar(await sb.rpc('hiadv_minuta_descartar', { p_id: id }))) },
    async minutaProtocoloResumo(id) {
      const d = okOuErro(verificar(await sb.rpc('hiadv_minuta_protocolo', { p_id: id, p_confirmar: false }))) as Record<string, any>
      return { titulo: d.titulo, cliente: d.cliente ?? null, processo: d.processo ?? null, destino: d.destino ?? '', sistema: d.sistema ?? null }
    },
    async minutaProtocoloEnviar(id) {
      const d = await funcaoConectores({ acao: 'protocolo_enviar', minuta: id, confirmo: true }) as { ok?: boolean; erro?: string; numero?: string | null; mensagem?: string }
      if (d.erro && !d.mensagem) throw new Error(d.erro)
      return { ok: !!d.ok, numero: d.numero ?? null, mensagem: d.mensagem ?? d.erro ?? '' }
    },
    async minutaProtocoloManual(id, numero) { okOuErro(verificar(await sb.rpc('hiadv_minuta_protocolo_manual', { p_id: id, p_numero: numero }))) },
    async whatsappResponder(leadId, texto) {
      const { data } = await sb.auth.getSession()
      if (!data.session) throw new SessaoExpirada()
      let r: Response
      try {
        r = await fetch(`${url}/functions/v1/conectores`, { method: 'POST', headers: { apikey: chave, Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ acao: 'whatsapp_responder', lead: leadId, texto }) })
      } catch { throw new Error('Sem conexão com o servidor. Tente de novo.') }
      const d = (await r.json().catch(() => null)) as { ok?: boolean; erro?: string } | null
      if (!d?.ok) throw new Error(d?.erro ?? 'Não foi possível enviar.')
    },
    async importarLeads(linhas) {
      const r = okOuErro(verificar(await sb.rpc('hiadv_leads_importar', { p_linhas: linhas }))) as Record<string, unknown>
      return { importados: Number(r.importados ?? 0), duplicados: Number(r.duplicados ?? 0), erros: (r.erros as { linha: number; erro: string }[]) ?? [] }
    },
    async salvarLead(id, l) {
      const r = okOuErro(verificar(await sb.rpc('hiadv_lead_salvar', { p_id: id, p: {
        nome: l.nome.trim(), telefone: l.telefone, origem: l.origem, area: l.area || null, assunto: l.assunto, responsavel: l.responsavel || null, proximo_contato: l.proximoContato || null,
      } })))
      return String(r.id)
    },
    async etapaLead(id, etapa, motivo) {
      okOuErro(verificar(await sb.rpc('hiadv_lead_etapa', { p_id: id, p_etapa: etapa, p_motivo: motivo ?? null })))
    },
    async converterLead(id, area, produto) {
      const r = okOuErro(verificar(await sb.rpc('hiadv_lead_converter', { p_id: id, p_area: area, p_produto: produto })))
      return { cliente: String(r.cliente), caso: (r.caso as string) ?? null }
    },
    async horasCliente(clienteId) {
      const d = (verificar(await sb.rpc('hiadv_horas_cliente', { p_cliente: clienteId })) ?? []) as Record<string, unknown>[]
      return d.map((x): RegistroHoras => ({ id: String(x.id), email: String(x.email), nome: (x.nome as string) ?? null, descricao: (x.descricao as string) ?? null,
        dia: String(x.dia), minutos: Number(x.minutos), minha: x.minha === true }))
    },
    async lancarHoras(h) {
      okOuErro(verificar(await sb.rpc('hiadv_horas_lancar', { p: { cliente: h.cliente, caso: h.caso, descricao: h.descricao, dia: h.dia, minutos: h.minutos } })))
    },
    async editarHoras(id, h) {
      okOuErro(verificar(await sb.rpc('hiadv_horas_editar', { p_id: id, p: { descricao: h.descricao, dia: h.dia, minutos: h.minutos } })))
    },
    async removerHoras(id) {
      okOuErro(verificar(await sb.rpc('hiadv_horas_remover', { p_id: id })))
    },
    async portalGerar(clienteId) {
      const r = okOuErro(verificar(await sb.rpc('hiadv_portal_gerar', { p_cliente: clienteId })))
      return { token: String(r.token), expiraEm: String(r.expira_em) }
    },
    async portalSituacao(clienteId) {
      const r = (verificar(await sb.rpc('hiadv_portal_situacao', { p_cliente: clienteId })) ?? {}) as Record<string, unknown>
      return { ativo: r.ativo === true, expiraEm: (r.expira_em as string) ?? null, acessos: Number(r.acessos ?? 0), ultimoAcesso: (r.ultimo_acesso as string) ?? null }
    },
    async portalRevogar(clienteId) {
      okOuErro(verificar(await sb.rpc('hiadv_portal_revogar', { p_cliente: clienteId })))
    },
    async portal(token) {
      const r = (verificar(await sb.rpc('hiadv_portal', { p_token: token })) ?? {}) as Record<string, unknown>
      if (r.ok !== true) return null
      const e = (r.escritorio ?? {}) as Record<string, unknown>
      return {
        escritorio: { nome: String(e.nome ?? ''), whatsapp: (e.whatsapp as string) ?? null }, cliente: String(r.cliente ?? ''), expiraEm: String(r.expira_em ?? ''),
        casos: ((r.casos as Record<string, unknown>[]) ?? []).map((c) => ({ area: String(c.area), fase: String(c.fase), desde: (c.desde as string) ?? null, concluido: c.concluido === true })),
        compromissos: ((r.compromissos as Record<string, unknown>[]) ?? []).map((c) => ({ tipo: String(c.tipo), quando: String(c.quando), local: (c.local as string) ?? null })),
      } satisfies Portal
    },
    async contatoEscritorio() {
      const r = (verificar(await sb.rpc('hiadv_escritorio_contato')) ?? {}) as Record<string, unknown>
      return { nome: String(r.nome ?? ''), cidade: (r.cidade as string) ?? null, whatsapp: (r.whatsapp as string) ?? null }
    },
    async salvarContatoEscritorio(cidade, whatsapp) {
      okOuErro(verificar(await sb.rpc('hiadv_escritorio_contato_salvar', { p_cidade: cidade, p_whatsapp: whatsapp })))
    },
    async agendaLinkGerar() {
      const r = okOuErro(verificar(await sb.rpc('hiadv_agenda_link_gerar')))
      return `${url}/functions/v1/agenda?t=${String(r.token)}`
    },
    async agendaLinkExiste() {
      return verificar(await sb.rpc('hiadv_agenda_link_existe')) === true
    },
    async vagas() {
      const d = (verificar(await sb.rpc('rh_vaga_lista')) ?? []) as Record<string, unknown>[]
      return d.map((x): Vaga => ({ ...lerDadosVaga(x), id: String(x.id), slug: String(x.slug), escritorioSlug: (x.escritorio_slug as string) ?? null,
        status: x.status as Vaga['status'], total: Number(x.total ?? 0), novos: Number(x.novos ?? 0), criadoEm: String(x.criado_em) }))
    },
    async vagaSalvar(v) {
      const r = okOuErro(verificar(await sb.rpc('rh_vaga_salvar', { p: { id: v.id ?? null, funcao: v.funcao, titulo: v.titulo, regime: v.regime, modalidade: v.modalidade,
        jornada: v.jornada, cidade: v.cidade, salario: v.salario ?? '', salario_obs: v.salarioObs, mostrar_salario: v.mostrarSalario, beneficios: v.beneficios,
        atividades: v.atividades, requisitos: v.requisitos, diferenciais: v.diferenciais, perguntas: v.perguntas, quantidade: v.quantidade, inscricoes_ate: v.inscricoesAte ?? '' } })))
      return String((r as { id: string }).id)
    },
    async vagaStatus(id, status) { okOuErro(verificar(await sb.rpc('rh_vaga_status', { p_id: id, p_status: status }))) },
    async candidaturas(vaga) {
      const d = (verificar(await sb.rpc('rh_candidaturas_da_vaga', { p_vaga: vaga })) ?? []) as Record<string, unknown>[]
      return d.map((x): Candidatura => ({ id: String(x.id), nome: String(x.nome), email: String(x.email), whatsapp: String(x.whatsapp), cidade: (x.cidade as string) ?? null,
        uf: (x.uf as string) ?? null, linkedin: (x.linkedin as string) ?? null, curriculoPath: (x.curriculo_path as string) ?? null,
        respostas: (x.respostas as Record<string, string>) ?? {}, bancoTalentos: x.banco_talentos === true, etapa: x.etapa as Candidatura['etapa'],
        nota: x.nota === null || x.nota === undefined ? null : Number(x.nota), obs: (x.obs as string) ?? null, criadoEm: String(x.criado_em),
        entrevista: lerEntrevista(x.entrevista), proposta: lerProposta(x.proposta), resposta: (x.resposta as Candidatura['resposta']) ?? null, token: (x.token as string) ?? null }))
    },
    async candidaturaAtualizar(id, m) { okOuErro(verificar(await sb.rpc('rh_candidatura_atualizar', { p_id: id, p_etapa: m.etapa ?? null, p_nota: m.nota ?? null, p_obs: m.obs ?? null }))) },
    async candidaturaApagar(id) { okOuErro(verificar(await sb.rpc('rh_candidatura_apagar', { p_id: id }))) },
    async curriculoLink(path) {
      const r = await sb.storage.from('curriculos').createSignedUrl(path, 300)
      if (r.error || !r.data) throw new Error('Não foi possível abrir o currículo.')
      return r.data.signedUrl
    },
    async entrevistaSalvar(id, e) { okOuErro(verificar(await sb.rpc('rh_entrevista_salvar', { p_id: id, p: e }))) },
    async propostaSalvar(id, p) {
      okOuErro(verificar(await sb.rpc('rh_proposta_salvar', { p_id: id, p: { cargo: p.cargo, regime: p.regime, salario: p.salario, bonus: p.bonus, jornada: p.jornada, local: p.local,
        beneficios: p.beneficios, inicio: p.inicio, responder_ate: p.responderAte, mensagem: p.mensagem } })))
    },
    async respostaVer(token) {
      const x = verificar(await sb.rpc('rh_resposta_ver', { p_token: token })) as Record<string, unknown> | null
      if (!x) return null
      return { nome: String(x.nome), escritorio: String(x.escritorio), vaga: String(x.vaga), entrevista: lerEntrevista(x.entrevista), proposta: lerProposta(x.proposta),
        resposta: (x.resposta as RespostaPublica['resposta']) ?? null, etapa: x.etapa as RespostaPublica['etapa'] }
    },
    async respostaEnviar(token, tipo, msg) { okOuErro(verificar(await sb.rpc('rh_resposta_enviar', { p_token: token, p_tipo: tipo, p_msg: msg }))) },
    async vagaPublica(escritorio, vaga) {
      const x = verificar(await sb.rpc('rh_vaga_publica', { p_escritorio: escritorio, p_vaga: vaga })) as Record<string, unknown> | null
      if (!x) return null
      return { ...lerDadosVaga(x), id: String(x.id), escritorio: String(x.escritorio), cidadeEscritorio: (x.cidade_escritorio as string) ?? null, aberta: x.aberta === true }
    },
    async candidaturaEnviar(vaga, f, curriculo) {
      let path: string | null = null
      if (curriculo) {
        path = `${vaga}/${crypto.randomUUID()}.pdf`
        const up = await sb.storage.from('curriculos').upload(path, curriculo, { contentType: 'application/pdf', upsert: false })
        if (up.error) throw new Error('Não foi possível enviar o currículo. Tente de novo.')
      }
      okOuErro(verificar(await sb.rpc('rh_candidatura_enviar', { p: { vaga, nome: f.nome, email: f.email, whatsapp: f.whatsapp, cidade: f.cidade, uf: f.uf,
        linkedin: f.linkedin, respostas: f.respostas, consentimento: f.consentimento, banco_talentos: f.bancoTalentos, curriculo_path: path } })))
    },
    async adesaoVagas() {
      return Number(verificar(await sb.rpc('hiadv_adesao_vagas')) ?? 0)
    },
    async adesaoEnviar(p) {
      const r = okOuErro(verificar(await sb.rpc('hiadv_adesao_enviar', { p: {
        nome: p.nome, email: p.email, whatsapp: p.whatsapp, oab: p.oab, escritorio: p.escritorio, cidade: p.cidade, uf: p.uf,
        plano: p.plano, recomendado: p.recomendado, respostas: p.respostas, ref: p.ref, consentimento: p.consentimento,
      } })))
      return { lista: r.lista === true }
    },
    async indicacaoCodigo() {
      return String(okOuErro(verificar(await sb.rpc('hiadv_indicacao_link'))).codigo)
    },
    async indicacoes() {
      const d = (verificar(await sb.rpc('hiadv_indicacoes')) ?? []) as Record<string, unknown>[]
      return d.map((x): Indicacao => ({ id: String(x.id), primeiroNome: String(x.primeiro_nome ?? ''), plano: x.plano as Indicacao['plano'], status: x.status as Indicacao['status'],
        cortesia: x.cortesia as Indicacao['cortesia'], criadoEm: String(x.criado_em), quem: (x.quem as string) ?? null, minha: x.minha === true }))
    },
    async adesoes() {
      const d = (verificar(await sb.rpc('hiadv_adesoes')) ?? []) as Record<string, unknown>[]
      return d.map((x): Adesao => ({
        id: String(x.id), nome: String(x.nome), email: String(x.email), whatsapp: String(x.whatsapp), oab: (x.oab as string) ?? null, escritorio: (x.escritorio as string) ?? null,
        cidade: (x.cidade as string) ?? null, uf: (x.uf as string) ?? null, plano: x.plano as Adesao['plano'], recomendado: (x.recomendado as Adesao['recomendado']) ?? null,
        respostas: (x.respostas as Adesao['respostas']) ?? {}, indicadorEmail: (x.indicador_email as string) ?? null, indicadorEscritorio: (x.indicador_escritorio as string) ?? null,
        status: x.status as Adesao['status'], fundador: x.fundador === true, cortesia: x.cortesia as Adesao['cortesia'], obs: (x.obs as string) ?? null, criadoEm: String(x.criado_em),
      }))
    },
    async adesaoAtualizar(id, status, extra) {
      okOuErro(verificar(await sb.rpc('hiadv_adesao_atualizar', { p_id: id, p_status: status, p_fundador: extra?.fundador ?? null, p_cortesia: extra?.cortesia ?? null, p_obs: extra?.obs ?? null })))
    },
    async adesaoPlano(id, plano) {
      okOuErro(verificar(await sb.rpc('hiadv_adesao_plano', { p_id: id, p_plano: plano })))
    },
    async meusRecursos() {
      const r = await sb.rpc('hiadv_meus_recursos')
      if (r.error && /hiadv_meus_recursos|PGRST202/i.test(`${r.error.code} ${r.error.message}`)) return null
      const d = verificar(r) as Record<string, unknown> | null
      if (!d || typeof d !== 'object' || Array.isArray(d) || !d.plano) return null
      return { plano: d.plano as PlanoId, situacao: (d.situacao as Situacao) ?? null, testeAte: (d.teste_ate as string) ?? null, pagoAte: (d.pago_ate as string) ?? null, recursos: (d.recursos as string[]) ?? [] }
    },
    // Controladoria de acessos (docs/sql/hiadv26-acessos.sql). Sem o SQL aplicado, devolve null e o app usa o acesso de antes.
    async minhasPermissoes() {
      const r = await sb.rpc('hiadv_minhas_permissoes')
      if (r.error && /hiadv_minhas_permissoes|PGRST202|does not exist/i.test(`${r.error.code} ${r.error.message}`)) return null
      const d = verificar(r) as { ativo?: boolean; permissoes?: Matriz | null } | null
      if (!d || d.permissoes == null) return null
      return { ativo: d.ativo !== false, permissoes: d.permissoes }
    },
    async acessosEquipe(escritorioId) {
      const d = (verificar(await sb.rpc('hiadv_acessos_equipe', { p_escritorio: escritorioId ?? null })) ?? []) as Record<string, unknown>[]
      return d.map((x) => ({
        email: String(x.email), nome: String(x.nome ?? x.email), papel: (PAPEIS.includes(x.papel as Papel) ? x.papel : 'colaborador') as Papel,
        fundador: !!x.fundador, ativo: x.ativo !== false, preset: ((x.preset as PresetId) ?? 'personalizado'),
        permissoes: (x.permissoes as Matriz) ?? {}, ultimoAcesso: (x.ultimo_acesso as string) ?? null,
      }))
    },
    async acessoConvidar(c, escritorioId) {
      okOuErro(verificar(await sb.rpc('hiadv_acesso_convidar', { p_email: c.email.trim().toLowerCase(), p_nome: c.nome.trim(), p_papel: c.papel, p_preset: c.preset, p_permissoes: c.permissoes, p_escritorio: escritorioId ?? null })))
    },
    async acessoSalvar(email, a, escritorioId) {
      okOuErro(verificar(await sb.rpc('hiadv_acesso_salvar', { p_email: email, p_papel: a.papel, p_preset: a.preset, p_permissoes: a.permissoes, p_escritorio: escritorioId ?? null })))
    },
    async acessoAtivo(email, ativo, escritorioId) {
      okOuErro(verificar(await sb.rpc('hiadv_acesso_ativo', { p_email: email, p_ativo: ativo, p_escritorio: escritorioId ?? null })))
    },
    async acessoExclusaoPrevia(email, escritorioId) {
      const r = await sb.rpc('hiadv_acesso_exclusao_previa', { p_email: email, p_escritorio: escritorioId ?? null })
      if (faltaNoBanco(r.error)) return null
      const d = verificar(r) as { tarefas?: number } | null
      return { tarefas: Number(d?.tarefas ?? 0) }
    },
    async acessoExcluir(email, passarPara, escritorioId) {
      const r = await sb.rpc('hiadv_acesso_excluir', { p_email: email, p_passar_para: passarPara, p_escritorio: escritorioId ?? null })
      if (faltaNoBanco(r.error)) throw new Error('A exclusão de pessoas ainda não foi ligada no servidor (script hiadv85).')
      const d = okOuErro(verificar(r)) as { tarefas?: number }
      return { tarefas: Number(d?.tarefas ?? 0) }
    },
    async meuHorario() {
      const r = await sb.rpc('hiadv_meu_horario')
      if (r.error && /hiadv_meu_horario|PGRST202|does not exist/i.test(`${r.error.code} ${r.error.message}`)) return null
      const d = verificar(r) as { sujeito?: boolean; expediente?: Record<string, unknown> | null } | null
      if (!d) return null
      return { sujeito: !!d.sujeito, expediente: d.expediente ? lerExpediente(d.expediente) : null }
    },
    async apiPublicaVer() {
      const [c, r] = await Promise.all([sb.rpc('api_chaves_listar'), sb.rpc('api_registro_listar')])
      if (faltaNoBanco(c.error)) return null
      return { endereco: enderecoApi(url), chaves: lerChaves(verificar(c)), chamadas: r.error ? [] : lerChamadas(r.data) }
    },
    async apiChaveCriar(nome, escopos, validadeDias) {
      const d = okOuErro(verificar(await sb.rpc('api_chave_criar', { p_nome: nome.trim(), p_escopos: escopos, p_validade_dias: validadeDias })))
      return String(d.chave)
    },
    async apiChaveRevogar(id) { okOuErro(verificar(await sb.rpc('api_chave_revogar', { p_id: id }))) },
    async expedienteVer(escritorioId) {
      const d = verificar(await sb.rpc('hiadv_expediente_ver', { p_escritorio: escritorioId ?? null })) as { expediente?: Record<string, unknown>; livres?: string[] } | null
      return { expediente: d?.expediente ? lerExpediente(d.expediente) : { ...EXPEDIENTE_PADRAO }, livres: d?.livres ?? [] }
    },
    async expedienteSalvar(e, escritorioId) {
      okOuErro(verificar(await sb.rpc('hiadv_expediente_salvar', { p_ligado: e.ligado, p_dias: e.dias, p_inicio: e.inicio, p_fim: e.fim, p_escritorio: escritorioId ?? null })))
    },
    async acessoLivreHorario(email, livre, escritorioId) {
      okOuErro(verificar(await sb.rpc('hiadv_acesso_livre_horario', { p_email: email, p_livre: livre, p_escritorio: escritorioId ?? null })))
    },
    async parceiros() {
      return ((rpc84(await sb.rpc('hiadv_parceiros_lista')) ?? []) as Record<string, unknown>[]).map(lerParceiro)
    },
    async parceiroSalvar(p) {
      const r = okOuErro(rpc84(await sb.rpc('hiadv_parceiro_salvar', { p: { id: p.id ?? null, nome: p.nome.trim(), email: p.email.trim() || null, oab: p.oab.trim() || null,
        telefone: p.telefone.replace(/\D/g, '') || null, areas: p.areas, percentual_padrao: lerPercentual(p.percentualPadrao), observacao: p.observacao.trim() || null } })))
      return String(r.id)
    },
    async parceiroAtivar(id, ativo) {
      okOuErro(rpc84(await sb.rpc('hiadv_parceiro_ativar', { p_id: id, p_ativo: ativo })))
    },
    async casoParceiros(casoId) {
      const r = await sb.rpc('hiadv_caso_parceiros', { p_caso: casoId })
      if (faltaNoBanco(r.error)) return []
      return ((verificar(r) ?? []) as Record<string, unknown>[]).map(lerCompartilhamento)
    },
    async casoCompartilhar(n) {
      const r = okOuErro(rpc84(await sb.rpc('hiadv_caso_compartilhar', { p: { caso: n.caso, parceiro: n.parceiro, percentual: lerPercentual(n.percentual),
        ve_documentos: n.veDocumentos, ve_financeiro: n.veFinanceiro, expira_em: n.expiraEm || null } })))
      return { temLogin: !!r.tem_login }
    },
    async casoTirarAcesso(id, desfazer = false) {
      okOuErro(rpc84(await sb.rpc('hiadv_caso_tirar_acesso', { p_id: id, p_desfazer: desfazer })))
    },
    async parceiroEstado() {
      const r = await sb.rpc('hiadv_parceiro_estado')
      if (faltaNoBanco(r.error)) return null
      const d = (verificar(r) ?? {}) as Record<string, unknown>
      if (!d.parceiro) return { parceiro: false }
      return { parceiro: true, versao: Number(d.versao ?? 1), escritorio: (d.escritorio as string) ?? null, aceitoEm: (d.aceito_em as string) ?? null, casos: Number(d.casos ?? 0) }
    },
    async parceiroAceitar() {
      okOuErro(rpc84(await sb.rpc('hiadv_parceiro_aceitar')))
    },
    async parceiroAcessos(parceiroId) {
      const r = await sb.rpc('hiadv_parceiro_acessos', { p_parceiro: parceiroId })
      if (faltaNoBanco(r.error)) return []
      const l = (verificar(r) as Array<Record<string, unknown>> | null) ?? []
      return l.map((x) => ({ em: String(x.em ?? ''), acao: String(x.acao ?? ''), caso: (x.caso as string) ?? null, ip: (x.ip as string) ?? null, navegador: (x.navegador as string) ?? null }))
        .sort((a, b) => b.em.localeCompare(a.em))
    },
    async parceiroRegistrar(casoId, acao, detalhe) {
      const r = await sb.rpc('hiadv_parceiro_registrar', { p_caso: casoId, p_acao: acao, p_detalhe: detalhe ?? null })
      if (!faltaNoBanco(r.error)) verificar(r)
    },
    async casoComentar(casoId, texto) {
      okOuErro(rpc84(await sb.rpc('hiadv_caso_comentar', { p_caso: casoId, p_texto: texto })))
    },
    async parceiroMinhaParte(casoId) {
      const r = await sb.rpc('hiadv_parceiro_minha_parte', { p_caso: casoId })
      if (faltaNoBanco(r.error)) return null
      const d = verificar(r) as Record<string, unknown> | null
      return d ? { percentual: nOuNull(d.percentual), recebido: Number(d.recebido ?? 0), aReceber: Number(d.a_receber ?? 0), repassado: Number(d.repassado ?? 0) } : null
    },
    async parceriasRateio(de, ate) {
      const r = await sb.rpc('hiadv_parcerias_rateio', { p_de: de, p_ate: ate })
      if (faltaNoBanco(r.error)) return null
      return ((verificar(r) ?? []) as Record<string, unknown>[]).map(lerRateio)
    },
    async parceriaRepasse(x) {
      okOuErro(rpc84(await sb.rpc('hiadv_parceria_repasse', { p: { parceiro: x.parceiro, valor: lerValor(x.valor), data: x.data, descricao: x.descricao.trim() || null } })))
    },
    async centralEscritorios() {
      const d = (verificar(await sb.rpc('hiadv_central_escritorios')) ?? []) as Record<string, any>[]
      return d.map((e) => ({
        id: e.id, nome: e.nome, cidade: e.cidade ?? null, ativo: !!e.ativo, oabsMaster: e.oabs_master ?? [],
        plano: e.plano ?? null, situacao: e.situacao ?? null, fundador: !!e.fundador, testeAte: e.teste_ate ?? null, pagoAte: e.pago_ate ?? null, obs: e.obs ?? null,
        limites: { masters: e.limites?.masters ?? null, colaboradores: e.limites?.colaboradores ?? null, oabs: e.limites?.oabs ?? null, iaMensal: e.limites?.ia_mensal ?? null, processos: e.limites?.processos ?? null },
        uso: { masters: Number(e.uso?.masters ?? 0), colaboradores: Number(e.uso?.colaboradores ?? 0), oabs: Number(e.uso?.oabs ?? 0), iaMes: Number(e.uso?.ia_mes ?? 0), processos: Number(e.uso?.processos ?? 0), minutasMes: Number(e.uso?.minutas_mes ?? 0) },
        ajustes: Number(e.ajustes ?? 0),
        preco: e.preco == null ? null : Number(e.preco), saude: e.saude == null ? null : Number(e.saude),
        ultimoAcesso: e.ultimo_acesso ?? null, masterNome: e.master_nome ?? null, casos: Number(e.casos ?? 0),
      }))
    },
    async centralEscritorio(id) {
      const d = verificar(await sb.rpc('hiadv_central_escritorio', { p_id: id })) as Record<string, any>
      return {
        ajustes: (d.ajustes ?? []).map((a: any) => ({ recurso: a.recurso, valor: a.valor, validoAte: a.valido_ate ?? null })),
        recursos: (d.recursos ?? []).map((a: any) => ({ recurso: a.recurso, noPlano: !!a.no_plano, liberado: !!a.liberado })),
        pessoas: (d.pessoas ?? []).map((p: any) => ({ email: p.email, nome: p.nome, papel: p.papel, bloqueios: (p.bloqueios ?? []).map((b: any) => ({ recurso: b.recurso, validoAte: b.valido_ate ?? null })) })),
        historico: (d.historico ?? []).map((h: any) => ({ quando: h.quando, quem: h.quem, acao: h.acao })),
      }
    },
    async centralAssinatura(id, f) {
      okOuErro(verificar(await sb.rpc('hiadv_central_assinatura', { p_id: id, p: {
        plano: f.plano, situacao: f.situacao, fundador: f.fundador, teste_ate: f.testeAte || null, pago_ate: f.pagoAte || null, obs: f.obs,
        masters: f.masters || null, colaboradores: f.colaboradores || null, oabs: f.oabs || null, ia_mensal: f.iaMensal || null } })))
    },
    async centralAjuste(id, recurso, valor, validoAte) {
      okOuErro(verificar(await sb.rpc('hiadv_central_ajuste', { p_id: id, p_recurso: recurso, p_valor: valor, p_valido_ate: validoAte })))
    },
    async pessoaAjuste(id, email, recurso, bloquear, validoAte) {
      okOuErro(verificar(await sb.rpc('hiadv_pessoa_ajuste', { p_id: id, p_email: email, p_recurso: recurso, p_bloquear: bloquear, p_valido_ate: validoAte })))
    },
    async iaGerar(p) {
      const { data } = await sb.auth.getSession()
      if (!data.session) throw new SessaoExpirada()
      let r: Response
      try {
        r = await fetch(`${url}/functions/v1/ia`, { method: 'POST', headers: { apikey: chave, Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(p) })
      } catch { throw new Error('Sem conexão com o servidor. Tente de novo.') }
      const d = (await r.json().catch(() => null)) as { ok?: boolean; texto?: string; erro?: string } | null
      if (!d?.ok) throw new Error(d?.erro ?? 'A IA não conseguiu responder agora.')
      return String(d.texto ?? '')
    },
    async iaTriagem(p) {
      const { data } = await sb.auth.getSession()
      if (!data.session) throw new SessaoExpirada()
      let r: Response
      try {
        r = await fetch(`${url}/functions/v1/ia`, { method: 'POST', headers: { apikey: chave, Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...p, formato: 'blocos' }) })
      } catch { throw new Error('Sem conexão com o servidor. Tente de novo.') }
      const d = (await r.json().catch(() => null)) as { ok?: boolean; triagem?: unknown; erro?: string } | null
      if (!d?.ok) throw new Error(d?.erro ?? 'A IA não conseguiu responder agora.')
      // função ia ainda sem o formato em blocos: devolve texto, e a tela avisa
      if (d.triagem === undefined) throw new Error('A IA do servidor ainda não tem o resumo em blocos. Use "Resumo em texto".')
      return d.triagem
    },
    async iaLaudo(p) {
      const { data } = await sb.auth.getSession()
      if (!data.session) throw new SessaoExpirada()
      let r: Response
      try {
        r = await fetch(`${url}/functions/v1/ia`, { method: 'POST', headers: { apikey: chave, Authorization: `Bearer ${data.session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...p, acao: 'resumo_documento', formato: 'laudo' }) })
      } catch { throw new Error('Sem conexão com o servidor. Tente de novo.') }
      const d = (await r.json().catch(() => null)) as { ok?: boolean; laudo?: unknown; erro?: string } | null
      if (!d?.ok) throw new Error(d?.erro ?? 'A IA não conseguiu responder agora.')
      if (d.laudo === undefined) throw new Error('A IA do servidor ainda não lê laudos. Preencha a avaliação à mão.')
      return d.laudo
    },
    async exportarTabela(tabela, pagina) {
      const d = verificar(await sb.rpc('hiadv_exportar', { p_tabela: tabela, p_pagina: pagina })) as { linhas?: Record<string, unknown>[]; tamanho?: number } | null
      return { linhas: d?.linhas ?? [], tamanho: Number(d?.tamanho ?? 2000) }
    },
    async iaAvaliar(acao, pedido, util, comoQueria) {
      okOuErro(verificar(await sb.rpc('ia_avaliar', { p_acao: acao, p_pedido: pedido, p_util: util, p_como: comoQueria })))
    },
    async iaAprendizado() {
      const d = verificar(await sb.rpc('ia_aprendizado')) as AprendizadoIA | null
      return d ?? { pendentes: [], orientacoes: [], resumo: { uteis: 0, naoUteis: 0 } }
    },
    async iaOrientacaoSalvar(id, acao, texto, feedbackId) {
      const r = okOuErro(verificar(await sb.rpc('ia_orientacao_salvar', { p_id: id, p_acao: acao, p_texto: texto, p_feedback: feedbackId ?? null })))
      return Number(r.id)
    },
    async iaOrientacaoAtiva(id, ativo) { okOuErro(verificar(await sb.rpc('ia_orientacao_ativa', { p_id: id, p_ativo: ativo }))) },
    async iaFeedbackRecusar(id) { okOuErro(verificar(await sb.rpc('ia_feedback_recusar', { p_id: id }))) },
    async iaUsoMes() {
      const r = await sb.rpc('hiadv_ia_uso_mes')
      if (r.error) return null
      const d = r.data as { usados?: number; limite?: number | null } | null
      return d ? { usados: Number(d.usados ?? 0), limite: d.limite == null ? null : Number(d.limite) } : null
    },
    async configGoogle() {
      const r = await sb.rpc('hiadv_config_google')
      if (r.error) return { cfg: null, driveLigado: false }
      const d = r.data as Record<string, unknown> | null
      const cfg = { clientId: String(d?.client_id ?? ''), apiKey: String(d?.api_key ?? ''), appId: String(d?.app_id ?? '') }
      return { cfg: configCompleta(cfg) ? cfg : null, driveLigado: !!d?.drive_ligado }
    },
    async configGoogleSalvar(cfg) {
      okOuErro(verificar(await sb.rpc('hiadv_config_google_salvar', { p: { client_id: cfg.clientId.trim(), api_key: cfg.apiKey.trim(), app_id: cfg.appId.trim() } })))
    },
    async centralTestes() {
      const r = await sb.rpc('hiadv_central_testes')
      if (faltaNoBanco(r.error)) return null
      const d = verificar(r) as { parados?: Record<string, any>[]; excluidos?: Record<string, any>[] } | null
      return {
        parados: (d?.parados ?? []).map((t) => ({ id: String(t.id), nome: String(t.nome ?? ''), cidade: t.cidade ?? null, situacao: t.situacao === 'suspenso' ? 'suspenso' as const : 'teste' as const,
          testeAte: t.teste_ate ?? null, ultimoUso: t.ultimo_uso ?? null, pessoas: Number(t.pessoas ?? 0), clientes: Number(t.clientes ?? 0) })),
        excluidos: (d?.excluidos ?? []).map((e) => ({ id: String(e.id), nome: String(e.nome ?? ''), cidade: e.cidade ?? null, excluidoEm: String(e.excluido_em), excluidoPor: e.excluido_por ?? null, apagarEm: String(e.apagar_em) })),
      }
    },
    async centralExcluirTeste(id, nomeDigitado) {
      const r = await sb.rpc('hiadv_central_excluir_teste', { p_id: id, p_nome: nomeDigitado })
      if (faltaNoBanco(r.error)) throw new Error('A exclusão de escritórios ainda não foi ligada no servidor (script hiadv85).')
      const d = okOuErro(verificar(r)) as { apagar_em?: string; cobrancas_asaas?: number }
      return { apagarEm: String(d?.apagar_em ?? ''), cobrancasAsaas: Number(d?.cobrancas_asaas ?? 0) }
    },
    async centralRestaurarTeste(id) {
      okOuErro(verificar(await sb.rpc('hiadv_central_restaurar_teste', { p_id: id })))
    },
    async centralCancelarAsaas(id) {
      const r = await sb.functions.invoke('cobranca', { body: { acao: 'cancelar_escritorio', escritorio: id } })
      const d = (r.data ?? null) as { ok?: boolean; canceladas?: number; falhas?: number; erro?: string } | null
      if (r.error && !d) throw new Error('Não foi possível falar com o Asaas agora. Tente de novo pela lista de excluídos.')
      if (d?.erro && !d.canceladas) throw new Error(d.erro)
      return { canceladas: Number(d?.canceladas ?? 0), falhas: Number(d?.falhas ?? 0) }
    },
    async centralNovo(n) {
      const r = okOuErro(verificar(await sb.rpc('hiadv_central_novo', { p: { nome: n.nome, cidade: n.cidade, oab: n.oab, master_nome: n.masterNome, master_email: n.masterEmail, plano: n.plano, fundador: n.fundador } })))
      return String(r.id)
    },
    async centralPainel(mes) {
      const d = verificar(await sb.rpc('hiadv_central_painel', mes ? { p_mes: mes } : {})) as Record<string, any>
      return { inicio: d.inicio, fim: d.fim, recebido: Number(d.recebido ?? 0), previsto: Number(d.previsto ?? 0), emAtraso: Number(d.em_atraso ?? 0),
        dias: (d.dias ?? []).map((x: any) => ({ dia: Number(x.dia), recebido: Number(x.recebido ?? 0), previsto: Number(x.previsto ?? 0) })) }
    },
    async centralPagamento(id, valor, pagoEm, forma) {
      const r = okOuErro(verificar(await sb.rpc('hiadv_central_pagamento', { p_id: id, p_valor: valor, p_pago_em: pagoEm, p_forma: forma })))
      return String(r.proximo_vencimento ?? '')
    },
    async centralPagamentos(id) {
      const d = (verificar(await sb.rpc('hiadv_central_pagamentos', { p_id: id })) ?? []) as Record<string, any>[]
      return d.map((x) => ({ competencia: x.competencia, valor: Number(x.valor), pagoEm: x.pago_em, forma: x.forma ?? '' }))
    },
    async centralMotivo(id, texto) { verificar(await sb.rpc('hiadv_central_motivo', { p_id: id, p_texto: texto })) },
    async falhas() {
      const r = await sb.rpc('falhas_listar')
      if (r.error && /function .*does not exist|Could not find the function/i.test(r.error.message)) return []
      return ((verificar(r) as Record<string, unknown>[] | null) ?? []).map((x): Falha => ({
        id: Number(x.id), casoId: String(x.caso_id), cliente: String(x.cliente ?? 'Cliente'), area: String(x.area ?? ''), etapa: (x.etapa as string) ?? null,
        origem: String(x.origem ?? ''), detalhe: String(x.detalhe ?? ''), em: String(x.em ?? ''),
      }))
    },
    async resolverFalha(id) { okOuErro(verificar(await sb.rpc('falha_resolver', { p_id: id }))) },
    async pacotes() {
      const r = await sb.rpc('pacotes_listar')
      if (r.error && /function .*does not exist|Could not find the function/i.test(r.error.message)) return []
      return ((verificar(r) as Record<string, unknown>[] | null) ?? []).map((x): PacoteBiblioteca => ({
        slug: String(x.slug), nome: String(x.nome), descricao: String(x.descricao ?? ''), areas: (x.areas as string[] | null) ?? [],
        itens: Number(x.itens ?? 0), adicionados: Number(x.adicionados ?? 0), titulos: ((x.titulos as string[] | null) ?? []).map(String),
      }))
    },
    async adicionarPacote(slug) {
      const r = okOuErro(verificar(await sb.rpc('pacote_adicionar', { p_slug: slug }))) as Record<string, unknown>
      return Number(r.adicionados ?? 0)
    },
    async etapasDoEscritorio(): Promise<EtapaEscritorio[]> {
      const lista = await this.etapasLista()
      if (lista) return lista.flatMap((a) => a.etapas.filter((e) => !e.final && !e.oculta).map((e) => ({ area: a.area, areaNome: a.nome, status: e.status })))
      const areas = await this.areas()
      if (!areas.length) return []
      const r = verificar(await sb.from('fluxo_status').select('area, status, ordem, final').in('area', areas.map((a) => a.area)).order('ordem')) ?? []
      return r.filter((e) => !e.final).map((e) => ({ area: e.area as string, areaNome: areas.find((a) => a.area === e.area)?.nome ?? String(e.area), status: e.status as string }))
    },
    async etapasLista(area) {
      const r = await sb.rpc('etapas_lista', area ? { p_area: area } : {})
      if (faltaNoBanco(r.error)) return null
      return lerAreasEtapas(verificar(r))
    },
    async etapaSalvar(e) {
      const r = verificar(await sb.rpc('etapa_salvar', { p: { area: e.area, status: e.status ?? null, nome: e.nome.trim().replace(/\s+/g, ' '), final: e.final, pede_motivo: e.pedeMotivo } })) as { ok?: boolean; status?: string; erro?: string } | null
      if (!r?.ok) throw new Error(r?.erro ?? 'Não foi possível salvar a etapa.')
      return String(r.status)
    },
    async etapasOrdenar(area, ordem) { okOuErro(verificar(await sb.rpc('etapas_ordenar', { p_area: area, p_ordem: ordem }))) },
    async etapaOcultar(area, status, oculta) { okOuErro(verificar(await sb.rpc('etapa_ocultar', { p_area: area, p_status: status, p_oculta: oculta }))) },
    async etapaExcluir(area, status) { okOuErro(verificar(await sb.rpc('etapa_excluir', { p_area: area, p_status: status }))) },
    async cartaoOpcoes(area) {
      const [k, cd] = await Promise.all([
        sb.from('escritorio_cartao').select('itens').eq('area', area).limit(1),
        sb.from('area_campos').select('chave, rotulo, tipo, opcoes, ordem, no_cartao').eq('area', area).eq('ativo', true).order('ordem'),
      ])
      if (faltaNoBanco(k.error) || k.error?.code === '42P01') return null
      const campos = (verificar(cd) ?? []).map((x): CampoDef => ({ chave: x.chave as string, rotulo: x.rotulo as string, tipo: x.tipo as TipoCampo, opcoes: (x.opcoes as string[] | null) ?? null, ordem: Number(x.ordem), noCartao: !!x.no_cartao }))
      const salvos = (verificar(k) ?? [])[0]?.itens as string[] | undefined
      return { salvos: salvos ?? null, campos }
    },
    async cartaoSalvar(area, itens) { verificar(await sb.rpc('cartao_salvar', { p_area: area, p_itens: itens })) },
    // ===== Conversas e Comunidades =====
    async chatLista() {
      const r = (verificar(await sb.rpc('chat_lista')) ?? []) as Record<string, unknown>[]
      return r.map(lerConversa)
    },
    async chatPessoas() {
      const r = (verificar(await sb.rpc('chat_pessoas')) ?? []) as Record<string, unknown>[]
      return r.map((p) => ({ email: String(p.email), nome: String(p.nome || p.email), papel: (p.papel as string) ?? null, vistoEm: (p.visto_em as string) ?? null }))
    },
    async chatMensagens(conversa, antes) {
      const r = (verificar(await sb.rpc('chat_mensagens_de', { p_conversa: conversa, p_antes: antes ?? null })) ?? []) as Record<string, unknown>[]
      return r.map(lerMensagem)
    },
    async chatEnviar(conversa, texto, anexo, respostaA) {
      const r = respostaA
        ? verificar(await sb.rpc('chat_responder', { p_conversa: conversa, p_texto: texto ?? '', p_resposta: respostaA }))
        : verificar(await sb.rpc('chat_enviar', { p_conversa: conversa, p_texto: texto, p_anexo: anexo ?? null }))
      return lerMensagem(r as Record<string, unknown>)
    },
    async chatDireta(email) { return String(verificar(await sb.rpc('chat_direta', { p_email: email }))) },
    async chatGrupo(titulo, emails, id) {
      const r = okOuErro(verificar(await sb.rpc('chat_grupo_salvar', { p_conversa: id ?? null, p_titulo: titulo, p_emails: emails })))
      return String(r.id)
    },
    async grupoInfo(conversa) { return verificar(await sb.rpc('chat_grupo_info', { p_conversa: conversa })) as GrupoInfo },
    async grupoEditar(conversa, titulo, descricao) { okOuErro(verificar(await sb.rpc('chat_grupo_editar', { p_conversa: conversa, p_titulo: titulo, p_descricao: descricao }))) },
    async grupoRegras(conversa, r) { okOuErro(verificar(await sb.rpc('chat_grupo_regras', { p_conversa: conversa, p_so_admins_enviam: r.soAdminsEnviam ?? null, p_so_admins_editam: r.soAdminsEditam ?? null }))) },
    async grupoAdicionar(conversa, emails) { okOuErro(verificar(await sb.rpc('chat_grupo_adicionar', { p_conversa: conversa, p_emails: emails }))) },
    async grupoRemover(conversa, email) { okOuErro(verificar(await sb.rpc('chat_grupo_remover', { p_conversa: conversa, p_email: email }))) },
    async grupoAdmin(conversa, email, admin) { okOuErro(verificar(await sb.rpc('chat_grupo_admin', { p_conversa: conversa, p_email: email, p_admin: admin }))) },
    async grupoSair(conversa) { okOuErro(verificar(await sb.rpc('chat_grupo_sair', { p_conversa: conversa }))) },
    async grupoIcone(conversa, icone, cor) { okOuErro(verificar(await sb.rpc('chat_grupo_icone', { p_conversa: conversa, p_icone: icone, p_cor: cor }))) },
    async chatPreferencia(conversa, p) { okOuErro(verificar(await sb.rpc('chat_preferencia', { p_conversa: conversa, p_fixar: p.fixada ?? null, p_silenciar: p.silenciar ?? null, p_ocultar: p.ocultar ?? null }))) },
    async suporteGerar() { const r = okOuErro(verificar(await sb.rpc('suporte_gerar'))); return Number(r.novas ?? 0) },
    async suporteFila(status) { return (verificar(await sb.rpc('suporte_fila', { p_status: status })) ?? []) as GrupoAtualizacoes[] },
    async suporteSalvar(id, titulo, texto) { okOuErro(verificar(await sb.rpc('suporte_salvar', { p_id: id, p_titulo: titulo, p_texto: texto }))) },
    async suporteDescartar(ids) { const r = okOuErro(verificar(await sb.rpc('suporte_descartar', { p_ids: ids }))); return Number(r.descartadas ?? 0) },
    async suportePublicar(ids) { const r = okOuErro(verificar(await sb.rpc('suporte_publicar', { p_ids: ids }))); return { publicadas: Number(r.publicadas ?? 0), clientes: Number(r.clientes ?? 0) } },
    async suporteNova(clienteId, titulo, texto) { const r = okOuErro(verificar(await sb.rpc('suporte_nova', { p_cliente: clienteId, p_titulo: titulo, p_texto: texto }))); return String(r.id) },
    async suporteConversas() {
      const l = (verificar(await sb.rpc('suporte_conversas')) ?? []) as Record<string, unknown>[]
      return l.map((x) => ({ clienteId: String(x.cliente_id), nome: String(x.nome ?? ''), ultimaEm: String(x.ultima_em), ultima: String(x.ultima ?? ''), naoLidas: Number(x.nao_lidas ?? 0) }))
    },
    async suporteMensagens(clienteId) { return (verificar(await sb.rpc('suporte_mensagens', { p_cliente: clienteId })) ?? []) as MensagemCliente[] },
    async suporteResponder(clienteId, texto) { okOuErro(verificar(await sb.rpc('suporte_responder', { p_cliente: clienteId, p_texto: texto }))) },
    async pedidos(clienteId) { return lerPedidos(verificar(await sb.rpc('hiadv_pendencias', { p_cliente: clienteId }))) },
    async pedidoCriar(clienteId, titulo, detalhe, prazo) { return String(verificar(await sb.rpc('hiadv_pendencia_criar', { p_cliente: clienteId, p_titulo: titulo.trim(), p_detalhe: detalhe?.trim() || null, p_prazo: prazo || null }))) },
    async pedidoConferir(id, ok, motivo) { verificar(await sb.rpc('hiadv_pendencia_conferir', { p_id: id, p_ok: ok, p_motivo: motivo })) },
    async pedidoCancelar(id) { verificar(await sb.rpc('hiadv_pendencia_cancelar', { p_id: id })) },
    async pedidoArquivoLink(caminho) {
      const r = await sb.storage.from('documentos-clientes').createSignedUrl(caminho, 300)
      if (r.error || !r.data) throw new Error('Não foi possível abrir o arquivo.')
      return r.data.signedUrl
    },
    async chatLido(conversa) { verificar(await sb.rpc('chat_lido', { p_conversa: conversa })) },
    async chatReagir(msg, emoji) { verificar(await sb.rpc('chat_reagir', { p_id: msg, p_emoji: emoji })) },
    async chatApagar(msg) { verificar(await sb.rpc('chat_cancelar_envio', { p_id: msg })) },
    async chatSubir(onde, pasta, arquivo, nome, extra) {
      const path = caminhoAnexo(pasta, nome)
      const tipo = arquivo.type || 'application/octet-stream'
      const up = await sb.storage.from(onde).upload(path, arquivo, { contentType: tipo, upsert: false, cacheControl: '31536000' })
      if (up.error) throw new Error(/row-level|not allowed|Unauthorized/i.test(up.error.message) ? 'Sem permissão para enviar arquivos aqui.' : 'Não deu para enviar o arquivo. Confira a internet e tente de novo.')
      return { path, nome, tipo, tamanho: arquivo.size, ...extra }
    },
    async chatUrl(onde, path) {
      const r = await sb.storage.from(onde).createSignedUrl(path, 3600)
      if (r.error || !r.data) throw new Error('Arquivo indisponível.')
      return r.data.signedUrl
    },
    chatAssinar(conversa, aoChegar) {
      const canal = sb.channel(`chat:${conversa}:${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_mensagens', filter: `conversa_id=eq.${conversa}` }, () => aoChegar())
        .subscribe()
      return () => { void sb.removeChannel(canal) }
    },
    async comLista() {
      const [r, ex] = await Promise.all([sb.rpc('comunidade_lista'), sb.rpc('comunidade_extras')])
      if (r.error && /Could not find|does not exist/i.test(r.error.message)) return []
      const base = ((verificar(r) ?? []) as Record<string, unknown>[]).map(lerComunidade)
      // comunidade_extras vem do hiadv25-comunidades.sql; se ainda não foi aplicado, as comunidades aparecem como antes
      const extras = new Map((ex.error ? [] : ((ex.data ?? []) as Record<string, unknown>[])).map((x) => [String(x.id), x]))
      return base.map((c) => {
        const x = extras.get(c.id)
        return x ? { ...c, icone: (x.icone as string) ?? null, cor: (x.cor as string) ?? null, oficial: !!x.oficial, arquivadaEm: (x.arquivada_em as string) ?? null,
          fixadaEm: (x.fixada_em as string) ?? null, silenciadaAte: (x.silenciada_ate as string) ?? null, ocultaEm: (x.oculta_em as string) ?? null,
          podeEditar: !!x.pode_editar, podeRemover: !!x.pode_remover, membros: Number(x.membros ?? 0) } : c
      })
    },
    async comEditar(id, d) { okOuErro(verificar(await sb.rpc('comunidade_editar', { p_id: id, p_nome: d.nome, p_descricao: d.descricao, p_icone: d.icone || null, p_cor: d.cor || null }))) },
    async comPreferencia(id, p) {
      okOuErro(verificar(await sb.rpc('comunidade_preferencia', { p_id: id, p_fixada: p.fixada ?? null, p_silenciar: p.silenciar ?? null, p_ocultar: p.ocultar ?? null })))
    },
    async comArquivar(id, arquivar) { okOuErro(verificar(await sb.rpc('comunidade_arquivar', { p_id: id, p_arquivar: arquivar }))) },
    async comMembros(id) {
      const r = (verificar(await sb.rpc('comunidade_membros', { p_id: id })) ?? []) as Record<string, unknown>[]
      return r.map((x) => ({ nome: String(x.nome ?? ''), escritorio: (x.escritorio as string) ?? null, papel: (x.papel as string) ?? null, email: (x.email as string) ?? null, silenciadoAte: (x.silenciado_ate as string) ?? null }))
    },
    async comMensagens(id, antes) {
      const r = (verificar(await sb.rpc('comunidade_mensagens_de', { p_id: id, p_antes: antes ?? null })) ?? []) as Record<string, unknown>[]
      return r.map(lerMensagem)
    },
    async comEnviar(id, texto, anexo, respostaA) { okOuErro(verificar(await sb.rpc('comunidade_enviar', { p_id: id, p_texto: texto, p_anexo: anexo ?? null, p_resposta: respostaA ?? null }))) },
    async comLido(id) { verificar(await sb.rpc('comunidade_lido', { p_id: id })) },
    async comReagir(msg, emoji) { okOuErro(verificar(await sb.rpc('comunidade_reagir', { p_msg: msg, p_emoji: emoji }))) },
    async comApagar(msg) { okOuErro(verificar(await sb.rpc('comunidade_apagar', { p_msg: msg }))) },
    async comSalvar(f) {
      const r = okOuErro(verificar(await sb.rpc('comunidade_salvar', { p: { id: f.id ?? null, nome: f.nome, descricao: f.descricao, areas: f.areas, so_masters: f.soMasters, quem_posta: f.quemPosta, anexos: f.anexos, audios: f.audios, ativa: f.ativa, intervalo_seg: f.intervaloSeg, links: f.links, aprovacao: f.aprovacao } })))
      return String(r.id)
    },
    async comPessoas(id) {
      const r = (verificar(await sb.rpc('comunidade_pessoas', { p_id: id })) ?? []) as Record<string, unknown>[]
      return r.map((p) => ({ email: String(p.email), nome: String(p.nome), escritorio: (p.escritorio as string) ?? null, silenciadoAte: (p.silenciado_ate as string) ?? null }))
    },
    async chatTranscrever(msg, path) {
      try {
        const r = await sb.functions.invoke('transcrever', { body: { msg, path } })
        const d = r.data as { ok?: boolean; texto?: string; erro?: string; configurada?: boolean } | null
        if (d) return { ok: !!d.ok, texto: d.texto, erro: d.erro, configurada: d.configurada }
        return { ok: false, erro: 'Não deu para transcrever agora.' }
      } catch { return { ok: false, erro: 'Não deu para transcrever agora.' } }
    },
    async chatTranscreverPrevia(audio) {
      try {
        const f = new FormData()
        f.append('previa', '1')
        f.append('arquivo', new File([audio], `audio.${audio.type.includes('mp4') ? 'm4a' : audio.type.includes('ogg') ? 'ogg' : 'webm'}`, { type: audio.type }))
        const r = await sb.functions.invoke('transcrever', { body: f })
        const d = r.data as { ok?: boolean; texto?: string; erro?: string; configurada?: boolean } | null
        return d ? { ok: !!d.ok, texto: d.texto, erro: d.erro, configurada: d.configurada } : { ok: false, erro: 'Não deu para transcrever agora.' }
      } catch { return { ok: false, erro: 'Não deu para transcrever agora.' } }
    },
    async presencaPing() { await sb.rpc('presenca_ping') },
    async reuniaoRecusar(id) { await sb.rpc('reuniao_recusar', { p_reuniao: id }) },
    async chatTranscricaoSalvar(msg, texto) { await sb.rpc('chat_transcricao_salvar', { p_msg: msg, p_texto: texto }) },
    async chatBuscar(termo) {
      const r = await sb.rpc('chat_buscar', { p_termo: termo })
      if (r.error && /function|does not exist/i.test(r.error.message)) return []
      return ((verificar(r) ?? []) as Record<string, unknown>[]).map((x) => ({ id: String(x.id), reuniaoId: (x.reuniao_id as string) ?? null, conversaId: String(x.conversa_id), autor: String(x.autor), texto: (x.texto as string) ?? null,
        transcricao: (x.transcricao as string) ?? null, anexo: lerAnexo(x.anexo), criadoEm: String(x.criado_em), tipo: x.tipo as ResultadoBusca['tipo'], titulo: (x.titulo as string) ?? null }))
    },
    async reuniaoFalaEnviar(reuniao, audio) {
      const f = new FormData()
      f.append('reuniao', reuniao)
      f.append('arquivo', new File([audio], `trecho.${audio.type.includes('mp4') ? 'm4a' : audio.type.includes('ogg') ? 'ogg' : 'webm'}`, { type: audio.type }))
      await sb.functions.invoke('transcrever', { body: f })
    },
    async reuniaoHistorico(conversa) {
      const r = await sb.rpc('reuniao_historico', { p_conversa: conversa })
      if (r.error) return []
      return ((r.data ?? []) as Record<string, unknown>[]).map((x) => ({ id: String(x.id), video: !!x.video, iniciadaPor: String(x.iniciada_por), inicio: String(x.inicio), fim: (x.fim as string) ?? null, participantes: (x.participantes as string[]) ?? [], recusados: (x.recusados as string[]) ?? [], falas: Number(x.falas ?? 0) }) satisfies ReuniaoPassada)
    },
    async reuniaoFalas(reuniao) {
      const r = await sb.rpc('reuniao_falas_de', { p_reuniao: reuniao })
      if (r.error) return []
      return ((r.data ?? []) as Record<string, unknown>[]).map((x) => ({ autor: String(x.autor), texto: String(x.texto), faladoEm: String(x.falado_em) }) satisfies Fala)
    },
    async reuniaoMinhasAtivas() {
      const r = await sb.rpc('reuniao_minhas_ativas')
      if (r.error) return []
      return ((r.data ?? []) as Record<string, unknown>[]).map((x) => ({ id: String(x.id), conversaId: String(x.conversa_id), video: !!x.video, iniciadaPor: String(x.iniciada_por), inicio: String(x.inicio), participantes: (x.participantes as string[]) ?? [] }) satisfies ChamadaAtiva)
    },
    async contatoLista() {
      const r = await sb.rpc('contato_lista')
      if (r.error && /function|does not exist/i.test(r.error.message)) return []
      return ((verificar(r) ?? []) as Record<string, unknown>[]).map((c) => ({ id: String(c.id), tipo: c.tipo === 'equipe' ? 'equipe' : 'externo', email: (c.email as string) ?? null,
        telefone: (c.telefone as string) ?? null, emailContato: (c.email_contato as string) ?? null, nome: String(c.nome), obs: (c.obs as string) ?? null, editadoPor: (c.editado_por as string) ?? null, editadoEm: String(c.editado_em),
        etiquetas: Array.isArray(c.etiquetas) ? (c.etiquetas as Etiqueta[]) : [], arquivadoEm: (c.arquivado_em as string) ?? null, bloqueadoEm: (c.bloqueado_em as string) ?? null }) satisfies Contato)
    },
    async contatoSalvar(f) { return String(okOuErro(verificar(await sb.rpc('contato_salvar', { p: { id: f.id ?? null, tipo: f.tipo, email: f.email ?? null, telefone: f.telefone ?? null, emailContato: f.emailContato ?? null, nome: f.nome, obs: f.obs ?? null } }))).id) },
    async contatoApagar(id) { okOuErro(verificar(await sb.rpc('contato_apagar', { p_id: id }))) },
    async chatArquivar(conversa, arquivar) { okOuErro(rpc29(await sb.rpc('chat_arquivar', { p_conversa: conversa, p_arquivar: arquivar }))) },
    async contatoEtiquetas(ref, etiquetas) { return String(okOuErro(rpc29(await sb.rpc('contato_etiquetas', { p_id: ref.id ?? null, p_email: ref.email ?? null, p_etiquetas: etiquetas }))).id) },
    async contatoNotas(ref) {
      const r = okOuErro(rpc29(await sb.rpc('contato_notas', { p_id: ref.id ?? null, p_email: ref.email ?? null })))
      return {
        notas: ((r.notas as Record<string, unknown>[] | null) ?? []).map((n): NotaContato => ({ id: String(n.id), texto: String(n.texto), autor: String(n.autor), criadoEm: String(n.criado_em) })),
        historico: ((r.historico as Record<string, unknown>[] | null) ?? []).map((h): EventoContato => ({ quando: String(h.quando), quem: (h.quem as string) ?? null, oque: String(h.oque) })),
      }
    },
    async contatoNotaSalvar(ref, texto) { return String(okOuErro(rpc29(await sb.rpc('contato_nota_salvar', { p_id: ref.id ?? null, p_email: ref.email ?? null, p_texto: texto }))).id) },
    async contatoNotaApagar(nota) { okOuErro(rpc29(await sb.rpc('contato_nota_apagar', { p_nota: nota }))) },
    async contatoArquivar(id, arquivar) { okOuErro(rpc29(await sb.rpc('contato_arquivar', { p_id: id, p_arquivar: arquivar }))) },
    async contatoBloquear(id, bloquear) { okOuErro(rpc29(await sb.rpc('contato_bloquear', { p_id: id, p_bloquear: bloquear }))) },
    async comPedirEntrada(id) { okOuErro(verificar(await sb.rpc('comunidade_pedir_entrada', { p_id: id }))) },
    async comPedidos(id) {
      const r = (verificar(await sb.rpc('comunidade_pedidos', { p_id: id })) ?? []) as Record<string, unknown>[]
      return r.map((x) => ({ escritorioId: String(x.escritorio_id), escritorio: String(x.escritorio ?? 'Escritório'), status: x.status as PedidoEntrada['status'], pedidoPor: (x.pedido_por as string) ?? null, pedidoEm: String(x.pedido_em) }))
    },
    async comDecidirEntrada(id, esc, aprovar) { okOuErro(verificar(await sb.rpc('comunidade_decidir_entrada', { p_id: id, p_escritorio: esc, p_aprovar: aprovar }))) },
    async comSilenciar(id, email, horas) { okOuErro(verificar(await sb.rpc('comunidade_silenciar', { p_id: id, p_email: email, p_horas: horas }))) },
    async reuniaoAtiva(conversa) {
      const r = verificar(await sb.rpc('reuniao_ativa', { p_conversa: conversa })) as Record<string, unknown> | null
      return r ? { id: String(r.id), video: !!r.video, iniciadaPor: String(r.iniciada_por), participantes: (r.participantes as string[]) ?? [] } : null
    },
    async reuniaoIniciar(conversa, video) { return String(okOuErro(verificar(await sb.rpc('reuniao_iniciar', { p_conversa: conversa, p_video: video }))).id) },
    async reuniaoEncerrar(id) { okOuErro(verificar(await sb.rpc('reuniao_encerrar', { p_reuniao: id }))) },
    async reuniaoIce() {
      try {
        const r = await sb.functions.invoke('chamada-ice', { body: {} })
        const lista = (r.data as { iceServers?: RTCIceServer[] } | null)?.iceServers
        return lista?.length ? lista : ICE
      } catch { return ICE }
    },
    reuniaoCanal(id) {
      let ch: ReturnType<typeof sb.channel> | null = null
      let aoSinal: (s: Sinal) => void = () => {}
      let aoPres: (v: Presenca[]) => void = () => {}
      let meuId = ''
      return {
        aoSinal(fn) { aoSinal = fn },
        aoPresenca(fn) { aoPres = fn },
        async entrar(eu) {
          meuId = eu.id
          try { await sb.realtime.setAuth() } catch { /* usa o token atual */ }
          ch = sb.channel(`reuniao:${id}`, { config: { private: true, broadcast: { self: false }, presence: { key: eu.id } } })
          ch.on('broadcast', { event: 'sinal' }, (m) => { const s = m.payload as Sinal; if (s.para === meuId) aoSinal(s) })
          ch.on('presence', { event: 'sync' }, () => {
            const st = ch!.presenceState() as Record<string, Presenca[]>
            aoPres(Object.values(st).flat().filter((p) => p.id && p.id !== meuId))
          })
          await new Promise<void>((ok, falha) => {
            ch!.subscribe(async (estado) => {
              if (estado === 'SUBSCRIBED') { await ch!.track(eu); ok() }
              else if (estado === 'CHANNEL_ERROR' || estado === 'TIMED_OUT') falha(new Error('A conexão da chamada falhou. Confira a internet e tente de novo.'))
            })
          })
        },
        enviar(s) { void ch?.send({ type: 'broadcast', event: 'sinal', payload: s }) },
        sair() { if (ch) { void ch.untrack(); void sb.removeChannel(ch); ch = null } },
      }
    },
  }
}
