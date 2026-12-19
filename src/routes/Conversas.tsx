import { RECURSO_CHAMADAS, RECURSO_VIDEO } from '../lib/recursos'
import { Carregando } from '../design/components/Carregando'
import { assumir, picos, proximaVelocidade, salvarVelocidade, soltar, tocarProximo, velocidadeSalva } from '../lib/audioPlayer'
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { useToast } from '../design/components/Toast'
import { Dialog } from '../design/components/Dialog'
import { Button } from '../design/components/Button'
import {
  INTERVALOS, LIMITE_AUDIO_SEG, linkWhatsApp, nomesComApelidos, dataHoraCompleta, trecho, eventoChamada, textoChamada, estaOnline, vistoTela, type EventoChamada, telefoneTela, type Contato, type PessoaEquipe, type ReuniaoPassada, LIMITE_CHAMADA, LIMITE_TEXTO, temLink, NOMES_AREAS, REACOES, contarReacoes, duracaoTela, formatoAudio, horaMensagem, iniciais, montarBlocos,
  primeiroNome, publicoComunidade, quandoCurto, resumo, tamanhoTela, tipoAnexo, tituloConversa, validarArquivo, validarComunidade,
  listaComunidades, naoLidasComunidades, casaBusca, semAcento, filtrarConversas, FILTROS_CONVERSA, acoesSelecaoConversas, alternarSelecao, LIMITE_ANEXOS_VEZ, type FiltroConversa,
  CORES_ETIQUETA, LIMITE_NOTA, LIMITE_NOME_ETIQUETA, validarEtiquetas, validarNota, ordenarHistorico, type Etiqueta, type Anexo, type Comunidade, type ComunidadeForm, type Conversa, type Mensagem, ehAviso, podeNoGrupo, corValida, estaSilenciada, LIMITE_APELIDO, LIMITE_EMAIL, validarContato,
} from '../data/conversas'
import { nomeLimpo } from '../data/clientes'
import { GrupoPainel } from './GrupoPainel'
import { ListaComunidades } from './ListaComunidades'
import { AvatarComunidade, ComunidadePainel } from './ComunidadePainel'
import { ContatoDialog } from './ContatoDialog'
import './conversas.css'
import { abrirChamada, useChamadaAtiva } from '../lib/chamadaAtiva'
import { abrirMicLimpo, type MicLimpo } from '../lib/audioLimpo'
import { usePressionar } from '../lib/usePressionar'
import { usePermissoes } from '../lib/acessos'
import { ConfirmarComunidade } from './ComunidadePainel'
import { SONS, lerPrefs, marcarAberta, salvarPrefs, tocar, type PrefsAvisos } from '../lib/avisos'
import { TextoComMencao } from '../design/components/TextoComMencao'
import { useMencionar, usePessoasMencao } from '../lib/mencionar'
import type { PessoaMencao } from '../data/mencoes'

type Sel = { tipo: 'conv'; id: string } | { tipo: 'com'; id: string } | { tipo: 'pessoa'; id: string } | { tipo: 'contato'; id: string } | { tipo: 'novo-contato'; id: '' } | null
type Aba = 'equipe' | 'comunidades' | 'contatos'

const I = {
  busca: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  novo: 'M12 5v14M5 12h14',
  voltar: 'M15 18l-6-6 6-6',
  clipe: 'M21.4 11.1l-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5',
  mic: 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3',
  enviar: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
  fone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z',
  video: 'M23 7l-7 5 7 5zM14 5H3a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z',
  escudo: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  responder: 'M9 17l-5-5 5-5M4 12h11a5 5 0 0 1 5 5v2',
  lixo: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6',
  fechar: 'M18 6 6 18M6 6l12 12',
  play: 'M7 4v16l13-8z',
  pausa: 'M7 4h4v16H7zM14 4h4v16h-4z',
  arquivo: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
  grupo: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  predio: 'M3 21h18M5 21V7l7-4 7 4v14M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4',
  parar: 'M7 7h10v10H7z',
  relogio: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  sino: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  texto: 'M4 6h16M4 12h16M4 18h10',
  balao: 'M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.2A8.4 8.4 0 1 1 21 11.5z',
  agenda: 'M4 4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM7 17a5 5 0 0 1 10 0',
  telefone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z',
  lapis: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  megafone: 'M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13',
}
export function Ic({ d, t = 20 }: { d: string; t?: number }) {
  return <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
}

function Avatar({ nome, tipo, tam = 44, online, emoji, cor }: { nome: string; tipo?: 'equipe' | 'grupo' | 'comunidade' | 'pessoa'; tam?: number; online?: boolean; emoji?: string | null; cor?: string | null }) {
  const icone = tipo === 'equipe' ? I.predio : tipo === 'grupo' ? I.grupo : null
  return (
    <span className="cv-av" data-tipo={tipo ?? 'pessoa'} style={{ width: tam, height: tam, fontSize: tam * 0.36, ...(corValida(cor) ? { background: cor, color: '#fff' } : {}) }} aria-hidden="true">
      {emoji ? <span style={{ fontSize: tam * 0.5 }}>{emoji}</span> : icone ? <Ic d={icone} t={tam * 0.46} /> : iniciais(nome)}
      {online !== undefined && <i className="cv-presenca" data-on={online || undefined} />}
    </span>
  )
}

/** Tempo para desfazer o apagar antes de ir ao servidor. */
const ESPERA_DESFAZER_MS = 6000

// ---------- página ----------
export function Conversas() {
  const api = useApi()
  const qc = useQueryClient()
  const { perfil } = useSessao()
  const eu = perfil?.email ?? ''
  const [aba, setAba] = useState<Aba>(() => (new URLSearchParams(location.search).get('aba') === 'comunidades' ? 'comunidades' : 'equipe'))
  const params = new URLSearchParams(location.search)
  const [sel, setSel] = useState<Sel>(() => (params.get('c') ? { tipo: 'conv', id: params.get('c')! } : null))
  const [atender] = useState(() => params.get('atender'))
  const [ajustes, setAjustes] = useState(false)
  const [busca, setBusca] = useState('')
  const [nova, setNova] = useState(false)
  const [moderar, setModerar] = useState<Comunidade | 'nova' | null>(null)
  const convs = useQuery({ queryKey: ['chat-lista', perfil?.escritorioId], queryFn: () => api.chatLista(), refetchInterval: 20000 })
  const coms = useQuery({ queryKey: ['com-lista'], queryFn: () => api.comLista(), refetchInterval: 30000 })
  const pessoas = useQuery({ queryKey: ['chat-pessoas', perfil?.escritorioId], queryFn: () => api.chatPessoas(), refetchInterval: 60_000 })
  const contatos = useQuery({ queryKey: ['contatos', perfil?.escritorioId], queryFn: () => api.contatoLista(), staleTime: 60000 })
  const nomes = useMemo(() => nomesComApelidos(pessoas.data ?? [], contatos.data ?? []), [pessoas.data, contatos.data])
  const naoEquipe = (convs.data ?? []).reduce((s, c) => s + c.naoLidas, 0)
  const naoCom = naoLidasComunidades(coms.data ?? [])
  const souModerador = !!perfil?.code

  // abre a primeira conversa no computador, para a tela não ficar vazia
  useEffect(() => {
    if (sel || innerWidth < 900) return
    if (aba === 'equipe' && convs.data?.[0]) setSel({ tipo: 'conv', id: convs.data[0].id })
    const primeiraCom = listaComunidades(coms.data ?? [])[0]
    if (aba === 'comunidades' && primeiraCom) setSel({ tipo: 'com', id: primeiraCom.id })
  }, [aba, convs.data, coms.data, sel])

  const termo = busca.trim().toLowerCase()
  const termoBusca = useDeferredValue(termo)
  const [filtro, setFiltro] = useState<FiltroConversa>('todas')
  const achados = useQuery({ queryKey: ['chat-busca', termoBusca], queryFn: () => api.chatBuscar(termoBusca), enabled: aba === 'equipe' && termoBusca.length >= 3, staleTime: 30_000 })
  // busca sem acento; ao buscar, as arquivadas também aparecem (como no WhatsApp)
  const listaConv = filtrarConversas(convs.data ?? [], termo && filtro !== 'arquivadas' ? 'todas' : filtro, (c) => casaBusca(tituloConversa(c, eu, nomes), termo))
    .concat(termo && filtro !== 'arquivadas' ? (convs.data ?? []).filter((c) => c.arquivadaEm && casaBusca(tituloConversa(c, eu, nomes), termo)) : [])
  const arquivadasN = (convs.data ?? []).filter((c) => c.arquivadaEm).length
  const listaCom = listaComunidades(coms.data ?? []).filter((c) => casaBusca(c.nome, termo))
  const conv = sel?.tipo === 'conv' ? convs.data?.find((c) => c.id === sel.id) : undefined
  const comu = sel?.tipo === 'com' ? coms.data?.find((c) => c.id === sel.id) : undefined

  return (
    <div className="cv" data-aberta={sel ? 'sim' : undefined}>
      <aside className="cv-lado" aria-label="Lista de conversas">
        <div className="cv-lado-cabeca">
          <h1>Conversas</h1>
          <button type="button" className="cv-icone-bt cv-sino" aria-label="Sons e avisos" title="Sons e avisos" onClick={() => setAjustes(true)}><Ic d={I.sino} /></button>
          {aba === 'equipe'
            ? <button type="button" className="cv-icone-bt" aria-label="Nova conversa" title="Nova conversa" onClick={() => setNova(true)}><Ic d={I.novo} /></button>
            : aba === 'contatos'
            ? <button type="button" className="cv-icone-bt" aria-label="Novo contato externo" title="Novo contato" onClick={() => setSel({ tipo: 'novo-contato', id: '' })}><Ic d={I.novo} /></button>
            : souModerador && <button type="button" className="cv-icone-bt" aria-label="Nova comunidade" title="Nova comunidade" onClick={() => setModerar('nova')}><Ic d={I.novo} /></button>}
        </div>
        <div className="cv-abas" role="tablist" aria-label="Tipo de conversa">
          <button type="button" role="tab" aria-selected={aba === 'equipe'} onClick={() => { setAba('equipe'); setSel(null) }}>Equipe{naoEquipe > 0 && <b className="cv-badge">{naoEquipe}</b>}</button>
          <button type="button" role="tab" aria-selected={aba === 'comunidades'} onClick={() => { setAba('comunidades'); setSel(null) }}>Comunidades{naoCom > 0 && <b className="cv-badge">{naoCom}</b>}</button>
          <button type="button" role="tab" aria-selected={aba === 'contatos'} onClick={() => { setAba('contatos'); setSel(null) }}>Contatos</button>
        </div>
        <label className="cv-busca"><Ic d={I.busca} t={17} /><input placeholder={aba === 'equipe' ? 'Buscar conversa ou o que foi dito' : aba === 'contatos' ? 'Buscar nome ou número' : 'Buscar comunidade'} aria-label="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} /></label>
        <ul className="cv-lista">
          {aba === 'equipe' && convs.isLoading && <li><Carregando avatar linhas={4} /></li>}
          {aba === 'equipe' && convs.isError && <li className="cv-vazio">Não deu para carregar as conversas. <button type="button" className="cv-link" onClick={() => convs.refetch()}>Tentar novamente</button></li>}
          {aba === 'equipe' && convs.isSuccess && (
            <ListaEquipe lista={listaConv} eu={eu} nomes={nomes} pessoas={pessoas.data ?? []} abertaId={sel?.tipo === 'conv' ? sel.id : null}
              abrir={(id) => setSel({ tipo: 'conv', id })} aoFechar={(id) => { if (sel?.tipo === 'conv' && sel.id === id) setSel(null) }}
              filtro={filtro} setFiltro={setFiltro} arquivadasN={arquivadasN} buscando={!!termo} />
          )}
          {aba === 'equipe' && convs.isSuccess && listaConv.length === 0 && !(termo.length >= 3) && <li className="cv-vazio">{termo ? 'Nenhuma conversa com esse nome.' : filtro === 'nao-lidas' ? 'Tudo lido por aqui.' : filtro === 'arquivadas' ? 'Nenhuma conversa arquivada.' : filtro === 'grupos' ? 'Nenhum grupo ainda.' : 'Nenhuma conversa ainda.'}</li>}
          {aba === 'equipe' && termo.length >= 3 && (
            <>
              <li className="cv-sep">Mensagens e áudios com “{busca.trim()}”</li>
              {achados.isFetching && !achados.data && <li className="cv-vazio">Procurando no histórico…</li>}
              {achados.data?.map((r) => {
                const conversa = convs.data?.find((c) => c.id === r.conversaId)
                const onde = conversa ? tituloConversa(conversa, eu, nomes) : (r.titulo ?? 'Conversa')
                const falado = !semAcento(r.texto ?? '').includes(semAcento(termo)) && !!r.transcricao
                return (
                  <li key={r.id}>
                    <button type="button" className="cv-item cv-achado" onClick={() => setSel({ tipo: 'conv', id: r.conversaId })}>
                      <span className="cv-item-meio">
                        <span className="cv-item-nome">{onde}<small>{dataHoraCompleta(r.criadoEm)}</small></span>
                        <span className="cv-achado-txt">{r.autor === eu ? 'Você' : primeiroNome(nomes.get(r.autor) ?? r.autor)}{r.reuniaoId ? ' (na chamada)' : falado ? ' (áudio)' : ''}: {trecho(falado ? r.transcricao! : (r.texto ?? ''), busca.trim())}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
              {achados.isSuccess && achados.data.length === 0 && <li className="cv-vazio">Nada encontrado no que foi escrito ou falado (áudios transcritos).</li>}
            </>
          )}
          {aba === 'comunidades' && coms.isLoading && <li><Carregando avatar linhas={4} /></li>}
          {aba === 'comunidades' && coms.isSuccess && <ListaComunidades todas={coms.data ?? []} termo={termo} abertaId={sel?.tipo === 'com' ? sel.id : null} abrir={(id) => setSel({ tipo: 'com', id })} carregando={false} />}
          {aba === 'comunidades' && coms.isSuccess && listaCom.length === 0 && (coms.data ?? []).every((c) => !c.ocultaEm && !c.arquivadaEm) && (
            <li className="cv-vazio">{termo ? 'Nenhuma comunidade com esse nome.' : 'As comunidades do HiAdv reúnem os Gestores de todos os escritórios, por área. Elas aparecem aqui assim que forem abertas para o seu perfil.'}</li>
          )}
          {aba === 'contatos' && <ListaContatos termo={termo} eu={eu} pessoas={pessoas.data ?? []} contatos={contatos.data ?? []} nomes={nomes} sel={sel} escolher={setSel} />}
        </ul>
      </aside>

      <section className="cv-conversa" aria-label="Conversa aberta">
        {conv && <ConversaEquipe key={conv.id} c={conv} eu={eu} nomes={nomes} pessoas={pessoas.data ?? []} contatos={contatos.data ?? []} voltar={() => setSel(null)} atender={atender} conversarCom={(email) => { void api.chatDireta(email).then((id) => { qc.invalidateQueries({ queryKey: ['chat-lista'] }); setSel({ tipo: 'conv', id }) }) }} />}
        {comu && <ConversaComunidade key={comu.id} c={comu} eu={eu} voltar={() => setSel(null)} moderar={() => setModerar(comu)} />}
        {(sel?.tipo === 'pessoa' || sel?.tipo === 'contato' || sel?.tipo === 'novo-contato') && (
          <PainelContato key={sel.tipo + sel.id} sel={sel} eu={eu} pessoas={pessoas.data ?? []} contatos={contatos.data ?? []} nomes={nomes}
            voltar={() => setSel(null)} abrirConversa={(id) => { setAba('equipe'); setSel({ tipo: 'conv', id }) }} aoSalvar={(id) => setSel({ tipo: 'contato', id })} />
        )}
        {!conv && !comu && !(sel?.tipo === 'pessoa' || sel?.tipo === 'contato' || sel?.tipo === 'novo-contato') && aba !== 'contatos' && (
          <div className="cv-nada">
            <span className="cv-nada-pasta" aria-hidden="true"><i /><b><Ic d={aba === 'equipe' ? I.grupo : I.megafone} t={30} /></b></span>
            <h2>{aba === 'equipe' ? 'Converse com a sua equipe' : 'Comunidades HiAdv'}</h2>
            <p>{aba === 'equipe' ? 'Texto, áudio e arquivos, só com quem é do seu escritório.' : 'Troque experiência com Gestores de outros escritórios, por área de atuação.'}</p>
            {aba === 'equipe' && <Button onClick={() => setNova(true)}>Nova conversa</Button>}
          </div>
        )}
        {aba === 'contatos' && !sel && (
          <div className="cv-nada">
            <span className="cv-nada-pasta" aria-hidden="true"><i /><b><Ic d={I.agenda} t={30} /></b></span>
            <h2>Contatos do escritório</h2>
            <p>Dê a cada pessoa da equipe o nome que todos reconhecem e guarde números de fora (peritos, agências do INSS, parceiros) para ligar ou chamar no WhatsApp direto daqui.</p>
            <Button onClick={() => setSel({ tipo: 'novo-contato', id: '' })}>Novo contato</Button>
          </div>
        )}
      </section>

      {ajustes && <AjustesAvisos aoFechar={() => setAjustes(false)} />}
      {nova && <NovaConversa eu={eu} aoAbrir={(id) => { setNova(false); setSel({ tipo: 'conv', id }) }} aoFechar={() => setNova(false)} />}
      {moderar && <Moderacao c={moderar === 'nova' ? null : moderar} aoFechar={() => setModerar(null)} />}
    </div>
  )
}

// ---------- lista de conversas da equipe (padrão WhatsApp: segurar para selecionar, fixar, silenciar, arquivar, apagar, filtros) ----------
function ItemConversa({ c, titulo, prev, online, aberta, selecionando, marcada, abrir, alternar, iniciarSelecao }: {
  c: Conversa; titulo: string; prev: string; online?: boolean; aberta: boolean; selecionando: boolean; marcada: boolean
  abrir: () => void; alternar: () => void; iniciarSelecao: () => void
}) {
  const { props, engolirClique } = usePressionar(iniciarSelecao)
  const muda = estaSilenciada(c.silenciadaAte)
  return (
    <li>
      <button type="button" className="cv-item" data-selecionada={marcada || undefined} aria-current={(!selecionando && aberta) || undefined} aria-pressed={selecionando ? marcada : undefined}
        {...props}
        onClick={() => { if (engolirClique()) return; if (selecionando) alternar(); else abrir() }}
        onKeyDown={(e) => { if (e.key === ' ' && e.shiftKey) { e.preventDefault(); iniciarSelecao() } }}>
        <span className="cv-sel-av">
          <Avatar nome={titulo} tipo={c.tipo === 'direta' ? 'pessoa' : c.tipo} emoji={c.icone} cor={c.cor} online={online} />
          {selecionando && <i className="cv-sel-marca" data-on={marcada || undefined} aria-hidden="true">{marcada ? '✓' : ''}</i>}
        </span>
        <span className="cv-item-meio">
          <span className="cv-item-nome">{titulo}{muda && <small className="cv-mudo" title="Notificações silenciadas" aria-label="notificações silenciadas">🔕</small>}{c.arquivadaEm && <small className="cv-pausada">arquivada</small>}</span>
          <span className="cv-item-prev" data-nao={c.naoLidas > 0 || undefined}>{prev}</span>
        </span>
        <span className="cv-item-fim">
          {c.ultima && <time>{quandoCurto(c.ultima.criadoEm)}</time>}
          {c.naoLidas > 0 && <b className="cv-badge" data-mudo={muda || undefined} aria-label={`${c.naoLidas} não lidas`}>{c.naoLidas}</b>}
          {c.fixadaEm && c.naoLidas === 0 && <span className="cv-fixa" role="img" aria-label="fixada">📌</span>}
        </span>
      </button>
    </li>
  )
}

function ListaEquipe({ lista, eu, nomes, pessoas, abertaId, abrir, aoFechar, filtro, setFiltro, arquivadasN, buscando }: {
  lista: Conversa[]; eu: string; nomes: Map<string, string>; pessoas: PessoaEquipe[]; abertaId: string | null
  abrir: (id: string) => void; aoFechar: (id: string) => void; filtro: FiltroConversa; setFiltro: (f: FiltroConversa) => void; arquivadasN: number; buscando: boolean
}) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const [selecao, setSelecao] = useState<Set<string> | null>(null)
  const [confirmar, setConfirmar] = useState(false)
  const escolhidas = lista.filter((c) => selecao?.has(c.id))
  const pode = acoesSelecaoConversas(escolhidas)
  useEffect(() => { if (selecao && selecao.size === 0) setSelecao(null) }, [selecao])
  useEffect(() => {
    if (!selecao) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelecao(null) }
    addEventListener('keydown', esc); return () => removeEventListener('keydown', esc)
  }, [selecao])
  const recarregar = () => qc.invalidateQueries({ queryKey: ['chat-lista'] })
  async function emTodas(ids: string[], fazer: (id: string) => Promise<void>) {
    try { for (const id of ids) await fazer(id) } catch (e) { toast((e as Error).message, 'danger') }
    await recarregar()
  }
  const ids = escolhidas.map((c) => c.id)
  const nomeDe = (c: Conversa) => tituloConversa(c, eu, nomes)
  const rotulo = (n: number, um: string, varios: string) => (n === 1 ? um : varios)
  async function arquivar(lista: string[], sim: boolean) {
    setSelecao(null)
    await emTodas(lista, (id) => api.chatArquivar(id, sim))
    if (sim) { lista.forEach(aoFechar); toast(rotulo(lista.length, 'Conversa arquivada.', `${lista.length} conversas arquivadas.`), 'neutral', { rotulo: 'Desfazer', fazer: () => void emTodas(lista, (id) => api.chatArquivar(id, false)) }) }
    else toast(rotulo(lista.length, 'Conversa desarquivada.', `${lista.length} conversas desarquivadas.`))
  }
  async function apagar() {
    const lista = ids
    setSelecao(null)
    await emTodas(lista, (id) => api.chatPreferencia(id, { ocultar: true }))
    lista.forEach(aoFechar)
    toast(rotulo(lista.length, 'Conversa apagada da sua lista.', `${lista.length} conversas apagadas da sua lista.`), 'neutral', { rotulo: 'Desfazer', fazer: () => void emTodas(lista, (id) => api.chatPreferencia(id, { ocultar: false })) })
  }
  return (
    <>
      {selecao ? (
        <li className="cv-sel-barra"><div className="cv-sel-barra-in" role="toolbar" aria-label="Ações para as conversas selecionadas">
          <button type="button" className="cv-icone-bt" aria-label="Cancelar seleção" onClick={() => setSelecao(null)}><Ic d={I.fechar} t={18} /></button>
          <b aria-live="polite">{escolhidas.length} {rotulo(escolhidas.length, 'selecionada', 'selecionadas')}</b>
          <span className="cv-sel-acoes">
            <button type="button" disabled={!pode.fixar} onClick={() => { setSelecao(null); void emTodas(ids, (id) => api.chatPreferencia(id, { fixada: !pode.todasFixadas })) }}>{pode.todasFixadas ? 'Desafixar' : 'Fixar'}</button>
            <button type="button" disabled={!pode.silenciar} onClick={() => { setSelecao(null); void emTodas(ids, (id) => api.chatPreferencia(id, { silenciar: pode.todasSilenciadas ? 'nao' : 'sempre' })).then(() => toast(pode.todasSilenciadas ? 'Notificações ligadas.' : 'Silenciada.')) }}>{pode.todasSilenciadas ? 'Ligar som' : 'Silenciar'}</button>
            <button type="button" disabled={!pode.arquivar} onClick={() => void arquivar(ids, !pode.todasArquivadas)}>{pode.todasArquivadas ? 'Desarquivar' : 'Arquivar'}</button>
            <button type="button" data-perigo disabled={!pode.apagar} title={pode.apagar ? undefined : 'A conversa da equipe toda não pode ser apagada'} onClick={() => setConfirmar(true)}>Apagar</button>
          </span>
        </div></li>
      ) : !buscando && (
        <li className="cv-filtros-li"><div className="cv-filtros" role="group" aria-label="Filtrar conversas">
          {FILTROS_CONVERSA.filter((f) => f.id !== 'arquivadas' || arquivadasN > 0 || filtro === 'arquivadas').map((f) => (
            <button key={f.id} type="button" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>{f.rotulo}{f.id === 'arquivadas' && arquivadasN > 0 ? ` (${arquivadasN})` : ''}</button>
          ))}
        </div></li>
      )}
      {lista.map((c) => {
        const titulo = nomeDe(c)
        const prev = `${c.ultima && c.tipo !== 'direta' && c.ultima.autor !== eu && c.ultima.autor !== 'sistema' ? `${primeiroNome(nomes.get(c.ultima.autor) ?? c.ultima.autor)}: ` : c.ultima?.autor === eu ? 'Você: ' : ''}${resumo(c.ultima)}`
        return (
          <ItemConversa key={c.id} c={c} titulo={titulo} prev={prev} aberta={abertaId === c.id} selecionando={!!selecao} marcada={!!selecao?.has(c.id)}
            online={c.tipo === 'direta' ? estaOnline(pessoas.find((x) => x.email !== eu && c.membros.includes(x.email))?.vistoEm) : undefined}
            abrir={() => abrir(c.id)} alternar={() => setSelecao((x) => alternarSelecao(x ?? new Set(), c.id))}
            iniciarSelecao={() => setSelecao((x) => (x?.has(c.id) ? x : new Set([...(x ?? []), c.id])))} />
        )
      })}
      {!selecao && lista.length > 1 && <li className="cv-dica" aria-hidden="true">Segure uma conversa para selecionar várias.</li>}
      <ConfirmarComunidade aberto={confirmar} titulo={rotulo(escolhidas.length, 'Apagar conversa', 'Apagar conversas')} rotulo="Apagar" aoFechar={() => setConfirmar(false)}
        texto={`${escolhidas.length === 1 ? `"${nomeDe(escolhidas[0]!)}" sai` : `${escolhidas.length} conversas saem`} só da sua lista. As mensagens continuam guardadas para quem participa e a conversa volta quando chegar mensagem nova.`}
        aoConfirmar={apagar} />
    </>
  )
}

// ---------- conversa da equipe ----------
function ConversaEquipe({ c, eu, nomes, pessoas, contatos, voltar, atender, conversarCom }: { c: Conversa; eu: string; nomes: Map<string, string>; pessoas: PessoaEquipe[]; contatos: Contato[]; voltar: () => void; atender?: string | null; conversarCom: (email: string) => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const papel = useSessao().perfil?.papel
  const gestor = papel === 'master' || papel === 'code'
  const ativaGlobal = useChamadaAtiva()
  const chamada = ativaGlobal?.conversa === c.id ? ativaGlobal : null
  // permissões do escritório (src/data/permissoes.ts): ligar exige Chamadas/criar; escrever exige Conversas/criar
  const permissoes = usePermissoes()
  const podeLigar = RECURSO_CHAMADAS && permissoes.pode('chamadas', 'criar')
  const podeEscrever = permissoes.pode('conversas', 'criar')
  const [historico, setHistorico] = useState(false)
  const [dadosGrupo, setDadosGrupo] = useState(false)
  const grupo = useQuery({ queryKey: ['grupo', c.id], queryFn: () => api.grupoInfo(c.id), enabled: c.tipo === 'grupo' })
  const podeGrupo = grupo.data ? podeNoGrupo(grupo.data) : null
  const ativa = useQuery({ queryKey: ['reuniao', c.id], queryFn: () => api.reuniaoAtiva(c.id), refetchInterval: 15000, enabled: RECURSO_CHAMADAS })
  const titulo = tituloConversa(c, eu, nomes)
  const setChamada = (x: { id: string; video: boolean }) => abrirChamada({ ...x, titulo, conversa: c.id, eu: { email: eu, nome: nomes.get(eu) ?? eu } })
  // @ só chama quem está na conversa (no grupo da equipe, todos)
  const mencionaveis = usePessoasMencao(c.tipo === 'equipe' ? null : c.membros)
  const mencionar = useMencionar()
  // veio do aviso "Atender": entra direto na chamada
  const atendida = useRef(false)
  useEffect(() => {
    if (atender && !atendida.current && ativa.data?.id === atender) { atendida.current = true; setChamada({ id: ativa.data.id, video: RECURSO_VIDEO && ativa.data.video }) }
  }, [atender, ativa.data]) // eslint-disable-line react-hooks/exhaustive-deps -- só reage ao "Atender" e à chamada ativa; setChamada é recriada a cada render
  useEffect(() => { marcarAberta(c.id); return () => marcarAberta(null) }, [c.id])
  const passadas = useQuery({ queryKey: ['reunioes', c.id], queryFn: () => api.reuniaoHistorico(c.id), refetchInterval: 15000, enabled: RECURSO_CHAMADAS })
  const eventos = useMemo(() => (passadas.data ?? []).map((r) => eventoChamada(r, eu)), [passadas.data, eu])
  const outro = c.tipo === 'direta' ? pessoas.find((x) => x.email !== eu && c.membros.includes(x.email)) : undefined
  const online = pessoas.filter((x) => x.email !== eu && estaOnline(x.vistoEm)).length
  const sub = c.tipo === 'equipe' ? (online ? `Toda a equipe · ${online} online` : 'Toda a equipe do escritório')
    : c.tipo === 'grupo' ? c.membros.map((m) => primeiroNome(nomes.get(m) ?? m)).join(', ')
    : vistoTela(outro?.vistoEm)
  async function ligar(video: boolean) {
    video = RECURSO_VIDEO && video
    try { const id = await api.reuniaoIniciar(c.id, video); setChamada({ id, video }); qc.invalidateQueries({ queryKey: ['reuniao', c.id] }) }
    catch (e) { toast((e as Error).message, 'danger') }
  }
  return (
    <>
      <Fio
        chave={['chat-msgs', c.id]} titulo={titulo} subtitulo={sub} avatar={<Avatar nome={titulo} tipo={c.tipo === 'direta' ? 'pessoa' : c.tipo} tam={40} emoji={c.icone} cor={c.cor} />}
        voltar={voltar} eu={eu} mostrarAutor={c.tipo !== 'direta'} nomeDe={(m) => nomes.get(m.autor) ?? m.autor}
        carregar={() => api.chatMensagens(c.id)} mencionaveis={mencionaveis}
        enviar={(t, a, r) => api.chatEnviar(c.id, t, a, r).then(() => { if (t) void mencionar({ origem: 'conversa', origemId: c.id, titulo: c.tipo === 'direta' ? 'Conversa direta' : titulo, texto: t }, { silencioso: true }) })}
        reagir={(id, e) => api.chatReagir(id, e)} apagar={(id) => api.chatApagar(id)} podeApagar={(m) => m.autor === eu || (gestor && c.tipo !== 'direta')}
        lido={() => api.chatLido(c.id).then(() => qc.invalidateQueries({ queryKey: ['chat-lista'] }))}
        assinar={(fn) => api.chatAssinar(c.id, fn)} onde="chat" pasta={c.id} permite={{ anexos: true, audios: true, postar: true }}
        chamadas={eventos} nomePessoa={(e) => nomes.get(e) ?? e}
        aoEntrarChamada={ativa.data ? () => setChamada({ id: ativa.data!.id, video: RECURSO_VIDEO && ativa.data!.video }) : undefined}
        bloqueio={!podeEscrever ? 'Seu acesso a Conversas é só para leitura. Peça ao gestor do escritório para liberar o envio.' : podeGrupo && !podeGrupo.enviar ? 'Só administradores podem enviar mensagens neste grupo.' : undefined}
        aoTocarTitulo={c.tipo !== 'equipe' ? () => setDadosGrupo(true) : undefined}
        acoes={<>
          {c.tipo !== 'equipe' && <button type="button" className="cv-icone-bt cv-so-pc" aria-label={c.tipo === 'grupo' ? 'Dados do grupo' : 'Dados do contato'} title={c.tipo === 'grupo' ? 'Dados do grupo' : 'Dados do contato'} onClick={() => setDadosGrupo(true)}><Ic d="M12 8h.01M11 12h1v4h1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" /></button>}
          {RECURSO_CHAMADAS && <button type="button" className="cv-icone-bt" aria-label="Chamadas anteriores e transcrições" title="Chamadas anteriores" onClick={() => setHistorico(true)}><Ic d={I.relogio} /></button>}
          {podeLigar && <button type="button" className="cv-icone-bt" aria-label="Chamada de voz" title="Chamada de voz" onClick={() => ligar(false)}><Ic d={I.fone} /></button>}
          {podeLigar && RECURSO_VIDEO && <button type="button" className="cv-icone-bt" aria-label="Chamada de vídeo" title="Chamada de vídeo" onClick={() => ligar(true)}><Ic d={I.video} /></button>}
        </>}
        faixa={RECURSO_CHAMADAS && ativa.data && !chamada ? (
          <div className="cv-faixa-chamada">
            <span><i className="cv-pulso" aria-hidden="true" />{ativa.data.video ? 'Chamada de vídeo' : 'Chamada de voz'} em andamento · {ativa.data.participantes.map((p) => primeiroNome(nomes.get(p) ?? p)).join(', ')}</span>
            {ativa.data.participantes.length >= LIMITE_CHAMADA && !ativa.data.participantes.includes(eu)
              ? <button type="button" disabled title={`A chamada comporta até ${LIMITE_CHAMADA} pessoas por vez`}>Cheia ({LIMITE_CHAMADA}/{LIMITE_CHAMADA})</button>
              : podeLigar && <button type="button" onClick={() => setChamada({ id: ativa.data!.id, video: RECURSO_VIDEO && ativa.data!.video })}>Entrar</button>}
          </div>
        ) : null}
      />
      {c.tipo === 'grupo' && <GrupoPainel conversa={c.id} resumo={c} eu={eu} nomes={nomes} pessoas={pessoas} aberto={dadosGrupo} aoFechar={() => setDadosGrupo(false)}
        conversarCom={conversarCom} aoSair={() => { setDadosGrupo(false); voltar(); qc.invalidateQueries({ queryKey: ['chat-lista'] }) }} />}
      {c.tipo === 'direta' && outro && <ContatoDialog conversa={c} pessoa={outro} contato={contatos.find((x) => x.tipo === 'equipe' && x.email === outro.email)} nomes={nomes} aberto={dadosGrupo} aoFechar={() => setDadosGrupo(false)}
        aoApagar={() => { setDadosGrupo(false); voltar(); qc.invalidateQueries({ queryKey: ['chat-lista'] }) }} />}
      {historico && <HistoricoChamadas conversa={c.id} nomes={nomes} eu={eu} aoFechar={() => setHistorico(false)} />}
    </>
  )
}

// ---------- comunidade ----------
function ConversaComunidade({ c, eu, voltar, moderar }: { c: Comunidade; eu: string; voltar: () => void; moderar: () => void }) {
  const [dados, setDados] = useState(false)
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const pedir = useMutation({
    mutationFn: () => api.comPedirEntrada(c.id),
    onSuccess: () => { toast('Pedido enviado. A moderação do HiAdv vai analisar.'); qc.invalidateQueries({ queryKey: ['com-lista'] }) },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  if (!c.participo) return (
    <div className="cv-entrada">
      <header className="cv-fio-cabeca">
        <button type="button" className="cv-icone-bt cv-so-cel" aria-label="Voltar para a lista" onClick={voltar}><Ic d={I.voltar} /></button>
        <div className="cv-fio-tit"><h2>{c.nome}</h2><p>{publicoComunidade(c)}</p></div>
      </header>
      <div className="cv-entrada-corpo">
        <span className="cv-av cv-av-com" style={{ width: 64, height: 64 }} aria-hidden="true"><Ic d={I.escudo} t={26} /></span>
        <h2>Comunidade com entrada aprovada</h2>
        {c.descricao && <p>{c.descricao}</p>}
        {c.entrada === 'pendente' ? <p className="cv-entrada-status">Pedido enviado. Aguardando a moderação do HiAdv.</p>
          : c.entrada === 'recusado' ? <p className="cv-entrada-status">A moderação não aprovou a entrada do seu escritório por enquanto.</p>
          : <Button loading={pedir.isPending} onClick={() => pedir.mutate()}>Pedir entrada do escritório</Button>}
        <small>O pedido é feito por um Gestor e vale para a equipe do escritório.</small>
      </div>
    </div>
  )
  const bloqueio = !c.podePostar ? (c.quemPosta === 'moderadores' ? 'Nesta comunidade só a moderação do HiAdv publica.' : 'Seu envio nesta comunidade está pausado pela moderação.') : null
  return (
    <>
    <Fio
      chave={['com-msgs', c.id]} titulo={c.nome} subtitulo={publicoComunidade(c)}
      avatar={<AvatarComunidade c={c} tam={40}>{c.quemPosta === 'moderadores' ? <Ic d={I.megafone} t={18} /> : undefined}</AvatarComunidade>} aoTocarTitulo={() => setDados(true)}
      voltar={voltar} eu={eu} mostrarAutor nomeDe={(m) => m.autorNome ?? m.autor} escritorioDe={(m) => m.autorEscritorio ?? null}
      carregar={() => api.comMensagens(c.id)}
      enviar={(t, a, r) => (!c.links && !c.moderador && t && temLink(t) ? Promise.reject(new Error('Esta comunidade não aceita links externos.')) : api.comEnviar(c.id, t, a, r))}
      reagir={(id, e) => api.comReagir(id, e)} apagar={(id) => api.comApagar(id)} podeApagar={(m) => m.autor === eu || c.moderador}
      lido={() => api.comLido(c.id).then(() => qc.invalidateQueries({ queryKey: ['com-lista'] }))}
      intervalo={6000} onde="comunidade" pasta={c.id} permite={{ anexos: c.anexos, audios: c.audios, postar: c.podePostar }} bloqueio={bloqueio}
      acoes={<>
        <button type="button" className="cv-icone-bt cv-so-pc" aria-label="Dados da comunidade" title="Dados da comunidade" onClick={() => setDados(true)}><Ic d="M12 8h.01M11 12h1v4h1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" /></button>
        {c.moderador && <button type="button" className="cv-icone-bt" aria-label="Moderar comunidade" title="Moderar" onClick={moderar}><Ic d={I.escudo} /></button>}
      </>}
      faixa={c.descricao ? <p className="cv-faixa-desc">{c.descricao}</p> : null}
    />
    <ComunidadePainel c={c} aberto={dados} aoFechar={() => setDados(false)} aoSair={voltar} moderar={c.moderador ? moderar : undefined} />
    </>
  )
}

// ---------- fio de mensagens (comum às duas) ----------
type FioProps = {
  chave: unknown[]; titulo: string; subtitulo: string; avatar: ReactNode; voltar: () => void; eu: string
  mostrarAutor: boolean; nomeDe: (m: Mensagem) => string; escritorioDe?: (m: Mensagem) => string | null
  carregar: () => Promise<Mensagem[]>; enviar: (texto: string | null, anexo: Anexo | null, resposta: string | null) => Promise<void>
  reagir: (id: string, e: string) => Promise<void>; apagar: (id: string) => Promise<void>; podeApagar: (m: Mensagem) => boolean
  lido: () => Promise<unknown>; assinar?: (fn: () => void) => () => void; intervalo?: number
  onde: 'chat' | 'comunidade'; pasta: string; permite: { anexos: boolean; audios: boolean; postar: boolean }; bloqueio?: string | null
  acoes?: ReactNode; faixa?: ReactNode
  chamadas?: EventoChamada[]; nomePessoa?: (email: string) => string; aoEntrarChamada?: () => void; aoTocarTitulo?: () => void
  /** Quem pode ser chamado com @ nesta conversa (só no chat da equipe). */
  mencionaveis?: PessoaMencao[]
}

function Fio(p: FioProps) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const q = useQuery({ queryKey: p.chave, queryFn: p.carregar, refetchInterval: p.assinar ? 30000 : (p.intervalo ?? 8000) })
  const [resp, setResp] = useState<Mensagem | null>(null)
  const [menu, setMenu] = useState<string | null>(null)
  const [pendentes, setPendentes] = useState<Mensagem[]>([])
  const fim = useRef<HTMLDivElement>(null)
  const lista = useRef<HTMLDivElement>(null)
  const atualizar = () => qc.invalidateQueries({ queryKey: p.chave })

  useEffect(() => p.assinar?.(() => { void atualizar() }), []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void p.lido() }, [q.data?.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const msgs = [...(q.data ?? []), ...pendentes]
  const [longe, setLonge] = useState(false)
  const [novas, setNovas] = useState(0)
  const ultimoTotal = useRef(0)
  useEffect(() => {
    const el = lista.current; if (!el) return
    const perto = el.scrollHeight - el.scrollTop - el.clientHeight < 240
    if (perto || pendentes.length) { fim.current?.scrollIntoView({ block: 'end' }); setNovas(0) }
    else if (ultimoTotal.current && msgs.length > ultimoTotal.current) setNovas((n) => n + msgs.length - ultimoTotal.current)
    ultimoTotal.current = msgs.length
  }, [msgs.length, pendentes.length])
  const aoRolar = () => { const el = lista.current; if (!el) return; const l = el.scrollHeight - el.scrollTop - el.clientHeight > 400; setLonge(l); if (!l) setNovas(0) }
  const descer = () => { fim.current?.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); setNovas(0) }
  // abre já na última mensagem, sem animação (C-001); fotos que terminam de carregar não tiram do fim
  useLayoutEffect(() => {
    const el = lista.current; if (!el || !q.isSuccess) return
    const irFim = () => { el.style.scrollBehavior = 'auto'; el.scrollTop = el.scrollHeight; el.style.scrollBehavior = '' }
    irFim()
    const r = requestAnimationFrame(irFim)
    const t = setTimeout(irFim, 400)
    return () => { cancelAnimationFrame(r); clearTimeout(t) }
  }, [q.isSuccess])
  // Esc fecha o menu da mensagem
  useEffect(() => {
    if (!menu) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setMenu(null) } }
    // clique fora do menu (e fora dos botões que o abrem) fecha
    const fora = (e: MouseEvent) => { if (!(e.target as Element | null)?.closest?.('.cv-menu, .cv-acoes-msg')) setMenu(null) }
    addEventListener('keydown', esc); document.addEventListener('click', fora)
    return () => { removeEventListener('keydown', esc); document.removeEventListener('click', fora) }
  }, [menu])
  // apagar: confirma, mostra "Mensagem apagada" na hora e só apaga de verdade depois do "Desfazer" (C-012)
  const [confirmarApagar, setConfirmarApagar] = useState<Mensagem | null>(null)
  const [apagadas, setApagadas] = useState<Set<string>>(() => new Set())
  const adiadas = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const apagarRef = useRef(p.apagar); apagarRef.current = p.apagar
  // saiu da conversa: os apagamentos pendentes continuam no tempo deles (o "Desfazer" do aviso ainda vale); fechar o app apaga na hora
  useEffect(() => {
    const agora = () => { for (const [id, t] of adiadas.current) { clearTimeout(t); void apagarRef.current(id).catch(() => {}) } adiadas.current.clear() }
    addEventListener('pagehide', agora); return () => removeEventListener('pagehide', agora)
  }, [])
  function apagarComDesfazer(m: Mensagem) {
    setApagadas((x) => new Set(x).add(m.id))
    const efetivar = async () => {
      adiadas.current.delete(m.id)
      try { await apagarRef.current(m.id); await atualizar() }
      catch (x) { setApagadas((s) => { const n = new Set(s); n.delete(m.id); return n }); toast((x as Error).message, 'danger') }
    }
    adiadas.current.set(m.id, setTimeout(() => void efetivar(), ESPERA_DESFAZER_MS))
    toast('Mensagem apagada.', 'neutral', { rotulo: 'Desfazer', fazer: () => {
      const t = adiadas.current.get(m.id); if (t) clearTimeout(t); adiadas.current.delete(m.id)
      setApagadas((s) => { const n = new Set(s); n.delete(m.id); return n })
    } })
  }
  const irPara = (id: string) => {
    const alvo = lista.current?.querySelector<HTMLElement>(`[data-msg="${CSS.escape(id)}"]`)
    if (!alvo) return toast('A mensagem original é mais antiga do que as carregadas aqui.')
    alvo.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    alvo.dataset.destaque = 'sim'; setTimeout(() => { delete alvo.dataset.destaque }, 1600)
  }

  const blocos = montarBlocos(msgs, new Date(), p.chamadas ?? [])
  const porId = new Map(msgs.map((m) => [m.id, m]))

  /** Devolve false se não foi: o compositor devolve o texto ao campo e a resposta citada volta (C-011). */
  async function mandar(texto: string | null, anexo: Anexo | null): Promise<boolean> {
    const tmp: Mensagem = { id: `tmp-${Date.now()}`, autor: p.eu, texto, anexo, respostaA: resp?.id ?? null, reacoes: {}, criadoEm: new Date().toISOString(), editadoEm: null, enviando: true }
    setPendentes((x) => [...x, tmp])
    const citada = resp
    setResp(null)
    try { await p.enviar(texto, anexo, citada?.id ?? null); await atualizar(); return true }
    catch (e) { toast(`Não foi enviada: ${(e as Error).message}${texto ? ' O texto voltou para o campo.' : ''}`, 'danger'); setResp((r) => r ?? citada); return false }
    finally { setPendentes((x) => x.filter((m) => m.id !== tmp.id)) }
  }

  return (
    <div className="cv-fio">
      <header className="cv-fio-cabeca">
        <button type="button" className="cv-icone-bt cv-so-cel" aria-label="Voltar para a lista" onClick={p.voltar}><Ic d={I.voltar} /></button>
        {p.avatar}
        {p.aoTocarTitulo
          ? <button type="button" className="cv-fio-tit cv-fio-tit-bt" onClick={p.aoTocarTitulo} aria-label={`${p.titulo}: ver dados`}><h2>{p.titulo}</h2><p>{p.subtitulo}</p></button>
          : <div className="cv-fio-tit"><h2>{p.titulo}</h2><p>{p.subtitulo}</p></div>}
        <div className="cv-fio-acoes">{p.acoes}</div>
      </header>
      {p.faixa}
      <div className="cv-msgs" ref={lista} onScroll={aoRolar} role="log" aria-live="polite" aria-label={`Mensagens de ${p.titulo}`}>
        {q.isLoading && <Carregando avatar texto="Carregando mensagens…" />}
        {q.isError && <p className="cv-vazio">Não deu para carregar. <button type="button" className="cv-link" onClick={() => q.refetch()}>Tentar novamente</button></p>}
        {q.isSuccess && msgs.length === 0 && <p className="cv-vazio cv-vazio-fio">Nenhuma mensagem ainda. Diga um oi 👋</p>}
        {blocos.map((b) => b.tipo === 'dia'
          ? <div key={`d-${b.chave}`} className="cv-dia"><span>{b.rotulo}</span></div>
          : b.tipo === 'chamada'
          ? <CartaoChamada key={`c-${b.e.id}`} e={b.e} meu={b.e.iniciadaPor === p.eu} nome={p.nomePessoa?.(b.e.iniciadaPor) ?? b.e.iniciadaPor} entrar={p.aoEntrarChamada} />
          : ehAviso(b.m)
          ? <div key={b.m.id} className="cv-aviso" role="note">{b.m.texto}</div>
          : <Balao key={b.m.id} m={b.m} apagada={!!b.m.apagadaEm || apagadas.has(b.m.id)} irPara={irPara} meu={b.m.autor === p.eu} eu={p.eu} agrupada={b.agrupada} ultima={b.ultimaDoGrupo}
              nome={p.mostrarAutor ? p.nomeDe(b.m) : null} escritorio={p.escritorioDe?.(b.m) ?? null}
              citada={b.m.respostaA ? porId.get(b.m.respostaA) ?? null : null} nomeCitada={(m) => (m.autor === p.eu ? 'Você' : p.nomeDe(m))}
              onde={p.onde} menuAberto={menu === b.m.id} abrirMenu={(v) => setMenu(v ? b.m.id : null)}
              responder={() => setResp(b.m)} reagir={async (e) => { setMenu(null); try { await p.reagir(b.m.id, e); await atualizar() } catch (x) { toast((x as Error).message, 'danger') } }}
              apagar={p.podeApagar(b.m) ? () => { setMenu(null); setConfirmarApagar(b.m) } : null} />)}
        <div ref={fim} />
      </div>
      {(longe || novas > 0) && (
        <button type="button" className="cv-descer" onClick={descer} aria-label={novas ? `${novas} ${novas === 1 ? 'mensagem nova' : 'mensagens novas'}. Ir para o fim` : 'Ir para a última mensagem'}>
          {novas > 0 && <span className="cv-descer-n">{novas > 99 ? '99+' : novas}</span>}<Ic d="M6 9l6 6 6-6" t={20} />
        </button>
      )}
      {p.bloqueio
        ? <p className="cv-bloqueio">{p.bloqueio}</p>
        : <Compositor key={p.pasta} onde={p.onde} pasta={p.pasta} permite={p.permite} resposta={resp} nomeResposta={resp ? (resp.autor === p.eu ? 'você' : p.nomeDe(resp)) : ''} cancelarResposta={() => setResp(null)} aoEnviar={mandar} subir={(b, n, x) => api.chatSubir(p.onde, p.pasta, b, n, x)} mencionaveis={p.mencionaveis} eu={p.eu} />}
      <ConfirmarComunidade aberto={!!confirmarApagar} titulo="Apagar mensagem" rotulo="Apagar para todos" aoFechar={() => setConfirmarApagar(null)}
        texto={`Apagar ${confirmarApagar?.autor === p.eu ? 'a sua mensagem' : 'esta mensagem'} para todos na conversa? No lugar fica "Mensagem apagada" e o registro continua no histórico do escritório. Dá para desfazer por alguns segundos.`}
        aoConfirmar={() => { if (confirmarApagar) apagarComDesfazer(confirmarApagar) }} />
    </div>
  )
}

// ---------- balão ----------
function Balao(p: {
  m: Mensagem; apagada: boolean; irPara: (id: string) => void; meu: boolean; eu: string; agrupada: boolean; ultima: boolean; nome: string | null; escritorio: string | null
  citada: Mensagem | null; nomeCitada: (m: Mensagem) => string; onde: 'chat' | 'comunidade'
  menuAberto: boolean; abrirMenu: (v: boolean) => void; responder: () => void; reagir: (e: string) => void; apagar: (() => void) | null
}) {
  const { m } = p
  const reac = contarReacoes(m.reacoes, p.eu)
  // segurar abre o menu; o "clique" que o celular dispara ao soltar é engolido aqui e não fecha o menu (C-017)
  const { props: segurar, engolirClique } = usePressionar(() => p.abrirMenu(true))
  const linha = useRef<HTMLDivElement>(null)
  const baixo = p.menuAberto && (linha.current?.getBoundingClientRect().top ?? 999) < 320
  if (p.apagada) return (
    <div className="cv-linha" data-meu={p.meu || undefined} data-agrupada={p.agrupada || undefined} data-msg={m.id}>
      {!p.meu && p.nome && <span className="cv-linha-av" />}
      <div className="cv-balao-caixa">
        <div className="cv-balao cv-apagada"><p className="cv-texto"><Ic d={I.lixo} t={14} /> {p.meu ? 'Você apagou esta mensagem' : 'Mensagem apagada'}</p><span className="cv-hora">{horaMensagem(m.criadoEm)}</span></div>
      </div>
    </div>
  )
  return (
    <div ref={linha} className="cv-linha" data-meu={p.meu || undefined} data-agrupada={p.agrupada || undefined} data-enviando={m.enviando || undefined} data-msg={m.id}>
      {!p.meu && p.nome && <span className="cv-linha-av">{p.ultima ? <Avatar nome={p.nome} tam={30} /> : null}</span>}
      <div className="cv-balao-caixa">
        {!p.meu && p.nome && !p.agrupada && <span className="cv-autor">{p.nome}{p.escritorio && <small> · {p.escritorio}</small>}</span>}
        {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events -- gestos de toque/duplo clique; pelo teclado as mesmas ações estão nos botões "Reagir" e "Responder" ao lado */}
        <div className="cv-balao" data-so-midia={(!m.texto && m.anexo && tipoAnexo(m.anexo.tipo) === 'imagem') || undefined}
          {...segurar}
          onClick={(e) => { if (engolirClique()) e.stopPropagation() }}
          onDoubleClick={() => p.reagir('❤️')}>
          {p.citada && <button type="button" className="cv-citada" onClick={(e) => { e.stopPropagation(); p.irPara(p.citada!.id) }} aria-label={`Ir para a mensagem de ${p.nomeCitada(p.citada)}`}><b>{p.nomeCitada(p.citada)}</b><span>{p.citada.apagadaEm ? 'Mensagem apagada' : resumo(p.citada)}</span></button>}
          {m.anexo && <AnexoView a={m.anexo} onde={p.onde} meu={p.meu} />}
          {m.anexo && p.onde === 'chat' && tipoAnexo(m.anexo.tipo) === 'audio' && !m.enviando && <Transcricao m={m} meu={p.meu} />}
          {m.texto && <p className="cv-texto">{m.texto}</p>}
          <span className="cv-hora" title={m.enviando ? undefined : dataHoraCompleta(m.criadoEm)}>{m.enviando ? 'enviando…' : horaMensagem(m.criadoEm)}{m.editadoEm && ' · editada'}</span>
        </div>
        {reac.length > 0 && (
          <div className="cv-reacoes">{reac.map(([e, n, meu]) => <button key={e} type="button" data-meu={meu || undefined} aria-label={`${e} ${n}`} onClick={(ev) => { ev.stopPropagation(); p.reagir(e) }}>{e}{n > 1 && <small>{n}</small>}</button>)}</div>
        )}
      </div>
      {!m.enviando && (
        <div className="cv-acoes-msg">
          <button type="button" aria-label="Reagir" title="Reagir" onClick={() => p.abrirMenu(!p.menuAberto)}>☺</button>
          <button type="button" aria-label="Responder" title="Responder" onClick={p.responder}><Ic d={I.responder} t={16} /></button>
        </div>
      )}
      {p.menuAberto && (
        <div className="cv-menu" role="menu" tabIndex={-1} data-baixo={baixo || undefined}>
          <div className="cv-menu-emojis">{REACOES.map((e) => <button key={e} type="button" role="menuitem" aria-label={`Reagir com ${e}`} onClick={() => p.reagir(e)}>{e}</button>)}</div>
          <button type="button" role="menuitem" onClick={() => { p.responder(); p.abrirMenu(false) }}><Ic d={I.responder} t={16} />Responder</button>
          {m.texto && <button type="button" role="menuitem" onClick={() => { void navigator.clipboard?.writeText(m.texto!); p.abrirMenu(false) }}><Ic d={I.arquivo} t={16} />Copiar texto</button>}
          {p.apagar && <button type="button" role="menuitem" className="cv-perigo" onClick={p.apagar}><Ic d={I.lixo} t={16} />Apagar</button>}
        </div>
      )}
    </div>
  )
}

const urls = new Map<string, Promise<string>>()
function useUrl(onde: 'chat' | 'comunidade', path: string) {
  const api = useApi()
  const [url, setUrl] = useState<string | null>(null)
  const [erro, setErro] = useState(false)
  useEffect(() => {
    const k = `${onde}:${path}`
    if (!urls.has(k)) urls.set(k, api.chatUrl(onde, path))
    let vivo = true
    urls.get(k)!.then((u) => { if (vivo) setUrl(u) }).catch(() => { urls.delete(k); if (vivo) setErro(true) })
    return () => { vivo = false }
  }, [api, onde, path])
  return { url, erro }
}

/** Registro da chamada no meio da conversa: iniciada, em andamento, perdida, recusada ou concluída. */
function CartaoChamada({ e, meu, nome, entrar }: { e: EventoChamada; meu: boolean; nome: string; entrar?: () => void }) {
  const ruim = e.estado === 'perdida' || e.estado === 'sem-resposta' || e.estado === 'recusada' || e.estado === 'recusaram'
  return (
    <div className="cv-chamada-ev" data-meu={meu || undefined} data-estado={e.estado}>
      <span className="cv-chamada-ic" data-ruim={ruim || undefined} aria-hidden="true"><Ic d={e.video ? I.video : I.fone} t={16} /></span>
      <span className="cv-chamada-txt">
        <b>{textoChamada(e, primeiroNome(nome))}</b>
        <small title={dataHoraCompleta(e.quando)}>{meu ? 'Você ligou' : `${primeiroNome(nome)} ligou`} · {horaMensagem(e.quando)}</small>
      </span>
      {e.estado === 'andamento' && entrar && <button type="button" className="cv-chamada-entrar" onClick={entrar}>Entrar</button>}
    </div>
  )
}

/** Texto do áudio: o próprio áudio é transcrito sozinho logo após o envio; nos outros, um toque pede a transcrição. */
const tentados = new Set<string>()
function Transcricao({ m, meu }: { m: Mensagem; meu: boolean }) {
  const api = useApi()
  const qc = useQueryClient()
  const [texto, setTexto] = useState(m.transcricao ?? m.anexo?.texto ?? null)
  const [aberta, setAberta] = useState(false)
  const [estado, setEstado] = useState<'parado' | 'indo' | 'erro'>('parado')
  const [erro, setErro] = useState<string | null>(null)
  async function transcrever() {
    if (!m.anexo || tentados.has(m.id) && estado !== 'erro') return
    tentados.add(m.id); setEstado('indo')
    const r = await api.chatTranscrever(m.id, m.anexo.path)
    if (r.ok && r.texto) { setTexto(r.texto); setAberta(true); setEstado('parado'); void qc.invalidateQueries({ queryKey: ['chat-msgs'] }) }
    else { setEstado(r.configurada === false ? 'parado' : 'erro'); setErro(r.erro ?? 'Não deu para transcrever.') }
  }
  useEffect(() => { setTexto(m.transcricao ?? m.anexo?.texto ?? null) }, [m.transcricao, m.anexo?.texto])
  // meu áudio recém-enviado: guarda o texto que já veio da revisão, ou transcreve sozinho
  useEffect(() => {
    if (meu && !m.transcricao && m.anexo?.texto && !tentados.has(m.id)) { tentados.add(m.id); void api.chatTranscricaoSalvar(m.id, m.anexo.texto).catch(() => {}); return }
    if (meu && !m.anexo?.texto && !m.transcricao && Date.now() - new Date(m.criadoEm).getTime() < 3 * 60_000 && !tentados.has(m.id)) void transcrever()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (texto) return (
    <div className="cv-transcricao">
      <button type="button" className="cv-transcricao-bt" aria-expanded={aberta} onClick={() => setAberta(!aberta)}><Ic d={I.texto} t={14} />{aberta ? 'Ocultar texto' : 'Ver texto do áudio'}</button>
      {aberta && <p>{texto}</p>}
    </div>
  )
  return (
    <div className="cv-transcricao">
      <button type="button" className="cv-transcricao-bt" disabled={estado === 'indo'} onClick={() => { setErro(null); tentados.delete(m.id); void transcrever() }}>
        <Ic d={I.texto} t={14} />{estado === 'indo' ? 'Transcrevendo…' : 'Transcrever'}
      </button>
      {erro && <small className="cv-transcricao-erro">{erro}</small>}
    </div>
  )
}

function AnexoView({ a, onde, meu }: { a: Anexo; onde: 'chat' | 'comunidade'; meu: boolean }) {
  const t = tipoAnexo(a.tipo)
  const { url, erro } = useUrl(onde, a.path)
  if (erro) return <span className="cv-anexo-erro">Arquivo indisponível</span>
  if (t === 'imagem') return (
    <a className="cv-img" href={url ?? undefined} target="_blank" rel="noopener noreferrer" style={a.largura && a.altura ? { aspectRatio: `${a.largura} / ${a.altura}` } : undefined}>
      {url ? <img src={url} alt={a.nome} loading="lazy" decoding="async" /> : <span className="cv-img-carregando" />}
    </a>
  )
  if (t === 'audio') return <Audio url={url} duracao={a.duracao} meu={meu} />
  // eslint-disable-next-line jsx-a11y/media-has-caption -- vídeo enviado pela própria equipe no chat; não existe legenda para anexar
  if (t === 'video') return url ? <video className="cv-video" src={url} controls playsInline preload="metadata" /> : <span className="cv-img-carregando" />
  return (
    <a className="cv-arquivo" href={url ?? undefined} target="_blank" rel="noopener noreferrer" download={a.nome}>
      <span className="cv-arquivo-ic" data-pdf={t === 'pdf' || undefined}><Ic d={I.arquivo} /></span>
      <span><b>{a.nome}</b><small>{t === 'pdf' ? 'PDF' : 'Arquivo'} · {tamanhoTela(a.tamanho)}</small></span>
    </a>
  )
}

/** Player de áudio leve: tocar/pausar, barra de progresso e velocidade 1x/1,5x/2x, como nos apps de mensagem. */
function Audio({ url, duracao, meu }: { url: string | null; duracao?: number; meu: boolean }) {
  const el = useRef<HTMLAudioElement>(null)
  const onda = useRef<HTMLDivElement>(null)
  const [tocando, setTocando] = useState(false)
  const [pos, setPos] = useState(0)
  const [dur, setDur] = useState(duracao ?? 0)
  const [vel, setVel] = useState(velocidadeSalva)
  const [falhou, setFalhou] = useState(false)
  const [ouvido, setOuvido] = useState(false)
  const falsas = useMemo(() => Array.from({ length: 32 }, (_, i) => 0.3 + Math.abs(Math.sin(i * 1.7 + (duracao ?? 3))) * 0.7), [duracao])
  const [barras, setBarras] = useState<number[]>(falsas)
  useEffect(() => { if (!url) return; let vivo = true; picos(url, 32).then((p) => { if (vivo) setBarras(p) }, () => {}); return () => { vivo = false } }, [url])
  const pct = dur ? Math.min(1, pos / dur) : 0
  const irPara = (fr: number) => { const a = el.current; if (!a || !dur) return; a.currentTime = Math.max(0, Math.min(dur, fr * dur)); setPos(a.currentTime) }
  const doPonteiro = (x: number) => { const r = onda.current!.getBoundingClientRect(); irPara((x - r.left) / r.width) }
  const alternar = () => { const a = el.current; if (!a) return; if (a.paused) { assumir(a); a.playbackRate = vel; void a.play().then(() => setFalhou(false), () => setFalhou(true)) } else a.pause() }
  return (
    <div className="cv-audio" data-meu={meu || undefined} data-ouvido={ouvido || undefined}>
      <button type="button" className="cv-audio-play" aria-label={tocando ? 'Pausar áudio' : 'Ouvir áudio'} disabled={!url} onClick={alternar}>
        <Ic d={tocando ? I.pausa : I.play} t={16} />
      </button>
      <div ref={onda} className="cv-onda" role="slider" tabIndex={url ? 0 : -1} aria-label="Posição do áudio" aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(pos)} aria-valuetext={`${duracaoTela(pos)} de ${duracaoTela(dur)}`}
        onPointerDown={(e) => { if (!dur) return; e.currentTarget.setPointerCapture(e.pointerId); doPonteiro(e.clientX) }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) doPonteiro(e.clientX) }}
        onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); irPara((pos + 5) / dur) } else if (e.key === 'ArrowLeft') { e.preventDefault(); irPara((pos - 5) / dur) } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); alternar() } }}>
        {barras.map((h, i) => <i key={i} style={{ height: `${Math.round(h * 100)}%` }} data-on={(i + 0.5) / barras.length <= pct || undefined} />)}
        <b className="cv-onda-ponto" style={{ left: `${pct * 100}%` }} aria-hidden="true" />
      </div>
      <span className="cv-audio-t">{duracaoTela(tocando || pos ? pos : dur)}</span>
      <button type="button" className="cv-vel" aria-label={`Velocidade ${String(vel).replace('.', ',')} vezes. Tocar para mudar`} onClick={() => { const v = proximaVelocidade(vel); setVel(v); salvarVelocidade(v); if (el.current) el.current.playbackRate = v }}>{String(vel).replace('.', ',')}×</button>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption -- áudio gravado no chat; a transcrição aparece logo abaixo (Transcricao) */}
      {url && <audio ref={el} src={url} preload="metadata" onPlay={(e) => { assumir(e.currentTarget); e.currentTarget.playbackRate = velocidadeSalva(); setVel(velocidadeSalva()); setTocando(true); setOuvido(true) }}
        onPause={(e) => { soltar(e.currentTarget); setTocando(false) }}
        onEnded={(e) => { setTocando(false); setPos(0); const a = e.currentTarget; soltar(a); tocarProximo(a) }}
        onError={() => setFalhou(true)} onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)} onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d)) setDur(d) }} />}
      {falhou && url && <a className="cv-audio-falha" href={url} target="_blank" rel="noopener noreferrer" download>Este aparelho não tocou o áudio aqui. Toque para abrir.</a>}
    </div>
  )
}

// ---------- caixa de escrever ----------
async function reduzirImagem(f: File): Promise<{ blob: Blob; largura: number; altura: number }> {
  const bmp = await createImageBitmap(f)
  const lado = 1600, esc = Math.min(1, lado / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * esc), h = Math.round(bmp.height * esc)
  if (esc === 1 && f.size < 900 * 1024) return { blob: f, largura: w, altura: h }
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h
  cv.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  const blob = await new Promise<Blob>((ok) => cv.toBlob((b) => ok(b ?? f), 'image/jpeg', 0.85))
  return { blob, largura: w, altura: h }
}

function Compositor(p: {
  onde: 'chat' | 'comunidade'; pasta: string; permite: { anexos: boolean; audios: boolean; postar: boolean }
  resposta: Mensagem | null; nomeResposta: string; cancelarResposta: () => void
  aoEnviar: (texto: string | null, anexo: Anexo | null) => Promise<boolean>
  subir: (b: Blob, nome: string, extra?: Partial<Anexo>) => Promise<Anexo>
  mencionaveis?: PessoaMencao[]; eu?: string
}) {
  const toast = useToast()
  const [texto, setTexto] = useState('')
  const [subindo, setSubindo] = useState(false)
  const [gravando, setGravando] = useState<{ inicio: number } | null>(null)
  const [agora, setAgora] = useState(Date.now())
  const rec = useRef<{ mr: MediaRecorder; partes: Blob[]; cancelado: boolean; direto: boolean; mic: MicLimpo } | null>(null)
  const [revisao, setRevisao] = useState<{ blob: Blob; url: string; seg: number; texto: string | null; estado: 'transcrevendo' | 'pronto' | 'sem' } | null>(null)
  const [nivel, setNivel] = useState(0)
  const area = useRef<HTMLTextAreaElement>(null)
  const arq = useRef<HTMLInputElement>(null)

  useEffect(() => { if (p.resposta) area.current?.focus() }, [p.resposta])
  // privacidade (C-009): saiu da conversa ou da tela durante a gravação → cancela e libera o microfone na hora
  const montado = useRef(true)
  const revisaoRef = useRef(revisao); revisaoRef.current = revisao
  useEffect(() => {
    montado.current = true
    const largarMic = () => { const r = rec.current; if (!r) return; r.cancelado = true; try { r.mr.stop() } catch { /* já parado */ } r.mic.parar(); rec.current = null }
    const aoEsconder = () => { if (document.visibilityState === 'hidden' && rec.current) { largarMic(); setGravando(null); toast('A gravação foi cancelada porque o HiAdv saiu da tela.') } }
    document.addEventListener('visibilitychange', aoEsconder); addEventListener('pagehide', largarMic)
    return () => {
      montado.current = false
      document.removeEventListener('visibilitychange', aoEsconder); removeEventListener('pagehide', largarMic)
      largarMic()
      if (revisaoRef.current) URL.revokeObjectURL(revisaoRef.current.url)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!gravando) return; const t = setInterval(() => { setAgora(Date.now()); setNivel(rec.current?.mic.nivel() ?? 0); if (Date.now() - gravando.inicio > LIMITE_AUDIO_SEG * 1000) pararGravacao(true) }, 120); return () => clearInterval(t) }, [gravando])
  useEffect(() => { const el = area.current; if (!el) return; el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 140)}px` }, [texto])

  async function enviarTexto(e?: FormEvent) {
    e?.preventDefault()
    const t = texto.trim()
    if (!t) return
    if (t.length > LIMITE_TEXTO) return toast(`A mensagem pode ter até ${LIMITE_TEXTO} caracteres.`, 'danger')
    setTexto('')
    const foi = await p.aoEnviar(t, null)
    // não foi: o texto volta para o campo (se a pessoa não começou outro)
    if (!foi && montado.current) { setTexto((atual) => (atual.trim() ? atual : t)); area.current?.focus() }
  }

  async function enviarArquivos(lista: FileList | null) {
    if (!lista?.length) return
    if (lista.length > LIMITE_ANEXOS_VEZ) toast(`Dá para mandar até ${LIMITE_ANEXOS_VEZ} arquivos de uma vez. Foram enviados os ${LIMITE_ANEXOS_VEZ} primeiros; mande o resto em seguida.`, 'danger')
    for (const f of [...lista].slice(0, LIMITE_ANEXOS_VEZ)) {
      const erro = validarArquivo(f, p.permite)
      if (erro) { toast(erro, 'danger'); continue }
      setSubindo(true)
      try {
        let blob: Blob = f, extra: Partial<Anexo> = {}
        if (f.type.startsWith('image/') && !/gif|svg/.test(f.type)) {
          try { const r = await reduzirImagem(f); blob = r.blob; extra = { largura: r.largura, altura: r.altura } } catch { /* manda o original */ }
        }
        const a = await p.subir(blob, f.name, { ...extra, tipo: blob.type || f.type })
        if (await p.aoEnviar(texto.trim() || null, a)) setTexto('')
      } catch (e) { toast((e as Error).message, 'danger') }
      finally { setSubindo(false) }
    }
    if (arq.current) arq.current.value = ''
  }

  async function gravar() {
    if (!p.permite.audios) return toast('Esta conversa não aceita áudios.', 'danger')
    if (typeof MediaRecorder === 'undefined') return toast('Este navegador não grava áudio. Use o Chrome, o Edge ou o Safari atualizados.', 'danger')
    try {
      const mic = await abrirMicLimpo()
      // saiu da tela enquanto o navegador pedia o microfone: solta na hora
      if (!montado.current) { mic.parar(); return }
      const tipo = formatoAudio((t) => MediaRecorder.isTypeSupported(t))
      const mr = new MediaRecorder(mic.stream, { ...(tipo ? { mimeType: tipo } : {}), audioBitsPerSecond: 48000 })
      const r = { mr, partes: [] as Blob[], cancelado: false, direto: false, mic }
      mr.ondataavailable = (e) => { if (e.data.size) r.partes.push(e.data) }
      mr.onstop = () => {
        mic.parar()
        const seg = (Date.now() - inicio) / 1000
        if (r.cancelado) return
        if (seg < 0.8) { if (montado.current) toast('Áudio muito curto. Grave por pelo menos 1 segundo.'); return }
        const blob = new Blob(r.partes, { type: (mr.mimeType || 'audio/webm').split(';')[0] })
        // envio direto que falhou: o áudio não se perde, abre para ouvir e tentar de novo
        if (r.direto) void enviarAudio(blob, seg, null).then((ok) => { if (!ok && montado.current) abrirRevisao(blob, seg) })
        else abrirRevisao(blob, seg)
      }
      rec.current = r
      const inicio = Date.now()
      mr.start(250)
      setGravando({ inicio }); setAgora(inicio)
    } catch { toast('Sem acesso ao microfone. Libere a permissão do navegador e tente de novo.', 'danger') }
  }
  async function enviarAudio(blob: Blob, seg: number, texto: string | null): Promise<boolean> {
    setSubindo(true)
    try {
      const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm'
      const a = await p.subir(blob, `audio-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${ext}`, { duracao: Math.round(seg), tipo: blob.type, ...(texto ? { texto } : {}) })
      return await p.aoEnviar(null, a)
    } catch (e) { toast((e as Error).message, 'danger'); return false } finally { setSubindo(false) }
  }
  function abrirRevisao(blob: Blob, seg: number) {
    const url = URL.createObjectURL(blob)
    // a transcrição é feita logo depois do envio (aparece embaixo do áudio na conversa)
    setRevisao({ blob, url, seg, texto: null, estado: 'sem' })
  }
  function fecharRevisao() { if (revisao) URL.revokeObjectURL(revisao.url); setRevisao(null) }
  function pararGravacao(enviar: boolean, direto = false) {
    const r = rec.current; if (!r) return
    r.cancelado = !enviar
    r.direto = direto
    try { r.mr.stop() } catch { r.mic.parar() }
    rec.current = null; setGravando(null)
  }

  const temTexto = texto.trim().length > 0
  return (
    <div className="cv-comp">
      {p.resposta && (
        <div className="cv-resp">
          <div><b>Respondendo a {p.nomeResposta}</b><span>{resumo(p.resposta)}</span></div>
          <button type="button" className="cv-icone-bt" aria-label="Cancelar resposta" onClick={p.cancelarResposta}><Ic d={I.fechar} t={16} /></button>
        </div>
      )}
      {gravando ? (
        <div className="cv-gravando" role="status">
          <button type="button" className="cv-icone-bt" aria-label="Descartar áudio" onClick={() => pararGravacao(false)}><Ic d={I.lixo} /></button>
          <span className="cv-rec"><i aria-hidden="true" />Gravando {duracaoTela((agora - gravando.inicio) / 1000)}</span>
          <span className="cv-medidor" aria-hidden="true">{[0.15, 0.3, 0.5, 0.7, 0.9].map((x) => <i key={x} data-on={nivel >= x * 0.35 || undefined} />)}</span>
          <button type="button" className="cv-icone-bt cv-parar" aria-label="Parar e ouvir antes de enviar" title="Parar e ouvir" onClick={() => pararGravacao(true)}><Ic d={I.parar} /></button>
          <button type="button" className="cv-enviar" aria-label="Enviar áudio agora" onClick={() => pararGravacao(true, true)}><Ic d={I.enviar} t={18} /></button>
        </div>
      ) : revisao ? (
        <div className="cv-revisao" role="group" aria-label="Revisar áudio antes de enviar">
          <Audio url={revisao.url} duracao={revisao.seg} meu />
          {revisao.estado === 'transcrevendo' && <p className="cv-revisao-txt" aria-live="polite"><i className="cv-pontos" aria-hidden="true"><b /><b /><b /></i>Transcrevendo o áudio…</p>}
          {revisao.estado === 'pronto' && <p className="cv-revisao-txt">{revisao.texto}</p>}
          {revisao.estado === 'sem' && p.onde === 'chat' && <p className="cv-revisao-dica">Ouça antes de enviar. O texto do áudio aparece logo depois do envio.</p>}
          <div className="cv-revisao-bts">
            <button type="button" className="cv-revisao-excluir" onClick={fecharRevisao}><Ic d={I.lixo} t={16} />Excluir</button>
            <button type="button" className="cv-revisao-enviar" disabled={subindo} onClick={() => { const r = revisao; void enviarAudio(r.blob, r.seg, r.texto).then((ok) => { if (ok) { URL.revokeObjectURL(r.url); setRevisao(null) } }) }}><Ic d={I.enviar} t={16} />{subindo ? 'Enviando…' : 'Enviar áudio'}</button>
          </div>
        </div>
      ) : (
        <form className="cv-comp-linha" onSubmit={enviarTexto}>
          {p.permite.anexos && (
            <>
              <button type="button" className="cv-icone-bt" aria-label="Enviar arquivo ou foto" title="Arquivo ou foto" disabled={subindo} onClick={() => arq.current?.click()}><Ic d={I.clipe} /></button>
              <input ref={arq} type="file" hidden multiple accept="image/*,video/*,audio/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip" onChange={(e) => void enviarArquivos(e.target.files)} />
            </>
          )}
          <TextoComMencao ref={area} rows={1} placeholder={subindo ? 'Enviando arquivo…' : 'Mensagem'} aria-label="Escrever mensagem" valor={texto} maxLength={LIMITE_TEXTO}
            aoMudar={setTexto} pessoas={p.mencionaveis ?? []} eu={p.eu} acima
            onPaste={(e) => { if (e.clipboardData.files.length && p.permite.anexos) { e.preventDefault(); void enviarArquivos(e.clipboardData.files) } }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && innerWidth > 700) { e.preventDefault(); void enviarTexto() } }} />
          {temTexto || !p.permite.audios
            ? <button type="submit" className="cv-enviar" aria-label="Enviar" disabled={!temTexto || subindo}><Ic d={I.enviar} t={18} /></button>
            : <button type="button" className="cv-enviar cv-enviar-mic" aria-label="Gravar áudio" disabled={subindo} onClick={() => void gravar()}><Ic d={I.mic} t={19} /></button>}
        </form>
      )}
    </div>
  )
}

// ---------- nova conversa ----------
function NovaConversa({ eu, aoAbrir, aoFechar }: { eu: string; aoAbrir: (id: string) => void; aoFechar: () => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const pessoas = useQuery({ queryKey: ['chat-pessoas', perfil?.escritorioId], queryFn: () => api.chatPessoas() })
  const [modo, setModo] = useState<'direta' | 'grupo'>('direta')
  const [nome, setNome] = useState('')
  const [escolhidos, setEscolhidos] = useState<string[]>([])
  const [filtro, setFiltro] = useState('')
  const outros = (pessoas.data ?? []).filter((x) => x.email !== eu && casaBusca(x.nome, filtro))
  const direta = useMutation({ mutationFn: (email: string) => api.chatDireta(email), onSuccess: (id) => { qc.invalidateQueries({ queryKey: ['chat-lista'] }); aoAbrir(id) }, onError: (e) => toast((e as Error).message, 'danger') })
  const grupo = useMutation({ mutationFn: () => api.chatGrupo(nome.trim(), escolhidos), onSuccess: (id) => { qc.invalidateQueries({ queryKey: ['chat-lista'] }); aoAbrir(id) }, onError: (e) => toast((e as Error).message, 'danger') })
  return (
    <Dialog open onOpenChange={(v) => { if (!v) aoFechar() }} title="Nova conversa">
      <div className="hv-dialog-body cv-nova">
        <div className="cv-abas" role="tablist" aria-label="Tipo">
          <button type="button" role="tab" aria-selected={modo === 'direta'} onClick={() => setModo('direta')}>Com uma pessoa</button>
          <button type="button" role="tab" aria-selected={modo === 'grupo'} onClick={() => setModo('grupo')}>Grupo</button>
        </div>
        {modo === 'grupo' && <label className="hv-field"><span>Nome do grupo</span><input className="hv-input" maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Metas de novembro" /></label>}
        <label className="cv-busca"><Ic d={I.busca} t={17} /><input placeholder="Buscar pessoa da equipe" aria-label="Buscar pessoa" value={filtro} onChange={(e) => setFiltro(e.target.value)} /></label>
        <ul className="cv-pessoas">
          {pessoas.isLoading && <li><Carregando avatar linhas={4} /></li>}
          {outros.map((x) => (
            <li key={x.email}>
              {modo === 'direta'
                ? <button type="button" className="cv-pessoa" disabled={direta.isPending} onClick={() => direta.mutate(x.email)}><Avatar nome={x.nome} tam={36} /><span>{x.nome}<small>{x.papel === 'master' ? 'Gestor' : x.papel === 'code' ? 'Coder' : 'Colaborador'}</small></span></button>
                : <label className="cv-pessoa"><input type="checkbox" checked={escolhidos.includes(x.email)} onChange={(e) => setEscolhidos(e.target.checked ? [...escolhidos, x.email] : escolhidos.filter((y) => y !== x.email))} /><Avatar nome={x.nome} tam={36} /><span>{x.nome}</span></label>}
            </li>
          ))}
          {pessoas.isSuccess && outros.length === 0 && <li className="cv-vazio">Ninguém com esse nome na equipe.</li>}
        </ul>
        {modo === 'grupo' && <div className="cv-nova-fim"><span>{escolhidos.length} {escolhidos.length === 1 ? 'pessoa' : 'pessoas'}</span><Button disabled={nome.trim().length < 2 || !escolhidos.length} loading={grupo.isPending} onClick={() => grupo.mutate()}>Criar grupo</Button></div>}
      </div>
    </Dialog>
  )
}

// ---------- chamadas anteriores ----------
function HistoricoChamadas({ conversa, nomes, eu, aoFechar }: { conversa: string; nomes: Map<string, string>; eu: string; aoFechar: () => void }) {
  const api = useApi()
  const toast = useToast()
  const [aberta, setAberta] = useState<ReuniaoPassada | null>(null)
  const lista = useQuery({ queryKey: ['reunioes', conversa], queryFn: () => api.reuniaoHistorico(conversa) })
  const falas = useQuery({ queryKey: ['reuniao-falas', aberta?.id], queryFn: () => api.reuniaoFalas(aberta!.id), enabled: !!aberta })
  const nome = (e: string) => (e === eu ? 'Você' : nomes.get(e) ?? e)
  const duracao = (r: ReuniaoPassada) => r.fim ? `${Math.max(1, Math.round((new Date(r.fim).getTime() - new Date(r.inicio).getTime()) / 60000))} min` : 'em andamento'
  function copiar() {
    const txt = (falas.data ?? []).map((f) => `[${horaMensagem(f.faladoEm)}] ${nome(f.autor)}: ${f.texto}`).join('\n')
    void navigator.clipboard?.writeText(txt).then(() => toast('Transcrição copiada.'), () => toast('Não deu para copiar.', 'danger'))
  }
  return (
    <Dialog open onOpenChange={(v) => { if (!v) aoFechar() }} title={aberta ? `Chamada de ${dataHoraCompleta(aberta.inicio)}` : 'Chamadas anteriores'} variant="painel">
      <div className="hv-dialog-body cv-hist">
        {!aberta && (
          <>
            {lista.isLoading && <Carregando avatar />}
            {lista.isSuccess && !lista.data.length && <p className="cv-vazio">Nenhuma chamada nesta conversa ainda. O que for dito nas próximas chamadas vira texto e aparece aqui.</p>}
            <ul className="cv-hist-lista">
              {lista.data?.map((r) => (
                <li key={r.id}>
                  <button type="button" className="cv-item" onClick={() => setAberta(r)}>
                    <span className="cv-av" data-tipo="externo" style={{ width: 40, height: 40 }} aria-hidden="true"><Ic d={r.video ? I.video : I.fone} t={18} /></span>
                    <span className="cv-item-meio">
                      <span className="cv-item-nome">{dataHoraCompleta(r.inicio)}</span>
                      <span className="cv-item-prev">{duracao(r)} · {r.participantes.map((p) => primeiroNome(nome(p))).join(', ') || primeiroNome(nome(r.iniciadaPor))} · {r.falas ? `${r.falas} ${r.falas === 1 ? 'trecho' : 'trechos'} transcritos` : 'sem transcrição'}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {aberta && (
          <>
            <div className="cv-hist-topo">
              <Button size="sm" variant="secondary" onClick={() => setAberta(null)}>Voltar</Button>
              {!!falas.data?.length && <Button size="sm" variant="secondary" onClick={copiar}>Copiar texto</Button>}
            </div>
            {falas.isLoading && <p className="cv-vazio">Carregando a transcrição…</p>}
            {falas.isSuccess && !falas.data.length && <p className="cv-vazio">Nada foi transcrito nesta chamada.</p>}
            <ol className="cv-falas">
              {falas.data?.map((f, i) => (
                <li key={i} data-meu={f.autor === eu || undefined}>
                  <span className="cv-falas-quem">{nome(f.autor)} <time title={dataHoraCompleta(f.faladoEm)}>{horaMensagem(f.faladoEm)}</time></span>
                  <p>{f.texto}</p>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </Dialog>
  )
}

// ---------- sons e avisos ----------
function AjustesAvisos({ aoFechar }: { aoFechar: () => void }) {
  const [p, setP] = useState<PrefsAvisos>(lerPrefs)
  const [perm, setPerm] = useState(typeof Notification === 'undefined' ? 'indisponivel' : Notification.permission)
  const mudar = (n: PrefsAvisos) => { setP(n); salvarPrefs(n) }
  return (
    <Dialog open onOpenChange={(v) => { if (!v) aoFechar() }} title="Sons e avisos" variant="painel">
      <div className="hv-dialog-body cv-mod">
        <fieldset className="cv-mod-grupo">
          <legend>Som de mensagem nova</legend>
          <div className="cv-seg">
            {SONS.map((s) => <button key={s.id} type="button" aria-pressed={p.som === s.id} onClick={() => { mudar({ ...p, som: s.id }); tocar(s.id) }}>{s.nome}</button>)}
          </div>
          <p className="cv-mod-dica">Toque num som para ouvir.</p>
        </fieldset>
        <fieldset className="cv-mod-grupo">
          <legend>Avisos</legend>
          <label className="cv-chave"><span>Janelinha na tela<small>Mostra quem mandou, em qualquer tela do HiAdv</small></span><input type="checkbox" role="switch" checked={p.popup} onChange={(e) => mudar({ ...p, popup: e.target.checked })} /></label>
          {RECURSO_CHAMADAS && <label className="cv-chave"><span>Toque de chamada<small>Toca e mostra Atender ou Recusar quando alguém liga</small></span><input type="checkbox" role="switch" checked={p.chamada} onChange={(e) => mudar({ ...p, chamada: e.target.checked })} /></label>}
          <label className="cv-chave"><span>Notificação do aparelho<small>Quando o HiAdv está em segundo plano</small></span><input type="checkbox" role="switch" checked={p.sistema && perm === 'granted'} disabled={perm === 'indisponivel' || perm === 'denied'}
            onChange={async (e) => {
              if (e.target.checked && perm !== 'granted') { const r = await Notification.requestPermission(); setPerm(r); mudar({ ...p, sistema: r === 'granted' }) }
              else mudar({ ...p, sistema: e.target.checked })
            }} /></label>
          {perm === 'denied' && <p className="cv-mod-dica">As notificações estão bloqueadas neste navegador. Libere nas configurações do site (cadeado ao lado do endereço).</p>}
          {perm === 'indisponivel' && <p className="cv-mod-dica">Neste aparelho, a notificação funciona com o HiAdv instalado na tela inicial.</p>}
        </fieldset>
      </div>
    </Dialog>
  )
}

// ---------- contatos ----------
function Etiquetas({ lista }: { lista?: Etiqueta[] }) {
  if (!lista?.length) return null
  return <span className="cv-etiquetas">{lista.map((e) => <i key={e.nome} style={{ ['--c' as string]: e.cor }}>{e.nome}</i>)}</span>
}

function ListaContatos({ termo, eu, pessoas, contatos, nomes, sel, escolher }: { termo: string; eu: string; pessoas: PessoaEquipe[]; contatos: Contato[]; nomes: Map<string, string>; sel: Sel; escolher: (s: Sel) => void }) {
  const [verArquivados, setVerArquivados] = useState(false)
  const digitos = termo.replace(/\D/g, '')
  const casaEtiqueta = (c?: Contato) => !!c?.etiquetas?.some((e) => casaBusca(e.nome, termo))
  const doTime = (email: string) => contatos.find((c) => c.tipo === 'equipe' && c.email === email)
  const equipe = pessoas.filter((p) => p.email !== eu && (casaBusca(nomes.get(p.email) ?? p.nome, termo) || casaBusca(p.nome, termo) || (!!termo && casaEtiqueta(doTime(p.email)))))
  const casaExterno = (c: Contato) => casaBusca(c.nome, termo) || (!!digitos && (c.telefone ?? '').includes(digitos)) || (!!termo && casaEtiqueta(c))
  const externos = contatos.filter((c) => c.tipo === 'externo' && !c.arquivadoEm && casaExterno(c))
  const arquivados = contatos.filter((c) => c.tipo === 'externo' && !!c.arquivadoEm && casaExterno(c))
  const itemExterno = (c: Contato) => (
    <li key={c.id}>
      <button type="button" className="cv-item" aria-current={(sel?.tipo === 'contato' && sel.id === c.id) || undefined} onClick={() => escolher({ tipo: 'contato', id: c.id })}>
        <span className="cv-av" data-tipo="externo" style={{ width: 44, height: 44 }} aria-hidden="true"><Ic d={I.telefone} t={19} /></span>
        <span className="cv-item-meio"><span className="cv-item-nome">{nomeLimpo(c.nome)}{c.bloqueadoEm && <small className="cv-pausada">bloqueado</small>}</span><span className="cv-item-prev">{telefoneTela(c.telefone ?? '')}</span><Etiquetas lista={c.etiquetas} /></span>
      </button>
    </li>
  )
  return (
    <>
      <li className="cv-sep">Equipe do escritório</li>
      {equipe.map((p) => (
        <li key={p.email}>
          <button type="button" className="cv-item" aria-current={(sel?.tipo === 'pessoa' && sel.id === p.email) || undefined} onClick={() => escolher({ tipo: 'pessoa', id: p.email })}>
            <Avatar nome={nomes.get(p.email) ?? p.nome} online={estaOnline(p.vistoEm)} />
            <span className="cv-item-meio"><span className="cv-item-nome">{nomes.get(p.email) ?? p.nome}</span><span className="cv-item-prev">{p.papel === 'master' ? 'Gestor' : p.papel === 'code' ? 'Coder' : 'Colaborador'} · {vistoTela(p.vistoEm)}</span><Etiquetas lista={doTime(p.email)?.etiquetas} /></span>
          </button>
        </li>
      ))}
      {!equipe.length && <li className="cv-vazio">{termo ? 'Ninguém da equipe com esse nome.' : 'Só você na equipe por enquanto.'}</li>}
      <li className="cv-sep">Números externos</li>
      {externos.map(itemExterno)}
      {!externos.length && <li className="cv-vazio">{termo ? 'Nenhum número com esse nome.' : 'Nenhum número externo ainda. Toque em + para cadastrar.'}</li>}
      {arquivados.length > 0 && (
        <li className="cv-extra">
          <button type="button" className="gp-linha" aria-expanded={verArquivados || !!termo} onClick={() => setVerArquivados((v) => !v)}>Arquivados ({arquivados.length})</button>
          {(verArquivados || !!termo) && <ul className="cv-lista">{arquivados.map(itemExterno)}</ul>}
        </li>
      )}
    </>
  )
}

type CampoContato = 'nome' | 'tel' | 'mail' | 'obs'
/** Erro da validação → campo que precisa de ajuste (o erro aparece embaixo dele). */
function campoDoErro(m: string): CampoContato {
  if (/n[uú]mero|telefone|DDD/i.test(m)) return 'tel'
  if (/e-mail/i.test(m)) return 'mail'
  if (/observa/i.test(m)) return 'obs'
  return 'nome'
}

/** Ficha do contato no padrão ConversApp: abas Detalhes / Notas / Histórico, etiquetas com cor, arquivar e bloquear (C-025). */
function PainelContato({ sel, eu, pessoas, contatos, nomes, voltar, abrirConversa, aoSalvar }: {
  sel: Exclude<Sel, null>; eu: string; pessoas: PessoaEquipe[]; contatos: Contato[]; nomes: Map<string, string>
  voltar: () => void; abrirConversa: (id: string) => void; aoSalvar: (id: string) => void
}) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const pessoa = sel.tipo === 'pessoa' ? pessoas.find((p) => p.email === sel.id) : undefined
  const contato = sel.tipo === 'contato' ? contatos.find((c) => c.id === sel.id) : undefined
  const apelido = pessoa ? contatos.find((c) => c.tipo === 'equipe' && c.email === pessoa.email) : undefined
  const novo = sel.tipo === 'novo-contato'
  const dono = pessoa ? apelido : contato
  const ref = pessoa ? (apelido ? { id: apelido.id } : { email: pessoa.email }) : contato ? { id: contato.id } : null
  const [aba, setAba] = useState<'detalhes' | 'notas' | 'historico'>('detalhes')
  // edição: o campo tocado recebe o foco (C-026)
  const [editando, setEditando] = useState<CampoContato | null>(novo ? 'nome' : null)
  const [nome, setNome] = useState(pessoa ? (nomes.get(pessoa.email) ?? pessoa.nome) : contato?.nome ?? '')
  const [tel, setTel] = useState(dono?.telefone ? telefoneTela(dono.telefone) : '')
  const [mail, setMail] = useState(dono?.emailContato ?? '')
  const [obs, setObs] = useState(dono?.obs ?? '')
  const [erro, setErro] = useState<{ campo: CampoContato; msg: string } | null>(null)
  const [confirmar, setConfirmar] = useState<'remover' | 'bloquear' | null>(null)
  const recarregar = () => qc.invalidateQueries({ queryKey: ['contatos'] })
  const salvar = useMutation({
    mutationFn: () => api.contatoSalvar(pessoa ? { tipo: 'equipe', email: pessoa.email, nome: nome.trim(), telefone: tel.trim() || undefined, emailContato: mail.trim() || undefined, obs: obs.trim() } : { id: contato?.id, tipo: 'externo', telefone: tel, emailContato: mail.trim() || undefined, nome: nome.trim(), obs: obs.trim() }),
    onSuccess: (id) => { toast('Contato salvo.'); void recarregar(); setEditando(null); if (!pessoa) aoSalvar(id) },
    onError: (e) => { const m = (e as Error).message; setErro({ campo: campoDoErro(m), msg: m }) },
  })
  const apagar = useMutation({
    mutationFn: () => api.contatoApagar(contato!.id),
    onSuccess: () => {
      const c = contato!
      void recarregar(); voltar()
      toast('Contato removido.', 'neutral', { rotulo: 'Desfazer', fazer: () => {
        void api.contatoSalvar({ tipo: 'externo', telefone: c.telefone ?? '', emailContato: c.emailContato ?? undefined, nome: c.nome, obs: c.obs ?? undefined })
          .then(() => { void recarregar(); toast('Contato de volta.') }, (e) => toast((e as Error).message, 'danger'))
      } })
    },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const arquivar = useMutation({
    mutationFn: (sim: boolean) => api.contatoArquivar(contato!.id, sim),
    onSuccess: (_r, sim) => { void recarregar(); toast(sim ? 'Contato arquivado.' : 'Contato desarquivado.', 'neutral', sim ? { rotulo: 'Desfazer', fazer: () => arquivar.mutate(false) } : undefined) },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const bloquear = useMutation({
    mutationFn: (sim: boolean) => api.contatoBloquear(contato!.id, sim),
    onSuccess: (_r, sim) => { void recarregar(); toast(sim ? 'Contato bloqueado. Ligar e WhatsApp ficam escondidos.' : 'Contato desbloqueado.') },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const direta = useMutation({ mutationFn: () => api.chatDireta(pessoa!.email), onSuccess: (id) => { qc.invalidateQueries({ queryKey: ['chat-lista'] }); abrirConversa(id) }, onError: (e) => toast((e as Error).message, 'danger') })
  // foco no campo tocado (C-026)
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => { if (editando) formRef.current?.querySelector<HTMLInputElement>(`[data-campo="${editando}"]`)?.focus() }, [editando])
  if (!pessoa && !contato && !novo) return null
  const titulo = novo ? 'Novo contato' : pessoa ? (nomes.get(pessoa.email) ?? pessoa.nome) : contato!.nome
  const bloqueado = !!contato?.bloqueadoEm
  function enviar(e: FormEvent) {
    e.preventDefault()
    const m = validarContato({ nome, telefone: tel, emailContato: mail, obs }, !pessoa); if (m) return setErro({ campo: campoDoErro(m), msg: m })
    setErro(null); salvar.mutate()
  }
  const erroDe = (c: CampoContato) => (erro?.campo === c ? <span className="hv-error" role="alert" id={`ct-erro-${c}`}>{erro.msg}</span> : null)
  const invalido = (c: CampoContato) => (erro?.campo === c ? { 'aria-invalid': true, 'aria-describedby': `ct-erro-${c}` } as const : {})
  return (
    <div className="cv-contato">
      <header className="cv-fio-cabeca">
        <button type="button" className="cv-icone-bt cv-so-cel" aria-label="Voltar para a lista" onClick={voltar}><Ic d={I.voltar} /></button>
        <div className="cv-fio-tit"><h2>{titulo}</h2><p>{pessoa ? `Equipe · ${pessoa.email}` : novo ? 'Número de fora do escritório' : telefoneTela(contato!.telefone ?? '')}</p></div>
        {!editando && <div className="cv-fio-acoes"><button type="button" className="cv-icone-bt" aria-label="Editar contato" title="Editar" onClick={() => setEditando('nome')}><Ic d={I.lapis} /></button></div>}
      </header>
      <div className="cv-contato-corpo">
        {pessoa ? <Avatar nome={titulo} tam={88} /> : <span className="cv-av" data-tipo="externo" style={{ width: 88, height: 88 }} aria-hidden="true"><Ic d={I.telefone} t={36} /></span>}
        {bloqueado && <p className="cv-contato-aviso" role="status">Contato bloqueado. Ligar e WhatsApp ficam escondidos até desbloquear.</p>}
        {contato?.arquivadoEm && <p className="cv-contato-aviso">Arquivado em {new Date(contato.arquivadoEm).toLocaleDateString('pt-BR')}.</p>}
        {editando ? (
          // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Esc dentro do formulário só cancela a edição; não torna o form interativo
          <form ref={formRef} className="cv-contato-form" noValidate onSubmit={enviar} onKeyDown={(e) => { if (e.key === 'Escape' && !novo) { e.stopPropagation(); setEditando(null); setErro(null) } }}>
            <label className="hv-field"><span>{pessoa ? 'Nome que a equipe vê' : 'Nome'}</span><input className="hv-input" data-campo="nome" maxLength={LIMITE_APELIDO} value={nome} onChange={(e) => setNome(e.target.value)} placeholder={pessoa ? pessoa.nome : 'Ex.: Perito Dr. Fulano'} {...invalido('nome')} />{erroDe('nome')}</label>
            <label className="hv-field"><span>{pessoa ? 'Telefone (opcional)' : 'Número'}</span><input className="hv-input" data-campo="tel" inputMode="tel" autoComplete="off" value={tel} onChange={(e) => setTel(e.target.value)} placeholder="(49) 99999-0000" {...invalido('tel')} />{erroDe('tel')}</label>
            <label className="hv-field"><span>E-mail de contato (opcional)</span><input className="hv-input" data-campo="mail" type="email" maxLength={LIMITE_EMAIL} value={mail} onChange={(e) => setMail(e.target.value)} {...invalido('mail')} />{erroDe('mail')}</label>
            <label className="hv-field"><span>Observação (opcional)</span><input className="hv-input" data-campo="obs" maxLength={200} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: atende só à tarde" {...invalido('obs')} />{erroDe('obs')}</label>
            {pessoa && <p className="cv-mod-dica">O nome vale para toda a equipe do escritório. O cadastro original ({pessoa.nome}) continua igual.</p>}
            <div className="cv-contato-bts">
              {!novo && <Button type="button" variant="secondary" onClick={() => { setEditando(null); setErro(null) }}>Cancelar</Button>}
              <Button type="submit" loading={salvar.isPending}>Salvar</Button>
            </div>
          </form>
        ) : (
          <>
            <div className="cv-contato-acoes">
              {pessoa && pessoa.email !== eu && <button type="button" onClick={() => direta.mutate()} disabled={direta.isPending}><Ic d={I.balao} /><span>Mensagem</span></button>}
              {dono?.telefone && !bloqueado && <a href={`tel:${dono.telefone}`}><Ic d={I.telefone} /><span>Ligar</span></a>}
              {dono?.telefone && !bloqueado && <a href={linkWhatsApp(dono.telefone)} target="_blank" rel="noopener noreferrer"><Ic d={I.balao} /><span>WhatsApp</span></a>}
              {dono?.emailContato && <a href={`mailto:${dono.emailContato}`}><Ic d={I.arquivo} /><span>E-mail</span></a>}
            </div>
            <div className="cv-abas cv-contato-abas" role="tablist" aria-label="Ficha do contato">
              <button type="button" role="tab" id="ct-aba-detalhes" aria-controls="ct-painel" aria-selected={aba === 'detalhes'} onClick={() => setAba('detalhes')}>Detalhes</button>
              <button type="button" role="tab" id="ct-aba-notas" aria-controls="ct-painel" aria-selected={aba === 'notas'} onClick={() => setAba('notas')}>Notas</button>
              <button type="button" role="tab" id="ct-aba-historico" aria-controls="ct-painel" aria-selected={aba === 'historico'} onClick={() => setAba('historico')}>Histórico</button>
            </div>
            <div id="ct-painel" role="tabpanel" aria-labelledby={`ct-aba-${aba}`} className="cv-contato-painel">
              {aba === 'detalhes' && (
                <>
                  <div className="cd-linhas">
                    <button type="button" className="cd-linha" aria-label="Editar telefone" onClick={() => setEditando('tel')}><small>Telefone</small><span data-vazio={!dono?.telefone || undefined}>{dono?.telefone ? telefoneTela(dono.telefone) : 'Não informado'}</span></button>
                    <button type="button" className="cd-linha" aria-label="Editar e-mail de contato" onClick={() => setEditando('mail')}><small>E-mail de contato</small><span data-vazio={!dono?.emailContato || undefined}>{dono?.emailContato || 'Não informado'}</span></button>
                    <button type="button" className="cd-linha" aria-label="Editar observação" onClick={() => setEditando('obs')}><small>Observação</small><span data-vazio={!dono?.obs || undefined}>{dono?.obs || 'Nenhuma observação'}</span></button>
                  </div>
                  {ref && <EditorEtiquetas refContato={ref} atuais={dono?.etiquetas ?? []} aoMudar={() => void recarregar()} />}
                  {contato && (
                    <div className="cv-contato-perigo">
                      <Button variant="secondary" loading={arquivar.isPending} onClick={() => arquivar.mutate(!contato.arquivadoEm)}>{contato.arquivadoEm ? 'Desarquivar' : 'Arquivar'}</Button>
                      <Button variant="secondary" loading={bloquear.isPending} onClick={() => (bloqueado ? bloquear.mutate(false) : setConfirmar('bloquear'))}>{bloqueado ? 'Desbloquear' : 'Bloquear'}</Button>
                      <Button variant="danger" onClick={() => setConfirmar('remover')}>Remover contato</Button>
                    </div>
                  )}
                  {dono && <small className="cv-contato-quem">Editado por {primeiroNome(nomes.get(dono.editadoPor ?? '') ?? dono.editadoPor ?? '')} em {new Date(dono.editadoEm).toLocaleDateString('pt-BR')}</small>}
                </>
              )}
              {aba !== 'detalhes' && ref && <NotasContato refContato={ref} aba={aba} eu={eu} nomes={nomes} aoMudar={() => void recarregar()} />}
            </div>
          </>
        )}
      </div>
      {contato && <ConfirmarComunidade aberto={confirmar === 'remover'} titulo="Remover contato" rotulo="Remover" aoFechar={() => setConfirmar(null)}
        texto={`Remover "${contato.nome}" dos contatos do escritório? Some para toda a equipe. Dá para desfazer logo em seguida.`} aoConfirmar={() => apagar.mutateAsync().then(() => {}, () => {})} />}
      {contato && <ConfirmarComunidade aberto={confirmar === 'bloquear'} titulo="Bloquear contato" rotulo="Bloquear" aoFechar={() => setConfirmar(null)}
        texto={`Bloquear "${contato.nome}"? Ligar e WhatsApp ficam escondidos para toda a equipe e o bloqueio fica registrado. Dá para desbloquear depois.`} aoConfirmar={() => bloquear.mutateAsync(true).then(() => {}, () => {})} />}
    </div>
  )
}

function EditorEtiquetas({ refContato, atuais, aoMudar }: { refContato: { id?: string; email?: string }; atuais: Etiqueta[]; aoMudar: () => void }) {
  const api = useApi()
  const toast = useToast()
  const [nova, setNova] = useState('')
  const [cor, setCor] = useState<string>(CORES_ETIQUETA[0])
  const [erro, setErro] = useState<string | null>(null)
  const salvar = useMutation({
    mutationFn: (l: Etiqueta[]) => api.contatoEtiquetas(refContato, l),
    onSuccess: () => { setNova(''); setErro(null); aoMudar() },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  function adicionar(e: FormEvent) {
    e.preventDefault()
    const l = [...atuais, { nome: nova.trim(), cor }]
    const m = validarEtiquetas(l); if (m) return setErro(m)
    salvar.mutate(l)
  }
  return (
    <fieldset className="cv-mod-grupo cv-etiq-editor">
      <legend>Etiquetas</legend>
      {atuais.length > 0
        ? <ul className="cv-etiquetas cv-etiquetas-grandes">{atuais.map((e) => (
            <li key={e.nome} style={{ ['--c' as string]: e.cor }}>{e.nome}<button type="button" aria-label={`Tirar a etiqueta ${e.nome}`} disabled={salvar.isPending} onClick={() => salvar.mutate(atuais.filter((x) => x.nome !== e.nome))}><Ic d={I.fechar} t={14} /></button></li>
          ))}</ul>
        : <p className="cv-mod-dica">Nenhuma etiqueta. Ex.: Perito, INSS, Parceiro.</p>}
      <form className="cv-etiq-nova" onSubmit={adicionar}>
        <input className="hv-input" aria-label="Nova etiqueta" placeholder="Nova etiqueta" maxLength={LIMITE_NOME_ETIQUETA} value={nova} onChange={(e) => { setNova(e.target.value); setErro(null) }} aria-invalid={!!erro || undefined} />
        <span className="gp-icones" role="radiogroup" aria-label="Cor da etiqueta">
          {CORES_ETIQUETA.map((c) => <button key={c} type="button" role="radio" aria-checked={cor === c} aria-label={`Cor ${CORES_ETIQUETA.indexOf(c) + 1}`} className="gp-cor" style={{ ['--c' as string]: c }} onClick={() => setCor(c)} />)}
        </span>
        <Button type="submit" variant="secondary" loading={salvar.isPending} disabled={!nova.trim()}>Adicionar</Button>
      </form>
      {erro && <p className="hv-error" role="alert">{erro}</p>}
    </fieldset>
  )
}

function NotasContato({ refContato, aba, eu, nomes, aoMudar }: { refContato: { id?: string; email?: string }; aba: 'notas' | 'historico'; eu: string; nomes: Map<string, string>; aoMudar: () => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const chave = ['contato-notas', refContato.id ?? refContato.email]
  const q = useQuery({ queryKey: chave, queryFn: () => api.contatoNotas(refContato) })
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const quem = (e: string | null) => (!e ? 'Alguém' : e === eu ? 'Você' : primeiroNome(nomes.get(e) ?? e))
  const salvar = useMutation({
    mutationFn: () => api.contatoNotaSalvar(refContato, texto),
    onSuccess: () => { setTexto(''); void qc.invalidateQueries({ queryKey: chave }); aoMudar() },
    onError: (e) => setErro((e as Error).message),
  })
  const apagar = useMutation({
    mutationFn: (id: string) => api.contatoNotaApagar(id),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: chave }); toast('Nota apagada. Fica registrado no histórico.') },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  if (q.isLoading) return <Carregando linhas={3} />
  if (q.isError) return <p className="cv-vazio">{(q.error as Error).message} <button type="button" className="cv-link" onClick={() => q.refetch()}>Tentar novamente</button></p>
  if (aba === 'historico') {
    const h = ordenarHistorico(q.data?.historico ?? [])
    return h.length
      ? <ol className="cv-historico">{h.map((x, i) => <li key={i}><b>{quem(x.quem)}</b> {x.oque}<time dateTime={x.quando}>{dataHoraCompleta(x.quando)}</time></li>)}</ol>
      : <p className="cv-vazio">Nada registrado ainda. Edições, etiquetas, notas, arquivamento e bloqueio aparecem aqui.</p>
  }
  return (
    <div className="cv-notas">
      <form onSubmit={(e) => { e.preventDefault(); const m = validarNota(texto); if (m) return setErro(m); setErro(null); salvar.mutate() }}>
        <label className="hv-field"><span>Nota interna (só a equipe vê)</span>
          <textarea className="hv-input" rows={3} maxLength={LIMITE_NOTA} value={texto} onChange={(e) => { setTexto(e.target.value); setErro(null) }} placeholder="Ex.: prefere contato por e-mail; atende perícias às terças" aria-invalid={!!erro || undefined} aria-describedby={erro ? 'nota-erro' : undefined} />
        </label>
        {erro && <p className="hv-error" role="alert" id="nota-erro">{erro}</p>}
        <Button type="submit" loading={salvar.isPending} disabled={!texto.trim()}>Salvar nota</Button>
      </form>
      {q.data?.notas.length ? (
        <ul className="cv-notas-lista">{q.data.notas.map((n) => (
          <li key={n.id}>
            <p data-selecionavel="sim">{n.texto}</p>
            <small>{quem(n.autor)} · {dataHoraCompleta(n.criadoEm)}</small>
            {n.autor === eu && <button type="button" className="cv-link cv-perigo" disabled={apagar.isPending} onClick={() => apagar.mutate(n.id)}>Apagar nota</button>}
          </li>
        ))}</ul>
      ) : <p className="cv-vazio">Nenhuma nota ainda.</p>}
    </div>
  )
}

// ---------- moderação (Coder) ----------
const VAZIA: ComunidadeForm = { nome: '', descricao: '', areas: [], soMasters: true, quemPosta: 'todos', anexos: true, audios: true, ativa: true, intervaloSeg: 30, links: false, aprovacao: false }

function Moderacao({ c, aoFechar }: { c: Comunidade | null; aoFechar: () => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const [f, setF] = useState<ComunidadeForm>(c ? { id: c.id, nome: c.nome, descricao: c.descricao ?? '', areas: c.areas ?? [], soMasters: c.soMasters, quemPosta: c.quemPosta, anexos: c.anexos, audios: c.audios, ativa: c.ativa, intervaloSeg: c.intervaloSeg, links: c.links, aprovacao: c.aprovacao } : VAZIA)
  const [erro, setErro] = useState<string | null>(null)
  const pessoas = useQuery({ queryKey: ['com-pessoas', c?.id], queryFn: () => api.comPessoas(c!.id), enabled: !!c })
  const pedidos = useQuery({ queryKey: ['com-pedidos', c?.id], queryFn: () => api.comPedidos(c!.id), enabled: !!c && f.aprovacao })
  const decidir = useMutation({
    mutationFn: (x: { esc: string; ok: boolean }) => api.comDecidirEntrada(c!.id, x.esc, x.ok),
    onSuccess: (_r, x) => { toast(x.ok ? 'Escritório aprovado.' : 'Pedido recusado.'); qc.invalidateQueries({ queryKey: ['com-pedidos', c?.id] }); qc.invalidateQueries({ queryKey: ['com-lista'] }) },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const salvar = useMutation({
    mutationFn: () => api.comSalvar(f),
    onSuccess: () => { toast(c ? 'Comunidade atualizada.' : 'Comunidade criada.'); qc.invalidateQueries({ queryKey: ['com-lista'] }); aoFechar() },
    onError: (e) => setErro((e as Error).message),
  })
  const silenciar = useMutation({
    mutationFn: (x: { email: string; horas: number | null }) => api.comSilenciar(c!.id, x.email, x.horas),
    onSuccess: (_r, x) => { toast(x.horas === 0 ? 'Envio liberado.' : 'Envio pausado.'); qc.invalidateQueries({ queryKey: ['com-pessoas', c?.id] }) },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const chave = (k: keyof ComunidadeForm, v: boolean) => setF({ ...f, [k]: v })
  return (
    <Dialog open onOpenChange={(v) => { if (!v) aoFechar() }} title={c ? `Moderar: ${c.nome}` : 'Nova comunidade'} variant="painel">
      <form className="hv-dialog-body cv-mod" onSubmit={(e) => { e.preventDefault(); const v = validarComunidade(f); if (v) return setErro(v); setErro(null); salvar.mutate() }}>
        <label className="hv-field"><span>Nome</span><input className="hv-input" maxLength={60} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Ex.: Gestores Trabalhistas HiAdv" /></label>
        <label className="hv-field"><span>Descrição</span><input className="hv-input" maxLength={200} value={f.descricao} onChange={(e) => setF({ ...f, descricao: e.target.value })} placeholder="Para quem é e sobre o que se fala aqui" /></label>
        <fieldset className="cv-mod-grupo">
          <legend>Quem participa</legend>
          <div className="cv-seg">
            <button type="button" aria-pressed={f.soMasters} onClick={() => chave('soMasters', true)}>Só gestores</button>
            <button type="button" aria-pressed={!f.soMasters} onClick={() => chave('soMasters', false)}>Toda a equipe</button>
          </div>
          <p className="cv-mod-dica">Áreas (sem nenhuma marcada, vale para todas):</p>
          <div className="rg-chips">
            {Object.entries(NOMES_AREAS).map(([k, n]) => (
              <label key={k} className="rg-chip"><input type="checkbox" checked={f.areas.includes(k)} onChange={(e) => setF({ ...f, areas: e.target.checked ? [...f.areas, k] : f.areas.filter((x) => x !== k) })} /><span>{n}</span></label>
            ))}
          </div>
        </fieldset>
        <fieldset className="cv-mod-grupo">
          <legend>O que pode ser enviado</legend>
          <div className="cv-seg">
            <button type="button" aria-pressed={f.quemPosta === 'todos'} onClick={() => setF({ ...f, quemPosta: 'todos' })}>Todos publicam</button>
            <button type="button" aria-pressed={f.quemPosta === 'moderadores'} onClick={() => setF({ ...f, quemPosta: 'moderadores' })}>Só a moderação</button>
          </div>
          <label className="cv-chave"><span>Arquivos e fotos</span><input type="checkbox" role="switch" checked={f.anexos} onChange={(e) => chave('anexos', e.target.checked)} /></label>
          <label className="cv-chave"><span>Áudios</span><input type="checkbox" role="switch" checked={f.audios} onChange={(e) => chave('audios', e.target.checked)} /></label>
          <label className="cv-chave"><span>Links externos<small>Desligado evita propaganda e captação entre escritórios</small></span><input type="checkbox" role="switch" checked={f.links} onChange={(e) => chave('links', e.target.checked)} /></label>
          <p className="cv-mod-dica">Intervalo entre mensagens da mesma pessoa:</p>
          <div className="cv-seg">
            {INTERVALOS.map((i) => <button key={i.seg} type="button" aria-pressed={f.intervaloSeg === i.seg} onClick={() => setF({ ...f, intervaloSeg: i.seg })}>{i.rotulo}</button>)}
          </div>
        </fieldset>
        <fieldset className="cv-mod-grupo">
          <legend>Entrada</legend>
          <label className="cv-chave"><span>Aprovar quem entra<small>Cada escritório pede entrada e a moderação aprova</small></span><input type="checkbox" role="switch" checked={f.aprovacao} onChange={(e) => chave('aprovacao', e.target.checked)} /></label>
          <label className="cv-chave"><span>Comunidade ativa</span><input type="checkbox" role="switch" checked={f.ativa} onChange={(e) => chave('ativa', e.target.checked)} /></label>
        </fieldset>
        {erro && <p className="hv-error" role="alert">{erro}</p>}
        {c && f.aprovacao && !!pedidos.data?.length && (
          <fieldset className="cv-mod-grupo">
            <legend>Pedidos de entrada</legend>
            <ul className="cv-mod-pessoas">
              {pedidos.data.map((x) => (
                <li key={x.escritorioId}>
                  <Avatar nome={x.escritorio} tam={32} />
                  <span className="cv-mod-nome">{x.escritorio}<small>{x.status === 'pendente' ? `pediu em ${new Date(x.pedidoEm).toLocaleDateString('pt-BR')}` : x.status === 'aprovado' ? 'participa' : 'recusado'}</small></span>
                  <span className="cv-mod-bts" role="group" aria-label={`Decidir entrada de ${x.escritorio}`}>
                    {x.status !== 'aprovado' && <button type="button" onClick={() => decidir.mutate({ esc: x.escritorioId, ok: true })}>Aprovar</button>}
                    {x.status !== 'recusado' && <button type="button" onClick={() => decidir.mutate({ esc: x.escritorioId, ok: false })}>{x.status === 'aprovado' ? 'Remover' : 'Recusar'}</button>}
                  </span>
                </li>
              ))}
            </ul>
          </fieldset>
        )}
        <Button type="submit" loading={salvar.isPending}>{c ? 'Salvar alterações' : 'Criar comunidade'}</Button>
        {c && (
          <fieldset className="cv-mod-grupo">
            <legend>Participantes ({pessoas.data?.length ?? '…'})</legend>
            <ul className="cv-mod-pessoas">
              {pessoas.data?.map((x) => (
                <li key={x.email}>
                  <Avatar nome={x.nome} tam={32} />
                  <span className="cv-mod-nome">{x.nome}<small>{x.escritorio ?? '—'}{x.silenciadoAte && ` · envio pausado ${x.silenciadoAte === 'sempre' ? 'até liberar' : `até ${new Date(x.silenciadoAte).toLocaleDateString('pt-BR')}`}`}</small></span>
                  {x.silenciadoAte
                    ? <Button size="sm" variant="secondary" onClick={() => silenciar.mutate({ email: x.email, horas: 0 })}>Liberar</Button>
                    : <span className="cv-mod-bts" role="group" aria-label={`Pausar envio de ${x.nome}`}>
                        <button type="button" onClick={() => silenciar.mutate({ email: x.email, horas: 24 })}>24 h</button>
                        <button type="button" onClick={() => silenciar.mutate({ email: x.email, horas: 168 })}>7 dias</button>
                        <button type="button" onClick={() => silenciar.mutate({ email: x.email, horas: null })}>Pausar</button>
                      </span>}
                </li>
              ))}
            </ul>
          </fieldset>
        )}
      </form>
    </Dialog>
  )
}
