import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useApi } from '../lib/contexto'
import { estaSilenciada, OPCOES_SILENCIO, ordenarConversas, silencioTela, type Conversa, type Silencio } from '../data/conversas'
import { useToast } from '../design/components/Toast'
import './conversas.css'

type Prefs = { fixada?: boolean; silenciar?: Silencio }

/** Fixar e silenciar: preferência só de quem está logado. Atualiza a lista na hora e desfaz se o servidor recusar. */
export function PreferenciasConversa({ conversa }: { conversa: Conversa }) {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const silenciada = estaSilenciada(conversa.silenciadaAte)
  const mut = useMutation({
    mutationFn: (p: Prefs) => api.chatPreferencia(conversa.id, p),
    onMutate: async (p) => {
      await qc.cancelQueries({ queryKey: ['chat-lista'] })
      const antes = qc.getQueriesData<Conversa[]>({ queryKey: ['chat-lista'] })
      qc.setQueriesData<Conversa[]>({ queryKey: ['chat-lista'] }, (l) => l && ordenarConversas(l.map((c) => c.id !== conversa.id ? c : {
        ...c,
        fixadaEm: p.fixada === undefined ? c.fixadaEm : p.fixada ? (c.fixadaEm ?? new Date().toISOString()) : null,
        silenciadaAte: p.silenciar === undefined ? c.silenciadaAte : p.silenciar === 'nao' ? null : p.silenciar === 'sempre' ? 'sempre' : new Date(Date.now() + (p.silenciar === '8h' ? 8 * 36e5 : 7 * 864e5)).toISOString(),
      })))
      return { antes }
    },
    onError: (e, _p, ctx) => { ctx?.antes.forEach(([k, d]) => qc.setQueryData(k, d)); toast((e as Error).message, 'danger') },
    onSettled: () => qc.invalidateQueries({ queryKey: ['chat-lista'] }),
  })
  return (
    <section className="gp-sec" aria-labelledby={`pref-${conversa.id}`}>
      <h4 id={`pref-${conversa.id}`}>Minhas preferências</h4>
      <label className="gp-regra"><span><b>Fixar no topo</b><small>{conversa.fixadaEm ? 'Aparece primeiro na sua lista' : 'Só para você'}</small></span>
        <input type="checkbox" role="switch" aria-label="Fixar conversa no topo da lista" checked={!!conversa.fixadaEm} onChange={(e) => mut.mutate({ fixada: e.target.checked })} /></label>
      <div className="gp-regra gp-silencio" role="group" aria-label="Silenciar notificações">
        <span><b>Silenciar notificações</b><small>{silencioTela(conversa.silenciadaAte)}</small></span>
        <div className="cv-seg">
          {OPCOES_SILENCIO.map((o) => (
            <button key={o.valor} type="button" onClick={() => mut.mutate({ silenciar: o.valor })}>{o.rotulo}</button>
          ))}
          {silenciada && <button type="button" onClick={() => mut.mutate({ silenciar: 'nao' })}>Ligar</button>}
        </div>
      </div>
    </section>
  )
}
