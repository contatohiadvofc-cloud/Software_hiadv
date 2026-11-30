import { ErrorState } from '../design/components/ErrorState'
import { Carregando } from '../design/components/Carregando'
import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { duracaoTela, lerDuracao, minutosDecorridos, somaMinutos, type RegistroHoras } from '../data/horas'
import { dataTela } from '../data/publicacoes'
import { diaSP } from '../data/seuDia'
import { Panel } from '../design/components/Panel'
import { Button } from '../design/components/Button'
import { Field } from '../design/components/Field'
import { CampoData } from '../design/components/CampoData'
import { useToast } from '../design/components/Toast'

const CHAVE_CRONO = 'hiadv-cronometro'
type Crono = { cliente: string; inicio: number }
function lerCrono(): Crono | null {
  try { const v = JSON.parse(localStorage.getItem(CHAVE_CRONO) ?? 'null'); return v && typeof v.inicio === 'number' ? v : null } catch { return null }
}
function gravarCrono(c: Crono | null) {
  try { if (c) localStorage.setItem(CHAVE_CRONO, JSON.stringify(c)); else localStorage.removeItem(CHAVE_CRONO) } catch { /* sem armazenamento: vale só nesta tela */ }
}

/** Horas trabalhadas no cliente: cronômetro ou lançamento manual. O colaborador vê as dele; o Gestor vê todas. */
export function HorasCliente({ clienteId }: { clienteId: string }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const chave = ['horas', perfil?.escritorioId, clienteId]
  const q = useQuery({ queryKey: chave, queryFn: () => api.horasCliente(clienteId), enabled: !!perfil })
  const [crono, setCrono] = useState<Crono | null>(() => { const c = lerCrono(); return c?.cliente === clienteId ? c : null })
  const [agora, setAgora] = useState(Date.now())
  const [duracao, setDuracao] = useState('')
  const [descricao, setDescricao] = useState('')
  const [dia, setDia] = useState(diaSP(new Date()))
  const [erro, setErro] = useState<string | null>(null)
  const [editando, setEditando] = useState<RegistroHoras | null>(null)
  const [removendo, setRemovendo] = useState<string | null>(null)
  useEffect(() => { if (!crono) return; const t = setInterval(() => setAgora(Date.now()), 15000); return () => clearInterval(t) }, [crono])

  const lancar = useMutation({
    mutationFn: async (minutos: number) => {
      // Editar é uma operação só no servidor (hiadv28, hiadv_horas_editar): nada fica pela metade.
      if (editando) await api.editarHoras(editando.id, { descricao, dia, minutos })
      else await api.lancarHoras({ cliente: clienteId, caso: null, descricao, dia, minutos })
    },
    onSuccess: (_r, m) => { toast(editando ? `Registro atualizado para ${duracaoTela(m)}.` : `${duracaoTela(m)} registrados.`); setDuracao(''); setDescricao(''); setErro(null); setEditando(null); qc.invalidateQueries({ queryKey: chave }) },
    onError: (e) => setErro((e as Error).message),
  })
  const remover = useMutation({
    mutationFn: (h: RegistroHoras) => api.removerHoras(h.id),
    onSuccess: (_r, h) => {
      setRemovendo(null); qc.invalidateQueries({ queryKey: chave })
      toast('Registro removido.', 'neutral', { rotulo: 'Desfazer', fazer: () => { void api.lancarHoras({ cliente: clienteId, caso: null, descricao: h.descricao ?? '', dia: h.dia, minutos: h.minutos }).then(() => { qc.invalidateQueries({ queryKey: chave }); toast('Registro restaurado.') }, (e) => toast((e as Error).message)) } })
    },
    onError: (e) => toast((e as Error).message),
  })
  function editar(h: RegistroHoras) { setEditando(h); setDuracao(String(h.minutos)); setDescricao(h.descricao ?? ''); setDia(h.dia); setErro(null) }
  function cancelarEdicao() { setEditando(null); setDuracao(''); setDescricao(''); setDia(diaSP(new Date())); setErro(null) }
  const outro = !crono ? lerCrono() : null
  function iniciar() {
    if (outro && !window.confirm('Já há um cronômetro contando em outro cliente. Começar aqui descarta aquele. Continuar?')) return
    const c = { cliente: clienteId, inicio: Date.now() }; gravarCrono(c); setCrono(c); setAgora(Date.now())
  }
  function parar() {
    const m = minutosDecorridos(crono!.inicio, Date.now())
    gravarCrono(null); setCrono(null); setDuracao(String(m)); setDia(diaSP(new Date()))
    toast(`Cronômetro parado em ${duracaoTela(m)}. Descreva o que foi feito e registre.`)
  }
  function enviar(e: FormEvent) {
    e.preventDefault()
    const m = lerDuracao(duracao)
    if (!m) return setErro('Informe o tempo, por exemplo 45, 1h30 ou 1:15.')
    if (!dia) return setErro('Informe o dia (dd/mm/aaaa).')
    if (dia > diaSP(new Date())) return setErro('O dia não pode ser no futuro.')
    lancar.mutate(m)
  }
  const lista = q.data ?? []
  return (
    <Panel title="Horas trabalhadas" labelId="cli-horas">
      <div className="hv-panel-body catalogo-pilha">
        <div className="catalogo-linha">
          {crono
            ? <><span className="horas-crono" role="timer" aria-live="off">Contando há {duracaoTela(minutosDecorridos(crono.inicio, agora))}</span><Button size="sm" onClick={parar}>Parar</Button></>
            : <Button size="sm" variant="secondary" onClick={iniciar}>Iniciar cronômetro</Button>}
          {lista.length > 0 && <span className="muted">Total: {duracaoTela(somaMinutos(lista))} · hoje: {duracaoTela(somaMinutos(lista.filter((h) => h.dia === diaSP(new Date()))))}</span>}
          {outro && <span className="muted">Há um cronômetro contando em outro cliente.</span>}
        </div>
        <form className="ficha-form" onSubmit={enviar} noValidate>
          <div className="ficha-campos">
            <Field label="Tempo (minutos ou 1h30)" inputMode="text" maxLength={8} placeholder="1h30" value={duracao} onChange={(e) => setDuracao(e.target.value)} />
            <div className="hv-field"><label htmlFor="horas-dia">Dia</label><CampoData id="horas-dia" valor={dia} aoMudar={setDia} /></div>
          </div>
          <Field label="O que foi feito (opcional)" maxLength={300} value={descricao} placeholder="Ex.: Reunião e análise do CNIS" onChange={(e) => setDescricao(e.target.value)} />
          {erro && <p className="hv-error" role="alert">{erro}</p>}
          <div><Button type="submit" size="sm" loading={lancar.isPending}>{editando ? 'Salvar alterações' : 'Registrar horas'}</Button>{editando && <Button type="button" size="sm" variant="ghost" onClick={cancelarEdicao}>Cancelar edição</Button>}</div>
        </form>
      </div>
      {q.isLoading && <Carregando painel texto="Carregando…" />}
      {q.isError && <ErrorState onRetry={() => q.refetch()} />}
      {q.isSuccess && lista.length === 0 && <p className="hv-panel-body muted">Nenhuma hora registrada para este cliente.</p>}
      {lista.length > 0 && (
        <ul className="fin-lista">
          {lista.map((h) => (
            <li key={h.id} className="fin-linha">
              <div className="fin-texto">
                <span className="fin-titulo">{duracaoTela(h.minutos)}{h.descricao ? ` · ${h.descricao}` : ''}</span>
                <span className="fin-sub num">{dataTela(h.dia)}{h.nome ? ` · ${h.nome}` : ''}</span>
              </div>
              {h.minha && (removendo === h.id
                ? <div className="fin-acoes" role="alertdialog" aria-label="Confirmar remoção"><span className="muted">Remover?</span><Button size="sm" variant="ghost" onClick={() => setRemovendo(null)}>Não</Button><Button size="sm" variant="danger" loading={remover.isPending && remover.variables?.id === h.id} onClick={() => remover.mutate(h)}>Remover</Button></div>
                : <div className="fin-acoes"><Button size="sm" variant="ghost" aria-label={`Editar ${duracaoTela(h.minutos)} de ${dataTela(h.dia)}`} onClick={() => editar(h)}>Editar</Button><Button size="sm" variant="ghost" aria-label={`Remover ${duracaoTela(h.minutos)} de ${dataTela(h.dia)}`} onClick={() => setRemovendo(h.id)}>Remover</Button></div>)}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
