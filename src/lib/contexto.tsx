import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Api, Perfil } from '../data/api'
import { marcarLiberado } from './desbloqueio'
import { estaLiberado, mensagemFora } from '../data/horario'
import { limparRotulos } from '../data/quadro'

/** Login fora do horário de acesso do escritório (hiadv65). A mensagem já diz quando volta. */
export class ForaDoHorario extends Error {}

const ApiCtx = createContext<Api | null>(null)

export function ApiProvider({ api, children }: { api: Api; children: ReactNode }) {
  return <ApiCtx.Provider value={api}>{children}</ApiCtx.Provider>
}

export function useApi(): Api {
  const a = useContext(ApiCtx)
  if (!a) throw new Error('ApiProvider ausente')
  return a
}

type Estado = 'carregando' | 'fora' | 'dentro'
type Sessao = {
  estado: Estado
  perfil: Perfil | null
  aviso: string | null
  entrar(email: string, senha: string): Promise<void>
  criarSenha(email: string, mestra: string, nova: string): Promise<void>
  sair(aviso?: string): Promise<void>
  trocarEscritorio(id: string): Promise<void>
}

const SessaoCtx = createContext<Sessao | null>(null)

export function SessaoProvider({ children }: { children: ReactNode }) {
  const api = useApi()
  const qc = useQueryClient()
  const [estado, setEstado] = useState<Estado>('carregando')
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  // Só limpa a memória quando alguém esteve logado: sem isso, o aviso "sem sessão" do início apagaria
  // consultas públicas em andamento (como a página de acompanhamento do cliente).
  const esteveDentro = useRef(false)

  const carregarPerfil = useCallback(async () => {
    // Antes do perfil: fora do horário o servidor nem reconhece a pessoa no escritório.
    const h = await api.meuHorario().catch(() => null)
    const agora = new Date()
    if (h?.expediente && !estaLiberado(h, agora)) {
      await api.sair().catch(() => {})
      throw new ForaDoHorario(mensagemFora(h.expediente, agora))
    }
    const p = await api.perfil()
    esteveDentro.current = true
    setPerfil(p)
    setEstado('dentro')
  }, [api])

  useEffect(() => {
    let vivo = true
    api.temSessao().then((ok) => {
      if (!vivo) return
      if (ok) carregarPerfil().catch((x) => { if (!vivo) return; if (x instanceof ForaDoHorario) setAviso(x.message); setEstado('fora') })
      else setEstado('fora')
    })
    const parar = api.aoMudarSessao((logado) => {
      if (!logado) { setPerfil(null); setEstado('fora'); if (esteveDentro.current) { esteveDentro.current = false; qc.clear() } }
    })
    return () => { vivo = false; parar() }
  }, [api, carregarPerfil, qc])

  const valor: Sessao = {
    estado, perfil, aviso,
    async entrar(email, senha) {
      setAviso(null)
      await api.entrar(email, senha)
      marcarLiberado() // acabou de digitar a senha: não pede o desbloqueio de novo nesta abertura
      try { await carregarPerfil() } catch (x) { if (x instanceof ForaDoHorario) setAviso(x.message); throw x }
    },
    async criarSenha(email, mestra, nova) {
      setAviso(null)
      await api.criarSenhaPessoal(email, mestra, nova)
      marcarLiberado()
      await carregarPerfil()
    },
    async sair(msg) {
      await api.sair()
      qc.clear(); limparRotulos()
      try { localStorage.removeItem('hiadv-cache'); localStorage.removeItem('hiadv-buscas-recentes'); localStorage.removeItem('hiadv-abertos-recentes') } catch { /* sem armazenamento */ }
      setPerfil(null)
      setEstado('fora')
      setAviso(msg ?? null)
    },
    async trocarEscritorio(id) {
      await api.trocarEscritorio(id)
      // Nada do escritório anterior pode sobrar na memória.
      qc.clear(); limparRotulos()
      try { localStorage.removeItem('hiadv-cache'); localStorage.removeItem('hiadv-buscas-recentes'); localStorage.removeItem('hiadv-abertos-recentes') } catch { /* sem armazenamento */ }
      await carregarPerfil()
    },
  }
  return <SessaoCtx.Provider value={valor}>{children}</SessaoCtx.Provider>
}

export function useSessao(): Sessao {
  const s = useContext(SessaoCtx)
  if (!s) throw new Error('SessaoProvider ausente')
  return s
}
