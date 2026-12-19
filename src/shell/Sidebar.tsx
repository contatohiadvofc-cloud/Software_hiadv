import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useApi, useSessao } from '../lib/contexto'
import { useQuery } from '@tanstack/react-query'
import { useAreas, useItensDoDia, useMencoesNaoLidas, useNaoLidas, useRecursos } from '../data/consultas'
import { contarTarefasParaHoje } from '../data/seuDia'
import { contarATriar } from '../data/publicacoes'
import { Marca } from './Marca'
import { OfficeSwitcher } from './OfficeSwitcher'
import { usePermissoes } from '../lib/acessos'
import { filtrarNavegacao, TITULO_GRUPO, type Grupo, type ItemNav } from './navItens'

export const TEXTO_SEM_AREAS = 'Seu escritório ainda não tem áreas ativas. Peça ao Gestor para ativar.'

export function Icone({ d, tam = 18 }: { d: string; tam?: number }) {
  return <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
}

/** Itens de navegação que esta pessoa vê (lateral, barra inferior e "Mais" usam a mesma lista). */
export function useNavegacao(): ItemNav[] {
  const { perfil } = useSessao()
  const { pode } = useRecursos()
  const permissoes = usePermissoes()
  // Quem é gestor e o que a equipe vê passou para a controladoria de acessos (src/data/permissoes.ts):
  // aqui fica só a regra do plano e do Coder, e o filtro do papel vem de `itensPermitidos`.
  return permissoes.itensPermitidos(filtrarNavegacao({ gestor: true, code: !!perfil?.code, pode, papel: perfil?.papel ?? undefined }))
}

const CHAVE_LARGURA = 'hiadv-menu-largura'
export const MENU_MIN = 200
export const MENU_MAX = 420
const MENU_PADRAO = 248
export const limitarMenu = (px: number) => Math.round(Math.max(MENU_MIN, Math.min(MENU_MAX, px)))

const CHAVE_RECOLHIDO = 'hiadv-menu-recolhido'
export const MENU_RECOLHIDO = 68

/** Menu recolhido (só ícones) ou aberto (ícone e texto); a escolha fica guardada neste aparelho. */
function useRecolhido() {
  const [recolhido, setRecolhido] = useState(() => { try { return localStorage.getItem(CHAVE_RECOLHIDO) === '1' } catch { return false } })
  useEffect(() => {
    try { localStorage.setItem(CHAVE_RECOLHIDO, recolhido ? '1' : '0') } catch { /* sem armazenamento */ }
    if (recolhido) document.documentElement.dataset.menu = 'recolhido'
    else delete document.documentElement.dataset.menu
  }, [recolhido])
  return [recolhido, setRecolhido] as const
}

/** Siglas de uma área para o menu recolhido (ex.: "Previdenciário judicial" vira "PJ"). */
export function siglaArea(nome: string): string {
  const p = nome.trim().split(/\s+/).filter((x) => x.length > 2 || /^[A-ZÀ-Ú]/.test(x))
  if (!p.length) return nome.slice(0, 2).toUpperCase()
  return (p.length === 1 ? p[0]!.slice(0, 2) : p[0]![0]! + p[1]![0]!).toUpperCase()
}

/** Divisória na borda direita do menu: arrastar (ou setas) muda a largura; dois cliques voltam ao padrão. */
function DivisorMenu({ recolhido }: { recolhido: boolean }) {
  const [largura, setLargura] = useState(() => {
    try { return limitarMenu(Number(localStorage.getItem(CHAVE_LARGURA)) || MENU_PADRAO) } catch { return MENU_PADRAO }
  })
  const arrasto = useRef<number | null>(null)
  useEffect(() => {
    document.documentElement.style.setProperty('--sidebar-w', `${recolhido ? MENU_RECOLHIDO : largura}px`)
    try { localStorage.setItem(CHAVE_LARGURA, String(largura)) } catch { /* sem armazenamento */ }
  }, [largura, recolhido])
  if (recolhido) return null
  const soltar = () => { arrasto.current = null; delete document.body.dataset.arrastando }
  return (
    <button type="button" className="lateral-divisor" aria-label="Largura do menu: arraste, ou use as setas" title="Arraste para mudar a largura (dois cliques voltam ao padrão)"
      onPointerDown={(e) => { arrasto.current = e.pointerId; e.currentTarget.setPointerCapture?.(e.pointerId); document.body.dataset.arrastando = 'sim' }}
      onPointerMove={(e) => { if (arrasto.current === e.pointerId) setLargura(limitarMenu(e.clientX)) }}
      onPointerUp={soltar} onPointerCancel={soltar}
      onDoubleClick={() => setLargura(MENU_PADRAO)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); setLargura((l) => limitarMenu(l + 24)) }
        if (e.key === 'ArrowLeft') { e.preventDefault(); setLargura((l) => limitarMenu(l - 24)) }
      }} />
  )
}

/** Números ao lado de Tarefas e Publicações: o mesmo que o Seu dia mostra, sem abrir a tela. */
function useContadoresMenu() {
  const api = useApi()
  const { perfil } = useSessao()
  const { pode } = useRecursos()
  const dia = useItensDoDia()
  // mesma consulta do Seu dia (7 dias, só publicações): o cache é dividido entre as duas telas
  const pub = useQuery({ queryKey: ['publicacoes', perfil?.escritorioId, 7, true], queryFn: () => api.publicacoes(7, true), enabled: !!perfil && pode('publicacoes'), staleTime: 5 * 60_000 })
  // com a fila de triagem (hiadv76) o número é "a triar"; sem ela, as sem tarefa
  const dec = useQuery({ queryKey: ['publicacoes-decisoes', perfil?.escritorioId, 7], queryFn: () => api.decisoesPublicacoes(7), enabled: !!perfil && pode('publicacoes'), retry: false, staleTime: 5 * 60_000 })
  const lista = pub.data ?? []
  return {
    tarefas: dia.data ? contarTarefasParaHoje(dia.data) : 0,
    publicacoes: dec.isSuccess ? contarATriar(lista, new Map(dec.data.map((d) => [d.id, d] as const))) : lista.filter((p) => p.publicacao && !p.tarefa).length,
    triagem: dec.isSuccess,
  }
}

const numMenu = (n: number) => (n > 99 ? '99+' : n)

export function Sidebar() {
  const areas = useAreas()
  const nao = useNaoLidas()
  const menc = useMencoesNaoLidas()
  const cont = useContadoresMenu()
  const itens = useNavegacao()
  const veCasos = usePermissoes().pode('casos')
  const [recolhido, setRecolhido] = useRecolhido()
  const doGrupo = (g: Grupo) => itens.filter((it) => it.grupo === g)
  const item = (it: ItemNav) => (
    <Link key={it.id} to={it.rota as never} className="lateral-item" activeProps={{ 'aria-current': 'page' }} title={recolhido ? it.rotulo : undefined}>
      <Icone d={it.icone} /><span className="lateral-texto">{it.rotulo}</span>
      {it.id === 'conversas' && nao > 0 && <b className="lateral-badge" aria-label={`${nao} mensagens não lidas`}>{numMenu(nao)}</b>}
      {it.id === 'tarefas' && cont.tarefas > 0 && <b className="lateral-badge" data-tom="suave" aria-label={`${cont.tarefas} para hoje ou atrasadas`}>{numMenu(cont.tarefas)}</b>}
      {it.id === 'publicacoes' && cont.publicacoes > 0 && <b className="lateral-badge" data-tom="suave" aria-label={cont.triagem ? `${cont.publicacoes} publicações a triar nos últimos 7 dias` : `${cont.publicacoes} publicações sem tarefa nos últimos 7 dias`}>{numMenu(cont.publicacoes)}</b>}
        {it.id === 'caixa' && menc > 0 && <b className="lateral-badge" aria-label={`${menc} ${menc === 1 ? 'menção nova' : 'menções novas'}`}>{numMenu(menc)}</b>}
    </Link>
  )
  const grupo = (g: Grupo) => {
    const lista = doGrupo(g)
    if (!lista.length) return null
    return (
      <div className="lateral-grupo" role="group" aria-labelledby={`rot-${g}`}>
        <span className="lateral-rotulo" id={`rot-${g}`}>{TITULO_GRUPO[g]}</span>
        {lista.map(item)}
      </div>
    )
  }

  return (
    <nav className="lateral" aria-label="Navegação principal" data-recolhido={recolhido || undefined}>
      <div className="lateral-topo">
        <Link to="/seu-dia" className="lateral-marca" aria-label="HiAdv: ir para Seu dia" title="Ir para Seu dia"><Marca compacta={recolhido} /></Link>
        <button type="button" className="lateral-recolher" aria-expanded={!recolhido} aria-label={recolhido ? 'Abrir o menu' : 'Recolher o menu'} title={recolhido ? 'Abrir o menu' : 'Recolher o menu (só ícones)'}
          onClick={() => setRecolhido((r) => !r)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /><path d={recolhido ? 'M13 10l2 2-2 2' : 'M16 10l-2 2 2 2'} /></svg>
        </button>
      </div>
      <OfficeSwitcher />
      <div className="lateral-meio">
        <div className="lateral-grupo">{doGrupo('principal').map(item)}</div>
        {veCasos && <div className="lateral-grupo">
          <span className="lateral-rotulo" id="rot-areas">Áreas do escritório</span>
          <ul aria-labelledby="rot-areas" className="lateral-lista">
            {areas.isLoading && <li className="lateral-nota">Carregando…</li>}
            {areas.isError && <li className="lateral-nota">Não foi possível carregar as áreas.</li>}
            {areas.data && areas.data.length === 0 && <li className="lateral-nota">{TEXTO_SEM_AREAS}</li>}
            {areas.data?.map((a) => (
              <li key={a.area}>
                <Link to="/area/$slug" params={{ slug: a.area }} className="lateral-item" activeProps={{ 'aria-current': 'page' }} title={recolhido ? a.nome : undefined}>
                  <span className="lateral-sigla" aria-hidden="true" data-sigla={siglaArea(a.nome)} /><span className="lateral-texto">{a.nome}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>}
        {grupo('escritorio')}
        {grupo('ferramentas')}
      </div>
      <div className="lateral-grupo lateral-rodape">{doGrupo('conta').map(item)}</div>
      <DivisorMenu recolhido={recolhido} />
    </nav>
  )
}
