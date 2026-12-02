import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useSessao } from '../lib/contexto'
import { MANUAL_CODER, MANUAL_IMPLANTACAO, type SecaoManual } from '../data/manualCoder'
import { GRUPOS_TUTORIAL, TUTORIAIS, buscarTutoriais, type Etapa, type Tutorial } from '../data/manualTutorial'
import { Panel } from '../design/components/Panel'
import { Empty } from '../design/components/Empty'

type Aba = 'tutorial' | 'coder' | 'implantacao'
const ABAS: [Aba, string][] = [['tutorial', 'Como funciona'], ['coder', 'Manual do Coder'], ['implantacao', 'Implantação em 7 dias']]
const QUEM: Record<NonNullable<Etapa['quem']>, string> = { equipe: 'Equipe', sistema: 'HiAdv sozinho', cliente: 'Cliente', fora: 'Fora do HiAdv' }

/** Ilustração do fluxo: etapas ligadas por setas, com a cor de quem faz cada uma. */
export function FluxoTutorial({ fluxo, titulo }: { fluxo: Etapa[]; titulo: string }) {
  return (
    <figure className="tu-fluxo" aria-label={`Fluxo: ${titulo}`}>
      <ol>
        {fluxo.map((e, i) => (
          <li key={e.t} className="tu-etapa" data-quem={e.quem ?? 'equipe'}>
            <span className="tu-n" aria-hidden="true">{i + 1}</span>
            <b>{e.t}</b>
            <span className="tu-d">{e.d}</span>
            <small className="tu-quem">{QUEM[e.quem ?? 'equipe']}</small>
          </li>
        ))}
      </ol>
    </figure>
  )
}

function CartaoTutorial({ t }: { t: Tutorial }) {
  return (
    <section className="tu-cartao" id={`tu-${t.id}`} aria-labelledby={`tu-t-${t.id}`}>
      <p className="tu-grupo">{t.grupo}</p>
      <h2 id={`tu-t-${t.id}`}>{t.titulo}</h2>
      <p className="tu-resumo">{t.resumo}</p>
      <FluxoTutorial fluxo={t.fluxo} titulo={t.titulo} />
      <div className="tu-cols">
        <div><h3>Como usar</h3><ol>{t.comoUsar.map((x) => <li key={x}>{x}</li>)}</ol></div>
        <div><h3>O que o HiAdv faz sozinho</h3><ul>{t.sozinho.map((x) => <li key={x}>{x}</li>)}</ul></div>
      </div>
      <div className="tu-cuidado"><h3>Atenção</h3><ul>{t.cuidado.map((x) => <li key={x}>{x}</li>)}</ul></div>
      <p className="tu-onde"><strong>Onde fica:</strong> {t.ondeFica}</p>
    </section>
  )
}

function Tutoriais() {
  const [busca, setBusca] = useState('')
  const [grupo, setGrupo] = useState('todos')
  const lista = useMemo(() => buscarTutoriais(TUTORIAIS, busca, grupo), [busca, grupo])
  return (
    <>
      <div className="tu-barra">
        <input className="hv-input mc-busca" type="search" aria-label="Pesquisar como funciona" placeholder="Pesquisar: prazo, protocolo, INSS, chatbot…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <select className="hv-input tu-sel" aria-label="Assunto" value={grupo} onChange={(e) => setGrupo(e.target.value)}>
          <option value="todos">Todos os assuntos</option>
          {GRUPOS_TUTORIAL.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
      </div>
      <div className="tu-legenda" aria-label="Legenda das cores">{Object.entries(QUEM).map(([k, v]) => <span key={k} data-quem={k}>{v}</span>)}</div>
      {lista.length > 1 && <nav className="tu-indice" aria-label="Funcionalidades">{lista.map((t) => <a key={t.id} href={`#tu-${t.id}`}>{t.titulo}</a>)}</nav>}
      {lista.length === 0 && <Panel><Empty title="Nada encontrado. Tente outra palavra." /></Panel>}
      {lista.map((t) => <CartaoTutorial key={t.id} t={t} />)}
    </>
  )
}
const texto = (s: SecaoManual) => [s.titulo, ...s.itens.flatMap((i) => (typeof i === 'string' ? [i] : [i.t, ...i.sub]))].join(' ').toLowerCase()

/** Manuais internos (só o papel code): para revisar o sistema e conduzir implantações. */
export function ManualCoder() {
  const { perfil } = useSessao()
  const [aba, setAba] = useState<Aba>('tutorial')
  const [busca, setBusca] = useState('')
  const [feitos, setFeitos] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem('hiadv-impl-feitos') ?? '{}') } catch { return {} } })
  const secoes = aba === 'implantacao' ? MANUAL_IMPLANTACAO : MANUAL_CODER
  const filtradas = useMemo(() => { const b = busca.trim().toLowerCase(); return b ? secoes.filter((s) => texto(s).includes(b)) : secoes }, [secoes, busca])
  const marcar = (k: string, v: boolean) => { const n = { ...feitos, [k]: v }; setFeitos(n); try { localStorage.setItem('hiadv-impl-feitos', JSON.stringify(n)) } catch { /* sem armazenamento */ } }
  if (perfil && !perfil.code) return <div className="pagina"><Panel><Empty title="Esta tela é da administração do HiAdv." /></Panel></div>
  return (
    <div className="pagina">
      <div className="pagina-cabeca"><div><h1>Manuais do HiAdv</h1><p className="muted">Como cada funcionalidade funciona, o manual técnico e a implantação. Não aparece para o público nem para os escritórios.</p></div>
        <Link to="/central" className="hv-btn" data-variant="secondary">Voltar à Central</Link></div>
      <div className="segmentos" role="group" aria-label="Escolher manual">
        {ABAS.map(([a, n]) => <button key={a} type="button" aria-pressed={aba === a} onClick={() => setAba(a)}>{n}</button>)}
      </div>
      {aba === 'tutorial' && <Tutoriais />}
      {aba !== 'tutorial' && <input className="hv-input mc-busca" type="search" aria-label="Buscar no manual" placeholder="Buscar no manual" value={busca} onChange={(e) => setBusca(e.target.value)} />}
      {aba !== 'tutorial' && filtradas.length === 0 && <Panel><Empty title="Nada encontrado com essa busca." /></Panel>}
      {aba !== 'tutorial' && filtradas.map((s) => (
        <Panel key={s.id} title={s.titulo}>
          <ul className="mc-lista">{s.itens.map((i, n) => {
            const chave = `${s.id}:${n}`
            if (typeof i !== 'string') return <li key={n}><strong>{i.t}</strong><ul>{i.sub.map((x) => <li key={x}>{x}</li>)}</ul></li>
            return <li key={n}>{aba === 'implantacao'
              ? <label className="mc-check"><input type="checkbox" checked={!!feitos[chave]} onChange={(e) => marcar(chave, e.target.checked)} /><span>{i}</span></label>
              : i}</li>
          })}</ul>
        </Panel>
      ))}
    </div>
  )
}
