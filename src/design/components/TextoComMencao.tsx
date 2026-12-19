import { forwardRef, useId, useImperativeHandle, useRef, useState, type KeyboardEvent, type TextareaHTMLAttributes } from 'react'
import { aplicarSugestao, consultaNoCursor, partesComMencao, sugerir, type PessoaMencao } from '../../data/mencoes'

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  valor: string
  aoMudar: (v: string) => void
  /** Quem pode ser chamado com @ aqui (já sem quem não pode ver o lugar). */
  pessoas: PessoaMencao[]
  eu?: string | null
  /** Lista acima do campo (caixa de mensagem no pé da tela). */
  acima?: boolean
}

const iniciais = (nome: string) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
const PAPEL: Record<string, string> = { master: 'ADM', code: 'Fundador', colaborador: 'Equipe', parceiro: 'Parceiro' }

/** Campo de texto em que "@" abre a lista da equipe (setas, Enter ou Tab escolhem, Esc fecha). */
export const TextoComMencao = forwardRef<HTMLTextAreaElement, Props>(function TextoComMencao({ valor, aoMudar, pessoas, eu, acima, onKeyDown, className, ...resto }, ref) {
  const area = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle(ref, () => area.current!)
  const [consulta, setConsulta] = useState<{ inicio: number; termo: string } | null>(null)
  const [ativo, setAtivo] = useState(0)
  const idLista = useId()
  const opcoes = consulta ? sugerir(pessoas, consulta.termo, eu) : []
  const aberta = opcoes.length > 0

  const ler = (el: HTMLTextAreaElement) => { setConsulta(consultaNoCursor(el.value, el.selectionStart ?? el.value.length)); setAtivo(0) }
  function escolher(p: PessoaMencao) {
    const el = area.current; if (!el) return
    const r = aplicarSugestao(el.value, el.selectionStart ?? el.value.length, p.usuario)
    aoMudar(r.texto)
    setConsulta(null)
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(r.cursor, r.cursor) })
  }
  function tecla(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (aberta) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setAtivo((a) => (a + 1) % opcoes.length); return }
      if (e.key === 'ArrowUp') { e.preventDefault(); setAtivo((a) => (a - 1 + opcoes.length) % opcoes.length); return }
      if ((e.key === 'Enter' || e.key === 'Tab') && !e.nativeEvent.isComposing) { e.preventDefault(); escolher(opcoes[ativo] ?? opcoes[0]); return }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setConsulta(null); return }
    }
    onKeyDown?.(e)
  }

  return (
    <div className="mencao-campo">
      <textarea
        {...resto} ref={area} className={className} value={valor}
        aria-autocomplete="list" aria-controls={aberta ? idLista : undefined}
        aria-activedescendant={aberta ? `${idLista}-${ativo}` : undefined}
        onChange={(e) => { aoMudar(e.target.value); ler(e.target) }}
        onKeyUp={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') ler(e.currentTarget) }}
        onClick={(e) => ler(e.currentTarget)}
        onBlur={() => setTimeout(() => setConsulta(null), 150)}
        onKeyDown={tecla}
      />
      {aberta && (
        <ul id={idLista} role="listbox" aria-label="Pessoas da equipe" className={`mencao-lista${acima ? ' acima' : ''}`}>
          {opcoes.map((p, i) => (
            <li key={p.email} id={`${idLista}-${i}`} role="option" aria-selected={i === ativo}
              onPointerDown={(e) => { e.preventDefault(); escolher(p) }} onPointerEnter={() => setAtivo(i)}>
              <span className="mencao-av" aria-hidden="true">{iniciais(p.nome)}</span>
              <span><b>{p.nome}</b><small>@{p.usuario}{p.papel && PAPEL[p.papel] ? ` · ${PAPEL[p.papel]}` : ''}</small></span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
})

/** Dica curta embaixo do campo. */
export const DICA_MENCAO = 'Digite @ para chamar alguém da equipe. A pessoa recebe na Caixa de entrada.'

/** Mostra o texto com as menções de quem é da equipe em destaque. */
export function ComMencoes({ texto, pessoas }: { texto: string; pessoas: PessoaMencao[] }) {
  const usuarios = new Set(pessoas.map((p) => p.usuario))
  return <>{partesComMencao(texto, usuarios).map((p, i) => (p.mencao ? <span key={i} className="mencao">{p.t}</span> : p.t))}</>
}
