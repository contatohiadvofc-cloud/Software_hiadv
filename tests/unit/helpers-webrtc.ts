// Dublês de WebRTC/MediaStream para testar o motor da chamada sem navegador.
import { vi } from 'vitest'

let seq = 0
export class FaixaFalsa {
  id = `faixa-${++seq}`
  enabled = true
  muted = false
  readyState: 'live' | 'ended' = 'live'
  contentHint = ''
  paradas = 0
  onended: (() => void) | null = null
  constructor(public kind: 'audio' | 'video', public rotulo = '') {}
  stop() { this.paradas++; this.readyState = 'ended' }
  addEventListener() {}
  removeEventListener() {}
  getSettings() { return { facingMode: 'user', displaySurface: 'browser' } }
}
export class FluxoFalso {
  id = `fluxo-${++seq}`
  tracks: FaixaFalsa[]
  constructor(tracks: FaixaFalsa[] = []) { this.tracks = [...tracks] }
  getTracks() { return [...this.tracks] }
  getAudioTracks() { return this.tracks.filter((t) => t.kind === 'audio') }
  getVideoTracks() { return this.tracks.filter((t) => t.kind === 'video') }
  addTrack(t: FaixaFalsa) { this.tracks.push(t) }
  removeTrack(t: FaixaFalsa) { this.tracks = this.tracks.filter((x) => x !== t) }
  addEventListener() {}
  removeEventListener() {}
}
export class EnvioFalso {
  replaces: (FaixaFalsa | null)[] = []
  params: Record<string, unknown>[] = []
  constructor(public track: FaixaFalsa | null) {}
  async replaceTrack(t: FaixaFalsa | null) { this.replaces.push(t); this.track = t }
  getParameters() { return { encodings: [{}] } as Record<string, unknown> }
  async setParameters(p: Record<string, unknown>) { this.params.push(p) }
}
export class ConexaoFalsa {
  static todas: ConexaoFalsa[] = []
  senders: EnvioFalso[] = []
  removidos: EnvioFalso[] = []
  connectionState = 'new'
  signalingState = 'stable'
  remoteDescription: unknown = null
  localDescription = { toJSON: () => ({ type: 'offer', sdp: 'x' }) }
  restarts = 0
  fechada = false
  onnegotiationneeded: (() => void) | null = null
  constructor(public config?: unknown) { ConexaoFalsa.todas.push(this) }
  addTrack(t: FaixaFalsa) { const s = new EnvioFalso(t); this.senders.push(s); return s }
  removeTrack(s: EnvioFalso) { s.track = null; this.removidos.push(s) }
  getSenders() { return this.senders }
  async setLocalDescription() {}
  async setRemoteDescription(d: unknown) { this.remoteDescription = d }
  async addIceCandidate() {}
  async getStats() { return new Map() }
  restartIce() { this.restarts++ }
  close() { this.fechada = true }
  mudarEstado(e: string) { this.connectionState = e; (this as unknown as { onconnectionstatechange?: () => void }).onconnectionstatechange?.() }
}

export function canalFalso() {
  let sinal: (s: never) => void = () => {}
  let presenca: (v: { id: string; email: string; nome: string; video: boolean }[]) => void = () => {}
  return {
    enviados: [] as Record<string, unknown>[],
    aoSinal(fn: typeof sinal) { sinal = fn },
    aoPresenca(fn: typeof presenca) { presenca = fn },
    async entrar() {},
    enviar(s: Record<string, unknown>) { this.enviados.push(s) },
    sair: vi.fn(),
    emitirSinal(s: Record<string, unknown>) { sinal(s as never) },
    emitirPresenca(v: Parameters<typeof presenca>[0]) { presenca(v) },
  }
}

/** Instala navigator.mediaDevices, RTCPeerConnection e MediaStream falsos. Devolve o que o teste precisa conferir. */
export function instalarMidia() {
  ConexaoFalsa.todas = []
  const mic = new FaixaFalsa('audio', 'microfone'), cam = new FaixaFalsa('video', 'câmera')
  const pedidos: { tipo: 'user' | 'display'; c: unknown }[] = []
  const telaAudio = new FaixaFalsa('audio', 'áudio da captura')
  const telaVideo = new FaixaFalsa('video', 'tela')
  const api = {
    mic, cam, telaVideo, telaAudio, pedidos,
    telaComAudio: false,
    proximosMics: [] as FaixaFalsa[],
  }
  const md = {
    getUserMedia: vi.fn(async (c: { audio?: unknown; video?: unknown }) => {
      pedidos.push({ tipo: 'user', c })
      if (api.proximosMics.length && c.audio) return new FluxoFalso([api.proximosMics.shift()!])
      return new FluxoFalso([...(c.audio ? [mic] : []), ...(c.video ? [cam] : [])])
    }),
    getDisplayMedia: vi.fn(async (c: unknown) => {
      pedidos.push({ tipo: 'display', c })
      return new FluxoFalso([telaVideo, ...(api.telaComAudio ? [telaAudio] : [])])
    }),
    enumerateDevices: vi.fn(async () => []),
  }
  Object.defineProperty(navigator, 'mediaDevices', { value: md, configurable: true })
  vi.stubGlobal('RTCPeerConnection', ConexaoFalsa)
  vi.stubGlobal('MediaStream', FluxoFalso)
  return Object.assign(api, { md })
}
