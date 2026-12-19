import { RECURSO_CHAMADAS } from '../lib/recursos'
import { BarraPrevia } from '../previa/BarraPrevia'
import { OfertaDesbloqueio, Travado } from './Desbloqueio'
import { precisaDesbloquear } from '../lib/desbloqueio'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ChamadaGlobal } from '../routes/ChamadaGlobal'
import { Outlet, useLocation, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { SessaoExpirada } from '../data/api'
import { Sidebar } from './Sidebar'
import { AvisosConversas } from './AvisosConversas'
import { VigiaHorario } from './VigiaHorario'
import { BottomBar } from './BottomBar'
import { CommandSearch } from './CommandSearch'
import { MenuConta } from './MenuConta'
import { BotaoCriar } from './BotaoCriar'
import { BotaoTema } from './BotaoTema'
import { Kbd } from '../design/components/Kbd'
import { useRecursos } from '../data/consultas'
import { avisoAssinatura, recursoDaRota } from '../data/central'
import { ForaDoPlano } from './ForaDoPlano'
import { SemAcesso, usePermissoes } from '../lib/acessos'
import { Atalhos, IR_PARA } from './Atalhos'
import { AvisoSemInternet } from './SemInternet'
import { PuxarParaAtualizar } from './PuxarParaAtualizar'
import { BarraAbas, useAbas } from './Abas'
import { FichaGlobal } from '../routes/FichaCaso'

export function AppShell({ children }: { children: ReactNode }) {
  const sessao = useSessao()
  const loc = useLocation()
  const nav = useNavigate()
  const qc = useQueryClient()
  const [buscando, setBuscando] = useState(false)
  const [atalhos, setAtalhos] = useState(false)
  const indo = useRef(false)
  const [livre, setLivre] = useState(false)
  const recursos = useRecursos()
  const permissoes = usePermissoes()
  const api = useApi()
  const rodou = useRef<string | null>(null)

  // Automações prontas ligadas (hiadv72): rodam quando alguém da equipe abre o app; o servidor segura em 15 minutos por escritório.
  const escritorio = sessao.perfil?.escritorioId ?? null
  useEffect(() => {
    if (!escritorio || rodou.current === escritorio) return
    rodou.current = escritorio
    api.rodarAutomacoes().then((n) => { if (n > 0) { qc.invalidateQueries({ queryKey: ['tarefas'] }); qc.invalidateQueries({ queryKey: ['seu-dia'] }) } }, () => {})
  }, [api, qc, escritorio])
  // Motor "Quando, Se, Então" (hiadv80): roda a fila ao abrir e a cada 2 minutos com o app aberto
  // (o servidor segura em 1 vez por minuto por escritório; com pg_cron no projeto, roda sozinho também).
  useEffect(() => {
    if (!escritorio) return
    const rodar = () => api.rodarMotor().then((n) => { if (n > 0) { qc.invalidateQueries({ queryKey: ['tarefas'] }); qc.invalidateQueries({ queryKey: ['seu-dia'] }); qc.invalidateQueries({ queryKey: ['quadro'] }) } }, () => {})
    rodar()
    const t = window.setInterval(rodar, 120_000)
    return () => window.clearInterval(t)
  }, [api, qc, escritorio])
  const abas = useAbas(`hiadv-abas:${sessao.perfil?.email ?? '-'}:${sessao.perfil?.escritorioId ?? '-'}`)

  // Sem sessão: vai ao login uma única vez, guardando para onde voltar.
  useEffect(() => {
    if (sessao.estado === 'fora' && !indo.current) {
      indo.current = true
      nav({ to: '/login', search: { volta: loc.pathname }, replace: true })
    }
    if (sessao.estado === 'dentro') indo.current = false
  }, [sessao.estado, nav, loc.pathname])

  // Sessão expirada em qualquer consulta: volta ao login e depois retorna aqui.
  useEffect(() => qc.getQueryCache().subscribe((ev) => {
    if (ev.type === 'updated' && ev.query.state.error instanceof SessaoExpirada) {
      sessao.sair('Sua sessão terminou. Entre de novo.')
    }
  }), [qc, sessao, nav, loc.pathname])

  // Ctrl+K e "/" abrem a busca (registrado logo ao montar, antes da primeira tecla).
  useLayoutEffect(() => {
    let g = 0
    function tecla(e: KeyboardEvent) {
      const alvo = e.target as HTMLElement
      const digitando = alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.tagName === 'SELECT' || alvo.isContentEditable)
      if ((e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !digitando)) {
        e.preventDefault()
        setBuscando(true)
        return
      }
      if (digitando || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === '?') { e.preventDefault(); setAtalhos(true); return }
      const k = e.key.toLowerCase()
      if (Date.now() - g < 1200 && IR_PARA[k]) { e.preventDefault(); g = 0; void nav({ to: IR_PARA[k]!.rota as never }); return }
      g = k === 'g' ? Date.now() : 0
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [nav])

  if (sessao.estado !== 'dentro') return <div className="carregando" role="status">Carregando o HiAdv…</div>
  if (!livre && precisaDesbloquear(sessao.perfil?.email)) return <Travado aoLiberar={() => setLivre(true)} />

  const rota = recursoDaRota(loc.pathname)
  const bloqueado = rota && recursos.carregado && !recursos.pode(rota) ? rota : null
  const gestor = sessao.perfil?.papel === 'master' || !!sessao.perfil?.code
  const aviso = gestor ? avisoAssinatura(recursos.meus) : null

  return (
    <FichaGlobal abrirEmAba={(c) => abas.nova(c, true)}>
    <div className="app">
      <a className="pular-conteudo" href="#conteudo" onClick={(e) => { e.preventDefault(); const m = document.getElementById('conteudo'); m?.focus(); m?.scrollIntoView() }}>Pular para o conteúdo</a>
      <Sidebar />
      <div className="app-col">
        <BarraPrevia />
        <div className="topo-pilha">
        <AvisoSemInternet />
        <BarraAbas abas={abas.abas} ativa={abas.ativa} ativar={abas.ativar} fechar={abas.fechar} nova={abas.nova} />
        <header className="topo">
          {(abas.podeVoltar || loc.pathname !== '/seu-dia') && (
            <button type="button" className="topo-voltar" data-pilha={abas.podeVoltar ? 'sim' : undefined} aria-label="Voltar para a tela anterior" title="Voltar" onClick={abas.voltar}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
              <span>Voltar</span>
            </button>
          )}
          <button type="button" className="topo-busca" aria-keyshortcuts="Control+K" onClick={() => setBuscando(true)}>
            {/* nome acessível pelo texto (sem aria-label): o axe acusava o "Ctrl K" visível fora do nome */}
            <span className="sr-only">Buscar no sistema</span>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <span className="topo-busca-longa" aria-hidden="true">Buscar clientes, processos, tarefas…</span>
            <span className="topo-busca-curta" aria-hidden="true">Buscar</span>
            <span aria-hidden="true"><Kbd>Ctrl K</Kbd></span>
          </button>
          <BotaoCriar />
          <BotaoTema />
          <MenuConta />
        </header>
        </div>
        <PuxarParaAtualizar />
        <main className="conteudo" id="conteudo" tabIndex={-1}><OfertaDesbloqueio />
          {aviso && <p className="aviso-assinatura" role="status">{aviso}</p>}
          {!permissoes.carregado ? <div className="carregando" role="status">Carregando…</div> : !permissoes.podeRota(loc.pathname) ? <SemAcesso /> : bloqueado ? <ForaDoPlano recurso={bloqueado} /> : children}
        </main>
      </div>
      <BottomBar />
      <AvisosConversas />
      <VigiaHorario />
      {RECURSO_CHAMADAS && <ChamadaGlobal />}
      {atalhos && <Atalhos aoFechar={() => setAtalhos(false)} />}
      <CommandSearch open={buscando} onOpenChange={setBuscando} />
    </div>
    </FichaGlobal>
  )
}

/** Casca com as páginas internas dentro (carregada à parte, depois do login). */
export function AppShellRota() {
  return <AppShell><Outlet /></AppShell>
}
