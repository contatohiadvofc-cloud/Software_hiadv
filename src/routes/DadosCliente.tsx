import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { CAMPOS_QUALIFICACAO, qualificacao, type DadosCliente as Dados } from '../data/modelos'
import { Panel } from '../design/components/Panel'
import { Button } from '../design/components/Button'
import { Dialog } from '../design/components/Dialog'
import { ErrorState } from '../design/components/ErrorState'
import { Carregando } from '../design/components/Carregando'
import { useToast } from '../design/components/Toast'
import { focarAoMontar } from '../lib/foco'

const ESTADOS_CIVIS = ['Casado(a)', 'Solteiro(a)', 'Viúvo(a)', 'Convivente', 'Separado(a)', 'Divorciado(a)']
const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO']
type Campo = (typeof CAMPOS_QUALIFICACAO)[number]

const dataTela = (v: string) => (/^\d{4}-\d{2}-\d{2}/.test(v) ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : v)

/** Dados de qualificação usados nos documentos (procuração, contrato, declarações). Cada linha abre a sua própria edição. */
export function DadosCliente({ clienteId }: { clienteId: string }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const q = useQuery({ queryKey: ['documento-dados', perfil?.escritorioId, clienteId, ''], queryFn: () => api.documentoDados(clienteId, null), enabled: !!perfil })
  const [f, setF] = useState<Record<string, string>>({})
  const [campo, setCampo] = useState<Campo | null>(null)
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => {
    if (!q.data) return
    const c = q.data.cliente as Record<string, unknown>
    setF(Object.fromEntries(CAMPOS_QUALIFICACAO.map((x) => [x.chave, String(c[x.chave] ?? '')])))
  }, [q.data])
  const salvar = useMutation({
    mutationFn: (x: { chave: string; v: string }) => api.salvarDadosCliente(clienteId, { [x.chave]: x.v.trim() } as Partial<Dados>),
    onSuccess: () => { toast('Dado salvo.'); setCampo(null); qc.invalidateQueries({ queryKey: ['documento-dados'] }) },
    onError: (e) => setErro((e as Error).message),
  })
  function abrir(c: Campo) { setCampo(c); setValor(f[c.chave] ?? ''); setErro(null) }
  function enviar(e: FormEvent) { e.preventDefault(); if (campo) { setErro(null); salvar.mutate({ chave: campo.chave, v: valor }) } }
  const faltam = CAMPOS_QUALIFICACAO.filter((x) => !f[x.chave]?.trim()).length
  const id = campo ? `dc-${campo.chave}` : ''
  return (
    <Panel title="Dados para documentos" labelId="cli-dados">
      <div className="hv-panel-body">
        {q.isLoading && <Carregando texto="Carregando…" />}
        {q.isError && <ErrorState onRetry={() => q.refetch()} />}
        {q.data && (
          <>
            <ul className="dc-linhas">
              {CAMPOS_QUALIFICACAO.map((c) => {
                const v = f[c.chave]?.trim() ?? ''
                return (
                  <li key={c.chave}>
                    <button type="button" className="dc-linha" title="Editar" onClick={() => abrir(c)}>
                      <small>{c.rotulo}</small>
                      <span data-vazio={!v || undefined}>{v ? dataTela(v) : 'Não informado'}</span>
                      <i aria-hidden="true">›</i>
                    </button>
                  </li>
                )
              })}
            </ul>
            {faltam > 0 && <p className="hv-hint">{faltam} {faltam === 1 ? 'dado em branco' : 'dados em branco'}. Os documentos marcam o que faltar.</p>}
            <details className="dc-previa"><summary>Como sai nos documentos</summary><p className="dados-qualificacao">{qualificacao(q.data.cliente)}</p></details>
          </>
        )}
      </div>
      <Dialog open={!!campo} onOpenChange={(v) => { if (!v) { setCampo(null); setErro(null) } }} title={campo ? `Editar ${campo.rotulo}` : 'Editar'}>
        {campo && (
          <form className="hv-dialog-body ficha-form" noValidate onSubmit={enviar}>
            <div className="hv-field">
              <label htmlFor={id}>{campo.rotulo}</label>
              {campo.chave === 'estado_civil' ? (
                <select id={id} className="hv-input" ref={focarAoMontar} value={valor} onChange={(e) => setValor(e.target.value)}>
                  <option value="">Não informado</option>
                  {valor && !ESTADOS_CIVIS.includes(valor) && <option value={valor}>{valor}</option>}
                  {ESTADOS_CIVIS.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              ) : campo.chave === 'uf' ? (
                <select id={id} className="hv-input" ref={focarAoMontar} value={valor} onChange={(e) => setValor(e.target.value)}>
                  <option value="">Não informado</option>
                  {UFS.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
              ) : (
                <input id={id} className="hv-input" ref={focarAoMontar} type={campo.chave === 'nascimento' ? 'date' : 'text'} maxLength={campo.chave === 'cep' ? 9 : 160}
                  inputMode={campo.chave === 'cep' ? 'numeric' : undefined} placeholder={campo.dica} value={valor} onChange={(e) => setValor(e.target.value)} />
              )}
            </div>
            {erro && <p className="hv-error" role="alert">{erro}</p>}
            <div className="catalogo-linha"><Button type="submit" loading={salvar.isPending}>Salvar</Button><Button variant="ghost" onClick={() => setCampo(null)}>Cancelar</Button></div>
          </form>
        )}
      </Dialog>
    </Panel>
  )
}
