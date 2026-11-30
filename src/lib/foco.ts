/**
 * Foco inicial em campos que aparecem por ação da pessoa (diálogo aberto, edição em linha).
 * Mover o foco para dentro do que acabou de abrir é o comportamento recomendado (WAI-ARIA APG);
 * o que evitamos é o `autoFocus` no carregamento da página. Use como `ref={focarAoMontar}`.
 */
export function focarAoMontar(el: HTMLElement | null) {
  if (el && document.activeElement !== el) el.focus({ preventScroll: true })
}
