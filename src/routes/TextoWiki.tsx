import { Fragment } from 'react'
import { lerTextoWiki, type Trecho } from '../data/textoWiki'

function Trechos({ lista }: { lista: Trecho[] }) {
  return <>{lista.map((x, i) => {
    if (x.t === 'negrito') return <strong key={i}>{x.v}</strong>
    if (x.t === 'variavel') return <code key={i}>{x.v}</code>
    if (x.t === 'link') return <a key={i} href={x.href} target="_blank" rel="noopener noreferrer">{x.v}</a>
    return <Fragment key={i}>{x.v}</Fragment>
  })}</>
}

/** Texto de uma página da Wiki, com a formatação simples de src/data/textoWiki.ts. Tudo sai como texto (sem HTML vindo do banco). */
export function TextoWiki({ texto }: { texto: string }) {
  return (
    <div className="wiki-texto">
      {lerTextoWiki(texto).map((b, i) => {
        if (b.t === 'titulo') { const H = `h${b.nivel}` as 'h2' | 'h3' | 'h4'; return <H key={i}><Trechos lista={b.trechos} /></H> }
        if (b.t === 'lista') {
          const L = b.numerada ? 'ol' : 'ul'
          return <L key={i}>{b.itens.map((it, j) => <li key={j}><Trechos lista={it} /></li>)}</L>
        }
        return <p key={i}>{b.linhas.map((l, j) => <Fragment key={j}>{j > 0 && <br />}<Trechos lista={l} /></Fragment>)}</p>
      })}
    </div>
  )
}
