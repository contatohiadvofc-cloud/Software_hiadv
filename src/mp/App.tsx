import { baixarAgenda, icsCompromisso, linkComoChegar, nomeArquivoAgenda } from './agenda'
import { AVISOS_FOTO, conferirFoto, conferirLista, montarPdf, nomeArquivoPdf, prepararFoto, type ProblemaFoto } from './fotos'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useVoltarFecha } from '../lib/historicoDialogo'
import { lembreteDoDia } from './lembrete'
import { CAMINHO, tokenDoEndereco, dataLonga, diasAte, horaCurta, linkWhats, pontoNoCaminho, quandoFoi, type MpApi, type MpCaso, type MpInicio, type MpLembretesWhats, type MpMensagem } from './dados'

type Tela = 'inicio' | 'conversa'
type InstalarEvento = Event & { prompt: () => Promise<void> }

/** Ilustração viva da capa: o caminho do processo, com o marcador passando pelas etapas e o aviso de novidade. */
const ETAPAS_CAPA = [{ x: 28, y: 132, nome: 'Documentos' }, { x: 118, y: 72, nome: 'Pedido' }, { x: 210, y: 118, nome: 'Perícia' }, { x: 300, y: 58, nome: 'Decisão' }]
const TRILHA_CAPA = 'M28 132 C 64 132, 84 72, 118 72 S 172 118, 210 118 S 268 58, 300 58'
function CapaViva() {
  return (
    <div className="mp-capa" aria-hidden="true">
      <svg viewBox="0 0 328 176" className="mp-capa-svg" focusable="false">
        <path d={TRILHA_CAPA} className="mp-capa-trilha" />
        <path d={TRILHA_CAPA} className="mp-capa-feito" pathLength={1} />
        {ETAPAS_CAPA.map((e, i) => (
          <g key={e.nome} className="mp-capa-etapa" style={{ ['--i' as string]: i }}>
            <circle cx={e.x} cy={e.y} r={9} className="mp-capa-ponto" />
            <circle cx={e.x} cy={e.y} r={9} className="mp-capa-onda" />
            <text x={e.x} y={e.y + (i % 2 ? -18 : 26)} textAnchor="middle" className="mp-capa-rotulo">{e.nome}</text>
          </g>
        ))}
        <circle r={6} className="mp-capa-marcador">
          <animateMotion dur="8s" repeatCount="indefinite" path={TRILHA_CAPA} keyPoints="0;0;0.31;0.31;0.63;0.63;1;1" keyTimes="0;0.06;0.22;0.32;0.48;0.58;0.74;1" calcMode="linear" />
        </circle>
      </svg>
      <div className="mp-capa-aviso"><span className="mp-capa-sino" />Novidade no seu processo</div>
    </div>
  )
}

/** Cliente sem link (ou com link vencido): explica e aceita colar o link recebido pelo WhatsApp. */
/** Primeiro acesso neste aparelho: o cliente confirma os 3 primeiros dígitos do CPF. */
export function ConfirmarCpf({ escritorio, verificar, aoConfirmar }: { escritorio: string | null; verificar: (cpf3: string) => Promise<{ ok: boolean; erro?: string; aparelho?: string }>; aoConfirmar: (aparelho: string) => void }) {
  const [cpf3, setCpf3] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  useEffect(() => { document.title = 'Confirme que é você · Meu Processo' }, [])
  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (!/^\d{3}$/.test(cpf3)) { setErro('Digite os 3 primeiros números do seu CPF.'); return }
    setEnviando(true)
    try {
      const r = await verificar(cpf3)
      if (r.ok && r.aparelho) aoConfirmar(r.aparelho)
      else { setErro(r.erro ?? 'Não foi possível confirmar agora.'); setCpf3('') }
    } catch (x) { setErro((x as Error).message) } finally { setEnviando(false) }
  }
  return (
    <main className="mp-fora">
      <p className="mp-marca" aria-hidden="true">Meu Processo</p>
      <h1>Confirme que é você</h1>
      <p>{escritorio ? `${escritorio} protege` : 'O escritório protege'} os dados do seu processo. Neste aparelho, só na primeira vez, digite os 3 primeiros números do seu CPF.</p>
      <form className="mp-colar" onSubmit={enviar} noValidate>
        <label htmlFor="mp-cpf3">3 primeiros números do CPF</label>
        <input id="mp-cpf3" className="mp-cpf3" inputMode="numeric" autoComplete="off" maxLength={3} enterKeyHint="go" placeholder="000"
          value={cpf3} onChange={(e) => { setCpf3(e.target.value.replace(/\D/g, '').slice(0, 3)); setErro(null) }} aria-invalid={erro ? 'true' : undefined} aria-describedby={erro ? 'mp-cpf3-erro' : undefined} />
        {erro && <p className="mp-erro" id="mp-cpf3-erro" role="alert">{erro}</p>}
        <button type="submit" className="mp-btn" disabled={cpf3.length !== 3 || enviando}>{enviando ? 'Conferindo…' : 'Entrar'}</button>
      </form>
      <p className="mp-fora-nota">Recebeu este link de outra pessoa? Peça o seu ao escritório. O link é pessoal.</p>
    </main>
  )
}

export function SemLink({ titulo = 'Meu Processo', texto = 'Para entrar, abra o link pessoal que o seu escritório enviou pelo WhatsApp. Depois disso, o app guarda o acesso neste aparelho.' }: { titulo?: string; texto?: string }) {
  const [link, setLink] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  function abrir(e: FormEvent) {
    e.preventDefault()
    let token: string | null = null
    try { const u = new URL(link.match(/https?:\/\/\S+/)?.[0] ?? link.trim(), location.origin); token = tokenDoEndereco(u.pathname, u.hash, u.search) } catch { token = null }
    if (!token) { setErro('Este não parece o link do Meu Processo. Copie a mensagem inteira do escritório e cole de novo.'); document.getElementById('mp-link')?.focus(); return }
    location.assign('/mp/' + token)
  }
  useEffect(() => { document.title = titulo === 'Meu Processo' ? titulo : `${titulo} · Meu Processo` }, [titulo])
  return (
    <main className="mp-fora">
      <p className="mp-marca" aria-hidden="true">Meu Processo</p>
      {titulo === 'Meu Processo' && <CapaViva />}
      <h1>{titulo === 'Meu Processo' ? 'Seu processo, sem precisar perguntar' : titulo}</h1>
      <p>{texto}</p>
      <form className="mp-colar" onSubmit={abrir} noValidate>
        <label htmlFor="mp-link">Já tem o link? Cole aqui</label>
        <input id="mp-link" type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go" placeholder="https://hiadv.com.br/mp/…"
          value={link} onChange={(e) => { setLink(e.target.value); setErro(null) }} aria-invalid={erro ? 'true' : undefined} aria-describedby={erro ? 'mp-link-erro' : undefined} />
        {erro && <p className="mp-erro" id="mp-link-erro" role="alert">{erro}</p>}
        <button type="submit" className="mp-btn" disabled={!link.trim()}>Abrir meu processo</button>
      </form>
      <p className="mp-fora-nota">Não recebeu o link? Peça ao seu escritório pelo WhatsApp. O link é pessoal: não compartilhe.</p>
    </main>
  )
}


/** Troca entre claro e escuro com um toque; a escolha fica neste aparelho. */
function BotaoTema() {
  const [escuro, setEscuro] = useState(() => document.documentElement.dataset.tema === 'escuro')
  function trocar() {
    const novo = escuro ? 'claro' : 'escuro'
    document.documentElement.dataset.tema = novo
    try { localStorage.setItem('mpTema', novo) } catch { /* sem armazenamento: vale só nesta visita */ }
    document.querySelector('meta[name="theme-color"]:not([media])')?.setAttribute('content', novo === 'escuro' ? '#0a1730' : '#f4f7fc')
    setEscuro(!escuro)
  }
  return (
    <button type="button" className="mp-tema" onClick={trocar} aria-label={escuro ? 'Usar tema claro' : 'Usar tema escuro'} title={escuro ? 'Usar tema claro' : 'Usar tema escuro'}>
      <svg className="lua" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>
      <svg className="sol" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
    </button>
  )
}

function Caminho({ caso }: { caso: MpCaso }) {
  const { indice, precisaDeVoce } = pontoNoCaminho(caso.fase, caso.concluido)
  return (
    <section className="mp-caso" aria-labelledby={`caso-${caso.area}`}>
      <p className="mp-rotulo" id={`caso-${caso.area}`}>{caso.area}</p>
      <h2 className="mp-fase">{caso.fase}</h2>
      {precisaDeVoce && <p className="mp-precisa">Esta etapa depende de você. Veja abaixo o que falta.</p>}
      <ol className="mp-caminho" aria-label="Etapas do seu caso">
        {CAMINHO.map((nome, i) => (
          <li key={nome} data-estado={i < indice ? 'feito' : i === indice ? 'agora' : 'depois'} aria-current={i === indice ? 'step' : undefined}>
            <span className="mp-ponto" aria-hidden="true" />
            <span className="mp-etapa">{nome}{i === indice && <small>você está aqui</small>}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Compromissos({ d }: { d: MpInicio }) {
  if (!d.compromissos.length) return null
  return (
    <section className="mp-bloco" aria-labelledby="t-comp">
      <h2 className="mp-titulo" id="t-comp">Próximo compromisso</h2>
      {d.compromissos.slice(0, 3).map((c) => {
        const n = diasAte(c.quando)
        return (
          <article key={c.tipo + c.quando} className="mp-compromisso" data-perto={n <= 3 || undefined}>
            <div className="mp-dia" aria-hidden="true">
              <b>{new Date(c.quando).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit' })}</b>
              <span>{new Date(c.quando).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', month: 'short' }).replace('.', '')}</span>
            </div>
            <div>
              <p className="mp-comp-tipo">{c.tipo} {n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n > 1 ? `em ${n} dias` : ''}</p>
              <p className="mp-comp-quando">{dataLonga(c.quando)}, às {horaCurta(c.quando)}</p>
              {c.local && <p className="mp-comp-local">{c.local}</p>}
              {n >= 0 && (
                <div className="mp-comp-acoes">
                  <button type="button" className="mp-btn mp-btn-contorno" onClick={() => baixarAgenda(icsCompromisso(c, d.escritorio.nome), nomeArquivoAgenda(c.tipo, c.quando))}>Pôr na agenda com 3 alarmes</button>
                  {c.local && <a className="mp-btn mp-btn-contorno" href={linkComoChegar(c.local)} target="_blank" rel="noopener noreferrer">Como chegar</a>}
                </div>
              )}
              {n >= 0 && <p className="mp-comp-dica">A agenda avisa 7 dias antes, na véspera e 3 horas antes.</p>}
            </div>
          </article>
        )
      })}
    </section>
  )
}

/** Lembrete do compromisso: 7 dias antes, na véspera e no dia, com o que levar. Aparece sozinho, só a partir do que o cliente já vê. */
function Lembrete({ d, aoConversar }: { d: MpInicio; aoConversar: () => void }) {
  const l = lembreteDoDia(d.compromissos)
  if (!l) return null
  const c = l.compromisso
  return (
    <section className="mp-lembrete" data-marco={l.marco} aria-labelledby="t-lembrete" role="status">
      <p className="mp-rotulo">Lembrete</p>
      <h2 id="t-lembrete">{l.titulo}</h2>
      <p className="mp-lem-quando">{dataLonga(c.quando)}, às {horaCurta(c.quando)}{c.local ? ` · ${c.local}` : ''}</p>
      <p className="mp-lem-texto">{l.texto}</p>
      <p className="mp-lem-levar-t">O que levar</p>
      <ul className="mp-lem-levar">{l.levar.map((x) => <li key={x}>{x}</li>)}</ul>
      <div className="mp-comp-acoes">
        {c.local && <a className="mp-btn" href={linkComoChegar(c.local)} target="_blank" rel="noopener noreferrer">Como chegar</a>}
        <button type="button" className="mp-btn mp-btn-contorno" onClick={aoConversar}>Avisar a equipe</button>
      </div>
    </section>
  )
}

/** O próprio cliente escolhe receber os lembretes também pelo WhatsApp (só aparece se o escritório ligou). */
function LembretesWhatsapp({ api }: { api: MpApi }) {
  const [s, setS] = useState<MpLembretesWhats | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  useEffect(() => { let vivo = true; void api.lembretes().then((r) => { if (vivo) setS(r) }).catch(() => {}); return () => { vivo = false } }, [api])
  if (!s?.disponivel) return null
  async function mudar(v: boolean) {
    setSalvando(true); setErro(null)
    try { await api.aceitarLembretes(v); setS((x) => (x ? { ...x, whatsapp: v } : x)) } catch (e) { setErro((e as Error).message) } finally { setSalvando(false) }
  }
  return (
    <section className="mp-bloco mp-lem-whats" aria-labelledby="t-lem-whats">
      <h2 className="mp-titulo" id="t-lem-whats">Lembretes no WhatsApp</h2>
      <label className="mp-chave">
        <input type="checkbox" checked={s.whatsapp} disabled={salvando || (!s.temTelefone && !s.whatsapp)} onChange={(e) => void mudar(e.target.checked)} />
        <span>Quero receber no WhatsApp o lembrete da perícia e da audiência: 7 dias antes, na véspera e no dia.</span>
      </label>
      {!s.temTelefone && <p className="mp-comp-dica">O escritório ainda não tem o seu celular. Peça pela conversa.</p>}
      {s.whatsapp && <p className="mp-comp-dica">Combinado. Para parar, é só desmarcar.</p>}
      {erro && <p className="mp-erro" role="alert">{erro}</p>}
    </section>
  )
}

function Novidades({ d, novas }: { d: MpInicio; novas: Set<string> }) {
  const [aberta, setAberta] = useState<string | null>(null)
  return (
    <section className="mp-bloco" aria-labelledby="t-nov">
      <h2 className="mp-titulo" id="t-nov">Novidades{novas.size > 0 && <span className="mp-n">{novas.size} {novas.size === 1 ? 'nova' : 'novas'}</span>}</h2>
      {!d.atualizacoes.length ? (
        <p className="mp-vazio">Ainda não há novidades. Quando o seu caso andar, a equipe do escritório explica aqui, em palavras simples.</p>
      ) : (
        <ul className="mp-novidades">
          {d.atualizacoes.map((a, i) => {
            const longa = a.texto.length > 160
            const mostrar = !longa || aberta === a.id || i === 0
            return (
              <li key={a.id} className="mp-novidade" data-nova={novas.has(a.id) || undefined}>
                <p className="mp-nov-quando">{novas.has(a.id) && <span className="mp-selo">Nova</span>}{quandoFoi(a.em)}</p>
                <h3>{a.titulo}</h3>
                <p className="mp-nov-texto">{mostrar ? a.texto : a.texto.slice(0, 150).trimEnd() + '…'}</p>
                {longa && i !== 0 && <button type="button" className="mp-link" aria-expanded={mostrar} onClick={() => setAberta(mostrar ? null : a.id)}>{mostrar ? 'Mostrar menos' : 'Ler tudo'}</button>}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function dataCurta(iso: string) { const [a, m, d] = iso.slice(0, 10).split('-'); return d && m ? `${d}/${m}${a !== String(new Date().getFullYear()) ? '/' + a : ''}` : iso }

function EnviarDocumento({ api, id, titulo, aoEnviar }: { api: MpApi; id: string; titulo: string; aoEnviar: () => void }) {
  const [paginas, setPaginas] = useState<{ f: File; url: string | null; problema?: ProblemaFoto | null }[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const camera = useRef<HTMLInputElement>(null); const galeria = useRef<HTMLInputElement>(null)
  useEffect(() => () => { paginas.forEach((p) => p.url && URL.revokeObjectURL(p.url)) }, [paginas])
  function juntar(lista: FileList | null) {
    if (!lista?.length) return
    const novas = Array.from(lista).map((f) => ({ f, url: f.type.startsWith('image/') && !/hei[cf]/.test(f.type) ? URL.createObjectURL(f) : null }))
    const todas = [...paginas, ...novas]; setErro(conferirLista(todas.map((p) => p.f))); setPaginas(todas)
    novas.forEach((n) => { void conferirFoto(n.f).then((problema) => setPaginas((ps) => ps.map((p) => (p.f === n.f ? { ...p, problema } : p)))) })
  }
  function tirar(i: number) { setPaginas((ps) => { const p = ps[i]; if (p?.url) URL.revokeObjectURL(p.url); const n = ps.filter((_, j) => j !== i); setErro(n.length ? conferirLista(n.map((x) => x.f)) : null); return n }) }
  async function enviar() {
    const msg = conferirLista(paginas.map((p) => p.f)); if (msg) { setErro(msg); return }
    setEnviando(true); setErro(null)
    try {
      const prontas = await Promise.all(paginas.map((p) => prepararFoto(p.f)))
      // tudo vira um PDF só, com a data e o nome do documento; se o aparelho não conseguir, envia as páginas soltas
      let envio: Blob[] = prontas
      if (prontas.every((b) => /^(image\/(jpeg|png)|application\/pdf)$/.test(b.type))) {
        try { envio = [new File([await montarPdf(prontas)], nomeArquivoPdf(titulo), { type: 'application/pdf' })] } catch { envio = prontas }
      }
      await api.enviarDocumento(id, envio); setPaginas([]); aoEnviar()
    }
    catch (e) { setErro((e as Error).message) } finally { setEnviando(false) }
  }
  return (
    <div className="mp-envio">
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { juntar(e.target.files); e.target.value = '' }} aria-label="Tirar foto" />
      <input ref={galeria} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => { juntar(e.target.files); e.target.value = '' }} aria-label="Escolher arquivo" />
      {paginas.length > 0 && (
        <ul className="mp-paginas" aria-label="Páginas escolhidas">
          {paginas.map((p, i) => (
            <li key={i}>
              {p.url ? <img src={p.url} alt={`Página ${i + 1}`} /> : <span className="mp-pag-doc">{/pdf/.test(p.f.type) ? 'PDF' : 'Foto'}</span>}
              <button type="button" className="mp-pag-tirar" aria-label={`Tirar a página ${i + 1}`} onClick={() => tirar(i)}>×</button>
              {p.problema && <span className="mp-pag-alerta" aria-hidden="true">!</span>}
            </li>
          ))}
        </ul>
      )}
      {paginas.some((p) => p.problema) && (
        <div className="mp-aviso-foto" role="alert">
          {paginas.map((p, i) => p.problema && <p key={i}>Página {i + 1}: {AVISOS_FOTO[p.problema]}</p>)}
          <p className="mp-pen-det">Toque no × para tirar a página e fotografe de novo. Se estiver legível, pode enviar assim mesmo.</p>
        </div>
      )}
      <div className="mp-envio-botoes">
        <button type="button" className="mp-btn mp-btn-contorno" disabled={enviando} onClick={() => camera.current?.click()}>{paginas.length ? 'Fotografar outra página' : 'Tirar foto'}</button>
        <button type="button" className="mp-btn mp-btn-contorno" disabled={enviando} onClick={() => galeria.current?.click()}>Escolher arquivo</button>
      </div>
      {paginas.length > 0 && <button type="button" className="mp-btn" disabled={enviando || !!erro} onClick={() => void enviar()}>{enviando ? 'Enviando…' : `Enviar ${paginas.length} ${paginas.length === 1 ? 'página' : 'páginas'}`}</button>}
      {erro && <p className="mp-erro" role="alert">{erro}</p>}
    </div>
  )
}

function Pendencias({ d, api, aoConversar, aoEnviar }: { d: MpInicio; api: MpApi; aoConversar: () => void; aoEnviar: () => void }) {
  const [aberto, setAberto] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  if (!d.pendencias.length) return null
  return (
    <section className="mp-bloco" aria-labelledby="t-pen">
      <h2 className="mp-titulo" id="t-pen">Documentos que faltam</h2>
      {aviso && <p className="mp-ok" role="status">{aviso}</p>}
      <ul className="mp-pendencias">
        {d.pendencias.map((p) => (
          <li key={p.id} data-status={p.status}>
            <p className="mp-pen-nome">{p.titulo}</p>
            {p.detalhe && <p className="mp-pen-det">{p.detalhe}</p>}
            {p.prazo && p.status !== 'enviada' && <p className="mp-pen-det">Se puder, envie até {dataCurta(p.prazo)}.</p>}
            {p.status === 'reenviar' && p.motivo && <p className="mp-pen-motivo">Precisa enviar de novo: {p.motivo}</p>}
            <p className="mp-pen-sit">{p.status === 'enviada' ? `Recebido${p.arquivos ? ` (${p.arquivos} ${p.arquivos === 1 ? 'arquivo' : 'arquivos'})` : ''}. A equipe está conferindo.` : 'Ainda não recebemos.'}</p>
            {p.status !== 'enviada' && (aberto === p.id
              ? <EnviarDocumento api={api} id={p.id} titulo={p.titulo} aoEnviar={() => { setAberto(null); setAviso('Recebemos o seu documento. A equipe vai conferir e avisar por aqui.'); aoEnviar() }} />
              : <button type="button" className="mp-btn" onClick={() => { setAviso(null); setAberto(p.id) }}>Enviar este documento</button>)}
          </li>
        ))}
      </ul>
      <button type="button" className="mp-btn mp-btn-contorno" onClick={aoConversar}>Tenho uma dúvida sobre os documentos</button>
    </section>
  )
}

function Conversa({ api, escritorio, aoLer }: { api: MpApi; escritorio: string; aoLer: () => void }) {
  const [msgs, setMsgs] = useState<MpMensagem[] | null>(null)
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const fim = useRef<HTMLDivElement>(null)
  const carregar = useCallback(async () => { try { setMsgs(await api.mensagens()); aoLer() } catch (e) { setErro((e as Error).message) } }, [api, aoLer])
  useEffect(() => { void carregar(); const t = setInterval(() => { if (document.visibilityState === 'visible') void carregar() }, 15000); return () => clearInterval(t) }, [carregar])
  useEffect(() => { fim.current?.scrollIntoView({ block: 'end' }) }, [msgs?.length])
  async function enviar(e: FormEvent) {
    e.preventDefault(); const t = texto.trim(); if (!t || enviando) return
    setEnviando(true); setErro(null)
    try { await api.enviar(t); setTexto(''); await carregar() } catch (x) { setErro((x as Error).message) } finally { setEnviando(false) }
  }
  return (
    <section className="mp-conversa" aria-label={`Conversa com ${escritorio}`}>
      <div className="mp-msgs" aria-live="polite">
        {msgs === null && !erro && <p className="mp-vazio">Carregando a conversa…</p>}
        {msgs === null && erro && <p className="mp-vazio">Não deu para abrir a conversa. <button type="button" className="mp-link" onClick={() => { setErro(null); void carregar() }}>Tentar novamente</button></p>}
        {msgs?.length === 0 && <p className="mp-vazio">Escreva sua dúvida. A equipe do escritório responde por aqui, em horário comercial.</p>}
        {msgs?.map((m) => (
          <div key={m.id} className="mp-msg" data-autor={m.autor === 'cliente' ? 'eu' : 'escritorio'}>
            <p>{m.texto}</p>
            <span>{m.autor === 'cliente' ? 'Você' : m.autor === 'sara' ? 'Assistente do escritório' : escritorio} · {quandoFoi(m.em)}</span>
          </div>
        ))}
        <div ref={fim} />
      </div>
      {erro && <p className="mp-erro" role="alert">{erro}</p>}
      <form className="mp-escrever" onSubmit={enviar}>
        <textarea rows={1} value={texto} maxLength={2000} placeholder="Escreva sua mensagem" aria-label="Escreva sua mensagem"
          onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) { e.preventDefault(); void enviar(e as unknown as FormEvent) } }} />
        <button type="submit" className="mp-enviar" disabled={!texto.trim() || enviando} aria-label="Enviar">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20l18-8L3 4v6l12 2-12 2z" fill="currentColor" /></svg>
        </button>
      </form>
    </section>
  )
}

function Instalar() {
  const [evento, setEvento] = useState<InstalarEvento | null>(null)
  const [ios, setIos] = useState(false)
  const [fechado, setFechado] = useState(() => { try { return localStorage.getItem('mp-instalar') === 'fechado' } catch { return false } })
  useEffect(() => {
    const instalado = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone
    if (instalado) return
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent))
    const f = (e: Event) => { e.preventDefault(); setEvento(e as InstalarEvento) }
    addEventListener('beforeinstallprompt', f); return () => removeEventListener('beforeinstallprompt', f)
  }, [])
  if (fechado || (!evento && !ios)) return null
  const fechar = () => { setFechado(true); try { localStorage.setItem('mp-instalar', 'fechado') } catch { /* sem armazenamento */ } }
  return (
    <aside className="mp-instalar" aria-label="Instalar o Meu Processo">
      <p>{ios ? 'Para abrir pelo ícone: toque em Compartilhar e depois em "Adicionar à Tela de Início".' : 'Instale o Meu Processo e acompanhe pelo ícone, sem procurar o link.'}</p>
      <div>
        {evento && <button type="button" className="mp-btn" onClick={async () => { await evento.prompt(); setEvento(null) }}>Instalar</button>}
        <button type="button" className="mp-link" onClick={fechar}>Agora não</button>
      </div>
    </aside>
  )
}

export function MeuProcesso({ api, demo }: { api: MpApi; demo: boolean }) {
  const [dados, setDados] = useState<MpInicio | null | undefined>(undefined)
  const [erro, setErro] = useState<string | null>(null)
  const [tela, setTela] = useState<Tela>('inicio')
  const [novas, setNovas] = useState<Set<string>>(new Set())
  const carregar = useCallback(async () => {
    try {
      const d = await api.inicio(); setErro(null); setDados(d)
      if (d) {
        const n = d.atualizacoes.filter((a) => !a.lida).map((a) => a.id)
        setNovas((v) => new Set([...v, ...n]))
        if (n.length) setTimeout(() => { void api.lidas(n) }, 2500)
      }
    } catch (e) { setErro((e as Error).message) }
  }, [api])
  useEffect(() => { void carregar() }, [carregar])
  useEffect(() => { const f = () => { if (document.visibilityState === 'visible') void carregar() }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [carregar])
  const zerarConversa = useCallback(() => setDados((d) => (d ? { ...d, naoLidas: 0 } : d)), [])
  // Voltar do aparelho na conversa volta para "Meu caso" (e não fecha o app).
  useVoltarFecha(tela === 'conversa', () => setTela('inicio'))
  useEffect(() => { document.title = tela === 'conversa' ? 'Conversa · Meu Processo' : 'Meu Processo' }, [tela])

  if (dados === undefined && !erro) return <div className="mp-abrindo" role="status">Abrindo o seu processo…</div>
  if (dados === null) return <SemLink titulo="Este link não está mais valendo" texto="Ele pode ter vencido ou sido trocado por um novo. Peça um link atualizado ao seu escritório e abra ou cole o novo link aqui." />
  if (!dados) return (
    <main className="mp-fora"><h1>Sem conexão</h1><p>{erro}</p><button type="button" className="mp-btn" onClick={() => void carregar()}>Tentar novamente</button></main>
  )
  const whats = linkWhats(dados.escritorio.whatsapp, `Olá! Sou ${dados.cliente} e estou vendo o meu processo pelo app.`)
  return (
    <div className="mp" data-tela={tela}>
      <header className="mp-topo">
        <p className="mp-escritorio">{dados.escritorio.nome}</p>
        {demo && <span className="mp-demo">Demonstração</span>}
        <BotaoTema />
      </header>
      {tela === 'inicio' ? (
        <main className="mp-inicio" id="conteudo">
          <div className="mp-col">
          <h1 className="mp-ola">Olá, {dados.cliente}</h1>
          {erro && <p className="mp-erro" role="alert">{erro}</p>}
          <Lembrete d={dados} aoConversar={() => setTela('conversa')} />
          {dados.casos.length ? dados.casos.map((c) => <Caminho key={c.area + c.fase} caso={c} />) : (
            <section className="mp-caso"><h2 className="mp-fase">Seu caso está sendo preparado</h2><p className="mp-vazio">Assim que ele for registrado, você acompanha cada etapa por aqui.</p></section>
          )}
          <Compromissos d={dados} />
          <Pendencias d={dados} api={api} aoConversar={() => setTela('conversa')} aoEnviar={() => void carregar()} />
          </div>
          <div className="mp-col mp-col-lado">
          <Novidades d={dados} novas={novas} />
          <LembretesWhatsapp api={api} />
          <Instalar />
          <footer className="mp-rodape">
            <p>Os andamentos do seu processo são informados somente aqui no app, nos dias 1 e 15 de cada mês, depois de conferidos pela equipe do escritório. Perícia, audiência e pedido de documento aparecem assim que acontecem, com lembrete 7 dias antes, na véspera e no dia.</p>
            {whats && <a className="mp-link" href={whats} target="_blank" rel="noopener noreferrer">Falar no WhatsApp do escritório</a>}
            <p className="mp-hiadv">Meu Processo · HiAdv</p>
          </footer>
          </div>
        </main>
      ) : (
        <main className="mp-tela-conversa" id="conteudo">
          <h1 className="mp-titulo-tela">Conversa com o escritório</h1>
          <Conversa api={api} escritorio={dados.escritorio.nome} aoLer={zerarConversa} />
        </main>
      )}
      <nav className="mp-barra" aria-label="Meu Processo">
        <button type="button" aria-current={tela === 'inicio' ? 'page' : undefined} onClick={() => { setTela('inicio'); void carregar() }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></svg>Meu caso
        </button>
        <button type="button" aria-current={tela === 'conversa' ? 'page' : undefined} onClick={() => setTela('conversa')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></svg>Conversa
          {dados.naoLidas > 0 && <span className="mp-badge" aria-label={`${dados.naoLidas} mensagens novas`}>{dados.naoLidas}</span>}
        </button>
      </nav>
    </div>
  )
}
