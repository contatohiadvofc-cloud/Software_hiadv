import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useApi, useSessao } from './contexto'
import { MATRIZ_LEGADO, pode as podeBase, podeAbrirRota, itensPermitidos as filtrar, type Acao, type Modulo, type PerfilAcesso, type Registro } from '../data/permissoes'

/**
 * Permissões da pessoa logada. Enquanto carrega, ou se o servidor ainda não tem o SQL de acessos,
 * a equipe fica com o acesso de antes (MATRIZ_LEGADO), para nada sumir de repente.
 */
export function usePermissoes() {
  const api = useApi()
  const { perfil } = useSessao()
  const q = useQuery({
    queryKey: ['minhas-permissoes', perfil?.escritorioId, perfil?.email],
    queryFn: () => api.minhasPermissoes(),
    enabled: !!perfil, staleTime: 60_000, retry: false,
  })
  const acesso: PerfilAcesso | null = perfil ? {
    email: perfil.email, papel: perfil.papel, fundador: perfil.code || perfil.papel === 'code', escritorioId: perfil.escritorioId,
    ativo: q.data ? q.data.ativo : true,
    permissoes: q.data ? q.data.permissoes : MATRIZ_LEGADO,
  } : null
  return {
    acesso,
    carregado: !perfil || q.isSuccess || q.isError,
    pode: (modulo: Modulo, acao: Acao = 'ver', registro?: Registro) => podeBase(acesso, modulo, acao, registro),
    podeRota: (caminho: string) => podeAbrirRota(acesso, caminho),
    itensPermitidos: <T extends { to?: string; rota?: string; modulo?: Modulo | null }>(itens: readonly T[]) => filtrar(acesso, itens),
  }
}

/** Tela no lugar de uma área não liberada (em vez de tela quebrada). */
export function SemAcesso() {
  return (
    <div className="pagina sem-acesso" role="alert">
      <div className="hv-empty">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
        <h1 className="t">Sem acesso a esta área. Peça ao administrador do escritório.</h1>
        <p className="muted">Quem libera as áreas é o ADM, em Configurações › Equipe e acessos.</p>
        <Link to="/seu-dia" className="hv-btn" data-variant="secondary">Voltar para Seu dia</Link>
      </div>
    </div>
  )
}
