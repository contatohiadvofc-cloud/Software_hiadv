/** Marca do HiAdv ("Hi ligado", 12/2026): o h e o i num traço só, com o pingo em Azul Claro, no quadrado Azul Real,
 *  e "hiadv" ao lado em Inter. O desenho é o mesmo dos ícones (scripts/marca.mjs). O tamanho vem de --marca-h (altura do quadrado). */
export function Marca({ compacta = false, tamanho }: { compacta?: boolean; tamanho?: number }) {
  return (
    <span className="marca" role="img" aria-label="HiAdv" style={tamanho ? ({ '--marca-h': `${tamanho}px` } as React.CSSProperties) : undefined}>
      <svg className="marca-simbolo" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <rect className="marca-fundo" width="100" height="100" rx="24" />
        <path className="marca-traco" d="M37.25 29V71M37.25 48.5H56.75Q62.75 48.5 62.75 54.5V71" />
        <circle className="marca-pingo" cx="62.75" cy="32" r="6" />
      </svg>
      {!compacta && <span className="marca-nome" aria-hidden="true">hiadv</span>}
    </span>
  )
}
