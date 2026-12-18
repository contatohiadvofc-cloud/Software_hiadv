import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { telefoneTela } from '../data/clientes'
import { Button } from '../design/components/Button'
import { Field } from '../design/components/Field'
import { useToast } from '../design/components/Toast'
import type { GoogleAgenda } from '../data/agenda'

/** Dados de contato do escritório (só Gestor). O WhatsApp aparece no link de acompanhamento do cliente. */
export function ContatoEscritorio() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const q = useQuery({ queryKey: ['contato', perfil?.escritorioId], queryFn: () => api.contatoEscritorio(), enabled: !!perfil })
  const [cidade, setCidade] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => { if (q.data) { setCidade(q.data.cidade ?? ''); setWhatsapp(q.data.whatsapp ? telefoneTela(q.data.whatsapp) : '') } }, [q.data])
  const salvar = useMutation({
    mutationFn: () => api.salvarContatoEscritorio(cidade, whatsapp),
    onSuccess: () => { toast('Contato do escritório salvo.'); setErro(null); qc.invalidateQueries({ queryKey: ['contato'] }) },
    onError: (e) => setErro((e as Error).message),
  })
  return (
    <form className="hv-panel-body ficha-form" onSubmit={(e: FormEvent) => { e.preventDefault(); salvar.mutate() }} noValidate>
      <p className="cfg-dica">Aparece para o cliente no botão “Falar com o escritório”.</p>
      <div className="ficha-campos">
        <Field label="WhatsApp do escritório" inputMode="tel" maxLength={20} placeholder="(49) 99999-0000" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
        <Field label="Cidade" maxLength={80} value={cidade} onChange={(e) => setCidade(e.target.value)} />
      </div>
      {erro && <p className="hv-error" role="alert">{erro}</p>}
      <div><Button type="submit" size="sm" loading={salvar.isPending}>Salvar contato</Button></div>
    </form>
  )
}

/** Link pessoal que o Google Agenda (ou o iPhone) assina. Atualiza sozinho, em horas, sem login no Google. */
function LinkDeAssinatura() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const existe = useQuery({ queryKey: ['agenda-link', perfil?.email], queryFn: () => api.agendaLinkExiste(), enabled: !!perfil })
  const [link, setLink] = useState<string | null>(null)
  const gerar = useMutation({
    mutationFn: () => api.agendaLinkGerar(),
    onSuccess: (l) => { setLink(l); qc.invalidateQueries({ queryKey: ['agenda-link'] }) },
    onError: (e) => toast((e as Error).message),
  })
  async function copiar() {
    try { await navigator.clipboard.writeText(link!); toast('Link copiado. Agora cole no Google Agenda.') } catch { toast('Não deu para copiar. Selecione o link e copie.') }
  }
  return (
    <div className="hv-panel-body catalogo-pilha">
      <p className="muted">Sem entrar no Google: um link pessoal que a agenda assina. O Google atualiza em algumas horas.</p>
      {link ? <>
        <div className="hv-field">
          <label htmlFor="agenda-link">Seu link de agenda (pessoal)</label>
          <input id="agenda-link" className="hv-input" readOnly value={link} onFocus={(e) => e.target.select()} />
        </div>
        <div className="catalogo-linha">
          <Button size="sm" onClick={copiar}>Copiar link</Button>
          <a className="hv-btn" data-variant="secondary" data-size="sm" href="https://calendar.google.com/calendar/u/0/r/settings/addbyurl" target="_blank" rel="noopener noreferrer">Abrir o Google Agenda</a>
        </div>
        <ol className="passos">
          <li>No Google Agenda (computador), em “Outras agendas”, clique em “+” e depois em “Do URL”.</li>
          <li>Cole o link e clique em “Adicionar agenda”.</li>
          <li>No celular, a agenda aparece sozinha no app Google Agenda. No iPhone: Ajustes, Calendário, Contas, Adicionar conta, Outra, Assinatura de calendário.</li>
        </ol>
        <p className="hv-hint">Não compartilhe este link: quem tiver o link vê os seus compromissos. Se vazar, gere um novo (o antigo para de funcionar).</p>
      </> : (
        <div className="catalogo-linha">
          <Button size="sm" variant="secondary" loading={gerar.isPending} onClick={() => gerar.mutate()}>{existe.data ? 'Gerar link novo (o anterior para de funcionar)' : 'Ligar agenda no Google'}</Button>
        </div>
      )}
    </div>
  )
}

const quando = (iso: string | null) => iso ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date(iso)) : null

/** Conta Google da pessoa: o HiAdv cria a agenda "HiAdv" e envia na hora. Só ida. */
function ContaGoogle({ g }: { g: GoogleAgenda }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const [saindo, setSaindo] = useState(false)
  const atualizar = () => qc.invalidateQueries({ queryKey: ['google-agenda'] })
  const conectar = useMutation({ mutationFn: () => api.googleAgendaConectar(), onSuccess: (url) => { window.location.assign(url) }, onError: (e) => toast((e as Error).message) })
  const desligar = useMutation({
    mutationFn: (remover: boolean) => api.googleAgendaDesligar(remover),
    onSuccess: () => { toast('Google Agenda desconectado.'); setSaindo(false); atualizar() },
    onError: (e) => toast((e as Error).message),
  })
  const ajustar = useMutation({
    mutationFn: (v: { nivel: GoogleAgenda['nivel']; equipeTudo: boolean }) => api.googleAgendaAjustar(v.nivel, v.equipeTudo),
    onSuccess: () => { toast('Ajuste salvo. A agenda de todos é refeita em alguns minutos.'); atualizar() },
    onError: (e) => toast((e as Error).message),
  })
  return (
    <div className="catalogo-pilha">
      {g.conectado ? <>
        <p className="google-agenda-estado" role="status"><span className="hv-dot" style={{ background: 'var(--success)' }} aria-hidden="true" /> Conectado{g.googleEmail ? <> como <b>{g.googleEmail}</b></> : null}. {quando(g.ultimoEnvioEm) ? `Último envio: ${quando(g.ultimoEnvioEm)}.` : 'Enviando os compromissos.'}</p>
        {g.ultimoErro && <p className="hv-error" role="alert">{g.ultimoErro}</p>}
        {saindo ? (
          <div className="catalogo-linha">
            <Button size="sm" variant="secondary" loading={desligar.isPending} onClick={() => desligar.mutate(true)}>Desconectar e apagar a agenda HiAdv</Button>
            <Button size="sm" variant="secondary" disabled={desligar.isPending} onClick={() => desligar.mutate(false)}>Desconectar e manter a agenda</Button>
            <Button size="sm" variant="ghost" onClick={() => setSaindo(false)}>Cancelar</Button>
          </div>
        ) : <div className="catalogo-linha"><Button size="sm" variant="secondary" onClick={() => setSaindo(true)}>Desconectar</Button></div>}
      </> : <>
        {g.ultimoErro && <p className="hv-error" role="alert">{g.ultimoErro}</p>}
        <div className="catalogo-linha"><Button size="sm" loading={conectar.isPending} onClick={() => conectar.mutate()}>Conectar Google Agenda</Button></div>
      </>}
      <p className="hv-hint">O HiAdv cria uma agenda “HiAdv” na sua conta e só mexe nela; seus outros compromissos ficam fora. Vão o tipo, {g.nivel === 'nome' ? 'o nome do cliente' : 'as iniciais do cliente'}, a data, o local e um link para o HiAdv. Laudo, CID, CPF e anotações nunca vão. Mudanças feitas no Google não voltam.</p>
      {g.souAdm && (
        <fieldset className="google-agenda-adm">
          <legend>Para o escritório (só ADM)</legend>
          <label className="hv-check"><input type="checkbox" checked={g.nivel === 'nome'} disabled={ajustar.isPending}
            onChange={(e) => ajustar.mutate({ nivel: e.target.checked ? 'nome' : 'iniciais', equipeTudo: g.equipeTudo })} /> Mostrar o nome completo do cliente no Google</label>
          <label className="hv-check"><input type="checkbox" checked={g.equipeTudo} disabled={ajustar.isPending}
            onChange={(e) => ajustar.mutate({ nivel: g.nivel, equipeTudo: e.target.checked })} /> Cada pessoa recebe os compromissos do escritório inteiro</label>
        </fieldset>
      )}
    </div>
  )
}

/** Agenda no Google: a conta Google da pessoa (na hora) e, como alternativa, o link de assinatura (em horas). */
export function AgendaNoGoogle() {
  const api = useApi()
  const { perfil } = useSessao()
  const toast = useToast()
  const q = useQuery({ queryKey: ['google-agenda', perfil?.escritorioId, perfil?.email], queryFn: () => api.googleAgenda(), enabled: !!perfil })
  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get('google')
    if (!r) return
    const msg: Record<string, string> = { ok: 'Google Agenda conectado. Os compromissos chegam em alguns minutos.', cancelado: 'Conexão cancelada no Google.', expirou: 'O pedido expirou. Tente conectar de novo.', permissao: 'O Google não liberou a agenda. Tente de novo e marque a permissão.', erro: 'Não deu para conectar agora. Tente de novo.' }
    toast(msg[r] ?? msg.erro)
    const u = new URL(window.location.href); u.searchParams.delete('google'); window.history.replaceState(null, '', u.toString())
  }, [toast])
  if (!q.data) return <LinkDeAssinatura />
  return (
    <div className="hv-panel-body catalogo-pilha">
      <ContaGoogle g={q.data} />
      <details className="google-agenda-link">
        <summary>Outra forma: link de assinatura, sem entrar no Google</summary>
        <LinkDeAssinatura />
      </details>
    </div>
  )
}
