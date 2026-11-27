// Motor da chamada em grupo (malha: cada aparelho conversa direto com cada outro). Até ~6 pessoas fica leve.
//
// REGRA DE OURO: o microfone e o áudio dos outros NUNCA param por causa de compartilhar tela ou gravar.
//  - a tela vai numa faixa de vídeo SEPARADA (nunca troca nem para a faixa do microfone ou da câmera);
//  - cada colega tem os "envios" guardados por tipo (áudio, câmera, tela): trocar um nunca mexe nos outros;
//  - um vigia (garantirAudio) confere de tempos em tempos que o microfone segue ligado e preso ao envio de áudio.
import {
  ICE, devoLigar, penalidadePorRede, qualidadeTela, qualidadeVideo, suavizarPenalidade,
  type CanalChamada, type Estado, type Presenca, type Sinal,
} from '../data/chamada'

export type Participante = { id: string; email: string; nome: string; stream: MediaStream | null; tela: MediaStream | null; instavel: boolean; mic: boolean; cam: boolean; gravando: boolean }
type Envios = { audio?: RTCRtpSender; cam?: RTCRtpSender; tela?: RTCRtpSender }
type Par = {
  fila: Promise<void>; pendentes: RTCIceCandidateInit[]; pc: RTCPeerConnection; email: string; nome: string
  fazendoOferta: boolean; ignorar: boolean; educado: boolean; stream: MediaStream | null; tela: MediaStream | null
  visto: boolean; estado: Estado; envios: Envios; rede: { penal: number; boas: number }
  queda?: ReturnType<typeof setTimeout>; tentativaIce?: ReturnType<typeof setTimeout>
}

const AUDIO_MIC = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1, sampleRate: 48000, voiceIsolation: true } as MediaTrackConstraints
/** Tempo (ms) até desistir de uma conexão caída e refazê-la do zero. */
export const TEMPO_QUEDA = 20_000

export class ChamadaMotor {
  readonly meuId = Math.random().toString(36).slice(2) + Date.now().toString(36)
  local: MediaStream | null = null
  tela: MediaStream | null = null
  private pares = new Map<string, Par>()
  /** Última lista de quem está no canal (para dar nome a quem chega pelo sinal antes da lista). */
  private vivos = new Map<string, Presenca>()
  /** Servidores de conexão (STUN e, quando configurado, TURN para atravessar redes de operadora e firewalls). */
  iceServers: RTCIceServer[] = ICE
  private aoMudar: () => void
  /** O que a pessoa pediu: mudo ou não. O vigia respeita isso e só corrige o que NÃO foi pedido por ela. */
  private mudo = false
  private vigia?: ReturnType<typeof setInterval>
  private monitor?: ReturnType<typeof setInterval>

  constructor(private canal: CanalChamada, private eu: { email: string; nome: string }, aoMudar: () => void) {
    this.aoMudar = aoMudar
    canal.aoSinal((s) => {
      // o outro lado refez a conexão: descarta a velha ANTES de criar a nova (o sinal seguinte já cai numa conexão limpa)
      if (s.reiniciar) { this.fechar(s.de); return }
      // cada aparelho processa os sinais de um colega em ordem: sem isso, um candidato podia chegar
      // antes da descrição terminar de ser aplicada e era descartado, e a conexão não fechava.
      const p = this.parDe(s)
      p.fila = p.fila.then(() => this.aoSinal(s, p)).catch(() => {})
    })
    canal.aoPresenca((vivos) => this.sincronizar(vivos))
  }

  /** Saiu (ou a tela fechou) antes do navegador entregar o microfone/câmera: o que chegar depois é desligado na hora. */
  private encerrado = false
  get saiu() { return this.encerrado }

  async iniciar(video: boolean) {
    const fluxo = await navigator.mediaDevices.getUserMedia({
      // cancelamento de eco e de ruído ligados; isolamento de voz onde o navegador oferece (corta vozes e sons ao redor)
      audio: AUDIO_MIC,
      video: video ? { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 }, facingMode: 'user' } : false,
    })
    // privacidade: microfone e câmera não ficam ligados se a pessoa já saiu da chamada
    if (this.encerrado) { fluxo.getTracks().forEach((t) => t.stop()); return }
    this.local = fluxo
    this.local.getVideoTracks().forEach((t) => { t.contentHint = 'motion' })
    await this.canal.entrar({ id: this.meuId, email: this.eu.email, nome: this.eu.nome, video } satisfies Presenca)
    this.vigia = setInterval(() => this.garantirAudio(), 4000)
    this.monitor = setInterval(() => void this.lerRede(), 5000)
    this.aoMudar()
  }

  participantes(): Participante[] {
    return [...this.pares.entries()].map(([id, p]) => ({ id, email: p.email, nome: p.nome, stream: p.stream, tela: p.tela,
      instavel: p.pc.connectionState === 'disconnected' || p.pc.connectionState === 'failed', mic: p.estado.mic, cam: p.estado.cam, gravando: !!p.estado.gravando }))
  }

  private faixaMic() { return this.local?.getAudioTracks()[0] }
  micLigado() { const t = this.faixaMic(); return !!t && !this.mudo && t.readyState === 'live' }
  camLigada() { return !!this.local?.getVideoTracks().some((t) => t.enabled && t.readyState === 'live') }
  temCamera() { return !!this.local?.getVideoTracks().length }
  alternarMic() { this.mudo = !this.mudo; const t = this.faixaMic(); if (t) t.enabled = !this.mudo; this.avisarEstado(); this.aoMudar() }
  alternarCam() { this.local?.getVideoTracks().forEach((t) => { t.enabled = !t.enabled }); this.avisarEstado(); this.aoMudar() }
  gravando = false
  marcarGravacao(sim: boolean) { this.gravando = sim; this.avisarEstado(); this.aoMudar(); this.garantirAudio() }
  private meuEstado(): Estado { return { mic: this.micLigado(), cam: this.camLigada(), gravando: this.gravando } }
  /** Conta para os outros se o microfone e a câmera estão ligados (aparece "mudo" na tela deles). */
  avisarEstado(para?: string) {
    const estado = this.meuEstado()
    if (para) return this.enviar(para, { estado })
    this.pares.forEach((_p, id) => this.enviar(id, { estado }))
  }

  /**
   * Vigia do áudio: garante que o microfone local está vivo, ligado (se a pessoa não pediu mudo) e preso ao envio
   * de áudio de TODOS os colegas. Chamado ao compartilhar, parar de compartilhar, gravar, voltar à aba e a cada 4 s.
   * Devolve quantas correções fez (0 = tudo certo).
   */
  garantirAudio(): number {
    const mic = this.faixaMic(); if (!mic || mic.readyState !== 'live') return 0
    let acertos = 0
    if (mic.enabled === this.mudo) { mic.enabled = !this.mudo; acertos++ }
    this.pares.forEach((p) => {
      const envio = p.envios.audio
      if (!envio) { p.envios.audio = p.pc.addTrack(mic, this.local!); acertos++; return }
      if (envio.track !== mic) { acertos++; void envio.replaceTrack(mic).catch(() => {}) }
    })
    if (acertos) { this.avisarEstado(); this.aoMudar() }
    return acertos
  }

  /** No celular: troca entre câmera frontal e traseira sem derrubar a chamada. */
  async virarCamera() {
    const atual = this.local?.getVideoTracks()[0]; if (!atual) return
    const frente = (atual.getSettings().facingMode ?? 'user') === 'user'
    let nova: MediaStreamTrack
    try {
      nova = (await navigator.mediaDevices.getUserMedia({ video: { facingMode: frente ? 'environment' : 'user', width: { ideal: 1280 }, height: { ideal: 720 } } })).getVideoTracks()[0]!
    } catch { return }
    nova.enabled = atual.enabled
    this.trocarFaixa(atual, nova, 'cam')
    this.aoMudar()
  }

  async compartilharTela() {
    if (this.tela) return this.pararTela()
    let captura: MediaStream
    // áudio da captura desligado: a única faixa de áudio que sai daqui é o microfone (o som do sistema vai só para a gravação)
    try { captura = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 } }, audio: false }) } catch { return }
    // se o navegador mandou áudio mesmo assim, descarta só ESSA faixa (jamais a do microfone)
    captura.getAudioTracks().forEach((t) => { captura.removeTrack(t); t.stop() })
    const tr = captura.getVideoTracks()[0]
    if (!tr) { captura.getTracks().forEach((t) => t.stop()); return }
    this.tela = captura
    tr.contentHint = 'detail'
    tr.onended = () => this.pararTela()
    this.pares.forEach((p) => this.anexarTela(p))
    this.garantirAudio()
    this.aoMudar()
  }
  pararTela() {
    if (!this.tela) return
    this.pares.forEach((p) => {
      if (p.envios.tela) { try { p.pc.removeTrack(p.envios.tela) } catch { /* conexão já fechada */ } p.envios.tela = undefined }
    })
    // para só as faixas da captura; as do microfone e da câmera ficam intactas
    this.tela.getTracks().filter((t) => !this.local?.getTracks().includes(t)).forEach((t) => t.stop())
    this.tela = null
    this.garantirAudio()
    this.aoMudar()
  }
  private anexarTela(p: Par) {
    const tr = this.tela?.getVideoTracks()[0]; if (!tr || p.envios.tela) return
    p.envios.tela = p.pc.addTrack(tr, this.tela!)
    this.ajustarQualidade()
  }

  /**
   * Volta da tela bloqueada ou do segundo plano: o celular costuma desligar o microfone do navegador.
   * Pega um microfone novo (e a câmera, se tinha) e troca na conexão sem derrubar a chamada; reconecta quem caiu.
   * Devolve true se precisou trocar o microfone.
   */
  async retomar(): Promise<boolean> {
    if (!this.local) return false
    let trocou = false
    const audio = this.local.getAudioTracks()[0]
    if (!audio || audio.readyState === 'ended' || audio.muted) {
      try {
        const nova = (await navigator.mediaDevices.getUserMedia({ audio: AUDIO_MIC })).getAudioTracks()[0]!
        nova.enabled = !this.mudo
        this.trocarFaixa(audio, nova, 'audio')
        trocou = true
      } catch { /* sem permissão agora: tenta de novo na próxima volta */ }
    }
    const video = this.local.getVideoTracks()[0]
    if (video && (video.readyState === 'ended' || video.muted)) {
      try {
        const nova = (await navigator.mediaDevices.getUserMedia({ video: { facingMode: video.getSettings().facingMode ?? 'user', width: { ideal: 640 }, height: { ideal: 360 } } })).getVideoTracks()[0]!
        nova.enabled = video.enabled
        this.trocarFaixa(video, nova, 'cam')
      } catch { /* segue só com áudio */ }
    }
    this.aoVoltarRede()
    this.garantirAudio()
    this.avisarEstado()
    this.aoMudar()
    return trocou
  }
  /** Troca a faixa NO ENVIO CERTO (áudio ou câmera). A tela e os demais envios nunca são tocados. */
  private trocarFaixa(antiga: MediaStreamTrack | undefined, nova: MediaStreamTrack, tipo: 'audio' | 'cam') {
    this.pares.forEach((p) => {
      const envio = p.envios[tipo]
      if (envio) void envio.replaceTrack(nova).catch(() => {})
      else p.envios[tipo] = p.pc.addTrack(nova, this.local!)
    })
    if (antiga) { this.local!.removeTrack(antiga); antiga.stop() }
    this.local!.addTrack(nova)
  }

  /** A internet voltou (ou o aparelho acordou): refaz o caminho de quem não está conectado. */
  aoVoltarRede() {
    this.pares.forEach((p) => { if (p.pc.connectionState !== 'connected') this.tentarIce(p) })
  }
  private tentarIce(p: Par) { try { p.pc.restartIce() } catch { /* sem suporte */ } }

  sair() {
    this.encerrado = true
    clearInterval(this.vigia); clearInterval(this.monitor)
    this.pares.forEach((_p, id) => this.fechar(id))
    this.local?.getTracks().forEach((t) => t.stop())
    this.tela?.getTracks().forEach((t) => t.stop())
    this.canal.sair()
    this.local = null; this.tela = null
  }

  private enviar(para: string, dados: Partial<Sinal>) { this.canal.enviar({ de: this.meuId, para, email: this.eu.email, ...dados }) }

  private criar(id: string, email: string, nome: string): Par {
    const pc = new RTCPeerConnection({ iceServers: this.iceServers, bundlePolicy: 'max-bundle' })
    const p: Par = { fila: Promise.resolve(), pendentes: [], pc, email, nome, fazendoOferta: false, ignorar: false, educado: this.meuId < id, stream: null, tela: null, visto: false, estado: { mic: true, cam: true }, envios: {}, rede: { penal: 0, boas: 0 } }
    // addTrack (e não addTransceiver): só os envios criados por addTrack casam com as seções da oferta do outro lado
    const mic = this.faixaMic(), cam = this.local?.getVideoTracks()[0]
    if (mic) p.envios.audio = pc.addTrack(mic, this.local!)
    if (cam) p.envios.cam = pc.addTrack(cam, this.local!)
    if (this.tela) this.anexarTela(p)
    pc.onnegotiationneeded = async () => {
      try { p.fazendoOferta = true; await pc.setLocalDescription(); this.enviar(id, { descricao: pc.localDescription!.toJSON() }) }
      catch { /* tenta de novo na próxima negociação */ } finally { p.fazendoOferta = false }
    }
    pc.onicecandidate = (e) => { if (e.candidate) this.enviar(id, { candidato: e.candidate.toJSON() }) }
    // a câmera e o microfone chegam primeiro; um segundo fluxo de vídeo é a tela compartilhada (não pode substituir a câmera)
    pc.ontrack = (e) => {
      const fluxo = e.streams[0] ?? new MediaStream([e.track])
      const principalMorto = p.stream && p.stream.id !== fluxo.id && !p.stream.getTracks().some((t) => t.readyState === 'live')
      if (!p.stream || p.stream.id === fluxo.id || principalMorto) p.stream = fluxo
      else {
        p.tela = fluxo
        const limpar = () => { if (p.tela === fluxo && !fluxo.getTracks().some((t) => t.readyState === 'live' && !t.muted)) { p.tela = null; this.aoMudar() } }
        fluxo.onremovetrack = limpar; e.track.addEventListener('ended', limpar); e.track.addEventListener('mute', () => setTimeout(limpar, 1500))
      }
      e.track.onunmute = () => this.aoMudar(); this.aoMudar()
    }
    pc.onconnectionstatechange = () => {
      clearTimeout(p.queda); clearTimeout(p.tentativaIce)
      if (pc.connectionState === 'connected') { this.avisarEstado(id); this.ajustarQualidade() }
      if (pc.connectionState === 'failed') this.tentarIce(p)
      if (pc.connectionState === 'disconnected') p.tentativaIce = setTimeout(() => { if (pc.connectionState === 'disconnected') this.tentarIce(p) }, 3000)
      // não voltou a tempo: refaz a conexão do zero (se o colega ainda está na chamada) em vez de deixá-lo sumir
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') p.queda = setTimeout(() => { if (this.pares.get(id) === p && pc.connectionState !== 'connected') this.reconectar(id) }, TEMPO_QUEDA)
      this.aoMudar()
    }
    this.pares.set(id, p)
    this.ajustarQualidade()
    this.aoMudar()
    return p
  }

  /** Refaz a conexão com um colega que caiu mas segue na chamada. Quem tem o identificador maior liga; o outro só responde. */
  private reconectar(id: string) {
    const p = this.pares.get(id); if (!p) return
    const { email, nome } = p
    const segue = this.vivos.has(id)
    this.fechar(id)
    if (!segue) return
    if (devoLigar(this.meuId, id)) {
      this.enviar(id, { reiniciar: true })
      this.criar(id, email, nome).visto = true
    }
  }

  private parDe(s: Sinal): Par {
    const conhecido = this.vivos.get(s.de)
    const p = this.pares.get(s.de) ?? this.criar(s.de, s.email, conhecido?.nome ?? s.email)
    if (conhecido) p.visto = true
    return p
  }

  private async aoSinal(s: Sinal, p: Par) {
    if (this.pares.get(s.de) !== p) return
    const pc = p.pc
    if (s.estado) { p.estado = s.estado; this.aoMudar(); return }
    if (s.descricao) {
      const colisao = s.descricao.type === 'offer' && (p.fazendoOferta || pc.signalingState !== 'stable')
      p.ignorar = !p.educado && colisao
      if (p.ignorar) return
      await pc.setRemoteDescription(s.descricao)
      // candidatos que chegaram antes da descrição
      for (const c of p.pendentes.splice(0)) { try { await pc.addIceCandidate(c) } catch { /* candidato velho */ } }
      if (s.descricao.type === 'offer') { await pc.setLocalDescription(); this.enviar(s.de, { descricao: pc.localDescription!.toJSON() }) }
    } else if (s.candidato) {
      if (!pc.remoteDescription) { p.pendentes.push(s.candidato); return }
      try { await pc.addIceCandidate(s.candidato) } catch (e) { if (!p.ignorar) throw e }
    }
  }

  private sincronizar(vivos: Presenca[]) {
    this.vivos = new Map(vivos.map((v) => [v.id, v]))
    const ids = new Set(vivos.map((v) => v.id))
    for (const v of vivos) {
      const p = this.pares.get(v.id)
      if (p) { p.visto = true; p.nome = v.nome } else if (devoLigar(this.meuId, v.id)) this.criar(v.id, v.email, v.nome).visto = true
    }
    // só fecha quem já apareceu e saiu (o sinal pode chegar antes da lista atualizar)
    for (const [id, p] of this.pares) if (!ids.has(id) && p.visto) this.fechar(id)
    this.aoMudar()
  }

  private fechar(id: string) {
    const p = this.pares.get(id); if (!p) return
    clearTimeout(p.queda); clearTimeout(p.tentativaIce)
    try { p.pc.close() } catch { /* já fechada */ }
    this.pares.delete(id)
    this.ajustarQualidade()
    this.aoMudar()
  }

  /** Lê a qualidade da rede de cada colega e reduz o vídeo (nunca a voz) quando está ruim; volta aos poucos quando melhora. */
  private async lerRede() {
    let mudou = false
    for (const p of this.pares.values()) {
      if (p.pc.connectionState !== 'connected' || typeof p.pc.getStats !== 'function') continue
      try {
        const rel = await p.pc.getStats()
        let perda = 0, rtt = 0, banda: number | undefined
        rel.forEach((r: Record<string, unknown>) => {
          if (r.type === 'remote-inbound-rtp') { perda = Math.max(perda, Number(r.fractionLost ?? 0)); rtt = Math.max(rtt, Number(r.roundTripTime ?? 0) * 1000) }
          if (r.type === 'candidate-pair' && r.state === 'succeeded' && r.nominated && typeof r.availableOutgoingBitrate === 'number') banda = r.availableOutgoingBitrate
        })
        const nova = suavizarPenalidade(p.rede, penalidadePorRede({ perda, rtt, banda }))
        if (nova.penal !== p.rede.penal) mudou = true
        p.rede = nova
      } catch { /* sem estatísticas agora */ }
    }
    if (mudou) this.ajustarQualidade()
  }

  private ajustarQualidade() {
    const n = this.pares.size
    this.pares.forEach((p) => {
      const q = qualidadeVideo(n, p.rede.penal)
      const { audio, cam, tela } = p.envios
      if (audio) {
        // voz em primeiro lugar: Opus a 32 kbps com prioridade alta, mesmo se a internet apertar
        const pa = audio.getParameters()
        if (!pa.encodings?.length) pa.encodings = [{}]
        pa.encodings[0]!.maxBitrate = 32_000
        ;(pa.encodings[0] as RTCRtpEncodingParameters & { priority?: string; networkPriority?: string }).priority = 'high'
        ;(pa.encodings[0] as RTCRtpEncodingParameters & { networkPriority?: string }).networkPriority = 'high'
        audio.setParameters(pa).catch(() => {})
      }
      if (cam?.track) {
        const par = cam.getParameters()
        if (!par.encodings?.length) par.encodings = [{}]
        par.encodings[0]!.maxBitrate = q.maxBitrate
        par.encodings[0]!.scaleResolutionDownBy = q.escala
        par.encodings[0]!.maxFramerate = q.quadros
        ;(par as RTCRtpSendParameters & { degradationPreference?: string }).degradationPreference = 'balanced'
        cam.setParameters(par).catch(() => {})
      }
      if (tela?.track) {
        const qt = qualidadeTela(n)
        const par = tela.getParameters()
        if (!par.encodings?.length) par.encodings = [{}]
        par.encodings[0]!.maxBitrate = Math.round(qt.maxBitrate * [1, 0.6, 0.4, 0.25][p.rede.penal]!)
        par.encodings[0]!.maxFramerate = qt.quadros
        ;(par as RTCRtpSendParameters & { degradationPreference?: string }).degradationPreference = 'maintain-resolution'
        tela.setParameters(par).catch(() => {})
      }
    })
  }
}
