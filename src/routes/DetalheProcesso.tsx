import { ErrorState } from '../design/components/ErrorState'
import { Link } from '@tanstack/react-router'
import { useQueries, useQuery } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { Dialog } from '../design/components/Dialog'
import { Button } from '../design/components/Button'
import { Badge } from '../design/components/Badge'
import { useToast } from '../design/components/Toast'
import { rotuloEtapa } from '../data/quadro'
import { nomeLimpo, type CasoDoCliente, type ProcessoDoCliente } from '../data/clientes'
import { copiarTexto, mesmoProcesso, numeroProcessoTela, publicacoesDoProcesso, situacaoProcesso } from '../data/processos'
import { dataTela, teorDaPublicacao } from '../data/publicacoes'

const quando = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })

/** Botão que copia um texto e avisa. O texto copiado é só o número, sem rótulo. */
export function BotaoCopiar({ texto, rotulo = 'Copiar número', descricao }: { texto: string; rotulo?: string; descricao?: string }) {
  const toast = useToast()
  return (
    <Button size="sm" variant="secondary" aria-label={descricao ?? `${rotulo} ${texto}`}
      onClick={async () => { if (await copiarTexto(texto)) toast('Número copiado.'); else toast('Não foi possível copiar. Selecione o número e copie.', 'danger') }}>
      {rotulo}
    </Button>
  )
}

export function DetalheProcesso({ processo, cliente, casos, aoFechar, aoAbrirCaso }: {
  processo: ProcessoDoCliente | null
  cliente: { id: string; nome: string }
  casos: CasoDoCliente[]
  aoFechar: () => void
  aoAbrirCaso: (c: CasoDoCliente) => void
}) {
  const api = useApi()
  const { perfil } = useSessao()
  const eid = perfil?.escritorioId
  const aberto = !!processo
  const pubs = useQuery({ queryKey: ['publicacoes-processo', eid], queryFn: () => api.publicacoes(365, false), enabled: !!perfil && aberto, staleTime: 60_000 })
  // O caso guarda o número do processo; para saber qual caso é o deste processo, lemos a ficha de cada caso do cliente.
  const fichas = useQueries({ queries: casos.map((c) => ({ queryKey: ['ficha', eid, c.id], queryFn: () => api.ficha(c.id), enabled: !!perfil && aberto && !!processo?.numeroCnj })) })

  const numero = numeroProcessoTela(processo?.numeroCnj)
  const ligados = processo ? casos.filter((_, i) => mesmoProcesso(fichas[i]?.data?.numeroCnj, processo.numeroCnj)) : []
  const lista = processo ? publicacoesDoProcesso(pubs.data ?? [], processo.id, processo.numeroCnj) : []
  const lendoFichas = fichas.some((f) => f.isLoading)

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && aoFechar()} title="Processo" variant="painel">
      {processo && (
        <div className="hv-dialog-body ficha detalhe-processo">
          <p className="processo-numero" aria-label={`Número do processo ${numero}`}>{numero}</p>
          <div className="catalogo-linha">
            {processo.numeroCnj && <BotaoCopiar texto={numero} />}
            <Badge tone={processo.ativo ? 'info' : 'neutral'}>{situacaoProcesso(processo.ativo)}</Badge>
          </div>

          <dl className="ficha-campos">
            <div><dt>Classe</dt><dd>{processo.classe ?? 'Não informada'}</dd></div>
            <div><dt>Órgão ou vara</dt><dd>{processo.orgao ?? 'Não informado'}</dd></div>
            <div><dt>Situação</dt><dd>{situacaoProcesso(processo.ativo)}</dd></div>
            <div><dt>Cliente</dt><dd><Link to="/clientes/$id" params={{ id: cliente.id }} className="hv-link" onClick={aoFechar}>{nomeLimpo(cliente.nome)}</Link></dd></div>
          </dl>

          <section aria-labelledby="proc-casos">
            <h3 id="proc-casos">Caso ligado</h3>
            {ligados.length > 0 ? (
              <ul className="seu-dia-lista">
                {ligados.map((k) => <li key={k.id}><Button size="sm" variant="secondary" onClick={() => aoAbrirCaso(k)}>Abrir caso: {k.produto ?? 'Caso'} ({rotuloEtapa(k.status)})</Button></li>)}
              </ul>
            ) : <p className="muted" role={lendoFichas ? 'status' : undefined}>{lendoFichas ? 'Procurando o caso…' : 'Nenhum caso do cliente tem este número registrado.'}</p>}
          </section>

          <section aria-labelledby="proc-pubs">
            <h3 id="proc-pubs">Publicações e andamentos</h3>
            {pubs.isLoading && <p className="muted" role="status">Carregando…</p>}
            {pubs.isError && <ErrorState message="Não foi possível carregar as publicações." onRetry={() => pubs.refetch()} />}
            {pubs.isSuccess && lista.length === 0 && <p className="muted">Nenhuma publicação ou andamento recebido neste processo nos últimos 12 meses.</p>}
            {lista.length > 0 && (
              <ol className="ficha-hist">
                {lista.map((p) => (
                  <li key={p.id}>
                    <span><strong>{p.publicacao ? 'Publicação' : 'Andamento'}</strong>: {p.titulo}</span>
                    {p.texto && <details><summary>Ler o texto completo</summary><p className="detalhe-dia-texto">{teorDaPublicacao(p.texto)}</p></details>}
                    <span className="muted">{quando.format(new Date(p.quando))}{p.tarefa ? ` · tarefa ${p.tarefa.feita ? 'concluída' : 'aberta'}${p.tarefa.prazo ? `, prazo ${dataTela(p.tarefa.prazo)}` : ''}` : ''}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <div className="catalogo-linha"><Link to="/processos/$id" params={{ id: processo.id }} className="hv-btn" data-variant="primary" onClick={aoFechar}>Abrir o processo completo</Link><Button variant="ghost" onClick={aoFechar}>Fechar</Button></div>
        </div>
      )}
    </Dialog>
  )
}
