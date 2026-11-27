import { useEffect, useRef } from 'react'

/**
 * Botão Voltar do aparelho fecha só a janela aberta (diálogo, busca, modo foco), como no WhatsApp.
 * Cada janela aberta ganha uma entrada no histórico com o mesmo endereço; Voltar tira essa entrada e fecha a janela.
 * Fechar pelo X/Esc tira a entrada de volta (history.back), sem sair da tela.
 */
type Entrada = { id: number; fechar: () => void }

const pilha: Entrada[] = []
let seq = 0
let ignorar = 0
let ouvindo = false

type Janela = Pick<Window, 'addEventListener'> & { history: Pick<History, 'state' | 'pushState' | 'back'>; location: Pick<Location, 'href'> }
let w: Janela | null = typeof window !== 'undefined' ? window : null

/** Só para testes: troca a janela usada. */
export function _usarJanela(j: Janela | null) { w = j; ouvindo = false; pilha.length = 0; ignorar = 0 }
export function _pilha() { return pilha.map((e) => e.id) }

function idNoTopo(): number | undefined {
  const st = w?.history.state as { hvDialogo?: number } | null
  return typeof st?.hvDialogo === 'number' ? st.hvDialogo : undefined
}

export function aoVoltar() {
  if (ignorar > 0) { ignorar--; return }
  const topo = idNoTopo()
  // Fecha as janelas acima da entrada em que o histórico parou.
  while (pilha.length && (topo === undefined || pilha[pilha.length - 1]!.id > topo)) pilha.pop()!.fechar()
  // Parou numa entrada de janela que já não existe (ex.: a janela levou a outra tela): pula para a tela de verdade.
  if (topo !== undefined && !pilha.some((e) => e.id === topo)) w?.history.back()
}

export function abrirNoHistorico(fechar: () => void): number {
  if (!w) return 0
  if (!ouvindo) { w.addEventListener('popstate', aoVoltar); ouvindo = true }
  const id = ++seq
  pilha.push({ id, fechar })
  const st = (w.history.state ?? {}) as Record<string, unknown>
  const indice = typeof st.__TSR_index === 'number' ? st.__TSR_index + 1 : undefined
  w.history.pushState({ ...st, hvDialogo: id, ...(indice !== undefined ? { __TSR_index: indice } : {}) }, '', w.location.href)
  return id
}

export function fecharNoHistorico(id: number) {
  const i = pilha.findIndex((e) => e.id === id)
  if (i < 0) return
  pilha.splice(i, 1)
  if (idNoTopo() === id) { ignorar++; w?.history.back() }
}

/** Liga uma janela ao botão Voltar: enquanto `aberto`, Voltar chama `fechar` em vez de sair da tela. */
export function useVoltarFecha(aberto: boolean, fechar: () => void) {
  const f = useRef(fechar)
  f.current = fechar
  const r = useRef<{ id?: number; t?: ReturnType<typeof setTimeout> }>({})
  useEffect(() => {
    if (!aberto) return
    const atual = r.current
    // StrictMode desmonta e remonta na hora: reaproveita a mesma entrada.
    if (atual.t !== undefined && atual.id !== undefined && pilha.some((e) => e.id === atual.id)) { clearTimeout(atual.t); atual.t = undefined }
    else atual.id = abrirNoHistorico(() => f.current())
    return () => {
      const id = atual.id
      atual.t = setTimeout(() => { atual.t = undefined; atual.id = undefined; if (id !== undefined) fecharNoHistorico(id) }, 0)
    }
  }, [aberto])
}
