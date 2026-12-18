import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { useToast } from '../design/components/Toast'
import { AVISO_ANTES_MIN, estaLiberado, fimDoExpediente, mensagemAviso, mensagemFora } from '../data/horario'

/**
 * Horário de acesso (hiadv65): avisa 10 minutos antes do fim e desconecta quando o horário acaba.
 * O servidor já não entrega dados fora do horário; aqui só deixamos isso claro para a pessoa.
 */
export function VigiaHorario() {
  const api = useApi()
  const sessao = useSessao()
  const toast = useToast()
  const avisado = useRef<number | null>(null)
  const q = useQuery({
    queryKey: ['meu-horario', sessao.perfil?.escritorioId, sessao.perfil?.email],
    queryFn: () => api.meuHorario(),
    enabled: sessao.estado === 'dentro', staleTime: 60_000, refetchInterval: 5 * 60_000, retry: false,
  })
  const h = q.data ?? null

  useEffect(() => {
    if (!h || !h.sujeito || !h.expediente?.ligado) return
    const e = h.expediente
    const conferir = () => {
      const agora = new Date()
      if (!estaLiberado(h, agora)) { void sessao.sair(mensagemFora(e, agora)); return }
      const fim = fimDoExpediente(e, agora)
      if (fim && fim.getTime() - agora.getTime() <= AVISO_ANTES_MIN * 60_000 && avisado.current !== fim.getTime()) {
        avisado.current = fim.getTime()
        toast(mensagemAviso(fim, e.fuso), 'danger')
      }
    }
    conferir()
    const t = setInterval(conferir, 30_000)
    return () => clearInterval(t)
  }, [h, sessao, toast])

  return null
}
