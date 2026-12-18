import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useApi, useSessao } from '../lib/contexto'
import { nomeLimpo } from '../data/clientes'
import { cnjTela, dataTela, teorDaPublicacao, type Publicacao } from '../data/publicacoes'
import { diaSP } from '../data/seuDia'
import { validarNovaTarefa } from '../data/tarefas'
import { justicaDoCnj, lerTriagem, tituloComCliente, type RascunhoTarefa, type TarefaSugerida, type TriagemPublicacao } from '../data/triagemPublicacao'
import { Dialog } from '../design/components/Dialog'
import { Button } from '../design/components/Button'
import { Carregando } from '../design/components/Carregando'
import { CampoData } from '../design/components/CampoData'
import { useToast } from '../design/components/Toast'
import { useTiposTarefa } from './TipoTarefa'
import './triagem.css'

/**
 * "Resumir com IA" da publicação: três blocos (o que aconteceu, o que importa, próximo passo) e as tarefas
 * sugeridas como RASCUNHO. Nada é criado até o "Confirmar". O prazo vem da calculadora do HiAdv.
 */
export function TriagemPublicacaoDialog({ p, aoFechar, aoTexto }: { p: Publicacao; aoFechar: () => void; aoTexto: () => void }) {
  const api = useApi(); const qc = useQueryClient(); const toast = useToast()
  const { perfil } = useSessao()
  const tipos = useTiposTarefa()
  const equipe = useQuery({ queryKey: ['equipe', perfil?.escritorioId], queryFn: () => api.equipe(), enabled: !!perfil, staleTime: 10 * 60_000 })
  const listaTipos = (tipos.data ?? []).filter((t) => t.ativo)
  const cliente = p.cliente ? nomeLimpo(p.cliente) : null
  const jaTemTarefa = !!p.tarefa && !p.tarefa.feita

  // Uma chamada por publicação: reabrir a janela não gasta a IA de novo (fica na memória da tela por 30 min).
  const q = useQuery({
    queryKey: ['triagem-publicacao', perfil?.escritorioId, p.id],
    enabled: !!perfil && !tipos.isLoading,
    staleTime: Infinity, gcTime: 30 * 60_000, retry: false, refetchOnWindowFocus: false,
    queryFn: async (): Promise<TriagemPublicacao> => {
      const bruto = await api.iaTriagem({
        acao: 'resumo_intimacao',
        texto: [p.titulo, p.numeroCnj ? `Processo ${cnjTela(p.numeroCnj)}` : '', teorDaPublicacao(p.texto)].filter(Boolean).join('\n'),
        caso: { cliente },
        tipos: listaTipos.map((t) => t.nome),
      })
      return lerTriagem(bruto, listaTipos.map((t) => t.nome), p.texto)
    },
  })

  const [rascunhos, setRascunhos] = useState<RascunhoTarefa[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  // Prazo de cada sugestão: pela calculadora do HiAdv (CPC, feriados e suspensões), nunca pela IA.
  useEffect(() => {
    if (!q.data || rascunhos) return
    let vivo = true
    const hoje = diaSP(new Date())
    const justica = justicaDoCnj(p.numeroCnj) ?? 'federal'
    const prazo = async (t: TarefaSugerida): Promise<string> => {
      if (t.prazoDias == null) return ''
      try {
        const r = t.fatal
          ? await api.calcularPrazo({ inicio: diaSP(new Date(p.quando)), dias: t.prazoDias, contagem: t.contagem, justica, disponibilizacao: true })
          : await api.calcularPrazo({ inicio: hoje, dias: t.prazoDias, contagem: 'uteis', justica, disponibilizacao: false })
        return r.fim
      } catch { return '' }
    }
    void Promise.all(q.data.tarefas.map(async (t): Promise<RascunhoTarefa> => ({
      // a publicação já virou tarefa aberta: o prazo fatal sugerido começa desmarcado para não duplicar
      ...t, incluir: !(t.fatal && jaTemTarefa), prazo: await prazo(t), responsavel: perfil?.email ?? '',
      tipoId: listaTipos.find((x) => x.nome === t.tipo)?.id ?? null,
    }))).then((r) => { if (vivo) setRascunhos(r) })
    return () => { vivo = false }
  }, [q.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const escolhidas = (rascunhos ?? []).filter((r) => r.incluir)
  const mudar = (i: number, x: Partial<RascunhoTarefa>) => setRascunhos((rs) => (rs ?? []).map((r, j) => (j === i ? { ...r, ...x } : r)))

  const confirmar = useMutation({
    mutationFn: async () => {
      const t = q.data!
      const contexto = `Resumo da publicação (IA, conferido pelo advogado):\nO que aconteceu: ${t.aconteceu}\nPróximo passo: ${t.proximo}`
      let criadas = 0
      for (const r of escolhidas) {
        await api.criarTarefa({
          titulo: tituloComCliente(r.titulo, cliente), responsavel: r.responsavel, prazo: r.prazo, fatal: r.fatal && !!r.prazo,
          detalhe: [r.detalhe, contexto].filter(Boolean).join('\n\n').slice(0, 900), processoId: p.processoId, tipoId: r.tipoId,
        })
        criadas++
      }
      return criadas
    },
    onSuccess: (n) => {
      toast(n === 1 ? 'Tarefa criada.' : `${n} tarefas criadas.`)
      for (const k of ['tarefas', 'seu-dia', 'publicacoes', 'quadro']) qc.invalidateQueries({ queryKey: [k] })
      aoFechar()
    },
    // se uma falhar no meio, as anteriores já foram criadas: recarrega a lista e avisa
    onError: (e) => { setErro((e as Error).message); qc.invalidateQueries({ queryKey: ['tarefas'] }) },
  })

  function aoConfirmar() {
    setErro(null)
    for (const r of escolhidas) {
      const m = validarNovaTarefa({ titulo: r.titulo, responsavel: r.responsavel, prazo: r.prazo, detalhe: '' })
      if (m) return setErro(`"${r.titulo || 'Tarefa sem título'}": ${m}`)
    }
    confirmar.mutate()
  }

  return (
    <Dialog open onOpenChange={(v) => { if (!v) aoFechar() }} title="Resumo da publicação" variant="painel">
      <div className="hv-dialog-body tri">
        <p className="tri-origem muted">{p.titulo}{cliente ? ` · ${cliente}` : ''}{p.numeroCnj ? <> · <span className="num">{cnjTela(p.numeroCnj)}</span></> : null}</p>

        {(q.isLoading || tipos.isLoading) && <Carregando texto="A IA está lendo a publicação…" />}
        {q.isError && (
          <div className="tri-erro">
            <p className="hv-error" role="alert">{(q.error as Error).message}</p>
            <div className="pagina-acoes">
              <Button size="sm" variant="secondary" onClick={() => q.refetch()}>Tentar de novo</Button>
              <Button size="sm" variant="ghost" onClick={aoTexto}>Resumo em texto</Button>
            </div>
          </div>
        )}

        {q.data && (
          <>
            <p className="tri-aviso" role="note">A IA pode errar. Confira com o texto da publicação antes de confirmar.</p>
            {jaTemTarefa && (
              <p className="tri-ja" role="note">
                Esta publicação já virou tarefa{p.tarefa!.prazo ? ` (prazo ${dataTela(p.tarefa!.prazo)})` : ''}. <Link to="/tarefas" onClick={aoFechar}>Ver em Tarefas</Link>. O prazo fatal sugerido vem desmarcado para não duplicar.
              </p>
            )}
            <section className="tri-blocos" aria-label="Resumo em três blocos">
              <div className="tri-bloco"><h3>O que aconteceu</h3><p>{q.data.aconteceu}</p></div>
              {q.data.importa && <div className="tri-bloco"><h3>O que importa</h3><p>{q.data.importa}</p></div>}
              <div className="tri-bloco" data-destaque="true"><h3>Próximo passo</h3><p>{q.data.proximo}</p></div>
            </section>

            <section className="tri-tarefas" aria-labelledby="tri-tarefas-t">
              <h3 id="tri-tarefas-t">Tarefas sugeridas</h3>
              {!rascunhos && <Carregando texto="Calculando os prazos…" />}
              {rascunhos && rascunhos.length === 0 && <p className="muted">A IA não sugeriu tarefas para esta publicação.</p>}
              {rascunhos && rascunhos.length > 0 && (
                <ol className="tri-lista">
                  {rascunhos.map((r, i) => (
                    <li key={i} className="tri-item" data-fora={r.incluir ? undefined : 'true'}>
                      <label className="hv-check tri-incluir">
                        <input type="checkbox" checked={r.incluir} onChange={(e) => mudar(i, { incluir: e.target.checked })} />
                        <span>Criar esta tarefa</span>
                      </label>
                      <div className="tri-campos">
                        <div className="hv-field tri-titulo">
                          <label htmlFor={`tri-titulo-${i}`}>O que precisa ser feito</label>
                          <input id={`tri-titulo-${i}`} className="hv-input" maxLength={160} value={r.titulo} disabled={!r.incluir} onChange={(e) => mudar(i, { titulo: e.target.value })} />
                        </div>
                        {listaTipos.length > 0 && (
                          <div className="hv-field tri-tipo">
                            <label htmlFor={`tri-tipo-${i}`}>Tipo de tarefa</label>
                            <select id={`tri-tipo-${i}`} className="hv-input" value={r.tipoId ?? ''} disabled={!r.incluir} onChange={(e) => mudar(i, { tipoId: e.target.value || null })}>
                              <option value="">Sem tipo</option>
                              {listaTipos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                            </select>
                          </div>
                        )}
                        <div className="hv-field">
                          <label htmlFor={`tri-prazo-${i}`}>Prazo</label>
                          <CampoData id={`tri-prazo-${i}`} valor={r.prazo} aoMudar={(v) => mudar(i, { prazo: v })} />
                        </div>
                        <div className="hv-field">
                          <label htmlFor={`tri-resp-${i}`}>Responsável</label>
                          <select id={`tri-resp-${i}`} className="hv-input" value={r.responsavel} disabled={!r.incluir} onChange={(e) => mudar(i, { responsavel: e.target.value })}>
                            <option value="">Equipe (sem responsável)</option>
                            {(equipe.data ?? []).map((x) => <option key={x.email} value={x.email}>{x.nome}</option>)}
                          </select>
                        </div>
                      </div>
                      <p className="tri-nota">
                        {r.fatal && r.prazo ? <span className="tri-selo">Prazo fatal · {r.prazoDias} dias lidos na publicação</span> : null}
                        {!r.fatal && r.prazoDias != null && r.prazo ? <span>Prazo interno sugerido</span> : null}
                        {r.prazoDias != null && !r.prazo ? <span>Não deu para calcular o prazo. Escolha a data.</span> : null}
                        {r.detalhe ? <span className="muted">{r.detalhe}</span> : null}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {erro && <p className="hv-error" role="alert">{erro}</p>}
            <div className="tri-rodape">
              <Button variant="ghost" size="sm" onClick={aoTexto}>Resumo em texto</Button>
              <Button disabled={!rascunhos || escolhidas.length === 0} loading={confirmar.isPending} onClick={aoConfirmar}>
                {escolhidas.length > 1 ? `Confirmar ${escolhidas.length} tarefas` : escolhidas.length === 1 ? 'Confirmar 1 tarefa' : 'Confirmar'}
              </Button>
            </div>
            {rascunhos && escolhidas.some((r) => r.prazo) && (
              <p className="hv-hint">Prazos pela calculadora do HiAdv (feriados nacionais e do Judiciário). Confira os feriados locais e as suspensões do tribunal{escolhidas.find((r) => r.fatal && r.prazo) ? `; o fatal cai em ${dataTela(escolhidas.find((r) => r.fatal && r.prazo)!.prazo)}` : ''}.</p>
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}
