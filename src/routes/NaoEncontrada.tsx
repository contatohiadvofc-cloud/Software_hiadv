import { Link, useLocation } from '@tanstack/react-router'
import { Marca } from '../shell/Marca'

/** Endereço que não existe: explica e oferece caminhos (em vez de mandar para o login sem aviso). */
export function NaoEncontrada() {
  const loc = useLocation()
  const podeVoltar = typeof window !== 'undefined' && ((window.history.state as { __TSR_index?: number } | null)?.__TSR_index ?? 0) > 0
  return (
    <main className="nao-achou">
      <div>
        <Marca />
        <h1>Página não encontrada</h1>
        <p>O endereço <code>{loc.pathname}</code> não existe ou mudou de lugar. Confira o link ou siga por um destes caminhos.</p>
        <div className="nao-achou-acoes">
          <Link to="/seu-dia" replace className="hv-btn" data-variant="primary" data-size="md">Abrir o HiAdv</Link>
          <a href="/" className="hv-btn" data-variant="secondary" data-size="md">Ir para o site</a>
          {podeVoltar && <button type="button" className="hv-btn" data-variant="ghost" data-size="md" onClick={() => window.history.back()}>Voltar</button>}
        </div>
      </div>
    </main>
  )
}
