import { useEffect, useMemo, useState } from 'react'
import {
  acoesSelecao, alternarSelecao, casaBusca, comunidadeRegras, estaSilenciada, listaComunidades, primeiroNome, quandoCurto, resumo, type Comunidade,
} from '../data/conversas'
import { useSessao } from '../lib/contexto'
import { usePressionar } from '../lib/usePressionar'
import { AvatarComunidade, ConfirmarComunidade, useAcoesComunidade } from './ComunidadePainel'
import './conversas.css'

type ItemProps = {
  c: Comunidade; aberta: boolean; selecionando: boolean; marcada: boolean
  abrir: () => void; alternar: () => void; iniciarSelecao: () => void
}

function Item({ c, aberta, selecionando, marcada, abrir, alternar, iniciarSelecao }: ItemProps) {
  const { props, engolirClique } = usePressionar(iniciarSelecao)
  const muda = estaSilenciada(c.silenciadaAte)
  return (
    <li>
      <button type="button" className="cv-item" data-selecionada={marcada || undefined} aria-current={(!selecionando && aberta) || undefined} aria-pressed={selecionando ? marcada : undefined}
        {...props}
        onClick={() => { if (engolirClique()) return; if (selecionando) alternar(); else abrir() }}
        onKeyDown={(e) => { if (e.key === ' ' && e.shiftKey) { e.preventDefault(); iniciarSelecao() } }}>
        <span className="cv-sel-av">
          <AvatarComunidade c={c} />
          {selecionando && <i className="cv-sel-marca" data-on={marcada || undefined} aria-hidden="true">{marcada ? '✓' : ''}</i>}
        </span>
        <span className="cv-item-meio">
          <span className="cv-item-nome">{c.nome}{!c.ativa && <small className="cv-pausada">pausada</small>}{muda && <small className="cv-mudo" title="Notificações silenciadas" aria-label="notificações silenciadas">🔕</small>}{c.fixadaEm && <small className="cv-fixa" title="Fixada no topo" aria-label="fixada">📌</small>}</span>
          <span className="cv-item-prev" data-nao={c.naoLidas > 0 || undefined}>{c.ultima ? `${primeiroNome(c.ultima.autorNome ?? '')}: ${resumo(c.ultima)}` : (c.descricao ?? 'Nenhuma mensagem ainda')}</span>
        </span>
        <span className="cv-item-fim">
          {c.ultima && <time>{quandoCurto(c.ultima.criadoEm)}</time>}
          {c.naoLidas > 0 && <b className="cv-badge" data-mudo={muda || undefined} aria-label={`${c.naoLidas} não lidas`}>{c.naoLidas}</b>}
        </span>
      </button>
    </li>
  )
}

/** Lista de comunidades: abrir, segurar para selecionar várias (fixar, silenciar, sair, arquivar) e recuperar as que saiu ou foram arquivadas. */
export function ListaComunidades({ todas, termo, abertaId, abrir, carregando, aoMudarSelecao }: {
  todas: Comunidade[]; termo: string; abertaId: string | null; abrir: (id: string) => void; carregando: boolean; aoMudarSelecao?: (ativa: boolean) => void
}) {
  const { perfil } = useSessao()
  const acoes = useAcoesComunidade()
  const [selecao, setSelecao] = useState<Set<string> | null>(null)
  const [confirmar, setConfirmar] = useState<'sair' | 'arquivar' | null>(null)
  const [verOcultas, setVerOcultas] = useState(false)
  const [verArquivadas, setVerArquivadas] = useState(false)
  const casa = (c: Comunidade) => casaBusca(c.nome, termo) || casaBusca(c.descricao, termo)
  const visiveis = useMemo(() => listaComunidades(todas).filter(casa), [todas, termo]) // eslint-disable-line react-hooks/exhaustive-deps
  const ocultas = useMemo(() => listaComunidades(todas.filter((c) => !!c.ocultaEm), { ocultas: true }), [todas])
  const arquivadas = useMemo(() => listaComunidades(todas, { arquivadas: true, ocultas: true }).filter((c) => comunidadeRegras(c, perfil?.papel, !!perfil?.code).remover), [todas, perfil?.papel, perfil?.code])
  const escolhidas = useMemo(() => visiveis.filter((c) => selecao?.has(c.id)), [visiveis, selecao])
  const pode = acoesSelecao(escolhidas, perfil?.papel, !!perfil?.code)

  useEffect(() => { aoMudarSelecao?.(!!selecao) }, [selecao]) // eslint-disable-line react-hooks/exhaustive-deps
  // some da seleção o que deixou de existir na lista (saiu, arquivou); se esvaziar, volta ao normal
  useEffect(() => { if (selecao && selecao.size === 0) setSelecao(null) }, [selecao])
  useEffect(() => {
    if (!selecao) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelecao(null) }
    addEventListener('keydown', esc); return () => removeEventListener('keydown', esc)
  }, [selecao])

  const alternar = (id: string) => setSelecao((s) => alternarSelecao(s ?? new Set(), id))
  const ids = escolhidas.map((c) => c.id)

  return (
    <>
      {selecao && (
        <li className="cv-sel-barra"><div role="toolbar" aria-label="Ações para as comunidades selecionadas" className="cv-sel-barra-acoes">
          <button type="button" className="cv-icone-bt" aria-label="Cancelar seleção" onClick={() => setSelecao(null)}>×</button>
          <b aria-live="polite">{escolhidas.length} {escolhidas.length === 1 ? 'selecionada' : 'selecionadas'}</b>
          <span className="cv-sel-acoes">
            <button type="button" disabled={!pode.fixar} onClick={() => { void acoes.preferir(ids, { fixada: !pode.todasFixadas }); setSelecao(null) }}>{pode.todasFixadas ? 'Desafixar' : 'Fixar'}</button>
            <button type="button" disabled={!pode.silenciar} onClick={() => { void acoes.preferir(ids, { silenciar: pode.todasSilenciadas ? 'nao' : 'sempre' }); setSelecao(null) }}>{pode.todasSilenciadas ? 'Ligar som' : 'Silenciar'}</button>
            <button type="button" disabled={!pode.sair} onClick={() => setConfirmar('sair')}>Sair da comunidade</button>
            {pode.remover && <button type="button" data-perigo onClick={() => setConfirmar('arquivar')}>Arquivar</button>}
          </span>
        </div></li>
      )}
      {carregando && <li className="cv-vazio">Carregando…</li>}
      {visiveis.map((c) => (
        <Item key={c.id} c={c} aberta={abertaId === c.id} selecionando={!!selecao} marcada={!!selecao?.has(c.id)}
          abrir={() => abrir(c.id)} alternar={() => alternar(c.id)} iniciarSelecao={() => setSelecao((s) => alternarSelecao(s ?? new Set(), c.id))} />
      ))}
      {!selecao && ocultas.length > 0 && !termo && (
        <li className="cv-extra">
          <button type="button" className="gp-linha" aria-expanded={verOcultas} onClick={() => setVerOcultas((v) => !v)}>Comunidades que saí ({ocultas.length})</button>
          {verOcultas && <ul className="cv-extra-lista">{ocultas.map((c) => (
            <li key={c.id}><AvatarComunidade c={c} tam={32} /><span className="cv-extra-nome">{c.nome}</span><button type="button" onClick={() => void acoes.preferir([c.id], { ocultar: false })}>Entrar de novo</button></li>
          ))}</ul>}
        </li>
      )}
      {!selecao && arquivadas.length > 0 && !termo && (
        <li className="cv-extra">
          <button type="button" className="gp-linha" aria-expanded={verArquivadas} onClick={() => setVerArquivadas((v) => !v)}>Arquivadas ({arquivadas.length})</button>
          {verArquivadas && <ul className="cv-extra-lista">{arquivadas.map((c) => (
            <li key={c.id}><AvatarComunidade c={c} tam={32} /><span className="cv-extra-nome">{c.nome}</span><button type="button" onClick={() => void acoes.restaurar([c.id])}>Restaurar</button></li>
          ))}</ul>}
        </li>
      )}
      {!selecao && <li className="cv-dica" aria-hidden="true">Segure uma comunidade para selecionar várias.</li>}
      <ConfirmarComunidade aberto={confirmar === 'sair'} titulo="Sair das comunidades" rotulo="Sair da comunidade" aoFechar={() => setConfirmar(null)}
        texto={escolhidas.length === 1 ? `Sair de "${escolhidas[0]?.nome}"? Ela some da sua lista e dá para voltar depois.` : `Sair de ${escolhidas.length} comunidades? Elas somem da sua lista e dá para voltar depois.`}
        aoConfirmar={async () => { await acoes.sair(escolhidas); setSelecao(null) }} />
      <ConfirmarComunidade aberto={confirmar === 'arquivar'} titulo="Arquivar comunidades" rotulo="Arquivar" aoFechar={() => setConfirmar(null)}
        texto={escolhidas.length === 1 ? `Arquivar "${escolhidas[0]?.nome}" para todos os participantes? A gestão pode restaurar.` : `Arquivar ${escolhidas.length} comunidades para todos os participantes? A gestão pode restaurar.`}
        aoConfirmar={async () => { await acoes.arquivar(escolhidas); setSelecao(null) }} />
    </>
  )
}
