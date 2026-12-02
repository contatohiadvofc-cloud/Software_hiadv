import { createRoot } from 'react-dom/client'
import './mp.css'
import { ConfirmarCpf, MeuProcesso, SemLink } from './App'
import { criarEnvio, criarMpApi, criarRpc, tokenDoEndereco } from './dados'
import { lerEnv } from '../env'

const CHAVE = 'mp-token'
const raiz = createRoot(document.getElementById('mp')!)

function semLink() {
  raiz.render(<SemLink />)
}

async function iniciar() {
  let token = tokenDoEndereco(location.pathname, location.hash, location.search)
  if (token && token !== 'demo') {
    try { localStorage.setItem(CHAVE, token) } catch { /* sem armazenamento: segue só nesta visita */ }
  }
  if (!token) { try { token = localStorage.getItem(CHAVE) } catch { token = null } }
  // o link pessoal não fica no histórico nem aparece na barra de endereço
  if (location.pathname !== '/mp' || location.hash || location.search) history.replaceState(null, '', token === 'demo' ? '/mp#demo' : '/mp')
  if (!token) return semLink()
  if (token === 'demo') {
    const { criarMpDemo } = await import('./demo')
    raiz.render(<MeuProcesso api={criarMpDemo()} demo />)
    return
  }
  const env = lerEnv(import.meta.env)
  const rpc = criarRpc(env.supabaseUrl, env.supabaseKey)
  const base = token
  const chaveAparelho = `mp-aparelho:${base.slice(0, 16)}`
  let aparelho: string | null = null
  try { aparelho = localStorage.getItem(chaveAparelho) } catch { aparelho = null }
  const abrir = (ap: string | null) => raiz.render(<MeuProcesso api={criarMpApi(rpc, ap ? `${base}.${ap}` : base, criarEnvio(env.supabaseUrl, env.supabaseKey))} demo={false} />)
  // Primeiro acesso neste aparelho: confirma os 3 primeiros dígitos do CPF (o banco confere e devolve a chave do aparelho).
  let estado = 'ok'; let escritorio: string | null = null
  try {
    const s = (await rpc('mp_situacao', { p_token: aparelho ? `${base}.${aparelho}` : base })) as { estado?: string; escritorio?: string }
    estado = s?.estado ?? 'ok'; escritorio = s?.escritorio ?? null
  } catch { estado = 'ok' }
  if (estado !== 'verificar') return abrir(aparelho)
  raiz.render(<ConfirmarCpf escritorio={escritorio}
    verificar={async (cpf3) => (await rpc('mp_verificar', { p_token: base, p_cpf3: cpf3 })) as { ok: boolean; erro?: string; aparelho?: string }}
    aoConfirmar={(ap) => { try { localStorage.setItem(chaveAparelho, ap) } catch { /* sem armazenamento: vale só nesta visita */ } abrir(ap) }} />)
}
void iniciar()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // o app do cliente usa o mesmo service worker (arquivos do app guardados no aparelho; dados nunca)
  addEventListener('load', () => setTimeout(() => { navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {}) }, 2500), { once: true })
}
