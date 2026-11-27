import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChamadaMotor, TEMPO_QUEDA } from '../../src/lib/chamadaMotor'
import { ConexaoFalsa, FaixaFalsa, canalFalso, instalarMidia } from './helpers-webrtc'

const OUTRO = '!colega' // identificador menor que o nosso: nós ligamos para ele

async function chamada(video = true) {
  const midia = instalarMidia()
  const canal = canalFalso()
  const m = new ChamadaMotor(canal as never, { email: 'a@x', nome: 'Ana' }, () => {})
  await m.iniciar(video)
  canal.emitirPresenca([{ id: OUTRO, email: 'b@x', nome: 'Bia', video }])
  const pc = ConexaoFalsa.todas[0]!
  return { midia, canal, m, pc }
}
const envioDoAudio = (pc: ConexaoFalsa, mic: FaixaFalsa) => pc.senders.find((s) => s.track === mic)!

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('compartilhar tela NÃO pode calar o microfone nem o áudio dos outros', () => {
  it('a tela vai numa faixa de vídeo separada; microfone e câmera seguem intactos nos mesmos envios', async () => {
    const { midia, m, pc } = await chamada()
    const envioMic = envioDoAudio(pc, midia.mic)
    const envioCam = pc.senders.find((s) => s.track === midia.cam)!
    await m.compartilharTela()
    const envioTela = pc.senders.find((s) => s.track === midia.telaVideo)
    expect(envioTela).toBeDefined()
    expect(envioTela).not.toBe(envioMic)
    expect(envioMic.track).toBe(midia.mic)          // o envio de áudio continua com o microfone
    expect(envioMic.replaces).toHaveLength(0)       // ninguém trocou a faixa do microfone
    expect(envioCam.track).toBe(midia.cam)          // a câmera continua como faixa separada
    expect(midia.mic.paradas).toBe(0); expect(midia.mic.enabled).toBe(true); expect(m.micLigado()).toBe(true)
  })
  it('pede a captura SEM áudio: o som do sistema não sobrescreve nem entra no lugar do microfone', async () => {
    const { midia, m } = await chamada()
    await m.compartilharTela()
    expect(midia.md.getDisplayMedia.mock.calls[0]![0]).toMatchObject({ audio: false })
  })
  it('se o navegador devolver áudio de captura mesmo assim, só essa faixa é descartada (nunca a do microfone)', async () => {
    const { midia, m, pc } = await chamada()
    midia.telaComAudio = true
    await m.compartilharTela()
    expect(midia.telaAudio.paradas).toBe(1)
    expect(pc.senders.some((s) => s.track === midia.telaAudio)).toBe(false)
    expect(midia.mic.paradas).toBe(0)
    expect(envioDoAudio(pc, midia.mic).track).toBe(midia.mic)
  })
  it('parar de compartilhar para só a tela: microfone e câmera continuam vivos e enviando', async () => {
    const { midia, m, pc } = await chamada()
    await m.compartilharTela()
    m.pararTela()
    expect(midia.telaVideo.paradas).toBe(1)
    expect(pc.removidos).toHaveLength(1)
    expect(pc.removidos[0]!.track).toBeNull()
    expect(midia.mic.paradas).toBe(0); expect(midia.cam.paradas).toBe(0)
    expect(envioDoAudio(pc, midia.mic).track).toBe(midia.mic)
    expect(m.tela).toBeNull()
  })
  it('quem entra na chamada durante a captura recebe microfone, câmera e tela, cada um no seu envio', async () => {
    const { midia, m, canal } = await chamada()
    await m.compartilharTela()
    canal.emitirPresenca([{ id: OUTRO, email: 'b@x', nome: 'Bia', video: true }, { id: '!novo', email: 'c@x', nome: 'Caio', video: true }])
    const pc2 = ConexaoFalsa.todas[1]!
    expect(pc2.senders.map((s) => s.track)).toEqual([midia.mic, midia.cam, midia.telaVideo])
  })
  it('chamada só de voz: compartilhar tela também não toca no microfone', async () => {
    const { midia, m, pc } = await chamada(false)
    await m.compartilharTela()
    expect(pc.senders.map((s) => s.track)).toEqual([midia.mic, midia.telaVideo])
    expect(envioDoAudio(pc, midia.mic).replaces).toHaveLength(0)
  })
})

describe('vigia do áudio (garantirAudio)', () => {
  it('religa o microfone se algo o desligou sem a pessoa pedir, e reata o envio se foi trocado', async () => {
    const { midia, m, pc } = await chamada()
    await m.compartilharTela()
    midia.mic.enabled = false
    const envio = envioDoAudio(pc, midia.mic)
    envio.track = midia.telaVideo // envio "sequestrado"
    expect(m.garantirAudio()).toBe(2)
    expect(midia.mic.enabled).toBe(true)
    expect(envio.track).toBe(midia.mic)
    expect(m.garantirAudio()).toBe(0)
  })
  it('respeita o mudo pedido pela pessoa, mesmo depois de compartilhar e parar a tela', async () => {
    const { midia, m } = await chamada()
    m.alternarMic()
    expect(midia.mic.enabled).toBe(false)
    await m.compartilharTela(); m.pararTela(); m.marcarGravacao(true); m.marcarGravacao(false)
    expect(midia.mic.enabled).toBe(false)
    expect(m.micLigado()).toBe(false)
    m.alternarMic()
    expect(midia.mic.enabled).toBe(true)
  })
  it('roda sozinho a cada poucos segundos', async () => {
    vi.useFakeTimers()
    const { midia } = await chamada()
    midia.mic.enabled = false
    vi.advanceTimersByTime(4100)
    expect(midia.mic.enabled).toBe(true)
  })
  it('gravar (marcarGravacao) também confere o microfone', async () => {
    const { midia, m } = await chamada()
    midia.mic.enabled = false
    m.marcarGravacao(true)
    expect(midia.mic.enabled).toBe(true)
  })
})

describe('trocar o microfone (volta da tela bloqueada) com a tela compartilhada', () => {
  it('troca só o envio de áudio; o envio da tela e o da câmera não são tocados', async () => {
    const { midia, m, pc } = await chamada()
    await m.compartilharTela()
    midia.mic.readyState = 'ended'
    const novo = new FaixaFalsa('audio', 'microfone novo')
    midia.proximosMics.push(novo)
    const envioMic = envioDoAudio(pc, midia.mic)
    expect(await m.retomar()).toBe(true)
    expect(envioMic.replaces).toEqual([novo])
    expect(envioMic.track).toBe(novo)
    expect(pc.senders.find((s) => s.track === midia.telaVideo)!.replaces).toHaveLength(0)
    expect(pc.senders.find((s) => s.track === midia.cam)!.replaces).toHaveLength(0)
  })
  it('depois de parar a tela (envio sem faixa), o microfone novo não vai parar no envio errado', async () => {
    const { midia, m, pc } = await chamada()
    await m.compartilharTela(); m.pararTela()
    midia.mic.readyState = 'ended'
    const novo = new FaixaFalsa('audio'); midia.proximosMics.push(novo)
    await m.retomar()
    expect(pc.removidos[0]!.replaces).toHaveLength(0)
    expect(envioDoAudio(pc, novo).replaces).toEqual([novo])
  })
})

describe('reconectar após queda', () => {
  beforeEach(() => { vi.useFakeTimers() })
  it('tenta refazer o caminho (ICE) logo que cai e, se não volta, refaz a conexão do zero avisando o colega', async () => {
    const { canal, pc } = await chamada()
    pc.mudarEstado('connected')
    pc.mudarEstado('disconnected')
    vi.advanceTimersByTime(3100)
    expect(pc.restarts).toBe(1)
    vi.advanceTimersByTime(TEMPO_QUEDA)
    expect(pc.fechada).toBe(true)
    expect(ConexaoFalsa.todas).toHaveLength(2)
    expect(canal.enviados.some((s) => s.reiniciar === true && s.para === OUTRO)).toBe(true)
    // a conexão nova leva microfone e câmera de novo
    expect(ConexaoFalsa.todas[1]!.senders).toHaveLength(2)
  })
  it('se voltar antes do prazo, mantém a mesma conexão', async () => {
    const { pc } = await chamada()
    pc.mudarEstado('disconnected'); vi.advanceTimersByTime(5000)
    pc.mudarEstado('connected'); vi.advanceTimersByTime(TEMPO_QUEDA * 2)
    expect(pc.fechada).toBe(false)
    expect(ConexaoFalsa.todas).toHaveLength(1)
  })
  it('quem recebe o aviso "reiniciar" descarta a conexão velha e aceita a nova', async () => {
    const midia = instalarMidia(); void midia
    const canal = canalFalso()
    const m = new ChamadaMotor(canal as never, { email: 'a@x', nome: 'Ana' }, () => {})
    await m.iniciar(true)
    const MAIOR = '~maior' // ele liga para nós: só reagimos aos sinais dele
    canal.emitirPresenca([{ id: MAIOR, email: 'b@x', nome: 'Bia', video: true }])
    canal.emitirSinal({ de: MAIOR, para: m.meuId, email: 'b@x', descricao: { type: 'offer', sdp: 'v1' } })
    await vi.advanceTimersByTimeAsync(10)
    const velha = ConexaoFalsa.todas[0]!
    canal.emitirSinal({ de: MAIOR, para: m.meuId, email: 'b@x', reiniciar: true })
    expect(velha.fechada).toBe(true)
    canal.emitirSinal({ de: MAIOR, para: m.meuId, email: 'b@x', descricao: { type: 'offer', sdp: 'v2' } })
    await vi.advanceTimersByTimeAsync(10)
    expect(ConexaoFalsa.todas).toHaveLength(2)
    expect(ConexaoFalsa.todas[1]!.remoteDescription).toEqual({ type: 'offer', sdp: 'v2' })
  })
  it('a internet voltou: pede novo caminho só de quem não está conectado', async () => {
    const { m, pc } = await chamada()
    pc.mudarEstado('connected'); m.aoVoltarRede(); expect(pc.restarts).toBe(0)
    pc.connectionState = 'disconnected'; m.aoVoltarRede(); expect(pc.restarts).toBe(1)
  })
})
