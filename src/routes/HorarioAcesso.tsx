import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi } from '../lib/contexto'
import { Button } from '../design/components/Button'
import { useToast } from '../design/components/Toast'
import { DIAS, EXPEDIENTE_PADRAO, resumoExpediente, validarExpediente, type DiaSemana, type Expediente } from '../data/horario'

/** Quem pode entrar fora do horário (para o selo da lista e a chave da ficha). */
export function useHorarioEscritorio(escritorioId?: string, ativo = true) {
  const api = useApi()
  return useQuery({ queryKey: ['horario-escritorio', escritorioId ?? null], queryFn: () => api.expedienteVer(escritorioId), enabled: ativo, retry: false })
}

/**
 * Horário de acesso (hiadv65), em Configurações › Equipe e acessos. ADM e fundadores ficam sempre livres;
 * a equipe e os parceiros só entram nos dias e horas marcados, salvo a exceção de cada pessoa.
 */
export function HorarioAcesso({ escritorioId }: { escritorioId?: string }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const q = useHorarioEscritorio(escritorioId)
  const [e, setE] = useState<Expediente>(EXPEDIENTE_PADRAO)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => { if (q.data) setE(q.data.expediente) }, [q.data])
  const salvar = useMutation({
    mutationFn: (x: Expediente) => api.expedienteSalvar(x, escritorioId),
    onSuccess: (_r, x) => {
      qc.invalidateQueries({ queryKey: ['horario-escritorio'] }); qc.invalidateQueries({ queryKey: ['meu-horario'] })
      toast(x.ligado ? `Horário de acesso salvo: ${resumoExpediente(x)}.` : 'Horário de acesso desligado. A equipe entra a qualquer hora.')
    },
    onError: (x) => setErro(x instanceof Error ? x.message : 'Não foi possível salvar.'),
  })
  if (q.isError) return null // servidor ainda sem o SQL hiadv65
  const mudar = (p: Partial<Expediente>) => { setErro(null); setE({ ...e, ...p }) }
  const alternarDia = (d: DiaSemana, v: boolean) => mudar({ dias: v ? [...e.dias, d].sort() as DiaSemana[] : e.dias.filter((x) => x !== d) })
  function enviar(ev: FormEvent) {
    ev.preventDefault()
    const problema = validarExpediente(e)
    if (problema) { setErro(problema); return }
    salvar.mutate(e)
  }
  const virada = e.fim <= e.inicio
  return (
    <form className="ac-horario" onSubmit={enviar} aria-label="Horário de acesso">
      <div className="ac-horario-topo">
        <div>
          <strong>Horário de acesso</strong>
          <small className="muted">{q.data ? resumoExpediente(q.data.expediente) : 'Carregando…'}</small>
        </div>
        <label className="ac-chave">
          <input type="checkbox" role="switch" checked={e.ligado} onChange={(x) => mudar({ ligado: x.target.checked })} aria-label="Ligar o horário de acesso" />
          <span>{e.ligado ? 'Ligado' : 'Desligado'}</span>
        </label>
      </div>
      <fieldset className="ac-horario-campos" disabled={!e.ligado}>
        <legend className="sr-only">Dias e horas</legend>
        <div className="ac-dias" role="group" aria-label="Dias da semana">
          {DIAS.map((d) => (
            <label key={d.id} className="ac-dia" data-marcado={e.dias.includes(d.id) || undefined}>
              <input type="checkbox" checked={e.dias.includes(d.id)} onChange={(x) => alternarDia(d.id, x.target.checked)} aria-label={d.nome} />
              <span>{d.curto}</span>
            </label>
          ))}
        </div>
        <div className="ac-horas">
          <label className="ac-campo"><span>Das</span><input className="hv-input num" type="time" step={300} value={e.inicio} onChange={(x) => mudar({ inicio: x.target.value })} /></label>
          <label className="ac-campo"><span>Às</span><input className="hv-input num" type="time" step={300} value={e.fim} onChange={(x) => mudar({ fim: x.target.value })} /></label>
        </div>
        <small className="muted">{virada ? 'Turno da noite: termina no dia seguinte. ' : ''}Hora de Brasília. ADM e fundadores entram sempre; para liberar alguém da equipe, use "Editar acesso".</small>
      </fieldset>
      {erro && <p className="ac-erro" role="alert">{erro}</p>}
      <div className="ac-botoes"><Button type="submit" size="sm" loading={salvar.isPending}>Salvar horário</Button></div>
    </form>
  )
}
