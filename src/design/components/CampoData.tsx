import { useEffect, useRef, useState, forwardRef, type KeyboardEvent } from 'react'
import { dataBR, lerDataBR, mascaraData, semanasDoMes, somarDias } from '../../data/datas'
import { diaSP } from '../../data/seuDia'

type Props = {
  id: string
  /** AAAA-MM-DD ou '' */
  valor: string
  aoMudar: (iso: string) => void
  invalido?: boolean
  descritoPor?: string
  obrigatorio?: boolean
  /** AAAA-MM-DD: dias depois/antes ficam desligados no calendário. */
  max?: string
  min?: string
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

/**
 * Data sempre em dd/mm/aaaa, qualquer que seja o idioma do aparelho (o <input type="date"> segue o navegador
 * e sai "mm/dd/yyyy" num Chrome em inglês). Um clique abre o calendário; digitar continua valendo.
 * No celular o toque abre só o calendário, sem teclado. Data impossível marca o campo.
 */
export const CampoData = forwardRef<HTMLInputElement, Props>(function CampoData({ id, valor, aoMudar, invalido, descritoPor, obrigatorio, max, min }, ref) {
  const [texto, setTexto] = useState(dataBR(valor))
  const [ruim, setRuim] = useState(false)
  const [aberto, setAberto] = useState(false)
  const [toque, setToque] = useState(false)
  const [lado, setLado] = useState<{ cima: boolean; direita: boolean }>({ cima: false, direita: false })
  const caixa = useRef<HTMLSpanElement>(null)
  const campo = useRef<HTMLInputElement | null>(null)
  useEffect(() => { if ((lerDataBR(texto) ?? '') !== valor) { setTexto(dataBR(valor)); setRuim(false) } }, [valor]) // eslint-disable-line react-hooks/exhaustive-deps

  // Fecha ao clicar fora.
  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false) }
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { setAberto(false); campo.current?.focus() } }
    document.addEventListener('pointerdown', fora)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', esc) }
  }, [aberto])

  function abrir() {
    const r = caixa.current?.getBoundingClientRect()
    if (r) setLado({ cima: window.innerHeight - r.bottom < 380 && r.top > 380, direita: r.left + 320 > window.innerWidth - 8 })
    setAberto(true)
  }
  function escolher(iso: string) {
    setTexto(dataBR(iso)); setRuim(false); aoMudar(iso); setAberto(false)
    if (!toque) campo.current?.focus()
  }

  return (
    <span className="hv-data" ref={caixa}>
      <span className="hv-data-linha">
        <input ref={(el) => { campo.current = el; if (typeof ref === 'function') ref(el); else if (ref) ref.current = el }}
          id={id} className="hv-input" inputMode={toque ? 'none' : 'numeric'} autoComplete="off" placeholder="dd/mm/aaaa" maxLength={10} lang="pt-BR"
          value={texto} aria-invalid={invalido || ruim || undefined} aria-describedby={descritoPor} required={obrigatorio}
          onPointerDown={(e) => setToque(e.pointerType !== 'mouse')}
          onClick={abrir}
          onChange={(e) => {
            const t = mascaraData(e.target.value)
            setTexto(t)
            const iso = lerDataBR(t)
            setRuim(t.length === 10 && !iso)
            if (iso) aoMudar(iso)
            else if (!t) aoMudar('')
          }}
          onBlur={() => setRuim(texto.length > 0 && !lerDataBR(texto))} />
        <button type="button" className="hv-data-bt" aria-label="Abrir calendário" aria-expanded={aberto} tabIndex={-1}
          onClick={() => { if (aberto) setAberto(false); else abrir() }}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
        </button>
      </span>
      {aberto && <Calendario cima={lado.cima} direita={lado.direita} valor={lerDataBR(texto) ?? valor} max={max} min={min} aoEscolher={escolher} aoLimpar={() => { setTexto(''); setRuim(false); aoMudar(''); setAberto(false) }} />}
    </span>
  )
})

function Calendario({ valor, max, min, cima, direita, aoEscolher, aoLimpar }: { cima: boolean; direita: boolean; valor: string; max?: string; min?: string; aoEscolher: (iso: string) => void; aoLimpar: () => void }) {
  const hoje = diaSP(new Date())
  const base = valor || hoje
  const [ano, setAno] = useState(Number(base.slice(0, 4)))
  const [mes, setMes] = useState(Number(base.slice(5, 7)))
  const grade = useRef<HTMLDivElement>(null)
  const anos: number[] = []
  for (let a = Number(hoje.slice(0, 4)) + 10; a >= 1920; a--) anos.push(a)
  const andar = (n: number) => { const m = mes + n; if (m < 1) { setMes(12); setAno(ano - 1) } else if (m > 12) { setMes(1); setAno(ano + 1) } else setMes(m) }
  const fora = (iso: string) => (max !== undefined && iso > max) || (min !== undefined && iso < min)

  // Setas do teclado andam pelos dias.
  function setas(e: KeyboardEvent<HTMLButtonElement>) {
    const passo = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    const atual = (document.activeElement as HTMLElement | null)?.dataset.dia
    if (!passo || !atual) return
    e.preventDefault()
    const novo = somarDias(atual, passo)
    setAno(Number(novo.slice(0, 4))); setMes(Number(novo.slice(5, 7)))
    requestAnimationFrame(() => grade.current?.querySelector<HTMLElement>(`[data-dia="${novo}"]`)?.focus())
  }

  return (
    <div className="hv-cal" role="dialog" aria-label="Escolher data" data-cima={cima || undefined} data-direita={direita || undefined}>
      <div className="hv-cal-topo">
        <button type="button" className="hv-cal-seta" aria-label="Mês anterior" onClick={() => andar(-1)}>‹</button>
        <select className="hv-cal-sel" aria-label="Mês" value={mes} onChange={(e) => setMes(Number(e.target.value))}>
          {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
        <select className="hv-cal-sel num" aria-label="Ano" value={ano} onChange={(e) => setAno(Number(e.target.value))}>
          {!anos.includes(ano) && <option value={ano}>{ano}</option>}
          {anos.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <button type="button" className="hv-cal-seta" aria-label="Próximo mês" onClick={() => andar(1)}>›</button>
      </div>
      <div className="hv-cal-semana" aria-hidden="true">{SEMANA.map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className="hv-cal-dias" ref={grade}>
        {semanasDoMes(ano, mes).flat().map(({ iso, fora: deFora }) => (
          <button key={iso} type="button" className="hv-cal-dia num" data-dia={iso} data-fora={deFora || undefined} data-hoje={iso === hoje || undefined}
            aria-pressed={iso === valor} disabled={fora(iso)} aria-label={`${Number(iso.slice(8))} de ${MESES[Number(iso.slice(5, 7)) - 1]} de ${iso.slice(0, 4)}`}
            onKeyDown={setas} onClick={() => aoEscolher(iso)}>{Number(iso.slice(8))}</button>
        ))}
      </div>
      <div className="hv-cal-pe">
        <button type="button" className="hv-cal-acao" onClick={aoLimpar}>Limpar</button>
        <button type="button" className="hv-cal-acao" disabled={fora(hoje)} onClick={() => aoEscolher(hoje)}>Hoje</button>
      </div>
    </div>
  )
}
