import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useApi } from '../lib/contexto'
import { Button } from '../design/components/Button'
import { useToast } from '../design/components/Toast'
import { nomeDe, type Pessoa, type Tarefa } from '../data/tarefas'

const CHAVES = ['tarefas', 'seu-dia', 'atencao', 'cliente']

/** "Quando" da conferência no fuso de Brasília: 29/11 às 10:20. */
export function quandoConferido(iso: string): string {
  const d = new Date(iso)
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { ...o, timeZone: 'America/Sao_Paulo' }).format(d)
  return `${f({ day: '2-digit', month: '2-digit' })} às ${f({ hour: '2-digit', minute: '2-digit' })}`
}

/** Conferência do prazo fatal (segunda pessoa confere a data). Só aparece em prazo fatal. */
export function ConferenciaPrazo({ tarefa, equipe }: { tarefa: Tarefa; equipe: Pessoa[] }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const m = useMutation({
    mutationFn: (desfazer: boolean) => api.conferirPrazo(tarefa.id, desfazer),
    onSettled: () => { for (const k of CHAVES) qc.invalidateQueries({ queryKey: [k] }) },
    onError: (e) => toast(`Não foi possível registrar: ${(e as Error).message}`, 'danger'),
  })
  if (!tarefa.fatal) return null
  const conferido = !!tarefa.conferidoPor
  return (
    <p className="prazo-conferencia" data-conferido={conferido || undefined}>
      <span role="status">{conferido
        ? <>Prazo conferido por <b>{nomeDe(tarefa.conferidoPor ?? null, equipe)}</b>{tarefa.conferidoEm && <> em <span className="num">{quandoConferido(tarefa.conferidoEm)}</span></>}.</>
        : 'Prazo ainda não conferido.'}</span>
      {conferido
        ? <Button size="sm" variant="ghost" loading={m.isPending} onClick={() => m.mutate(true)}>Desfazer conferência</Button>
        : <Button size="sm" variant="secondary" loading={m.isPending}
            onClick={() => m.mutate(false, { onSuccess: () => toast('Prazo conferido.', 'neutral', { rotulo: 'Desfazer', fazer: () => m.mutate(true) }) })}>Marcar como conferido</Button>}
    </p>
  )
}
