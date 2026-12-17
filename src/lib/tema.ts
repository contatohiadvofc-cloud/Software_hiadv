/** Tema do HiAdv: claro, escuro ou automático (segue o aparelho). A barra de status do celular acompanha. */
export type PreferenciaTema = 'light' | 'dark' | 'auto'
export const CHAVE_TEMA = 'hiadv-tema'
export const COR_BARRA: Record<'light' | 'dark', string> = { light: '#f7f8ff', dark: '#0e1124' }

export function lerPreferencia(): PreferenciaTema {
  try {
    const t = localStorage.getItem(CHAVE_TEMA)
    return t === 'light' || t === 'dark' || t === 'auto' ? t : 'light'
  } catch { return 'light' }
}

export function aparelhoEscuro(): boolean {
  try { return window.matchMedia('(prefers-color-scheme: dark)').matches } catch { return true }
}

export function temaEfetivo(p: PreferenciaTema, escuro = aparelhoEscuro()): 'light' | 'dark' {
  return p === 'auto' ? (escuro ? 'dark' : 'light') : p
}

/** Atualiza a cor da barra de status (meta theme-color). */
export function corDaBarra(t: 'light' | 'dark') {
  if (typeof document === 'undefined') return
  let m = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.appendChild(m) }
  m.content = COR_BARRA[t]
}

export function aplicarPreferencia(p: PreferenciaTema, guardar = true) {
  const t = temaEfetivo(p)
  document.documentElement.dataset.theme = t
  corDaBarra(t)
  if (guardar) { try { localStorage.setItem(CHAVE_TEMA, p) } catch { /* sem armazenamento: só nesta visita */ } }
  return t
}
