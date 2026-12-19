import type { Chamado, Cobranca, DadosCobranca, Implantacao } from './posvenda'
import { MODELO_PADRAO, validarChaveConversapp, validarLembretes, type ConfigLembretes } from './lembretes'
import { validarRoteiro, type Roteiro } from './chatbot'
import { problemaOrientacao, MAX_ORIENTACOES, type AprendizadoIA } from './iaAprendizado'
const demoIA: AprendizadoIA & { seq: number } = {
  seq: 10,
  pendentes: [{ id: 2, quem: 'ana@demo.hiadv', acao: 'quesitos', pedido: 'Quesitos para perícia de joelho (LCA)', comoQueria: 'Queria os quesitos numerados no formato 1 -, 2 -, 3 - e no máximo 15.', em: '2026-11-25T14:00:00Z' }],
  orientacoes: [{ id: 1, acao: 'minuta', texto: 'Nos pedidos, coloque cada pedido em parágrafo próprio, identificado por a), b), c).', ativo: true, usos: 12, criadoPor: 'gestor@demo.hiadv', em: '2026-11-20T12:00:00Z' }],
  resumo: { uteis: 18, naoUteis: 3 },
}
import { conversasDemo } from './conversasDemo'
import { suporteDemo } from './suporteDemo'
import { pedidosDemo } from './pedidos'
import { autosDemo } from './autos'
import { codigoExtensao, inssDemo, type ItemPainelInss } from './inss'
import { faltasDoTexto, podeAprovar, podeEditar, podeProtocolar, type Minuta } from './minutas'
import { RECURSOS_POR_PLANO } from './planos'
import type { Api, Area, Escritorio, Perfil } from './api'
import { PRESETS, limitarMatriz, type MembroAcesso } from './permissoes'
import { papelDemo } from '../lib/verComo'
import { expirado, filtrarAuditoria, type ItemLixeira, type RegistroAuditoria, type TipoLixeira } from './lixeira'
import { EXPEDIENTE_PADRAO, validarExpediente, type HorarioEscritorio } from './horario'
import { lerPercentual, percentualOutros, validarCompartilhamento, validarParceiro, validarRepasse, type AcessoParceiro, type Compartilhamento, type Parceiro } from './parceiros'
import { lerValor, motivoSemBoleto, previaParcelas, validarHonorario, validarLancamento, vencimentoBoleto, type CobrancaParcela, type Honorario, type Lancamento } from './financeiro'
import { motivoSemNota, notaCancelavel, validarCategoria, type CategoriaFin, type FechamentoMes, type GrupoDre, type NotaParcela } from './financeiroContabil'
import { juntarDetalhe, oabTela, prazoNoTexto, resumoDaPublicacao, validarPrazo, type DecisaoPublicacao, type Publicacao } from './publicacoes'
import { digitosCnj, mascaraCnj, type ProcessoCompleto } from './processos'
import { feriadoNacional } from './feriados'
import type { TarefaFatal } from './fatais'
import { lerValor as lerValorCausa, type ProcessoCarteira } from './carteira'
import { nomeDaArea } from './areas'
import { CONECTORES, validarCampos, type EstadoConector } from './conectores'
import { PRODUTOS_PREV, areaPrevidenciaria, soDigitos, validarCliente } from './cadastro'
import { normal as normalMig, type ItemMigracao, type LinhaMigracao, type LoteMigracao } from './migracao'
import { CredencialInvalida } from './api'
import { diaSP, type ItemDia } from './seuDia'
import { destaquesDoCartao, itensDoCartao, nomeDaEtapa, registrarRotulos, type CasoCard, type Etapa, type ExtraCartao } from './quadro'
import { ordenarAtencao, REGRAS_PADRAO, validarRegras, type Falha, type ItemAtencao, type ParDuplicado, type RegrasAtencao } from './atencao'
import { AREAS_PREVIDENCIARIAS, BENEFICIO_DEFS, etapaDeExigencia, prazoInterno, validarExigencia, validarProtocolo, type EventoHistorico, type Ficha } from './ficha'
import { telaParaValor, validarCampo, type CampoDef } from './campos'
import type { CasoVinculo, Pessoa, Tarefa, TipoTarefa } from './tarefas'
import { diaDoPasso, type PassoSequencia, type Sequencia } from './sequencias'
import { citadosNovos, comUsuarios, validarUsuario, type Mencao } from './mencoes'
import { casaClienteCompleto, erroCampoCliente, type ClienteResumo } from './clientes'
import { cpfValido } from './cadastro'
import { marcosDoPrazo, nomeTipo, validarCompromisso, type Compromisso } from './agenda'
import { AGENTES_EM_BREVE, type Agente, type Integracao, type ItemBiblioteca, type VersaoWiki } from './escritorio'
import { calcularIndicadoresFunil, validarLead, type EtapaLead, type Lead, type PassagemEtapa } from './atendimentos'
import type { RegistroHoras } from './horas'
import { validarAdesao, type Adesao } from './adesao'
import { validarCandidatura, validarEntrevista, validarProposta, validarVaga, type Candidatura, type Vaga } from './recrutamento'
import { montarPedidoIA } from './iaPrompts'
import { validarNovo, type DetalheCentral, type EscritorioCentral } from './central'
import { escolher, validarDistribuicao, type Distribuicao } from './distribuicao'
import { nomeConfere, nomeNaEquipe, type TestesCentral } from './exclusao'
import { CATALOGO_AUTOMACOES, cabeNoPlano, normalizarParametros, simulacaoValida, validarParametros, type GaleriaAutomacoes, type Parametros } from './automacoes'
import { casa } from './buscaGeral'
import { validarNovaChave, type ChaveApi } from './apiPublica'
import { validarPerito, type LinhaPerito, type PericiaFicha, type Perito } from './pericias'

/** Equipe fictícia para a tela "Equipe e acessos" e para o "Ver como" da demonstração. */
/** Horário de acesso da demonstração: começa desligado, como no servidor. */
/** Chaves da API pública no modo demonstração (nada sai do navegador). */
const CHAVES_API_DEMO: ChaveApi[] = []
const HORARIO_DEMO: HorarioEscritorio = { expediente: { ...EXPEDIENTE_PADRAO, dias: [...EXPEDIENTE_PADRAO.dias] }, livres: [] }

const EQUIPE_DEMO: MembroAcesso[] = [
  { email: 'ana@silvaprado.exemplo.br', nome: 'Ana Prado', papel: 'master', fundador: false, ativo: true, preset: 'personalizado', permissoes: {}, ultimoAcesso: '2026-11-27T08:10:00Z' },
  { email: 'marcos@silvaprado.exemplo.br', nome: 'Marcos Lima', papel: 'colaborador', fundador: false, ativo: true, preset: 'advogado', permissoes: PRESETS.advogado.matriz, ultimoAcesso: '2026-11-26T17:40:00Z' },
  { email: 'julia@silvaprado.exemplo.br', nome: 'Júlia Reis', papel: 'colaborador', fundador: false, ativo: true, preset: 'estagiario', permissoes: PRESETS.estagiario.matriz, ultimoAcesso: null },
  { email: 'paulo@parceiro.exemplo.br', nome: 'Paulo Nunes', papel: 'parceiro', fundador: false, ativo: true, preset: 'leitura', permissoes: limitarMatriz('parceiro', PRESETS.leitura.matriz), ultimoAcesso: null },
  { email: 'rafael@silvaprado.exemplo.br', nome: 'Rafael Souza', papel: 'colaborador', fundador: false, ativo: false, preset: 'advogado', permissoes: PRESETS.advogado.matriz, ultimoAcesso: '2026-10-02T14:20:00Z' },
]
/** Pessoas excluídas (hiadv85): somem de Equipe e acessos e ficam com "(conta excluída)" no histórico. */
const EXCLUIDOS_DEMO = new Set<string>()
/** Escritórios de teste da Central (hiadv85). */
const TESTES_DEMO: TestesCentral = {
  parados: [
    { id: 'teste-rocha', nome: 'Rocha Advocacia (demonstração)', cidade: 'Chapecó/SC', situacao: 'teste', testeAte: new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10), ultimoUso: new Date(Date.now() - 60 * 864e5).toISOString(), pessoas: 2, clientes: 3 },
    { id: 'teste-lopes', nome: 'Lopes & Faria (demonstração)', cidade: 'Concórdia/SC', situacao: 'suspenso', testeAte: new Date(Date.now() - 12 * 864e5).toISOString().slice(0, 10), ultimoUso: null, pessoas: 1, clientes: 0 },
  ],
  excluidos: [
    { id: 'teste-mattos', nome: 'Mattos Advogados (demonstração)', cidade: 'Joaçaba/SC', excluidoEm: new Date(Date.now() - 62 * 864e5).toISOString(), excluidoPor: 'felipe@hiadv.exemplo.br', apagarEm: new Date(Date.now() + 28 * 864e5).toISOString().slice(0, 10) },
  ],
}
const hojeDemo = () => new Date().toISOString().slice(0, 10)
const LEADS: Lead[] = [
  { id: 'ld1', nome: 'Marcos Antunes', telefone: '49999220001', origem: 'Instagram', area: 'administrativo', assunto: 'Fraturou o punho no trabalho em 2023, voltou a trabalhar com dor.', etapa: 'novo', motivoPerda: null, responsavel: 'ana@silvaprado.exemplo.br', proximoContato: hojeDemo(), clienteId: null, criadoEm: new Date().toISOString(), distribuicao: 'vez' },
  { id: 'ld2', nome: 'Paula Rech', telefone: '49999220002', origem: 'Indicação', area: 'trabalhista', assunto: 'Horas extras sem pagamento.', etapa: 'conversa', motivoPerda: null, responsavel: 'ana@silvaprado.exemplo.br', proximoContato: new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10), clienteId: null, criadoEm: new Date(Date.now() - 5 * 864e5).toISOString(), distribuicao: 'retorno:40' },
  { id: 'ld3', nome: 'Sérgio Batista', telefone: null, origem: 'Site', area: 'judicial', assunto: 'Auxílio-doença negado.', etapa: 'proposta', motivoPerda: null, responsavel: null, proximoContato: null, clienteId: null, criadoEm: new Date(Date.now() - 9 * 864e5).toISOString() },
]
const diasAtras = (d: number) => new Date(Date.now() - d * 864e5).toISOString()
/** Atendimentos encerrados há mais tempo, só para os indicadores do funil (não aparecem no quadro). */
const LEADS_ANTIGOS: Pick<Lead, 'id' | 'etapa' | 'criadoEm'>[] = []
const HIST_LEADS: PassagemEtapa[] = [
  { leadId: 'ld1', etapa: 'novo', entrouEm: LEADS[0].criadoEm },
  { leadId: 'ld2', etapa: 'novo', entrouEm: diasAtras(5) }, { leadId: 'ld2', etapa: 'conversa', entrouEm: diasAtras(4) },
  { leadId: 'ld3', etapa: 'novo', entrouEm: diasAtras(9) }, { leadId: 'ld3', etapa: 'conversa', entrouEm: diasAtras(8) }, { leadId: 'ld3', etapa: 'proposta', entrouEm: diasAtras(5) },
]
// caminhos fictícios: [dias atrás da criação, etapas com o dia de cada passagem]
const CAMINHOS: [number, [EtapaLead, number][]][] = [
  [80, [['novo', 80], ['conversa', 79], ['proposta', 76], ['contratou', 72]]], [70, [['novo', 70], ['conversa', 68], ['perdido', 60]]],
  [62, [['novo', 62], ['conversa', 61], ['proposta', 58], ['contratou', 55]]], [55, [['novo', 55], ['perdido', 52]]],
  [48, [['novo', 48], ['conversa', 47], ['proposta', 43], ['perdido', 36]]], [40, [['novo', 40], ['conversa', 40], ['proposta', 37], ['contratou', 33]]],
  [33, [['novo', 33], ['conversa', 31], ['perdido', 29]]], [26, [['novo', 26], ['conversa', 25], ['proposta', 22], ['contratou', 20]]],
  [20, [['novo', 20], ['conversa', 18], ['proposta', 15], ['contratou', 11]]], [14, [['novo', 14], ['perdido', 12]]],
]
CAMINHOS.forEach(([criado, passos], i) => {
  const id = `lda${i}`
  LEADS_ANTIGOS.push({ id, etapa: passos[passos.length - 1][0], criadoEm: diasAtras(criado) })
  for (const [etapa, d] of passos) HIST_LEADS.push({ leadId: id, etapa, entrouEm: diasAtras(d) })
})
const registrarEtapa = (leadId: string, etapa: EtapaLead) => HIST_LEADS.push({ leadId, etapa, entrouEm: new Date().toISOString() })
const HORAS: (RegistroHoras & { cliente: string })[] = [
  { id: 'hr1', email: 'ana@silvaprado.exemplo.br', nome: 'Ana Prado', descricao: 'Reunião inicial e análise do CNIS', dia: hojeDemo(), minutos: 75, minha: true, cliente: 'c1' },
]
const PORTAIS = new Map<string, { cliente: string; expira: string; acessos: number }>()
let contatoDemo = { cidade: 'Capinzal' as string | null, whatsapp: '49999990000' as string | null }
let agendaDemo = false
const COMPROMISSOS_DEMO: Compromisso[] = []
const ADESOES: Adesao[] = []
const VAGAS: Vaga[] = [{ id: 'vg1', slug: 'assistente-de-triagem-documental', escritorioSlug: 'silva-prado-advocacia', status: 'aberta', total: 3, novos: 1, criadoEm: '2026-11-20T10:00:00Z',
  funcao: 'triagem', titulo: 'Assistente de triagem documental', regime: 'CLT', modalidade: 'Remoto', jornada: 'Seg. a sex., 8h às 17h', cidade: '', salario: 2300, salarioObs: '+ bonificação por meta',
  mostrarSalario: true, beneficios: ['Vale-alimentação R$ 450', 'Auxílio internet R$ 100', 'Notebook fornecido'], atividades: ['Conferir laudos e exames', 'Analisar o CNIS e organizar a pasta'],
  requisitos: ['Ensino médio completo', 'Atenção a detalhe'], diferenciais: ['Experiência com documentos médicos'], perguntas: ['Como você organiza uma tarefa com muitos documentos?'], quantidade: 1, inscricoesAte: null }]
const CANDIDATOS: (Candidatura & { vaga: string })[] = [
  { id: 'cd1', vaga: 'vg1', nome: 'Ana Ferreira', email: 'ana@exemplo.com', whatsapp: '49988887777', cidade: 'Joaçaba', uf: 'SC', linkedin: null, curriculoPath: null, respostas: { 0: 'Separo por tipo e confiro uma lista.' }, bancoTalentos: true, etapa: 'recebido', nota: null, obs: null, criadoEm: '2026-11-25T12:00:00Z' },
  { id: 'cd2', vaga: 'vg1', nome: 'Bruno Lima', email: 'bruno@exemplo.com', whatsapp: '49977776666', cidade: 'Capinzal', uf: 'SC', linkedin: null, curriculoPath: null, respostas: { 0: 'Faço uma planilha.' }, bancoTalentos: false, etapa: 'triagem', nota: 4, obs: null, criadoEm: '2026-11-24T12:00:00Z' },
  { id: 'cd3', vaga: 'vg1', nome: 'Carla Souza', email: 'carla@exemplo.com', whatsapp: '49966665555', cidade: 'Herval d\'Oeste', uf: 'SC', linkedin: null, curriculoPath: null, respostas: { 0: 'Por prazo.' }, bancoTalentos: false, etapa: 'entrevista', nota: 5, obs: 'Boa comunicação.', criadoEm: '2026-11-23T12:00:00Z' },
]
function contarVaga(id: string) { const v = VAGAS.find((x) => x.id === id); if (v) { const l = CANDIDATOS.filter((c) => c.vaga === id); v.total = l.length; v.novos = l.filter((c) => c.etapa === 'recebido').length } }
const CENTRAL: (EscritorioCentral & { detalhe: DetalheCentral })[] = [
  { id: 'demo', nome: 'Silva & Prado Advocacia (demonstração)', cidade: 'Joinville/SC', ativo: true, oabsMaster: ['OAB/SC 00.101'], plano: 'premium', situacao: 'ativo', fundador: true, testeAte: null, pagoAte: null, obs: null,
    limites: { masters: 3, colaboradores: 8, oabs: 3, iaMensal: 0 }, uso: { masters: 2, colaboradores: 2, oabs: 1, iaMes: 0 }, ajustes: 0, preco: 397.5, saude: 82, ultimoAcesso: new Date().toISOString(), masterNome: 'Ana Prado', casos: 48,
    detalhe: { ajustes: [], recursos: [], pessoas: [{ email: 'ana@silvaprado.exemplo.br', nome: 'Ana Prado', papel: 'master', bloqueios: [] }, { email: 'marcos@silvaprado.exemplo.br', nome: 'Marcos Lima', papel: 'colaborador', bloqueios: [] }], historico: [] } },
]
const RECURSOS_PLANO: Record<string, string[]> = RECURSOS_POR_PLANO
function recalcular(e: (typeof CENTRAL)[number]) {
  e.detalhe.recursos = RECURSOS_PLANO.supremo.map((r) => {
    const aj = e.detalhe.ajustes.find((a) => a.recurso === r)
    const noPlano = RECURSOS_PLANO[e.plano ?? 'supremo'].includes(r)
    return { recurso: r, noPlano, liberado: aj ? aj.valor === 'liberado' : noPlano }
  })
  e.ajustes = e.detalhe.ajustes.length
}
CENTRAL.forEach(recalcular)
const CODIGO_DEMO = 'ANA7K2Q'
const PAGAMENTOS_DEMO: { competencia: string; valor: number; pagoEm: string; forma: string }[] = []

/** Modo demonstração: tudo fictício, sem servidor. Senha de qualquer conta: "demo". */
const ESCRITORIOS: Escritorio[] = [
  { id: 'demo-sp', nome: 'Silva & Prado Advocacia', atual: true },
  { id: 'demo-tb', nome: 'Escritório Trabalhista Exemplo', atual: false },
]
const AREAS: Record<string, Area[]> = {
  'demo-sp': [
    { area: 'trabalhista', nome: 'Trabalhista', ordem: 10 },
    { area: 'administrativo', nome: 'Previdenciário administrativo', ordem: 20 },
    { area: 'judicial', nome: 'Previdenciário judicial', ordem: 30 },
  ],
  'demo-tb': [{ area: 'trabalhista', nome: 'Trabalhista', ordem: 10 }],
}

const ETAPAS: Record<string, Etapa[]> = {
  trabalhista: [
    { status: 'pendente', ordem: 1, final: false, pedeMotivo: false }, { status: 'ag. documentação', ordem: 2, final: false, pedeMotivo: false },
    { status: 'fazendo inicial', ordem: 3, final: false, pedeMotivo: false }, { status: 'ag. revisão', ordem: 4, final: false, pedeMotivo: false },
    { status: 'protocolado', ordem: 5, final: false, pedeMotivo: false }, { status: 'ag. audiência', ordem: 6, final: false, pedeMotivo: false },
    { status: 'recorrer', ordem: 7, final: false, pedeMotivo: false }, { status: 'em pagamento', ordem: 8, final: false, pedeMotivo: false },
    { status: 'improcedente', ordem: 9, final: true, pedeMotivo: true }, { status: 'decisão positiva', ordem: 12, final: true, pedeMotivo: false },
  ],
  administrativo: [
    { status: 'novo cliente', ordem: 1, final: false, pedeMotivo: false }, { status: 'ag. docs do(a) cliente', ordem: 2, final: false, pedeMotivo: false },
    { status: 'fazendo req adm', ordem: 6, final: false, pedeMotivo: false }, { status: 'protocolado', ordem: 8, final: false, pedeMotivo: false },
    { status: 'ag. perícia', ordem: 10, final: false, pedeMotivo: false }, { status: 'inviável', ordem: 12, final: true, pedeMotivo: true },
  ],
  judicial: [
    { status: 'pendente', ordem: 1, final: false, pedeMotivo: false }, { status: 'fazendo inicial', ordem: 3, final: false, pedeMotivo: false },
    { status: 'protocolado', ordem: 5, final: false, pedeMotivo: false }, { status: 'ag. perícia', ordem: 6, final: false, pedeMotivo: false },
    { status: 'impugnar laudo', ordem: 8, final: false, pedeMotivo: false }, { status: 'ag. julgamento', ordem: 9, final: false, pedeMotivo: false },
  ],
}
/** Etapas da área em ordem, renumeradas 1..n (a demonstração guarda as mudanças do Gestor só na memória). */
const etapasEmOrdem = (area: string) => (ETAPAS[area] ?? []).sort((a, b) => a.ordem - b.ordem).map((e, i) => Object.assign(e, { ordem: i + 1 }))
const ETAPA_AREAS = ['administrativo', 'judicial', 'trabalhista', 'civel', 'bancario', 'penal', 'extrajudicial']
const CASOS: CasoCard[] = [
  { id: 'k1', cliente: 'Bruno Teixeira', status: 'protocolado', dias: 12, produto: 'Reclamação trabalhista', numeroCnj: null, gateOk: 4, gateTotal: 5 },
  { id: 'k2', cliente: 'Carla Mendes', status: 'ag. documentação', dias: 19, produto: 'Reclamação trabalhista', numeroCnj: null, gateOk: 2, gateTotal: 5 },
  { id: 'k3', cliente: 'Ana Ribeiro', status: 'ag. audiência', dias: 4, produto: 'Reclamação trabalhista', numeroCnj: null, gateOk: 5, gateTotal: 5 },
  { id: 'k4', cliente: 'Diego Alves', status: 'recorrer', dias: 2, produto: 'Recurso ordinário', numeroCnj: null, gateOk: 5, gateTotal: 5 },
  { id: 'k5', cliente: 'Lúcia Farias', status: 'fazendo inicial', dias: 6, produto: 'Reclamação trabalhista', numeroCnj: null, gateOk: 3, gateTotal: 5 },
  { id: 'k6', cliente: 'Rita Moura', status: 'ag. perícia', dias: 9, produto: 'Auxílio-acidente', numeroCnj: null, gateOk: 6, gateTotal: 6 },
  { id: 'k7', cliente: 'Paula Nunes', status: 'ag. docs do(a) cliente', dias: 22, produto: 'Auxílio-doença', numeroCnj: null, gateOk: 1, gateTotal: 6 },
  { id: 'k8', cliente: 'José Lima', status: 'impugnar laudo', dias: 3, produto: 'Auxílio-acidente', numeroCnj: null, gateOk: 6, gateTotal: 6 },
]
const AREA_DO_CASO: Record<string, string> = { k1: 'trabalhista', k2: 'trabalhista', k3: 'trabalhista', k4: 'trabalhista', k5: 'trabalhista', k6: 'administrativo', k7: 'administrativo', k8: 'judicial' }

// O que mais o cartão mostra na demonstração (hiadv87) e a escolha de cada área (sem escolha = padrão).
const CARTAO: Record<string, string[] | null> = {}
const horaDemo = (n: number, h: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10) + `T${String(h + 3).padStart(2, '0')}:30:00Z`
function extraDemo(id: string): ExtraCartao {
  const R: Record<string, ExtraCartao> = {
    k1: { responsavel: 'rafael@silvaprado.exemplo.br', responsavelNome: 'Rafael Souza', prazo: dia(-1), prazoFatal: true, tarefas: 2, telefone: '(49) 99922-0101', entrada: dia(-40) },
    k2: { responsavel: 'marcos@silvaprado.exemplo.br', responsavelNome: 'Marcos Lima', prazo: dia(-2), prazoFatal: false, tarefas: 1, telefone: '(49) 99922-0102', entrada: dia(-25) },
    k3: { responsavel: 'ana@silvaprado.exemplo.br', responsavelNome: 'Ana Prado', prazo: dia(12), prazoFatal: false, tarefas: 1, agendaTipo: 'Audiência', agendaEm: horaDemo(0, 14), telefone: '(49) 99922-0103', entrada: dia(-60) },
    k4: { responsavel: 'rafael@silvaprado.exemplo.br', responsavelNome: 'Rafael Souza', prazo: dia(6), prazoFatal: true, tarefas: 1, entrada: dia(-90) },
    k5: { responsavel: 'julia@silvaprado.exemplo.br', responsavelNome: 'Júlia Reis', tarefas: 0, agendaTipo: 'Audiência', agendaEm: horaDemo(6, 10), entrada: dia(-8) },
    k6: { responsavel: 'ana@silvaprado.exemplo.br', responsavelNome: 'Ana Prado', prazo: dia(3), prazoFatal: false, tarefas: 2, agendaTipo: 'Perícia', agendaEm: horaDemo(0, 9), telefone: '(49) 99922-0106', nb: '712.345.678-9', der: dia(-70), entrada: dia(-120) },
    k7: { responsavel: 'julia@silvaprado.exemplo.br', responsavelNome: 'Júlia Reis', prazo: dia(9), prazoFatal: false, tarefas: 1, telefone: '(49) 99922-0107', entrada: dia(-22) },
    k8: { responsavel: 'ana@silvaprado.exemplo.br', responsavelNome: 'Ana Prado', prazo: dia(0), prazoFatal: true, tarefas: 1, nb: '698.112.334-0', der: dia(-200), entrada: dia(-300) },
  }
  return R[id] ?? {}
}

const MOTIVOS = ['Dispensa sem justa causa', 'Pedido de demissão', 'Justa causa', 'Rescisão indireta', 'Acordo (art. 484-A)', 'Término de contrato', 'Ainda trabalha']
const DEFS: Record<string, CampoDef[]> = {
  trabalhista: [
    { chave: 'reclamadas', rotulo: 'Reclamada(s)', tipo: 'texto', opcoes: null, ordem: 10, noCartao: true },
    { chave: 'funcao', rotulo: 'Função', tipo: 'texto', opcoes: null, ordem: 20, noCartao: false },
    { chave: 'admissao', rotulo: 'Admissão', tipo: 'data', opcoes: null, ordem: 30, noCartao: false },
    { chave: 'saida', rotulo: 'Saída', tipo: 'data', opcoes: null, ordem: 40, noCartao: false },
    { chave: 'salario', rotulo: 'Último salário', tipo: 'moeda', opcoes: null, ordem: 50, noCartao: false },
    { chave: 'motivo_saida', rotulo: 'Motivo da saída', tipo: 'lista', opcoes: MOTIVOS, ordem: 60, noCartao: false },
    { chave: 'verbas', rotulo: 'Verbas pedidas', tipo: 'texto_longo', opcoes: null, ordem: 70, noCartao: false },
    { chave: 'valor_causa', rotulo: 'Valor da causa', tipo: 'moeda', opcoes: null, ordem: 80, noCartao: false },
    { chave: 'vara', rotulo: 'Vara / TRT', tipo: 'texto', opcoes: null, ordem: 90, noCartao: true },
    { chave: 'aud_inicial', rotulo: 'Audiência inicial', tipo: 'data', opcoes: null, ordem: 100, noCartao: false },
    { chave: 'aud_instrucao', rotulo: 'Audiência de instrução', tipo: 'data', opcoes: null, ordem: 110, noCartao: false },
    { chave: 'fase', rotulo: 'Fase', tipo: 'lista', opcoes: ['Conhecimento', 'Recurso', 'Execução', 'Acordo em cumprimento'], ordem: 120, noCartao: true },
  ],
}
const CAMPOS: Record<string, Record<string, unknown>> = {
  k1: { reclamadas: 'Metalúrgica Alfa Ltda.', funcao: 'Soldador', admissao: '2019-03-01', saida: '2025-08-15', salario: 3150, motivo_saida: 'Dispensa sem justa causa', vara: '2ª Vara do Trabalho de Exemplo', fase: 'Conhecimento' },
  k3: { reclamadas: 'Transportes Sul S.A.', funcao: 'Motorista', fase: 'Conhecimento' },
}
const HIST: Record<string, EventoHistorico[]> = {}
const BENEF: Record<string, Record<string, unknown>> = {
  k6: { nb: '712.345.678-9', dib: '2025-02-10', data_acidente: '2024-11-03', uf: 'SC', profissao_epoca: 'Auxiliar de produção', causa_acidente: 'Queda de escada no trabalho', sequela: 'Limitação de flexão do punho direito' },
  k8: { nb: '698.112.334-0', uf: 'SC', profissao_epoca: 'Pedreiro' },
}
const MARCADOS: Record<string, Record<string, string>> = {}
const CHECK = ['Procuração assinada', 'Documento com foto', 'CTPS digital', 'Holerites', 'Termo de rescisão', 'Laudos e exames', 'CNIS']

const CLIENTE_DO_CASO: Record<string, string> = { k1: 'c2', k2: 'c4', k3: 'c5', k4: 'c6', k5: 'c7', k6: 'c1', k7: 'c8', k8: 'c3' }
const CPFS: Record<string, string> = { c1: '52998224725' }
const LOTES: Array<LoteMigracao & { ids: { clientes: string[]; casos: string[]; tarefas: string[] } }> = []
const CODIGOS: Record<string, string> = { c1: '02739', c2: '02811' }
const EMAILS: Record<string, string> = {}
const ARQUIVADOS = new Set<string>(['c9'])
const CASOS_ARQUIVADOS = new Set<string>()
// Lixeira e auditoria da demonstração (hiadv64): quem excluiu e quando; o que o fundador ainda recupera depois dos 90 dias.
const excluidoHa = (d: number, h = 10) => new Date(Date.now() - d * 864e5 - h * 3600e3).toISOString()
const ANA = 'ana@silvaprado.exemplo.br', MARCOS = 'marcos@silvaprado.exemplo.br', JULIA = 'julia@silvaprado.exemplo.br'
const EXCLUIDOS = new Map<string, { em: string; quem: string }>([
  ['cliente:c9', { em: excluidoHa(20), quem: ANA }],
  ['tarefa:t11', { em: excluidoHa(2), quem: MARCOS }],
  ['tarefa:t12', { em: excluidoHa(37), quem: ANA }],
  ['tarefa:t13', { em: excluidoHa(120), quem: ANA }],
])
const NOMES_DEMO: Record<string, string> = { [ANA]: 'Ana Prado', [MARCOS]: 'Marcos Lima', [JULIA]: 'Júlia Reis', 'rafael@silvaprado.exemplo.br': 'Rafael Souza', 'fundador@hiadv.exemplo.br': 'Fundador (demonstração)' }
const AUDITORIA_DEMO: RegistroAuditoria[] = [
  { em: excluidoHa(0, 1), quem: ANA, nome: 'Ana Prado', tipo: 'conector', acao: 'salvou configuração', alvo: 'djen', alvoNome: null },
  { em: excluidoHa(0, 3), quem: MARCOS, nome: 'Marcos Lima', tipo: 'cliente', acao: 'editou o contato', alvo: 'c1', alvoNome: 'Rita Moura' },
  { em: excluidoHa(2), quem: MARCOS, nome: 'Marcos Lima', tipo: 'tarefa', acao: 'excluiu (arquivou)', alvo: 't11', alvoNome: 'Juntar substabelecimento · Bruno Teixeira' },
  { em: excluidoHa(4), quem: ANA, nome: 'Ana Prado', tipo: 'exportacao', acao: 'exportou todos os dados do escritório', alvo: null, alvoNome: null },
  { em: excluidoHa(6), quem: JULIA, nome: 'Júlia Reis', tipo: 'tarefa', acao: 'restaurou', alvo: 't4', alvoNome: 'Conferir documentos recebidos' },
  { em: excluidoHa(6, 11), quem: JULIA, nome: 'Júlia Reis', tipo: 'tarefa', acao: 'excluiu (arquivou)', alvo: 't4', alvoNome: 'Conferir documentos recebidos' },
  { em: excluidoHa(9), quem: ANA, nome: 'Ana Prado', tipo: 'caso', acao: 'desarquivou', alvo: 'k5', alvoNome: 'Lúcia Farias' },
  { em: excluidoHa(20), quem: ANA, nome: 'Ana Prado', tipo: 'cliente', acao: 'arquivou', alvo: 'c9', alvoNome: 'Sérgio Ramos' },
  { em: excluidoHa(37), quem: ANA, nome: 'Ana Prado', tipo: 'tarefa', acao: 'excluiu (arquivou)', alvo: 't12', alvoNome: 'Cobrar honorários iniciais · Sérgio Ramos' },
  { em: excluidoHa(41), quem: 'rafael@silvaprado.exemplo.br', nome: 'Rafael Souza', tipo: 'minuta', acao: 'protocolo confirmado', alvo: '5001234-56.2026.4.04.7210', alvoNome: null },
]
function emailDemo(): string {
  const v = papelDemo()
  return v === 'fundador' ? 'fundador@hiadv.exemplo.br' : v === 'colaborador' ? MARCOS : v === 'parceiro' ? 'paulo@parceiro.exemplo.br' : ANA
}
/** Prova do aceite do termo na demo (IP e navegador), por e-mail do parceiro. */
const ACEITE_DEMO = new Map<string | null, { ip: string; navegador: string | null }>()
function auditarDemo(tipo: string, acao: string, alvo: string, alvoNome: string | null) {
  const quem = emailDemo()
  AUDITORIA_DEMO.unshift({ em: new Date().toISOString(), quem, nome: NOMES_DEMO[quem] ?? quem, tipo, acao, alvo, alvoNome })
}
function marcarExcluido(tipo: TipoLixeira, id: string, desfazer: boolean) {
  if (desfazer) EXCLUIDOS.delete(`${tipo}:${id}`); else EXCLUIDOS.set(`${tipo}:${id}`, { em: new Date().toISOString(), quem: emailDemo() })
}
const comExtras = (c: ClienteResumo): ClienteResumo => ({ ...c, codigo: CODIGOS[c.id] ?? null, cpf: CPFS[c.id] ?? null, email: EMAILS[c.id] ?? null })
const OABS_DEMO: string[] = ['OAB/SP 123.456']
const DADOS_CLIENTE: Record<string, Record<string, string>> = { c1: { nacionalidade: 'brasileira', estado_civil: 'casada', profissao: 'costureira', cidade: 'São Paulo', uf: 'SP' } }
const mesAtual = () => new Date().toISOString().slice(0, 7)
const LANCAMENTOS: Lancamento[] = [
  { id: 'l1', sentido: 'entrada', etiqueta: 'Honorários', titulo: 'Parcela 2/6 · Rita Moura', descricao: null, valor: 500, vencimento: `${mesAtual()}-05`, pagoEm: `${mesAtual()}-05`, clienteId: 'c1', cliente: 'Rita Moura', telefone: '49999110001', honorarioId: 'h1' },
  { id: 'l2', sentido: 'entrada', etiqueta: 'Honorários', titulo: 'Parcela 1/3 · Bruno Teixeira', descricao: null, valor: 800, vencimento: new Date(Date.now() - 20 * 864e5).toISOString().slice(0, 10), pagoEm: null, clienteId: 'c2', cliente: 'Bruno Teixeira', telefone: '49999110002', honorarioId: null },
  { id: 'l3', sentido: 'entrada', etiqueta: 'Honorários', titulo: 'Parcela 3/6 · Rita Moura', descricao: null, valor: 500, vencimento: `${mesAtual()}-28`, pagoEm: null, clienteId: 'c1', cliente: 'Rita Moura', telefone: '49999110001', honorarioId: 'h1' },
  { id: 'l4', sentido: 'saida', etiqueta: 'Despesas', titulo: 'Internet do escritório', descricao: null, valor: 120, vencimento: `${mesAtual()}-10`, pagoEm: `${mesAtual()}-10`, clienteId: null, cliente: null, telefone: null, honorarioId: null },
]
const mesPassado = () => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7) }
LANCAMENTOS.push(
  { id: 'l5', sentido: 'entrada', etiqueta: 'Honorários', titulo: 'Parcela 1/6 · Rita Moura', descricao: null, valor: 500, vencimento: `${mesPassado()}-05`, pagoEm: `${mesPassado()}-05`, clienteId: 'c1', cliente: 'Rita Moura', telefone: '49999110001', honorarioId: 'h1' },
  { id: 'l6', sentido: 'entrada', etiqueta: 'Sucumbência', titulo: 'Sucumbência · José Lima', descricao: null, valor: 1850, vencimento: `${mesPassado()}-18`, pagoEm: `${mesPassado()}-18`, clienteId: 'c3', cliente: 'José Lima', telefone: null, honorarioId: null },
  { id: 'l7', sentido: 'saida', etiqueta: 'Aluguel e condomínio', titulo: 'Aluguel da sala', descricao: null, valor: 900, vencimento: `${mesPassado()}-10`, pagoEm: `${mesPassado()}-10`, clienteId: null, cliente: null, telefone: null, honorarioId: null },
  { id: 'l8', sentido: 'saida', etiqueta: 'Impostos e taxas', titulo: 'DAS do Simples', descricao: null, valor: 142.3, vencimento: `${mesPassado()}-20`, pagoEm: `${mesPassado()}-20`, clienteId: null, cliente: null, telefone: null, honorarioId: null },
)
const CATEGORIAS_DEMO: CategoriaFin[] = ([
  ['Honorários', 'entrada', 'receita'], ['Honorários de êxito', 'entrada', 'receita'], ['Sucumbência', 'entrada', 'receita'], ['Reembolso de custas', 'entrada', 'receita'], ['Outras receitas', 'entrada', 'receita'],
  ['Impostos e taxas', 'saida', 'imposto'], ['Aluguel e condomínio', 'saida', 'despesa'], ['Pessoal e pró-labore', 'saida', 'despesa'], ['Sistemas e assinaturas', 'saida', 'despesa'],
  ['Custas e diligências', 'saida', 'despesa'], ['Anuidade da OAB', 'saida', 'despesa'], ['Marketing', 'saida', 'despesa'], ['Outras despesas', 'saida', 'despesa'],
] as const).map(([nome, sentido, grupo], i) => ({ id: `cat${i + 1}`, nome, sentido, grupo, ativo: true }))
const FECHAMENTOS_DEMO: FechamentoMes[] = []
const NOTAS_DEMO: NotaParcela[] = []
const categoriaDe = (l: Lancamento) => CATEGORIAS_DEMO.find((c) => c.sentido === l.sentido && c.nome.toLowerCase() === l.etiqueta.trim().toLowerCase())
const grupoDe = (l: Lancamento): GrupoDre => categoriaDe(l)?.grupo ?? (l.sentido === 'entrada' ? 'receita' : 'despesa')
const travado = (d: string | null) => !!d && FECHAMENTOS_DEMO.some((f) => f.mes === d.slice(0, 7))
/** Boletos da demonstração: nada sai do aparelho; o link aponta para a página do Asaas sandbox só como exemplo. */
const COBRANCAS_DEMO: CobrancaParcela[] = []
/** hiadv84 na demonstração: o Paulo (parceiro com login, previdenciário) tem a Rita Moura; a Marina ainda não entra no HiAdv. */
const PARCEIROS_DEMO: Parceiro[] = [
  { id: 'pa1', nome: 'Paulo Nunes', email: 'paulo@parceiro.exemplo.br', oab: 'OAB/SC 98.765', telefone: '49999220001', areas: ['administrativo', 'judicial'], percentualPadrao: 30, observacao: 'Perícias e audiências na região de Chapecó.', ativo: true, temLogin: true, aceitouEm: null, casosAtivos: 0 },
  { id: 'pa2', nome: 'Marina Costa', email: 'marina@costa.exemplo.br', oab: 'OAB/SC 45.321', telefone: '49999220002', areas: ['trabalhista'], percentualPadrao: 40, observacao: null, ativo: true, temLogin: false, aceitouEm: null, casosAtivos: 0 },
]
type CompDemo = { id: string; caso: string; parceiro: string; percentual: number | null; veDocumentos: boolean; veFinanceiro: boolean; expiraEm: string | null; em: string; por: string; revogadoEm: string | null }
const COMPART_DEMO: CompDemo[] = [
  { id: 'cp1', caso: 'k6', parceiro: 'pa1', percentual: 30, veDocumentos: true, veFinanceiro: true, expiraEm: null, em: '2026-12-01T13:00:00Z', por: 'ana@silvaprado.exemplo.br', revogadoEm: null },
]
/** Lançamento de repasse → parceiro. */
const REPASSE_DEMO = new Map<string, string>()
/** O honorário h1 é do caso da Rita Moura (k6). */
const CASO_DO_HONORARIO: Record<string, string> = { h1: 'k6' }
const hojeSP = () => diaSP(new Date())
const situacaoComp = (c: CompDemo): Compartilhamento['situacao'] => {
  const p = PARCEIROS_DEMO.find((x) => x.id === c.parceiro)
  return c.revogadoEm ? 'revogado' : !p?.ativo ? 'inativo' : c.expiraEm && c.expiraEm < hojeSP() ? 'vencido' : 'ativo'
}
/** Casos que o parceiro da demonstração vê agora (com o termo aceito). */
const casosDoParceiroDemo = () => {
  const p = PARCEIROS_DEMO.find((x) => x.email === 'paulo@parceiro.exemplo.br')
  if (!p?.aceitouEm) return new Set<string>()
  return new Set(COMPART_DEMO.filter((c) => c.parceiro === p.id && situacaoComp(c) === 'ativo').map((c) => c.caso))
}
const HONORARIOS: (Omit<Honorario, 'recebido' | 'aReceber' | 'atrasado'> & { clienteId: string })[] = [
  { id: 'h1', clienteId: 'c1', tipo: 'misto', descricao: 'Auxílio-acidente: entrada + êxito', valorFixo: 3000, parcelas: 6, percentualExito: 30, status: 'ativo', criadoEm: '2026-09-01T12:00:00Z' },
]
const haDias = (n: number, h = 13) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10) + `T${String(h).padStart(2, '0')}:00:00Z`
/** Decisões da fila de triagem na demonstração (somem ao recarregar). */
const DECISOES_DEMO = new Map<number, DecisaoPublicacao>()
const PUBLICACOES: Publicacao[] = [
  { id: 1, quando: haDias(0), publicacao: true, titulo: 'Intimação', texto: 'Fica a parte autora intimada para, no prazo de 15 (quinze) dias, manifestar-se sobre o laudo pericial juntado no evento 32.', processoId: 'p1', numeroCnj: '50012345620264047212', clienteId: 'c1', cliente: 'Rita Moura', tarefa: { id: 'tp1', prazo: null, feita: false } },
  { id: 2, quando: haDias(1), publicacao: false, titulo: 'Juntada de laudo pericial', texto: null, processoId: 'p1', numeroCnj: '50012345620264047212', clienteId: 'c1', cliente: 'Rita Moura', tarefa: null },
  { id: 3, quando: haDias(2, 15), publicacao: true, titulo: 'Despacho', texto: 'Designo audiência de conciliação para 10/12, às 14h, por videoconferência. Intimem-se.', processoId: 'p2', numeroCnj: '00004567820265120001', clienteId: 'c2', cliente: 'Bruno Teixeira', tarefa: null },
  { id: 4, quando: haDias(6), publicacao: true, titulo: 'Sentença', texto: 'Julgo procedente o pedido para condenar o INSS a conceder o auxílio-acidente desde a cessação do auxílio-doença.', processoId: 'p3', numeroCnj: '50098765420254047212', clienteId: 'c3', cliente: 'José Lima', tarefa: { id: 'tp2', prazo: null, feita: true } },
]

const PROCESSOS_DEMO = [
  { id: 'p1', clienteId: 'c1', numeroCnj: '50012345620264047212', classe: 'Procedimento do Juizado Especial Cível', orgao: '1ª Vara Federal de Joaçaba', ativo: true },
  { id: 'p2', clienteId: 'c2', numeroCnj: '00004567820265120001', classe: 'Ação trabalhista', orgao: '2ª Vara do Trabalho de Exemplo', ativo: true },
  { id: 'p3', clienteId: 'c3', numeroCnj: '50098765420254047212', classe: 'Procedimento do Juizado Especial Cível', orgao: '1ª Vara Federal de Joaçaba', ativo: true },
]
const CLIENTES: ClienteResumo[] = [
  { id: 'c1', nome: 'Rita Moura', telefone: '49999110001', origem: 'site', desde: '2026-08-02T12:00:00Z' },
  { id: 'c2', nome: 'Bruno Teixeira', telefone: '49999110002', origem: 'whatsapp', desde: '2026-09-10T12:00:00Z' },
  { id: 'c3', nome: 'José Lima', telefone: null, origem: 'indicação', desde: '2026-05-21T12:00:00Z' },
  { id: 'c4', nome: 'Carla Mendes', telefone: '49999110004', origem: 'whatsapp', desde: '2026-10-01T12:00:00Z' },
  { id: 'c5', nome: 'Ana Ribeiro', telefone: '49999110005', origem: 'site', desde: '2026-07-15T12:00:00Z' },
  { id: 'c6', nome: 'Diego Alves', telefone: '49999110006', origem: 'whatsapp', desde: '2026-06-30T12:00:00Z' },
  { id: 'c7', nome: 'Lúcia Farias', telefone: '49999110007', origem: 'site', desde: '2026-11-03T12:00:00Z' },
  { id: 'c8', nome: 'Paula Nunes', telefone: '49999110008', origem: 'chatbot', desde: '2026-11-12T12:00:00Z' },
  { id: 'c9', nome: 'Sérgio Ramos', telefone: '49999110009', origem: 'site', desde: '2026-09-02T12:00:00Z' },
]

const RELATOS: Record<string, string> = {
  k6: 'Trabalhava como auxiliar de produção quando caiu da escada do setor, em 03/11/2024, e fraturou o punho direito. Ficou afastada pelo INSS até fevereiro de 2025. Voltou ao trabalho, mas não consegue mais carregar caixas nem fazer força com a mão direita.',
}
const W = { pasta: null, etiquetas: [] as string[], atualizadoEm: null }
const BIBLIOTECA: ItemBiblioteca[] = [
  { id: 'b1', tipo: 'modelo', titulo: 'Inicial de auxílio-acidente (JEF)', area: 'judicial', peca: 'Petição inicial', conteudo: 'MERITÍSSIMO JUÍZO DA __ VARA FEDERAL DE __\n\n{{cliente.nome}}, {{cliente.qualificacao}}…', link: null, arquivo: null, arquivoNome: 'inicial-auxilio-acidente.docx', tamanho: 48211, criadoPor: 'ana@silvaprado.exemplo.br', criadoEm: '2026-11-10T12:00:00Z', ...W, pasta: 'Auxílio-acidente', etiquetas: ['JEF', 'INSS'] },
  { id: 'b2', tipo: 'modelo', titulo: 'Kit do cliente (contrato, procuração, declaração)', area: null, peca: 'Kit do cliente', conteudo: null, link: null, arquivo: null, arquivoNome: 'kit-cliente.docx', tamanho: 61002, criadoPor: 'ana@silvaprado.exemplo.br', criadoEm: '2026-11-08T12:00:00Z', ...W, pasta: 'Atendimento' },
  { id: 'b3', tipo: 'modelo', titulo: 'Reclamação trabalhista: verbas rescisórias', area: 'trabalhista', peca: 'Petição inicial', conteudo: 'Modelo fictício para demonstração.', link: null, arquivo: null, arquivoNome: null, tamanho: null, criadoPor: 'rafael@silvaprado.exemplo.br', criadoEm: '2026-11-12T12:00:00Z', ...W },
  { id: 'b4', tipo: 'jurisprudencia', titulo: 'Tema exemplo: redução da capacidade em grau mínimo', area: 'judicial', peca: null, conteudo: 'Ementa fictícia para demonstração do sistema.', link: 'https://exemplo.br/precedente', arquivo: null, arquivoNome: null, tamanho: null, criadoPor: 'ana@silvaprado.exemplo.br', criadoEm: '2026-11-09T12:00:00Z', ...W, pasta: 'Auxílio-acidente', etiquetas: ['STJ'] },
  { id: 'b5', tipo: 'tese', titulo: 'Sequela que exige maior esforço na mesma função', area: 'judicial', peca: null, conteudo: '## Resumo\nLinha de argumentação fictícia para demonstração.\n\n## Quando usar\n- Sequela consolidada depois do acidente\n- O segurado voltou à mesma função, mas com **maior esforço**\n\n## Fundamento\nArt. 86 da Lei 8.213/91 (texto fictício de demonstração).', link: null, arquivo: null, arquivoNome: null, tamanho: null, criadoPor: 'ana@silvaprado.exemplo.br', criadoEm: '2026-11-11T12:00:00Z', ...W, pasta: 'Auxílio-acidente', etiquetas: ['INSS', 'perícia'], atualizadoEm: '2026-12-15T14:20:00Z' },
  { id: 'b6', tipo: 'procedimento', titulo: 'Checklist antes da perícia judicial', area: 'judicial', peca: null, conteudo: '1. Conferir data, hora e local da perícia\n2. Avisar o cliente 7 dias antes\n3. Separar exames e laudos recentes\n4. Enviar quesitos e indicar assistente técnico', link: null, arquivo: null, arquivoNome: null, tamanho: null, criadoPor: 'ana@silvaprado.exemplo.br', criadoEm: '2026-12-01T12:00:00Z', ...W, pasta: 'Rotina da equipe', etiquetas: ['perícia'] },
]
const VERSOES_WIKI: Record<string, VersaoWiki[]> = {
  b5: [{ id: 'v1', titulo: 'Sequela que exige maior esforço na mesma função', tipo: 'tese', conteudo: 'Primeira versão fictícia da tese.', arquivoNome: null, salvoPor: 'ana@silvaprado.exemplo.br', salvoEm: '2026-11-11T12:00:00Z' }],
}
const CONECTORES_DEMO: EstadoConector[] = []
function novoConectorDemo(id: EstadoConector['conector']): EstadoConector {
  return { conector: id, ativo: false, config: {}, temSegredo: false, final: null, temWebhook: false, ultimoTesteEm: null, ultimoTesteOk: null, ultimoTesteMsg: null, ultimaCapturaEm: null, ultimaCapturaMsg: null }
}
const INTEGRACOES: Integracao[] = [
  { servico: 'claude', ativo: false, modo: null, limiteMensal: null, temChave: false, chaveFinal: null, configuradoEm: null, configuradoPor: null },
  { servico: 'zapsign', ativo: false, modo: 'um_clique', limiteMensal: null, temChave: false, chaveFinal: null, configuradoEm: null, configuradoPor: null },
  { servico: 'google_drive', ativo: false, modo: null, limiteMensal: null, temChave: false, chaveFinal: null, configuradoEm: null, configuradoPor: null },
  ...(['escavador', 'judit', 'clicksign', 'd4sign', 'asaas'] as const).map((servico) => ({ servico, ativo: false, modo: null, limiteMensal: null, temChave: false, chaveFinal: null, configuradoEm: null, configuradoPor: null })),
]
const MENSAGENS_ETAPA: Record<string, string> = {}
const PAINEL_INSS: ItemPainelInss[] = [
  { protocolo: '1234567890', servico: 'Auxílio-Acidente', situacao: 'Exigência', caso: 'demo-c1', cliente: 'Paulo Henrique Dias', ultimoTipo: 'exigencia', ultimoTexto: 'Apresentar a CAT e o laudo do acidente no prazo de 30 dias.', ultimoQuando: null, paradoDias: 5, exigencias: 1 },
  { protocolo: '9876543210', servico: 'Aposentadoria por Idade Rural', situacao: 'Em análise', caso: null, cliente: null, ultimoTipo: 'situacao', ultimoTexto: 'Em análise', ultimoQuando: null, paradoDias: 61, exigencias: 0 },
  { protocolo: '5556667778', servico: 'Benefício Assistencial (BPC)', situacao: 'Concluída', caso: 'demo-c2', cliente: 'Carla Mendes', ultimoTipo: 'decisao', ultimoTexto: 'Benefício concedido.', ultimoQuando: null, paradoDias: 2, exigencias: 0 },
]
const ROTEIRO_DEMO: { atual: Roteiro | null } = { atual: null }
const CATALOGO: Array<Omit<Agente, 'ativo' | 'etapas' | 'modeloId' | 'modeloTitulo' | 'parametros' | 'ordem' | 'bloqueioBasico' | 'bloqueioCompleto'>> = [
  { agente: 'conferente_dados', nome: 'Conferente de dados', descricao: 'Quando o caso entra na etapa escolhida, confere relato, dados do benefício ou da área e checklist. Se faltar algo, cria uma tarefa dizendo exatamente o quê.', areas: null, precisa: [], usaModelo: false, semCusto: true, modoBasico: true },
  { agente: 'pedido_documentos', nome: 'Pedido de documentos', descricao: 'Quando o caso entra na etapa escolhida, cria uma tarefa com os documentos que faltam e a mensagem pronta para enviar ao cliente. Nada é enviado sozinho.', areas: null, precisa: [], usaModelo: false, semCusto: true, modoBasico: true },
  { agente: 'acompanhamento', nome: 'Acompanhamento', descricao: 'Quando o caso entra na etapa escolhida, agenda uma tarefa de retorno em alguns dias úteis, para o caso não ficar parado.', areas: null, precisa: [], usaModelo: false, semCusto: true, modoBasico: true },
  { agente: 'triagem', nome: 'Triagem', descricao: 'Modo básico: quando o caso entra na etapa, monta o quadro do que tem e do que falta (dados e documentos) e cria a tarefa. Modo completo, com a IA própria: lê o relato e aponta se o caso parece viável. A decisão é do advogado.', areas: null, precisa: ['claude', 'relato'], usaModelo: false, semCusto: false, modoBasico: true },
  { agente: 'leitora', nome: 'Leitora de documentos', descricao: 'Extrai de laudos, exames e atestados as datas, CID, sequela e médico, montando a linha do tempo clínica do caso.', areas: null, precisa: ['claude'], usaModelo: false, semCusto: false, modoBasico: false },
  { agente: 'cnis', nome: 'Analista de CNIS', descricao: 'Confere qualidade de segurado, carência, vínculo na data do fato e lacunas de contribuição.', areas: ['administrativo', 'judicial'], precisa: ['claude'], usaModelo: false, semCusto: false, modoBasico: false },
  { agente: 'redatora', nome: 'Redatora', descricao: 'Quando o caso chega à etapa escolhida com dados e checklist completos, escreve o rascunho a partir do modelo e das teses da Biblioteca. Vai para revisão em Peças; o protocolo só sai depois da sua aprovação.', areas: null, precisa: ['claude', 'relato', 'modelo'], usaModelo: true, semCusto: false, modoBasico: false },
  { agente: 'quesitos', nome: 'Quesitos periciais', descricao: 'Prepara quesitos citando a documentação médica com datas, no padrão do escritório.', areas: ['administrativo', 'judicial', 'trabalhista'], precisa: ['claude', 'modelo'], usaModelo: true, semCusto: false, modoBasico: false },
  { agente: 'laudo', nome: 'Análise de laudo', descricao: 'Compara o laudo pericial com os documentos do caso e prepara a base da manifestação ou impugnação.', areas: ['judicial', 'trabalhista'], precisa: ['claude'], usaModelo: false, semCusto: false, modoBasico: false },
  { agente: 'conferente', nome: 'Conferente', descricao: 'Revisa toda minuta: destaca citação que não está na Biblioteca, dado que não bate com o caso e formatação fora do padrão.', areas: null, precisa: ['claude'], usaModelo: false, semCusto: false, modoBasico: false },
  { agente: 'mensageira', nome: 'Mensageira', descricao: 'Modo básico: deixa pronta numa tarefa a mensagem-padrão da etapa, já com o nome do cliente. Modo completo, com a IA própria: escreve a atualização em linguagem simples. Nada sai sem um clique da equipe.', areas: null, precisa: ['claude'], usaModelo: false, semCusto: false, modoBasico: true },
  { agente: 'intimacoes', nome: 'Leitor de intimações', descricao: 'Transforma publicações e movimentações em tarefas com prazo sugerido, para alguém da equipe conferir.', areas: null, precisa: ['claude'], usaModelo: false, semCusto: false, modoBasico: false },
  { agente: 'organizadora', nome: 'Organizadora de pastas', descricao: 'Nomeia arquivos com data aaaa_mm_dd e organiza documentos constitutivos e por benefício.', areas: null, precisa: [], usaModelo: false, semCusto: true, modoBasico: false },
  { agente: 'verbas', nome: 'Cálculo de verbas', descricao: 'Monta a planilha de verbas rescisórias a partir dos dados do contrato (fórmulas fixas, sem IA).', areas: ['trabalhista'], precisa: [], usaModelo: false, semCusto: true, modoBasico: false },
]
const CONFIG_AGENTES: Record<string, { ativo: boolean; etapas: string[]; modeloId: string | null; ordem?: number; parametros: Record<string, unknown> }> = {}

const EQUIPE: Pessoa[] = [
  { email: 'ana@silvaprado.exemplo.br', nome: 'Ana Prado' }, { email: 'rafael@silvaprado.exemplo.br', nome: 'Rafael Souza' },
  { email: 'marcos@silvaprado.exemplo.br', nome: 'Marcos Lima' }, { email: 'julia@silvaprado.exemplo.br', nome: 'Júlia Reis' },
]
const MENCOES_DEMO: Mencao[] = [
  { id: 'mc1', origem: 'tarefa', origemId: 't2', de: 'rafael@silvaprado.exemplo.br', deNome: 'Rafael Souza', titulo: 'Contestação', trecho: 'Minuta pronta na pasta. @anaprado revisa a parte das horas extras antes de protocolar?', criadoEm: new Date(Date.now() - 25 * 6e4).toISOString(), lidaEm: null },
  { id: 'mc2', origem: 'caso', origemId: 'k2', de: 'julia@silvaprado.exemplo.br', deNome: 'Júlia Reis', titulo: 'Carla Mendes · trabalhista', trecho: 'Documentos conferidos. @anaprado pode passar para a petição.', criadoEm: new Date(Date.now() - 20 * 3600e3).toISOString(), lidaEm: null },
  { id: 'mc3', origem: 'conversa', origemId: 'cv-equipe', de: 'marcos@silvaprado.exemplo.br', deNome: 'Marcos Lima', titulo: 'Equipe Silva & Prado', trecho: '@anaprado a perícia do Paulo foi remarcada para quinta às 14h.', criadoEm: new Date(Date.now() - 2 * 864e5).toISOString(), lidaEm: new Date(Date.now() - 2 * 864e5).toISOString() },
]
let TAREFAS: Array<Tarefa & { status: string }> | null = null
let DIST_DEMO: Omit<Distribuicao, 'pessoas' | 'agora' | 'expediente'> & { pessoas: Array<Pick<Distribuicao['pessoas'][number], 'email' | 'incluida' | 'horario'>> } | null = null
function distribuicaoDemo(): Distribuicao {
  const abertas = (email: string) => LEADS.filter((l) => l.responsavel === email && ['novo', 'conversa', 'proposta'].includes(l.etapa)).length
  const salvo = DIST_DEMO
  const ordem = salvo ? [...salvo.pessoas.map((p) => p.email), ...EQUIPE.map((p) => p.email).filter((e) => !salvo.pessoas.some((p) => p.email === e))] : EQUIPE.map((p) => p.email)
  const pessoas = ordem.map((email) => {
    const s = salvo?.pessoas.find((p) => p.email === email)
    return { email, nome: EQUIPE.find((p) => p.email === email)?.nome ?? email, incluida: salvo ? !!s?.incluida : true, horario: s?.horario ? { ...s.horario, dias: [...s.horario.dias] } : null, abertas: abertas(email) }
  })
  const base = salvo ?? { configurado: false, modo: 'carga' as const, retornoDias: 90, ultimo: null }
  // Expediente do escritório: o mesmo do Horário de acesso (hiadv65).
  const ex = HORARIO_DEMO.expediente
  const expediente = { dias: [...ex.dias] as number[], inicio: ex.inicio, fim: ex.fim }
  return { ...base, expediente, pessoas, agora: base.configurado ? escolher({ ...base, expediente, pessoas }, new Date()) : null }
}

// Automações prontas da demonstração: nascem pausadas; a simulação mostra exemplos fictícios e nada é criado.
type EstadoAuto = { ativo: boolean; parametros: Parametros; simuladaEm: string | null; simuladaParametros: Parametros | null; simuladaTotal: number | null; ligadaEm: string | null; ligadaPor: string | null }
const AUTOMACOES_DEMO: Record<string, EstadoAuto> = {}
const EXEMPLOS_AUTO: Record<string, { titulo: string; detalhe: string }[]> = {
  pericia_preparo: [{ titulo: 'Preparar a perícia · Rita Moura', detalhe: 'Preparo criado com o roteiro de sempre.' }],
  audiencia_preparo: [{ titulo: 'Preparar a audiência · Bruno Teixeira', detalhe: 'Preparo criado com o roteiro de sempre.' }],
  caso_parado: [{ titulo: 'Revisar caso parado · Paula Nunes', detalhe: 'O caso está em "Análise de documentos" sem movimento há 34 dias.' }],
  prazo_fatal_perto: [{ titulo: 'Conferir prazo fatal · Contestação', detalhe: 'O prazo fatal é amanhã e a tarefa ainda está aberta (responsável: Rafael Souza).' }],
  caso_novo_conferir: [{ titulo: 'Conferir dados e documentos · Lúcia Farias', detalhe: 'Caso novo em "Triagem". Confira os dados do cliente e os documentos antes de seguir.' }],
  atendimento_sem_resposta: [{ titulo: 'Responder atendimento · Contato do site', detalhe: 'O contato espera resposta há 26 horas.' }],
  honorario_vencido: [{ titulo: 'Cobrar parcela · Carla Mendes', detalhe: 'Mensagem pronta para revisar e enviar (nada é enviado sozinho): Olá, Carla! Lembramos que a parcela 2/6, de R$ 450,00, venceu há 4 dias. Se já pagou, desconsidere.' }],
  cliente_sem_novidade: [{ titulo: 'Atualizar o cliente · José Lima', detalhe: 'Mensagem pronta para revisar e enviar (nada é enviado sozinho): Olá, José! Passando para contar que o seu caso segue na etapa "Aguardando perícia".' }],
  beneficio_concedido: [{ titulo: 'Conferir implantação e cálculo · Rita Moura', detalhe: 'O caso chegou em "Concedido". Confira a implantação, a DIB e o cálculo dos atrasados.' }],
  caso_concluido: [],
}
function tarefasDemo() {
  TAREFAS ??= [
    { id: 't1', titulo: 'Pedir CTPS ao cliente', detalhe: 'Carla Mendes · trabalhista', prazo: dia(-2), fatal: false, responsavel: EQUIPE[2].email, status: 'aberta' },
    { id: 't2', titulo: 'Contestação', detalhe: 'Bruno Teixeira x Metalúrgica Alfa', prazo: dia(-1), fatal: true, responsavel: EQUIPE[1].email, status: 'aberta' },
    { id: 't3', titulo: 'Manifestação sobre o laudo', detalhe: 'José Lima · previdenciário', prazo: dia(0), fatal: true, responsavel: EQUIPE[0].email, status: 'aberta', conferidoPor: EQUIPE[1].email, conferidoEm: new Date(Date.now() - 86400000).toISOString() },
    { id: 't4', titulo: 'Conferir documentos recebidos', detalhe: 'Paula Nunes', prazo: dia(0), fatal: false, responsavel: EQUIPE[3].email, status: 'aberta' },
    { id: 't5', titulo: 'Recurso ordinário', detalhe: 'Diego Alves x Comércio Beta', prazo: fatalDemo(4), fatal: true, responsavel: EQUIPE[1].email, status: 'aberta' },
    { id: 't6', titulo: 'Calcular verbas rescisórias', detalhe: 'Lúcia Farias', prazo: dia(12), fatal: false, responsavel: EQUIPE[0].email, status: 'aberta' },
    { id: 't7', titulo: 'Organizar pasta do cliente', detalhe: 'Marcos Dias', prazo: null, fatal: false, responsavel: null, status: 'aberta' },
    { id: 'tp1', titulo: 'Manifestação sobre o laudo · Rita Moura', detalhe: 'Intimação: manifestar-se sobre o laudo pericial juntado no evento 32 (15 dias).', prazo: diasUteisDemo(dia(0), 15), fatal: true, responsavel: EQUIPE[0].email, status: 'aberta' },
    { id: 't8', titulo: 'Pedir exames atualizados · Rita Moura', detalhe: 'Levar para a perícia: raio-x do punho e laudo do ortopedista.', prazo: dia(1), fatal: false, responsavel: EQUIPE[3].email, status: 'aberta' },
    { id: 't9', titulo: 'Conferir CNIS · Rita Moura', detalhe: null, prazo: dia(-8), fatal: false, responsavel: EQUIPE[2].email, status: 'feita' },
    { id: 't10', titulo: 'Decisão: analisar e avisar a cliente · Rita Moura', detalhe: 'Lançada antes de ligar ao caso: abra e use "Ligar a um caso".', prazo: dia(3), fatal: false, responsavel: EQUIPE[0].email, status: 'aberta' },
    { id: 't11', titulo: 'Juntar substabelecimento · Bruno Teixeira', detalhe: null, prazo: dia(5), fatal: false, responsavel: EQUIPE[2].email, status: 'arquivada' },
    { id: 't12', titulo: 'Cobrar honorários iniciais · Sérgio Ramos', detalhe: null, prazo: null, fatal: false, responsavel: EQUIPE[0].email, status: 'arquivada' },
    { id: 't13', titulo: 'Agendar reunião de fechamento · Sérgio Ramos', detalhe: null, prazo: null, fatal: false, responsavel: EQUIPE[0].email, status: 'arquivada' },
  ]
  for (const t of TAREFAS) {
    t.casoId ??= CASO_DA_TAREFA[t.id] ?? null; t.tipoId ??= TIPO_DA_TAREFA[t.id] ?? null
    // prazos fatais da demonstração com o prazo interno padrão (2 dias úteis antes); t3 fica só com o fatal
    if (t.fatal && t.prazo && t.interno === undefined) t.interno = t.id === 't3' ? null : prazoInterno(t.prazo, 2, '0000-01-01')
  }
  return TAREFAS
}

const TIPOS_TAREFA: TipoTarefa[] = [
  ['Conferir', 1, false, null], ['Manifestação', null, true, 'Prazo processual: confira a contagem na calculadora de prazos.'], ['Contestação', null, true, 'Prazo processual: confira a contagem na calculadora de prazos.'],
  ['Recurso', null, true, 'Prazo processual: confira a contagem na calculadora de prazos.'], ['Pedir documentos', 2, false, 'Documentos a pedir ao cliente:'], ['Protocolar', 1, false, null],
  ['Diligência', 3, false, 'Onde, o quê e com quem:'], ['Preparar perícia', 5, false, 'Quesitos, documentos médicos e orientação ao cliente.'], ['Preparar audiência', 5, false, 'Testemunhas, documentos e orientação ao cliente.'],
  ['Ligar para o cliente', 1, false, null], ['Cálculo', 3, false, null],
].map(([nome, dias, processual, modelo], i) => ({ id: `tt${i + 1}`, nome: nome as string, prazoDias: dias as number | null, responsavel: null, modelo: modelo as string | null, processual: processual as boolean, ativo: true, ordem: (i + 1) * 10 }))
/** Os três modelos padrão do hiadv62 (Perícia, Exigência do INSS, Petição inicial). */
const passo = (tipoId: string | null, titulo: string | null, dias: number, prioridade: PassoSequencia['prioridade'], detalhe: string | null = null): PassoSequencia => ({ tipoId, titulo, dias, prioridade, responsavel: null, detalhe })
const SEQUENCIAS: Sequencia[] = [
  { id: 'sq1', nome: 'Perícia', referencia: 'Data da perícia', ativo: true, ordem: 10, passos: [
    passo('tt10', 'Avisar o cliente da perícia', -10, 'alta', 'Data, hora, local e o que levar.'), passo('tt5', 'Pedir laudos e exames atualizados', -10, 'alta'),
    passo('tt8', null, -5, 'alta'), passo('tt10', 'Confirmar presença na perícia', -1, 'normal'), passo('tt1', 'Conferir como foi a perícia', 1, 'normal'),
    passo('tt1', 'Conferir se o laudo foi juntado', 20, 'normal')] },
  { id: 'sq2', nome: 'Exigência do INSS', referencia: 'Ciência da exigência', ativo: true, ordem: 20, passos: [
    passo('tt1', 'Ler a exigência e listar o que o INSS pediu', 0, 'alta', 'Confira o prazo na carta de exigência.'), passo('tt5', 'Pedir ao cliente os documentos da exigência', 1, 'alta'),
    passo('tt10', 'Cobrar os documentos que faltam', 7, 'normal'), passo('tt6', 'Cumprir a exigência no Meu INSS', 20, 'alta'), passo('tt1', 'Conferir se a exigência foi baixada', 25, 'normal')] },
  { id: 'sq3', nome: 'Petição inicial', referencia: 'Início', ativo: true, ordem: 30, passos: [
    passo('tt5', 'Pedir os documentos da inicial', 0, 'alta'), passo('tt1', 'Conferir CNIS e documentos', 2, 'normal'), passo('tt11', 'Calcular o valor da causa', 5, 'normal'),
    passo(null, 'Redigir a petição inicial', 7, 'alta'), passo('tt1', 'Revisar a petição inicial', 9, 'normal'), passo('tt6', 'Protocolar a petição inicial', 10, 'alta')] },
]
const SEQ_APLICADAS = new Set<string>()
const TIPO_DA_TAREFA: Record<string, string> = { t1: 'tt5', t2: 'tt3', t3: 'tt2', t4: 'tt1', t5: 'tt4', t6: 'tt11', tp1: 'tt2', t8: 'tt5', t9: 'tt1' }

/** Vínculo tarefa → caso no modo demonstração (hiadv51). t7 é tarefa solta do cliente, sem caso. */
const CASO_DA_TAREFA: Record<string, string> = { t1: 'k2', t2: 'k1', t3: 'k8', t4: 'k7', t5: 'k4', t6: 'k5', tp1: 'k6', t8: 'k6', t9: 'k6' }
/** Quando cada tarefa demo foi criada (dias atrás) e concluída. */
const CRIADA_HA: Record<string, number> = { t1: 6, t2: 9, t3: 5, t4: 2, t5: 3, t6: 1, t7: 10, tp1: 0, t8: 4, t9: 15, t10: 20 }
const PROCESSO_DO_CASO: Record<string, string> = { k6: 'p1', k1: 'p2', k8: 'p3' }
// Só na carteira da prévia: um processo encerrado e um parado, para as abas terem o que mostrar.
// Fatais passados da prévia: [pessoa (índice de EQUIPE), há quantos dias venceu, dias de atraso na conclusão (negativo = antes; null = ainda aberto)].
const FATAIS_HISTORICO_DEMO: [number, number, number | null][] = [
  [0, 4, -1], [0, 9, 0], [0, 15, -2], [0, 22, -1], [0, 31, 0], [0, 47, -3], [0, 60, 2],
  [1, 6, -1], [1, 12, 1], [1, 18, -2], [1, 26, null], [1, 40, 0],
  [2, 5, 0], [2, 14, -1], [2, 33, -1], [3, 8, -2], [3, 20, 0],
]
const CARTEIRA_EXTRA_DEMO = [
  { id: 'p4', clienteId: 'c5', numeroCnj: '00007891220245120002', classe: 'Ação trabalhista', orgao: '1ª Vara do Trabalho de Exemplo', ativo: false, resultado: 'Acordo homologado' as string | null, novidade: haDias(40) as string | null },
  { id: 'p5', clienteId: 'c4', numeroCnj: '50034567820254047212', classe: 'Procedimento do Juizado Especial Cível', orgao: '1ª Vara Federal de Joaçaba', ativo: true, resultado: null as string | null, novidade: haDias(95) as string | null },
]

const SUB_DEMO: Record<string, string> = {
  t1: 'Trabalhista · Carla Mendes', t2: 'Trabalhista · Bruno Teixeira x Metalúrgica Alfa', t3: 'Previdenciário · José Lima', t4: 'Previdenciário · Paula Nunes',
  t5: 'Trabalhista · Diego Alves x Comércio Beta', t6: 'Trabalhista · Lúcia Farias', t7: 'Previdenciário · Marcos Dias',
}

function dia(n: number): string {
  return diaSP(new Date(Date.now() + n * 86400000))
}

/** Na prévia, o que não conta no prazo: fim de semana, feriados nacionais, Carnaval e o recesso forense
 *  de 20/12 a 20/01 (CPC, art. 220). O servidor de verdade usa a tabela de feriados do escritório. */
function naoContaDemo(d: Date): boolean {
  const iso = d.toISOString().slice(0, 10), md = iso.slice(5)
  return d.getUTCDay() === 0 || d.getUTCDay() === 6 || md >= '12-20' || md <= '01-20' || feriadoNacional(iso) !== null
}
/** Prazo fatal da prévia daqui a `n` dias, empurrado para o próximo dia que conta. */
function fatalDemo(n: number): string {
  const d = new Date(`${dia(n)}T12:00:00Z`)
  while (naoContaDemo(d)) d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}
/** Fim de um prazo de `n` dias úteis contados a partir do dia seguinte a `inicio` (aaaa-mm-dd). */
export function diasUteisDemo(inicio: string, n: number): string {
  const d = new Date(`${inicio}T12:00:00Z`)
  let k = 0
  while (k < n) { d.setUTCDate(d.getUTCDate() + 1); if (!naoContaDemo(d)) k++ }
  return d.toISOString().slice(0, 10)
}

// Peritos da prévia: nomes, CRMs e varas FICTÍCIOS (marcados "Demo"); nada de perito real.
const PERITOS_DEMO: Perito[] = [
  { id: 'pe1', nome: 'Carla Demo Ribas', crm: '90001', crmUf: 'SC', rqe: '90011', especialidades: ['ortopedia'], atuacao: '1ª Vara Federal de Joaçaba', observacao: null, ativo: true, pericias: 0 },
  { id: 'pe2', nome: 'Bruno Demo Faria', crm: '90002', crmUf: 'SC', rqe: null, especialidades: ['medicina_trabalho'], atuacao: '1ª Vara Federal de Joaçaba; Vara Única de Capinzal', observacao: 'Costuma marcar perícias às 8h.', ativo: true, pericias: 0 },
  { id: 'pe3', nome: 'Sílvia Demo Prates', crm: '90003', crmUf: 'SC', rqe: '90033', especialidades: ['psiquiatria'], atuacao: 'Vara Única de Capinzal', observacao: null, ativo: true, pericias: 0 },
]
const V1 = '1ª Vara Federal de Joaçaba', V2 = 'Vara Única de Capinzal'
/** Histórico fictício para o painel: perícias antigas com laudo. */
const HIST_PERITOS: LinhaPerito[] = [
  { id: 'h1', peritoId: 'pe1', vara: V1, dataHora: `${dia(-160)}T12:00:00Z`, casoId: null, cliente: 'Carla Mendes', cids: ['S82.1'], entregueEm: dia(-139), conclusao: 'favoravel', avaliacao: { respondeu_quesitos: true, examinou_membro: true, conclusao_coerente: true, considerou_exames: true, analisou_profissao: true }, impugnacao: 'nao_impugnado' },
  { id: 'h2', peritoId: 'pe1', vara: V1, dataHora: `${dia(-120)}T12:00:00Z`, casoId: null, cliente: 'Diego Alves', cids: ['S62.3'], entregueEm: dia(-101), conclusao: 'parcial', avaliacao: { respondeu_quesitos: true, examinou_membro: true, conclusao_coerente: false, considerou_exames: true, analisou_profissao: false }, impugnacao: 'rejeitada' },
  { id: 'h3', peritoId: 'pe1', vara: V1, dataHora: `${dia(-70)}T12:00:00Z`, casoId: null, cliente: 'Lúcia Farias', cids: ['M75.1'], entregueEm: dia(-48), conclusao: 'favoravel', avaliacao: { respondeu_quesitos: true, examinou_membro: true, conclusao_coerente: true, considerou_exames: true, analisou_profissao: true }, impugnacao: 'nao_impugnado' },
  { id: 'h4', peritoId: 'pe2', vara: V1, dataHora: `${dia(-150)}T12:00:00Z`, casoId: null, cliente: 'Ana Ribeiro', cids: ['S82.1'], entregueEm: dia(-105), conclusao: 'desfavoravel', avaliacao: { respondeu_quesitos: false, examinou_membro: false, conclusao_coerente: false, considerou_exames: false, analisou_profissao: true }, impugnacao: 'acolhida' },
  { id: 'h5', peritoId: 'pe2', vara: V2, dataHora: `${dia(-100)}T12:00:00Z`, casoId: null, cliente: 'Paula Nunes', cids: ['M54.5'], entregueEm: dia(-62), conclusao: 'desfavoravel', avaliacao: { respondeu_quesitos: true, examinou_membro: false, conclusao_coerente: false, considerou_exames: true, analisou_profissao: false }, impugnacao: 'rejeitada' },
  { id: 'h6', peritoId: 'pe2', vara: V2, dataHora: `${dia(-45)}T12:00:00Z`, casoId: null, cliente: 'Carla Mendes', cids: ['S92.0'], entregueEm: dia(-10), conclusao: 'parcial', avaliacao: { respondeu_quesitos: true, examinou_membro: true, conclusao_coerente: false, considerou_exames: false, analisou_profissao: false }, impugnacao: 'pendente' },
  { id: 'h7', peritoId: 'pe3', vara: V2, dataHora: `${dia(-90)}T12:00:00Z`, casoId: null, cliente: 'Diego Alves', cids: ['F32.2'], entregueEm: dia(-76), conclusao: 'favoravel', avaliacao: { respondeu_quesitos: true, examinou_membro: true, conclusao_coerente: true, considerou_exames: true, analisou_profissao: true }, impugnacao: 'nao_impugnado' },
]
/** Fichas das perícias da Agenda da prévia (p2 judicial com perito do trabalho e CID ortopédico: mostra o aviso). */
const FICHAS_PERICIA: Record<string, PericiaFicha> = {
  p1: { id: 'p1', tipo: 'medica', dataHora: `${dia(0)}T12:30:00Z`, status: 'agendada', casoId: 'k6', area: 'administrativo', peritoId: null, vara: null, justica: null, cids: ['S82.1'], cidsSugeridos: [], nomeacaoIntimadaEm: null, preparo: { orientado: true, exames: true }, preparoAuto: {}, laudoEntregueEm: null, laudoIntimadoEm: null, conclusao: null, avaliacao: {}, impugnacao: null, tarefas: [] },
  p2: { id: 'p2', tipo: 'medica', dataHora: `${dia(3)}T16:15:00Z`, status: 'agendada', casoId: 'k8', area: 'judicial', peritoId: 'pe2', vara: V1, justica: 'federal', cids: ['S82.1', 'M23.2'], cidsSugeridos: [], nomeacaoIntimadaEm: dia(-4), preparo: {}, preparoAuto: { quesitos: 'Tarefa concluída', exames: 'Ressonância do joelho.pdf' }, laudoEntregueEm: null, laudoIntimadoEm: null, conclusao: null, avaliacao: {}, impugnacao: null, tarefas: [] },
  p0: { id: 'p0', tipo: 'medica', dataHora: `${dia(-5)}T13:00:00Z`, status: 'realizada', casoId: 'k1', area: 'judicial', peritoId: 'pe1', vara: V1, justica: 'federal', cids: ['S62.3'], cidsSugeridos: [], nomeacaoIntimadaEm: dia(-40), preparo: { quesitos: true, assistente: true, orientado: true, exames: true, laudos: true, receitas: true, cat: true }, preparoAuto: {}, laudoEntregueEm: null, laudoIntimadoEm: null, conclusao: null, avaliacao: {}, impugnacao: null, tarefas: [] },
}
const CLIENTE_PERICIA: Record<string, string> = { p0: 'Bruno Teixeira', p1: 'Rita Moura', p2: 'José Lima' }
const fichaDemo = (id: string): PericiaFicha => {
  const f = FICHAS_PERICIA[id]
  if (!f) throw new Error('Perícia não encontrada.')
  return f
}

function ler(): boolean { try { return sessionStorage.getItem('hiadv-demo') === '1' } catch { return false } }
function gravar(v: boolean) { try { if (v) sessionStorage.setItem('hiadv-demo', '1'); else sessionStorage.removeItem('hiadv-demo') } catch { /* sem armazenamento */ } }

const PACOTES_DEMO = [
  { slug: 'previdenciario', nome: 'Previdenciário', descricao: 'Roteiros de requerimentos, petições, quesitos, impugnações, réplica, recursos e análises.', areas: ['administrativo', 'judicial'], itens: 3, adicionados: 0, titulos: ['Requerimento de auxílio-acidente', 'Petição inicial de auxílio-acidente', 'Quesitos médicos de auxílio-acidente'] },
  { slug: 'trabalhista', nome: 'Trabalhista', descricao: 'Roteiros de inicial, verbas rescisórias, réplica, audiência e recursos.', areas: ['trabalhista'], itens: 2, adicionados: 0, titulos: ['Petição inicial de reclamação trabalhista', 'Recurso ordinário'] },
]
const PREPAROS = new Set<string>()
const DOS_PACOTES = new Map<string, Set<string>>()
const IGNORADOS = new Set<string>()
const RESOLVIDAS = new Set<number>()
const DUPLICADOS: ParDuplicado[] = [{ a: { id: 'c1', nome: 'Paulo Henrique Dias', telefone: '49999110001', cpf: '52998224725', codigo: '02739', desde: '2026-08-02T12:00:00Z' }, b: { id: 'c9', nome: 'Paulo Henrique Dias', telefone: '49999110001', cpf: null, codigo: null, desde: '2026-11-20T12:00:00Z' }, motivos: ['mesmo telefone', 'mesmo nome'] }]
const FALHAS: Falha[] = [{ id: 1, casoId: 'k3', cliente: 'Rosa Maria Lima', area: 'judicial', etapa: 'fazendo inicial', origem: 'Agente', detalhe: 'Agente interno não concluiu: modelo da petição não encontrado na Biblioteca', em: '2026-11-20T14:05:00Z' }]
let REGRAS_DEMO: RegrasAtencao = { ...REGRAS_PADRAO }

const DEMO_PV: { chamados: Chamado[]; feitos: Implantacao['feitos']; dados: DadosCobranca | null; cobrancas: Cobranca[] } = {
  chamados: [{ id: 'ch-1', escritorio: 'demo', escritorioNome: 'Silva & Prado Advocacia', assunto: 'Como cadastro o feriado municipal?', categoria: 'duvida', status: 'respondido', abertoPor: 'ana.prado@silvaprado.exemplo.br',
    criadoEm: '2026-12-01T13:00:00Z', prazoResposta: '2026-12-01T19:00:00Z', respondidoEm: '2026-12-01T15:10:00Z', resolvidoEm: null,
    mensagens: [{ autor: 'ana.prado@silvaprado.exemplo.br', hiadv: false, texto: 'Como cadastro o feriado municipal da comarca?', em: '2026-12-01T13:00:00Z' }, { autor: 'deividy@hiadv', hiadv: true, texto: 'Em Configurações > Escritório > Feriados da comarca.', em: '2026-12-01T15:10:00Z' }] }],
  feitos: { 'd1-reuniao': { em: '2026-12-01T12:00:00Z', por: 'demo' }, 'd1-dados': { em: '2026-12-01T12:30:00Z', por: 'demo' } },
  dados: null, cobrancas: [],
}

const FERIADOS_LOCAIS_DEMO: { id: string; dia: string; nome: string }[] = [{ id: 'fl-1', dia: '2027-02-24', nome: 'Aniversário da cidade (exemplo)' }]

/** Lembretes ao cliente na demonstração: WhatsApp conectado, lembretes ainda desligados. */
const LEMBRETES_DEMO: ConfigLembretes = { whatsapp: false, modelo: MODELO_PADRAO, idioma: 'pt_BR', alteradoPor: null, alteradoEm: null, whatsappConectado: true, clientesAceitaram: 3, enviados30d: 0, falhas30d: 0, provedor: 'conversapp', conversappCanal: null, conversappFinal: null }

export function criarApiDemo(): Api {
  let logado = ler()
  let atual = 'demo-sp'
  const ouvintes = new Set<(v: boolean) => void>()
  const avisar = () => ouvintes.forEach((f) => f(logado))

  let chaveInss: import('./inss').ChaveInss = { ativa: false }
  let geridFaixa = 0
  const minutasDemo: Minuta[] = [{
    id: 'mn1', casoId: 'k2', cliente: 'Carla Mendes', titulo: 'Petição inicial trabalhista · Carla Mendes', status: 'rascunho', criadoEm: new Date().toISOString(),
    aprovadoPor: null, aprovadoEm: null, protocoloNumero: null, protocoloEm: null, protocoloMsg: null, faltas: ['comarca'],
    texto: 'MERITÍSSIMO JUÍZO DA VARA DO TRABALHO DE [completar: comarca]\n\nCARLA MENDES, já qualificada, por seus advogados, vem propor RECLAMAÇÃO TRABALHISTA, pelos fatos e fundamentos a seguir.\n\n(Rascunho de demonstração: dados fictícios.)',
  }]
  const minuta = (id: string) => { const m = minutasDemo.find((x) => x.id === id); if (!m) throw new Error('Peça não encontrada.'); return m }
  return {
    async minutas(casoId) { return minutasDemo.filter((m) => m.status !== 'descartada' && (!casoId || m.casoId === casoId)).map((m) => ({ ...m })) },
    async redatoraGerar() { throw new Error('Na demonstração a Redatora não chama a IA. Veja o exemplo em Peças.') },
    async minutaSalvar(id, texto) { const m = minuta(id); if (!podeEditar(m.status)) throw new Error('Esta peça não pode mais ser editada.'); Object.assign(m, { texto, faltas: faltasDoTexto(texto), status: 'rascunho', aprovadoPor: null, aprovadoEm: null }) },
    async minutaAprovar(id) { const m = minuta(id); if (!podeAprovar(m)) throw new Error('Complete os trechos marcados antes de aprovar.'); Object.assign(m, { status: 'aprovada', aprovadoPor: 'demo@hiadv', aprovadoEm: new Date().toISOString() }) },
    async minutaDescartar(id) { minuta(id).status = 'descartada' },
    async minutaProtocoloResumo(id) { const m = minuta(id); if (!podeProtocolar(m.status)) throw new Error('Aprove a peça antes de encaminhar.'); return { titulo: m.titulo, cliente: m.cliente, processo: null, destino: 'hook.make.com (exemplo)', sistema: 'eproc' } },
    async minutaProtocoloEnviar() { throw new Error('Na demonstração nada é enviado.') },
    async minutaProtocoloManual(id, numero) { const m = minuta(id); if (!podeProtocolar(m.status) && m.status !== 'enviada') throw new Error('Aprove a peça antes de registrar o protocolo.'); Object.assign(m, { status: 'protocolada', protocoloNumero: numero, protocoloEm: new Date().toISOString(), protocoloMsg: 'registrado à mão' }) },
    ...conversasDemo(),
    ...pedidosDemo(),
    ...autosDemo(),
    async inssLinha(casoId) { return casoId ? inssDemo() : [] },
    async inssPainel() { return PAINEL_INSS.map((x) => ({ ...x })) },
    async inssVincular(protocolo, casoId) {
      const x = PAINEL_INSS.find((i) => i.protocolo === protocolo); if (!x) throw new Error('Requerimento não encontrado.')
      x.caso = casoId; x.cliente = CASOS.find((c) => c.id === casoId)?.cliente ?? 'Cliente'
    },
    async inssChave() { return chaveInss },
    async inssChaveGerar() { chaveInss = { ativa: true, criada: new Date().toISOString(), ultimoUso: null }; return codigoExtensao('https://demo.supabase.co', 'sb_publishable_demo', Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('')) },
    async inssChaveRevogar() { chaveInss = { ativa: false } },
    // Monitor GERID na demonstração: escritório no Júnior (15), com 13 protocolos ativos, para mostrar o aviso de 80%.
    async geridCota() { return { cota: 15 + geridFaixa, usados: 13, faixa: geridFaixa, base: 15, cheiaDesde: null, bloqueiaNovos: false } },
    async geridContratar(faixa) {
      if (faixa === geridFaixa) throw new Error('Essa já é a faixa do escritório.')
      geridFaixa = faixa
      return { cobranca: null }
    },
    async centralGeridFaixa(_id, faixa) { geridFaixa = faixa },
    ...suporteDemo((id) => CLIENTES.find((c) => c.id === id)?.nome ?? null, (id) => [...PORTAIS.values()].some((p) => p.cliente === id) || id === 'c1'),
    async temSessao() { return logado },
    async entrar(_email, senha) {
      if (senha !== 'demo') throw new CredencialInvalida()
      logado = true; gravar(true); avisar()
    },
    async sair() { logado = false; gravar(false); avisar() },
    async criarSenhaPessoal(_email, mestra, nova) {
      if (mestra !== 'demo') throw new Error('Senha mestra incorreta, ou e-mail fora da equipe.')
      if (nova.trim().length < 8) throw new Error('Escolha uma senha mais forte.')
      logado = true; gravar(true); avisar()
    },
    aoMudarSessao(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn) },
    async perfil(): Promise<Perfil> {
      // a prévia pública mostra a Ana como Gestora; o acesso de Coder (Central, Adesões) só nas capturas do manual
      let coder = false
      try { coder = sessionStorage.getItem('hiadv-demo-coder') === '1' } catch { /* sem armazenamento */ }
      const nomeEsc = ESCRITORIOS.find((e) => e.id === atual)!.nome
      // "Ver como" (Configurações › Equipe e acessos, ou o menu da conta): mostra a visão de cada papel
      const ver = papelDemo()
      if (!coder && ver !== 'master') {
        const m = ver === 'fundador' ? null : EQUIPE_DEMO.find((x) => x.papel === ver)
        if (ver === 'fundador') return { email: 'fundador@hiadv.exemplo.br', nome: 'Fundador (demonstração)', papel: 'master', code: true, escritorioId: atual, escritorioNome: nomeEsc }
        if (m) return { email: m.email, nome: m.nome, papel: m.papel, code: false, escritorioId: atual, escritorioNome: nomeEsc }
      }
      return { email: 'ana@silvaprado.exemplo.br', nome: 'Ana Prado', papel: coder ? 'code' : 'master', code: coder, escritorioId: atual, escritorioNome: nomeEsc }
    },
    async escritorios() { return ESCRITORIOS.map((e) => ({ ...e, atual: e.id === atual })) },
    async trocarEscritorio(id) { atual = id },
    async areas() { return AREAS[atual] ?? [] },
    async busca(q) {
      const base = [
        { tipo: 'cliente', titulo: 'Rita Moura', trecho: 'Previdenciário · auxílio-acidente', clienteId: 'c1', processoId: null },
        { tipo: 'processo', titulo: 'Bruno Teixeira x Metalúrgica Alfa', trecho: 'Trabalhista · TRT da 12ª Região', clienteId: 'c2', processoId: 'p2' },
        { tipo: 'cliente', titulo: 'José Lima', trecho: 'Previdenciário judicial', clienteId: 'c3', processoId: null },
        { tipo: 'caso', titulo: 'Auxílio-acidente · Rita Moura', trecho: 'Análise do INSS', clienteId: 'c1', processoId: null },
        { tipo: 'publicacao', titulo: 'Intimação · José Lima', trecho: '…intimada para se manifestar sobre o laudo pericial no prazo de 15 dias…', clienteId: 'c3', processoId: null },
        { tipo: 'documento', titulo: 'Laudo médico particular.pdf', trecho: 'José Lima', clienteId: 'c3', processoId: null },
      ]
      return base.filter((b) => casa(`${b.titulo} ${b.trecho}`, q))
    },
    async itensDoDia(): Promise<ItemDia[]> {
      if (atual === 'demo-tb') {
        return [
          { id: 'x1', tipo: 'audiencia', titulo: 'Audiência inicial', sub: 'Trabalhista · Ana Ribeiro x Transportes Sul', dia: dia(0), hora: '14:00', quem: 'Tamara' },
          { id: 'x2', tipo: 'prazo', titulo: 'Réplica', sub: 'Trabalhista · Diego Alves x Comércio Beta', dia: dia(2), hora: null, quem: 'Tamara' },
        ]
      }
      return [
        // tarefas e prazos vêm da lista viva: criar, concluir e desfazer aparecem aqui na hora
        ...tarefasDemo().filter((t) => t.status === 'aberta').map((t): ItemDia => ({
          id: `t:${t.id}`, tipo: t.fatal ? 'prazo' : 'tarefa', titulo: t.titulo, sub: [t.interno ? `Interno ${t.interno.slice(8, 10)}/${t.interno.slice(5, 7)}` : '', SUB_DEMO[t.id] ?? t.detalhe ?? ''].filter(Boolean).join(' · '), dia: t.prazo, hora: null,
          quem: t.responsavel ? (EQUIPE.find((p) => p.email === t.responsavel)?.nome.split(' ')[0] ?? '') : 'Equipe',
        })),
        { id: 'd3', tipo: 'pericia', titulo: 'Perícia médica', sub: 'Previdenciário · Rita Moura · auxílio-acidente', dia: dia(0), hora: '09:30', quem: 'Ana' },
        { id: 'd4', tipo: 'audiencia', titulo: 'Audiência inicial', sub: 'Trabalhista · Ana Ribeiro x Transportes Sul', dia: dia(0), hora: '14:00', quem: 'Rafael' },
        { id: 'd8', tipo: 'audiencia', titulo: 'Audiência de instrução', sub: 'Trabalhista · Lúcia Farias x Hospital Gama', dia: dia(6), hora: '10:00', quem: 'Ana' },
      ]
    },
    async quadro(area) {
      registrarRotulos(area, ETAPAS[area] ?? [])
      const defs = DEFS[area] ?? []
      const itens = itensDoCartao(area, CARTAO[area] ?? null, defs)
      const doCartao = defs.filter((d) => itens.includes(`campo:${d.chave}`)).map((d) => ({ ...d, noCartao: true }))
      return {
        etapas: etapasEmOrdem(area).map((e) => ({ ...e })), itens,
        casos: CASOS.filter((c) => AREA_DO_CASO[c.id] === area && !CASOS_ARQUIVADOS.has(c.id)).map((c) => ({ ...c, extra: extraDemo(c.id), destaques: destaquesDoCartao(doCartao, CAMPOS[c.id]) })),
      }
    },
    async moverCaso(id, status) {
      const c = CASOS.find((x) => x.id === id)
      if (c) { c.status = status; c.dias = 0 }
    },
    async processo(id): Promise<ProcessoCompleto> {
      const p = PROCESSOS_DEMO.find((x) => x.id === id)
      if (!p) throw new Error('Processo não encontrado.')
      const cli = CLIENTES.find((c) => c.id === p.clienteId)
      const andamentos = PUBLICACOES.filter((x) => x.processoId === id).sort((a, b) => b.quando.localeCompare(a.quando))
        .map((x) => ({ id: x.id, quando: x.quando, publicacao: x.publicacao, titulo: x.titulo, texto: x.texto, grau: 'G1', fonte: (x.publicacao ? 'DJEN' : 'Tribunal') as 'DJEN' | 'Tribunal', tarefa: x.tarefa ? { id: x.tarefa.id, prazo: x.tarefa.prazo, status: x.tarefa.feita ? 'feita' : 'aberta' } : null }))
      const tarefas = tarefasDemo().filter((t) => t.clienteId === p.clienteId).map((t) => ({ id: t.id, titulo: t.titulo, tipo: null, prazo: t.fatal ? t.interno ?? null : t.prazo, prazoFatal: t.fatal ? t.prazo : null, status: t.status, responsavel: t.responsavel ?? null, conferido: !!t.conferidoEm }))
      const casos = CASOS.filter((k) => k.numeroCnj && digitosCnj(k.numeroCnj) === p.numeroCnj).map((k) => ({ id: k.id, produto: k.produto ?? null, status: k.status }))
      return {
        processo: { id: p.id, numeroCnj: p.numeroCnj, apelido: null, ativo: p.ativo, classe: p.classe, orgao: p.orgao, tribunal: p.numeroCnj.slice(13, 16) === '404' ? 'TRF4' : null, vinculo: null, concluido: false, periciaEm: null, oabs: ['SC30297'], ultimaSincronizacao: haDias(0), ultimaNovidade: andamentos[0]?.quando ?? null, ultimoErro: null, resultado: null, captura: { djen: andamentos.filter((a) => a.publicacao).length, em: haDias(0) } },
        cliente: cli ? { id: cli.id, nome: cli.nome } : null, andamentos, tarefas, casos,
      }
    },
    async tarefasFatais(desde): Promise<TarefaFatal[]> {
      // prévia: os fatais das tarefas de exemplo e um histórico fictício dos últimos meses
      const atuais = tarefasDemo().filter((t) => t.fatal && t.prazo).map((t) => ({ responsavel: t.responsavel ?? null, prazoFatal: String(t.prazo), status: t.status, concluidaEm: t.status === 'feita' ? `${dia(-1)}T18:00:00Z` : null }))
      const hist = FATAIS_HISTORICO_DEMO.map(([quem, n, atraso]) => ({ responsavel: EQUIPE[quem].email, prazoFatal: dia(-n), status: atraso === null ? 'aberta' : 'feita', concluidaEm: atraso === null ? null : `${dia(-n + atraso)}T18:00:00Z` }))
      return [...atuais, ...hist].filter((t) => t.prazoFatal >= desde)
    },
    async carteiraProcessos(): Promise<ProcessoCarteira[]> {
      const nome = (email: string) => EQUIPE.find((e) => e.email === email)?.nome ?? email.split('@')[0]
      const base = [...PROCESSOS_DEMO.map((p) => ({ ...p, resultado: null as string | null, novidade: null as string | null })), ...CARTEIRA_EXTRA_DEMO]
      return base.map((p) => {
        const cli = CLIENTES.find((c) => c.id === p.clienteId) ?? null
        const ultima = PUBLICACOES.filter((x) => x.processoId === p.id).map((x) => x.quando).sort().pop() ?? p.novidade
        const casos = Object.entries(PROCESSO_DO_CASO).filter(([, proc]) => proc === p.id).map(([id]) => {
          const k = CASOS.find((x) => x.id === id)!
          const area = AREA_DO_CASO[id] ?? ''
          return { id, area, produto: k.produto ?? null, status: k.status, final: !!ETAPAS[area]?.find((e) => e.status === k.status)?.final, responsavel: null, valorCausa: lerValorCausa(CAMPOS[id]?.valor_causa) }
        })
        const abertas = cli ? tarefasDemo().filter((t) => t.status === 'aberta' && (t.detalhe ?? '').startsWith(cli.nome)) : []
        const prox = abertas.filter((t) => !!t.prazo).sort((a, b) => String(a.prazo).localeCompare(String(b.prazo)))[0]
        return {
          id: p.id, numeroCnj: p.numeroCnj, apelido: null, classe: p.classe, tribunal: p.numeroCnj.slice(13, 16) === '404' ? 'TRF4' : p.numeroCnj.slice(13, 14) === '5' ? `TRT${Number(p.numeroCnj.slice(14, 16))}` : null,
          orgao: p.orgao, fase: null, ativo: p.ativo, concluido: false, resultado: p.resultado, ultimaNovidade: ultima,
          cliente: cli ? { id: cli.id, nome: cli.nome } : null, casos,
          responsaveis: [...new Set(abertas.map((t) => t.responsavel).filter((e): e is string => !!e))].map((email) => ({ email, nome: nome(email) })),
          proximoPrazo: prox?.prazo ? { id: prox.id, titulo: prox.titulo, prazo: prox.prazo, fatal: !!prox.fatal } : null,
        }
      })
    },
    async linhaDoTempo(casoId) {
      const c = CASOS.find((x) => x.id === casoId)
      if (!c) throw new Error('Caso não encontrado.')
      const proc = PROCESSO_DO_CASO[casoId] ?? null
      const cli = CLIENTE_DO_CASO[casoId]
      const ev: Record<string, unknown>[] = []
      ;[...(HIST[casoId] ?? []), { evento: 'status', de: null, para: c.status, detalhe: null, quem: 'Ana Prado', em: new Date(Date.now() - c.dias * 86400000).toISOString() }]
        .forEach((h, n) => ev.push({ id: `h:${n}`, tipo: 'caso', quando: h.em, evento: h.evento, de: h.de, para: h.para, detalhe: h.detalhe, quem: h.quem }))
      for (const t of tarefasDemo().filter((x) => x.casoId === casoId && x.status !== 'arquivada')) {
        ev.push({ id: `t:${t.id}`, tarefa_id: t.id, tipo: t.fatal ? 'prazo' : 'tarefa', titulo: t.titulo, detalhe: t.detalhe, quem: t.responsavel, situacao: t.status, prazo: t.prazo,
          criada_em: haDias(CRIADA_HA[t.id] ?? 0, 11), concluida_em: t.status === 'feita' ? haDias(Math.max(0, (CRIADA_HA[t.id] ?? 1) - 3), 16) : null, conferido_por: t.conferidoPor ?? null, conferido_em: t.conferidoEm ?? null, tipo_id: t.tipoId ?? null, tipo_nome: TIPOS_TAREFA.find((x) => x.id === t.tipoId)?.nome ?? null })
      }
      for (const p of PUBLICACOES.filter((x) => proc && x.processoId === proc)) ev.push({ id: `m:${p.id}`, tipo: p.publicacao ? 'publicacao' : 'andamento', quando: p.quando, titulo: p.titulo, detalhe: p.texto, processo_id: p.processoId, fonte: p.publicacao ? 'DJEN' : 'Tribunal' })
      if (casoId === 'k6') {
        ev.push({ id: 'p:d3', tipo: 'pericia', quando: new Date(Date.now() + 9 * 864e5).toISOString().slice(0, 10) + 'T12:30:00Z', titulo: 'Perícia médica', detalhe: 'Justiça Federal de Joaçaba, sala 2', quem: EQUIPE[0].email })
        ev.push({ id: 'p:d0', tipo: 'pericia', quando: haDias(40, 13), titulo: 'Perícia administrativa (INSS)', detalhe: 'Agência de Capinzal', quem: EQUIPE[0].email })
      }
      if (casoId === 'k1') ev.push({ id: 'a:d4', tipo: 'audiencia', quando: new Date(Date.now() + 6 * 864e5).toISOString().slice(0, 10) + 'T17:00:00Z', titulo: 'Audiência de conciliação', detalhe: 'Por videoconferência', quem: EQUIPE[1].email })
      for (const h of HONORARIOS.filter((x) => x.clienteId === cli)) {
        for (const l of LANCAMENTOS.filter((x) => x.honorarioId === h.id)) ev.push({ id: `f:${l.id}`, tipo: 'honorario', titulo: l.titulo, valor: l.valor, prazo: l.vencimento, pago_em: l.pagoEm, situacao: l.pagoEm ? 'paga' : 'aberta' })
      }
      return { eventos: ev, processoId: proc }
    },
    async tarefaVinculo(tarefaId) {
      const t = tarefasDemo().find((x) => x.id === tarefaId)
      if (!t) throw new Error('Tarefa não encontrada.')
      const ler = (k: (typeof CASOS)[number]): CasoVinculo => ({ id: k.id, produto: k.produto, status: k.status, area: AREA_DO_CASO[k.id], cliente: k.cliente })
      const atual = t.casoId ? CASOS.find((k) => k.id === t.casoId) : undefined
      const cli = atual ? CLIENTE_DO_CASO[atual.id] : CLIENTES.find((c) => (t.detalhe ?? '').includes(c.nome) || t.titulo.includes(c.nome))?.id
      return { caso: atual ? ler(atual) : null, opcoes: CASOS.filter((k) => !CASOS_ARQUIVADOS.has(k.id) && cli && CLIENTE_DO_CASO[k.id] === cli).map(ler) }
    },
    async tarefaTipos() { return TIPOS_TAREFA.map((t) => ({ ...t })) },
    async lembretesConfig() { return { ...LEMBRETES_DEMO } },
    async salvarLembretesConfig(e) {
      const msg = validarLembretes(e); if (msg) throw new Error(msg)
      if (e.whatsapp && e.provedor === 'conversapp' && !LEMBRETES_DEMO.conversappFinal) throw new Error('Salve a chave da API e o canal do Conversapp antes.')
      Object.assign(LEMBRETES_DEMO, { whatsapp: e.whatsapp, modelo: e.modelo.trim().toLowerCase(), idioma: e.idioma.trim(), provedor: e.provedor,
        conversappCanal: e.canal.trim() || LEMBRETES_DEMO.conversappCanal, alteradoPor: 'voce@demo', alteradoEm: new Date().toISOString() })
    },
    async salvarChaveConversapp(chave) {
      const msg = validarChaveConversapp(chave); if (msg) throw new Error(msg)
      LEMBRETES_DEMO.conversappFinal = chave.trim() ? chave.trim().slice(-4) : null
      if (!chave.trim() && LEMBRETES_DEMO.provedor === 'conversapp') LEMBRETES_DEMO.whatsapp = false
    },
    async salvarTarefaTipo(t) {
      const nome = t.nome.trim()
      if (nome.length < 2) throw new Error('Dê um nome de 2 a 60 letras ao tipo.')
      if (TIPOS_TAREFA.some((x) => x.id !== t.id && x.nome.toLowerCase() === nome.toLowerCase())) throw new Error('Já existe um tipo com esse nome.')
      const dados = { nome, prazoDias: t.prazoDias.trim() ? Number(t.prazoDias) : null, responsavel: t.responsavel || null, modelo: t.modelo.trim() || null, processual: t.processual }
      const x = t.id ? TIPOS_TAREFA.find((y) => y.id === t.id) : undefined
      if (x) Object.assign(x, dados, { ativo: t.ativo ?? x.ativo })
      else TIPOS_TAREFA.push({ id: `tt${Date.now()}`, ...dados, ativo: true, ordem: TIPOS_TAREFA.length * 10 + 10 })
    },
    async tarefaSequencias() { return SEQUENCIAS.map((s) => ({ ...s, passos: s.passos.map((x) => ({ ...x })) })) },
    async salvarSequencia(s) {
      const nome = s.nome.trim()
      if (nome.length < 2) throw new Error('Dê um nome de 2 a 60 letras ao workflow.')
      if (SEQUENCIAS.some((x) => x.id !== s.id && x.nome.toLowerCase() === nome.toLowerCase())) throw new Error('Já existe um workflow com esse nome.')
      if (!s.passos.length) throw new Error('Coloque pelo menos uma tarefa no workflow.')
      const dados = { nome, referencia: s.referencia.trim() || 'Início', passos: s.passos.map((x) => ({ ...x, titulo: x.titulo?.trim() || null })) }
      const x = s.id ? SEQUENCIAS.find((y) => y.id === s.id) : undefined
      if (x) Object.assign(x, dados, { ativo: s.ativo ?? x.ativo })
      else SEQUENCIAS.push({ id: `sq${Date.now()}`, ...dados, ativo: true, ordem: SEQUENCIAS.length * 10 + 10 })
    },
    async aplicarSequencia(casoId, sequenciaId, base, tarefas) {
      const c = CASOS.find((k) => k.id === casoId)
      const s = SEQUENCIAS.find((x) => x.id === sequenciaId)
      if (!c || !s) throw new Error('Caso ou workflow não encontrado.')
      let criadas = 0; let repetidas = 0
      for (const t of tarefas.filter((x) => x.incluir)) {
        const chave = `${casoId}:${sequenciaId}:${base}:${t.n}`
        if (SEQ_APLICADAS.has(chave)) { repetidas++; continue }
        SEQ_APLICADAS.add(chave)
        const id = `ts${Date.now()}${t.n}`
        tarefasDemo().push({ id, titulo: `${t.nome} · ${c.cliente}`, detalhe: [t.detalhe, `Workflow: ${s.nome}.`].filter(Boolean).join('\n'), prazo: t.prazo || diaDoPasso(base, t.dias), fatal: false, responsavel: t.responsavel || EQUIPE[0].email, status: 'aberta', casoId, tipoId: t.tipoId, prioridade: t.prioridade })
        CRIADA_HA[id] = 0; criadas++
      }
      ;(HIST[casoId] ??= []).unshift({ evento: 'tarefa', de: 'workflow', para: null, detalhe: `Workflow "${s.nome}" aplicado: ${criadas} tarefa(s) criada(s)${repetidas ? `, ${repetidas} já existia(m)` : ''}.`, quem: 'Ana Prado', em: new Date().toISOString() })
      return { criadas, repetidas }
    },
    async definirTipoTarefa(tarefaId, tipoId) {
      const t = tarefasDemo().find((x) => x.id === tarefaId)
      if (!t) throw new Error('Tarefa não encontrada.')
      t.tipoId = tipoId
    },
    async vincularTarefaCaso(tarefaId, casoId) {
      const t = tarefasDemo().find((x) => x.id === tarefaId)
      if (!t) throw new Error('Tarefa não encontrada.')
      if (casoId && !CASOS.some((k) => k.id === casoId)) throw new Error('Caso não encontrado.')
      const agora = new Date().toISOString()
      if (t.casoId && t.casoId !== casoId) (HIST[t.casoId] ??= []).unshift({ evento: 'tarefa', de: 'desvinculada', para: null, detalhe: `Tarefa saiu deste caso: ${t.titulo}`, quem: 'Ana Prado', em: agora })
      if (casoId && t.casoId !== casoId) (HIST[casoId] ??= []).unshift({ evento: 'tarefa', de: 'vinculada', para: null, detalhe: `Tarefa ligada a este caso: ${t.titulo}`, quem: 'Ana Prado', em: agora })
      t.casoId = casoId
    },
    async ficha(id): Promise<Ficha> {
      const c = CASOS.find((x) => x.id === id)
      if (!c) throw new Error('Caso não encontrado.')
      const area = AREA_DO_CASO[id]
      const n = c.gateTotal
      return {
        id, area, cliente: c.cliente, clienteId: CLIENTES.find((x) => x.nome === c.cliente)?.id ?? null, status: c.status, produto: c.produto, numeroCnj: c.numeroCnj,
        campos: { ...(CAMPOS[id] ?? {}) }, defs: DEFS[area] ?? [],
        relato: RELATOS[id] ?? null,
        beneficio: AREAS_PREVIDENCIARIAS.includes(area) ? Object.fromEntries(BENEFICIO_DEFS.map((b) => [b.chave, BENEF[id]?.[b.chave] ?? null])) : null,
        checklist: CHECK.slice(0, n).map((r, i) => {
          const m = MARCADOS[id]?.[`i${i}`]
          const feito = m !== undefined ? m !== '' : i < c.gateOk
          return { item: `i${i}`, rotulo: r, feito, data: feito ? (m || dia(-3)) : null }
        }),
        historico: [...(HIST[id] ?? []), { evento: 'status', de: null, para: c.status, detalhe: null, quem: 'Ana Prado', em: new Date(Date.now() - c.dias * 86400000).toISOString() }],
        etapas: etapasEmOrdem(area).filter((e) => !e.oculta || e.status === c.status).map((e) => ({ ...e })),
      }
    },
    async salvarCampos(id, campos) {
      const defs = DEFS[AREA_DO_CASO[id]] ?? []
      const atual = (CAMPOS[id] ??= {})
      const mudou: string[] = []
      for (const [k, v] of Object.entries(campos)) {
        const d = defs.find((x) => x.chave === k)
        if (!d) throw new Error(`Campo "${k}" não existe nesta área.`)
        const erro = validarCampo(d, v)
        if (erro) throw new Error(erro)
        const val = v.trim() === '' ? undefined : (d.tipo === 'moeda' || d.tipo === 'numero' ? Number(telaParaValor(d, v)) : v.trim())
        if (val === undefined) delete atual[k]; else atual[k] = val
        mudou.push(d.rotulo)
      }
      if (mudou.length) (HIST[id] ??= []).unshift({ evento: 'campos', de: null, para: null, detalhe: `Atualizou: ${mudou.join(', ')}`, quem: 'Ana Prado', em: new Date().toISOString() })
      return mudou.length
    },
    async salvarBeneficio(id, dados) {
      const atual = (BENEF[id] ??= {})
      const mudou: string[] = []
      for (const [k, v] of Object.entries(dados)) {
        const d = BENEFICIO_DEFS.find((x) => x.chave === k)
        if (!d) throw new Error(`Campo "${k}" não pode ser editado aqui.`)
        if (k === 'uf' && v.trim() && !/^[A-Za-z]{2}$/.test(v.trim())) throw new Error('UF deve ter duas letras.')
        if (k === 'nb' && v.trim() && !/^[0-9./ -]{6,20}$/.test(v.trim())) throw new Error('NB deve ter só números (pode usar ponto e traço).')
        atual[k] = v.trim() === '' ? null : k === 'uf' ? v.trim().toUpperCase() : v.trim()
        mudou.push(d.rotulo)
      }
      if (mudou.length) (HIST[id] ??= []).unshift({ evento: 'beneficio', de: null, para: null, detalhe: `Atualizou: ${mudou.join(', ')}`, quem: 'Ana Prado', em: new Date().toISOString() })
      return mudou.length
    },
    async marcarChecklist(id, item, data) {
      (MARCADOS[id] ??= {})[item] = data ?? ''
      const c = CASOS.find((x) => x.id === id)
      if (c) c.gateOk = Math.max(0, Math.min(c.gateTotal, c.gateOk + (data ? 1 : -1)))
      ;(HIST[id] ??= []).unshift({ evento: 'checklist', de: item, para: data ?? 'desmarcado', detalhe: null, quem: 'Ana Prado', em: new Date().toISOString() })
    },
    async protocolar(id, numero, data) {
      const c = CASOS.find((x) => x.id === id)
      if (!c) throw new Error('Caso não encontrado.')
      const area = AREA_DO_CASO[id]
      const erro = validarProtocolo(area, numero, data, diaSP(new Date()))
      if (erro) throw new Error(erro)
      if (!(ETAPAS[area] ?? []).some((e) => e.status === 'protocolado')) throw new Error(`A via ${area} não tem a etapa protocolado.`)
      Object.assign((CAMPOS[id] ??= {}), { protocolo_numero: numero.trim(), protocolo_data: data })
      if (area === 'administrativo') (BENEF[id] ??= {}).protocolo_adm = numero.trim()
      if (area === 'judicial') c.numeroCnj = numero.trim()
      const de = c.status
      c.status = 'protocolado'; c.dias = 0
      const h = (HIST[id] ??= [])
      h.unshift({ evento: 'marco', de: 'protocolo', para: data, detalhe: numero.trim(), quem: 'Ana Prado', em: new Date().toISOString() })
      h.unshift({ evento: 'status', de, para: 'protocolado', detalhe: null, quem: 'Ana Prado', em: new Date().toISOString() })
    },
    async registrarExigencia(id, e) {
      const c = CASOS.find((x) => x.id === id)
      if (!c) throw new Error('Caso não encontrado.')
      const hoje = diaSP(new Date())
      const erro = validarExigencia(e, hoje)
      if (erro) throw new Error(erro)
      const interno = prazoInterno(e.prazoFatal, e.folga, hoje)
      tarefasDemo().push({ id: `t${Date.now()}`, titulo: `Cumprir exigência: ${c.cliente}`, detalhe: e.descricao.trim(), prazo: e.prazoFatal, interno: interno < e.prazoFatal ? interno : null, fatal: true, responsavel: e.responsavel || 'ana.prado@silvaprado.exemplo.br', status: 'aberta' })
      const h = (HIST[id] ??= [])
      h.unshift({ evento: 'exigencia', de: null, para: e.prazoFatal, detalhe: e.descricao.trim(), quem: 'Ana Prado', em: new Date().toISOString() })
      const etapas = ETAPAS[AREA_DO_CASO[id]] ?? []
      const destino = etapaDeExigencia(etapas)
      if (destino && c.status !== destino && !etapas.find((x) => x.status === c.status)?.final) {
        h.unshift({ evento: 'status', de: c.status, para: destino, detalhe: 'Exigência registrada.', quem: 'Ana Prado', em: new Date().toISOString() })
        c.status = destino; c.dias = 0
      }
      return { interno, fatal: e.prazoFatal, status: destino }
    },
    async mudarVia(id, via, motivo) {
      const c = CASOS.find((x) => x.id === id)
      if (!c) throw new Error('Caso não encontrado.')
      if (via === AREA_DO_CASO[id]) throw new Error('Escolha uma via diferente da atual.')
      if (!(AREAS[atual] ?? []).some((a) => a.area === via)) throw new Error('Essa via não está ativa no escritório.')
      const novoId = `${id}-${via}`
      if (CASOS.some((x) => x.id === novoId)) return novoId
      const inicio = (ETAPAS[via] ?? [])[0]?.status
      if (!inicio) throw new Error(`A via ${via} não tem etapas.`)
      CASOS.push({ ...c, id: novoId, status: inicio, dias: 0, numeroCnj: via === 'judicial' ? null : c.numeroCnj })
      AREA_DO_CASO[novoId] = via
      const { protocolo_numero: _n, protocolo_data: _d, ...resto } = CAMPOS[id] ?? {}
      CAMPOS[novoId] = { ...resto }
      if (RELATOS[id]) RELATOS[novoId] = RELATOS[id]
      if (BENEF[id]) BENEF[novoId] = { ...BENEF[id] }
      const agora = new Date().toISOString()
      HIST[novoId] = [{ evento: 'criado', de: null, para: inicio, detalhe: `Aberto a partir do caso em ${AREA_DO_CASO[id]} · ${c.status}${motivo.trim() ? ` · ${motivo.trim()}` : ''}`, quem: 'Ana Prado', em: agora }]
      ;(HIST[id] ??= []).unshift({ evento: 'via', de: AREA_DO_CASO[id], para: via, detalhe: `Caso novo aberto em ${via}${motivo.trim() ? ` · ${motivo.trim()}` : ''}`, quem: 'Ana Prado', em: agora })
      return novoId
    },
    async equipe() { return comUsuarios(EQUIPE.map((p) => ({ ...p, papel: EQUIPE_DEMO.find((x) => x.email === p.email)?.papel ?? (p.email.startsWith('ana@') ? 'master' : 'colaborador') }))).map((p) => EXCLUIDOS_DEMO.has(p.email) ? { ...p, nome: nomeNaEquipe(p.nome, true), usuario: null } : p) },
    async mencionar(n) {
      const equipe = comUsuarios(EQUIPE)
      return citadosNovos(n.texto, n.antes).filter((u) => equipe.some((p) => p.usuario === u && !p.email.startsWith('ana@'))).length
    },
    async mencoes() { return MENCOES_DEMO.map((m) => ({ ...m })) },
    async mencaoLida(id) { const m = MENCOES_DEMO.find((x) => x.id === id); if (m) m.lidaEm ??= new Date().toISOString() },
    async mencoesLidasTodas() { for (const m of MENCOES_DEMO) m.lidaEm ??= new Date().toISOString() },
    async meuUsuarioSalvar(u) { const e = validarUsuario(u); if (e) throw new Error(e); return u.trim().replace(/^@/, '').toLowerCase() },
    async tarefas(pessoa) {
      return tarefasDemo().filter((t) => t.status === 'aberta' && (!pessoa || t.responsavel === pessoa)).map(({ status: _s, ...t }) => ({ ...t }))
    },
    async criarTarefa(n) {
      if (n.titulo.trim().length < 2) throw new Error('Escreva o que precisa ser feito.')
      const igual = n.fatal && n.prazo && n.processoId ? tarefasDemo().find((t) => t.status === 'aberta' && t.fatal && t.prazo === n.prazo && PUBLICACOES.some((p) => p.processoId === n.processoId && p.tarefa?.id === t.id)) : undefined
      if (igual) { igual.detalhe = juntarDetalhe(igual.detalhe, n.detalhe) || null; return { juntada: true } }
      const pub = n.processoId ? PUBLICACOES.find((p) => p.processoId === n.processoId && !p.tarefa) : undefined
      if (pub) pub.tarefa = { id: `t${Date.now()}`, prazo: n.prazo || null, feita: false }
      const nova = { id: pub?.tarefa?.id ?? `t${Date.now()}`, titulo: n.titulo.trim(), detalhe: n.detalhe.trim() || null, prazo: n.prazo || null, fatal: !!(n.fatal && n.prazo), interno: n.fatal && n.interno && n.prazo && n.interno < n.prazo ? n.interno : null, responsavel: n.responsavel || null, status: 'aberta', casoId: n.casoId ?? null, tipoId: n.tipoId ?? null, clienteId: PROCESSOS_DEMO.find((x) => x.id === n.processoId)?.clienteId ?? null }
      tarefasDemo().push(nova)
      CRIADA_HA[nova.id] = 0
      return { juntada: false, id: nova.id }
    },
    async conferirPrazo(id, desfazer = false) {
      const t = tarefasDemo().find((x) => x.id === id)
      if (!t || t.status !== 'aberta') throw new Error('Tarefa não encontrada.')
      if (!t.fatal) throw new Error('Só prazo fatal é conferido.')
      t.conferidoPor = desfazer ? null : EQUIPE[0].email; t.conferidoEm = desfazer ? null : new Date().toISOString()
    },
    async mudarTarefa(id, status) {
      const t = tarefasDemo().find((x) => x.id === id)
      if (!t) throw new Error('Tarefa não encontrada.')
      t.status = status
      // a publicação acompanha a tarefa que nasceu dela
      for (const p of PUBLICACOES) if (p.tarefa?.id === id) p.tarefa = { ...p.tarefa, feita: status === 'feita' }
    },
    async excluirTarefa(id, desfazer = false) {
      const t = tarefasDemo().find((x) => x.id === id)
      if (!t) throw new Error('Tarefa não encontrada.')
      t.status = desfazer ? 'aberta' : 'arquivada'
      marcarExcluido('tarefa', id, desfazer); auditarDemo('tarefa', desfazer ? 'restaurou' : 'excluiu (arquivou)', id, t.titulo)
    },
    async editarCliente(id, d) {
      const c = CLIENTES.find((x) => x.id === id)
      if (!c) throw new Error('Cliente não encontrado.')
      for (const k of ['nome', 'codigo', 'cpf', 'telefone', 'email'] as const) { const e = erroCampoCliente(k, d[k], cpfValido); if (e) throw new Error(e) }
      const cpf = soDigitos(d.cpf)
      const outro = cpf ? CLIENTES.find((x) => x.id !== id && CPFS[x.id] === cpf) : undefined
      if (outro) throw new Error(`Este CPF já é de outro cliente (${outro.nome}).`)
      c.nome = d.nome.replace(/\s+/g, ' ').trim(); c.telefone = soDigitos(d.telefone).replace(/^55(?=\d{10,11}$)/, '') || null
      if (cpf) CPFS[id] = cpf; else delete CPFS[id]
      if (d.codigo.trim()) CODIGOS[id] = d.codigo.trim(); else delete CODIGOS[id]
      if (d.email.trim()) EMAILS[id] = d.email.trim().toLowerCase(); else delete EMAILS[id]
    },
    async arquivarCliente(id, desfazer = false) {
      if (!CLIENTES.some((x) => x.id === id)) throw new Error('Cliente não encontrado.')
      if (desfazer) ARQUIVADOS.delete(id); else ARQUIVADOS.add(id)
      marcarExcluido('cliente', id, desfazer); auditarDemo('cliente', desfazer ? 'desarquivou' : 'arquivou', id, CLIENTES.find((x) => x.id === id)?.nome ?? null)
    },
    async arquivarCaso(id, desfazer = false) {
      if (!CASOS.some((x) => x.id === id)) throw new Error('Caso não encontrado.')
      if (desfazer) CASOS_ARQUIVADOS.delete(id); else CASOS_ARQUIVADOS.add(id)
      marcarExcluido('caso', id, desfazer); auditarDemo('caso', desfazer ? 'desarquivou' : 'arquivou', id, CASOS.find((x) => x.id === id)?.cliente ?? null)
    },
    async lixeira(antigos = false) {
      const eu = emailDemo(), v = papelDemo(), gestor = v === 'master' || v === 'fundador', fundador = v === 'fundador'
      const itens: ItemLixeira[] = []
      for (const [chave, x] of EXCLUIDOS) {
        const [tipo, id] = chave.split(':') as [TipoLixeira, string]
        if (!gestor && x.quem !== eu) continue
        if (expirado(x.em) && !(antigos && fundador)) continue
        if (tipo === 'cliente') { const c = CLIENTES.find((k) => k.id === id); if (c) itens.push({ tipo, id, titulo: c.nome, detalhe: null, quem: x.quem, em: x.em }) }
        if (tipo === 'caso') { const k = CASOS.find((c) => c.id === id); if (k) itens.push({ tipo, id, titulo: k.cliente, detalhe: [AREA_DO_CASO[id], k.produto].filter(Boolean).join(' · '), quem: x.quem, em: x.em }) }
        if (tipo === 'tarefa') { const t = tarefasDemo().find((k) => k.id === id); if (t) itens.push({ tipo, id, titulo: t.titulo, detalhe: t.detalhe, quem: x.quem, em: x.em }) }
      }
      return itens.sort((a, b) => b.em.localeCompare(a.em))
    },
    async lixeiraRestaurar(tipo, id) {
      const x = EXCLUIDOS.get(`${tipo}:${id}`)
      if (!x) throw new Error('Este item não está na Lixeira.')
      const v = papelDemo()
      if (expirado(x.em) && v !== 'fundador') throw new Error('Passou dos 90 dias. Peça ao suporte do HiAdv para recuperar.')
      if (v !== 'master' && v !== 'fundador' && x.quem !== emailDemo()) throw new Error('Só quem excluiu ou o gestor pode restaurar.')
      let nome: string | null = null
      if (tipo === 'cliente') { ARQUIVADOS.delete(id); nome = CLIENTES.find((c) => c.id === id)?.nome ?? null }
      else if (tipo === 'caso') { CASOS_ARQUIVADOS.delete(id); nome = CASOS.find((c) => c.id === id)?.cliente ?? null }
      else { const t = tarefasDemo().find((k) => k.id === id); if (t) { t.status = 'aberta'; nome = t.titulo } }
      marcarExcluido(tipo, id, true)
      auditarDemo(tipo, 'restaurou da lixeira', id, nome)
    },
    async auditoria(f) {
      const v = papelDemo()
      if (v !== 'master' && v !== 'fundador') throw new Error('A auditoria fica com o gestor do escritório.')
      const tipos = [...new Set(AUDITORIA_DEMO.map((a) => a.tipo))].sort()
      const pessoas = [...new Set(AUDITORIA_DEMO.map((a) => a.quem))].sort()
      return { itens: filtrarAuditoria(AUDITORIA_DEMO, f), pessoas, tipos }
    },
    async fecharContratoCaso(id, data) {
      if (!CASOS.some((x) => x.id === id)) throw new Error('Caso não encontrado.')
      if (data && data > new Date().toISOString().slice(0, 10)) throw new Error('Confira a data: não pode ser no futuro.')
      ;(HIST[id] ??= []).unshift(data
        ? { evento: 'contrato', de: 'fechado', para: data, detalhe: `Contrato fechado em ${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}`, quem: 'Ana Prado', em: new Date().toISOString() }
        : { evento: 'contrato', de: 'desfeito', para: null, detalhe: 'Registro de contrato fechado desfeito', quem: 'Ana Prado', em: new Date().toISOString() })
    },
    async editarTarefa(id, d) {
      const t = tarefasDemo().find((x) => x.id === id)
      if (!t) throw new Error('Tarefa não encontrada.')
      if (d.titulo.trim().length < 2) throw new Error('Escreva o que precisa ser feito.')
      t.titulo = d.titulo.trim(); t.detalhe = d.detalhe.trim() || null; t.responsavel = d.responsavel || null
      // prazo fatal: a data editada é a do prazo interno; o fatal fica
      if (t.fatal && t.prazo) { if (d.prazo && d.prazo > t.prazo) throw new Error('O prazo interno não pode passar da data do prazo fatal.'); t.interno = d.prazo && d.prazo < t.prazo ? d.prazo : null }
      else t.prazo = d.prazo || null
    },
    async clientes(termo) {
      const t = termo.trim().toLowerCase()
      return CLIENTES.filter((c) => !ARQUIVADOS.has(c.id)).map(comExtras).filter((c) => t.length < 2 || casaClienteCompleto(c, t)).sort((a, b) => a.nome.localeCompare(b.nome))
        .map((c) => ({ ...c, casos: CASOS.filter((k) => CLIENTE_DO_CASO[k.id] === c.id && !CASOS_ARQUIVADOS.has(k.id)).length, processos: c.id === 'c2' ? 1 : 0 }))
    },
    async cliente(id) {
      const c = CLIENTES.find((x) => x.id === id)
      if (!c) throw new Error('Cliente não encontrado.')
      const casos = CASOS.filter((k) => CLIENTE_DO_CASO[k.id] === id && !CASOS_ARQUIVADOS.has(k.id)).map((k) => ({ id: k.id, area: AREA_DO_CASO[k.id], status: k.status, produto: k.produto }))
      const processos = PROCESSOS_DEMO.filter((p) => p.clienteId === id).map(({ clienteId: _c, ...p }) => p)
      const tarefas = tarefasDemo().filter((t) => t.status === 'aberta' && t.detalhe?.includes(c.nome)).map(({ status: _s, ...t }) => ({ ...t }))
      return { cliente: comExtras(c), casos, processos, tarefas }
    },
    async agenda(): Promise<Compromisso[]> {
      const x = (id: string, tipo: Compromisso['tipo'], titulo: string, cid: string, n: number, hora: string, local: string, quem: string): Compromisso =>
        ({ id, tipo, titulo, cliente: CLIENTES.find((c) => c.id === cid)!.nome, clienteId: cid, dia: dia(n), hora, local, quem, responsavel: EQUIPE.find((e) => e.nome.startsWith(quem))?.email })
      return [
        x('p1', 'pericia', 'Perícia médica', 'c1', 0, '09:30', 'Central de Perícias · Joaçaba', 'Ana'),
        x('a1', 'audiencia', 'Audiência inicial', 'c5', 0, '14:00', 'Virtual · 1ª Vara do Trabalho', 'Rafael'),
        x('a2', 'audiencia', 'Audiência de instrução', 'c7', 6, '10:00', '2ª Vara do Trabalho', 'Ana'),
        x('p2', 'pericia', 'Perícia médica', 'c3', 3, '13:15', 'JEF · sala 2', 'Ana'),
        x('p3', 'pericia', 'Perícia social', 'c8', 12, '08:00', 'Visita domiciliar', 'Júlia'),
        { ...x('t-pz1', 'prazo', 'Prazo: réplica à contestação', 'c5', 2, '', '1ª Vara do Trabalho', 'Rafael'), cliente: '' },
        ...marcosDoPrazo({ ...x('t-pz2', 'prazo', 'Prazo: recurso inominado', 'c3', 9, '', 'JEF · 2ª Turma Recursal', 'Ana'), cliente: '' }, prazoInterno(dia(9), 2, '0000-01-01')),
        { ...x('p0', 'pericia', 'Perícia médica', 'c2', -5, '10:00', 'Central de Perícias · Joaçaba', 'Rafael'), feito: true },
        { ...x('t-pz0', 'prazo', 'Prazo: contrarrazões', 'c5', -3, '', '1ª Vara do Trabalho', 'Ana'), cliente: '', feito: true, marco: 'fatal' as const },
        ...COMPROMISSOS_DEMO,
      ]
    },
    async criarCompromisso(c) {
      const m = validarCompromisso(c)
      if (m) throw new Error(m)
      COMPROMISSOS_DEMO.push({ id: `${c.origem === 'pericia' ? 'p' : 'a'}n${Date.now()}`, tipo: c.origem, titulo: `${c.origem === 'pericia' ? 'Perícia' : 'Audiência'} ${nomeTipo(c.tipo, '').toLowerCase()}`.trim(), cliente: '', clienteId: null, dia: c.dia, hora: c.hora, local: [c.modo === 'virtual' && c.origem === 'audiencia' ? 'Virtual' : null, c.local.trim()].filter(Boolean).join(' · '), quem: 'Ana' })
    },
    async peritos() {
      const contas = new Map<string, number>()
      for (const l of [...HIST_PERITOS, ...Object.values(FICHAS_PERICIA)]) if (l.peritoId) contas.set(l.peritoId, (contas.get(l.peritoId) ?? 0) + 1)
      return PERITOS_DEMO.map((p) => ({ ...p, especialidades: [...p.especialidades], pericias: contas.get(p.id) ?? 0 }))
        .sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome))
    },
    async salvarPerito(r) {
      const m = validarPerito(r)
      if (m) throw new Error(m)
      const crm = r.crm.replace(/\D/g, '').replace(/^0+/, '') || null
      if (crm && PERITOS_DEMO.some((p) => p.crm === crm && p.crmUf === r.crmUf.toUpperCase() && p.id !== r.id)) throw new Error('Já existe um perito com este CRM.')
      const dados = { nome: r.nome.trim(), crm, crmUf: crm ? r.crmUf.toUpperCase() : null, rqe: r.rqe.trim() || null, especialidades: [...new Set(r.especialidades)], atuacao: r.atuacao.trim() || null, observacao: r.observacao.trim() || null }
      if (r.id) {
        const p = PERITOS_DEMO.find((x) => x.id === r.id)
        if (!p) throw new Error('Perito não encontrado.')
        Object.assign(p, dados, { ativo: r.ativo ?? p.ativo })
        return p.id
      }
      const id = `pe${Date.now()}`
      PERITOS_DEMO.push({ id, ...dados, ativo: true, pericias: 0 })
      return id
    },
    async periciaFicha(id) {
      const f = FICHAS_PERICIA[id]
      if (!f) return null
      // como no servidor: quesitos e assistente marcam sozinhos quando a tarefa da perícia é concluída
      const auto = { ...f.preparoAuto }
      for (const t of f.tarefas) if ((t.tipo === 'quesitos' || t.tipo === 'assistente') && tarefasDemo().some((x) => x.id === t.id && x.status === 'feita')) auto[t.tipo] = 'Tarefa concluída'
      return { ...f, cids: [...f.cids], preparo: { ...f.preparo }, preparoAuto: auto, avaliacao: { ...f.avaliacao }, tarefas: f.tarefas.map((t) => ({ ...t })) }
    },
    async salvarPericiaPerito(id, d) {
      const f = fichaDemo(id)
      if (d.peritoId && !PERITOS_DEMO.some((p) => p.id === d.peritoId)) throw new Error('Perito não encontrado.')
      if (d.cids.length > 12) throw new Error('Confira os CIDs (ex.: S82.1, M75).')
      Object.assign(f, { peritoId: d.peritoId, vara: d.vara.trim() || null, justica: d.justica, cids: [...d.cids], nomeacaoIntimadaEm: d.nomeacaoIntimadaEm })
    },
    async salvarPreparoPericia(id, preparo) { fichaDemo(id).preparo = { ...preparo } },
    async avaliarLaudo(id, d) {
      const f = fichaDemo(id)
      if (!d.entregueEm) throw new Error('Informe quando o laudo foi entregue.')
      if (d.entregueEm < f.dataHora.slice(0, 10)) throw new Error('O laudo não pode ser anterior à perícia.')
      if (d.intimadoEm && d.intimadoEm < d.entregueEm) throw new Error('A intimação não pode ser antes da entrega do laudo.')
      Object.assign(f, { conclusao: d.conclusao, laudoEntregueEm: d.entregueEm, laudoIntimadoEm: d.intimadoEm, avaliacao: { ...d.respostas, nota: d.nota.trim() || null },
        impugnacao: f.impugnacao ?? (d.conclusao === 'favoravel' ? 'nao_impugnado' : 'pendente') })
    },
    async salvarImpugnacaoLaudo(id, r) { fichaDemo(id).impugnacao = r },
    async criarTarefaPericia(id, tipo, inicio, dias) {
      const f = fichaDemo(id)
      if (!inicio) throw new Error('Informe a data da intimação.')
      if (!Number.isInteger(dias) || dias < 1 || dias > 60) throw new Error('Use de 1 a 60 dias úteis.')
      const ja = f.tarefas.find((t) => t.tipo === tipo)
      if (ja) return { ja: true, prazo: ja.prazo ?? '' }
      const prazo = diasUteisDemo(inicio, dias)
      const titulo = { impugnar_nomeacao: 'Avaliar impugnação da nomeação do perito', quesitos: 'Apresentar quesitos da perícia', assistente: 'Indicar assistente técnico', manifestar_laudo: 'Manifestar sobre o laudo pericial' }[tipo]
      const tid = `t-per-${id}-${tipo}`
      f.tarefas.push({ tipo, id: tid, prazo, status: 'aberta' })
      if (tipo === 'manifestar_laudo') f.laudoIntimadoEm ??= inicio
      else f.nomeacaoIntimadaEm ??= inicio
      tarefasDemo().push({ id: tid, titulo: `${titulo} · ${CLIENTE_PERICIA[id] ?? ''}`.replace(/ · $/, ''), detalhe: `Contagem: ${dias} dias úteis a partir de ${inicio.split('-').reverse().join('/')}.`, prazo, fatal: true, responsavel: 'ana.prado@silvaprado.exemplo.br', status: 'aberta' })
      return { ja: false, prazo }
    },
    async periciasDePeritos() {
      const atuais: LinhaPerito[] = Object.values(FICHAS_PERICIA).filter((f) => f.peritoId).map((f) => ({
        id: f.id, peritoId: f.peritoId!, vara: f.vara, dataHora: f.dataHora, casoId: f.casoId, cliente: CLIENTE_PERICIA[f.id] ?? null, cids: [...f.cids],
        entregueEm: f.laudoEntregueEm, conclusao: f.conclusao, avaliacao: f.conclusao ? { ...f.avaliacao } : null, impugnacao: f.impugnacao }))
      return [...atuais, ...HIST_PERITOS.map((l) => ({ ...l }))].sort((a, b) => b.dataHora.localeCompare(a.dataHora))
    },
    async salvarRelato(id, relato) {
      if (relato.length > 20000) throw new Error('O relato passa de 20 mil caracteres.')
      RELATOS[id] = relato.trim()
      ;(HIST[id] ??= []).unshift({ evento: 'relato', de: null, para: null, detalhe: 'Atualizou o relato do cliente', quem: 'Ana Prado', em: new Date().toISOString() })
    },
    async biblioteca() { return BIBLIOTECA.map((b) => ({ ...b })) },
    async salvarBiblioteca(id, item, arquivo) {
      if (item.titulo.trim().length < 2) throw new Error('Dê um título.')
      if (!arquivo && !item.link.trim() && !item.conteudo.trim() && !id) throw new Error('Anexe um arquivo, cole o texto ou informe um link.')
      const base = { tipo: item.tipo, titulo: item.titulo.trim(), area: item.area || null, peca: item.peca.trim() || null, conteudo: item.conteudo || null, link: item.link.trim() || null, pasta: item.pasta.trim() || null, etiquetas: item.etiquetas }
      const agora = new Date().toISOString()
      if (id) {
        const b = BIBLIOTECA.find((x) => x.id === id)
        if (b) {
          if (b.titulo !== base.titulo || b.conteudo !== base.conteudo || b.tipo !== base.tipo) (VERSOES_WIKI[id] ??= []).unshift({ id: `v${Date.now()}`, titulo: b.titulo, tipo: b.tipo, conteudo: b.conteudo, arquivoNome: b.arquivoNome, salvoPor: 'ana@silvaprado.exemplo.br', salvoEm: b.atualizadoEm ?? b.criadoEm })
          Object.assign(b, base, { atualizadoEm: agora }, arquivo ? { arquivoNome: arquivo.name, tamanho: arquivo.size } : {})
        }
      } else BIBLIOTECA.push({ id: `b${Date.now()}`, ...base, arquivo: null, arquivoNome: arquivo?.name ?? null, tamanho: arquivo?.size ?? null, criadoPor: 'ana@silvaprado.exemplo.br', criadoEm: agora, atualizadoEm: null })
    },
    async retirarBiblioteca(id) { const i = BIBLIOTECA.findIndex((b) => b.id === id); if (i >= 0) BIBLIOTECA.splice(i, 1) },
    async versoesWiki(id) { return (VERSOES_WIKI[id] ?? []).map((v) => ({ ...v })) },
    async restaurarWiki(versaoId) {
      for (const [id, lista] of Object.entries(VERSOES_WIKI)) {
        const v = lista.find((x) => x.id === versaoId); const b = BIBLIOTECA.find((x) => x.id === id)
        if (v && b) { lista.unshift({ id: `v${Date.now()}`, titulo: b.titulo, tipo: b.tipo, conteudo: b.conteudo, arquivoNome: b.arquivoNome, salvoPor: 'ana@silvaprado.exemplo.br', salvoEm: b.atualizadoEm ?? b.criadoEm }); Object.assign(b, { titulo: v.titulo, tipo: v.tipo, conteudo: v.conteudo, atualizadoEm: new Date().toISOString() }); return }
      }
      throw new Error('Versão não encontrada.')
    },
    async linkArquivo() { throw new Error('Na demonstração os arquivos não são guardados.') },
    async integracoes() { return INTEGRACOES.map((i) => ({ ...i })) },
    async salvarIntegracao(servico, ativo, modo, limite) {
      const i = INTEGRACOES.find((x) => x.servico === servico)!
      if (ativo && servico !== 'google_drive' && !i.temChave) throw new Error('Cadastre a chave antes de ativar.')
      Object.assign(i, { ativo, modo: modo ?? i.modo, limiteMensal: limite ?? null, configuradoEm: new Date().toISOString(), configuradoPor: 'ana@silvaprado.exemplo.br' })
    },
    async salvarChave(servico, chave) {
      const c = chave.trim()
      if (c.length < 20 || /\s/.test(c)) throw new Error('A chave não parece válida.')
      if (servico === 'claude' && !c.startsWith('sk-ant-')) throw new Error('A chave da Claude começa com sk-ant-.')
      const i = INTEGRACOES.find((x) => x.servico === servico)!
      Object.assign(i, { temChave: true, chaveFinal: c.slice(-4), configuradoEm: new Date().toISOString(), configuradoPor: 'ana@silvaprado.exemplo.br' })
      return c.slice(-4)
    },
    async conectores() { return CONECTORES_DEMO.map((c) => ({ ...c, config: { ...c.config } })) },
    async conectorSalvar(id, config, segredo) {
      const def = CONECTORES.find((c) => c.conector === id)
      const atual = CONECTORES_DEMO.find((c) => c.conector === id)
      const erro = def ? validarCampos(def, { ...config, ...(segredo ? { chave: segredo } : {}) }, !!atual?.temSegredo) : 'Conector desconhecido.'
      if (erro) throw new Error(erro)
      const e = atual ?? novoConectorDemo(id)
      if (!atual) CONECTORES_DEMO.push(e)
      Object.assign(e, { config: { ...config }, ultimoTesteOk: null }, segredo ? { temSegredo: true, final: segredo.trim().slice(-4) } : {})
    },
    async conectorAtivar(id, ativo) {
      const e = CONECTORES_DEMO.find((c) => c.conector === id)
      if (!e) throw new Error('Configure o conector antes.')
      const def = CONECTORES.find((c) => c.conector === id)
      if (ativo && def?.campos?.some((f) => f.tipo === 'segredo') && !e.temSegredo) throw new Error('Salve a chave antes de ligar.')
      if (ativo && id.startsWith('ia_')) for (const o of CONECTORES_DEMO) if (o.conector.startsWith('ia_')) o.ativo = false
      e.ativo = ativo
    },
    async conectorRemover(id) { const i = CONECTORES_DEMO.findIndex((c) => c.conector === id); if (i >= 0) CONECTORES_DEMO.splice(i, 1) },
    async conectorEndereco(id) {
      const e = CONECTORES_DEMO.find((c) => c.conector === id) ?? (CONECTORES_DEMO.push(novoConectorDemo(id)), CONECTORES_DEMO[CONECTORES_DEMO.length - 1])
      Object.assign(e, { temWebhook: true, ativo: true })
      return `https://exemplo.supabase.co/functions/v1/conectores?w=${'d'.repeat(48)}`
    },
    async conectorAcao(acao, id) {
      const e = CONECTORES_DEMO.find((c) => c.conector === id)
      const msg = acao === 'testar' ? 'Na demonstração nada sai do aparelho: o teste real roda no servidor.' : 'Na demonstração nada é importado.'
      if (e && acao === 'testar') Object.assign(e, { ultimoTesteEm: new Date().toISOString(), ultimoTesteOk: true, ultimoTesteMsg: msg })
      return { ok: true, mensagem: msg }
    },
    async removerChave(servico) { Object.assign(INTEGRACOES.find((x) => x.servico === servico)!, { temChave: false, chaveFinal: null, ativo: false }) },
    async agentes() {
      const ativas = (AREAS[atual] ?? []).map((a) => a.area)
      return CATALOGO.filter((c) => !AGENTES_EM_BREVE.includes(c.agente) && (!c.areas || c.areas.some((a) => ativas.includes(a)))).map((c) => {
        const cfg = CONFIG_AGENTES[`${atual}:${c.agente}`] ?? { ativo: false, etapas: [], modeloId: null, parametros: {} }
        return { ...c, ordem: 0, ...cfg, bloqueioBasico: null, bloqueioCompleto: null, modeloTitulo: BIBLIOTECA.find((b) => b.id === cfg.modeloId)?.titulo ?? null }
      })
    },
    async agentesPorEtapa() { return null },
    async automacoes(): Promise<GaleriaAutomacoes> {
      const etapas = [...new Set((AREAS[atual] ?? []).flatMap((a) => (ETAPAS[a.area] ?? []).map((e) => e.status)).concat('Concedido'))]
      return {
        limite: 10, gestor: true, equipe: EQUIPE.map((e) => ({ email: e.email, nome: e.nome })), etapas,
        itens: CATALOGO_AUTOMACOES.map((c) => {
          const e = AUTOMACOES_DEMO[`${atual}:${c.modelo}`]
          return { ...c, ativo: e?.ativo ?? false, parametros: e?.parametros ?? {}, simuladaEm: e?.simuladaEm ?? null, simuladaParametros: e?.simuladaParametros ?? null,
            simuladaTotal: e?.simuladaTotal ?? null, ligadaEm: e?.ligadaEm ?? null, ligadaPor: e?.ligadaPor ?? null, rodouEm: null, criouTotal: 0, ultimoErro: null }
        }),
      }
    },
    async simularAutomacao(modelo, parametros) {
      const c = CATALOGO_AUTOMACOES.find((x) => x.modelo === modelo)
      if (!c) throw new Error('Automação desconhecida.')
      const g = await this.automacoes()
      const erro = validarParametros(c.campos, parametros, { equipe: g!.equipe.map((e) => e.email), etapas: g!.etapas })
      if (erro) throw new Error(erro)
      const p = normalizarParametros(c.campos, parametros)
      const itens = (EXEMPLOS_AUTO[modelo] ?? []).map((x) => ({ ...x, responsavel: EQUIPE[1].email, prazo: dia(0), quando: new Date(Date.now() - 3 * 86400000).toISOString(), ja: false }))
      const k = `${atual}:${modelo}`
      const e = AUTOMACOES_DEMO[k] ?? { ativo: false, parametros: p, simuladaEm: null, simuladaParametros: null, simuladaTotal: null, ligadaEm: null, ligadaPor: null }
      AUTOMACOES_DEMO[k] = { ...e, parametros: e.ativo ? e.parametros : p, simuladaEm: new Date().toISOString(), simuladaParametros: p, simuladaTotal: itens.length }
      return { total: itens.length, itens, parametros: p }
    },
    async salvarAutomacao(modelo, ativo, parametros, confirmo) {
      const c = CATALOGO_AUTOMACOES.find((x) => x.modelo === modelo)
      if (!c) throw new Error('Automação desconhecida.')
      const k = `${atual}:${modelo}`
      const e = AUTOMACOES_DEMO[k]
      if (!ativo) { if (e) AUTOMACOES_DEMO[k] = { ...e, ativo: false }; return }
      const g = (await this.automacoes())!
      const erro = validarParametros(c.campos, parametros, { equipe: g.equipe.map((x) => x.email), etapas: g.etapas })
      if (erro) throw new Error(erro)
      const p = normalizarParametros(c.campos, parametros)
      if (!confirmo) throw new Error('Confirme para ligar.')
      if (!e || !simulacaoValida(e, p)) throw new Error('Simule com estes ajustes antes de ligar.')
      if (!cabeNoPlano(g, modelo)) throw new Error(`Seu plano permite ${g.limite} automações ligadas. Pause uma para ligar esta.`)
      AUTOMACOES_DEMO[k] = { ...e, ativo: true, parametros: p, ligadaEm: e.ativo ? e.ligadaEm : new Date().toISOString(), ligadaPor: EQUIPE[0].email }
    },
    async rodarAutomacoes() { return 0 },
    async chatbotRoteiro() { return ROTEIRO_DEMO.atual },
    async chatbotAtivar(ativo) {
      if (!ROTEIRO_DEMO.atual) throw new Error('Salve o roteiro antes de ligar.')
      if (ativo) throw new Error('Ligue o WhatsApp oficial em Integrações antes.')
      ROTEIRO_DEMO.atual = { ...ROTEIRO_DEMO.atual, ativo } as Roteiro
    },
    async salvarChatbot(r) {
      const e = validarRoteiro(r); if (e.length) throw new Error(e[0])
      ROTEIRO_DEMO.atual = structuredClone(r)
    },
    async mensagensEtapa() { return Object.entries(MENSAGENS_ETAPA).map(([etapa, texto]) => ({ etapa, texto })) },
    async salvarMensagemEtapa(etapa, texto) {
      const t = texto.trim()
      if (!t) { delete MENSAGENS_ETAPA[etapa]; return }
      if (t.length < 10 || t.length > 1500) throw new Error('Mensagem com 10 a 1.500 letras.')
      MENSAGENS_ETAPA[etapa] = t
    },
    async configurarAgente(agente, ativo, etapas, modeloId, parametros) {
      const c = CATALOGO.find((x) => x.agente === agente)
      if (!c) throw new Error('Agente desconhecido.')
      if (ativo && ['organizadora', 'verbas'].includes(agente)) throw new Error('Este agente não está disponível.')
      const modo = c.semCusto ? 'basico' : (parametros?.modo === 'completo' || parametros?.modo === 'basico' ? parametros.modo : (c.modoBasico ? 'basico' : 'completo'))
      if (ativo && modo === 'basico' && !c.modoBasico) throw new Error('Este agente só funciona com a IA própria do escritório.')
      if (ativo && modo === 'basico' && etapas.length === 0) throw new Error('Escolha ao menos uma etapa.')
      const dias = Number(parametros?.dias ?? 5)
      if (agente === 'acompanhamento' && (!Number.isInteger(dias) || dias < 1 || dias > 60)) throw new Error('Informe de 1 a 60 dias úteis.')
      const claude = INTEGRACOES[0]
      if (ativo && modo === 'completo' && c.precisa.includes('claude') && !(claude.ativo && claude.temChave)) throw new Error('Conecte a IA própria em Integrações para usar o modo completo, ou escolha o modo básico.')
      if (ativo && modo === 'completo' && c.usaModelo && !modeloId) throw new Error('Escolha o modelo da Biblioteca que este agente vai usar.')
      const ordem = Math.max(0, Math.min(99, Number(parametros?.ordem ?? 0) || 0))
      CONFIG_AGENTES[`${atual}:${agente}`] = { ativo, etapas, modeloId, ordem, parametros: agente === 'acompanhamento' ? { modo, dias } : { modo } }
    },
    async atencao() {
      const hoje = diaSP(new Date())
      const dia = (n: number) => { const d = new Date(`${hoje}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
      const itens: ItemAtencao[] = []
      const fatal = tarefasDemo().find((t) => t.status === 'aberta' && t.fatal && t.prazo)
      if (fatal?.prazo) itens.push({ tipo: 'prazo', id: fatal.id, evento: null, titulo: fatal.titulo, detalhe: `Fatal ${fatal.prazo.slice(8, 10)}/${fatal.prazo.slice(5, 7)}`, dia: fatal.prazo, responsavel: fatal.responsavel, clienteId: null, casoId: null, gravidade: 'alta', escalado: fatal.responsavel !== 'ana.prado@silvaprado.exemplo.br' })
      const ignorar = REGRAS_DEMO.paradoIgnorar
      for (const c of CASOS) {
        if (c.dias >= REGRAS_DEMO.paradoDias && !ignorar.includes(c.status)) itens.push({ tipo: 'parado', id: c.id, evento: null, titulo: c.cliente, detalhe: `Em "${c.status}" há ${c.dias} dias`, dia: dia(-c.dias), responsavel: null, clienteId: null, casoId: c.id, gravidade: c.dias >= REGRAS_DEMO.paradoDias * 2 ? 'alta' : 'media', escalado: false })
      }
      if (!PREPAROS.has('pericia:demo-p1')) itens.push({ tipo: 'preparo', id: 'demo-p1', evento: 'pericia', titulo: 'Paulo Henrique Dias', detalhe: `Perícia ${dia(2).slice(8, 10)}/${dia(2).slice(5, 7)} às 09:30 · Justiça Federal — Joinville/SC`, dia: dia(2), responsavel: 'julia.costa@silvaprado.exemplo.br', clienteId: null, casoId: null, gravidade: 'media', escalado: true })
      return ordenarAtencao(itens)
    },
    async criarPreparo(evento, id) {
      const chave = `${evento}:${id}`
      const ja = PREPAROS.has(chave)
      const prazo = diaSP(new Date())
      if (!ja) {
        PREPAROS.add(chave)
        tarefasDemo().push({ id: `t-prep-${id}`, titulo: `Preparar ${evento === 'pericia' ? 'perícia' : 'audiência'}: Paulo Henrique Dias`, detalhe: 'Roteiro de preparação', prazo, fatal: false, responsavel: 'julia.costa@silvaprado.exemplo.br', status: 'aberta' })
      }
      return { ja, prazo }
    },
    async regrasAtencao() { return { ...REGRAS_DEMO, paradoIgnorar: [...REGRAS_DEMO.paradoIgnorar], rodizio: Object.fromEntries(Object.entries(REGRAS_DEMO.rodizio).map(([k, v]) => [k, [...v]])) } },
    async salvarRegrasAtencao(r) {
      const erro = validarRegras(r)
      if (erro) throw new Error(erro)
      REGRAS_DEMO = { ...r, paradoIgnorar: [...r.paradoIgnorar], rodizio: Object.fromEntries(Object.entries(r.rodizio).map(([k, v]) => [k, [...v]])) }
      return this.regrasAtencao()
    },
    async duplicados() { return DUPLICADOS.filter((p) => !IGNORADOS.has(`${p.a.id}|${p.b.id}`)).map((p) => ({ ...p, motivos: [...p.motivos] })) },
    async ignorarDuplicado(a, b) { const [x, y] = [a, b].sort(); IGNORADOS.add(`${x}|${y}`) },
    async cargaEquipe() {
      return EQUIPE.map((p) => {
        const tarefas = tarefasDemo().filter((t) => t.status === 'aberta' && t.responsavel === p.email).length
        return { email: p.email, nome: p.nome, tarefas, casos: 0, total: tarefas }
      }).sort((a, b) => a.total - b.total || a.email.localeCompare(b.email))
    },
    async publicacoes(dias, soPublicacoes) {
      const desde = Date.now() - dias * 864e5
      return PUBLICACOES.filter((p) => Date.parse(p.quando) >= desde && (!soPublicacoes || p.publicacao)).map((p) => ({ ...p }))
    },
    async decisoesPublicacoes() { return [...DECISOES_DEMO.values()].map((d) => ({ ...d })) },
    async decidirPublicacao(id, decisao, motivo) {
      if (!decisao) { DECISOES_DEMO.delete(id); return }
      if (decisao === 'descartar' && !motivo?.trim()) throw new Error('Diga o motivo do descarte.')
      DECISOES_DEMO.set(id, { id, decisao, motivo: motivo?.trim() || null, porEmail: 'ana@silvaprado.exemplo.br', porNome: 'Ana Prado', em: new Date().toISOString() })
    },
    async oabs() { return { oabs: [...OABS_DEMO], daEquipe: [{ nome: 'Ana Prado', oab: 'OAB/SP 123.456' }] } },
    async salvarOabs(oabs) {
      const lista: string[] = []
      for (const o of oabs.filter((x) => x.trim())) {
        const n = oabTela(o); if (!n) throw new Error(`OAB "${o.slice(0, 30)}" não entendida. Use número e estado, por exemplo 12.345/SC.`)
        if (!lista.includes(n)) lista.push(n)
      }
      OABS_DEMO.splice(0, OABS_DEMO.length, ...lista)
      return lista
    },
    async chamados() { return DEMO_PV.chamados.map((c) => ({ ...c, mensagens: [...c.mensagens] })) },
    async abrirChamado(assunto, categoria, texto) {
      if (assunto.trim().length < 3 || texto.trim().length < 5) throw new Error('Escreva o assunto e conte o que aconteceu.')
      const agora = new Date().toISOString()
      DEMO_PV.chamados.unshift({ id: `ch-${Date.now()}`, escritorio: 'demo', escritorioNome: 'Silva & Prado Advocacia', assunto: assunto.trim(), categoria, status: 'aberto', abertoPor: 'voce@exemplo.br', criadoEm: agora,
        prazoResposta: new Date(Date.now() + 6 * 3600e3).toISOString(), respondidoEm: null, resolvidoEm: null, mensagens: [{ autor: 'voce@exemplo.br', hiadv: false, texto: texto.trim(), em: agora }] })
    },
    async responderChamado(id, texto) { const c = DEMO_PV.chamados.find((x) => x.id === id); if (!c) throw new Error('Chamado não encontrado.'); c.mensagens.push({ autor: 'voce@exemplo.br', hiadv: false, texto, em: new Date().toISOString() }); c.status = 'aberto' },
    async resolverChamado(id) { const c = DEMO_PV.chamados.find((x) => x.id === id); if (c) { c.status = 'resolvido'; c.resolvidoEm = new Date().toISOString() } },
    async implantacao() { return { feitos: { ...DEMO_PV.feitos }, agenda: { inicio: '2026-12-07', fundador: 'Deividy', obs: null, concluidaEm: null } } },
    async marcarImplantacao(item, feito) { if (feito) DEMO_PV.feitos[item] = { em: new Date().toISOString(), por: 'voce@exemplo.br' }; else delete DEMO_PV.feitos[item] },
    async agendarImplantacao() { /* demonstração */ },
    async dadosCobranca() { return DEMO_PV.dados },
    async contratar(plano, d) {
      const valor = plano === 'pro' ? 99.9 : plano === 'premium' ? 184.5 : 328.79
      DEMO_PV.dados = d
      const venc = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10)
      DEMO_PV.cobrancas.unshift({ id: `cb-${Date.now()}`, escritorio: 'demo', descricao: `HiAdv · mensalidade`, valor, vencimento: venc, referencia: 'plano', status: 'rascunho', linkFatura: null, linkBoleto: null, linhaDigitavel: null, pixCopia: null, erro: null, pagoEm: null })
      return { cobranca: DEMO_PV.cobrancas[0]!.id, vencimento: venc, valor }
    },
    async minhasCobrancas() { return DEMO_PV.cobrancas.map((c) => ({ ...c })) },
    async emitirCobranca() { throw new Error('Na demonstração o boleto não é emitido.') },
    async centralCobrancas() { return DEMO_PV.cobrancas.map((c) => ({ ...c, escritorioNome: 'Silva & Prado Advocacia' })) },
    async criarCobranca() { throw new Error('Na demonstração não há cobrança real.') },
    async cancelarCobranca() { /* demonstração */ },
    async cobrancaConfig() { return { ambiente: 'sandbox' as const, temChave: false, temWebhook: false } },
    async salvarCobrancaConfig() { throw new Error('Na demonstração a chave não é guardada.') },
    async centralPosVenda() { return [] },
    async feriadosLocais() { return [...FERIADOS_LOCAIS_DEMO].sort((a, b) => a.dia.localeCompare(b.dia)) },
    async salvarFeriadoLocal(dia, nome) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || nome.trim().length < 2) throw new Error('Informe a data e o nome do feriado.')
      const i = FERIADOS_LOCAIS_DEMO.findIndex((f) => f.dia === dia)
      if (i >= 0) FERIADOS_LOCAIS_DEMO[i] = { ...FERIADOS_LOCAIS_DEMO[i], nome: nome.trim() }
      else FERIADOS_LOCAIS_DEMO.push({ id: `fl-${dia}`, dia, nome: nome.trim() })
    },
    async removerFeriadoLocal(id) { const i = FERIADOS_LOCAIS_DEMO.findIndex((f) => f.id === id); if (i >= 0) FERIADOS_LOCAIS_DEMO.splice(i, 1) },
    async calcularPrazo(p) {
      const erro = validarPrazo(p); if (erro) throw new Error(erro)
      const util = (d: Date) => !naoContaDemo(d)
      const d = new Date(p.inicio + 'T12:00:00Z')
      if (p.disponibilizacao) { do d.setUTCDate(d.getUTCDate() + 1); while (!util(d)) }
      const publicacao = d.toISOString().slice(0, 10)
      if (p.contagem === 'corridos') { d.setUTCDate(d.getUTCDate() + p.dias); while (!util(d)) d.setUTCDate(d.getUTCDate() + 1) }
      else { let k = 0; while (k < p.dias) { d.setUTCDate(d.getUTCDate() + 1); if (util(d)) k++ } }
      return { publicacao, fim: d.toISOString().slice(0, 10), coberturaAte: '2028-01-20', pulados: [] }
    },
    async finLista(de, ate) {
      return LANCAMENTOS.filter((l) => (l.vencimento >= de && l.vencimento <= ate) || (!l.pagoEm && l.vencimento < de)).map((l) => ({ ...l }))
    },
    async finLancar(l) {
      const erro = validarLancamento(l); if (erro) throw new Error(erro)
      if (l.pago && travado(l.vencimento)) throw new Error(`O mês de ${l.vencimento.slice(5, 7)}/${l.vencimento.slice(0, 4)} está fechado. Peça ao ADM para reabrir.`)
      const cli = CLIENTES.find((c) => c.id === l.cliente)
      LANCAMENTOS.push({ id: `l${Date.now()}`, sentido: l.sentido, etiqueta: l.etiqueta.trim() || (l.sentido === 'entrada' ? 'Honorários' : 'Despesas'), titulo: l.titulo.trim(), descricao: null,
        valor: lerValor(l.valor)!, vencimento: l.vencimento, pagoEm: l.pago ? l.vencimento : null, clienteId: cli?.id ?? null, cliente: cli?.nome ?? null, telefone: cli?.telefone ?? null, honorarioId: null })
    },
    async finBaixar(id, pagoEm) {
      const l = LANCAMENTOS.find((x) => x.id === id); if (!l) throw new Error('Lançamento não encontrado.')
      const dia = travado(l.pagoEm) ? l.pagoEm : travado(pagoEm) ? pagoEm : null
      if (dia) throw new Error(`O mês de ${dia.slice(5, 7)}/${dia.slice(0, 4)} está fechado. Peça ao ADM para reabrir.`)
      l.pagoEm = pagoEm
    },
    async finCobrancas() {
      const asaas = CONECTORES_DEMO.find((c) => c.conector === 'asaas')
      const amb = asaas?.config.ambiente === 'producao' ? 'producao' : asaas ? 'sandbox' : null
      return { ligado: !!asaas?.ativo, ambiente: amb, itens: COBRANCAS_DEMO.map((c) => ({ ...c })) }
    },
    async finAsaasCobrar(lancamentoId) {
      const asaas = CONECTORES_DEMO.find((c) => c.conector === 'asaas')
      if (!asaas?.ativo) return { ok: false, mensagem: 'Ligue o Asaas do escritório em Integrações.' }
      const l = LANCAMENTOS.find((x) => x.id === lancamentoId); if (!l) return { ok: false, mensagem: 'Parcela não encontrada.' }
      const atual = [...COBRANCAS_DEMO].reverse().find((c) => c.lancamentoId === l.id)
      const motivo = motivoSemBoleto(l, atual); if (motivo) return { ok: false, mensagem: motivo }
      const n = COBRANCAS_DEMO.length + 1
      COBRANCAS_DEMO.push({ id: `cob${n}`, lancamentoId: l.id, ambiente: asaas.config.ambiente === 'producao' ? 'producao' : 'sandbox', status: 'emitida', valor: l.valor,
        vencimento: vencimentoBoleto(l.vencimento, new Date().toISOString().slice(0, 10)), linkFatura: `https://sandbox.asaas.com/i/demo${n}`,
        linhaDigitavel: '00190.00009 01234.567890 12345.678901 1 99990000050000', pixCopia: '00020126580014br.gov.bcb.pix0136demonstracao-hiadv5204000053039865802BR6304ABCD', erro: null })
      return { ok: true, mensagem: 'Na demonstração nada sai do aparelho: boleto de exemplo gerado.' }
    },
    async finAsaasCancelar(cobrancaId) {
      const c = COBRANCAS_DEMO.find((x) => x.id === cobrancaId)
      if (!c || !['emitida', 'vencida'].includes(c.status)) return { ok: false, mensagem: 'Só boleto em aberto pode ser cancelado.' }
      c.status = 'cancelada'
      return { ok: true, mensagem: 'Boleto cancelado.' }
    },
    async finCategorias() { return CATEGORIAS_DEMO.map((c) => ({ ...c })) },
    async finCategoriaSalvar(c) {
      const e = validarCategoria(c.nome); if (e) throw new Error(e)
      const nome = c.nome.trim()
      if (!c.id) {
        const sentido = c.sentido ?? 'saida'
        if (CATEGORIAS_DEMO.some((x) => x.sentido === sentido && x.nome.toLowerCase() === nome.toLowerCase())) throw new Error('Já existe uma categoria com esse nome.')
        CATEGORIAS_DEMO.push({ id: `cat${Date.now()}`, nome, sentido, grupo: sentido === 'entrada' ? 'receita' : c.grupo === 'imposto' ? 'imposto' : 'despesa', ativo: true })
        return
      }
      const x = CATEGORIAS_DEMO.find((k) => k.id === c.id); if (!x) throw new Error('Categoria não encontrada.')
      if (x.nome !== nome) for (const l of LANCAMENTOS) if (l.sentido === x.sentido && l.etiqueta.trim().toLowerCase() === x.nome.toLowerCase()) l.etiqueta = nome
      x.nome = nome; if (x.sentido === 'saida' && (c.grupo === 'imposto' || c.grupo === 'despesa')) x.grupo = c.grupo
      if (typeof c.ativo === 'boolean') x.ativo = c.ativo
    },
    async finDre(de, ate) {
      const m = new Map<string, { mes: string; sentido: Lancamento['sentido']; categoria: string; grupo: GrupoDre; total: number; qtd: number }>()
      for (const l of LANCAMENTOS) {
        if (!l.pagoEm || l.pagoEm < de || l.pagoEm > ate) continue
        const categoria = categoriaDe(l)?.nome ?? (l.etiqueta.trim() || 'Sem categoria')
        const k = `${l.pagoEm.slice(0, 7)}|${l.sentido}|${categoria}`
        const x = m.get(k) ?? { mes: l.pagoEm.slice(0, 7), sentido: l.sentido, categoria, grupo: grupoDe(l), total: 0, qtd: 0 }
        x.total = Math.round((x.total + l.valor) * 100) / 100; x.qtd++; m.set(k, x)
      }
      return [...m.values()]
    },
    async finFechamentos(de, ate) { return FECHAMENTOS_DEMO.filter((f) => f.mes >= de.slice(0, 7) && f.mes <= ate.slice(0, 7)).map((f) => ({ ...f })) },
    async finFecharPrevia(mes) {
      const doMes = (d: string | null) => !!d && d.slice(0, 7) === mes
      const soma = (s: Lancamento['sentido']) => Math.round(LANCAMENTOS.filter((l) => l.sentido === s && doMes(l.pagoEm)).reduce((t, l) => t + l.valor, 0) * 100) / 100
      return { recebido: soma('entrada'), pago: soma('saida'), pendentes: LANCAMENTOS.filter((l) => !l.pagoEm && doMes(l.vencimento)).length, fechado: travado(`${mes}-01`), pode: mes < new Date().toISOString().slice(0, 7) }
    },
    async finFechar(mes) {
      const p = await this.finFecharPrevia(mes)
      if (!p.pode) throw new Error('Só dá para fechar um mês que já terminou.')
      if (p.fechado) throw new Error('Este mês já está fechado.')
      FECHAMENTOS_DEMO.push({ mes, fechadoPor: 'voce@demo', fechadoEm: new Date().toISOString(), recebido: p.recebido, pago: p.pago, pendentes: p.pendentes })
    },
    async finReabrir(mes, motivo) {
      if (motivo.trim().length < 5) throw new Error('Escreva o motivo (pelo menos 5 letras).')
      const i = FECHAMENTOS_DEMO.findIndex((f) => f.mes === mes); if (i < 0) throw new Error('Este mês não está fechado.')
      FECHAMENTOS_DEMO.splice(i, 1)
    },
    async finExportar(de, ate) {
      return LANCAMENTOS.filter((l) => l.pagoEm && l.pagoEm >= de && l.pagoEm <= ate).sort((a, b) => a.pagoEm!.localeCompare(b.pagoEm!)).map((l) => ({
        data: l.pagoEm!, vencimento: l.vencimento, sentido: l.sentido, categoria: categoriaDe(l)?.nome ?? (l.etiqueta.trim() || 'Sem categoria'), grupo: grupoDe(l),
        descricao: l.titulo, cliente: l.cliente, documento: l.clienteId ? CPFS[l.clienteId] ?? null : null, valor: l.valor,
        forma: COBRANCAS_DEMO.some((c) => c.lancamentoId === l.id && c.status === 'paga') ? 'Asaas' : 'Baixa manual',
        nota: NOTAS_DEMO.find((n) => n.lancamentoId === l.id && n.status === 'emitida')?.numero ?? null,
      }))
    },
    async finNotas() {
      const asaas = CONECTORES_DEMO.find((c) => c.conector === 'asaas')
      const cfg = (asaas?.config ?? {}) as Record<string, string>
      const ligado = !!asaas?.ativo && !!cfg.nfse_servico_nome && !!(cfg.nfse_servico_id || cfg.nfse_servico_codigo)
      return { ligado, servico: cfg.nfse_servico_nome ?? null, descricao: cfg.nfse_descricao ?? null, iss: cfg.nfse_iss ?? null, ambiente: asaas ? (cfg.ambiente === 'producao' ? 'producao' : 'sandbox') : null, itens: NOTAS_DEMO.map((n) => ({ ...n })) }
    },
    async finAsaasNota(lancamentoId, descricao) {
      const notas = await this.finNotas('', '')
      if (!notas.ligado) return { ok: false, mensagem: 'Preencha o serviço municipal da nota no Asaas, em Integrações.' }
      const l = LANCAMENTOS.find((x) => x.id === lancamentoId); if (!l) return { ok: false, mensagem: 'Parcela não encontrada.' }
      const atual = [...NOTAS_DEMO].reverse().find((n) => n.lancamentoId === l.id)
      const motivo = motivoSemNota(l, atual); if (motivo) return { ok: false, mensagem: motivo }
      if (!l.clienteId || !CPFS[l.clienteId]) return { ok: false, mensagem: 'Cadastre o CPF ou CNPJ do cliente para emitir a nota.' }
      if (descricao.trim().length < 5) return { ok: false, mensagem: 'Descreva o serviço (5 a 1000 letras).' }
      const n = NOTAS_DEMO.length + 1
      NOTAS_DEMO.push({ id: `nf${n}`, lancamentoId: l.id, ambiente: notas.ambiente ?? 'sandbox', status: 'emitida', valor: l.valor, descricao: descricao.trim(), numero: String(1000 + n), linkPdf: null, linkXml: null, erro: null })
      return { ok: true, mensagem: 'Na demonstração nada sai do aparelho: nota de exemplo emitida.' }
    },
    async finAsaasNotaCancelar(notaId) {
      const n = NOTAS_DEMO.find((x) => x.id === notaId)
      if (!n || !notaCancelavel(n)) return { ok: false, mensagem: 'Esta nota não pode ser cancelada agora.' }
      n.status = 'cancelada'
      return { ok: true, mensagem: 'Nota cancelada.' }
    },
    async honorarioCriar(h) {
      const erro = validarHonorario(h); if (erro) throw new Error(erro)
      const cli = CLIENTES.find((c) => c.id === h.cliente); if (!cli) throw new Error('Cliente não encontrado.')
      const id = `h${Date.now()}`
      HONORARIOS.push({ id, clienteId: cli.id, tipo: h.tipo, descricao: h.descricao.trim() || null, valorFixo: h.tipo === 'exito' ? null : lerValor(h.valorFixo), parcelas: h.tipo === 'exito' ? null : Number(h.parcelas), percentualExito: h.tipo === 'fixo' ? null : lerValor(h.percentualExito), status: 'ativo', criadoEm: new Date().toISOString() })
      if (h.tipo !== 'exito') {
        const ps = previaParcelas(lerValor(h.valorFixo)!, Number(h.parcelas), h.primeiroVencimento)
        ps.forEach((p, i) => LANCAMENTOS.push({ id: `${id}-${i}`, sentido: 'entrada', etiqueta: 'Honorários', titulo: `Parcela ${i + 1}/${ps.length} · ${cli.nome}`, descricao: null, valor: p.valor, vencimento: p.vencimento, pagoEm: null, clienteId: cli.id, cliente: cli.nome, telefone: cli.telefone, honorarioId: id }))
      }
    },
    async honorarioExito(id, valorRecebido) {
      const h = HONORARIOS.find((x) => x.id === id); if (!h?.percentualExito) throw new Error('Contrato com êxito não encontrado.')
      const cli = CLIENTES.find((c) => c.id === h.clienteId)!
      const v = Math.round(valorRecebido * h.percentualExito) / 100
      LANCAMENTOS.push({ id: `l${Date.now()}`, sentido: 'entrada', etiqueta: 'Honorários', titulo: `Êxito ${h.percentualExito}% · ${cli.nome}`, descricao: null, valor: v, vencimento: diaSP(new Date()), pagoEm: null, clienteId: cli.id, cliente: cli.nome, telefone: cli.telefone, honorarioId: id })
      return v
    },
    async honorariosCliente(clienteId) {
      const hoje = diaSP(new Date())
      return HONORARIOS.filter((h) => h.clienteId === clienteId).map(({ clienteId: _c, ...h }) => {
        const ls = LANCAMENTOS.filter((l) => l.honorarioId === h.id)
        const soma = (xs: typeof ls) => Math.round(xs.reduce((s, x) => s + x.valor, 0) * 100) / 100
        return { ...h, recebido: soma(ls.filter((l) => l.pagoEm)), aReceber: soma(ls.filter((l) => !l.pagoEm)), atrasado: soma(ls.filter((l) => !l.pagoEm && l.vencimento < hoje)) }
      })
    },
    async documentoDados(clienteId, casoId) {
      const c = CLIENTES.find((x) => x.id === clienteId); if (!c) throw new Error('Cliente não encontrado.')
      const caso = casoId ? CASOS.find((x) => x.id === casoId) : undefined
      return {
        cliente: { nome: c.nome, cpf: CPFS[c.id] ?? null, telefone: c.telefone, email: null, ...(DADOS_CLIENTE[c.id] ?? {}) },
        caso: caso ? { area: AREA_DO_CASO[caso.id] ?? 'trabalhista', produto: null, nb: null, dib: null, dcb: null, data_acidente: null, causa_acidente: null, sequela: null, profissao_epoca: null, uf: null, relato: RELATOS[caso.id] ?? null, processo: caso.numeroCnj } : null,
        escritorio: { nome: 'Silva & Prado Advocacia', cidade: 'São Paulo/SP', oabs: [...OABS_DEMO] },
        advogado: { nome: 'Ana Prado', oab: 'OAB/SP 123.456' },
      }
    },
    async salvarDadosCliente(clienteId, dados) {
      const atual = { ...(DADOS_CLIENTE[clienteId] ?? {}) } as Record<string, string>
      for (const [k, v] of Object.entries(dados)) { const t = String(v ?? '').trim(); if (t) atual[k] = t; else delete atual[k] }
      DADOS_CLIENTE[clienteId] = atual
    },
    async arquivoBiblioteca() { throw new Error('No modo demonstração os modelos em arquivo não são baixados. Use um modelo em texto.') },
    async relatorio(dias) {
      const mes = (n: number) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - n); return d.toISOString().slice(0, 7) }
      return {
        dias, casos: { abertos: CASOS.length, novos: 6, encerrados: 2 },
        etapas: [
          { area: 'administrativo', etapa: 'ag. docs do(a) cliente', casos: 3, media_dias: 14.5, maior_dias: 31 },
          { area: 'trabalhista', etapa: 'ag. audiência', casos: 2, media_dias: 9, maior_dias: 12 },
          { area: 'judicial', etapa: 'ag. perícia', casos: 2, media_dias: 5, maior_dias: 7 },
        ],
        ciclo: [{ area: 'administrativo', casos: 2, media_dias: 48 }],
        pessoas: [
          { email: 'ana@demo.hiadv', nome: 'Ana Prado', abertas: 6, atrasadas: 1, feitas: 14, no_prazo: 13, minutos: 1260, casos: 5 },
          { email: 'julia@demo.hiadv', nome: 'Júlia Costa', abertas: 9, atrasadas: 3, feitas: 21, no_prazo: 16, minutos: 2140, casos: 7 },
        ],
        atendimentos: { novos: LEADS.length + 9, contratou: 4, perdido: 3, em_aberto: LEADS.filter((l) => ['novo', 'conversa', 'proposta'].includes(l.etapa)).length,
          motivos: [{ motivo: 'Sem direito ao benefício', n: 2 }, { motivo: 'Parou de responder', n: 1 }] },
        clientes: { total: CLIENTES.length, novos: 4, origens: [{ origem: 'whatsapp', n: 3 }, { origem: 'indicação', n: 1 }] },
        prazos: { publicacoes: 12, cumpridos: 9, em_aberto: 3, vencidos: 0 },
        financeiro: { meses: [5, 4, 3, 2, 1, 0].map((n, i) => ({ mes: mes(n), recebido: 1500 + i * 400, pago: 600 + i * 50 })), em_atraso: 800, a_receber: 1300, clientes_em_atraso: 1 },
      }
    },
    async ativarArea(area, ativa) {
      const lista = AREAS[atual] ?? (AREAS[atual] = [])
      const i = lista.findIndex((a) => a.area === area)
      if (ativa && i < 0) lista.push({ area, nome: nomeDaArea(area), ordem: (lista.length + 1) * 10 })
      if (!ativa && i >= 0) lista.splice(i, 1)
      if (ativa && !ETAPAS[area]) ETAPAS[area] = [{ status: 'novo', ordem: 1, final: false, pedeMotivo: false }, { status: 'em andamento', ordem: 2, final: false, pedeMotivo: false }, { status: 'concluído', ordem: 3, final: true, pedeMotivo: false }]
    },
    async criarCliente(c) {
      const erro = validarCliente(c); if (erro) throw new Error(erro)
      const cpf = soDigitos(c.cpf)
      const ja = cpf ? CLIENTES.find((x) => CPFS[x.id] === cpf) : undefined
      if (ja) return { id: ja.id, ja: true }
      const id = `c${CLIENTES.length + 1}-${Date.now() % 100000}`
      CLIENTES.push({ id, nome: c.nome.replace(/\s+/g, ' ').trim(), telefone: soDigitos(c.telefone).replace(/^55(?=\d{10,11}$)/, '') || null, origem: 'equipe', desde: new Date().toISOString() })
      if (cpf) CPFS[id] = cpf
      if (c.codigo?.trim()) CODIGOS[id] = c.codigo.trim()
      return { id, ja: false }
    },
    async criarCaso(c) {
      const cli = CLIENTES.find((x) => x.id === c.cliente); if (!cli) throw new Error('Cliente não encontrado.')
      const etapas = etapasEmOrdem(c.area).filter((e) => !e.oculta && !e.final); if (!etapas.length) throw new Error('Essa área não está ativa no escritório.')
      const id = `k${CASOS.length + 1}-${Date.now() % 100000}`
      const prod = areaPrevidenciaria(c.area) ? (PRODUTOS_PREV.find((p) => p.valor === c.produto)?.doc ?? 'Outro benefício') : (c.area === 'trabalhista' ? 'Reclamação trabalhista' : c.area)
      CASOS.push({ id, cliente: cli.nome, status: etapas[0].status, dias: 0, produto: prod, numeroCnj: null, gateOk: 0, gateTotal: 5 })
      AREA_DO_CASO[id] = c.area; CLIENTE_DO_CASO[id] = cli.id
      if (c.relato.trim()) RELATOS[id] = c.relato.trim()
      return id
    },
    async importarClientes(itens, simular) {
      const vistos = new Set<string>(); let novos = 0, existentes = 0, erros = 0
      const linhas = itens.map((it, i) => {
        const erro = validarCliente(it); const cpf = soDigitos(it.cpf)
        let resultado: 'novo' | 'ja' | 'erro' = 'novo'; let motivo: string | null = null
        if (erro) { resultado = 'erro'; motivo = erro === 'Informe o nome.' ? 'Nome em branco ou curto demais.' : erro }
        else if (cpf && vistos.has(cpf)) { resultado = 'erro'; motivo = 'CPF repetido na planilha.' }
        else if (cpf && CLIENTES.some((x) => CPFS[x.id] === cpf)) resultado = 'ja'
        if (cpf) vistos.add(cpf)
        if (resultado === 'novo') novos++; else if (resultado === 'ja') existentes++; else erros++
        return { linha: i + 1, nome: it.nome.trim(), resultado, motivo }
      })
      if (!simular) for (const [i, l] of linhas.entries()) if (l.resultado === 'novo') await this.criarCliente(itens[i])
      return { simulado: simular, novos, existentes, erros, linhas }
    },
    async migracaoImportar(tipo, itens, simular) {
      if (itens.length > 1000) throw new Error('Importe em partes de até 1.000 linhas.')
      const vistos = new Set<string>(); let novos = 0, existentes = 0, erros = 0
      const criados: { clientes: string[]; casos: string[]; tarefas: string[] } = { clientes: [], casos: [], tarefas: [] }
      const acharCliente = (it: ItemMigracao): { id?: string; erro?: string } => {
        const cpf = soDigitos(it.cpf)
        const porCpf = cpf ? CLIENTES.find((x) => CPFS[x.id] === cpf.padStart(11, '0')) : undefined
        if (porCpf) return { id: porCpf.id }
        const porCod = it.codigo ? CLIENTES.find((x) => CODIGOS[x.id] === it.codigo.trim()) : undefined
        if (porCod) return { id: porCod.id }
        const n = normalMig(it.nome ?? '')
        const porNome = n ? CLIENTES.filter((x) => normalMig(x.nome) === n) : []
        if (porNome.length === 1) return { id: porNome[0].id }
        if (porNome.length > 1) return { erro: `Há ${porNome.length} clientes com este nome. Use o CPF ou o código da pasta.` }
        return { erro: 'Cliente não encontrado. Importe os clientes primeiro.' }
      }
      const linhas: LinhaMigracao[] = []
      for (const it of itens) {
        let resultado: LinhaMigracao['resultado'] = 'novo'; let motivo: string | null = null; let nome = it.nome ?? it.titulo ?? ''
        if (it.erro) { resultado = 'erro'; motivo = it.erro }
        else if (tipo === 'clientes') {
          const cpf = soDigitos(it.cpf).padStart(11, '0')
          if (soDigitos(it.cpf) && vistos.has(cpf)) { resultado = 'erro'; motivo = 'CPF repetido na planilha.' }
          else if (soDigitos(it.cpf) && CLIENTES.some((x) => CPFS[x.id] === cpf)) resultado = 'ja'
          else if (!simular) criados.clientes.push((await this.criarCliente({ nome: it.nome ?? '', cpf: it.cpf, telefone: it.telefone, email: it.email, codigo: it.codigo })).id)
          if (soDigitos(it.cpf)) vistos.add(cpf)
        } else {
          const proc = tipo === 'prazos' && it.processo ? CASOS.find((k) => k.numeroCnj && soDigitos(k.numeroCnj) === it.processo) : undefined
          const cli = tipo === 'prazos' && it.processo ? (proc ? { id: CLIENTE_DO_CASO[proc.id] } : { erro: 'Processo não encontrado. Importe os casos com o número do processo primeiro.' }) : acharCliente(it)
          if (cli.erro || !cli.id) { resultado = 'erro'; motivo = cli.erro ?? 'Cliente não encontrado.' }
          else {
            nome = CLIENTES.find((x) => x.id === cli.id)?.nome ?? nome
            const chave = tipo === 'casos' ? `${cli.id}|${it.processo || `${it.area}|${it.produto ?? ''}`}` : `${proc?.id ?? cli.id}|${it.fatal}|${(it.titulo ?? '').toLowerCase()}`
            if (vistos.has(chave)) { resultado = 'erro'; motivo = tipo === 'casos' ? 'Caso repetido na planilha.' : 'Prazo repetido na planilha.' }
            else if (tipo === 'casos') {
              const dono = it.processo ? CASOS.find((k) => k.numeroCnj && soDigitos(k.numeroCnj) === it.processo) : undefined
              if (dono && CLIENTE_DO_CASO[dono.id] !== cli.id) { resultado = 'erro'; motivo = 'Este processo já é de outro cliente.' }
              else if (dono) resultado = 'ja'
              else if (!ETAPAS[it.area]?.length) { resultado = 'erro'; motivo = 'Essa área não está ativa no escritório.' }
              else if (!simular) {
                const id = await this.criarCaso({ cliente: cli.id, area: it.area, produto: it.produto || null, relato: it.relato ?? '', responsavel: it.responsavel || null })
                const k = CASOS.find((x) => x.id === id); if (k && it.processo) k.numeroCnj = mascaraCnj(it.processo)
                criados.casos.push(id)
              }
            } else {
              const caso = proc ?? (() => { const ks = CASOS.filter((k) => CLIENTE_DO_CASO[k.id] === cli.id && !CASOS_ARQUIVADOS.has(k.id)); return ks.length === 1 ? ks[0] : undefined })()
              if (tarefasDemo().some((t) => t.status === 'aberta' && t.fatal && t.prazo === it.fatal && t.titulo.toLowerCase() === (it.titulo ?? '').toLowerCase() && caso && t.casoId === caso.id)) resultado = 'ja'
              else {
                if (it.fatal < diaSP(new Date())) motivo = 'Prazo fatal já passou: confira.'
                if (!simular) {
                  const id = `t${Date.now()}-${criados.tarefas.length}`
                  tarefasDemo().push({ id, titulo: (it.titulo ?? '').trim(), detalhe: it.detalhe?.trim() || null, prazo: it.interno || it.fatal, fatal: true, responsavel: it.responsavel || null, status: 'aberta', casoId: caso?.id ?? null, tipoId: null })
                  CRIADA_HA[id] = 0; criados.tarefas.push(id)
                }
              }
            }
            vistos.add(chave)
          }
        }
        if (resultado === 'novo') novos++; else if (resultado === 'ja') existentes++; else erros++
        linhas.push({ linha: Number(it.linha), nome, resultado, motivo })
      }
      let lote: string | null = null
      if (!simular && novos > 0) {
        lote = `lote-${LOTES.length + 1}`
        LOTES.unshift({ id: lote, tipo, quem: 'ana@silvaprado.exemplo.br', criadoEm: new Date().toISOString(), criados: novos, desfeitoEm: null, podeDesfazer: true, ids: criados })
      }
      return { simulado: simular, novos, existentes, erros, linhas, lote }
    },
    async migracaoLotes() { return LOTES.map(({ ids: _ids, ...l }) => ({ ...l })) },
    async migracaoDesfazer(lote) {
      const l = LOTES.find((x) => x.id === lote)
      if (!l) throw new Error('Importação não encontrada.')
      if (!l.podeDesfazer) throw new Error('Esta importação já foi desfeita.')
      for (const id of l.ids.tarefas) { const t = tarefasDemo().find((x) => x.id === id); if (t && t.status === 'aberta') t.status = 'arquivada' }
      for (const id of l.ids.casos) CASOS_ARQUIVADOS.add(id)
      for (const id of l.ids.clientes) ARQUIVADOS.add(id)
      l.desfeitoEm = new Date().toISOString(); l.podeDesfazer = false
    },
    async leads() { return LEADS.map((l) => ({ ...l })) },
    async distribuicao() { return distribuicaoDemo() },
    async salvarDistribuicao(d) {
      const erro = validarDistribuicao(d)
      if (erro) throw new Error(erro)
      HORARIO_DEMO.expediente = { ...HORARIO_DEMO.expediente, dias: [...new Set(d.expediente.dias)].sort((a, b) => a - b) as typeof HORARIO_DEMO.expediente.dias, inicio: d.expediente.inicio, fim: d.expediente.fim }
      DIST_DEMO = { configurado: true, modo: d.modo, retornoDias: d.retornoDias, ultimo: DIST_DEMO?.ultimo ?? null,
        pessoas: d.pessoas.map((p) => ({ email: p.email, incluida: p.incluida, horario: p.horario ? { ...p.horario, dias: [...p.horario.dias] } : null })) }
      return distribuicaoDemo()
    },
    async funilIndicadores(dias) { return calcularIndicadoresFunil([...LEADS, ...LEADS_ANTIGOS], HIST_LEADS, new Date(), dias) },
    async leadMensagens(id) { return id === 'ld1' ? [{ id: 'm1', tipo: 'texto', texto: 'Oi, boa tarde. Trabalhei 2 anos fazendo hora extra sem receber.', enviadaEm: '2026-11-01T12:00:00Z', direcao: 'entrada' as const, autor: null }] : [] },
    async whatsappResponder() { throw new Error('Na demonstração nada é enviado.') },
    async importarLeads(linhas) {
      let importados = 0; let duplicados = 0
      const erros: { linha: number; erro: string }[] = []
      linhas.slice(0, 500).forEach((l, i) => {
        const tel = l.telefone.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
        if (tel && LEADS.some((x) => ['novo', 'conversa', 'proposta'].includes(x.etapa) && (x.telefone ?? '').replace(/\D/g, '').replace(/^55/, '') === tel)) { duplicados++; return }
        const m = validarLead({ ...l, area: '', responsavel: '', proximoContato: '' })
        if (m) { erros.push({ linha: i + 2, erro: m }); return }
        const idNovo = `ld${Date.now()}${i}`
        registrarEtapa(idNovo, 'novo')
        LEADS.unshift({ id: idNovo, nome: l.nome.trim(), telefone: tel || null, origem: l.origem || 'Planilha', area: null, assunto: l.assunto.trim() || null,
          responsavel: 'ana@silvaprado.exemplo.br', proximoContato: null, etapa: 'novo', motivoPerda: null, clienteId: null, criadoEm: new Date().toISOString() })
        importados++
      })
      return { importados, duplicados, erros }
    },
    async salvarLead(id, l) {
      const m = validarLead(l); if (m) throw new Error(m)
      const dados = { nome: l.nome.trim(), telefone: l.telefone.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '') || null, origem: l.origem || null, area: l.area || null,
        assunto: l.assunto.trim() || null, responsavel: l.responsavel || null, proximoContato: l.proximoContato || null }
      if (id) { const x = LEADS.find((y) => y.id === id); if (!x) throw new Error('Atendimento não encontrado.'); Object.assign(x, dados); return id }
      const novoId = `ld${Date.now()}`
      registrarEtapa(novoId, 'novo')
      LEADS.unshift({ id: novoId, ...dados, responsavel: dados.responsavel ?? 'ana@silvaprado.exemplo.br', etapa: 'novo', motivoPerda: null, clienteId: null, criadoEm: new Date().toISOString() })
      return novoId
    },
    async etapaLead(id, etapa, motivo) {
      const x = LEADS.find((y) => y.id === id); if (!x || x.etapa === 'contratou') throw new Error('Atendimento não encontrado ou já contratado.')
      if (etapa === 'perdido' && (motivo ?? '').trim().length < 2) throw new Error('Diga o motivo.')
      if (x.etapa !== etapa) registrarEtapa(x.id, etapa)
      x.etapa = etapa; x.motivoPerda = etapa === 'perdido' ? motivo!.trim() : null
    },
    async converterLead(id, area, produto) {
      const x = LEADS.find((y) => y.id === id); if (!x) throw new Error('Atendimento não encontrado.')
      const cli = await this.criarCliente({ nome: x.nome, telefone: x.telefone ?? undefined })
      const caso = await this.criarCaso({ cliente: cli.id, area, produto, relato: x.assunto ?? '', responsavel: x.responsavel })
      registrarEtapa(x.id, 'contratou')
      x.etapa = 'contratou'; x.clienteId = cli.id
      return { cliente: cli.id, caso }
    },
    async horasCliente(clienteId) { return HORAS.filter((h) => h.cliente === clienteId).map(({ cliente: _c, ...h }) => ({ ...h })) },
    async lancarHoras(h) {
      if (!h.minutos || h.minutos < 1 || h.minutos > 1440) throw new Error('Informe de 1 minuto a 24 horas.')
      if (h.dia > hojeDemo()) throw new Error('Data no futuro.')
      HORAS.unshift({ id: `hr${Date.now()}`, email: 'ana@silvaprado.exemplo.br', nome: 'Ana Prado', descricao: h.descricao.trim() || null, dia: h.dia, minutos: h.minutos, minha: true, cliente: h.cliente ?? '' })
    },
    async editarHoras(id, h) {
      const r = HORAS.find((x) => x.id === id)
      if (!r) throw new Error('Registro não encontrado.')
      if (!r.minha) throw new Error('Só quem lançou pode corrigir.')
      if (!(h.minutos >= 1 && h.minutos <= 1440)) throw new Error('Informe de 1 minuto a 24 horas.')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(h.dia)) throw new Error('Informe o dia.')
      r.descricao = h.descricao.trim() || null; r.dia = h.dia; r.minutos = h.minutos
    },
    async removerHoras(id) { const i = HORAS.findIndex((h) => h.id === id); if (i < 0) throw new Error('Registro não encontrado.'); HORAS.splice(i, 1) },
    async portalGerar(clienteId) {
      for (const [t, p] of PORTAIS) if (p.cliente === clienteId) PORTAIS.delete(t)
      const token = Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('')
      const expira = new Date(Date.now() + 90 * 864e5).toISOString()
      PORTAIS.set(token, { cliente: clienteId, expira, acessos: 0 })
      return { token, expiraEm: expira }
    },
    async portalSituacao(clienteId) {
      const p = [...PORTAIS.values()].find((x) => x.cliente === clienteId)
      return p ? { ativo: true, expiraEm: p.expira, acessos: p.acessos, ultimoAcesso: null } : { ativo: false, expiraEm: null, acessos: 0, ultimoAcesso: null }
    },
    async portalRevogar(clienteId) { for (const [t, p] of PORTAIS) if (p.cliente === clienteId) PORTAIS.delete(t) },
    async portal(token) {
      const p = PORTAIS.get(token)
      if (!p) return null
      p.acessos++
      const cli = CLIENTES.find((c) => c.id === p.cliente)
      return {
        escritorio: { nome: 'Silva & Prado Advocacia', whatsapp: contatoDemo.whatsapp }, cliente: (cli?.nome ?? '').split(' ')[0], expiraEm: p.expira,
        casos: [{ area: 'Previdenciário administrativo', fase: 'Aguardando os seus documentos', desde: hojeDemo(), concluido: false }],
        compromissos: [{ tipo: 'Perícia', quando: new Date(Date.now() + 6 * 864e5).toISOString(), local: 'Agência do INSS de Joaçaba' }],
      }
    },
    async contatoEscritorio() { return { nome: 'Silva & Prado Advocacia', ...contatoDemo } },
    async salvarContatoEscritorio(cidade, whatsapp) {
      let w = whatsapp.replace(/\D/g, ''); if (w.length >= 12 && w.startsWith('55')) w = w.slice(2)
      if (w && !/^\d{10,11}$/.test(w)) throw new Error('WhatsApp com DDD e número.')
      contatoDemo = { cidade: cidade.trim() || null, whatsapp: w || null }
    },
    async agendaLinkGerar() { agendaDemo = true; return `https://exemplo.supabase.co/functions/v1/agenda?t=${'d'.repeat(64)}` },
    async agendaLinkExiste() { return agendaDemo },
    async vagas() { return VAGAS.map((v) => ({ ...v })) },
    async vagaSalvar(v) {
      const m = validarVaga(v); if (m) throw new Error(m)
      const atual = v.id ? VAGAS.find((x) => x.id === v.id) : undefined
      if (atual) { Object.assign(atual, { ...v, titulo: v.titulo.trim() }); return atual.id }
      const base = v.titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'vaga'
      let slug = base, n = 1; while (VAGAS.some((x) => x.slug === slug)) slug = `${base}-${++n}`
      const nova: Vaga = { ...v, titulo: v.titulo.trim(), id: `vg${Date.now()}`, slug, escritorioSlug: 'silva-prado-advocacia', status: 'rascunho', total: 0, novos: 0, criadoEm: new Date().toISOString() }
      VAGAS.unshift(nova); return nova.id
    },
    async vagaStatus(id, status) { const v = VAGAS.find((x) => x.id === id); if (!v) throw new Error('Vaga não encontrada.'); v.status = status },
    async candidaturas(vaga) { return CANDIDATOS.filter((c) => c.vaga === vaga).map(({ vaga: _v, ...c }) => ({ ...c })) },
    async candidaturaAtualizar(id, m) {
      const c = CANDIDATOS.find((x) => x.id === id); if (!c) throw new Error('Candidatura não encontrada.')
      if (m.etapa === 'banco' && !c.bancoTalentos) throw new Error('Este candidato não aceitou ficar no banco de talentos.')
      if (m.nota !== undefined && (m.nota < 1 || m.nota > 5)) throw new Error('A nota vai de 1 a 5.')
      if (m.etapa) c.etapa = m.etapa; if (m.nota !== undefined) c.nota = m.nota; if (m.obs !== undefined) c.obs = m.obs.trim() || null
      contarVaga(c.vaga)
    },
    async candidaturaApagar(id) { const i = CANDIDATOS.findIndex((x) => x.id === id); if (i < 0) throw new Error('Candidatura não encontrada.'); const [c] = CANDIDATOS.splice(i, 1); contarVaga(c.vaga) },
    async curriculoLink() { throw new Error('Na demonstração não há currículos salvos.') },
    async entrevistaSalvar(id, e) {
      const c = CANDIDATOS.find((x) => x.id === id); if (!c) throw new Error('Candidatura não encontrada.')
      const m = validarEntrevista(e); if (m) throw new Error(m)
      c.entrevista = { ...e }; if (['recebido', 'triagem', 'teste'].includes(c.etapa)) c.etapa = 'entrevista'; c.token ??= `demo${id}`.padEnd(36, '0'); contarVaga(c.vaga)
    },
    async propostaSalvar(id, p) {
      const c = CANDIDATOS.find((x) => x.id === id); if (!c) throw new Error('Candidatura não encontrada.')
      const m = validarProposta(p); if (m) throw new Error(m)
      c.proposta = { ...p }; if (c.etapa !== 'contratado') c.etapa = 'proposta'; c.token ??= `demo${id}`.padEnd(36, '0'); contarVaga(c.vaga)
    },
    async respostaVer(token) {
      const c = CANDIDATOS.find((x) => x.token === token); if (!c) return null
      return { nome: c.nome.split(' ')[0], escritorio: 'Silva & Prado Advocacia', vaga: VAGAS.find((v) => v.id === c.vaga)?.titulo ?? '', entrevista: c.entrevista ?? null, proposta: c.proposta ?? null, resposta: c.resposta ?? null, etapa: c.etapa }
    },
    async respostaEnviar(token, tipo, msg) {
      const c = CANDIDATOS.find((x) => x.token === token); if (!c) throw new Error('Link inválido.')
      if (tipo === 'outro_horario' && !msg.trim()) throw new Error('Diga quais dias e horários ficam melhores.')
      c.resposta = { tipo, msg: msg.trim() || null, em: new Date().toISOString() }; if (tipo === 'aceitar') c.etapa = 'contratado'
    },
    async vagaPublica(esc, slug) {
      const v = VAGAS.find((x) => x.escritorioSlug === esc && x.slug === slug && x.status !== 'rascunho'); if (!v) return null
      return { ...v, escritorio: 'Silva & Prado Advocacia', cidadeEscritorio: 'Joaçaba', aberta: v.status === 'aberta', salario: v.mostrarSalario ? v.salario : null }
    },
    async candidaturaEnviar(vaga, f) {
      const v = VAGAS.find((x) => x.id === vaga); if (!v || v.status !== 'aberta') throw new Error('Esta vaga não está recebendo inscrições.')
      const m = validarCandidatura(f, v.perguntas); if (m) throw new Error(m)
      if (CANDIDATOS.some((c) => c.vaga === vaga && c.email === f.email.trim().toLowerCase())) throw new Error('Já recebemos uma inscrição com este e-mail para esta vaga.')
      CANDIDATOS.unshift({ id: `cd${Date.now()}`, vaga, nome: f.nome.trim(), email: f.email.trim().toLowerCase(), whatsapp: f.whatsapp.replace(/\D/g, ''), cidade: f.cidade || null, uf: f.uf || null,
        linkedin: f.linkedin || null, curriculoPath: null, respostas: f.respostas, bancoTalentos: f.bancoTalentos, etapa: 'recebido', nota: null, obs: null, criadoEm: new Date().toISOString() })
      contarVaga(vaga)
    },
    async adesaoVagas() { return 20 - ADESOES.filter((a) => a.fundador && a.status === 'ativada').length },
    async adesaoEnviar(p) {
      const m = validarAdesao(p); if (m) throw new Error(m)
      const ref = p.ref?.toUpperCase() === CODIGO_DEMO
      ADESOES.unshift({ id: `ad${Date.now()}`, nome: p.nome.trim(), email: p.email.trim().toLowerCase(), whatsapp: p.whatsapp.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, ''),
        oab: p.oab || null, escritorio: p.escritorio || null, cidade: p.cidade || null, uf: p.uf.toUpperCase() || null, plano: p.plano, recomendado: p.recomendado, respostas: p.respostas,
        indicadorEmail: ref ? 'ana@silvaprado.exemplo.br' : null, indicadorEscritorio: ref ? 'Silva & Prado Advocacia' : null, status: 'nova', fundador: false, cortesia: 'nenhuma', obs: null, criadoEm: new Date().toISOString() })
      return { lista: p.plano === 'supremo' || p.plano === 'senior' }
    },
    async indicacaoCodigo() { return CODIGO_DEMO },
    async indicacoes() {
      return ADESOES.filter((a) => a.indicadorEmail).map((a) => ({ id: a.id, primeiroNome: a.nome.split(' ')[0], plano: a.plano, status: a.status, cortesia: a.cortesia, criadoEm: a.criadoEm, quem: a.indicadorEmail, minha: true }))
    },
    async adesoes() { return ADESOES.map((a) => ({ ...a })) },
    async adesaoAtualizar(id, status, extra) {
      const a = ADESOES.find((x) => x.id === id); if (!a) throw new Error('Pedido não encontrado.')
      if (status === 'ativada' && (a.plano === 'supremo' || a.plano === 'senior')) throw new Error('O Sênior ainda não está liberado: ative em outro plano ou mantenha na lista.')
      a.status = status; if (extra?.fundador !== undefined) a.fundador = extra.fundador
      if (extra?.cortesia) a.cortesia = extra.cortesia; else if (status === 'ativada' && a.indicadorEmail && a.cortesia === 'nenhuma') a.cortesia = 'pendente'
      if (extra?.obs !== undefined) a.obs = extra.obs.trim() || null
    },
    async adesaoPlano(id, plano) { const a = ADESOES.find((x) => x.id === id); if (!a) throw new Error('Pedido não encontrado.'); a.plano = plano },
    async meusRecursos() { return null },
    async minhasPermissoes() {
      const ver = papelDemo()
      const m = EQUIPE_DEMO.find((x) => x.papel === ver)
      return ver === 'colaborador' || ver === 'parceiro' ? { ativo: m?.ativo ?? true, permissoes: m?.permissoes ?? {} } : { ativo: true, permissoes: {} }
    },
    async acessosEquipe() { return JSON.parse(JSON.stringify(EQUIPE_DEMO.filter((m) => !EXCLUIDOS_DEMO.has(m.email)))) as MembroAcesso[] },
    async acessoExclusaoPrevia(email) { return { tarefas: tarefasDemo().filter((t) => t.status === 'aberta' && t.responsavel === email).length } },
    async acessoExcluir(email, passarPara) {
      const m = EQUIPE_DEMO.find((x) => x.email === email); if (!m || EXCLUIDOS_DEMO.has(email)) throw new Error('Pessoa não encontrada.')
      if (m.fundador) throw new Error('Fundador não é excluído por aqui.')
      if (m.ativo) throw new Error('Desative a pessoa antes de excluir.')
      const abertas = tarefasDemo().filter((t) => t.status === 'aberta' && t.responsavel === email)
      if (abertas.length) {
        if (!passarPara || !EQUIPE_DEMO.some((x) => x.email === passarPara && x.ativo)) throw new Error('Escolha uma pessoa ativa deste escritório para receber as tarefas.')
        abertas.forEach((t) => { t.responsavel = passarPara })
      }
      EXCLUIDOS_DEMO.add(email)
      return { tarefas: abertas.length }
    },
    async acessoConvidar(c) {
      const email = c.email.trim().toLowerCase()
      if (EQUIPE_DEMO.some((m) => m.email === email)) throw new Error('Essa pessoa já está na equipe.')
      EQUIPE_DEMO.push({ email, nome: c.nome.trim(), papel: c.papel, fundador: false, ativo: true, preset: c.preset, permissoes: limitarMatriz(c.papel, c.permissoes), ultimoAcesso: null })
    },
    async acessoSalvar(email, a) {
      const m = EQUIPE_DEMO.find((x) => x.email === email); if (!m) throw new Error('Pessoa não encontrada.')
      if (m.fundador) throw new Error('O acesso de fundador só é alterado pela administração do HiAdv.')
      if (m.papel === 'master' && a.papel !== 'master' && !EQUIPE_DEMO.some((x) => x !== m && x.papel === 'master' && x.ativo)) throw new Error('O escritório precisa de pelo menos um ADM ativo.')
      Object.assign(m, { papel: a.papel, preset: a.preset, permissoes: a.papel === 'master' ? {} : limitarMatriz(a.papel, a.permissoes) })
    },
    async acessoAtivo(email, ativo) {
      const m = EQUIPE_DEMO.find((x) => x.email === email); if (!m) throw new Error('Pessoa não encontrada.')
      if (m.fundador) throw new Error('O acesso de fundador só é alterado pela administração do HiAdv.')
      if (!ativo && m.papel === 'master' && !EQUIPE_DEMO.some((x) => x !== m && x.papel === 'master' && x.ativo)) throw new Error('O escritório precisa de pelo menos um ADM ativo.')
      m.ativo = ativo
    },
    async meuHorario() {
      const ver = papelDemo()
      const m = EQUIPE_DEMO.find((x) => x.papel === ver)
      const sujeito = (ver === 'colaborador' || ver === 'parceiro') && !(m && HORARIO_DEMO.livres.includes(m.email))
      return { sujeito, expediente: { ...HORARIO_DEMO.expediente, dias: [...HORARIO_DEMO.expediente.dias] } }
    },
    async expedienteVer() { return JSON.parse(JSON.stringify(HORARIO_DEMO)) as HorarioEscritorio },
    async expedienteSalvar(e) {
      const problema = validarExpediente(e); if (problema) throw new Error(problema)
      HORARIO_DEMO.expediente = { ...e, dias: [...new Set(e.dias)].sort() }
    },
    async parceiros() {
      const gestor = ['master', 'fundador'].includes(papelDemo())
      return PARCEIROS_DEMO.filter((p) => p.ativo || gestor).map((p) => ({ ...p, areas: [...p.areas],
        casosAtivos: COMPART_DEMO.filter((c) => c.parceiro === p.id && situacaoComp(c) === 'ativo').length,
        ...(gestor ? {} : { email: null, oab: null, telefone: null, percentualPadrao: null, observacao: null }) }))
    },
    async parceiroSalvar(p) {
      if (!['master', 'fundador'].includes(papelDemo())) throw new Error('Só o ADM cadastra parceiros.')
      const erro = validarParceiro(p); if (erro) throw new Error(erro)
      const email = p.email.trim().toLowerCase() || null
      if (email && PARCEIROS_DEMO.some((x) => x.email === email && x.id !== p.id)) throw new Error('Já existe um parceiro com este e-mail.')
      const dados = { nome: p.nome.trim(), email, oab: p.oab.trim() || null, telefone: p.telefone.replace(/\D/g, '') || null, areas: [...p.areas],
        percentualPadrao: lerPercentual(p.percentualPadrao), observacao: p.observacao.trim() || null }
      const x = p.id ? PARCEIROS_DEMO.find((y) => y.id === p.id) : null
      if (p.id && !x) throw new Error('Parceiro não encontrado.')
      if (x) { Object.assign(x, dados); auditarDemo('parceiro', 'alterou parceiro', x.id, x.nome); return x.id }
      const id = `pa${Date.now()}`
      PARCEIROS_DEMO.push({ id, ...dados, ativo: true, temLogin: !!email && EQUIPE_DEMO.some((m) => m.email === email && m.papel === 'parceiro'), aceitouEm: null, casosAtivos: 0 })
      auditarDemo('parceiro', 'cadastrou parceiro', id, dados.nome)
      return id
    },
    async parceiroAtivar(id, ativo) {
      const x = PARCEIROS_DEMO.find((y) => y.id === id); if (!x) throw new Error('Parceiro não encontrado.')
      x.ativo = ativo; auditarDemo('parceiro', ativo ? 'reativou parceiro' : 'desativou parceiro', x.id, x.nome)
    },
    async casoParceiros(casoId) {
      const ver = papelDemo()
      const gestor = ver === 'master' || ver === 'fundador'
      if (!gestor && !(ver === 'parceiro' && casosDoParceiroDemo().has(casoId))) return []
      return COMPART_DEMO.filter((c) => c.caso === casoId && (gestor || c.parceiro === 'pa1')).map((c) => {
        const p = PARCEIROS_DEMO.find((x) => x.id === c.parceiro)!
        return { id: c.id, parceiroId: p.id, nome: p.nome, email: p.email, percentual: c.percentual, veDocumentos: c.veDocumentos, veFinanceiro: c.veFinanceiro,
          expiraEm: c.expiraEm, compartilhadoEm: c.em, compartilhadoPor: c.por, revogadoEm: c.revogadoEm, situacao: situacaoComp(c), temLogin: p.temLogin,
          ultimoAcesso: AUDITORIA_DEMO.find((a) => a.tipo === 'parceiro' && a.quem === p.email && a.alvo === casoId)?.em ?? null }
      }).sort((a, b) => Number(!!a.revogadoEm) - Number(!!b.revogadoEm))
    },
    async casoCompartilhar(n) {
      if (!['master', 'fundador'].includes(papelDemo())) throw new Error('Só o ADM compartilha casos com parceiros.')
      if (!CASOS.some((c) => c.id === n.caso)) throw new Error('Caso não encontrado.')
      const p = PARCEIROS_DEMO.find((x) => x.id === n.parceiro); if (!p) throw new Error('Parceiro não encontrado.')
      if (!p.ativo) throw new Error('Este parceiro está desativado. Reative no cadastro.')
      const lista = await this.casoParceiros(n.caso)
      const erro = validarCompartilhamento(n, hojeSP(), percentualOutros(lista, p.id)); if (erro) throw new Error(erro)
      const pct = lerPercentual(n.percentual) ?? p.percentualPadrao
      const x = COMPART_DEMO.find((c) => c.caso === n.caso && c.parceiro === p.id)
      if (x) Object.assign(x, { percentual: pct, veDocumentos: n.veDocumentos, veFinanceiro: n.veFinanceiro, expiraEm: n.expiraEm || null, revogadoEm: null, ...(x.revogadoEm ? { em: new Date().toISOString() } : {}) })
      else COMPART_DEMO.push({ id: `cp${Date.now()}`, caso: n.caso, parceiro: p.id, percentual: pct, veDocumentos: n.veDocumentos, veFinanceiro: n.veFinanceiro, expiraEm: n.expiraEm || null, em: new Date().toISOString(), por: emailDemo(), revogadoEm: null })
      ;(HIST[n.caso] ??= []).unshift({ evento: 'parceria', de: 'compartilhado', para: p.nome, detalhe: `Compartilhado com o parceiro ${p.nome}${pct !== null ? ` (${String(pct).replace('.', ',')}%)` : ''}`, quem: 'Ana Prado', em: new Date().toISOString() })
      auditarDemo('parceiro', `compartilhou caso com ${p.nome}`, n.caso, CASOS.find((c) => c.id === n.caso)?.cliente ?? null)
      return { temLogin: p.temLogin }
    },
    async casoTirarAcesso(id, desfazer = false) {
      if (!['master', 'fundador'].includes(papelDemo())) throw new Error('Só o ADM tira o acesso de parceiros.')
      const c = COMPART_DEMO.find((x) => x.id === id); if (!c) throw new Error('Compartilhamento não encontrado.')
      const p = PARCEIROS_DEMO.find((x) => x.id === c.parceiro)
      c.revogadoEm = desfazer ? null : (c.revogadoEm ?? new Date().toISOString())
      ;(HIST[c.caso] ??= []).unshift({ evento: 'parceria', de: desfazer ? 'devolvido' : 'revogado', para: p?.nome ?? null, detalhe: `${desfazer ? 'Acesso devolvido ao parceiro' : 'Acesso tirado do parceiro'} ${p?.nome ?? ''}`.trim(), quem: 'Ana Prado', em: new Date().toISOString() })
      auditarDemo('parceiro', `${desfazer ? 'devolveu acesso de' : 'tirou acesso de'} ${p?.nome ?? ''}`, c.caso, CASOS.find((x) => x.id === c.caso)?.cliente ?? null)
    },
    async parceiroEstado() {
      if (papelDemo() !== 'parceiro') return { parceiro: false }
      const p = PARCEIROS_DEMO.find((x) => x.email === 'paulo@parceiro.exemplo.br')
      return { parceiro: true, versao: 1, escritorio: 'Silva & Prado Advocacia', aceitoEm: p?.aceitouEm ?? null, casos: casosDoParceiroDemo().size }
    },
    async parceiroAceitar() {
      if (papelDemo() !== 'parceiro') throw new Error('Só o parceiro aceita o termo.')
      const p = PARCEIROS_DEMO.find((x) => x.email === 'paulo@parceiro.exemplo.br')
      if (p) p.aceitouEm = new Date().toISOString()
      auditarDemo('parceiro', 'aceitou o termo de sigilo v1', 'termo de sigilo', null)
      if (p) ACEITE_DEMO.set(p.email, { ip: '177.20.0.10', navegador: typeof navigator !== 'undefined' ? navigator.userAgent : null })
    },
    async parceiroAcessos(parceiroId) {
      const p = PARCEIROS_DEMO.find((x) => x.id === parceiroId)
      if (!p) return []
      const l = AUDITORIA_DEMO.filter((a) => a.quem === p.email && a.tipo === 'parceiro' && !a.acao.startsWith('aceitou o termo'))
        .map((a): AcessoParceiro => ({ em: a.em, acao: a.acao, caso: a.alvoNome, ip: null, navegador: null }))
      const ac = ACEITE_DEMO.get(p.email)
      if (p.aceitouEm) l.push({ em: p.aceitouEm, acao: 'aceitou o termo de sigilo v1', caso: null, ip: ac?.ip ?? '177.20.0.10', navegador: ac?.navegador ?? 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0' })
      return l.sort((a, b) => b.em.localeCompare(a.em))
    },
    async parceiroRegistrar(casoId, acao, detalhe) {
      if (papelDemo() !== 'parceiro' || !casosDoParceiroDemo().has(casoId)) return
      const ultima = AUDITORIA_DEMO.find((a) => a.tipo === 'parceiro' && a.alvo === casoId && a.acao === 'abriu o caso')
      if (acao === 'abriu' && ultima && Date.now() - Date.parse(ultima.em) < 10 * 60e3) return
      auditarDemo('parceiro', acao === 'abriu' ? 'abriu o caso' : `baixou ${detalhe?.trim() || 'documento'}`, casoId, CASOS.find((c) => c.id === casoId)?.cliente ?? null)
    },
    async casoComentar(casoId, texto) {
      const t = texto.trim()
      if (!CASOS.some((c) => c.id === casoId)) throw new Error('Caso não encontrado.')
      if (t.length < 2) throw new Error('Escreva o comentário.')
      if (t.length > 1000) throw new Error('Comentário com até 1.000 letras.')
      const quem = NOMES_DEMO[emailDemo()] ?? 'Ana Prado'
      ;(HIST[casoId] ??= []).unshift({ evento: 'comentario', de: quem, para: null, detalhe: t, quem, em: new Date().toISOString() })
    },
    async parceiroMinhaParte(casoId) {
      if (papelDemo() !== 'parceiro' || !casosDoParceiroDemo().has(casoId)) return null
      const c = COMPART_DEMO.find((x) => x.caso === casoId && x.parceiro === 'pa1')
      if (!c?.veFinanceiro) return null
      const doCaso = LANCAMENTOS.filter((l) => l.sentido === 'entrada' && l.honorarioId && CASO_DO_HONORARIO[l.honorarioId] === casoId)
      const pct = (c.percentual ?? 0) / 100
      const soma = (xs: Lancamento[]) => Math.round(xs.reduce((s2, l) => s2 + l.valor, 0) * pct * 100) / 100
      return { percentual: c.percentual, recebido: soma(doCaso.filter((l) => l.pagoEm)), aReceber: soma(doCaso.filter((l) => !l.pagoEm)),
        repassado: LANCAMENTOS.filter((l) => REPASSE_DEMO.get(l.id) === 'pa1' && l.pagoEm).reduce((s2, l) => s2 + l.valor, 0) }
    },
    async parceriasRateio(de, ate) {
      if (!['master', 'fundador'].includes(papelDemo())) throw new Error('Sem acesso a esta área. Peça ao administrador do escritório.')
      const noPeriodo = (l: Lancamento) => !!l.pagoEm && l.pagoEm >= de && l.pagoEm <= ate
      return PARCEIROS_DEMO.map((p) => {
        const casos = COMPART_DEMO.filter((c) => c.parceiro === p.id).map((c) => {
          const entrou = LANCAMENTOS.filter((l) => l.sentido === 'entrada' && l.honorarioId && CASO_DO_HONORARIO[l.honorarioId] === c.caso && noPeriodo(l)).reduce((s2, l) => s2 + l.valor, 0)
          return { casoId: c.caso, cliente: CASOS.find((x) => x.id === c.caso)?.cliente ?? null, percentual: c.percentual, entrou, parte: Math.round(entrou * (c.percentual ?? 0)) / 100, ativo: !c.revogadoEm }
        })
        const repassado = LANCAMENTOS.filter((l) => REPASSE_DEMO.get(l.id) === p.id && noPeriodo(l)).reduce((s2, l) => s2 + l.valor, 0)
        const comValor = casos.filter((c) => c.entrou > 0)
        return { visivel: comValor.length > 0 || casos.some((c) => c.ativo) || repassado > 0,
          r: { parceiroId: p.id, nome: p.nome, telefone: p.telefone, entrou: comValor.reduce((s2, c) => s2 + c.entrou, 0), parte: comValor.reduce((s2, c) => s2 + c.parte, 0), repassado,
            casos: comValor.map(({ ativo: _a, ...c }) => c) } }
      }).filter((x) => x.visivel).map((x) => x.r).sort((a, b) => a.nome.localeCompare(b.nome))
    },
    async parceriaRepasse(r) {
      if (!['master', 'fundador'].includes(papelDemo())) throw new Error('Sem acesso para lançar no financeiro. Peça ao administrador do escritório.')
      const erro = validarRepasse(r, hojeSP()); if (erro) throw new Error(erro)
      const p = PARCEIROS_DEMO.find((x) => x.id === r.parceiro); if (!p) throw new Error('Parceiro não encontrado.')
      if (travado(r.data)) throw new Error(`O mês de ${r.data.slice(5, 7)}/${r.data.slice(0, 4)} está fechado. Peça ao ADM para reabrir.`)
      const id = `l${Date.now()}`
      LANCAMENTOS.push({ id, sentido: 'saida', etiqueta: 'Repasse a parceiro', titulo: `Repasse a ${p.nome}`, descricao: r.descricao.trim() || null, valor: lerValor(r.valor)!,
        vencimento: r.data, pagoEm: r.data, clienteId: null, cliente: null, telefone: null, honorarioId: null })
      REPASSE_DEMO.set(id, p.id)
      auditarDemo('financeiro', 'lançou repasse a parceiro', id, p.nome)
    },
    async acessoLivreHorario(email, livre) {
      if (!EQUIPE_DEMO.some((x) => x.email === email)) throw new Error('Pessoa não encontrada.')
      HORARIO_DEMO.livres = livre ? [...new Set([...HORARIO_DEMO.livres, email])] : HORARIO_DEMO.livres.filter((x) => x !== email)
    },
    async centralTestes() { return JSON.parse(JSON.stringify(TESTES_DEMO)) as TestesCentral },
    async centralExcluirTeste(id, nomeDigitado) {
      const i = TESTES_DEMO.parados.findIndex((t) => t.id === id); if (i < 0) throw new Error('Só dá para excluir escritório que nunca pagou e está com o teste vencido ou suspenso.')
      const t = TESTES_DEMO.parados[i]!
      if (!nomeConfere(nomeDigitado, t.nome)) throw new Error('Digite o nome do escritório exatamente como aparece.')
      TESTES_DEMO.parados.splice(i, 1)
      const apagarEm = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10)
      TESTES_DEMO.excluidos.push({ id: t.id, nome: t.nome, cidade: t.cidade, excluidoEm: new Date().toISOString(), excluidoPor: 'voce@hiadv.exemplo.br', apagarEm })
      return { apagarEm, cobrancasAsaas: 0 }
    },
    async centralRestaurarTeste(id) {
      const i = TESTES_DEMO.excluidos.findIndex((t) => t.id === id); if (i < 0) throw new Error('Este escritório não está entre os excluídos.')
      const e = TESTES_DEMO.excluidos.splice(i, 1)[0]!
      TESTES_DEMO.parados.push({ id: e.id, nome: e.nome, cidade: e.cidade, situacao: 'teste', testeAte: new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10), ultimoUso: null, pessoas: 1, clientes: 0 })
    },
    async centralCancelarAsaas() { return { canceladas: 0, falhas: 0 } },
    async apiPublicaVer() {
      return { endereco: 'https://demo.supabase.co/functions/v1/api/v1', chaves: CHAVES_API_DEMO.map((c) => ({ ...c, escopos: [...c.escopos] })), chamadas: [] }
    },
    async apiChaveCriar(nome, escopos, validadeDias) {
      const problema = validarNovaChave(nome, escopos); if (problema) throw new Error(problema)
      const k = 'hiadv_live_' + Array.from({ length: 48 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('')
      const agora = new Date()
      CHAVES_API_DEMO.unshift({ id: `demo-${agora.getTime()}`, nome: nome.trim(), prefixo: k.slice(0, 15), escopos: [...new Set(escopos)], criadoPor: 'demo@hiadv.com.br', criadoEm: agora.toISOString(),
        expiraEm: validadeDias ? new Date(agora.getTime() + validadeDias * 86400000).toISOString() : null, revogadaEm: null, ultimoUsoEm: null, chamadas30d: 0 })
      return k
    },
    async apiChaveRevogar(id) {
      const c = CHAVES_API_DEMO.find((x) => x.id === id && !x.revogadaEm); if (!c) throw new Error('Chave não encontrada ou já revogada.')
      c.revogadaEm = new Date().toISOString()
    },
    async centralEscritorios() { return CENTRAL.map(({ detalhe: _d, ...e }) => ({ ...e, limites: { ...e.limites }, uso: { ...e.uso } })) },
    async centralEscritorio(id) { const e = CENTRAL.find((x) => x.id === id); if (!e) throw new Error('Escritório não encontrado.'); return JSON.parse(JSON.stringify(e.detalhe)) },
    async centralAssinatura(id, f) {
      const e = CENTRAL.find((x) => x.id === id); if (!e) throw new Error('Escritório não encontrado.')
      Object.assign(e, { plano: f.plano, situacao: f.situacao, fundador: f.fundador, testeAte: f.testeAte || null, pagoAte: f.pagoAte || null, obs: f.obs.trim() || null })
      e.detalhe.historico.unshift({ quando: new Date().toISOString(), quem: 'demonstração', acao: `plano ${f.plano}, ${f.situacao}` }); recalcular(e)
    },
    async centralAjuste(id, recurso, valor, validoAte) {
      const e = CENTRAL.find((x) => x.id === id); if (!e) throw new Error('Escritório não encontrado.')
      e.detalhe.ajustes = e.detalhe.ajustes.filter((a) => a.recurso !== recurso)
      if (valor !== 'plano') e.detalhe.ajustes.push({ recurso, valor, validoAte })
      recalcular(e)
    },
    async pessoaAjuste(id, email, recurso, bloquear, validoAte) {
      const e = CENTRAL.find((x) => x.id === id); const p = e?.detalhe.pessoas.find((x) => x.email === email); if (!p) throw new Error('Pessoa não encontrada neste escritório.')
      p.bloqueios = p.bloqueios.filter((b) => b.recurso !== recurso); if (bloquear) p.bloqueios.push({ recurso, validoAte })
    },
    async iaGerar(p) {
      const { mensagem } = montarPedidoIA(p)
      await new Promise((r) => setTimeout(r, 400))
      return `Rascunho de demonstração (${p.acao}). Na versão real, este texto é escrito pela IA com a chave da Claude do escritório e chega aqui para você revisar.\n\nO pedido enviado teria ${mensagem.length} caracteres.`
    },
    async iaLaudo(p) {
      montarPedidoIA({ ...p, acao: 'resumo_documento', formato: 'laudo' })
      await new Promise((r) => setTimeout(r, 500))
      // demonstração: na versão real quem lê o laudo é a IA do escritório; aqui sai de regras simples sobre o texto
      const t = (p.texto ?? '').toLowerCase()
      const nega = /sem incapacidade|não há incapacidade|nao ha incapacidade|apto|capacidade preservada/.test(t)
      const parcial = /parcial|temporári|temporari/.test(t)
      const tem = (re: RegExp) => (t ? re.test(t) : null)
      const r = (v: boolean | null, motivo: string) => ({ resposta: v === null ? 'incerto' : v ? 'sim' : 'nao', motivo })
      return {
        conclusao: !t ? null : nega ? 'desfavoravel' : parcial ? 'parcial' : 'favoravel',
        resumo: t ? 'Demonstração: na versão real, a IA do escritório resume aqui a conclusão do perito.' : 'Demonstração: o PDF seria lido pela IA do escritório.',
        perguntas: {
          respondeu_quesitos: r(tem(/quesito/), 'Demonstração: procura as respostas aos quesitos.'),
          examinou_membro: r(tem(/exame físico|exame fisico|amplitude|palpa/), 'Demonstração: procura a descrição do exame físico.'),
          conclusao_coerente: r(null, 'Confira: a IA não decide sozinha se a conclusão bate com os achados.'),
          considerou_exames: r(tem(/resson|raio|tomogra|exame/), 'Demonstração: procura a citação de exames.'),
          analisou_profissao: r(tem(/profiss|atividade habitual|função|funcao/), 'Demonstração: procura a análise da profissão.'),
        },
      }
    },
    async iaTriagem(p) {
      montarPedidoIA({ ...p, formato: 'blocos' })
      await new Promise((r) => setTimeout(r, 500))
      // demonstração: na versão real quem escreve é a IA do escritório; aqui sai de regras simples sobre o texto
      const t = p.texto ?? ''
      const dias = prazoNoTexto(t)
      const tipo = (nome: string) => (p.tipos ?? []).find((x) => x.toLowerCase().includes(nome)) ?? null
      if (/laudo/i.test(t)) {
        return {
          aconteceu: `O juízo intimou a parte autora para se manifestar sobre o laudo pericial${dias ? `, no prazo de ${dias} dias` : ''}.`,
          importa: 'É a chance de apontar o que o perito deixou de responder e pedir esclarecimentos antes da sentença.',
          proximo: 'Ler o laudo, comparar com os exames do cliente e decidir entre concordar, impugnar ou pedir quesitos complementares.',
          tarefas: [
            { tipo: tipo('conferir'), titulo: 'Ler o laudo e comparar com os exames do cliente', detalhe: 'Conferir respostas aos quesitos, data de início da incapacidade e sequelas descritas.', prazo_dias: 2, contagem: 'uteis', fatal: false },
            { tipo: tipo('manifesta'), titulo: 'Manifestação sobre o laudo pericial', detalhe: 'Concordar, impugnar ou pedir esclarecimentos ao perito.', prazo_dias: dias, contagem: 'uteis', fatal: dias != null },
            { tipo: tipo('ligar'), titulo: 'Avisar o cliente sobre o laudo', detalhe: 'Explicar o resultado da perícia e o próximo passo.', prazo_dias: 3, contagem: 'uteis', fatal: false },
          ],
        }
      }
      return {
        aconteceu: resumoDaPublicacao(t) || 'Publicação sem pedido claro ao escritório.',
        importa: 'Demonstração: na versão real, a IA do escritório explica aqui o efeito para o cliente e o processo.',
        proximo: dias ? `Conferir o prazo de ${dias} dias e preparar a resposta.` : 'Conferir se a publicação pede alguma providência.',
        tarefas: dias ? [{ tipo: tipo('prazo'), titulo: 'Cumprir o que a publicação pede', detalhe: '', prazo_dias: dias, contagem: 'uteis', fatal: true }] : [],
      }
    },
    async iaUsoMes() { return { usados: 3, limite: 300 } },
    async exportarTabela(tabela, pagina) {
      const exemplo: Record<string, Record<string, unknown>[]> = {
        clientes: [{ id: 'c1', nome: 'Rita Moura (fictícia)', telefone: '49999990000', criado_em: '2026-09-10T12:00:00Z' }],
        processos: [{ id: 'p1', numero_cnj: '50012345620264047212', cliente_id: 'c1' }],
        tarefas: [{ id: 't1', titulo: 'Manifestar sobre o laudo', prazo: '2026-12-05' }],
      }
      return { linhas: pagina === 0 ? exemplo[tabela] ?? [] : [], tamanho: 2000 }
    },
    async iaAvaliar(acao, pedido, util, comoQueria) {
      if (!util && comoQueria.trim()) demoIA.pendentes.unshift({ id: ++demoIA.seq, quem: 'voce@demo.hiadv', acao, pedido: pedido.slice(0, 600), comoQueria: comoQueria.trim(), em: new Date().toISOString() })
      if (util) demoIA.resumo.uteis++; else demoIA.resumo.naoUteis++
    },
    async iaAprendizado() { return structuredClone({ pendentes: demoIA.pendentes, orientacoes: demoIA.orientacoes, resumo: demoIA.resumo }) },
    async iaOrientacaoSalvar(id, acao, texto, feedbackId) {
      const erro = problemaOrientacao(texto); if (erro) throw new Error(erro)
      if (id) { const o = demoIA.orientacoes.find((x) => x.id === id); if (!o) throw new Error('Orientação não encontrada.'); o.texto = texto.trim(); o.acao = acao; return id }
      if (demoIA.orientacoes.filter((o) => o.ativo).length >= MAX_ORIENTACOES) throw new Error('O escritório já tem 40 orientações ligadas. Desligue alguma antes de criar outra.')
      const nid = ++demoIA.seq
      demoIA.orientacoes.unshift({ id: nid, acao, texto: texto.trim(), ativo: true, usos: 0, criadoPor: 'voce@demo.hiadv', em: new Date().toISOString() })
      if (feedbackId) demoIA.pendentes = demoIA.pendentes.filter((f) => f.id !== feedbackId)
      return nid
    },
    async iaOrientacaoAtiva(id, ativo) { const o = demoIA.orientacoes.find((x) => x.id === id); if (o) o.ativo = ativo },
    async iaFeedbackRecusar(id) { demoIA.pendentes = demoIA.pendentes.filter((f) => f.id !== id) },
    async configGoogle() { return { cfg: null, driveLigado: false } },
    async configGoogleSalvar() { throw new Error('Na demonstração a configuração do Google não é salva.') },
    async centralNovo(n) {
      const erro = validarNovo(n); if (erro) throw new Error(erro)
      const id = 'demo-' + (CENTRAL.length + 1)
      const e = { id, nome: n.nome.trim(), cidade: n.cidade.trim() || null, ativo: true, oabsMaster: n.oab.trim() ? [n.oab.trim()] : [], plano: n.plano, situacao: 'teste' as const, fundador: n.fundador,
        testeAte: null, pagoAte: null, obs: null, limites: { masters: null, colaboradores: null, oabs: null, iaMensal: null }, uso: { masters: 1, colaboradores: 0, oabs: n.oab.trim() ? 1 : 0, iaMes: 0 }, ajustes: 0,
        detalhe: { ajustes: [], recursos: [], pessoas: [{ email: n.masterEmail.trim().toLowerCase(), nome: n.masterNome.trim(), papel: 'master', bloqueios: [] }], historico: [] } }
      CENTRAL.push(e); recalcular(e); return id
    },
    async centralPainel() {
      const h = new Date(); const fim = new Date(h.getFullYear(), h.getMonth() + 1, 0).getDate()
      const dias = Array.from({ length: fim }, (_, i) => ({ dia: i + 1, recebido: PAGAMENTOS_DEMO.filter((p) => +p.pagoEm.slice(8, 10) === i + 1 && p.pagoEm.slice(0, 7) === h.toISOString().slice(0, 7)).reduce((a, p) => a + p.valor, 0), previsto: 0 }))
      const ym = h.toISOString().slice(0, 7)
      return { inicio: `${ym}-01`, fim: `${ym}-${String(fim).padStart(2, '0')}`, dias, recebido: dias.reduce((a, d) => a + d.recebido, 0),
        previsto: CENTRAL.filter((e) => e.situacao === 'ativo' || e.situacao === 'atraso').reduce((a, e) => a + (e.preco ?? 0), 0),
        emAtraso: CENTRAL.filter((e) => e.situacao === 'atraso').reduce((a, e) => a + (e.preco ?? 0), 0) }
    },
    async centralPagamento(id, valor, pagoEm, forma) {
      const e = CENTRAL.find((x) => x.id === id); if (!e) throw new Error('Escritório não encontrado.')
      if (!(valor > 0)) throw new Error('Valor inválido.')
      const base = e.pagoAte ?? pagoEm; const d = new Date(base + 'T12:00:00'); d.setMonth(d.getMonth() + 1)
      e.pagoAte = d.toISOString().slice(0, 10); if (e.situacao !== 'suspenso') e.situacao = 'ativo'
      PAGAMENTOS_DEMO.unshift({ competencia: base, valor, pagoEm, forma })
      e.detalhe.historico.unshift({ quando: new Date().toISOString(), quem: 'demonstração', acao: `registrou pagamento de R$ ${valor.toFixed(2).replace('.', ',')} (${forma})` })
      return e.pagoAte
    },
    async centralPagamentos() { return PAGAMENTOS_DEMO.map((p) => ({ ...p })) },
    async centralMotivo(id, texto) {
      const e = CENTRAL.find((x) => x.id === id); if (!e) throw new Error('Escritório não encontrado.')
      if (texto.trim().length < 3) throw new Error('Informe o motivo.')
      e.detalhe.historico.unshift({ quando: new Date().toISOString(), quem: 'demonstração', acao: `motivo: ${texto.trim()}` })
    },
    async falhas() { return FALHAS.filter((f) => !RESOLVIDAS.has(f.id)).map((f) => ({ ...f })) },
    async resolverFalha(id) { RESOLVIDAS.add(id) },
    async pacotes() {
      return PACOTES_DEMO.map((p) => ({ ...p, titulos: [...p.titulos], adicionados: (DOS_PACOTES.get(p.slug)?.size ?? 0) }))
    },
    async adicionarPacote(slug) {
      const p = PACOTES_DEMO.find((x) => x.slug === slug)
      if (!p) throw new Error('Pacote não encontrado.')
      let n = 0
      for (const t of p.titulos) {
        const ja = DOS_PACOTES.get(slug) ?? new Set<string>()
        if (ja.has(t)) continue
        ja.add(t); DOS_PACOTES.set(slug, ja)
        BIBLIOTECA.push({ id: `pk-${slug}-${n}-${Date.now()}`, tipo: 'modelo', titulo: t, area: p.areas[0] ?? null, peca: 'Roteiro', conteudo: 'Roteiro de exemplo.', link: null, arquivo: null, arquivoNome: null, tamanho: null, criadoPor: 'ana@silvaprado.exemplo.br', criadoEm: new Date().toISOString(), ...W, pasta: 'Roteiros do HiAdv' })
        n++
      }
      return n
    },
    async etapasLista(area) {
      return (AREAS[atual] ?? []).filter((a) => !area || a.area === area).map((a) => {
        const casosDaArea = CASOS.filter((c) => AREA_DO_CASO[c.id] === a.area)
        const etapas = etapasEmOrdem(a.area).map((e) => ({
          ...e, casos: casosDaArea.filter((c) => c.status === e.status && !CASOS_ARQUIVADOS.has(c.id)).length,
          arquivados: casosDaArea.filter((c) => c.status === e.status && CASOS_ARQUIVADOS.has(c.id)).length,
        }))
        registrarRotulos(a.area, etapas)
        return { area: a.area, nome: a.nome, etapas }
      })
    },
    async etapaSalvar(e) {
      if (!ETAPA_AREAS.includes(e.area)) throw new Error('Esta área não tem quadro editável.')
      const nome = e.nome.trim().replace(/\s+/g, ' ')
      const lista = etapasEmOrdem(e.area)
      if (nome.length < 2 || nome.length > 40) throw new Error('O nome da etapa tem de 2 a 40 letras.')
      if (lista.some((x) => x.status !== e.status && nomeDaEtapa(x).toLowerCase() === nome.toLowerCase())) throw new Error('Já existe uma etapa com esse nome nesta área.')
      if (e.status) {
        const x = lista.find((y) => y.status === e.status); if (!x) throw new Error('Etapa não encontrada.')
        x.nome = nome
        if (x.propria) { x.final = e.final; x.pedeMotivo = e.pedeMotivo }
        return x.status
      }
      let chave = nome.toLowerCase(); let n = 1
      while (lista.some((y) => y.status === chave)) chave = `${nome.toLowerCase()} · ${++n}`
      const depois = e.final ? lista.length : lista.filter((y) => !y.final).length
      lista.forEach((y) => { if (y.ordem > depois) y.ordem++ })
      ETAPAS[e.area] = [...lista, { status: chave, nome, ordem: depois + 1, final: e.final, pedeMotivo: e.pedeMotivo, propria: true }]
      etapasEmOrdem(e.area)
      return chave
    },
    async etapasOrdenar(area, ordem) {
      const lista = etapasEmOrdem(area)
      if ([...ordem].sort().join('|') !== lista.map((e) => e.status).sort().join('|')) throw new Error('A lista mudou enquanto você editava. Abra de novo e tente outra vez.')
      for (const e of lista) e.ordem = ordem.indexOf(e.status) + 1
    },
    async etapaOcultar(area, status, oculta) {
      const lista = etapasEmOrdem(area); const e = lista.find((x) => x.status === status); if (!e) throw new Error('Etapa não encontrada.')
      if (oculta && CASOS.some((c) => AREA_DO_CASO[c.id] === area && c.status === status && !CASOS_ARQUIVADOS.has(c.id))) throw new Error('Ainda há casos nesta etapa. Mova os casos antes de ocultar.')
      if (oculta && !e.final && !lista.some((x) => x.status !== status && !x.final && !x.oculta)) throw new Error('A área precisa de ao menos uma etapa aberta.')
      e.oculta = oculta
    },
    async etapaExcluir(area, status) {
      const lista = etapasEmOrdem(area); const e = lista.find((x) => x.status === status); if (!e) throw new Error('Etapa não encontrada.')
      if (!e.propria) throw new Error('As etapas padrão não se excluem; dá para ocultar.')
      if (CASOS.some((c) => AREA_DO_CASO[c.id] === area && c.status === status)) throw new Error('Há casos (abertos ou arquivados) nesta etapa. Mova os casos antes de excluir.')
      ETAPAS[area] = lista.filter((x) => x.status !== status)
    },
    async cartaoOpcoes(area) {
      return { salvos: CARTAO[area] ? [...CARTAO[area]!] : null, campos: (DEFS[area] ?? []).map((d) => ({ ...d })) }
    },
    async cartaoSalvar(area, itens) {
      if (!(AREAS[atual] ?? []).some((a) => a.area === area)) throw new Error('Área não encontrada no escritório.')
      if (itens === null) { delete CARTAO[area]; return }
      const limpos = [...new Set(itens)]
      if (limpos.length > 7) throw new Error('O cartão mostra no máximo 7 informações.')
      CARTAO[area] = limpos
    },
    async etapasDoEscritorio() {
      return (AREAS[atual] ?? []).flatMap((a) => etapasEmOrdem(a.area).filter((e) => !e.final && !e.oculta).map((e) => ({ area: a.area, areaNome: a.nome, status: e.status })))
    },
  }
}
