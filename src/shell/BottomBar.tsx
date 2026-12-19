import { Link, useLocation } from '@tanstack/react-router'
import { useMencoesNaoLidas, useNaoLidas } from '../data/consultas'
import { BARRA_INFERIOR, ICONES, itemDaBarra } from './navItens'
import { useNavegacao } from './Sidebar'

/** Barra inferior do celular: as 4 telas mais usadas e "Mais" com todo o resto. A busca fica no topo. */
export function BottomBar() {
  const nao = useNaoLidas()
  const menc = useMencoesNaoLidas()
  const loc = useLocation()
  const itens = useNavegacao()
  const atual = itemDaBarra(loc.pathname)
  const fixos = BARRA_INFERIOR.map((id) => itens.find((i) => i.id === id)).filter((i) => !!i)
  const icone = (d: string) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  return (
    <nav className="inferior" aria-label="Navegação do celular" style={{ gridTemplateColumns: `repeat(${fixos.length + 1}, 1fr)` }}>
      {fixos.map((it) => (
        <Link key={it.id} to={it.rota as never} className="inferior-item" aria-current={atual === it.id ? 'page' : undefined}>
          {icone(it.icone)}
          <span>{it.rotulo}</span>
          {it.id === 'conversas' && nao > 0 && <b className="inferior-badge" aria-label={`${nao} mensagens não lidas`}>{nao > 99 ? '99+' : nao}</b>}
          {it.id === 'caixa' && menc > 0 && <b className="inferior-badge" aria-label={`${menc} ${menc === 1 ? 'menção nova' : 'menções novas'}`}>{menc > 99 ? '99+' : menc}</b>}
        </Link>
      ))}
      <Link to="/areas" className="inferior-item" aria-current={atual === 'mais' ? 'page' : undefined}>
        {icone(ICONES.mais)}
        <span>Mais</span>
      </Link>
    </nav>
  )
}
