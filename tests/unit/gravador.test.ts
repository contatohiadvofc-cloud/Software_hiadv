import { describe, expect, it } from 'vitest'
import { formatoGravacao, nomeGravacao } from '../../src/lib/gravador'
import { abrirChamada, chamadaAtual, fecharChamada } from '../../src/lib/chamadaAtiva'

describe('gravação e chamada ativa', () => {
  it('escolhe o melhor formato suportado', () => {
    expect(formatoGravacao(() => true)).toBe('video/webm;codecs=vp9,opus')
    expect(formatoGravacao((m) => m === 'video/mp4')).toBe('video/mp4')
    expect(formatoGravacao(() => false)).toBe('')
  })
  it('nomeia o arquivo com data invertida', () => {
    expect(nomeGravacao(new Date(2026, 10, 26, 17, 4), 'video/webm')).toBe('chamada_2026_11_26-17h04.webm')
    expect(nomeGravacao(new Date(2026, 0, 2, 9, 30), 'video/mp4')).toBe('chamada_2026_01_02-09h30.mp4')
  })
  it('guarda a chamada fora da tela de conversas', () => {
    const c = { id: 'r1', video: true, titulo: 'Equipe', conversa: 'c1', eu: { email: 'a@x', nome: 'A' } }
    abrirChamada(c); expect(chamadaAtual()?.id).toBe('r1')
    abrirChamada({ ...c, titulo: 'outro' }); expect(chamadaAtual()?.titulo).toBe('Equipe')
    fecharChamada(); expect(chamadaAtual()).toBeNull()
  })
})

// ---------- gravação não pode calar a chamada ----------
import { afterEach, vi } from 'vitest'
import { Misturador, escolherFontes, gravarChamada } from '../../src/lib/gravador'
import { FaixaFalsa, FluxoFalso, instalarMidia } from './helpers-webrtc'

class NoFalso { conectadoA: unknown[] = []; desconectou = 0; connect(d: unknown) { this.conectadoA.push(d); return d } disconnect() { this.desconectou++ } }
class ContextoFalso {
  static ultimo: ContextoFalso
  destination = { rotulo: 'alto-falante' }
  fechou = false
  fontes: { fluxo: FluxoFalso; no: NoFalso }[] = []
  faixaMistura = new FaixaFalsa('audio', 'mistura')
  constructor() { ContextoFalso.ultimo = this }
  resume() { return Promise.resolve() }
  close() { this.fechou = true; return Promise.resolve() }
  createMediaStreamDestination() { return { stream: new FluxoFalso([this.faixaMistura]) } }
  createMediaStreamSource(fluxo: FluxoFalso) { const no = new NoFalso(); this.fontes.push({ fluxo, no }); return no }
}
class GravadorFalso {
  static ultimo: GravadorFalso
  state = 'inactive'; mimeType = 'video/webm'
  ondataavailable: ((e: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  constructor(public fluxo: FluxoFalso) { GravadorFalso.ultimo = this }
  static isTypeSupported() { return true }
  start() { this.state = 'recording' }
  stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob(['x']) }); this.onstop?.() }
}

describe('gravar a tela não derruba microfone nem áudio dos outros', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  function preparar() {
    const midia = instalarMidia()
    vi.stubGlobal('MediaRecorder', GravadorFalso)
    Object.defineProperty(window, 'AudioContext', { value: ContextoFalso, configurable: true })
    const micLocal = new FaixaFalsa('audio', 'meu microfone')
    const vozA = new FaixaFalsa('audio', 'voz A'), vozB = new FaixaFalsa('audio', 'voz B')
    const local = new FluxoFalso([micLocal, new FaixaFalsa('video')])
    const a = new FluxoFalso([vozA]), b = new FluxoFalso([vozB])
    return { midia, micLocal, vozA, vozB, local, a, b }
  }
  it('pede a captura sem mutar o som do próprio computador e sem eco-cancelamento no som do sistema', async () => {
    const { midia, local, a } = preparar()
    await gravarChamada(() => ({ local: local as unknown as MediaStream, remotas: [a as unknown as MediaStream] }))
    const pedido = midia.md.getDisplayMedia.mock.calls[0]![0] as { audio: Record<string, unknown> }
    expect(pedido.audio).toMatchObject({ suppressLocalAudioPlayback: false, echoCancellation: false })
  })
  it('mistura microfone + vozes dos colegas num único contexto, SEM ligar no alto-falante (não desvia a reprodução)', async () => {
    const { local, a, b } = preparar()
    const g = await gravarChamada(() => ({ local: local as unknown as MediaStream, remotas: [a as unknown as MediaStream, b as unknown as MediaStream] }))
    const ctx = ContextoFalso.ultimo
    expect(ctx.fontes).toHaveLength(3)
    for (const f of ctx.fontes) expect(f.no.conectadoA).not.toContain(ctx.destination)
    // a gravação recebe vídeo da tela + UMA faixa de áudio misturada
    const rec = GravadorFalso.ultimo.fluxo
    expect(rec.getAudioTracks()).toEqual([ctx.faixaMistura])
    await g.parar()
  })
  it('ao parar: fecha só a captura e o contexto; nenhuma faixa da chamada é parada', async () => {
    const { midia, micLocal, vozA, vozB, local, a, b } = preparar()
    const g = await gravarChamada(() => ({ local: local as unknown as MediaStream, remotas: [a as unknown as MediaStream, b as unknown as MediaStream] }))
    const blob = await g.parar()
    expect(blob.size).toBeGreaterThan(0)
    expect(midia.telaVideo.paradas).toBe(1)
    expect(ContextoFalso.ultimo.fechou).toBe(true)
    for (const f of [micLocal, vozA, vozB]) { expect(f.paradas).toBe(0); expect(f.readyState).toBe('live'); expect(f.enabled).toBe(true) }
    expect(local.getAudioTracks()).toEqual([micLocal])
  })
  it('quem entra durante a gravação passa a ser gravado; quem sai deixa a mistura', async () => {
    const { local, a, b } = preparar()
    let remotas = [a as unknown as MediaStream]
    const g = await gravarChamada(() => ({ local: local as unknown as MediaStream, remotas }))
    const ctx = ContextoFalso.ultimo
    expect(ctx.fontes).toHaveLength(2)
    remotas = [a as unknown as MediaStream, b as unknown as MediaStream]; g.atualizarVozes()
    expect(ctx.fontes).toHaveLength(3)
    remotas = [b as unknown as MediaStream]; g.atualizarVozes()
    expect(ctx.fontes[1]!.no.desconectou).toBeGreaterThan(0)
    await g.parar()
  })
  it('se o navegador parar a captura (botão "Parar compartilhamento"), a gravação encerra sozinha', async () => {
    const { midia, local, a } = preparar()
    midia.telaVideo.addEventListener = ((_: string, fn: () => void) => { midia.telaVideo.onended = fn }) as never
    const g = await gravarChamada(() => ({ local: local as unknown as MediaStream, remotas: [a as unknown as MediaStream] }))
    let acabou = false; g.aoTerminar(() => { acabou = true })
    midia.telaVideo.onended?.()
    await g.parar()
    expect(acabou).toBe(true)
  })
})

describe('Misturador e escolha das fontes de áudio', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  it('não duplica a mesma faixa e ignora faixas encerradas', () => {
    vi.stubGlobal('MediaStream', FluxoFalso)
    const ctx = new ContextoFalso()
    const mix = new Misturador(ctx as never)
    const viva = new FaixaFalsa('audio'), morta = new FaixaFalsa('audio'); morta.stop(); morta.paradas = 0
    const s = new FluxoFalso([viva, morta]) as unknown as MediaStream
    mix.sincronizar([s]); mix.sincronizar([s])
    expect(ctx.fontes).toHaveLength(1)
  })
  it('janela/tela inteira com áudio do sistema usa só ele (evita voz dobrada); aba usa as conexões', () => {
    expect(escolherFontes({ temAudioTela: true, superficie: 'monitor' })).toEqual({ usarTela: true, usarRemotas: false })
    expect(escolherFontes({ temAudioTela: true, superficie: 'window' })).toEqual({ usarTela: true, usarRemotas: false })
    expect(escolherFontes({ temAudioTela: true, superficie: 'browser' })).toEqual({ usarTela: false, usarRemotas: true })
    expect(escolherFontes({ temAudioTela: false, superficie: 'monitor' })).toEqual({ usarTela: false, usarRemotas: true })
  })
})
