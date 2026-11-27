/**
 * Gravação da chamada no próprio computador de quem grava (nada vai para o servidor).
 * Captura a aba/tela escolhida e mistura as vozes da chamada (a sua e a dos outros) num único arquivo.
 */

/** Primeiro formato que o navegador sabe gravar. */
export function formatoGravacao(suporta: (m: string) => boolean): string {
  return ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(suporta) ?? ''
}

/** Nome do arquivo com a data invertida, como o escritório organiza: chamada_2026_11_26-17h54.webm */
export function nomeGravacao(d: Date, tipo: string): string {
  const z = (n: number) => String(n).padStart(2, '0')
  return `chamada_${d.getFullYear()}_${z(d.getMonth() + 1)}_${z(d.getDate())}-${z(d.getHours())}h${z(d.getMinutes())}.${tipo.includes('mp4') ? 'mp4' : 'webm'}`
}

/** De onde vem o som da gravação neste instante. */
export type FontesAudio = { local: MediaStream | null; remotas: MediaStream[] }

/**
 * Que sons entram na mistura. A voz de quem grava (microfone) entra sempre.
 * - Compartilhou a aba (ou não veio áudio da captura): as vozes dos colegas entram direto das conexões.
 * - Compartilhou janela/tela inteira COM áudio do sistema: esse áudio já contém a chamada tocando; usá-lo no lugar das
 *   conexões evita a voz dobrada (eco) na gravação.
 */
export function escolherFontes(o: { temAudioTela: boolean; superficie?: string }): { usarTela: boolean; usarRemotas: boolean } {
  const sistema = o.temAudioTela && o.superficie !== 'browser'
  return { usarTela: sistema, usarRemotas: !sistema }
}

type NoCtx = Pick<AudioContext, 'createMediaStreamSource'> & { createMediaStreamDestination: () => MediaStreamAudioDestinationNode }

/**
 * Mistura as vozes num único AudioContext e entrega UMA faixa de áudio ao gravador.
 * Só LÊ as faixas: não liga em ctx.destination (não duplica o som no alto-falante), não troca, não para e não muda
 * nenhuma faixa da chamada. É assim que gravar não derruba o microfone nem o áudio dos outros.
 */
export class Misturador {
  readonly destino: MediaStreamAudioDestinationNode
  private fontes = new Map<string, { no: MediaStreamAudioSourceNode; fluxo: MediaStream }>()
  constructor(private ctx: NoCtx) { this.destino = ctx.createMediaStreamDestination() }
  get faixa() { return this.destino.stream.getAudioTracks() }
  /** Deixa na mistura exatamente estas faixas de áudio (entra quem chegou, sai quem saiu). */
  sincronizar(streams: MediaStream[]) {
    const quer = new Map<string, MediaStreamTrack>()
    for (const s of streams) for (const t of s.getAudioTracks()) if (t.readyState === 'live') quer.set(t.id, t)
    for (const [id, f] of this.fontes) if (!quer.has(id)) { try { f.no.disconnect() } catch { /* já solto */ } this.fontes.delete(id) }
    for (const [id, t] of quer) {
      if (this.fontes.has(id)) continue
      const fluxo = new MediaStream([t])
      const no = this.ctx.createMediaStreamSource(fluxo)
      no.connect(this.destino)
      this.fontes.set(id, { no, fluxo })
    }
  }
  soltar() { this.fontes.forEach((f) => { try { f.no.disconnect() } catch { /* já solto */ } }); this.fontes.clear() }
}

export type Gravacao = { parar: () => Promise<Blob>; aoTerminar: (fn: () => void) => void; atualizarVozes: () => void }

/** `fontes` é chamada de novo sempre que alguém entra ou sai (atualizarVozes), para ninguém ficar de fora da gravação. */
export async function gravarChamada(fontes: () => FontesAudio): Promise<Gravacao> {
  const tela = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: { ideal: 30 }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    // o som do sistema entra "cru": sem cancelamento de eco (que apagaria a própria chamada) e sem silenciar o alto-falante de quem grava
    audio: { suppressLocalAudioPlayback: false, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    systemAudio: 'include',
    preferCurrentTab: true, selfBrowserSurface: 'include', surfaceSwitching: 'include',
  } as DisplayMediaStreamOptions)
  const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext!
  const ctx = new C()
  void ctx.resume().catch(() => {})
  const mix = new Misturador(ctx)
  const superficie = (tela.getVideoTracks()[0]?.getSettings() as { displaySurface?: string } | undefined)?.displaySurface
  const montar = () => {
    const f = fontes()
    const escolha = escolherFontes({ temAudioTela: tela.getAudioTracks().length > 0, superficie })
    mix.sincronizar([...(f.local ? [f.local] : []), ...(escolha.usarRemotas ? f.remotas : []), ...(escolha.usarTela ? [tela] : [])])
  }
  montar()
  const mistura = new MediaStream([...tela.getVideoTracks(), ...mix.faixa])
  const tipo = formatoGravacao((m) => MediaRecorder.isTypeSupported(m))
  const rec = new MediaRecorder(mistura, { ...(tipo ? { mimeType: tipo } : {}), videoBitsPerSecond: 5_000_000, audioBitsPerSecond: 128_000 })
  const partes: Blob[] = []
  rec.ondataavailable = (e) => { if (e.data.size) partes.push(e.data) }
  let fim: () => void = () => {}
  const terminou = new Promise<Blob>((ok) => {
    rec.onstop = () => {
      // para SÓ a captura da tela; as faixas da chamada (microfone e vozes) não são tocadas
      tela.getTracks().forEach((t) => t.stop()); mix.soltar(); void ctx.close().catch(() => {})
      ok(new Blob(partes, { type: rec.mimeType || 'video/webm' })); fim()
    }
  })
  // a pessoa clicou em "Parar compartilhamento" na barra do navegador
  tela.getVideoTracks()[0]?.addEventListener('ended', () => { if (rec.state !== 'inactive') rec.stop() })
  rec.start(1000)
  return {
    parar: () => { if (rec.state !== 'inactive') rec.stop(); return terminou },
    aoTerminar: (fn) => { fim = fn },
    atualizarVozes: montar,
  }
}
