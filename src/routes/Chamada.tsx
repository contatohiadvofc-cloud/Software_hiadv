import { RECURSO_VIDEO } from '../lib/recursos'
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, type PointerEvent as PEvt, type RefObject } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLocation } from '@tanstack/react-router'
import { gravarChamada, nomeGravacao, type Gravacao } from '../lib/gravador'
import { limiteChamada, plano as dadosPlano } from '../data/adesao'
import { useApi } from '../lib/contexto'
import { useToast } from '../design/components/Toast'
import { ChamadaMotor, type Participante } from '../lib/chamadaMotor'
import { iniciarTranscritor } from '../lib/transcritorReuniao'
import { AltoFalante, temFone } from '../lib/somChamada'
import { FALANDO, MINI_CHAVE, atalhoChamada, caber, cronometro, layoutPalco, lerMini, limitarMini, melhorGrade, miniInicial, nivelVoz, proporcaoQuadro, type Mini } from '../data/chamada'
import { iniciais } from '../data/conversas'
import './chamada.css'

/** Tempo do toque: sem ninguém entrar, a chamada de quem ligou encerra (o mesmo do aviso de chamada recebida). */
const LIMITE_CHAMANDO_MS = 45_000
import { Ic } from './Conversas'

const D = {
  minimizar: 'M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7',
  ampliar: 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7',
  mic: 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3',
  micOff: 'M1 1l22 22M9 9v3a3 3 0 0 0 5.1 2.1M15 9.3V5a3 3 0 0 0-5.9-.6M17 16.9A7 7 0 0 1 5 12v-2m14 0v2c0 .8-.1 1.5-.4 2.2M12 19v3',
  cam: 'M23 7l-7 5 7 5zM14 5H3a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z',
  camOff: 'M1 1l22 22M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2m5.7 0H14a2 2 0 0 1 2 2v3.3l1 1L23 7v10',
  tela: 'M2 4h20v12H2zM8 20h8M12 16v4',
  gravar: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  alto: 'M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14',
  virar: 'M20 7h-3.2l-1.8-2H9L7.2 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2zM9 13.5a3 3 0 0 1 5.2-2M15 12.5a3 3 0 0 1-5.2 2M14 9.5v2h-2M10 16.5v-2h2',
  pip: 'M3 5h18v14H3zM12 12h7v5h-7z',
  fixar: 'M12 17v5M9 3h6l-1 7 3 3H7l3-3z',
  redim: 'M21 15v6h-6M21 21l-7-7',
  sair: 'M10.7 13.3a16 16 0 0 0 3.4 2.4l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8M23 1 1 23',
}

/** Detecta quem está falando (analisa o som localmente, nada sai do aparelho). Acompanha a faixa, mesmo se ela for trocada. */
function useFalando(stream: MediaStream | null, ligado: boolean) {
  const [falando, setFalando] = useState(false)
  const faixa = stream?.getAudioTracks().find((t) => t.readyState === 'live')
  useEffect(() => {
    if (!faixa || !ligado || typeof AudioContext === 'undefined') { setFalando(false); return }
    const ctx = new AudioContext()
    const an = ctx.createAnalyser(); an.fftSize = 512
    ctx.createMediaStreamSource(new MediaStream([faixa])).connect(an)
    const buf = new Uint8Array(an.fftSize)
    let ultimo = 0
    const t = setInterval(() => {
      an.getByteTimeDomainData(buf)
      const agora = nivelVoz(buf) > FALANDO
      if (agora) ultimo = Date.now()
      setFalando(Date.now() - ultimo < 400)
    }, 120)
    return () => { clearInterval(t); setFalando(false); void ctx.close().catch(() => {}) }
  }, [faixa?.id, ligado]) // eslint-disable-line react-hooks/exhaustive-deps
  return falando
}

/**
 * Som de um participante: fica FORA da grade (um <audio> próprio), então mudar o layout, reduzir a janela,
 * compartilhar tela ou gravar nunca corta a voz de ninguém. Também detecta quem fala e tenta de novo se o navegador bloquear o som.
 */
function Voz({ chave, stream, ligado, tocar, mudoSaida, tentativa, aoFalar, aoBloqueio }: {
  chave: string; stream: MediaStream | null; ligado: boolean; tocar: boolean; mudoSaida?: boolean; tentativa: number
  aoFalar: (k: string, f: boolean) => void; aoBloqueio: (k: string, b: boolean) => void
}) {
  const a = useRef<HTMLAudioElement>(null)
  const falando = useFalando(stream, ligado)
  useEffect(() => { aoFalar(chave, falando); return () => aoFalar(chave, false) }, [falando]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = a.current
    if (!tocar || !el || !stream) return
    if (el.srcObject !== stream) el.srcObject = stream
    el.muted = !!mudoSaida
    const tentar = () => { void el.play().then(() => aoBloqueio(chave, false)).catch(() => aoBloqueio(chave, true)) }
    tentar()
    // pausou sozinho (ex.: o navegador suspendeu o som ao mudar de aba): volta a tocar
    const voltou = () => { if (!el.ended) tentar() }
    el.addEventListener('pause', voltou); stream.addEventListener('addtrack', tentar)
    document.addEventListener('visibilitychange', tentar)
    return () => { el.removeEventListener('pause', voltou); stream.removeEventListener('addtrack', tentar); document.removeEventListener('visibilitychange', tentar); aoBloqueio(chave, false) }
  }, [stream, tocar, mudoSaida, tentativa]) // eslint-disable-line react-hooks/exhaustive-deps
  // eslint-disable-next-line jsx-a11y/media-has-caption -- voz ao vivo da chamada (recurso congelado), sem faixa de legenda possível
  return tocar ? <audio ref={a} autoPlay className="ch-voz" aria-hidden="true" /> : null
}

type Item = { chave: string; tipo: 'cam' | 'tela'; nome: string; /** nome de verdade para a inicial (o rótulo pode ser "Você") */ nomeReal?: string; stream: MediaStream | null; eu?: boolean; instavel?: boolean; mudo?: boolean; semCamera?: boolean }

/** Um quadro. Câmera: enche o quadro, enquadrada no rosto (cover). Tela compartilhada: aparece inteira, sem cortar (contain). O som não passa por aqui. */
function Tile({ item, tamanho, falando, principal, fixado, aoFixar, mini }: { item: Item; tamanho?: { w: number; h: number }; falando?: boolean; principal?: boolean; fixado?: boolean; aoFixar?: () => void; mini?: boolean }) {
  const v = useRef<HTMLVideoElement>(null)
  const { stream, tipo } = item
  const temVideo = tipo === 'tela' || (!item.semCamera && !!stream?.getVideoTracks().some((t) => t.enabled && t.readyState === 'live' && !t.muted))
  useEffect(() => {
    const el = v.current; if (!el) return
    if (el.srcObject !== stream) el.srcObject = stream
    // alguns navegadores (iPhone) só tocam o vídeo de quem chega com play() explícito
    if (stream) void el.play().catch(() => {})
  }, [stream, temVideo])
  return (
    <div className="ch-tile" data-tipo={tipo} data-instavel={item.instavel || undefined} data-video={temVideo || undefined} data-falando={falando || undefined}
      data-eu={(item.eu && tipo === 'cam') || undefined} data-principal={principal || undefined} style={tamanho && tamanho.w > 0 ? { width: tamanho.w, height: tamanho.h } : undefined}>
      <video ref={v} autoPlay playsInline muted aria-hidden="true" />
      {!temVideo && <span className="ch-av" aria-hidden="true">{iniciais(item.nomeReal ?? item.nome)}</span>}
      <span className="ch-nome">
        {item.mudo && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-label="microfone desligado" role="img"><path d={D.micOff} /></svg>}
        {falando && !item.mudo && <i className="ch-eq" aria-hidden="true"><b /><b /><b /></i>}
        {item.nome}{item.instavel && ' · reconectando'}
        {falando && <span className="ch-sr"> (falando)</span>}
      </span>
      {aoFixar && !mini && <button type="button" className="ch-fixar" aria-pressed={!!fixado} aria-label={fixado ? `Soltar ${item.nome}` : `Fixar ${item.nome} em destaque`} title={fixado ? 'Soltar' : 'Fixar em destaque'} onClick={aoFixar}><Ic d={D.fixar} /></button>}
    </div>
  )
}

/** Mede a área útil de um elemento (sem o padding) e acompanha o redimensionamento. */
function useMedida(ref: RefObject<HTMLElement | null>) {
  const [m, setM] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return
    const ler = () => {
      const cs = getComputedStyle(el)
      const w = Math.floor(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight))
      const h = Math.floor(el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom))
      setM((x) => (x.w === w && x.h === h ? x : { w: Math.max(0, w), h: Math.max(0, h) }))
    }
    ler()
    if (typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(ler); ro.observe(el); return () => ro.disconnect() }
    addEventListener('resize', ler); return () => removeEventListener('resize', ler)
  }, [ref])
  return m
}

/** Tela da chamada: grade de pessoas (estilo Meet), palco para tela compartilhada, janela reduzida arrastável e controles. Áudio e vídeo vão direto entre os aparelhos. */
export function Chamada({ id, video, titulo, eu, aoSair }: { id: string; video: boolean; titulo: string; eu: { email: string; nome: string }; aoSair: () => void }) {
  const api = useApi()
  const toast = useToast()
  const [, atualizar] = useReducer((x: number) => x + 1, 0)
  const motor = useRef<ChamadaMotor | null>(null)
  const sairRef = useRef<() => Promise<void>>(async () => {})
  const [pronta, setPronta] = useState(false)
  const [inicio] = useState(Date.now())
  const [agora, setAgora] = useState(Date.now())
  const [semRede, setSemRede] = useState(typeof navigator !== 'undefined' && navigator.onLine === false)

  useEffect(() => {
    const canal = api.reuniaoCanal(id)
    if (!canal) { toast('Na prévia não há chamada de verdade.', 'danger'); aoSair(); return }
    // nos testes de chamada entre abas, cada aba pode se apresentar com outro nome
    const quem = { ...eu, nome: (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('hiadv-demo-nome')) || eu.nome }
    const m = new ChamadaMotor(canal, quem, atualizar)
    motor.current = m
    let trava: { release: () => Promise<void> } | null = null
    let pararTranscricao: (() => void) | null = null
    let voltar: (() => Promise<void>) | null = null
    api.reuniaoIce().then((ice) => { if (ice.length) m.iceServers = ice }).catch(() => {}).then(() => m.iniciar(RECURSO_VIDEO && video)).then(async () => {
      if (m.saiu) return
      setPronta(true)
      const transcrever = () => {
        pararTranscricao?.()
        const voz = m.local?.getAudioTracks()[0]
        pararTranscricao = voz ? iniciarTranscritor(voz, (b) => api.reuniaoFalaEnviar(id, b)) : null
      }
      transcrever()
      // controles da chamada na tela de bloqueio / central de notificações (onde o celular oferece)
      try {
        const ms = navigator.mediaSession as MediaSession & { setMicrophoneActive?: (a: boolean) => void; setCameraActive?: (a: boolean) => void }
        ms.metadata = new MediaMetadata({ title: `Chamada · ${titulo}`, artist: 'HiAdv', artwork: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }] })
        const acao = (a: string, fn: () => void) => { try { ms.setActionHandler(a as MediaSessionAction, fn) } catch { /* ação não suportada */ } }
        acao('hangup', () => void sairRef.current())
        acao('togglemicrophone', () => { m.alternarMic(); ms.setMicrophoneActive?.(m.micLigado()) })
        acao('togglecamera', () => { m.alternarCam(); ms.setCameraActive?.(m.camLigada()) })
      } catch { /* sem Media Session */ }
      // voltou da tela bloqueada ou de outro app: religa o microfone e reconecta
      voltar = async () => {
        if (document.visibilityState !== 'visible') return
        try { trava ??= await (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen') ?? null } catch { /* sem suporte */ }
        m.garantirAudio()
        if (await m.retomar()) { transcrever(); toast('Microfone religado. A chamada continua.') }
      }
      document.addEventListener('visibilitychange', voltar)
      m.local?.getTracks().forEach((t) => t.addEventListener('ended', () => void voltar?.()))
      try { trava = await (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen') ?? null } catch { /* sem suporte */ }
    }).catch((e: Error) => {
      if (m.saiu) return
      toast(/Permission|NotAllowed|denied/i.test(e.name + e.message) ? `Sem acesso ao ${video ? 'microfone ou à câmera' : 'microfone'}. Libere a permissão do navegador e tente de novo.` : e.message, 'danger')
      m.sair(); aoSair()
    })
    const t = setInterval(() => setAgora(Date.now()), 1000)
    const fechar = () => m.sair()
    // a internet caiu e voltou: refaz a conexão sem a pessoa precisar sair da chamada
    const off = () => setSemRede(true)
    const on = () => { setSemRede(false); m.aoVoltarRede(); toast('Internet de volta. Reconectando a chamada…') }
    addEventListener('pagehide', fechar); addEventListener('offline', off); addEventListener('online', on)
    return () => { clearInterval(t); removeEventListener('pagehide', fechar); removeEventListener('offline', off); removeEventListener('online', on); if (voltar) document.removeEventListener('visibilitychange', voltar); try { navigator.mediaSession.metadata = null } catch { /* nada */ } pararTranscricao?.(); m.sair(); void trava?.release().catch(() => {}) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // capacidade da chamada = total de acessos do plano (Júnior 2, Pleno 9, Sênior 13; Master conforme o contrato)
  const meus = useQuery({ queryKey: ['meus-recursos'], queryFn: () => api.meusRecursos(), staleTime: 300_000 })
  const limite = limiteChamada(meus.data?.plano ?? null)
  const conferiuLotacao = useRef(false)
  const m = motor.current
  const pessoas: Participante[] = m?.participantes() ?? []
  useEffect(() => {
    if (!pronta || conferiuLotacao.current || !meus.isSuccess) return
    const t = setTimeout(() => {
      conferiuLotacao.current = true
      const n = (motor.current?.participantes().length ?? 0) + 1
      if (n > limite) {
        const nome = meus.data?.plano ? dadosPlano(meus.data.plano).nome : ''
        toast(`A chamada está cheia: ${nome ? `o plano ${nome}` : 'o plano'} permite até ${limite} pessoas por chamada.`, 'danger')
        void sairRef.current()
      }
    }, 2500)
    return () => clearTimeout(t)
  }, [pronta, meus.isSuccess, limite]) // eslint-disable-line react-hooks/exhaustive-deps
  const chaveSom = pessoas.map((p) => p.id + (p.stream ? p.stream.id + p.stream.getAudioTracks().map((t) => t.id).join('') : '')).join('|')
  const [alto, setAlto] = useState(false)
  const [mini, setMini] = useState(false)
  // mudou de tela no HiAdv: a chamada continua, reduzida no canto
  const caminho = useLocation({ select: (l) => l.pathname })
  const primeiroCaminho = useRef(caminho)
  useEffect(() => { if (caminho !== primeiroCaminho.current) setMini(true) }, [caminho])

  // ---- quem está falando, som bloqueado pelo navegador e fixação de quadro
  const [falam, setFalam] = useState<Record<string, boolean>>({})
  const aoFalar = useCallback((k: string, f: boolean) => setFalam((x) => (!!x[k] === f ? x : { ...x, [k]: f })), [])
  const [bloqueados, setBloqueados] = useState<string[]>([])
  const aoBloqueio = useCallback((k: string, b: boolean) => setBloqueados((x) => (b ? (x.includes(k) ? x : [...x, k]) : x.includes(k) ? x.filter((y) => y !== k) : x)), [])
  const [tentativaSom, setTentativaSom] = useState(0)
  const [fixado, setFixado] = useState<string | null>(null)

  // ---- gravação
  const gravacao = useRef<Gravacao | null>(null)
  const [gravando, setGravando] = useState(false)
  const [perguntaGravar, setPerguntaGravar] = useState(false)
  const cancelarGravar = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (perguntaGravar) cancelarGravar.current?.focus() }, [perguntaGravar])
  async function alternarGravacao() {
    if (gravacao.current) { await terminarGravacao(); return }
    setPerguntaGravar(true)
  }
  async function comecarGravacao() {
    setPerguntaGravar(false)
    try {
      const g = await gravarChamada(() => ({ local: motor.current?.local ?? null, remotas: (motor.current?.participantes() ?? []).map((p) => p.stream).filter((x): x is MediaStream => !!x) }))
      gravacao.current = g; setGravando(true); motor.current?.marcarGravacao(true)
      g.aoTerminar(() => { if (gravacao.current === g) void terminarGravacao() })
      // gravar não pode calar ninguém: confere o microfone e manda o som dos colegas tocar de novo
      setTentativaSom((x) => x + 1)
      toast('Gravando. Clique em "Parar" para salvar o arquivo.')
    } catch (e) { if (!/NotAllowed|Abort/i.test((e as Error).name)) toast('Não foi possível gravar neste navegador. Use o Chrome ou o Edge no computador.', 'danger') }
  }
  async function terminarGravacao() {
    const g = gravacao.current; if (!g) return
    gravacao.current = null; setGravando(false); motor.current?.marcarGravacao(false)
    const blob = await g.parar()
    setTentativaSom((x) => x + 1)
    if (!blob.size) return
    const url = URL.createObjectURL(blob); const a = document.createElement('a')
    a.href = url; a.download = nomeGravacao(new Date(), blob.type); document.body.append(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    toast('Gravação salva na pasta de downloads.')
  }
  useEffect(() => () => { void gravacao.current?.parar() }, [])
  // quem entra ou sai durante a gravação entra (ou sai) da mistura
  useEffect(() => { gravacao.current?.atualizarVozes() }, [chaveSom, m?.local])
  async function alternarTela() {
    await m?.compartilharTela()
    // a captura de tela não pode calar ninguém: o som dos colegas volta a tocar e o microfone é conferido
    setTentativaSom((x) => x + 1); m?.garantirAudio()
  }

  const [fone, setFone] = useState(false)
  const falante = useRef<AltoFalante | null>(null)
  useEffect(() => {
    const ver = () => void temFone().then(setFone)
    ver()
    navigator.mediaDevices?.addEventListener?.('devicechange', ver)
    return () => navigator.mediaDevices?.removeEventListener?.('devicechange', ver)
  }, [pronta])
  useEffect(() => {
    if (!alto) { falante.current?.desligar(); falante.current = null; return }
    if (!falante.current) { const f = new AltoFalante(); if (!f.ligar()) { setAlto(false); return } falante.current = f }
    falante.current.atualizar(pessoas.map((p) => p.stream).filter((x): x is MediaStream => !!x))
  }, [alto, chaveSom]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => falante.current?.desligar(), [])
  const celular = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
  async function sair() {
    if (gravacao.current) await terminarGravacao()
    m?.sair()
    if (pessoas.length === 0) { try { await api.reuniaoEncerrar(id) } catch { /* encerra sozinha depois */ } }
    aoSair()
  }
  sairRef.current = sair
  // Esc: fecha a pergunta de gravar; senão reduz a chamada para o canto (C-046: a tela cheia não prende o foco)
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return
      if (perguntaGravar) { e.preventDefault(); setPerguntaGravar(false) } else if (!mini) { e.preventDefault(); setMini(true) }
    }
    addEventListener('keydown', esc); return () => removeEventListener('keydown', esc)
  }, [perguntaGravar, mini])
  // quem liga vê "Chamando…"; se ninguém entrar no tempo do toque, encerra sozinha (C-030)
  const alguemEntrou = useRef(false)
  if (pessoas.length > 0) alguemEntrou.current = true
  useEffect(() => {
    if (!pronta || alguemEntrou.current || pessoas.length > 0 || agora - inicio < LIMITE_CHAMANDO_MS) return
    toast('Ninguém atendeu. A chamada foi encerrada.')
    void sairRef.current()
  }, [agora, pronta, pessoas.length]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- atalhos: M liga/desliga o microfone, V a câmera (fora de campos de texto)
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null
      const a = atalhoChamada({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, alvo: { tag: alvo?.tagName, editavel: !!alvo?.isContentEditable } })
      if (!a || e.repeat) return
      const mm = motor.current; if (!mm) return
      e.preventDefault()
      if (a === 'mic') mm.alternarMic(); else if (mm.temCamera()) mm.alternarCam()
    }
    addEventListener('keydown', tecla); return () => removeEventListener('keydown', tecla)
  }, [])

  // ---- itens da tela (câmeras e telas compartilhadas)
  const itens: Item[] = [
    ...pessoas.map((p): Item => ({ chave: p.id, tipo: 'cam', nome: p.nome, stream: p.stream, instavel: p.instavel, mudo: !p.mic, semCamera: !p.cam })),
    ...pessoas.filter((p) => p.tela).map((p): Item => ({ chave: `${p.id}-tela`, tipo: 'tela', nome: `Tela de ${p.nome.split(' ')[0]}`, stream: p.tela })),
    ...(m?.tela ? [{ chave: 'tela-eu', tipo: 'tela', nome: 'Sua tela', stream: m.tela, eu: true } as Item] : []),
    { chave: 'eu', tipo: 'cam', nome: 'Você', nomeReal: eu.nome, stream: m?.local ?? null, eu: true, mudo: !m?.micLigado(), semCamera: !m?.camLigada() },
  ]
  const palcoItem = itens.find((i) => i.chave === fixado) ?? itens.find((i) => i.tipo === 'tela')
  const falante1 = pessoas.find((p) => falam[p.id])
  const principalMini = palcoItem ?? (falante1 && itens.find((i) => i.chave === falante1.id)) ?? itens.find((i) => i.tipo === 'cam' && !i.eu) ?? itens[itens.length - 1]!
  const noPalco = mini ? principalMini : palcoItem
  const gradeRef = useRef<HTMLDivElement>(null)
  const area = useMedida(gradeRef)
  const ar = proporcaoQuadro(area.w, area.h)
  const faixa = noPalco ? itens.filter((i) => i !== noPalco) : []
  const lay = layoutPalco(area.w, area.h, faixa.length)
  const grade = melhorGrade(area.w, area.h, itens.length, ar)
  const fixar = (i: Item) => () => setFixado((x) => (x === i.chave ? null : i.chave))
  const tile = (i: Item, tamanho?: { w: number; h: number }, extra?: { principal?: boolean }) => (
    <Tile key={i.chave} item={i} tamanho={tamanho} falando={i.tipo === 'cam' && !!falam[i.eu ? 'eu' : i.chave]} fixado={fixado === i.chave} aoFixar={itens.length > 1 ? fixar(i) : undefined} mini={mini} principal={extra?.principal} />
  )

  // ---- janela reduzida: arrastar, redimensionar, lembrar a posição
  const miniRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<Mini | null>(() => lerMini(typeof localStorage !== 'undefined' ? localStorage : undefined))
  const vp = () => ({ w: window.innerWidth, h: window.innerHeight })
  const guardar = (x: Mini) => { try { localStorage.setItem(MINI_CHAVE, JSON.stringify(x)) } catch { /* sem armazenamento */ } }
  useLayoutEffect(() => {
    if (!mini) return
    const ajusta = () => { const alto = miniRef.current?.offsetHeight ?? 220; setPos((p) => limitarMini(p ?? miniInicial(vp(), alto), vp(), alto)) }
    ajusta(); addEventListener('resize', ajusta); return () => removeEventListener('resize', ajusta)
  }, [mini])
  const arrasto = useRef<{ x: number; y: number; ox: number; oy: number; ow: number; modo: 'mover' | 'redim' } | null>(null)
  const iniciarArrasto = (modo: 'mover' | 'redim') => (e: PEvt<HTMLElement>) => {
    if (!mini || !pos || (modo === 'mover' && (e.target as HTMLElement).closest('button'))) return
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId)
    arrasto.current = { x: e.clientX, y: e.clientY, ox: pos.x, oy: pos.y, ow: pos.w, modo }
  }
  const moverArrasto = (e: PEvt<HTMLElement>) => {
    const d = arrasto.current; if (!d) return
    const alto = miniRef.current?.offsetHeight ?? 220
    setPos(d.modo === 'mover' ? limitarMini({ x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y, w: d.ow }, vp(), alto) : limitarMini({ x: d.ox, y: d.oy, w: d.ow + e.clientX - d.x }, vp(), alto))
  }
  const soltarArrasto = () => { if (arrasto.current) { arrasto.current = null; setPos((p) => { if (p) guardar(p); return p }) } }
  const tecladoMini = (e: React.KeyboardEvent, modo: 'mover' | 'redim') => {
    const passo = e.shiftKey ? 48 : 16
    const dx = e.key === 'ArrowRight' ? passo : e.key === 'ArrowLeft' ? -passo : 0
    const dy = e.key === 'ArrowDown' ? passo : e.key === 'ArrowUp' ? -passo : 0
    if (!dx && !dy) return
    e.preventDefault()
    setPos((p) => {
      if (!p) return p
      const alto = miniRef.current?.offsetHeight ?? 220
      const n = limitarMini(modo === 'mover' ? { ...p, x: p.x + dx, y: p.y + dy } : { ...p, w: p.w + dx * 1.5 - dy * 1.5 }, vp(), alto)
      guardar(n); return n
    })
  }
  const pipOk = typeof document !== 'undefined' && !!document.pictureInPictureEnabled
  async function janelaFlutuante() {
    try {
      if (document.pictureInPictureElement) { await document.exitPictureInPicture(); return }
      const v = document.querySelector<HTMLVideoElement>('.ch .ch-tile[data-principal] video') ?? document.querySelector<HTMLVideoElement>('.ch .ch-tile[data-video] video')
      if (!v || !v.srcObject) { toast('Ninguém está com vídeo para destacar agora.'); return }
      await v.requestPictureInPicture()
    } catch { toast('Este navegador não abriu a janela flutuante. Use o botão de reduzir.', 'danger') }
  }

  const estiloMini = mini && pos ? { width: pos.w, inset: `${pos.y}px auto auto ${pos.x}px` } as const : undefined
  const n = pessoas.length + 1
  const alguemGravando = gravando || pessoas.some((p) => p.gravando)
  const qtdTela = itens.filter((i) => i.tipo === 'tela').length

  return (
    <div className="ch" ref={miniRef} data-mini={mini || undefined} style={estiloMini} role="dialog" aria-label={`Chamada: ${titulo}`}>
      <header className="ch-topo" onPointerDown={iniciarArrasto('mover')} onPointerMove={moverArrasto} onPointerUp={soltarArrasto} onPointerCancel={soltarArrasto}
        {...(mini ? { tabIndex: 0, role: 'group', 'aria-label': 'Mover a janela da chamada: arraste ou use as setas do teclado', onKeyDown: (e: React.KeyboardEvent) => tecladoMini(e, 'mover') } : {})}>
        <div><b>{titulo}</b><span><span role="status" aria-live="polite" className="ch-contagem">{pronta ? `${n} ${n === 1 ? 'pessoa' : 'pessoas'} na chamada` : 'Conectando…'}</span>{pronta && ` · ${cronometro(agora - inicio)}`}</span></div>
        <button type="button" className="ch-mini-botao" aria-label={mini ? 'Ampliar a chamada' : 'Reduzir a chamada'} title={mini ? 'Voltar para a chamada em tela cheia' : 'Reduzir e continuar usando o HiAdv'} onClick={() => setMini(!mini)}><Ic d={mini ? D.ampliar : D.minimizar} /></button>
        <span className="ch-fone" data-fone={fone || undefined} title={fone ? 'Fone conectado: só a sua voz é captada, sem eco.' : 'Sem fone: o eco e o ruído ao redor são reduzidos. Para captar só a sua voz, use fone com microfone.'}>{fone ? 'Fone conectado' : 'Sem fone · use fone para isolar sua voz'}</span>
        {alguemGravando
          ? <span className="ch-gravando" role="status"><i aria-hidden="true" />{gravando ? 'Você está gravando' : `${pessoas.filter((p) => p.gravando).map((p) => p.nome.split(' ')[0]).join(', ')} está gravando`}</span>
          : <span className="ch-seguro" title="Áudio e vídeo vão direto entre os aparelhos. Só grava quem clicar em Gravar, e todos veem o aviso. O que cada um fala vira texto no histórico da conversa.">Transcrição ligada · só o texto é guardado</span>}
      </header>
      {/* o som dos participantes fica fora da grade: mudar o layout, reduzir a janela, compartilhar ou gravar não o interrompe */}
      <Voz chave="eu" stream={m?.local ?? null} ligado={!!m?.micLigado()} tocar={false} tentativa={0} aoFalar={aoFalar} aoBloqueio={aoBloqueio} />
      {pessoas.map((p) => <Voz key={p.id} chave={p.id} stream={p.stream} ligado={p.mic} tocar mudoSaida={alto} tentativa={tentativaSom} aoFalar={aoFalar} aoBloqueio={aoBloqueio} />)}
      {semRede && <p className="ch-aviso" role="status">Sem internet. A chamada volta sozinha quando a conexão voltar.</p>}
      {bloqueados.length > 0 && <button type="button" className="ch-aviso ch-aviso-botao" onClick={() => setTentativaSom((x) => x + 1)}>O navegador bloqueou o som. Toque aqui para ouvir a chamada.</button>}
      <div className="ch-grade" ref={gradeRef} data-modo={mini ? 'mini' : noPalco ? 'palco' : 'grade'} data-lateral={(!mini && noPalco && lay.lateral) || undefined} data-n={Math.min(itens.length, 9)} data-telas={qtdTela || undefined}>
        {mini && <div className="ch-mini-quadro">{tile(principalMini, undefined, { principal: true })}</div>}
        {!mini && !noPalco && <div className="ch-quadros" style={grade.largura ? { gap: 8 } : undefined}>{itens.map((i) => tile(i, { w: grade.largura, h: grade.altura }, { principal: i === itens[0] }))}</div>}
        {!mini && noPalco && (
          <>
            <div className="ch-palco" style={area.w ? { width: lay.palco.w, height: lay.palco.h } : undefined}>
              {tile(noPalco, noPalco.tipo === 'tela' ? { w: lay.palco.w, h: lay.palco.h } : caber(lay.palco.w, lay.palco.h, ar), { principal: true })}
            </div>
            <div className="ch-faixa" style={area.w ? (lay.lateral ? { width: lay.faixa } : { height: lay.faixa }) : undefined}>
              {faixa.map((i) => tile(i, lay.quadro))}
            </div>
          </>
        )}
        {pronta && pessoas.length === 0 && !mini && <p className="ch-espera" role="status">{alguemEntrou.current ? 'Todos saíram. Você ainda está na chamada.' : `Chamando… Quem está na conversa vê o aviso para atender. Encerra sozinha em ${Math.max(0, Math.ceil((LIMITE_CHAMANDO_MS - (agora - inicio)) / 1000))} s se ninguém entrar.`}</p>}
      </div>
      {mini && <button type="button" className="ch-redim" aria-label="Redimensionar a janela da chamada: arraste ou use as setas do teclado" title="Redimensionar" onPointerDown={iniciarArrasto('redim')} onPointerMove={moverArrasto} onPointerUp={soltarArrasto} onPointerCancel={soltarArrasto} onKeyDown={(e) => tecladoMini(e, 'redim')}><Ic d={D.redim} /></button>}
      {perguntaGravar && (
        <div className="ch-pergunta" role="alertdialog" aria-modal="true" aria-labelledby="ch-pergunta-t" aria-describedby="ch-pergunta-d">
          <div>
            <h2 id="ch-pergunta-t">Gravar a chamada?</h2>
            <p id="ch-pergunta-d">Todos na chamada verão o aviso "gravando" (LGPD: avise antes e só grave com o consentimento de quem participa). O arquivo fica só no seu computador. Na próxima janela, escolha esta aba (ou a tela inteira) e marque "Compartilhar áudio".</p>
            <div className="ch-pergunta-bts">
              <button type="button" ref={cancelarGravar} onClick={() => setPerguntaGravar(false)}>Cancelar</button>
              <button type="button" className="ch-pergunta-sim" onClick={() => void comecarGravacao()}>Gravar</button>
            </div>
          </div>
        </div>
      )}
      <footer className="ch-controles">
        <button type="button" className="ch-ctl-essencial" aria-pressed={!m?.micLigado()} aria-keyshortcuts="M" aria-label="Silenciar microfone" title={`${m?.micLigado() ? 'Microfone ligado: toque para silenciar' : 'Você está no mudo: toque para falar'} (M)`} onClick={() => m?.alternarMic()}><Ic d={m?.micLigado() ? D.mic : D.micOff} /><small>{m?.micLigado() ? 'Microfone' : 'No mudo'}</small></button>
        {RECURSO_VIDEO && m?.temCamera() && <button type="button" className="ch-ctl-extra" aria-pressed={!m.camLigada()} aria-keyshortcuts="V" aria-label="Desligar câmera" title={`${m.camLigada() ? 'Desligar' : 'Ligar'} a câmera (V)`} onClick={() => m.alternarCam()}><Ic d={m.camLigada() ? D.cam : D.camOff} /><small>{m.camLigada() ? 'Câmera' : 'Sem câmera'}</small></button>}
        {RECURSO_VIDEO && m?.temCamera() && celular && <button type="button" className="ch-ctl-extra" aria-label="Virar câmera" onClick={() => void m.virarCamera()}><Ic d={D.virar} /><small>Virar</small></button>}
        {RECURSO_VIDEO && 'getDisplayMedia' in (navigator.mediaDevices ?? {}) && !celular && <button type="button" className="ch-ctl-extra" aria-pressed={!!m?.tela} aria-label="Compartilhar tela" onClick={() => void alternarTela()}><Ic d={D.tela} /><small>{m?.tela ? 'Parar tela' : 'Tela'}</small></button>}
        {RECURSO_VIDEO && 'getDisplayMedia' in (navigator.mediaDevices ?? {}) && typeof MediaRecorder !== 'undefined' && !celular && <button type="button" className={`ch-ctl-extra${gravando ? ' ch-rec' : ''}`} aria-pressed={gravando} aria-label={gravando ? 'Parar a gravação e salvar' : 'Gravar a chamada'} onClick={() => void alternarGravacao()}><Ic d={D.gravar} /><small>{gravando ? 'Parar' : 'Gravar'}</small></button>}
        <button type="button" className="ch-ctl-extra" aria-pressed={alto} aria-label={alto ? 'Voltar ao som normal' : 'Alto-falante: som mais alto'} onClick={() => setAlto(!alto)}><Ic d={D.alto} /><small>{alto ? 'Alto ✓' : 'Alto-falante'}</small></button>
        {RECURSO_VIDEO && pipOk && <button type="button" className="ch-ctl-extra" aria-label="Janela flutuante do navegador" title="Abrir o vídeo numa janela flutuante, fora do HiAdv" onClick={() => void janelaFlutuante()}><Ic d={D.pip} /><small>Flutuar</small></button>}
        {mini && <button type="button" className="ch-ctl-mini" aria-label="Voltar para a chamada em tela cheia" onClick={() => setMini(false)}><Ic d={D.ampliar} /><small>Voltar</small></button>}
        <button type="button" className="ch-sair ch-ctl-essencial" aria-label="Sair da chamada" onClick={() => void sair()}><Ic d={D.sair} /><small>Sair</small></button>
      </footer>
    </div>
  )
}
