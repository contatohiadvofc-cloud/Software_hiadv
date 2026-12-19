import { RECURSO_RECRUTAMENTO } from './lib/recursos'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import { createHashHistory, createRootRoute, createRoute, createRouter, lazyRouteComponent, Outlet, redirect, RouterProvider, useMatches } from '@tanstack/react-router'
import { useEffect } from 'react'
import { NaoEncontrada } from './routes/NaoEncontrada'
import type { Api } from './data/api'
import { SessaoExpirada } from './data/api'
import { ApiProvider, SessaoProvider } from './lib/contexto'
import { ToastProvider } from './design/components/Toast'
import { Login } from './routes/Login'

const LSeuDia = lazyRouteComponent(() => import('./routes/SeuDia'), 'SeuDia')
const LArea = lazyRouteComponent(() => import('./routes/Area'), 'Area')
const LAreas = lazyRouteComponent(() => import('./routes/Areas'), 'Areas')
const LCatalogo = lazyRouteComponent(() => import('./routes/Catalogo'), 'Catalogo')
const LTarefas = lazyRouteComponent(() => import('./routes/Tarefas'), 'Tarefas')
const LClientes = lazyRouteComponent(() => import('./routes/Clientes'), 'Clientes')
const LCliente = lazyRouteComponent(() => import('./routes/Cliente'), 'Cliente')
const LProcesso = lazyRouteComponent(() => import('./routes/Processo'), 'Processo')
const LCarteira = lazyRouteComponent(() => import('./routes/Carteira'), 'Carteira')
const LAgenda = lazyRouteComponent(() => import('./routes/Agenda'), 'Agenda')
const LPeritos = lazyRouteComponent(() => import('./routes/Peritos'), 'Peritos')
const LConversas = lazyRouteComponent(() => import('./routes/Conversas'), 'Conversas')
const LWiki = lazyRouteComponent(() => import('./routes/Wiki'), 'Wiki')
const LPublicacoes = lazyRouteComponent(() => import('./routes/Publicacoes'), 'Publicacoes')
const LFinanceiro = lazyRouteComponent(() => import('./routes/Financeiro'), 'Financeiro')
const LRelatorios = lazyRouteComponent(() => import('./routes/Relatorios'), 'Relatorios')
const LAtendimentos = lazyRouteComponent(() => import('./routes/Atendimentos'), 'Atendimentos')
const LAderir = lazyRouteComponent(() => import('./routes/Aderir'), 'Aderir')
const LIndicar = lazyRouteComponent(() => import('./routes/Indicar'), 'Indicar')
const LAdesoes = lazyRouteComponent(() => import('./routes/Adesoes'), 'Adesoes')
const LCentral = lazyRouteComponent(() => import('./routes/Central'), 'Central')
const LManual = lazyRouteComponent(() => import('./routes/Manual'), 'Manual')
const LAcompanhar = lazyRouteComponent(() => import('./routes/Acompanhar'), 'Acompanhar')
const LIntegracoes = lazyRouteComponent(() => import('./routes/Integracoes'), 'Integracoes')
const LPainelInss = lazyRouteComponent(() => import('./routes/PainelInss'), 'PainelInss')
const LPecas = lazyRouteComponent(() => import('./routes/Pecas'), 'Pecas')
const LCaixa = lazyRouteComponent(() => import('./routes/Caixa'), 'Caixa')
const LConfiguracoes = lazyRouteComponent(() => import('./routes/Configuracoes'), 'Configuracoes')
const LRecrutamento = lazyRouteComponent(() => import('./routes/Recrutamento'), 'Recrutamento')
const LSuporte = lazyRouteComponent(() => import('./routes/Suporte'), 'Suporte')
const LVagaPublica = lazyRouteComponent(() => import('./routes/VagaPublica'), 'VagaPublica')
const LResposta = lazyRouteComponent(() => import('./routes/RespostaCandidato'), 'RespostaCandidato')
const LManualCoder = lazyRouteComponent(() => import('./routes/ManualCoder'), 'ManualCoder')
const LSeuHiadv = lazyRouteComponent(() => import('./routes/SeuHiadv'), 'SeuHiadv')
const LCentralPosVenda = lazyRouteComponent(() => import('./routes/CentralPosVenda'), 'CentralPosVenda')
const LFichaCasoPagina = lazyRouteComponent(() => import('./routes/FichaCaso'), 'FichaCasoPagina')
const LAppShell = lazyRouteComponent(() => import('./shell/AppShell'), 'AppShellRota')

// Sem sessão salva no aparelho, as páginas internas mandam direto para o login (sem baixar a casca do app).
let semSessaoSalva: () => boolean = () => false
export function definirSemSessao(fn: () => boolean) { semSessaoSalva = fn }

/** Título da aba/janela por tela ("Tarefas · HiAdv"): o último `head` com título vence. */
export function tituloDasTelas(metas: unknown[]): string {
  let t = 'HiAdv'
  for (const m of metas) if (Array.isArray(m)) for (const x of m) if (x && typeof x === 'object' && typeof (x as { title?: unknown }).title === 'string') t = (x as { title: string }).title
  return t
}
function Raiz() {
  const metas = useMatches({ select: (ms) => ms.map((m) => m.meta) })
  const titulo = tituloDasTelas(metas)
  useEffect(() => { document.title = titulo }, [titulo])
  return <Outlet />
}

const raiz = createRootRoute({ component: Raiz, head: () => ({ meta: [{ title: 'HiAdv' }] }) })
const inicio = createRoute({ getParentRoute: () => raiz, path: '/', beforeLoad: () => { throw redirect({ to: '/seu-dia', replace: true }) } })
const login = createRoute({
  getParentRoute: () => raiz, path: '/login', component: Login, head: () => ({ meta: [{ title: 'Entrar · HiAdv' }] }),
  validateSearch: (s: Record<string, unknown>): { volta?: string } => (typeof s.volta === 'string' ? { volta: s.volta } : {}),
})
const catalogo = createRoute({ getParentRoute: () => raiz, path: '/catalogo', component: LCatalogo, head: () => ({ meta: [{ title: 'Design system · HiAdv' }] }) })
const dentro = createRoute({
  getParentRoute: () => raiz, id: 'dentro', component: LAppShell,
  beforeLoad: ({ location }) => {
    if (semSessaoSalva()) throw redirect({ to: '/login', search: location.pathname === '/seu-dia' ? {} : { volta: location.pathname }, replace: true })
  },
})
const seuDia = createRoute({ getParentRoute: () => dentro, path: '/seu-dia', component: LSeuDia, head: () => ({ meta: [{ title: 'Seu dia · HiAdv' }] }) })
const area = createRoute({ getParentRoute: () => dentro, path: '/area/$slug', component: LArea, head: () => ({ meta: [{ title: 'Área · HiAdv' }] }) })
// Ficha do caso aberta numa aba (fica sob /area/ para seguir as mesmas regras de plano e acesso dos casos).
const fichaCaso = createRoute({ getParentRoute: () => dentro, path: '/area/caso/$id', component: LFichaCasoPagina, head: () => ({ meta: [{ title: 'Caso · HiAdv' }] }) })
const listaAreas = createRoute({ getParentRoute: () => dentro, path: '/areas', component: LAreas, head: () => ({ meta: [{ title: 'Mais · HiAdv' }] }) })
const tarefas = createRoute({ getParentRoute: () => dentro, path: '/tarefas', component: LTarefas, head: () => ({ meta: [{ title: 'Tarefas · HiAdv' }] }) })
const clientes = createRoute({ getParentRoute: () => dentro, path: '/clientes', component: LClientes, head: () => ({ meta: [{ title: 'Clientes · HiAdv' }] }) })
const cliente = createRoute({ getParentRoute: () => dentro, path: '/clientes/$id', component: LCliente, head: () => ({ meta: [{ title: 'Cliente · HiAdv' }] }) })
const carteira = createRoute({ getParentRoute: () => dentro, path: '/processos', component: LCarteira, head: () => ({ meta: [{ title: 'Processos · HiAdv' }] }) })
const processo = createRoute({ getParentRoute: () => dentro, path: '/processos/$id', component: LProcesso, head: () => ({ meta: [{ title: 'Processo · HiAdv' }] }) })
const conversas = createRoute({ getParentRoute: () => dentro, path: '/conversas', component: LConversas, head: () => ({ meta: [{ title: 'Conversas · HiAdv' }] }) })
const agenda = createRoute({ getParentRoute: () => dentro, path: '/agenda', component: LAgenda, head: () => ({ meta: [{ title: 'Agenda · HiAdv' }] }) })
const wiki = createRoute({ getParentRoute: () => dentro, path: '/wiki', component: LWiki, head: () => ({ meta: [{ title: 'Wiki · HiAdv' }] }) })
// Endereço antigo: continua abrindo a Wiki (links salvos, manuais e favoritos).
const biblioteca = createRoute({ getParentRoute: () => dentro, path: '/biblioteca', component: LWiki, head: () => ({ meta: [{ title: 'Wiki · HiAdv' }] }) })
// Peritos fica sob /agenda/ para seguir a mesma permissão da Agenda (hiadv86).
const peritos = createRoute({
  getParentRoute: () => dentro, path: '/agenda/peritos', component: LPeritos, head: () => ({ meta: [{ title: 'Peritos · HiAdv' }] }),
  validateSearch: (s: Record<string, unknown>): { aba?: 'painel' } => (s.aba === 'painel' ? { aba: 'painel' } : {}),
})
const publicacoes = createRoute({ getParentRoute: () => dentro, path: '/publicacoes', component: LPublicacoes, head: () => ({ meta: [{ title: 'Publicações · HiAdv' }] }) })
const financeiro = createRoute({ getParentRoute: () => dentro, path: '/financeiro', component: LFinanceiro, head: () => ({ meta: [{ title: 'Financeiro · HiAdv' }] }) })
const relatorios = createRoute({ getParentRoute: () => dentro, path: '/relatorios', component: LRelatorios, head: () => ({ meta: [{ title: 'Relatórios · HiAdv' }] }) })
const configuracoes = createRoute({ getParentRoute: () => dentro, path: '/configuracoes', component: LConfiguracoes, head: () => ({ meta: [{ title: 'Configurações · HiAdv' }] }) })
const caixa = createRoute({ getParentRoute: () => dentro, path: '/caixa', component: LCaixa, head: () => ({ meta: [{ title: 'Caixa de entrada · HiAdv' }] }) })
const pecas = createRoute({ getParentRoute: () => dentro, path: '/pecas', component: LPecas, head: () => ({ meta: [{ title: 'Peças · HiAdv' }] }) })
const painelInss = createRoute({ getParentRoute: () => dentro, path: '/inss', component: LPainelInss, head: () => ({ meta: [{ title: 'Painel do INSS · HiAdv' }] }) })
const integracoes = createRoute({ getParentRoute: () => dentro, path: '/integracoes', component: LIntegracoes, head: () => ({ meta: [{ title: 'Integrações · HiAdv' }] }) })
const atendimentos = createRoute({ getParentRoute: () => dentro, path: '/atendimentos', component: LAtendimentos, head: () => ({ meta: [{ title: 'Atendimentos · HiAdv' }] }) })
// Página pública do cliente: fora da casca do app, sem login.
const acompanhar = createRoute({ getParentRoute: () => raiz, path: '/acompanhar/$token', component: LAcompanhar, head: () => ({ meta: [{ title: 'Acompanhamento do seu caso' }, { name: 'robots', content: 'noindex' }, { name: 'referrer', content: 'no-referrer' }] }) })
const aderir = createRoute({
  getParentRoute: () => raiz, path: '/aderir', component: LAderir, head: () => ({ meta: [{ title: 'Aderir ao HiAdv' }] }),
  validateSearch: (s: Record<string, unknown>): { ref?: string; previa?: string } => ({ ...(typeof s.ref === 'string' ? { ref: s.ref } : {}), ...(typeof s.previa === 'string' ? { previa: s.previa } : {}) }),
})
const indicar = createRoute({ getParentRoute: () => dentro, path: '/indicar', component: LIndicar, head: () => ({ meta: [{ title: 'Indique o HiAdv · HiAdv' }] }) })
const central = createRoute({ getParentRoute: () => dentro, path: '/central', component: LCentral, head: () => ({ meta: [{ title: 'Central HiAdv · HiAdv' }] }) })
const manual = createRoute({ getParentRoute: () => dentro, path: '/manual', component: LManual, head: () => ({ meta: [{ title: 'Manual · HiAdv' }] }) })
const adesoes = createRoute({ getParentRoute: () => dentro, path: '/adesoes', component: LAdesoes, head: () => ({ meta: [{ title: 'Adesões · HiAdv' }] }) })
const recrutamento = createRoute({ getParentRoute: () => dentro, path: '/recrutamento', component: LRecrutamento, head: () => ({ meta: [{ title: 'Recrutamento · HiAdv' }] }) })
const suporte = createRoute({ getParentRoute: () => dentro, path: '/suporte', component: LSuporte, head: () => ({ meta: [{ title: 'Suporte ao cliente · HiAdv' }] }) })
const seuHiadv = createRoute({ getParentRoute: () => dentro, path: '/seu-hiadv', component: LSeuHiadv, head: () => ({ meta: [{ title: 'Seu HiAdv · HiAdv' }] }) })
const centralPosVenda = createRoute({ getParentRoute: () => dentro, path: '/central/pos-venda', component: LCentralPosVenda, head: () => ({ meta: [{ title: 'Pós-venda · HiAdv' }] }) })
const manualCoder = createRoute({ getParentRoute: () => dentro, path: '/central/manuais', component: LManualCoder, head: () => ({ meta: [{ title: 'Manuais do Coder · HiAdv' }] }) })
const vagaPublica = createRoute({ getParentRoute: () => raiz, path: '/vagas/$escritorio/$vaga', component: LVagaPublica, head: () => ({ meta: [{ title: 'Vaga' }, { name: 'referrer', content: 'no-referrer' }] }) })
const resposta = createRoute({ getParentRoute: () => raiz, path: '/resposta/$token', component: LResposta, head: () => ({ meta: [{ title: 'Resposta' }, { name: 'robots', content: 'noindex' }, { name: 'referrer', content: 'no-referrer' }] }) })
const naoEncontrada = createRoute({ getParentRoute: () => raiz, path: '$', component: NaoEncontrada, head: () => ({ meta: [{ title: 'Página não encontrada · HiAdv' }, { name: 'robots', content: 'noindex' }] }) })

// Recursos congelados (src/lib/recursos.ts): fora da árvore, o endereço cai na página 404.
const rotasRecrutamento = RECURSO_RECRUTAMENTO ? { publicas: [vagaPublica, resposta], internas: [recrutamento] } : { publicas: [], internas: [] }
const arvore = raiz.addChildren([inicio, login, catalogo, acompanhar, aderir, ...rotasRecrutamento.publicas, dentro.addChildren([suporte, ...rotasRecrutamento.internas, manualCoder, centralPosVenda, seuHiadv, seuDia, atendimentos, indicar, adesoes, central, tarefas, agenda, peritos, conversas, clientes, cliente, carteira, processo, wiki, biblioteca, publicacoes, financeiro, relatorios, integracoes, painelInss, pecas, caixa, configuracoes, manual, area, fichaCaso, listaAreas]), naoEncontrada])

export function criarRouter() {
  // A prévia de demonstração roda dentro de uma página hospedada: usa endereços com # para não depender do servidor.
  const previa = import.meta.env.VITE_PREVIA === '1'
  return createRouter({ routeTree: arvore, defaultPreload: false, ...(previa ? { history: createHashHistory() } : {}) })
}

declare module '@tanstack/react-router' {
  interface Register { router: ReturnType<typeof criarRouter> }
}

export function criarQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (n, erro) => !(erro instanceof SessaoExpirada) && n < 1,
        refetchOnWindowFocus: true,
      },
    },
  })
}

/** Guarda no aparelho o que já foi carregado: o HiAdv abre e mostra o último estado mesmo sem internet (apagado ao sair). */
export const CHAVE_CACHE = 'hiadv-cache'
const persistidor = typeof localStorage !== 'undefined' ? createSyncStoragePersister({ storage: localStorage, key: CHAVE_CACHE, throttleTime: 2000 }) : null

export function App({ api, router = criarRouter(), qc = criarQueryClient(), guardar = false }: { api: Api; router?: ReturnType<typeof criarRouter>; qc?: QueryClient; guardar?: boolean }) {
  const miolo = (
      <ApiProvider api={api}>
        <ToastProvider>
          <SessaoProvider>
            <RouterProvider router={router} />
          </SessaoProvider>
        </ToastProvider>
      </ApiProvider>
  )
  return guardar && persistidor
    ? <PersistQueryClientProvider client={qc} persistOptions={{ persister: persistidor, maxAge: 24 * 3600_000, buster: 'v1',
        dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === 'success' && !String(q.queryKey[0]).startsWith('chat-busca') } }}>{miolo}</PersistQueryClientProvider>
    : <QueryClientProvider client={qc}>{miolo}</QueryClientProvider>
}
