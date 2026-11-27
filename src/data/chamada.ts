// Chamada de voz e vídeo da equipe: o áudio e o vídeo vão direto entre os aparelhos (WebRTC, criptografado).
// O servidor só "apresenta" os aparelhos por um canal privado. Nada é gravado.

export type Presenca = { id: string; email: string; nome: string; video: boolean }
export type Estado = { mic: boolean; cam: boolean; gravando?: boolean }
/** `reiniciar`: quem refaz a conexão avisa o outro lado para descartar a conexão velha antes da nova oferta. */
export type Sinal = { de: string; para: string; email: string; descricao?: RTCSessionDescriptionInit; candidato?: RTCIceCandidateInit; estado?: Estado; reiniciar?: boolean }

export interface CanalChamada {
  aoSinal(fn: (s: Sinal) => void): void
  aoPresenca(fn: (vivos: Presenca[]) => void): void
  /** Entra no canal e se anuncia. Rejeita se o canal não abrir. */
  entrar(eu: Presenca): Promise<void>
  enviar(s: Sinal): void
  sair(): void
}

export const ICE: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' },
]

/** Menos gente na chamada = mais qualidade por pessoa; mais gente = vídeo mais leve para não travar. Nunca passa de 720p.
 *  `penalidade` (0 a 3) vem da leitura da rede de cada colega: perda de pacotes alta ou internet fraca reduzem o vídeo (a voz não). */
export function qualidadeVideo(pessoas: number, penalidade = 0): { maxBitrate: number; escala: number; quadros: number } {
  // a câmera capta em 720p; cada aparelho manda uma cópia para cada colega (malha), então a qualidade divide com o grupo
  let q: { maxBitrate: number; escala: number; quadros: number }
  if (pessoas <= 1) q = { maxBitrate: 2_500_000, escala: 1, quadros: 30 }
  else if (pessoas <= 3) q = { maxBitrate: 1_200_000, escala: 1.25, quadros: 30 }
  else if (pessoas <= 5) q = { maxBitrate: 600_000, escala: 1.5, quadros: 24 }
  else if (pessoas <= 8) q = { maxBitrate: 300_000, escala: 2, quadros: 20 }
  else q = { maxBitrate: 180_000, escala: 3, quadros: 15 }
  const p = Math.max(0, Math.min(3, Math.round(penalidade)))
  if (!p) return q
  return { maxBitrate: Math.round(q.maxBitrate * [1, 0.6, 0.35, 0.2][p]!), escala: q.escala * [1, 1.4, 2, 3][p]!, quadros: Math.max(10, q.quadros - 6 * p) }
}

/** Tela compartilhada: nitidez antes de movimento (poucos quadros por segundo) e teto de banda para não afogar a voz. */
export function qualidadeTela(pessoas: number): { maxBitrate: number; quadros: number } {
  if (pessoas <= 1) return { maxBitrate: 2_500_000, quadros: 15 }
  if (pessoas <= 3) return { maxBitrate: 1_500_000, quadros: 15 }
  if (pessoas <= 5) return { maxBitrate: 900_000, quadros: 12 }
  return { maxBitrate: 500_000, quadros: 10 }
}

/** Leitura da rede (perda 0 a 1, ida e volta em ms, banda de saída em bits/s) para o nível 0 (boa) a 3 (ruim). */
export function penalidadePorRede(r: { perda?: number; rtt?: number; banda?: number }): number {
  const perda = r.perda ?? 0, rtt = r.rtt ?? 0, banda = r.banda
  if (perda > 0.15 || rtt > 800 || (banda !== undefined && banda > 0 && banda < 150_000)) return 3
  if (perda > 0.08 || rtt > 500 || (banda !== undefined && banda > 0 && banda < 300_000)) return 2
  if (perda > 0.03 || rtt > 300 || (banda !== undefined && banda > 0 && banda < 600_000)) return 1
  return 0
}

/** Piora na hora; só melhora depois de 3 leituras boas seguidas (evita o vídeo ficar oscilando). */
export function suavizarPenalidade(est: { penal: number; boas: number }, nova: number): { penal: number; boas: number } {
  if (nova > est.penal) return { penal: nova, boas: 0 }
  if (nova < est.penal) return est.boas + 1 >= 3 ? { penal: est.penal - 1, boas: 0 } : { penal: est.penal, boas: est.boas + 1 }
  return { penal: est.penal, boas: 0 }
}

/** Proporção do quadro de cada pessoa: retrato no celular em pé, 16:9 nos demais. */
export const proporcaoQuadro = (w: number, h: number) => (w < 700 && h > w ? 3 / 4 : 16 / 9)

/** Grade estilo Google Meet: escolhe o número de colunas que dá o MAIOR quadro sem cortar nada. Todos os quadros cabem na área. */
export function melhorGrade(w: number, h: number, n: number, ar: number, gap = 8): { cols: number; rows: number; largura: number; altura: number } {
  if (n <= 0 || w <= 0 || h <= 0) return { cols: 1, rows: 1, largura: 0, altura: 0 }
  let melhor = { cols: 1, rows: n, largura: 0, altura: 0 }, area = -1
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols)
    const cw = (w - gap * (cols - 1)) / cols, chh = (h - gap * (rows - 1)) / rows
    if (cw <= 0 || chh <= 0) continue
    const largura = Math.min(cw, chh * ar), altura = largura / ar
    if (largura * altura > area) { area = largura * altura; melhor = { cols, rows, largura: Math.floor(largura), altura: Math.floor(altura) } }
  }
  return melhor
}

/** Palco (tela compartilhada ou pessoa fixada) com os demais em faixa lateral (telas largas) ou inferior (celular). */
export function layoutPalco(w: number, h: number, nFaixa: number, gap = 8) {
  if (nFaixa <= 0) return { lateral: false, faixa: 0, palco: { w, h }, quadro: { w: 0, h: 0 } }
  const lateral = w >= 900 && w >= h * 1.15
  if (lateral) {
    const faixa = Math.max(160, Math.min(260, Math.round(w * 0.18)))
    return { lateral, faixa, palco: { w: w - faixa - gap, h }, quadro: { w: faixa, h: Math.round((faixa * 9) / 16) } }
  }
  const faixa = h >= 600 ? 104 : 84
  return { lateral, faixa, palco: { w, h: h - faixa - gap }, quadro: { w: Math.round((faixa * 4) / 3), h: faixa } }
}

/** Cabe um quadro com a proporção `ar` dentro da área, sem cortar. */
export function caber(w: number, h: number, ar: number) {
  const largura = Math.min(w, h * ar)
  return { w: Math.floor(largura), h: Math.floor(largura / ar) }
}

/** Atalhos da chamada: M liga/desliga o microfone, V a câmera. Ignora digitação e combinações com Ctrl/Alt/Cmd. */
export function atalhoChamada(e: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; alvo?: { tag?: string; editavel?: boolean } }): 'mic' | 'cam' | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null
  if (e.alvo?.editavel || /^(input|textarea|select)$/i.test(e.alvo?.tag ?? '')) return null
  const k = e.key.toLowerCase()
  return k === 'm' ? 'mic' : k === 'v' ? 'cam' : null
}

/** Janela reduzida: posição e largura lembradas; sempre dentro da tela. */
export type Mini = { x: number; y: number; w: number }
export const MINI_MIN = 200, MINI_MAX = 520, MINI_CHAVE = 'hiadv-chamada-mini'
export function limitarMini(m: Mini, vp: { w: number; h: number }, alto: number, margem = 8): Mini {
  const w = Math.max(MINI_MIN, Math.min(MINI_MAX, m.w, vp.w - margem * 2))
  const x = Math.max(margem, Math.min(m.x, vp.w - w - margem))
  const y = Math.max(margem, Math.min(m.y, vp.h - alto - margem))
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w) }
}
export function miniInicial(vp: { w: number; h: number }, alto: number): Mini {
  const w = vp.w < 700 ? 220 : 340
  return limitarMini({ x: vp.w - w - 12, y: vp.h - alto - (vp.w < 700 ? 76 : 12), w }, vp, alto)
}
export function lerMini(armazem: Pick<Storage, 'getItem'> | undefined): Mini | null {
  try {
    const v = JSON.parse(armazem?.getItem(MINI_CHAVE) ?? 'null') as Partial<Mini> | null
    return v && [v.x, v.y, v.w].every((n) => typeof n === 'number' && Number.isFinite(n)) ? (v as Mini) : null
  } catch { return null }
}

/** Quem tem o identificador maior liga; o outro só responde (evita as duas pontas ligando juntas). */
export const devoLigar = (meuId: string, outroId: string) => meuId > outroId

export function cronometro(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${m}:${String(ss).padStart(2, '0')}`
}

/** Nível de voz (0 a 1) a partir das amostras do analisador: acima de 0,06 a pessoa está falando. */
export function nivelVoz(amostras: Uint8Array): number {
  let soma = 0
  for (const a of amostras) { const v = (a - 128) / 128; soma += v * v }
  return Math.min(1, Math.sqrt(soma / Math.max(1, amostras.length)) * 4)
}
export const FALANDO = 0.06
