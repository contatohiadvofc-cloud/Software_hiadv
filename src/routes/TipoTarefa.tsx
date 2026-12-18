import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import './linhaDoTempo.css'
import { useApi, useSessao } from '../lib/contexto'
import { Button } from '../design/components/Button'
import { useToast } from '../design/components/Toast'
import { validarTipoTarefa, type EdicaoTipoTarefa, type TipoTarefa } from '../data/tarefas'

/** Tipos de tarefa do escritório (hiadv51). null = função ainda não ativada no servidor. */
export function useTiposTarefa() {
  const api = useApi()
  const { perfil } = useSessao()
  return useQuery({ queryKey: ['tarefa-tipos', perfil?.escritorioId], queryFn: () => api.tarefaTipos(), enabled: !!perfil, staleTime: 5 * 60_000 })
}

/**
 * "Tipo de tarefa": o primeiro campo da tarefa. Escolher o tipo preenche título, prazo sugerido,
 * responsável e o texto modelo (quem decide é aplicarTipo). Sem a função no servidor, não aparece.
 */
export function CampoTipoTarefa({ id, valor, aoEscolher, desabilitado }: { id: string; valor: string | null; aoEscolher: (t: TipoTarefa | null) => void; desabilitado?: boolean }) {
  const q = useTiposTarefa()
  const tipos = q.data
  if (!tipos?.length) return null
  const ativos = tipos.filter((t) => t.ativo || t.id === valor)
  return (
    <div className="hv-field">
      <label htmlFor={id}>Tipo de tarefa</label>
      <select id={id} className="hv-input" value={valor ?? ''} disabled={desabilitado} onChange={(e) => aoEscolher(tipos.find((t) => t.id === e.target.value) ?? null)}>
        <option value="">Sem tipo (escrever à mão)</option>
        {ativos.map((t) => <option key={t.id} value={t.id}>{t.nome}{t.ativo ? '' : ' (desativado)'}</option>)}
      </select>
    </div>
  )
}

const VAZIO: EdicaoTipoTarefa = { nome: '', prazoDias: '', responsavel: '', modelo: '', processual: false }

/** Configurações › Tipos de tarefa: a lista padronizada do escritório. Desativar tira da escolha sem mexer nas tarefas antigas. */
export function TiposDeTarefa() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const q = useTiposTarefa()
  const equipe = useQuery({ queryKey: ['equipe', perfil?.escritorioId], queryFn: () => api.equipe(), enabled: !!perfil, staleTime: 10 * 60_000 })
  const [edicao, setEdicao] = useState<EdicaoTipoTarefa | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const salvar = useMutation({
    mutationFn: (t: EdicaoTipoTarefa) => api.salvarTarefaTipo(t),
    onSuccess: (_x, t) => { qc.invalidateQueries({ queryKey: ['tarefa-tipos'] }); toast(t.id ? 'Tipo salvo.' : 'Tipo criado.'); setEdicao(null) },
    onError: (e) => setErro((e as Error).message),
  })
  const alternar = useMutation({
    mutationFn: (t: TipoTarefa) => api.salvarTarefaTipo({ id: t.id, nome: t.nome, prazoDias: t.prazoDias == null ? '' : String(t.prazoDias), responsavel: t.responsavel ?? '', modelo: t.modelo ?? '', processual: t.processual, ativo: !t.ativo }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tarefa-tipos'] }),
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const tipos = q.data
  const pessoas = equipe.data ?? []

  if (q.isLoading) return <div className="hv-panel-body"><p className="muted" role="status">Carregando os tipos…</p></div>
  if (tipos === null) return <div className="hv-panel-body"><p className="muted">Os tipos de tarefa aparecem aqui assim que a atualização do servidor for ativada.</p></div>

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (!edicao) return
    const v = validarTipoTarefa(edicao, tipos ?? [])
    if (v) return setErro(v)
    salvar.mutate(edicao)
  }
  const editar = (t: TipoTarefa | null) => { setErro(null); setEdicao(t ? { id: t.id, nome: t.nome, prazoDias: t.prazoDias == null ? '' : String(t.prazoDias), responsavel: t.responsavel ?? '', modelo: t.modelo ?? '', processual: t.processual, ativo: t.ativo } : { ...VAZIO }) }

  return (
    <div className="hv-panel-body tipos-tarefa">
      <p className="muted">Escolher o tipo na tarefa já preenche o título (“Conferir · Cliente”), o prazo sugerido, o responsável e o texto modelo. Os detalhes e as anotações ficam embaixo.</p>
      <ul className="tipos-lista">
        {(tipos ?? []).map((t) => (
          <li key={t.id} data-inativo={!t.ativo || undefined}>
            <span className="tipos-nome">{t.nome}{!t.ativo && <span className="muted"> (desativado)</span>}</span>
            <span className="muted">{t.processual ? 'Prazo processual' : t.prazoDias == null ? 'Sem prazo sugerido' : t.prazoDias === 0 ? 'Para hoje' : `Em ${t.prazoDias} ${t.prazoDias === 1 ? 'dia' : 'dias'}`}{t.responsavel ? ` · ${pessoas.find((p) => p.email === t.responsavel)?.nome ?? t.responsavel}` : ''}</span>
            <span className="tipos-acoes">
              <Button size="sm" variant="ghost" onClick={() => editar(t)} aria-label={`Editar ${t.nome}`}>Editar</Button>
              <Button size="sm" variant="ghost" disabled={alternar.isPending} onClick={() => alternar.mutate(t)}>{t.ativo ? 'Desativar' : 'Reativar'}</Button>
            </span>
          </li>
        ))}
      </ul>
      {edicao ? (
        <form className="catalogo-pilha tipos-form" onSubmit={enviar} noValidate>
          <div className="ficha-campos">
            <div className="hv-field">
              <label htmlFor="tt-nome">Nome do tipo</label>
              <input id="tt-nome" className="hv-input" maxLength={60} value={edicao.nome} onChange={(e) => { setEdicao({ ...edicao, nome: e.target.value }); setErro(null) }} />
            </div>
            <div className="hv-field">
              <label htmlFor="tt-dias">Prazo sugerido (dias)</label>
              <input id="tt-dias" className="hv-input" inputMode="numeric" maxLength={3} placeholder="Sem prazo" disabled={edicao.processual} value={edicao.processual ? '' : edicao.prazoDias} onChange={(e) => { setEdicao({ ...edicao, prazoDias: e.target.value.replace(/\D/g, '') }); setErro(null) }} />
            </div>
          </div>
          <label className="tipos-check"><input type="checkbox" checked={edicao.processual} onChange={(e) => setEdicao({ ...edicao, processual: e.target.checked, prazoDias: e.target.checked ? '' : edicao.prazoDias })} /> Prazo processual (a data vem da intimação ou da calculadora de prazos)</label>
          <div className="hv-field">
            <label htmlFor="tt-resp">Responsável padrão</label>
            <select id="tt-resp" className="hv-input" value={edicao.responsavel} onChange={(e) => setEdicao({ ...edicao, responsavel: e.target.value })}>
              <option value="">Quem cria a tarefa escolhe</option>
              {pessoas.map((p) => <option key={p.email} value={p.email}>{p.nome}</option>)}
            </select>
          </div>
          <div className="hv-field">
            <label htmlFor="tt-modelo">Texto modelo (vai para “Detalhe e anotações”)</label>
            <textarea id="tt-modelo" className="hv-input textarea" rows={3} maxLength={2000} value={edicao.modelo} onChange={(e) => setEdicao({ ...edicao, modelo: e.target.value })} />
          </div>
          {erro && <p className="hv-error" role="alert">{erro}</p>}
          <div className="catalogo-linha">
            <Button type="submit" disabled={salvar.isPending}>{salvar.isPending ? 'Salvando…' : edicao.id ? 'Salvar tipo' : 'Criar tipo'}</Button>
            <Button variant="ghost" onClick={() => setEdicao(null)}>Cancelar</Button>
          </div>
        </form>
      ) : <Button variant="secondary" onClick={() => editar(null)}>Novo tipo de tarefa</Button>}
    </div>
  )
}
