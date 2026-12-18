// Versão nova do HiAdv: o service worker novo assume sozinho (autoUpdate) e a página recarrega
// para usar os arquivos novos, mas só num momento seguro: sem janela aberta e sem campo em edição.

/** Pode recarregar agora sem perder nada que a pessoa esteja fazendo? */
export function podeRecarregar(doc: Document = document): boolean {
  if (doc.querySelector('[role="dialog"], [role="alertdialog"], .hv-dialog')) return false
  const ativo = doc.activeElement as HTMLElement | null
  if (ativo && (ativo.matches('input, textarea, select') || ativo.isContentEditable)) return false
  return true
}

/** Liga a busca por versão nova e a recarga segura. Devolve a função que desliga. */
export function ligarAtualizacao(sw: ServiceWorkerContainer, reg: ServiceWorkerRegistration, recarregar: () => void = () => location.reload()): () => void {
  // Primeira instalação (a página abriu sem service worker): não há versão antiga para trocar.
  let pendente = false
  const tinhaControle = !!sw.controller
  const procurar = () => { reg.update().catch(() => { /* sem rede: tenta de novo depois */ }) }
  const tentar = () => { if (pendente && podeRecarregar()) { pendente = false; recarregar() } }
  const aoTrocar = () => { if (!tinhaControle) return; pendente = true; tentar() }
  const aoVoltar = () => { if (document.visibilityState === 'visible') { procurar(); tentar() } }
  sw.addEventListener('controllerchange', aoTrocar)
  document.addEventListener('visibilitychange', aoVoltar)
  document.addEventListener('focusout', tentar)
  const busca = setInterval(procurar, 30 * 60_000)
  const espera = setInterval(tentar, 20_000)
  return () => {
    sw.removeEventListener('controllerchange', aoTrocar)
    document.removeEventListener('visibilitychange', aoVoltar)
    document.removeEventListener('focusout', tentar)
    clearInterval(busca); clearInterval(espera)
  }
}
