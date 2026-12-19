// Ligação das menções (@usuario) com as telas: quem pode ser chamado e o aviso depois de salvar.
import { useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from './contexto'
import { useToast } from '../design/components/Toast'
import { citadosNovos, comUsuarios, type NovaMencao, type PessoaMencao } from '../data/mencoes'

/** Equipe do escritório com o nome de usuário de cada um (mesma consulta da tela de Tarefas). */
export function usePessoasMencao(soEstes?: string[] | null): PessoaMencao[] {
  const api = useApi()
  const { perfil } = useSessao()
  const q = useQuery({ queryKey: ['equipe', perfil?.escritorioId], queryFn: () => api.equipe(), enabled: !!perfil, staleTime: 10 * 60_000 })
  return useMemo(() => {
    const todos = comUsuarios(q.data ?? [])
    if (!soEstes || soEstes.length === 0) return todos
    const ok = new Set(soEstes.map((e) => e.toLowerCase()))
    return todos.filter((p) => ok.has(p.email.toLowerCase()))
  }, [q.data, soEstes])
}

/** Depois de salvar um texto: avisa quem foi chamado agora. Não trava o salvamento se o aviso falhar. */
export function useMencionar() {
  const api = useApi()
  const toast = useToast()
  const qc = useQueryClient()
  return async (n: NovaMencao, opcoes: { silencioso?: boolean } = {}) => {
    if (citadosNovos(n.texto, n.antes).length === 0) return 0
    try {
      const avisados = await api.mencionar(n)
      if (avisados > 0) {
        qc.invalidateQueries({ queryKey: ['mencoes'] })
        if (!opcoes.silencioso) toast(avisados === 1 ? 'A pessoa mencionada foi avisada.' : `${avisados} pessoas mencionadas foram avisadas.`)
      }
      return avisados
    } catch (e) {
      toast(`Salvo, mas a menção não foi entregue: ${(e as Error).message}`, 'danger')
      return 0
    }
  }
}
