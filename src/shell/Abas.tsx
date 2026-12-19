import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useRouter } from '@tanstack/react-router'
import { ICONES, ITENS_NAV } from './navItens'
import { Icone } from './Sidebar'
import { copiarTexto } from '../data/processos'
import { useToast } from '../design/components/Toast'

/**
 * Abas internas do HiAdv (computador): várias telas abertas lado a lado, como no navegador.
 * Cada aba guarda a própria tela, o próprio "Voltar" e onde a página estava rolada.
 * Ficam salvas neste aparelho, por pessoa e escritório, e voltam quando o HiAdv é reaberto.
 */
export type Aba = { id: string; caminho: string; titulo: string; pilha: string[]; rolagem?: number }
type Estado = { abas: Aba[]; ativa: string }

export const MAX_ABAS = 12
const MAX_PILHA = 30
const INICIO = '/seu-dia'

let seq = 0
const novoId = () => `a${Date.now().toString(36)}${(seq++).toString(36)}`

/** Nome provisório da aba pela rota, até a página carregar o título dela. */
export function tituloDaRota(caminho: string): string {
  const p = caminho.split(/[?#]/)[0]!
  if (p.startsWith('/clientes/')) return 'Cliente'
  if (p.startsWith('/processos/')) return 'Processo'
  if (p.startsWith('/area/caso/')) return 'Caso'
  if (p.startsWith('/area/')) return 'Área'
  const it = ITENS_NAV.find((i) => p === i.rota || p.startsWith(i.rota + '/'))
  return it?.rotulo ?? 'HiAdv'
}

export function iconeDaRota(caminho: string): string {
  const p = caminho.split(/[?#]/)[0]!
  if (p.startsWith('/clientes/')) return ICONES.clientes
  if (p.startsWith('/processos/')) return ICONES.pecas
  if (p.startsWith('/area/') || p === '/areas') return ICONES.central
  return ITENS_NAV.find((i) => p === i.rota || p.startsWith(i.rota + '/'))?.icone ?? ICONES.dia
}

/** Novo estado depois que a tela da aba ativa mudou (clique em link, Voltar do navegador). Puro, para testar. */
export function aoNavegar(e: Estado, caminho: string): Estado {
  return { ...e, abas: e.abas.map((a) => {
    if (a.id !== e.ativa || a.caminho === caminho) return a
    // Voltar do navegador: a tela nova é a anterior desta aba, então desempilha em vez de empilhar.
    if (a.pilha[a.pilha.length - 1] === caminho) return { ...a, caminho, titulo: tituloDaRota(caminho), pilha: a.pilha.slice(0, -1) }
    return { ...a, caminho, titulo: tituloDaRota(caminho), pilha: [...a.pilha, a.caminho].slice(-MAX_PILHA) }
  }) }
}

/** Fecha uma aba; se era a ativa, a vizinha da direita (ou da esquerda) assume, como no navegador. */
export function fecharAba(e: Estado, id: string): Estado {
  if (e.abas.length <= 1) return e
  const i = e.abas.findIndex((a) => a.id === id)
  if (i < 0) return e
  const abas = e.abas.filter((a) => a.id !== id)
  const ativa = e.ativa === id ? abas[Math.min(i, abas.length - 1)]!.id : e.ativa
  return { abas, ativa }
}

export function abrirAba(e: Estado, caminho: string, ativar: boolean, junto?: string): Estado {
  if (e.abas.length >= MAX_ABAS) return e
  const aba: Aba = { id: novoId(), caminho, titulo: tituloDaRota(caminho), pilha: [] }
  // Aberta por Ctrl+clique: fica logo à direita da aba de onde veio.
  const i = junto ? e.abas.findIndex((a) => a.id === junto) : -1
  const abas = i >= 0 ? [...e.abas.slice(0, i + 1), aba, ...e.abas.slice(i + 1)] : [...e.abas, aba]
  return { abas, ativa: ativar ? aba.id : e.ativa }
}

function ler(chave: string): Estado | null {
  try {
    const v = JSON.parse(localStorage.getItem(chave) ?? 'null') as Estado | null
    if (v && Array.isArray(v.abas) && v.abas.length && v.abas.some((a) => a.id === v.ativa)) return { abas: v.abas.slice(0, MAX_ABAS), ativa: v.ativa }
  } catch { /* sem armazenamento ou valor antigo */ }
  return null
}

/** Caminho interno de um link do HiAdv ("/clientes/1" ou "#/clientes/1" na prévia); null se for externo. */
function caminhoDoLink(a: HTMLAnchorElement): string | null {
  const href = a.getAttribute('href') ?? ''
  if (a.target === '_blank' || a.hasAttribute('download')) return null
  const p = href.startsWith('#/') ? href.slice(1) : href.startsWith('/') && !href.startsWith('//') ? href : null
  if (!p || p.startsWith('/login') || p.startsWith('/acompanhar/') || p === '/') return null
  return p
}

export function useAbas(chave: string) {
  const loc = useLocation()
  const router = useRouter()
  const atual = loc.href
  const inicial = (k: string): Estado => {
    const salvo = ler(k)
    if (salvo) return aoNavegar(salvo, atual)
    const id = novoId()
    return { abas: [{ id, caminho: atual, titulo: tituloDaRota(atual), pilha: [] }], ativa: id }
  }
  const [estado, setEstado] = useState<Estado>(() => inicial(chave))
  const [dono, setDono] = useState(chave)
  // Outra pessoa ou outro escritório: carrega as abas dela (cada um tem as suas neste aparelho).
  if (dono !== chave) { setDono(chave); setEstado(inicial(chave)) }
  const trocando = useRef<string | null>(null)
  const ref = useRef(estado)
  ref.current = estado

  useEffect(() => { if (dono === chave) try { localStorage.setItem(chave, JSON.stringify(estado)) } catch { /* cheio ou bloqueado */ } }, [chave, dono, estado])

  // A tela mudou: se foi troca de aba, só confirma; senão, a aba ativa passou para a tela nova.
  useEffect(() => {
    if (trocando.current === atual) { trocando.current = null; return }
    setEstado((e) => aoNavegar(e, atual))
  }, [atual])

  // Título da aba nas telas de um item (cliente, processo, caso, área): o título principal da página, quando ele aparece.
  useEffect(() => {
    const main = document.getElementById('conteudo')
    if (!main || !/^\/(clientes|processos|area)\//.test(atual)) return
    let t = 0
    const ver = () => {
      window.clearTimeout(t)
      t = window.setTimeout(() => {
        const h1 = main.querySelector('h1')?.textContent?.replace(/\s+/g, ' ').trim()
        if (!h1) return
        setEstado((e) => {
          const a = e.abas.find((x) => x.id === e.ativa)
          if (!a || a.titulo === h1 || a.caminho !== atual) return e
          return { ...e, abas: e.abas.map((x) => (x.id === e.ativa ? { ...x, titulo: h1.slice(0, 60) } : x)) }
        })
      }, 150)
    }
    ver()
    const obs = new MutationObserver(ver)
    obs.observe(main, { childList: true, subtree: true, characterData: true })
    return () => { obs.disconnect(); window.clearTimeout(t) }
  }, [atual])

  const irPara = useCallback((caminho: string, rolagem = 0) => {
    if (caminho !== router.state.location.href) { trocando.current = caminho; router.history.push(caminho) }
    // Devolve a página ao ponto onde estava (tenta por até 1 s, enquanto o conteúdo carrega).
    let n = 0
    const rolar = () => { window.scrollTo(0, rolagem); if (n++ < 20 && Math.abs(window.scrollY - rolagem) > 4) window.setTimeout(rolar, 50) }
    window.requestAnimationFrame(rolar)
  }, [router])

  const guardarRolagem = (e: Estado): Estado => ({ ...e, abas: e.abas.map((a) => (a.id === e.ativa ? { ...a, rolagem: window.scrollY } : a)) })

  const ativar = useCallback((id: string) => {
    const e = ref.current
    const alvo = e.abas.find((a) => a.id === id)
    if (!alvo || id === e.ativa) return
    setEstado({ ...guardarRolagem(e), ativa: id })
    irPara(alvo.caminho, alvo.rolagem)
  }, [irPara])

  const fechar = useCallback((id: string) => {
    const e = ref.current
    const depois = fecharAba(e, id)
    if (depois === e) return
    setEstado(depois)
    if (depois.ativa !== e.ativa) { const a = depois.abas.find((x) => x.id === depois.ativa)!; irPara(a.caminho, a.rolagem) }
  }, [irPara])

  const nova = useCallback((caminho = INICIO, ativa = true) => {
    const e = ref.current
    const depois = abrirAba(ativa ? guardarRolagem(e) : e, caminho, ativa, ativa ? undefined : e.ativa)
    if (depois === e) return false
    setEstado(depois)
    if (ativa) irPara(caminho)
    return true
  }, [irPara])

  /** "Voltar" do topo: a tela anterior desta aba. */
  const ativaAgora = estado.abas.find((a) => a.id === estado.ativa)
  const podeVoltar = !!ativaAgora?.pilha.length
  const voltar = useCallback(() => {
    const e = ref.current
    const a = e.abas.find((x) => x.id === e.ativa)
    const anterior = a?.pilha[a.pilha.length - 1]
    if (!a || !anterior) { irPara(INICIO); return }
    setEstado({ ...e, abas: e.abas.map((x) => (x.id === a.id ? { ...x, caminho: anterior, titulo: tituloDaRota(anterior), pilha: x.pilha.slice(0, -1) } : x)) })
    trocando.current = anterior
    router.history.push(anterior)
  }, [irPara, router])

  // Ctrl+clique, Cmd+clique ou botão do meio num link do HiAdv: abre numa aba nova ao lado, sem sair desta.
  useEffect(() => {
    function clique(ev: MouseEvent) {
      const modificado = ev.type === 'auxclick' ? ev.button === 1 : (ev.ctrlKey || ev.metaKey) && ev.button === 0
      if (!modificado || window.matchMedia('(max-width: 768px)').matches) return
      const a = (ev.target as HTMLElement | null)?.closest?.('a')
      if (!a || !a.closest('.app')) return
      const caminho = caminhoDoLink(a as HTMLAnchorElement)
      if (!caminho) return
      ev.preventDefault(); ev.stopPropagation()
      nova(caminho, ev.shiftKey)
    }
    document.addEventListener('click', clique, true)
    document.addEventListener('auxclick', clique, true)
    return () => { document.removeEventListener('click', clique, true); document.removeEventListener('auxclick', clique, true) }
  }, [nova])

  return { abas: estado.abas, ativa: estado.ativa, ativar, fechar, nova, voltar, podeVoltar }
}

export function BarraAbas({ abas, ativa, ativar, fechar, nova, voltar, podeVoltar }: Pick<ReturnType<typeof useAbas>, 'abas' | 'ativa' | 'ativar' | 'fechar' | 'nova' | 'voltar' | 'podeVoltar'>) {
  const cheia = abas.length >= MAX_ABAS
  return (
    <nav className="abas" aria-label="Abas abertas">
      {/* seta de voltar desta aba, como a do navegador: some quando não há tela anterior */}
      <button type="button" className="abas-voltar" aria-label="Voltar para a tela anterior" title="Voltar (tela anterior desta aba)"
        hidden={!podeVoltar} onClick={voltar}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6" /></svg>
      </button>
      <ul className="abas-lista">
        {abas.map((a) => (
          <li key={a.id} className="aba" data-ativa={a.id === ativa || undefined}
            onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); fechar(a.id) } }}>
            <button type="button" className="aba-abrir" aria-current={a.id === ativa ? 'page' : undefined} title={a.titulo} onClick={() => ativar(a.id)}>
              <Icone d={iconeDaRota(a.caminho)} tam={15} />
              <span className="aba-titulo">{a.titulo}</span>
            </button>
            {abas.length > 1 && (
              <button type="button" className="aba-fechar" aria-label={`Fechar a aba ${a.titulo}`} title="Fechar aba" onClick={() => fechar(a.id)}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            )}
          </li>
        ))}
      </ul>
      <button type="button" className="abas-nova" aria-label="Abrir nova aba" disabled={cheia}
        title={cheia ? `Limite de ${MAX_ABAS} abas. Feche uma para abrir outra.` : 'Nova aba (Ctrl+clique num link também abre em nova aba)'}
        onClick={() => nova()}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      </button>
    </nav>
  )
}

/** Endereço completo de uma tela do HiAdv, para colar em qualquer lugar (na prévia, com #). */
export function linkInterno(caminho: string, loc: Pick<Location, 'origin' | 'hash'> = window.location): string {
  return loc.origin + (loc.hash.startsWith('#/') ? '/#' : '') + caminho
}

/** "Copiar link" de um item (caso, tarefa, cliente, processo): quem abre o link cai direto nele. */
export function BotaoCopiarLink({ caminho, oQue }: { caminho: string; oQue: string }) {
  const toast = useToast()
  return (
    <button type="button" className="copiar-link" aria-label={`Copiar link ${oQue}`} title={`Copiar link ${oQue}`}
      onClick={async () => { if (await copiarTexto(linkInterno(caminho))) toast('Link copiado.'); else toast('Não foi possível copiar o link.', 'danger') }}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></svg>
    </button>
  )
}
