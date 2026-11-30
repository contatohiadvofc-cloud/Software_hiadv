import { useEffect, useState } from 'react'
import { aplicarPreferencia, lerPreferencia, temaEfetivo } from '../lib/tema'

/** Um toque troca entre claro e escuro, em qualquer tela (o menu da conta continua com a opção "Automático"). */
export function BotaoTema() {
  const [tema, setTema] = useState<'light' | 'dark'>(() => temaEfetivo(lerPreferencia()))
  useEffect(() => {
    const o = new MutationObserver(() => { const t = document.documentElement.dataset.theme; if (t === 'light' || t === 'dark') setTema(t) })
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => o.disconnect()
  }, [])
  const rotulo = tema === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'
  return (
    <button type="button" className="topo-voltar topo-tema" aria-label={rotulo} title={rotulo} onClick={() => setTema(aplicarPreferencia(tema === 'dark' ? 'light' : 'dark'))}>
      {tema === 'dark'
        ? <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
        : <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>}
    </button>
  )
}
