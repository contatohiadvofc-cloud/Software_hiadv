import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { Button } from '../design/components/Button'
import { useToast } from '../design/components/Toast'
import { CARTAO_MAX, itensDoCartao, opcoesDoCartao, ordenarItens } from '../data/quadro'

/**
 * Configurações › Etapas do quadro › O que aparece no cartão (hiadv87).
 * O Gestor escolhe, por área, até 7 informações. O nome do cliente aparece sempre. Honorários não entram.
 */
export function CartaoDoQuadro({ area }: { area: string }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const q = useQuery({ queryKey: ['cartao-opcoes', perfil?.escritorioId, area], queryFn: () => api.cartaoOpcoes(area) })
  const [marcados, setMarcados] = useState<string[] | null>(null)
  useEffect(() => { setMarcados(null) }, [area])
  const salvar = useMutation({
    mutationFn: (itens: string[] | null) => api.cartaoSalvar(area, itens),
    onSuccess: (_d, itens) => {
      qc.invalidateQueries({ queryKey: ['cartao-opcoes'] }); qc.invalidateQueries({ queryKey: ['quadro'] })
      setMarcados(null); toast(itens ? 'Cartão salvo.' : 'Cartão de volta ao padrão.')
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  if (q.isLoading) return null
  if (q.data === null) return <p className="hv-hint">A escolha do que aparece no cartão ainda não foi ativada no servidor.</p>
  if (!q.data) return null
  const campos = q.data.campos
  const opcoes = opcoesDoCartao(area, campos)
  const salvos = itensDoCartao(area, q.data.salvos, campos)
  const atuais = marcados ?? salvos
  const cheio = atuais.length >= CARTAO_MAX
  const mudou = marcados !== null && ordenarItens(area, campos, marcados).join('|') !== salvos.join('|')
  const alternar = (k: string) => setMarcados(atuais.includes(k) ? atuais.filter((x) => x !== k) : [...atuais, k])

  return (
    <fieldset className="cartao-escolha" aria-describedby="cartao-escolha-dica">
      <legend>O que aparece no cartão</legend>
      <p id="cartao-escolha-dica" className="hv-hint">O nome do cliente aparece sempre. Escolha até {CARTAO_MAX}. <span className="num">{atuais.length} de {CARTAO_MAX}</span></p>
      <div className="cartao-escolha-lista">
        {opcoes.map((o) => {
          const sim = atuais.includes(o.chave)
          return (
            <label key={o.chave} className="tipos-check">
              <input type="checkbox" checked={sim} disabled={!sim && cheio} onChange={() => alternar(o.chave)} /> {o.rotulo}
            </label>
          )
        })}
      </div>
      <div className="catalogo-linha">
        <Button disabled={!mudou || salvar.isPending} onClick={() => salvar.mutate(ordenarItens(area, campos, atuais))}>{salvar.isPending ? 'Salvando…' : 'Salvar cartão'}</Button>
        {q.data.salvos && <Button variant="ghost" disabled={salvar.isPending} onClick={() => salvar.mutate(null)}>Voltar ao padrão</Button>}
      </div>
    </fieldset>
  )
}
