import type { CategoriaChamado, Chamado, Cobranca, ConfigCobranca, DadosCobranca, Implantacao, PosVendaEscritorio } from './posvenda'
import type { AprendizadoIA } from './iaAprendizado'
import type { Anexo, Comunidade, ComunidadeForm, Conversa, Mensagem, ChamadaAtiva, Contato, Fala, ReuniaoPassada, ContatoForm, PedidoEntrada, ResultadoBusca, PessoaComunidade, PessoaEquipe, GrupoInfo, DadosComunidade, PreferenciaComunidade, MembroComunidade, Etiqueta, NotaContato, EventoContato } from './conversas'
import type { CanalChamada } from './chamada'
import type { ItemDia } from './seuDia'
import type { AreaEtapas, EdicaoEtapa, Quadro } from './quadro'
import type { Ficha, NovaExigencia } from './ficha'
import type { CampoDef } from './campos'
import type { CargaPessoa, Falha, ItemAtencao, ParDuplicado, RegrasAtencao } from './atencao'
import type { EdicaoTarefa, EdicaoTipoTarefa, NovaTarefa, Pessoa, Tarefa, TipoTarefa, VinculoTarefa } from './tarefas'
import type { EdicaoSequencia, Sequencia, TarefaPrevista } from './sequencias'
import type { Mencao, NovaMencao } from './mencoes'
import type { ClienteFicha, ClienteResumo, EdicaoCliente } from './clientes'
import type { Compromisso, NovoCompromisso } from './agenda'
import type { FiltroAuditoria, ItemLixeira, PaginaAuditoria, TipoLixeira } from './lixeira'
import type { Relatorio } from './relatorios'
import type { DadosCliente, DadosDocumento } from './modelos'
import type { CobrancasFin, Honorario, Lancamento, NovoHonorario, NovoLancamento } from './financeiro'
import type { CategoriaFin, FechamentoMes, LinhaContador, LinhaDre, NotasFin, PreviaFechamento, SentidoFin, GrupoDre } from './financeiroContabil'
import type { ProcessoCompleto } from './processos'
import type { ProcessoCarteira } from './carteira'
import type { Conclusao, Impugnacao, ItemPreparo, Justica, LinhaPerito, PerguntaLaudo, PericiaFicha, Perito, RascunhoPerito, TarefaPericia } from './pericias'
import type { TarefaFatal } from './fatais'
import type { Decisao, DecisaoPublicacao, Oabs, PedidoPrazo, Publicacao, ResultadoPrazo } from './publicacoes'
import type { NovoCaso, NovoCliente, ResultadoImportacao } from './cadastro'
import type { ItemMigracao, LoteMigracao, ResultadoMigracao, TipoMigracao } from './migracao'
import type { Roteiro } from './chatbot'
import type { ConfigLembretes, EdicaoLembretes } from './lembretes'
import type { EtapaLead, IndicadoresFunil, Lead, LinhaPlanilha, MensagemLead, NovoLead } from './atendimentos'
import type { Distribuicao } from './distribuicao'
import type { NovasHoras, RegistroHoras } from './horas'
import type { Portal, SituacaoPortal } from './portal'
import type { ConversaCliente, GrupoAtualizacoes, MensagemCliente, StatusAtualizacao } from './suporte'
import type { PedidoDocumento } from './pedidos'
import type { VersaoAutos } from './autos'
import type { ChaveInss, CotaGerid, ItemPainelInss, RequerimentoInss } from './inss'
import type { Minuta, ResultadoProtocolo, ResumoProtocolo } from './minutas'
import type { Candidatura, DadosVaga, Entrevista, Etapa, FormCandidatura, Proposta, RespostaPublica, StatusVaga, TipoResposta, Vaga, VagaPublica } from './recrutamento'
import type { Adesao, Cortesia, FormAdesao, Indicacao, PlanoId, Respostas, StatusAdesao } from './adesao'
import type { AcaoIA, PedidoIA } from './iaPrompts'
import type { ConfigGoogle } from '../lib/drive'
import type { GaleriaAutomacoes, Parametros, Simulacao } from './automacoes'
import type { AssinaturaForm, DetalheCentral, EscritorioCentral, MeusRecursos, NovoEscritorio, PagamentoCentral, PainelCentral } from './central'
import type { TestesCentral } from './exclusao'
import type { AjusteMembro, ConviteMembro, Matriz, MembroAcesso } from './permissoes'
import type { Expediente, HorarioEscritorio, MeuHorario } from './horario'
import type { AcessoParceiro, Compartilhamento, EdicaoParceiro, EstadoParceiro, MinhaParte, NovoCompartilhamento, NovoRepasse, Parceiro, RateioParceiro } from './parceiros'
import type { ChamadaApi, ChaveApi, EscopoApi } from './apiPublica'
import type { AcaoConector, EstadoConector, IdConector } from './conectores'
import type { Agente, EtapaEscritorio, Integracao, ItemBiblioteca, NovoItemBiblioteca, PacoteBiblioteca, Servico, VersaoWiki } from './escritorio'

export type Papel = 'code' | 'master' | 'colaborador' | 'parceiro'
/** code = acesso à área do Coder (papel code, ou acesso_code ligado para um gestor, como o Felipe). */
export type Perfil = { email: string; nome: string; papel: Papel | null; code: boolean; escritorioId: string | null; escritorioNome: string }
export type Area = { area: string; nome: string; ordem: number }
export type Escritorio = { id: string; nome: string; atual: boolean }
export type Achado = { tipo: string; titulo: string; trecho: string; clienteId: string | null; processoId: string | null }

export class SessaoExpirada extends Error {
  constructor() { super('Sua sessão terminou. Entre de novo.') }
}
export class CredencialInvalida extends Error {
  constructor(mensagem = 'E-mail ou senha incorretos.') { super(mensagem) }
}

/** A pessoa é da equipe mas ainda não criou a senha pessoal (entra com a senha mestra e cria a dela). */
export class PrimeiroAcesso extends Error {
  constructor() { super('Primeiro acesso: crie agora a sua senha pessoal. A senha mestra serve só para criar ou recuperar a senha.') }
}

/** Tudo o que as telas precisam do servidor. Duas implementações: Supabase e demonstração. */
export interface Api {
  temSessao(): Promise<boolean>
  entrar(email: string, senha: string): Promise<void>
  sair(): Promise<void>
  /** Primeiro acesso ou esqueci a senha: e-mail + senha mestra + nova senha pessoal. Já entra em seguida. */
  criarSenhaPessoal(email: string, mestra: string, nova: string): Promise<void>
  aoMudarSessao(fn: (logado: boolean) => void): () => void
  perfil(): Promise<Perfil>
  escritorios(): Promise<Escritorio[]>
  trocarEscritorio(id: string): Promise<void>
  areas(): Promise<Area[]>
  /** Publicações (DJEN) e andamentos (DataJud) dos processos do escritório, com a tarefa gerada. */
  publicacoes(dias: number, soPublicacoes: boolean): Promise<Publicacao[]>
  /** Decisões da fila de triagem no mesmo período (hiadv76). */
  decisoesPublicacoes(dias: number): Promise<DecisaoPublicacao[]>
  /** Grava a decisão; `null` desfaz. */
  decidirPublicacao(id: number, decisao: Decisao | null, motivo?: string): Promise<void>
  oabs(): Promise<Oabs>
  /** Só o Gestor. Devolve as OABs normalizadas. */
  salvarOabs(oabs: string[]): Promise<string[]>
  calcularPrazo(p: PedidoPrazo): Promise<ResultadoPrazo>
  /** Feriados estaduais, municipais e suspensões do fórum cadastrados pelo escritório (entram na contagem de prazo). */
  feriadosLocais(): Promise<FeriadoLocal[]>
  // ---- Pós-venda do HiAdv (suporte, implantação, plano e cobranças)
  chamados(): Promise<Chamado[]>
  abrirChamado(assunto: string, categoria: CategoriaChamado, texto: string): Promise<void>
  responderChamado(id: string, texto: string): Promise<void>
  resolverChamado(id: string): Promise<void>
  implantacao(escritorioId?: string): Promise<Implantacao>
  marcarImplantacao(item: string, feito: boolean, escritorioId?: string): Promise<void>
  agendarImplantacao(escritorioId: string, inicio: string | null, fundador: string, obs: string, concluida: boolean): Promise<void>
  dadosCobranca(): Promise<DadosCobranca | null>
  contratar(plano: string, dados: DadosCobranca, diaVencimento: number): Promise<{ cobranca: string; vencimento: string; valor: number }>
  minhasCobrancas(): Promise<Cobranca[]>
  emitirCobranca(id: string): Promise<void>
  centralCobrancas(): Promise<(Cobranca & { escritorioNome: string })[]>
  criarCobranca(escritorioId: string, descricao: string, valor: number, vencimento: string, referencia: string): Promise<void>
  cancelarCobranca(id: string): Promise<void>
  cobrancaConfig(): Promise<ConfigCobranca>
  salvarCobrancaConfig(chave: string, ambiente: 'sandbox' | 'producao', webhook: string): Promise<void>
  centralPosVenda(): Promise<PosVendaEscritorio[]>
  salvarFeriadoLocal(dia: string, nome: string): Promise<void>
  removerFeriadoLocal(id: string): Promise<void>
  /** Financeiro (só Gestor): lançamentos com vencimento no período e os atrasados de antes. */
  finLista(de: string, ate: string): Promise<Lancamento[]>
  finLancar(l: NovoLancamento): Promise<void>
  /** Marca como pago na data (ou desfaz com null). */
  finBaixar(id: string, pagoEm: string | null): Promise<void>
  /** Boletos do Asaas do escritório (hiadv50) das parcelas do período e das atrasadas; diz também se o Asaas está ligado. */
  finCobrancas(de: string, ate: string): Promise<CobrancasFin>
  /** Gera boleto + Pix da parcela no Asaas do escritório (depois da confirmação na tela). */
  finAsaasCobrar(lancamentoId: string): Promise<{ ok: boolean; mensagem: string }>
  /** Cancela no Asaas o boleto em aberto da parcela. */
  finAsaasCancelar(cobrancaId: string): Promise<{ ok: boolean; mensagem: string }>
  /** Categorias do escritório (hiadv70). null = banco ainda sem o hiadv70 (a tela segue com a etiqueta livre). */
  finCategorias(): Promise<CategoriaFin[] | null>
  /** Cria (sem id), renomeia, muda o grupo ou arquiva uma categoria. */
  finCategoriaSalvar(c: { id?: string; nome: string; sentido?: SentidoFin; grupo?: GrupoDre; ativo?: boolean }): Promise<void>
  /** DRE em regime de caixa: o que foi recebido e pago no período, por mês e categoria. */
  finDre(de: string, ate: string): Promise<LinhaDre[]>
  /** Meses fechados do período. */
  finFechamentos(de: string, ate: string): Promise<FechamentoMes[]>
  finFecharPrevia(mes: string): Promise<PreviaFechamento>
  /** Fecha o mês (AAAA-MM): trava o que foi recebido ou pago nele. */
  finFechar(mes: string): Promise<void>
  /** Só o ADM reabre, com motivo. */
  finReabrir(mes: string, motivo: string): Promise<void>
  /** Movimento do período para o contador (com CPF/CNPJ; só quem pode exportar). */
  finExportar(de: string, ate: string): Promise<LinhaContador[]>
  /** Notas fiscais das parcelas do período e se dá para emitir (Asaas ligado com o serviço municipal). */
  finNotas(de: string, ate: string): Promise<NotasFin>
  /** Agenda a NFS-e da parcela recebida no Asaas do escritório (depois da confirmação na tela). */
  finAsaasNota(lancamentoId: string, descricao: string): Promise<{ ok: boolean; mensagem: string }>
  /** Pede ao Asaas o cancelamento da nota. */
  finAsaasNotaCancelar(notaId: string): Promise<{ ok: boolean; mensagem: string }>
  honorarioCriar(h: NovoHonorario): Promise<void>
  /** Lança o êxito sobre o valor recebido pelo cliente; devolve o valor do honorário. */
  honorarioExito(id: string, valorRecebido: number): Promise<number>
  honorariosCliente(clienteId: string): Promise<Honorario[]>
  /** Tudo o que um modelo pode usar (cliente, caso, escritório, advogado). */
  documentoDados(clienteId: string, casoId: string | null): Promise<DadosDocumento>
  /** Dados de qualificação do cliente; campo vazio apaga. */
  salvarDadosCliente(clienteId: string, dados: Partial<DadosCliente>): Promise<void>
  /** Só Gestor: indicadores dos últimos N dias. */
  relatorio(dias: number): Promise<Relatorio>
  /** Baixa o arquivo de um item da Biblioteca (para preencher um modelo .docx). */
  arquivoBiblioteca(caminho: string): Promise<ArrayBuffer>
  /** Só o Gestor. Liga ou desliga uma área do catálogo no escritório; os casos ficam guardados. */
  ativarArea(area: string, ativa: boolean): Promise<void>
  busca(q: string): Promise<Achado[]>
  itensDoDia(email: string): Promise<ItemDia[]>
  quadro(area: string): Promise<Quadro>
  /** Muda o caso de etapa. Fica no histórico do caso (registro do servidor). */
  moverCaso(id: string, status: string, motivo?: string): Promise<void>
  /** Ficha completa do caso: campos da área, checklist e histórico. */
  ficha(id: string): Promise<Ficha>
  /** Linha do tempo do caso (hiadv51): eventos crus; null quando a função ainda não foi ativada no servidor. */
  linhaDoTempo(casoId: string): Promise<{ eventos: Record<string, unknown>[] | null; processoId: string | null }>
  /** Caso da tarefa e os casos possíveis (mesmo cliente ou processo); null quando a função ainda não foi ativada no servidor. */
  tarefaVinculo(tarefaId: string): Promise<VinculoTarefa | null>
  /** Tipos de tarefa do escritório (na primeira vez, cria a lista padrão); null quando a função ainda não foi ativada no servidor. */
  tarefaTipos(): Promise<TipoTarefa[] | null>
  /** Cria (sem id) ou altera um tipo de tarefa. */
  salvarTarefaTipo(t: EdicaoTipoTarefa): Promise<void>
  /** Workflows (sequências de tarefas) do escritório (hiadv62; na primeira vez, cria os modelos padrão); null quando a função ainda não foi ativada no servidor. */
  tarefaSequencias(): Promise<Sequencia[] | null>
  /** Cria (sem id) ou altera uma sequência. */
  salvarSequencia(s: EdicaoSequencia): Promise<void>
  /** Cria no caso as tarefas conferidas na prévia. Fica no histórico do caso. */
  aplicarSequencia(casoId: string, sequenciaId: string, base: string, tarefas: TarefaPrevista[]): Promise<{ criadas: number; repetidas: number }>
  /** Lembretes de perícia e audiência ao cliente (hiadv63); null quando a função ainda não foi ativada no servidor. */
  lembretesConfig(): Promise<ConfigLembretes | null>
  /** Liga ou desliga os lembretes pelo WhatsApp (só o Gestor; ligar exige a confirmação do modelo aprovado). */
  salvarLembretesConfig(e: EdicaoLembretes): Promise<void>
  /** Guarda a chave da API do Conversapp no cofre (vazia apaga). */
  salvarChaveConversapp(chave: string): Promise<void>
  /** Define o tipo da tarefa (null tira). */
  definirTipoTarefa(tarefaId: string, tipoId: string | null): Promise<void>
  /** Liga a tarefa ao caso (null solta). Fica no histórico do caso. */
  vincularTarefaCaso(tarefaId: string, casoId: string | null): Promise<void>
  /** Processo na íntegra: capa, todos os andamentos, tarefas e casos ligados (só do próprio escritório). */
  processo(id: string): Promise<ProcessoCompleto>
  /** Carteira: todos os processos do escritório (hiadv77). null quando o SQL ainda não foi aplicado. */
  carteiraProcessos(): Promise<ProcessoCarteira[] | null>
  /** Tarefas com prazo fatal desde o dia (AAAA-MM-DD), para o % de fatais cumpridos no prazo. */
  tarefasFatais(desde: string): Promise<TarefaFatal[]>
  /** Grava os campos da área (o servidor confere tipo e opções). Devolve quantos mudaram. */
  salvarCampos(id: string, campos: Record<string, string>): Promise<number>
  /** Dados do benefício (NB, DIB…) nas áreas previdenciárias. Devolve quantos mudaram. */
  salvarBeneficio(id: string, dados: Record<string, string>): Promise<number>
  /** Marca (com a data do documento) ou desmarca (data null) um item do checklist. */
  marcarChecklist(id: string, item: string, data: string | null): Promise<void>
  /** Registra o protocolo (número e data) e leva o caso para "protocolado". No judicial, o número é o CNJ e liga o processo. */
  protocolar(id: string, numero: string, data: string): Promise<void>
  /** Cria a tarefa da exigência (prazo interno e fatal) e leva o caso para a etapa de exigência da via, se houver. */
  registrarExigencia(id: string, e: NovaExigencia): Promise<{ interno: string; fatal: string; status: string | null }>
  /** Abre o caso em outra via, ligado ao de origem (que fica onde está). Devolve o id do caso novo. */
  mudarVia(id: string, via: string, motivo: string): Promise<string>
  /** Pessoas da equipe do escritório em uso. */
  equipe(): Promise<Pessoa[]>
  /** Avisa quem foi chamado com @ num texto salvo (hiadv55). Devolve quantas pessoas foram avisadas. */
  mencionar(n: NovaMencao): Promise<number>
  /** Menções recebidas por quem está logado (não lidas e as dos últimos 30 dias). */
  mencoes(): Promise<Mencao[]>
  mencaoLida(id: string): Promise<void>
  mencoesLidasTodas(): Promise<void>
  /** Troca o próprio nome de usuário (@). Devolve o nome gravado. */
  meuUsuarioSalvar(usuario: string): Promise<string>
  /** Tarefas abertas; pessoa = e-mail para filtrar, null para todas que o usuário pode ver. */
  tarefas(pessoa: string | null): Promise<Tarefa[]>
  /** Prazo fatal do mesmo processo com a mesma data vira uma tarefa só: devolve juntada=true quando somou à existente. */
  criarTarefa(n: NovaTarefa): Promise<{ juntada: boolean; id?: string } | void>
  /** 'feita' conclui; 'aberta' desfaz a conclusão. */
  mudarTarefa(id: string, status: 'feita' | 'aberta'): Promise<void>
  /** Marca o prazo fatal como conferido por quem está logado (ou desfaz). */
  conferirPrazo(id: string, desfazer?: boolean): Promise<void>
  editarTarefa(id: string, d: EdicaoTarefa): Promise<void>
  /** Tira a tarefa das listas (guarda com arquivado_em; nada é apagado). desfazer = true traz de volta. */
  excluirTarefa(id: string, desfazer?: boolean): Promise<void>
  /** Nome, código da pasta, CPF, telefone e e-mail do cliente. */
  editarCliente(id: string, d: EdicaoCliente): Promise<void>
  /** Arquiva o cliente (some das listas e da busca; casos e processos ficam guardados). desfazer = true traz de volta. */
  arquivarCliente(id: string, desfazer?: boolean): Promise<void>
  /** Arquiva o caso (sai do quadro; histórico fica guardado). desfazer = true traz de volta. */
  arquivarCaso(id: string, desfazer?: boolean): Promise<void>
  /** hiadv69: registra a data em que o contrato do caso foi fechado (vai para o histórico). data null desfaz. */
  fecharContratoCaso(id: string, data: string | null): Promise<void>
  /** Clientes, casos e tarefas excluídos (hiadv64). Gestor vê os do escritório; a equipe, os que ela excluiu.
   *  antigos = true (só fundador) traz também os de mais de 90 dias. */
  lixeira(antigos?: boolean): Promise<ItemLixeira[]>
  /** Traz o item de volta (até 90 dias; depois disso, só fundador). Fica na auditoria. */
  lixeiraRestaurar(tipo: TipoLixeira, id: string): Promise<void>
  /** Quem fez o quê e quando, do mais recente para o mais antigo. Só gestor; só leitura. */
  auditoria(f: FiltroAuditoria): Promise<PaginaAuditoria>
  /** Até 100 clientes, em ordem alfabética; termo filtra pelo nome. */
  clientes(termo: string): Promise<ClienteResumo[]>
  cliente(id: string): Promise<ClienteFicha>
  /** Perícias e audiências não canceladas nem realizadas. */
  agenda(): Promise<Compromisso[]>
  /** Lança perícia ou audiência já ligada ao caso (hiadv56). */
  criarCompromisso(c: NovoCompromisso): Promise<void>
  /** Peritos cadastrados pelo escritório (hiadv86). null: o servidor ainda não tem o cadastro. */
  peritos(): Promise<Perito[] | null>
  salvarPerito(p: RascunhoPerito): Promise<string>
  /** Perito, vara, CIDs, preparo, laudo e tarefas de uma perícia (hiadv86). null: o servidor ainda não tem. */
  periciaFicha(id: string): Promise<PericiaFicha | null>
  salvarPericiaPerito(id: string, d: { peritoId: string | null; vara: string; justica: Justica | null; cids: string[]; nomeacaoIntimadaEm: string | null }): Promise<void>
  salvarPreparoPericia(id: string, preparo: Partial<Record<ItemPreparo, boolean>>): Promise<void>
  avaliarLaudo(id: string, d: { conclusao: Conclusao; entregueEm: string; intimadoEm: string | null; respostas: Partial<Record<PerguntaLaudo, boolean>>; nota: string }): Promise<void>
  salvarImpugnacaoLaudo(id: string, r: Impugnacao): Promise<void>
  /** Cria a tarefa com prazo em dias úteis contados de `inicio`; `ja` quando ela já existia. */
  criarTarefaPericia(id: string, tipo: TarefaPericia, inicio: string, dias: number): Promise<{ ja: boolean; prazo: string }>
  /** Perícias com perito (painel e prova emprestada). */
  periciasDePeritos(): Promise<LinhaPerito[]>
  /** Relato do cliente no caso (texto livre). */
  salvarRelato(id: string, relato: string): Promise<void>
  biblioteca(): Promise<ItemBiblioteca[]>
  /** Inclui ou edita; com arquivo, envia para a pasta do escritório antes. */
  salvarBiblioteca(id: string | null, item: NovoItemBiblioteca, arquivo?: File | null): Promise<void>
  retirarBiblioteca(id: string): Promise<void>
  /** Wiki (hiadv74): histórico do item, a versão mais nova primeiro; [] quando o servidor ainda não tem o histórico. */
  versoesWiki(id: string): Promise<VersaoWiki[]>
  /** Wiki (hiadv74): volta o item para a versão escolhida (a atual vira versão também). */
  restaurarWiki(versaoId: string): Promise<void>
  /** Link temporário (5 min) para baixar o arquivo do item. */
  linkArquivo(caminho: string): Promise<string>
  integracoes(): Promise<Integracao[]>
  salvarIntegracao(servico: Servico, ativo: boolean, modo?: string | null, limite?: number | null): Promise<void>
  /** A chave vai direto ao cofre do servidor; nunca volta para a tela. */
  salvarChave(servico: Servico, chave: string): Promise<string>
  removerChave(servico: Servico): Promise<void>
  /** Conectores (hiadv31): só ADM/fundador. Segredo vai direto ao cofre e nunca volta. */
  conectores(): Promise<EstadoConector[]>
  conectorSalvar(id: IdConector, config: Record<string, string>, segredo: string | null): Promise<void>
  conectorAtivar(id: IdConector, ativo: boolean): Promise<void>
  conectorRemover(id: IdConector): Promise<void>
  /** Gera o endereço de recebimento (webhook/e-mail). Aparece uma vez só. */
  conectorEndereco(id: IdConector): Promise<string>
  conectorAcao(acao: AcaoConector, id: IdConector, extra?: Record<string, unknown>): Promise<{ ok: boolean; mensagem: string }>
  agentes(): Promise<Agente[]>
  configurarAgente(agente: string, ativo: boolean, etapas: string[], modeloId: string | null, parametros?: Record<string, unknown>): Promise<void>
  /** Galeria de automações prontas (hiadv72). null = função ainda não ativada no servidor. */
  automacoes(): Promise<GaleriaAutomacoes | null>
  /** Só o gestor: o que a automação teria feito nos últimos 30 dias. Não cria nada. */
  simularAutomacao(modelo: string, parametros: Parametros): Promise<Simulacao>
  /** Só o gestor. Ligar exige confirmo = true e simulação com os mesmos ajustes nas últimas 24 horas. */
  salvarAutomacao(modelo: string, ativo: boolean, parametros: Parametros, confirmo?: boolean): Promise<void>
  /** Roda as ligadas do escritório (no máximo a cada 15 minutos; agora = true só para o gestor). Devolve quantas tarefas criou. */
  rodarAutomacoes(agora?: boolean): Promise<number>
  /** Quantos agentes podem rodar na mesma etapa no plano atual (null = sem limite). */
  agentesPorEtapa(): Promise<number | null>
  /** Mensagens-padrão da Mensageira por etapa (só as que o escritório personalizou). */
  mensagensEtapa(): Promise<{ etapa: string; texto: string }[]>
  /** Só o gestor. Texto vazio volta ao padrão. */
  salvarMensagemEtapa(etapa: string, texto: string): Promise<void>
  /** Roteiro do chatbot de primeiro atendimento (null = ainda não salvo). */
  chatbotRoteiro(): Promise<Roteiro | null>
  /** Só o gestor, no Sênior. O servidor confere o roteiro de novo. */
  salvarChatbot(r: Roteiro): Promise<void>
  /** Liga ou desliga o chatbot no WhatsApp (só o gestor, no Sênior, com o WhatsApp ligado). */
  chatbotAtivar(ativo: boolean): Promise<void>
  /** Etapas das áreas ativas, para escolher quando cada agente entra. */
  etapasDoEscritorio(): Promise<EtapaEscritorio[]>
  /** Etapas do quadro como o escritório as vê, por área (hiadv81). null = função ainda não ativada no servidor. */
  etapasLista(area?: string): Promise<AreaEtapas[] | null>
  /** Cria (sem status) ou altera uma etapa. Só o Gestor. Devolve a chave da etapa. */
  etapaSalvar(e: EdicaoEtapa): Promise<string>
  /** Nova ordem das etapas da área (todas as chaves). */
  etapasOrdenar(area: string, ordem: string[]): Promise<void>
  etapaOcultar(area: string, status: string, oculta: boolean): Promise<void>
  /** Só etapa criada pelo escritório e sem casos. */
  etapaExcluir(area: string, status: string): Promise<void>
  /** O que o cartão do quadro mostra nesta área (hiadv87). salvos = null: o padrão. null no todo = função ainda não ativada. */
  cartaoOpcoes(area: string): Promise<{ salvos: string[] | null; campos: CampoDef[] } | null>
  /** Só o Gestor. itens = null volta ao padrão. */
  cartaoSalvar(area: string, itens: string[] | null): Promise<void>
  /** Pacotes de roteiros prontos (previdenciário, trabalhista). */
  pacotes(): Promise<PacoteBiblioteca[]>
  /** Só o gestor: copia os roteiros que ainda faltam; devolve quantos entraram. */
  adicionarPacote(slug: string): Promise<number>
  /** Prazos fatais, casos parados e eventos sem preparação (o gestor vê também os da equipe). */
  atencao(): Promise<ItemAtencao[]>
  /** Cria a tarefa de preparação (com roteiro) de uma perícia ou audiência. Uma vez só por evento. */
  criarPreparo(evento: 'pericia' | 'audiencia', id: string): Promise<{ ja: boolean; prazo: string }>
  regrasAtencao(): Promise<RegrasAtencao>
  /** Só o gestor. */
  salvarRegrasAtencao(r: RegrasAtencao): Promise<RegrasAtencao>
  /** Só o gestor: clientes que parecem repetidos (mesmo CPF, telefone ou nome). */
  duplicados(): Promise<ParDuplicado[]>
  ignorarDuplicado(a: string, b: string): Promise<void>
  /** Tarefas abertas e casos em andamento de cada pessoa da equipe. */
  cargaEquipe(): Promise<CargaPessoa[]>
  /** Só o gestor: automações que não concluíram, nos últimos 60 dias. */
  falhas(): Promise<Falha[]>
  resolverFalha(id: number): Promise<void>
  /** Cria o cliente no escritório; com CPF já cadastrado, devolve o existente (ja = true). */
  criarCliente(c: NovoCliente): Promise<{ id: string; ja: boolean }>
  /** Abre um caso na etapa inicial da área. Devolve o id do caso. */
  criarCaso(c: NovoCaso): Promise<string>
  /** Só o gestor. Com simular = true nada é gravado. */
  importarClientes(itens: NovoCliente[], simular: boolean): Promise<ResultadoImportacao>
  /** Migração assistida (hiadv71), só o gestor. Com simular = true nada é gravado; gravando, devolve o lote. */
  migracaoImportar(tipo: TipoMigracao, itens: ItemMigracao[], simular: boolean): Promise<ResultadoMigracao>
  /** Últimas importações do escritório; null quando a função ainda não foi ativada no servidor. */
  migracaoLotes(): Promise<LoteMigracao[] | null>
  /** Até 7 dias depois: arquiva só o que aquele lote criou. */
  migracaoDesfazer(lote: string): Promise<void>
  /** Atendimentos (pessoas interessadas que ainda não são clientes): abertos e os fechados nos últimos 60 dias. */
  leads(): Promise<Lead[]>
  /** Só o gestor: quem recebe as conversas novas do WhatsApp e da captação. null = servidor sem o hiadv68. */
  distribuicao(): Promise<Distribuicao | null>
  /** Só o gestor. Devolve a configuração salva. */
  salvarDistribuicao(d: Distribuicao): Promise<Distribuicao>
  /** Conversão e tempo em cada etapa, dos atendimentos criados nos últimos `dias`. */
  funilIndicadores(dias: number): Promise<IndicadoresFunil>
  /** Inclui (id null) ou edita. Devolve o id. */
  salvarLead(id: string | null, l: NovoLead): Promise<string>
  /** Conversa recebida pelo WhatsApp vinculado (mais antigas primeiro). */
  leadMensagens(id: string): Promise<MensagemLead[]>
  /** Responde pelo WhatsApp do escritório (até 24 horas depois da última mensagem do contato). Fica registrado na conversa. */
  whatsappResponder(leadId: string, texto: string): Promise<void>
  /** Importa atendimentos de planilha (até 500). Telefone já em atendimento aberto é pulado. */
  importarLeads(linhas: LinhaPlanilha[]): Promise<{ importados: number; duplicados: number; erros: { linha: number; erro: string }[] }>
  /** Muda a etapa; "perdido" pede o motivo. Para "contratou", use converterLead. */
  etapaLead(id: string, etapa: Exclude<EtapaLead, 'contratou'>, motivo?: string): Promise<void>
  /** Virou cliente: cria (ou reaproveita) o cliente e abre o caso na área. */
  converterLead(id: string, area: string, produto: string | null): Promise<{ cliente: string; caso: string | null }>
  horasCliente(clienteId: string): Promise<RegistroHoras[]>
  lancarHoras(h: NovasHoras): Promise<void>
  removerHoras(id: string): Promise<void>
  /** Corrige um lançamento de horas (descrição, dia e minutos) numa operação só no servidor. */
  editarHoras(id: string, h: Pick<NovasHoras, 'descricao' | 'dia' | 'minutos'>): Promise<void>
  /** Gera um link novo de acompanhamento (o anterior deixa de valer). O token só aparece aqui. */
  portalGerar(clienteId: string): Promise<{ token: string; expiraEm: string }>
  portalSituacao(clienteId: string): Promise<SituacaoPortal>
  portalRevogar(clienteId: string): Promise<void>
  /** Página pública do cliente (sem login); null se o link não vale mais. */
  portal(token: string): Promise<Portal | null>
  contatoEscritorio(): Promise<{ nome: string; cidade: string | null; whatsapp: string | null }>
  /** Só o Gestor. */
  salvarContatoEscritorio(cidade: string, whatsapp: string): Promise<void>
  /** Gera (ou troca) o link pessoal da agenda; o anterior deixa de funcionar. Devolve o endereço para o Google Agenda. */
  agendaLinkGerar(): Promise<string>
  agendaLinkExiste(): Promise<boolean>
  /** Público: vagas de fundador que restam (de 20). */
  adesaoVagas(): Promise<number>
  /** Público: pedido de adesão. lista = entrou na lista de interesse (Sênior). */
  adesaoEnviar(p: FormAdesao & { plano: PlanoId; recomendado: PlanoId | null; respostas: Respostas; ref: string | null }): Promise<{ lista: boolean }>
  /** Código pessoal de indicação (cria na primeira vez). */
  indicacaoCodigo(): Promise<string>
  indicacoes(): Promise<Indicacao[]>
  /** Só o papel code (administração do HiAdv). */
  adesoes(): Promise<Adesao[]>
  adesaoAtualizar(id: string, status: StatusAdesao, extra?: { fundador?: boolean; cortesia?: Cortesia; obs?: string }): Promise<void>
  adesaoPlano(id: string, plano: PlanoId): Promise<void>
  /** Recrutamento (equipe vê; gestor edita). */
  vagas(): Promise<Vaga[]>
  vagaSalvar(v: DadosVaga & { id?: string }): Promise<string>
  vagaStatus(id: string, status: StatusVaga): Promise<void>
  candidaturas(vaga: string): Promise<Candidatura[]>
  candidaturaAtualizar(id: string, m: { etapa?: Etapa; nota?: number; obs?: string }): Promise<void>
  candidaturaApagar(id: string): Promise<void>
  curriculoLink(path: string): Promise<string>
  entrevistaSalvar(id: string, e: Entrevista): Promise<void>
  propostaSalvar(id: string, p: Proposta): Promise<void>
  respostaVer(token: string): Promise<RespostaPublica | null>
  respostaEnviar(token: string, tipo: TipoResposta, msg: string): Promise<void>
  /** Público, sem login. */
  vagaPublica(escritorio: string, vaga: string): Promise<VagaPublica | null>
  candidaturaEnviar(vaga: string, f: FormCandidatura, curriculo: File | null): Promise<void>
  /** O que a pessoa logada pode usar (null = escritório sem assinatura na Central: tudo aberto). */
  meusRecursos(): Promise<MeusRecursos | null>
  /** Controladoria de acessos (docs/acessos.md). null = servidor ainda sem o SQL hiadv26: a equipe mantém o acesso de antes. */
  minhasPermissoes(): Promise<{ ativo: boolean; permissoes: Matriz } | null>
  /** ADM: a própria equipe. Fundador: a de qualquer escritório (escritorioId). */
  acessosEquipe(escritorioId?: string): Promise<MembroAcesso[]>
  acessoConvidar(c: ConviteMembro, escritorioId?: string): Promise<void>
  acessoSalvar(email: string, a: AjusteMembro, escritorioId?: string): Promise<void>
  /** Desativar não apaga nada: a pessoa só deixa de entrar. */
  acessoAtivo(email: string, ativo: boolean, escritorioId?: string): Promise<void>
  /** hiadv85: quantas tarefas abertas a pessoa tem (para escolher quem recebe). null = servidor sem o SQL. */
  acessoExclusaoPrevia(email: string, escritorioId?: string): Promise<{ tarefas: number } | null>
  /** Excluir de vez quem já está desativado: login apagado, nome fica no histórico. */
  acessoExcluir(email: string, passarPara: string | null, escritorioId?: string): Promise<{ tarefas: number }>
  /** Horário de acesso (SQL hiadv65). null = servidor ainda sem o SQL: ninguém fica travado. */
  meuHorario(): Promise<MeuHorario | null>
  /** ADM: o horário do escritório e quem pode entrar fora dele. */
  expedienteVer(escritorioId?: string): Promise<HorarioEscritorio>
  expedienteSalvar(e: Expediente, escritorioId?: string): Promise<void>
  acessoLivreHorario(email: string, livre: boolean, escritorioId?: string): Promise<void>
  /** hiadv84: parceiros do escritório. A equipe recebe nome e áreas; contatos e percentual, só o ADM. */
  parceiros(): Promise<Parceiro[]>
  /** Cria ou altera o parceiro (só ADM). Devolve o id. */
  parceiroSalvar(p: EdicaoParceiro): Promise<string>
  /** Desativar corta na hora o acesso a todos os casos dele; reativar devolve. */
  parceiroAtivar(id: string, ativo: boolean): Promise<void>
  /** Parceiros do caso (ADM) ou o próprio compartilhamento (parceiro). */
  casoParceiros(casoId: string): Promise<Compartilhamento[]>
  /** Compartilha o caso (ou ajusta o compartilhamento). temLogin = false: ele ainda não entra no HiAdv. */
  casoCompartilhar(n: NovoCompartilhamento): Promise<{ temLogin: boolean }>
  /** "Tirar acesso": corta na hora. desfazer = true devolve. */
  casoTirarAcesso(id: string, desfazer?: boolean): Promise<void>
  /** Para quem entrou como parceiro: precisa aceitar o termo de sigilo? null = banco sem o hiadv84. */
  parceiroEstado(): Promise<EstadoParceiro | null>
  parceiroAceitar(): Promise<void>
  /** Histórico de acesso de um parceiro (aceite do termo, casos abertos, documentos baixados). Só o ADM. */
  parceiroAcessos(parceiroId: string): Promise<AcessoParceiro[]>
  /** Registro do que o parceiro abriu ou baixou (não faz nada para quem não é parceiro). */
  parceiroRegistrar(casoId: string, acao: 'abriu' | 'baixou', detalhe?: string): Promise<void>
  /** Comentário no caso, com o nome de quem escreveu (histórico e linha do tempo). */
  casoComentar(casoId: string, texto: string): Promise<void>
  /** A parte do parceiro logado neste caso; null se ele não vê o financeiro. */
  parceiroMinhaParte(casoId: string): Promise<MinhaParte | null>
  /** Rateio das parcerias no período (pelo pago_em). null = banco sem o hiadv84. */
  parceriasRateio(de: string, ate: string): Promise<RateioParceiro[] | null>
  /** Lança o repasse como saída paga "Repasse a parceiro". */
  parceriaRepasse(r: NovoRepasse): Promise<void>
  /** API pública (SQL hiadv73), só ADM. null = servidor ainda sem o SQL: a tela some. */
  apiPublicaVer(): Promise<{ endereco: string; chaves: ChaveApi[]; chamadas: ChamadaApi[] } | null>
  /** Cria a chave e devolve o texto dela, que só aparece desta vez. */
  apiChaveCriar(nome: string, escopos: EscopoApi[], validadeDias: number | null): Promise<string>
  apiChaveRevogar(id: string): Promise<void>
  /** Central HiAdv: só o papel code. */
  centralEscritorios(): Promise<EscritorioCentral[]>
  /** hiadv85: testes parados que podem sair e os excluídos (90 dias para restaurar). null = servidor sem o SQL. */
  centralTestes(): Promise<TestesCentral | null>
  centralExcluirTeste(id: string, nomeDigitado: string): Promise<{ apagarEm: string; cobrancasAsaas: number }>
  centralRestaurarTeste(id: string): Promise<void>
  /** Cancela no Asaas as cobranças já emitidas de um escritório excluído. */
  centralCancelarAsaas(id: string): Promise<{ canceladas: number; falhas: number }>
  centralEscritorio(id: string): Promise<DetalheCentral>
  centralAssinatura(id: string, f: AssinaturaForm): Promise<void>
  centralAjuste(id: string, recurso: string, valor: 'plano' | 'liberado' | 'bloqueado', validoAte: string | null): Promise<void>
  /** Code em qualquer escritório; o Gestor só no próprio. */
  pessoaAjuste(id: string, email: string, recurso: string, bloquear: boolean, validoAte: string | null): Promise<void>
  centralNovo(n: NovoEscritorio): Promise<string>
  centralPainel(mes?: string): Promise<PainelCentral>
  centralPagamento(id: string, valor: number, pagoEm: string, forma: string): Promise<string>
  centralPagamentos(id: string): Promise<PagamentoCentral[]>
  centralMotivo(id: string, texto: string): Promise<void>
  /** IA do plano Sênior (chave da Claude do escritório, no servidor). Devolve o rascunho. */
  iaGerar(p: PedidoIA): Promise<string>
  /** Resumo da publicação em três blocos + tarefas sugeridas (formato "blocos"). Volta cru: a tela confere com lerTriagem. */
  iaTriagem(p: PedidoIA): Promise<unknown>
  /** Leitura do laudo pericial pela IA (formato "laudo"): devolve os dados brutos; quem chama confere com lerSugestaoLaudo. */
  iaLaudo(p: PedidoIA): Promise<unknown>
  iaUsoMes(): Promise<{ usados: number; limite: number | null } | null>
  exportarTabela(tabela: string, pagina: number): Promise<{ linhas: Record<string, unknown>[]; tamanho: number }>
  iaAvaliar(acao: AcaoIA, pedido: string, util: boolean, comoQueria: string): Promise<void>
  iaAprendizado(): Promise<AprendizadoIA>
  iaOrientacaoSalvar(id: number | null, acao: AcaoIA | null, texto: string, feedbackId?: number | null): Promise<number>
  iaOrientacaoAtiva(id: number, ativo: boolean): Promise<void>
  iaFeedbackRecusar(id: number): Promise<void>
  /** Identificadores públicos do app do HiAdv no Google (seletor do Drive) e se o Drive está ligado no escritório. */
  configGoogle(): Promise<{ cfg: ConfigGoogle | null; driveLigado: boolean }>
  /** Só o papel code. */
  configGoogleSalvar(cfg: ConfigGoogle): Promise<void>
  // ===== Conversas da equipe (escritório) e Comunidades HiAdv =====
  chatLista(): Promise<Conversa[]>
  chatPessoas(): Promise<PessoaEquipe[]>
  chatMensagens(conversa: string, antes?: string): Promise<Mensagem[]>
  chatEnviar(conversa: string, texto: string | null, anexo?: Anexo | null, respostaA?: string | null): Promise<Mensagem>
  chatDireta(email: string): Promise<string>
  chatGrupo(titulo: string, emails: string[], id?: string | null): Promise<string>
  grupoInfo(conversa: string): Promise<GrupoInfo>
  grupoEditar(conversa: string, titulo: string, descricao: string): Promise<void>
  grupoRegras(conversa: string, r: { soAdminsEnviam?: boolean; soAdminsEditam?: boolean }): Promise<void>
  grupoAdicionar(conversa: string, emails: string[]): Promise<void>
  grupoRemover(conversa: string, email: string): Promise<void>
  grupoAdmin(conversa: string, email: string, admin: boolean): Promise<void>
  grupoSair(conversa: string): Promise<void>
  /** Ícone (emoji) e cor do grupo; vazio volta ao padrão. Mesma regra de quem pode editar os dados. */
  grupoIcone(conversa: string, icone: string | null, cor: string | null): Promise<void>
  /** Preferências só de quem está logado: fixar, silenciar ('nao' | '8h' | '1sem' | 'sempre') e tirar da própria lista. Campo omitido não muda. */
  chatPreferencia(conversa: string, p: { fixada?: boolean; silenciar?: 'nao' | '8h' | '1sem' | 'sempre'; ocultar?: boolean }): Promise<void>
  chatLido(conversa: string): Promise<void>
  chatReagir(msg: string, emoji: string): Promise<void>
  chatApagar(msg: string): Promise<void>
  /** Sobe o arquivo na pasta da conversa ou da comunidade e devolve o anexo pronto para enviar. */
  chatSubir(onde: 'chat' | 'comunidade', pasta: string, arquivo: Blob, nome: string, extra?: Partial<Anexo>): Promise<Anexo>
  chatUrl(onde: 'chat' | 'comunidade', path: string): Promise<string>
  /** Avisa quando chega mensagem nova numa conversa do escritório (tempo real). Devolve a função que para de ouvir. */
  chatAssinar(conversa: string, aoChegar: () => void): () => void
  comLista(): Promise<Comunidade[]>
  comMensagens(id: string, antes?: string): Promise<Mensagem[]>
  comEnviar(id: string, texto: string | null, anexo?: Anexo | null, respostaA?: string | null): Promise<void>
  comLido(id: string): Promise<void>
  comReagir(msg: string, emoji: string): Promise<void>
  comApagar(msg: string): Promise<void>
  comSalvar(f: ComunidadeForm): Promise<string>
  comPessoas(id: string): Promise<PessoaComunidade[]>
  /** Edita nome, descrição e ícone/cor (papel code ou master; vale para todos que participam). */
  comEditar(id: string, d: DadosComunidade): Promise<void>
  /** Preferências só de quem está logado: fixar, silenciar e sair (tirar da própria lista). */
  comPreferencia(id: string, p: PreferenciaComunidade): Promise<void>
  /** Arquiva (ou restaura) a comunidade para todos. Só quem pode remover. */
  comArquivar(id: string, arquivar: boolean): Promise<void>
  /** Quem participa: nome e escritório (e-mail só para a moderação). */
  comMembros(id: string): Promise<MembroComunidade[]>
  comPedirEntrada(id: string): Promise<void>
  contatoLista(): Promise<Contato[]>
  /** Transcreve um áudio da conversa da equipe e guarda o texto. */
  chatTranscrever(msg: string, path: string): Promise<{ ok: boolean; texto?: string; erro?: string; configurada?: boolean }>
  /** Busca no que foi escrito ou falado nas conversas da equipe. */
  chatBuscar(termo: string): Promise<ResultadoBusca[]>
  /** Transcreve um áudio antes de enviar (nada fica guardado). */
  chatTranscreverPrevia(audio: Blob): Promise<{ ok: boolean; texto?: string; erro?: string; configurada?: boolean }>
  /** Guarda o texto já transcrito de um áudio enviado. */
  chatTranscricaoSalvar(msg: string, texto: string): Promise<void>
  /** Avisa que a pessoa está com o HiAdv aberto (online). */
  presencaPing(): Promise<void>
  /** Registra que a pessoa recusou a chamada. */
  reuniaoRecusar(id: string): Promise<void>
  /** Chamadas acontecendo agora nas minhas conversas. */
  reuniaoMinhasAtivas(): Promise<ChamadaAtiva[]>
  /** Manda um pedaço da própria voz na chamada para virar texto (o áudio não é guardado). */
  reuniaoFalaEnviar(reuniao: string, audio: Blob): Promise<void>
  reuniaoHistorico(conversa: string): Promise<ReuniaoPassada[]>
  reuniaoFalas(reuniao: string): Promise<Fala[]>
  contatoSalvar(f: ContatoForm): Promise<string>
  contatoApagar(id: string): Promise<void>
  /** Conversas (hiadv29): arquivar só para mim; não volta sozinha quando chega mensagem. */
  chatArquivar(conversa: string, arquivar: boolean): Promise<void>
  /** Ficha do contato (hiadv29). Para pessoa da equipe sem cadastro, informe o e-mail: o cadastro é criado. Devolve o id do contato. */
  contatoEtiquetas(ref: { id?: string; email?: string }, etiquetas: Etiqueta[]): Promise<string>
  contatoNotas(ref: { id?: string; email?: string }): Promise<{ notas: NotaContato[]; historico: EventoContato[] }>
  contatoNotaSalvar(ref: { id?: string; email?: string }, texto: string): Promise<string>
  contatoNotaApagar(nota: string): Promise<void>
  /** Só números externos. */
  contatoArquivar(id: string, arquivar: boolean): Promise<void>
  contatoBloquear(id: string, bloquear: boolean): Promise<void>
  comPedidos(id: string): Promise<PedidoEntrada[]>
  comDecidirEntrada(id: string, escritorio: string, aprovar: boolean): Promise<void>
  /** horas: null = até liberar; 0 = liberar. */
  comSilenciar(id: string, email: string, horas: number | null): Promise<void>
  reuniaoAtiva(conversa: string): Promise<{ id: string; video: boolean; iniciadaPor: string; participantes: string[] } | null>
  reuniaoIniciar(conversa: string, video: boolean): Promise<string>
  reuniaoEncerrar(id: string): Promise<void>
  /** Canal de sinalização da chamada (voz e vídeo vão direto entre os aparelhos). null na prévia. */
  reuniaoCanal(id: string): CanalChamada | null
  /** Servidores de conexão da chamada; sem TURN configurado, volta aos públicos (STUN). */
  reuniaoIce(): Promise<RTCIceServer[]>
  /** Mesa do Suporte: gera os rascunhos dos eventos novos (não repete) e devolve quantos surgiram. */
  suporteGerar(): Promise<number>
  suporteFila(status: StatusAtualizacao): Promise<GrupoAtualizacoes[]>
  suporteSalvar(id: string, titulo: string, texto: string): Promise<void>
  suporteDescartar(ids: string[]): Promise<number>
  /** Um clique: cada rascunho vai só para o Meu Processo do próprio cliente. */
  suportePublicar(ids: string[]): Promise<{ publicadas: number; clientes: number }>
  suporteNova(clienteId: string, titulo: string, texto: string): Promise<string>
  suporteConversas(): Promise<ConversaCliente[]>
  suporteMensagens(clienteId: string): Promise<MensagemCliente[]>
  suporteResponder(clienteId: string, texto: string): Promise<void>
  /** Documentos pedidos ao cliente (ele envia pelo Meu Processo). */
  pedidos(clienteId: string): Promise<PedidoDocumento[]>
  pedidoCriar(clienteId: string, titulo: string, detalhe: string | null, prazo: string | null): Promise<string>
  /** ok = aceito; senão pede de novo com o motivo (o cliente vê o motivo). */
  pedidoConferir(id: string, ok: boolean, motivo: string | null): Promise<void>
  pedidoCancelar(id: string): Promise<void>
  /** Link temporário (5 min) para abrir o arquivo; null na prévia. */
  pedidoArquivoLink(caminho: string): Promise<string | null>
  /** Autos completos (PDF) anexados pelo advogado, da versão mais nova para a mais antiga. */
  autos(processoId: string): Promise<VersaoAutos[]>
  autosEnviar(processoId: string, arquivo: File): Promise<void>
  autosRemover(id: string): Promise<void>
  /** Link temporário (10 min) para abrir o PDF; null quando não há arquivo. */
  autosLink(caminho: string): Promise<string | null>
  /** Requerimentos do INSS lidos pela extensão para este caso, com a linha do tempo (situações e comentários). */
  inssLinha(casoId: string): Promise<RequerimentoInss[]>
  /** Situação da chave da extensão de quem está logado. */
  inssChave(): Promise<ChaveInss>
  /** Gera a chave da extensão (a anterior deixa de valer) e devolve o código para colar na extensão. */
  inssChaveGerar(): Promise<string>
  inssChaveRevogar(): Promise<void>
  /** Painel com todos os requerimentos do escritório (mais parados primeiro). */
  inssPainel(): Promise<ItemPainelInss[]>
  /** Liga um requerimento sem caso ao caso certo. */
  inssVincular(protocolo: string, casoId: string): Promise<void>
  /** Monitor GERID (hiadv88): protocolos ativos e cota. null = servidor ainda sem o SQL. Fundador pode pedir de outro escritório. */
  geridCota(escritorioId?: string): Promise<CotaGerid | null>
  /** Gestor troca a faixa (0, 100, 300 ou 1.000 protocolos a mais). Faixa paga devolve a cobrança criada. */
  geridContratar(faixa: number): Promise<{ cobranca: string | null; valor?: number; vencimento?: string }>
  /** Fundador ajusta a faixa pela Central, sem cobrança. */
  centralGeridFaixa(escritorioId: string, faixa: number): Promise<void>
  /** Peças da Redatora (todas ou de um caso), sem as descartadas. */
  minutas(casoId?: string): Promise<Minuta[]>
  /** Pede o rascunho agora (o servidor confere Redatora, modelo, IA e dados completos). */
  redatoraGerar(casoId: string): Promise<void>
  minutaSalvar(id: string, texto: string): Promise<void>
  minutaAprovar(id: string): Promise<void>
  minutaDescartar(id: string): Promise<void>
  /** 1ª confirmação: resumo do que vai e para onde. */
  minutaProtocoloResumo(id: string): Promise<ResumoProtocolo>
  /** 2ª confirmação: envia para a automação de protocolo do escritório. */
  minutaProtocoloEnviar(id: string): Promise<ResultadoProtocolo>
  minutaProtocoloManual(id: string, numero: string): Promise<void>
}

export type FeriadoLocal = { id: string; dia: string; nome: string }
