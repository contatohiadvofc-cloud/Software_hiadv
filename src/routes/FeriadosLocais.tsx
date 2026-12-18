import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { dataTela } from '../data/publicacoes'
import { Button } from '../design/components/Button'
import { useToast } from '../design/components/Toast'
import { CampoData } from '../design/components/CampoData'

/** Feriados da comarca: estaduais, municipais e suspensões do fórum que entram na contagem de prazo do escritório. */
export function FeriadosLocais() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const gestor = perfil?.papel === 'master' || !!perfil?.code
  const q = useQuery({ queryKey: ['feriados-locais', perfil?.escritorioId], queryFn: () => api.feriadosLocais(), enabled: !!perfil })
  const [dia, setDia] = useState('')
  const [nome, setNome] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const atualizar = () => { qc.invalidateQueries({ queryKey: ['feriados-locais'] }) }
  const salvar = useMutation({
    mutationFn: () => api.salvarFeriadoLocal(dia, nome.trim()),
    onSuccess: () => { toast('Feriado salvo. Os próximos prazos já pulam esse dia.'); setDia(''); setNome(''); atualizar() },
    onError: (e) => setErro((e as Error).message),
  })
  const remover = useMutation({ mutationFn: (id: string) => api.removerFeriadoLocal(id), onSuccess: () => { toast('Feriado removido.'); atualizar() }, onError: (e) => toast((e as Error).message) })
  function enviar(e: FormEvent) {
    e.preventDefault(); setErro(null)
    if (!dia) return setErro('Escolha a data.')
    if (nome.trim().length < 2) return setErro('Dê um nome ao feriado (ex.: Aniversário de Capinzal).')
    salvar.mutate()
  }
  const lista = q.data ?? []
  return (
    <div className="hv-panel-body fl">
      {lista.length === 0 && !q.isLoading && <p className="muted">Nenhum feriado da comarca cadastrado. Os prazos contam só os feriados nacionais e o recesso.</p>}
      {lista.length > 0 && (
        <ul className="fl-lista">
          {lista.map((f) => (
            <li key={f.id}><span className="num">{dataTela(f.dia)}</span><span>{f.nome}</span>
              {gestor && <Button size="sm" variant="ghost" aria-label={`Remover ${f.nome}`} disabled={remover.isPending} onClick={() => remover.mutate(f.id)}>Remover</Button>}
            </li>
          ))}
        </ul>
      )}
      {gestor ? (
        <form className="fl-form" onSubmit={enviar} noValidate>
          <div className="fl-campo"><label htmlFor="fl-dia">Data</label><CampoData id="fl-dia" valor={dia} aoMudar={(v) => { setDia(v); setErro(null) }} /></div>
          <label>Nome<input className="hv-input" maxLength={120} placeholder="Aniversário da cidade, Corpus Christi no fórum…" value={nome} onChange={(e) => { setNome(e.target.value); setErro(null) }} /></label>
          <Button type="submit" disabled={salvar.isPending}>Adicionar feriado</Button>
          {erro && <p className="hv-error" role="alert">{erro}</p>}
        </form>
      ) : <p className="muted">Só o Gestor cadastra os feriados da comarca.</p>}
    </div>
  )
}
