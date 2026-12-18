// Cálculo de atrasados previdenciários pelo Manual de Cálculos da Justiça Federal (Res. CJF 990/2026,
// mantida no capítulo 4 pela Res. CJF 1005/2026). Conta feita só por código: a IA nunca calcula.
// Fases do item 4.3 (benefícios previdenciários):
//   1) parcelas até nov/2021: correção pelo INPC até nov/2021 e juros de mora desde a citação
//      (1% a.m. até jun/2009; 0,5% a.m. de jul/2009 a abr/2012; poupança de mai/2012 a nov/2021), consolidados;
//   2) dez/2021 a ago/2025: só a Selic (EC 113/2021, art. 3º), simples, sobre o valor consolidado inteiro;
//   3) a partir de set/2025: INPC mais a taxa legal (Selic deduzido o INPC, nunca negativa) desde a citação.
// Compensação mês a mês do que já foi pago (Tema 1.207/STJ): diferença negativa vira zero e não abate outro mês.
// Convenção de meses: a parcela da competência c vence em c+1; o índice ou a taxa da competência m entra
// quando vencimento <= m < mês da conta. Conferir com cálculos homologados antes de liberar a tela.

export const REGRAS_VERSAO = 'cjf-990-2026-v1'

/** 'AAAA-MM' */
export type Competencia = string
/** Percentual do mês (0,52 = 0,52%) ou, no salário mínimo, o valor em reais vigente no mês. */
export type Serie = Record<Competencia, number>
export type Tabelas = { inpc: Serie; selic: Serie; jurosPoupanca: Serie; salarioMinimo: Serie; taxaLegal?: Serie }

export type EntradaAtrasados = {
  /** Data de início do benefício (AAAA-MM-DD). */
  dib: string
  /** Início das diferenças, se não for a DIB (DIP). */
  inicio?: string | null
  /** Último dia devido (DCB ou véspera da implantação). */
  fim: string
  /** Renda mensal inicial na DIB. */
  rmi: number
  /** Benefício com piso de um salário mínimo (o auxílio-acidente não tem). */
  piso: boolean
  /** Paga 13º (abono anual). */
  abono: boolean
  /** Data da citação (AAAA-MM-DD): os juros correm desde o mês dela. */
  citacao: string
  /** Mês da conta (AAAA-MM). */
  mesConta: Competencia
  /** Valores já pagos, por competência ('AAAA-13' é o abono do ano). */
  recebidos?: Record<string, number>
  /** Honorários de sucumbência: percentual e data da sentença (Súmula 111/STJ). */
  honorarios?: { percentual: number; sentenca: string } | null
}

export type LinhaAtrasados = {
  competencia: string; tipo: 'mensal' | 'abono'; renda: number; devido: number; recebido: number; diferenca: number
  /** Correção pelo INPC (fases 1 e 3) e acréscimo da Selic (fase 2), em reais. */
  correcao: number; selic: number; juros: number; total: number
}
export type ResultadoAtrasados = {
  ok: true; versao: string; linhas: LinhaAtrasados[]
  soma: { diferenca: number; correcao: number; selic: number; juros: number; total: number }
  honorarios: number | null
  /** Limite da RPV (60 salários mínimos do mês da conta) e se o total cabe nele. */
  rpv: { limite: number; cabe: boolean } | null
}
export type ErroAtrasados = { ok: false; erro: string; faltam?: string[] }

const FIM_FASE1 = '2021-12' // primeiro mês da Selic
const INICIO_FASE3 = '2025-09'
const COBERTURA = '2006-09' // antes disso, outros indexadores (fora da v1)

export function proximoMes(c: Competencia, n = 1): Competencia {
  const [a, m] = c.split('-').map(Number)
  const t = a * 12 + (m - 1) + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}
const mesDe = (d: string): Competencia => d.slice(0, 7)
const diasNoMes = (c: Competencia) => { const [a, m] = c.split('-').map(Number); return new Date(Date.UTC(a, m, 0)).getUTCDate() }
const maior = (a: Competencia, b: Competencia) => (a > b ? a : b)
const menor = (a: Competencia, b: Competencia) => (a < b ? a : b)
/** Arredonda para centavos, meio centavo para cima, sem o resíduo do ponto flutuante (10,025 → 10,03). */
export const centavos = (v: number) => Math.round(Number((v * 100).toPrecision(12))) / 100

function meses(de: Competencia, ate: Competencia): Competencia[] {
  const r: Competencia[] = []
  for (let c = de; c < ate; c = proximoMes(c)) r.push(c)
  return r
}

/** Dias do mês cobertos pelo período [inicio, fim] (datas AAAA-MM-DD). */
function diasCobertos(c: Competencia, inicio: string, fim: string): number {
  const total = diasNoMes(c)
  const de = mesDe(inicio) === c ? Number(inicio.slice(8, 10)) : 1
  const ate = mesDe(fim) === c ? Number(fim.slice(8, 10)) : total
  return Math.max(0, ate - de + 1)
}

/** Taxa legal da competência: a do quadro, se houver; senão Selic deduzido o INPC, nunca negativa. */
export function taxaLegal(t: Tabelas, m: Competencia): number | undefined {
  if (t.taxaLegal?.[m] != null) return t.taxaLegal[m]
  const s = t.selic[m]; const i = t.inpc[m]
  if (s == null || i == null) return undefined
  return Math.max(0, ((1 + s / 100) / (1 + i / 100) - 1) * 100)
}

/** Juros de mora da fase 1 (Fazenda Pública, benefício previdenciário). */
function jurosFase1(t: Tabelas, m: Competencia): number | undefined {
  if (m < '2009-07') return 1
  if (m < '2012-05') return 0.5
  return t.jurosPoupanca[m]
}

export function calcularAtrasados(e: EntradaAtrasados, t: Tabelas): ResultadoAtrasados | ErroAtrasados {
  const inicio = e.inicio && e.inicio > e.dib ? e.inicio : e.dib
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.dib) || !/^\d{4}-\d{2}-\d{2}$/.test(e.fim) || !/^\d{4}-\d{2}-\d{2}$/.test(e.citacao) || !/^\d{4}-\d{2}$/.test(e.mesConta))
    return { ok: false, erro: 'Confira as datas.' }
  if (!(e.rmi > 0)) return { ok: false, erro: 'Informe a renda mensal inicial.' }
  if (e.fim < inicio) return { ok: false, erro: 'O fim das diferenças vem antes do início.' }
  if (mesDe(inicio) < COBERTURA) return { ok: false, erro: 'Parcelas antes de setembro de 2006 usam outros índices e não são calculadas aqui.' }
  if (mesDe(e.fim) >= e.mesConta) return { ok: false, erro: 'O mês da conta precisa ser depois da última parcela.' }

  const faltam = new Set<string>()
  const pegar = (s: Serie, nome: string, m: Competencia) => { const v = s[m]; if (v == null) faltam.add(`${nome} ${m}`); return v ?? 0 }

  // 1) Renda de cada mês: reajuste em janeiro pelo INPC do ano anterior (proporcional desde o mês da DIB) e piso.
  const renda = new Map<Competencia, number>()
  let r = e.rmi
  const ultimo = mesDe(e.fim)
  for (let c = mesDe(e.dib); c <= ultimo; c = proximoMes(c)) {
    if (c.endsWith('-01') && c > mesDe(e.dib)) {
      const anoAnt = String(Number(c.slice(0, 4)) - 1)
      const de = maior(`${anoAnt}-01`, mesDe(e.dib))
      for (const m of meses(de, c)) r *= 1 + pegar(t.inpc, 'INPC', m) / 100
    }
    renda.set(c, e.piso ? Math.max(r, pegar(t.salarioMinimo, 'Salário mínimo', c)) : r)
  }

  // 2) Parcelas devidas (mensais e abono) com o desconto mês a mês do que foi pago.
  type Parcela = { competencia: string; tipo: 'mensal' | 'abono'; vencimento: Competencia; renda: number; devido: number }
  const parcelas: Parcela[] = []
  const mesesAno = new Map<string, number>()
  for (let c = mesDe(inicio); c <= ultimo; c = proximoMes(c)) {
    const dias = diasCobertos(c, inicio, e.fim)
    const rd = renda.get(c) ?? 0
    const devido = dias >= diasNoMes(c) ? rd : rd * Math.min(dias, 30) / 30
    parcelas.push({ competencia: c, tipo: 'mensal', vencimento: proximoMes(c), renda: rd, devido })
    if (dias >= 15) mesesAno.set(c.slice(0, 4), (mesesAno.get(c.slice(0, 4)) ?? 0) + 1)
    const fimDoAno = c.endsWith('-12') || c === ultimo
    if (e.abono && fimDoAno && mesesAno.get(c.slice(0, 4))) {
      parcelas.push({ competencia: `${c.slice(0, 4)}-13`, tipo: 'abono', vencimento: proximoMes(c), renda: rd, devido: rd * (mesesAno.get(c.slice(0, 4)) ?? 0) / 12 })
    }
  }

  // 3) Atualização pelas três fases.
  const mesJuros = mesDe(e.citacao)
  const linhas: LinhaAtrasados[] = parcelas.map((p) => {
    const recebido = Math.max(0, e.recebidos?.[p.competencia] ?? 0)
    const diferenca = Math.max(0, p.devido - recebido)
    let correcao = 0; let juros = 0; let selic = 0; let valor = diferenca
    if (diferenca > 0) {
      // fase 1
      if (p.vencimento < FIM_FASE1) {
        let f = 1
        for (const m of meses(p.vencimento, menor(FIM_FASE1, e.mesConta))) f *= 1 + pegar(t.inpc, 'INPC', m) / 100
        const corrigido = valor * f
        let taxa = 0
        for (const m of meses(maior(p.vencimento, mesJuros), menor(FIM_FASE1, e.mesConta))) {
          const j = jurosFase1(t, m); if (j == null) faltam.add(`Juros da poupança ${m}`); taxa += j ?? 0
        }
        correcao += corrigido - valor; juros += corrigido * taxa / 100; valor = corrigido + corrigido * taxa / 100
      }
      // fase 2
      let somaSelic = 0
      for (const m of meses(maior(p.vencimento, FIM_FASE1), menor(INICIO_FASE3, e.mesConta))) somaSelic += pegar(t.selic, 'Selic', m)
      selic = valor * somaSelic / 100; valor += selic
      // fase 3
      if (e.mesConta > INICIO_FASE3) {
        let f = 1
        for (const m of meses(maior(p.vencimento, INICIO_FASE3), e.mesConta)) f *= 1 + pegar(t.inpc, 'INPC', m) / 100
        const corrigido = valor * f
        let taxa = 0
        for (const m of meses(maior(maior(p.vencimento, mesJuros), INICIO_FASE3), e.mesConta)) {
          const tl = taxaLegal(t, m); if (tl == null) faltam.add(`Taxa legal ${m}`); taxa += tl ?? 0
        }
        correcao += corrigido - valor; juros += corrigido * taxa / 100; valor = corrigido + corrigido * taxa / 100
      }
    }
    return { competencia: p.competencia, tipo: p.tipo, renda: centavos(p.renda), devido: centavos(p.devido), recebido: centavos(recebido),
      diferenca: centavos(diferenca), correcao: centavos(correcao), selic: centavos(selic), juros: centavos(juros), total: centavos(valor) }
  })

  if (faltam.size) return { ok: false, erro: 'Faltam índices para fechar a conta. Escolha um mês anterior ou aguarde a publicação.', faltam: [...faltam].sort() }

  const soma = { diferenca: 0, correcao: 0, selic: 0, juros: 0, total: 0 }
  for (const l of linhas) { soma.diferenca += l.diferenca; soma.correcao += l.correcao; soma.selic += l.selic; soma.juros += l.juros; soma.total += l.total }
  for (const k of Object.keys(soma) as (keyof typeof soma)[]) soma[k] = centavos(soma[k])

  let honorarios: number | null = null
  if (e.honorarios && e.honorarios.percentual > 0) {
    const ate = mesDe(e.honorarios.sentenca)
    // 'AAAA-13' (abono) entra só se o ano todo vier antes da sentença.
    const base = linhas.filter((l) => l.competencia <= ate).reduce((s, l) => s + l.total, 0)
    honorarios = centavos(base * e.honorarios.percentual / 100)
  }
  const sm = t.salarioMinimo[e.mesConta] ?? t.salarioMinimo[proximoMes(e.mesConta, -1)]
  const rpv = sm ? { limite: centavos(sm * 60), cabe: soma.total <= sm * 60 } : null
  return { ok: true, versao: REGRAS_VERSAO, linhas, soma, honorarios, rpv }
}
