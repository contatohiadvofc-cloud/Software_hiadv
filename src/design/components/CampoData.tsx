import { useEffect, useState, forwardRef } from 'react'
import { dataBR, lerDataBR, mascaraData } from '../../data/datas'

type Props = {
  id: string
  /** AAAA-MM-DD ou '' */
  valor: string
  aoMudar: (iso: string) => void
  invalido?: boolean
  descritoPor?: string
  obrigatorio?: boolean
}

/**
 * Data sempre em dd/mm/aaaa, qualquer que seja o idioma do aparelho (o <input type="date"> segue o navegador
 * e sai "mm/dd/yyyy" num Chrome em inglês). Teclado numérico no celular. Data impossível marca o campo.
 */
export const CampoData = forwardRef<HTMLInputElement, Props>(function CampoData({ id, valor, aoMudar, invalido, descritoPor, obrigatorio }, ref) {
  const [texto, setTexto] = useState(dataBR(valor))
  const [ruim, setRuim] = useState(false)
  useEffect(() => { if ((lerDataBR(texto) ?? '') !== valor) { setTexto(dataBR(valor)); setRuim(false) } }, [valor]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <input ref={ref} id={id} className="hv-input" inputMode="numeric" autoComplete="off" placeholder="dd/mm/aaaa" maxLength={10} lang="pt-BR"
      value={texto} aria-invalid={invalido || ruim || undefined} aria-describedby={descritoPor} required={obrigatorio}
      onChange={(e) => {
        const t = mascaraData(e.target.value)
        setTexto(t)
        const iso = lerDataBR(t)
        setRuim(t.length === 10 && !iso)
        if (iso) aoMudar(iso)
        else if (!t) aoMudar('')
      }}
      onBlur={() => setRuim(texto.length > 0 && !lerDataBR(texto))} />
  )
})
