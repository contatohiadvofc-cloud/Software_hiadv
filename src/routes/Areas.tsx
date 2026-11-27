import { Carregando } from '../design/components/Carregando'
import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useAreas } from '../data/consultas'
import { Panel } from '../design/components/Panel'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { OfficeSwitcher } from '../shell/OfficeSwitcher'
import { Icone, TEXTO_SEM_AREAS, useNavegacao } from '../shell/Sidebar'
import { BARRA_INFERIOR, TITULO_GRUPO, type Grupo } from '../shell/navItens'

const GRUPOS: Grupo[] = ['principal', 'escritorio', 'ferramentas', 'conta']
const fixos = new Set<string>(BARRA_INFERIOR)
import { Button } from '../design/components/Button'
import { useSessao } from '../lib/contexto'
import { NovoCasoDialog } from './Cadastro'
import { usePermissoes } from '../lib/acessos'

/** "Mais" do celular: escritório em uso, áreas e todas as outras telas (no computador ficam na barra lateral). */
export function Areas() {
  const areas = useAreas()
  const { perfil } = useSessao()
  const itens = useNavegacao()
  const gestor = perfil?.papel === 'master' || !!perfil?.code
  const [novoCaso, setNovoCaso] = useState(false)
  const permissoes = usePermissoes()
  const veCasos = permissoes.pode('casos')
  const nav = useNavigate()
  return (
    <div className="pagina">
      <div className="pagina-cabeca">
        <h1>Mais</h1>
        {permissoes.pode('casos', 'criar') && <div className="pagina-acoes"><Button onClick={() => setNovoCaso(true)}>Novo caso</Button></div>}
      </div>
      <NovoCasoDialog aberto={novoCaso} aoFechar={() => setNovoCaso(false)}
        aoCriar={(_id, area) => { setNovoCaso(false); nav({ to: '/area/$slug', params: { slug: area } }) }} />
      <OfficeSwitcher />
      {veCasos && <Panel title="Áreas do escritório" labelId="mais-areas">
        {areas.isLoading && <Carregando painel texto="Carregando…" />}
        {areas.isError && <ErrorState onRetry={() => areas.refetch()} />}
        {areas.data?.length === 0 && <Empty title={TEXTO_SEM_AREAS}>O Gestor ativa as áreas do escritório em Configurações.</Empty>}
        {!!areas.data?.length && (
          <ul className="areas-lista">
            {areas.data.map((a) => (
              <li key={a.area}><Link to="/area/$slug" params={{ slug: a.area }} className="areas-item">{a.nome}<span aria-hidden="true">›</span></Link></li>
            ))}
          </ul>
        )}
        {gestor && (
          <div className="hv-panel-body">
            <Link to="/configuracoes" hash="areas-de-atuacao" className="areas-ligar">Ligar outra área (cível, bancário, penal…)</Link>
          </div>
        )}
      </Panel>}
      {GRUPOS.map((g) => {
        const lista = itens.filter((it) => it.grupo === g && !fixos.has(it.id))
        if (!lista.length) return null
        return (
          <Panel key={g} title={TITULO_GRUPO[g]} labelId={`mais-${g}`}>
            <ul className="areas-lista">
              {lista.map((it) => (
                <li key={it.id}><Link to={it.rota as never} className="areas-item"><Icone d={it.icone} tam={20} /><span className="areas-item-nome">{it.descricao ?? it.rotulo}</span><span aria-hidden="true">›</span></Link></li>
              ))}
            </ul>
          </Panel>
        )
      })}
    </div>
  )
}
