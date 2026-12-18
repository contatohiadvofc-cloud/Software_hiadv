import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Button } from '../design/components/Button'
import { Field } from '../design/components/Field'
import { ForaDoHorario, useSessao } from '../lib/contexto'
import { CredencialInvalida, PrimeiroAcesso } from '../data/api'
import { regrasSenha, senhaPronta, TEXTO_REGRAS, type RegrasSenha } from '../data/senha'
import { Marca } from '../shell/Marca'
import { aplicarPreferencia, corDaBarra, lerPreferencia } from '../lib/tema'

type CampoLogin = 'email' | 'senha' | 'emailCriar' | 'mestra' | 'nova' | 'nova2'
const ID_CAMPO: Record<CampoLogin, string> = { email: 'login-email', senha: 'login-senha', emailCriar: 'criar-email', mestra: 'criar-mestra', nova: 'criar-nova', nova2: 'criar-nova2' }
/** Teclado certo no celular para e-mail: sem maiúscula automática nem corretor. */
export const ATRIBUTOS_EMAIL = { type: 'email', inputMode: 'email', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false } as const

/** Qual campo falta no "Entrar" (o primeiro vazio recebe o erro e o foco). */
export function faltaNoLogin(email: string, senha: string): { campo: 'email' | 'senha'; texto: string } | null {
  if (!email.trim()) return { campo: 'email', texto: 'Informe o seu e-mail.' }
  if (!senha) return { campo: 'senha', texto: 'Informe a sua senha.' }
  return null
}

function modoDemo() {
  if (import.meta.env.VITE_DEMO === '1') return true
  try { return sessionStorage.getItem('hiadv-modo-demo') === '1' } catch { return false }
}

/** Apresentação do HiAdv ao lado do login (no celular, uma faixa curta em cima). */
export const CHAMADA = 'Seus processos, prazos e peças sob controle.'
export const SUBCHAMADA = 'Gestão e fluxo jurídico para quem está construindo o próprio escritório.'
export const PONTOS = [
  'Controladoria: prazos, perícias e audiências no seu dia, com aviso antes do fatal.',
  'Peças a partir dos seus modelos, teses e jurisprudência da sua biblioteca.',
  'Casos andando por etapas, com a equipe no mesmo quadro.',
]

function Apresentacao() {
  return (
    <aside className="login-apresenta" aria-label="Sobre o HiAdv">
      <p className="login-chamada">{CHAMADA}</p>
      <p className="login-sub">{SUBCHAMADA}</p>
      <ul className="login-pontos">{PONTOS.map((t) => <li key={t}>{t}</li>)}</ul>
    </aside>
  )
}

export function Login() {
  const sessao = useSessao()
  const nav = useNavigate()
  const busca = useSearch({ strict: false }) as { volta?: string }
  const [modo, setModo] = useState<'entrar' | 'criar'>('entrar')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [mestra, setMestra] = useState('')
  const [nova, setNova] = useState('')
  const [nova2, setNova2] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  // Erro de um campo específico: aparece junto dele e o foco vai até ele.
  const [erroCampo, setErroCampo] = useState<{ campo: CampoLogin; texto: string } | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const regras = regrasSenha(nova, nova2, mestra)

  const irDepois = () => {
    const volta = busca.volta && busca.volta.startsWith('/') && !busca.volta.startsWith('//') ? busca.volta : '/seu-dia'
    nav({ to: volta, replace: true })
  }

  // O login é sempre escuro (visual aprovado): a barra de status acompanha e volta ao tema escolhido ao sair daqui.
  useEffect(() => { corDaBarra('dark'); return () => { aplicarPreferencia(lerPreferencia(), false) } }, [])

  // Quem já está logado não vê o login (Voltar do aparelho no Seu dia não cai aqui com a sessão aberta).
  useEffect(() => {
    if (sessao.estado === 'dentro') irDepois()
  }, [sessao.estado]) // eslint-disable-line react-hooks/exhaustive-deps

  function marcar(campo: CampoLogin, texto: string) {
    setErroCampo({ campo, texto })
    requestAnimationFrame(() => document.getElementById(ID_CAMPO[campo])?.focus())
  }
  const erroDe = (c: CampoLogin) => (erroCampo?.campo === c ? erroCampo.texto : undefined)

  // Prévia "Experimente": entra sozinho no escritório fictício.
  useEffect(() => {
    let pediu = false
    try { pediu = sessionStorage.getItem('hiadv-previa-entrar') === '1'; sessionStorage.removeItem('hiadv-previa-entrar') } catch { /* sem armazenamento */ }
    if (pediu && modoDemo()) sessao.entrar('ana@silvaprado.exemplo.br', 'demo').then(irDepois, () => {})
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setErro(null); setErroCampo(null)
    const falta = faltaNoLogin(email, senha)
    if (falta) { marcar(falta.campo, falta.texto); return }
    setEnviando(true)
    try {
      await sessao.entrar(email, senha)
      irDepois()
    } catch (x) {
      if (x instanceof ForaDoHorario) {
        // a mensagem já aparece no aviso do topo, com quando o acesso volta
      } else if (x instanceof PrimeiroAcesso) {
        setMestra(senha); setSenha(''); setModo('criar'); setInfo(x.message)
      } else {
        setErro(x instanceof CredencialInvalida ? x.message : (x as Error).message || 'Não foi possível entrar agora.')
        if (x instanceof CredencialInvalida) requestAnimationFrame(() => document.getElementById(ID_CAMPO.senha)?.focus())
      }
    } finally {
      setEnviando(false)
    }
  }

  async function criar(e: FormEvent) {
    e.preventDefault()
    setErro(null); setErroCampo(null)
    if (!email.trim()) { marcar('emailCriar', 'Informe o seu e-mail do escritório.'); return }
    if (!mestra) { marcar('mestra', 'Digite a senha mestra.'); return }
    if (!senhaPronta(regras)) { marcar(nova ? 'nova2' : 'nova', 'A nova senha ainda não cumpre todos os itens da lista.'); return }
    setEnviando(true)
    try {
      await sessao.criarSenha(email, mestra, nova)
      irDepois()
    } catch (x) {
      setErro((x as Error).message || 'Não foi possível salvar agora.')
    } finally {
      setEnviando(false)
    }
  }

  const abrirCriar = () => { setErro(null); setErroCampo(null); setInfo(null); setMestra(''); setModo('criar') }
  const voltar = () => { setErro(null); setErroCampo(null); setInfo(null); setNova(''); setNova2(''); setModo('entrar') }

  return (
    <div className="login" data-theme="dark">
      <Apresentacao />
      <div className="login-caixa">
        {!modoDemo() && <a className="voltar-site" href="/"><span aria-hidden="true">‹</span> Voltar ao site</a>}
        <Marca />
        <h1>{modo === 'entrar' ? 'Entrar no HiAdv' : 'Criar a sua senha'}</h1>
        {modoDemo() && <p className="login-demo">Prévia com dados fictícios. Use qualquer e-mail e a senha <b>demo</b>.</p>}
        {sessao.aviso && <p className="login-aviso" role="status">{sessao.aviso}</p>}
        {modo === 'entrar' ? (
          <>
            <form onSubmit={enviar} noValidate className="login-form">
              <Field label="E-mail" id={ID_CAMPO.email} name="email" {...ATRIBUTOS_EMAIL} enterKeyHint="next" autoComplete="username" value={email}
                onChange={(e) => { setEmail(e.target.value); if (erroCampo?.campo === 'email') setErroCampo(null) }} error={erroDe('email')} />
              <Field label="Senha" id={ID_CAMPO.senha} name="password" type="password" enterKeyHint="go" autoComplete="current-password" value={senha}
                onChange={(e) => { setSenha(e.target.value); if (erroCampo?.campo === 'senha') setErroCampo(null) }} error={erroDe('senha') ?? erro ?? undefined} />
              <Button type="submit" loading={enviando}>Entrar</Button>
            </form>
            <button type="button" className="login-link" onClick={abrirCriar}>Primeiro acesso ou esqueci a senha</button>
          </>
        ) : (
          <>
            {info && <p className="login-aviso" role="status">{info}</p>}
            <form onSubmit={criar} noValidate className="login-form">
              <Field label="E-mail" id={ID_CAMPO.emailCriar} name="email" {...ATRIBUTOS_EMAIL} enterKeyHint="next" autoComplete="username" value={email}
                onChange={(e) => setEmail(e.target.value)} error={erroDe('emailCriar')} />
              <Field label="Senha mestra" id={ID_CAMPO.mestra} type="password" enterKeyHint="next" autoComplete="off" value={mestra} onChange={(e) => setMestra(e.target.value)}
                hint="Recebida do Gestor do escritório." error={erroDe('mestra')} />
              <Field label="Nova senha pessoal" id={ID_CAMPO.nova} name="new-password" type="password" enterKeyHint="next" autoComplete="new-password" value={nova}
                onChange={(e) => setNova(e.target.value)} error={erroDe('nova')} />
              <Field label="Repita a nova senha" id={ID_CAMPO.nova2} type="password" enterKeyHint="go" autoComplete="new-password" value={nova2}
                onChange={(e) => setNova2(e.target.value)} error={erroDe('nova2') ?? erro ?? undefined} />
              <ul className="login-regras" aria-label="A nova senha precisa ter">
                {(Object.keys(TEXTO_REGRAS) as Array<keyof RegrasSenha>).map((k) => (
                  <li key={k} data-ok={regras[k] ? 'true' : undefined}>{TEXTO_REGRAS[k]}<span className="sr-only">{regras[k] ? ': cumprido' : ': falta'}</span></li>
                ))}
              </ul>
              <Button type="submit" loading={enviando}>Salvar e entrar</Button>
            </form>
            <button type="button" className="login-link" onClick={voltar}>Voltar para entrar</button>
          </>
        )}
        <p className="muted login-rodape">O acesso é liberado pelo Gestor do seu escritório.</p>
      </div>
    </div>
  )
}
