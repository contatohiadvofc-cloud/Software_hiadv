// Atalho das telas de Clientes, Casos, Tarefas e Horas para usePermissoes (src/lib/acessos.tsx).
// Não tem regra própria: só repassa para `pode` de src/data/permissoes.ts.
import { usePermissoes } from './acessos'

export function usePodeTela() {
  return usePermissoes().pode
}
