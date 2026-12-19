import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { Button } from '../design/components/Button'
import { Field } from '../design/components/Field'
import { useToast } from '../design/components/Toast'
import { validarUsuario } from '../data/mencoes'
import { usePessoasMencao } from '../lib/mencionar'

/** Nome de usuário da pessoa logada: como a equipe chama ela com @ (hiadv55). */
export function MeuUsuario() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const eu = usePessoasMencao().find((p) => p.email.toLowerCase() === (perfil?.email ?? '').toLowerCase())
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => { if (eu) setValor(eu.usuario) }, [eu?.usuario]) // eslint-disable-line react-hooks/exhaustive-deps
  const salvar = useMutation({
    mutationFn: (u: string) => api.meuUsuarioSalvar(u),
    onSuccess: (u) => { toast(`Pronto. A equipe chama você com @${u}.`); setValor(u); qc.invalidateQueries({ queryKey: ['equipe'] }) },
    onError: (e) => setErro((e as Error).message),
  })
  function enviar(e: FormEvent) {
    e.preventDefault()
    const m = validarUsuario(valor)
    setErro(m)
    if (!m) salvar.mutate(valor.trim().replace(/^@/, '').toLowerCase())
  }
  return (
    <form className="hv-panel-body" noValidate onSubmit={enviar}>
      <Field label="Nome de usuário" id="meu-usuario" value={valor} onChange={(e) => setValor(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false}
        hint="Sem acento e sem espaço. Ex.: danielelanhi" error={erro ?? undefined} />
      <Button type="submit" size="sm" disabled={salvar.isPending || !valor || valor.replace(/^@/, '') === eu?.usuario}>{salvar.isPending ? 'Salvando…' : 'Salvar'}</Button>
    </form>
  )
}
