// Monitor GERID: quantos protocolos do INSS o escritório acompanha e quanto cabe no plano (hiadv88).
import { COMPLEMENTO_GERID, estadoCotaGerid } from '../data/planos'
import type { CotaGerid } from '../data/inss'
import { dataTela } from '../data/publicacoes'
import './trabalho.css'

/** Data em que a tolerância de 30 dias acaba (para o aviso de cota cheia). */
export function fimTolerancia(cheiaDesde: string): string {
  const d = new Date(`${cheiaDesde}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + COMPLEMENTO_GERID.tolerancia)
  return d.toISOString().slice(0, 10)
}

export function avisoCotaGerid(c: CotaGerid): string | null {
  if (c.cota == null) return null
  const e = estadoCotaGerid(c.usados, c.cota)
  if (c.bloqueiaNovos) return 'Protocolos novos esperam a troca de faixa. Os que já são acompanhados continuam, com as tarefas de sempre.'
  if (e === 'cheia') return `Limite atingido. Protocolos novos continuam entrando até ${dataTela(c.cheiaDesde ? fimTolerancia(c.cheiaDesde) : new Date().toISOString().slice(0, 10))}.`
  if (e === 'perto') return 'Perto do limite do plano.'
  return null
}

export function BarraCotaGerid({ c, dica, semTitulo }: { c: CotaGerid; dica?: string; semTitulo?: boolean }) {
  if (c.cota == null) return null
  const e = estadoCotaGerid(c.usados, c.cota)
  const aviso = avisoCotaGerid(c)
  return (
    <div className="gerid-cota" data-estado={e}>
      <p className="gerid-cota-topo">{!semTitulo && <b>Monitor GERID</b>} <span><span className="num">{c.usados}</span> de <span className="num">{c.cota}</span> protocolos ativos</span></p>
      <div className="gerid-cota-barra" role="progressbar" aria-label="Protocolos ativos do Monitor GERID" aria-valuemin={0} aria-valuemax={c.cota} aria-valuenow={Math.min(c.usados, c.cota)}>
        <span style={{ width: `${Math.min(100, Math.round((c.usados / Math.max(1, c.cota)) * 100))}%` }} />
      </div>
      {aviso && <p className="gerid-cota-aviso">{aviso}{dica ? ` ${dica}` : ''}</p>}
    </div>
  )
}
