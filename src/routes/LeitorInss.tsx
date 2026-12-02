// Leitor do INSS: o cartão para baixar a extensão e gerar a chave, e a linha do tempo do INSS dentro da ficha do caso.
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { ROTULO_EVENTO_INSS, diasDesde } from '../data/inss'
import { Button } from '../design/components/Button'
import { Badge } from '../design/components/Badge'
import { useToast } from '../design/components/Toast'

const dataBr = (iso: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : 'sem data')

export function LeitorInssCartao() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const chave = ['inss-chave', perfil?.escritorioId, perfil?.email]
  const sit = useQuery({ queryKey: chave, queryFn: () => api.inssChave(), enabled: !!perfil })
  const [codigo, setCodigo] = useState<string | null>(null)
  const gerar = useMutation({ mutationFn: () => api.inssChaveGerar(), onSuccess: (c) => { setCodigo(c); toast('Código novo gerado. O anterior deixou de valer.'); void qc.invalidateQueries({ queryKey: chave }) }, onError: (e) => toast((e as Error).message) })
  const revogar = useMutation({ mutationFn: () => api.inssChaveRevogar(), onSuccess: () => { setCodigo(null); toast('Chave desativada. A extensão para de enviar.'); void qc.invalidateQueries({ queryKey: chave }) }, onError: (e) => toast((e as Error).message) })
  async function copiar() { try { await navigator.clipboard.writeText(codigo!); toast('Código copiado. Cole na extensão.') } catch { toast('Não deu para copiar. Selecione o código e copie.') } }
  const s = sit.data
  return (
    <section className="leitor-inss" aria-labelledby="t-leitor-inss">
      <h2 id="t-leitor-inss">Leitor do INSS</h2>
      <p className="muted">Extensão do Chrome. Com o Meu INSS ou o INSS Digital aberto, ela lê a tela e registra requerimentos, situações e comentários na linha do tempo do caso. Não guarda senha e não entra sozinha em conta nenhuma.</p>
      <ol className="leitor-passos">
        <li><a className="hv-btn" data-variant="secondary" data-size="sm" href="/extensao/hiadv-leitor-inss.zip" download>Baixar a extensão</a> e descompacte a pasta.</li>
        <li>No Chrome, abra <code>chrome://extensions</code>, ligue o "Modo do desenvolvedor" e clique em "Carregar sem compactação", escolhendo a pasta.</li>
        <li>Gere o seu código abaixo e cole na extensão. Ele é pessoal: cada pessoa da equipe tem o seu.</li>
      </ol>
      {s?.ativa && !codigo && <p className="hv-hint">Código ativo desde {dataBr(s.criada ?? null)}. {s.ultimoUso ? `Última leitura há ${diasDesde(s.ultimoUso)} dia(s).` : 'Ainda não foi usado.'} Por segurança ele só aparece quando é gerado.</p>}
      {codigo && (
        <div className="hv-field">
          <label htmlFor="codigo-inss">Código da extensão</label>
          <textarea id="codigo-inss" className="hv-input" readOnly rows={3} value={codigo} onFocus={(e) => e.target.select()} />
          <span className="hv-hint">Gerar outro desativa este.</span>
        </div>
      )}
      <div className="catalogo-linha">
        {codigo && <Button size="sm" onClick={() => void copiar()}>Copiar código</Button>}
        <Button size="sm" variant={codigo ? 'ghost' : 'secondary'} loading={gerar.isPending} onClick={() => gerar.mutate()}>{s?.ativa || codigo ? 'Gerar código novo' : 'Gerar meu código'}</Button>
        {(s?.ativa || codigo) && <Button size="sm" variant="ghost" loading={revogar.isPending} onClick={() => revogar.mutate()}>Desativar</Button>}
        <Link to="/inss" className="hv-btn" data-variant="ghost" data-size="sm">Abrir o painel do INSS</Link>
      </div>
    </section>
  )
}

const TOM = { situacao: 'neutral', comentario: 'info', exigencia: 'warning', decisao: 'success', agendamento: 'info' } as const

/** Linha do tempo do INSS na ficha do caso: aparece quando a extensão já leu algum requerimento com o protocolo deste caso. */
export function InssLinhaCaso({ casoId }: { casoId: string }) {
  const api = useApi()
  const { perfil } = useSessao()
  const q = useQuery({ queryKey: ['inss-linha', perfil?.escritorioId, casoId], queryFn: () => api.inssLinha(casoId), enabled: !!perfil })
  if (!q.data?.length) return null
  return (
    <section aria-labelledby="ficha-inss">
      <h3 id="ficha-inss">INSS</h3>
      {q.data.map((r) => (
        <div key={r.protocolo} className="inss-req">
          <p className="inss-req-topo"><b>Protocolo {r.protocolo}</b>{r.servico && <span> · {r.servico}</span>}{r.situacao && <Badge tone={/exig/i.test(r.situacao) ? 'warning' : /conclu|deferid/i.test(r.situacao) ? 'success' : 'neutral'}>{r.situacao}</Badge>}</p>
          <p className="muted inss-lido">Lido há {diasDesde(r.atualizado)} dia(s) pelo Leitor do INSS. Confira no portal antes de decidir.</p>
          <ol className="ficha-hist inss-linha">
            {r.eventos.map((e, i) => (
              <li key={i} data-tipo={e.tipo}>
                <span><Badge tone={TOM[e.tipo]}>{ROTULO_EVENTO_INSS[e.tipo]}</Badge> {e.texto}</span>
                <span className="muted num">{dataBr(e.quando)}{e.por ? ` · lido por ${e.por}` : ''}</span>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  )
}
