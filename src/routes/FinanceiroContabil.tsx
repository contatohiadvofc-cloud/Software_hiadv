// Aba "DRE e fechamento" do Financeiro (hiadv70): DRE do mês ou do ano, fechar e reabrir o mês, planilha do contador e categorias.
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { usePermissoes } from '../lib/acessos'
import { moeda, nomeDoMes } from '../data/financeiro'
import { csvContador, GRUPO_ROTULO, mesFechado, mesPodeFechar, montarDre, nomeArquivoContador, resultadoPorMes, validarCategoria, type CategoriaFin, type Dre, type GrupoDre, type SentidoFin } from '../data/financeiroContabil'
import { dataTela } from '../data/publicacoes'
import { Panel } from '../design/components/Panel'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { Button } from '../design/components/Button'
import { Dialog } from '../design/components/Dialog'
import { Field } from '../design/components/Field'
import { Carregando } from '../design/components/Carregando'
import { useToast } from '../design/components/Toast'

const nomeCurto = (mes: string) => new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' }).format(new Date(`${mes}-01T12:00:00Z`)).replace('.', '')

function useInvalidar() {
  const qc = useQueryClient()
  return () => { for (const k of ['financeiro', 'fin-dre', 'fin-fechamentos', 'fin-categorias', 'fin-previa']) qc.invalidateQueries({ queryKey: [k] }) }
}

function Bloco({ titulo, itens, total, sinal }: { titulo: string; itens: { categoria: string; total: number }[]; total: number; sinal: '+' | '−' }) {
  if (itens.length === 0 && total === 0) return null
  return (
    <>
      <tr className="dre-grupo"><th scope="row">{sinal === '−' ? '(−) ' : ''}{titulo}</th><td className="num">{moeda(total)}</td></tr>
      {!(itens.length === 1 && itens[0].categoria === titulo) && itens.map((i) => <tr key={i.categoria} className="dre-item"><th scope="row">{i.categoria}</th><td className="num">{moeda(i.total)}</td></tr>)}
    </>
  )
}

function TabelaDre({ dre, rotulo }: { dre: Dre; rotulo: string }) {
  return (
    <table className="dre-tabela" aria-label={rotulo}>
      <tbody>
        <Bloco titulo="Receitas" itens={dre.receitas} total={dre.receitaBruta} sinal="+" />
        <Bloco titulo={GRUPO_ROTULO.imposto} itens={dre.impostos} total={dre.totalImpostos} sinal="−" />
        {dre.totalImpostos > 0 && <tr className="dre-sub"><th scope="row">= Receita líquida</th><td className="num">{moeda(dre.receitaLiquida)}</td></tr>}
        <Bloco titulo="Despesas" itens={dre.despesas} total={dre.totalDespesas} sinal="−" />
      </tbody>
      <tfoot>
        <tr className="dre-resultado" data-tom={dre.resultado < 0 ? 'risco' : undefined}>
          <th scope="row">= Resultado{dre.margem !== null ? ` (${String(dre.margem).replace('.', ',')}% da receita)` : ''}</th>
          <td className="num">{moeda(dre.resultado)}</td>
        </tr>
      </tfoot>
    </table>
  )
}

/** Confirmação de fechar ou reabrir o mês. */
function DialogoMes({ pedido, aoFechar }: { pedido: { tipo: 'fechar' | 'reabrir'; mes: string } | null; aoFechar: () => void }) {
  const api = useApi()
  const toast = useToast()
  const invalidar = useInvalidar()
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => { setMotivo(''); setErro(null) }, [pedido])
  const previa = useQuery({ queryKey: ['fin-previa', pedido?.mes], queryFn: () => api.finFecharPrevia(pedido!.mes), enabled: pedido?.tipo === 'fechar' })
  const rodar = useMutation({
    mutationFn: () => pedido!.tipo === 'fechar' ? api.finFechar(pedido!.mes) : api.finReabrir(pedido!.mes, motivo),
    onSuccess: () => { toast(pedido!.tipo === 'fechar' ? `${nomeDoMes(pedido!.mes)} fechado.` : `${nomeDoMes(pedido!.mes)} reaberto.`); invalidar(); aoFechar() },
    onError: (e) => setErro((e as Error).message),
  })
  function enviar(e: FormEvent) { e.preventDefault(); rodar.mutate() }
  const p = previa.data
  return (
    <Dialog open={!!pedido} onOpenChange={(o) => { if (!o) aoFechar() }} title={pedido ? `${pedido.tipo === 'fechar' ? 'Fechar' : 'Reabrir'} ${nomeDoMes(pedido.mes)}?` : ''}>
      {pedido && (
        <form className="hv-dialog-body" onSubmit={enviar} noValidate>
          {pedido.tipo === 'fechar' && p && (
            <>
              <dl className="fin-confirma num">
                <dt>Recebido</dt><dd>{moeda(p.recebido)}</dd>
                <dt>Pago</dt><dd>{moeda(p.pago)}</dd>
                <dt>Resultado</dt><dd>{moeda(Math.round((p.recebido - p.pago) * 100) / 100)}</dd>
              </dl>
              {p.pendentes > 0 && <p className="hv-hint fin-aviso" role="status">{p.pendentes === 1 ? '1 lançamento do mês ficou sem baixa.' : `${p.pendentes} lançamentos do mês ficaram sem baixa.`} Eles continuam livres para receber depois.</p>}
              <p className="hv-hint">Depois de fechado, nada recebido ou pago neste mês muda. Só o ADM reabre.</p>
            </>
          )}
          {pedido.tipo === 'fechar' && previa.isLoading && <Carregando texto="Conferindo o mês…" />}
          {pedido.tipo === 'reabrir' && <Field label="Motivo" maxLength={200} value={motivo} placeholder="Ex.: corrigir o valor do aluguel" onChange={(e) => setMotivo(e.target.value)} />}
          {erro && <p className="hv-error" role="alert">{erro}</p>}
          <div className="catalogo-linha">
            <Button type="submit" loading={rodar.isPending} disabled={pedido.tipo === 'fechar' && !p}>{pedido.tipo === 'fechar' ? 'Fechar o mês' : 'Reabrir'}</Button>
            <Button variant="ghost" onClick={aoFechar}>Voltar</Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

/** Categorias do escritório: criar, renomear e arquivar. */
function Categorias({ cats, podeEditar }: { cats: CategoriaFin[]; podeEditar: boolean }) {
  const api = useApi()
  const toast = useToast()
  const invalidar = useInvalidar()
  const [nova, setNova] = useState<{ nome: string; sentido: SentidoFin; grupo: GrupoDre }>({ nome: '', sentido: 'saida', grupo: 'despesa' })
  const [erro, setErro] = useState<string | null>(null)
  const salvar = useMutation({
    mutationFn: (c: Parameters<typeof api.finCategoriaSalvar>[0]) => api.finCategoriaSalvar(c),
    onSuccess: (_d, c) => { toast(c.id ? 'Categoria atualizada.' : 'Categoria criada.'); setErro(null); if (!c.id) setNova({ ...nova, nome: '' }); invalidar() },
    onError: (e) => setErro((e as Error).message),
  })
  function criar(e: FormEvent) {
    e.preventDefault()
    const m = validarCategoria(nova.nome); setErro(m)
    if (!m) salvar.mutate({ nome: nova.nome, sentido: nova.sentido, grupo: nova.sentido === 'entrada' ? 'receita' : nova.grupo })
  }
  const grupos: [GrupoDre, CategoriaFin[]][] = (['receita', 'imposto', 'despesa'] as GrupoDre[]).map((g) => [g, cats.filter((c) => c.grupo === g)])
  return (
    <Panel title="Categorias" labelId="fin-categorias">
      <div className="hv-panel-body">
        {grupos.map(([g, cs]) => cs.length > 0 && (
          <div key={g} className="fin-cats">
            <h3>{GRUPO_ROTULO[g]}</h3>
            <ul className="fin-cats-lista">{cs.map((c) => (
              <li key={c.id} data-arquivada={c.ativo ? undefined : 'true'}>
                <span>{c.nome}</span>
                {podeEditar && <Button size="sm" variant="ghost" aria-label={`${c.ativo ? 'Arquivar' : 'Reativar'} ${c.nome}`} onClick={() => salvar.mutate({ id: c.id, nome: c.nome, ativo: !c.ativo })}>{c.ativo ? 'Arquivar' : 'Reativar'}</Button>}
              </li>
            ))}</ul>
          </div>
        ))}
        {podeEditar && (
          <form className="fin-cats-nova" onSubmit={criar} noValidate>
            <Field label="Nova categoria" maxLength={40} value={nova.nome} placeholder="Ex.: Perito assistente" onChange={(e) => setNova({ ...nova, nome: e.target.value })} />
            <div className="segmentos" role="group" aria-label="Tipo da categoria">
              <button type="button" aria-pressed={nova.sentido === 'entrada'} onClick={() => setNova({ ...nova, sentido: 'entrada', grupo: 'receita' })}>Receita</button>
              <button type="button" aria-pressed={nova.sentido === 'saida' && nova.grupo === 'despesa'} onClick={() => setNova({ ...nova, sentido: 'saida', grupo: 'despesa' })}>Despesa</button>
              <button type="button" aria-pressed={nova.sentido === 'saida' && nova.grupo === 'imposto'} onClick={() => setNova({ ...nova, sentido: 'saida', grupo: 'imposto' })}>Imposto</button>
            </div>
            <Button type="submit" variant="secondary" loading={salvar.isPending && !salvar.variables?.id}>Criar</Button>
          </form>
        )}
        {erro && <p className="hv-error" role="alert">{erro}</p>}
      </div>
    </Panel>
  )
}

/** DRE do mês ou do ano, fechamento e planilha do contador. */
export function FinanceiroContabil({ mes, hoje }: { mes: string; hoje: string }) {
  const api = useApi()
  const toast = useToast()
  const { perfil } = useSessao()
  const permissoes = usePermissoes()
  const podeEditar = permissoes.pode('financeiro', 'editar')
  const podeExportar = permissoes.pode('financeiro', 'exportar')
  const adm = perfil?.papel === 'master' || perfil?.code === true
  const [visao, setVisao] = useState<'mes' | 'ano'>('mes')
  const ano = mes.slice(0, 4)
  const de = `${ano}-01-01`, ate = `${ano}-12-31`
  const dre = useQuery({ queryKey: ['fin-dre', perfil?.escritorioId, ano], queryFn: () => api.finDre(de, ate), enabled: !!perfil })
  const fech = useQuery({ queryKey: ['fin-fechamentos', perfil?.escritorioId, ano], queryFn: () => api.finFechamentos(de, ate), enabled: !!perfil })
  const cats = useQuery({ queryKey: ['fin-categorias', perfil?.escritorioId], queryFn: () => api.finCategorias(), enabled: !!perfil })
  const [pedido, setPedido] = useState<{ tipo: 'fechar' | 'reabrir'; mes: string } | null>(null)
  const linhas = useMemo(() => dre.data ?? [], [dre.data])
  const atual = useMemo(() => montarDre(linhas, visao === 'mes' ? mes : null), [linhas, visao, mes])
  const meses = useMemo(() => resultadoPorMes(linhas), [linhas])
  const fechados = fech.data ?? []
  const fechado = fechados.find((f) => f.mes === mes)
  const exportar = useMutation({
    mutationFn: async () => {
      const [d, a] = visao === 'mes' ? [`${mes}-01`, new Date(Date.UTC(Number(ano), Number(mes.slice(5, 7)), 0)).toISOString().slice(0, 10)] : [de, ate]
      const itens = await api.finExportar(d, a)
      const blob = new Blob([csvContador(itens)], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const el = document.createElement('a'); el.href = url; el.download = nomeArquivoContador(d, a, perfil?.escritorioNome ?? 'escritorio'); document.body.appendChild(el); el.click(); el.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      return itens.length
    },
    onSuccess: (n) => toast(n === 0 ? 'Planilha baixada, sem movimento no período.' : `Planilha baixada com ${n} ${n === 1 ? 'lançamento' : 'lançamentos'}.`),
    onError: (e) => toast((e as Error).message, 'danger'),
  })

  if (dre.isError) return <Panel><ErrorState onRetry={() => dre.refetch()} /></Panel>
  if (dre.isLoading) return <Carregando texto="Montando o DRE…" />
  const rotulo = visao === 'mes' ? nomeDoMes(mes) : `Ano de ${ano}`
  const vazio = atual.receitaBruta === 0 && atual.totalImpostos === 0 && atual.totalDespesas === 0
  return (
    <>
      <Panel title={`DRE · ${rotulo}`} labelId="fin-dre" action={
        <div className="segmentos" role="group" aria-label="Período do DRE">
          <button type="button" aria-pressed={visao === 'mes'} onClick={() => setVisao('mes')}>Mês</button>
          <button type="button" aria-pressed={visao === 'ano'} onClick={() => setVisao('ano')}>Ano</button>
        </div>
      }>
        <div className="hv-panel-body">
          {vazio ? <Empty title="Nada recebido ou pago neste período." /> : <TabelaDre dre={atual} rotulo={`DRE de ${rotulo}`} />}
          {visao === 'ano' && meses.length > 0 && (
            <ul className="dre-meses" aria-label="Resultado por mês">{meses.map((m) => (
              <li key={m.mes} data-tom={m.resultado < 0 ? 'risco' : undefined}>
                <span>{nomeCurto(m.mes)}{mesFechado(fechados, m.mes) ? ' · fechado' : ''}</span><strong className="num">{moeda(m.resultado)}</strong>
              </li>
            ))}</ul>
          )}
          <p className="hv-hint fin-dre-nota">Regime de caixa: conta o que foi recebido e pago, pela data da baixa.</p>
        </div>
      </Panel>

      <Panel title="Fechamento e contador" labelId="fin-fechamento">
        <div className="hv-panel-body fin-fechamento">
          {fechado
            ? <p className="fin-cadeado" role="status"><strong>{nomeDoMes(mes)} está fechado.</strong> <span className="num">Por {fechado.fechadoPor} em {dataTela(fechado.fechadoEm.slice(0, 10))}.</span></p>
            : <p>{mesPodeFechar(mes, hoje) ? `${nomeDoMes(mes)} está aberto.` : 'O mês só fecha depois que termina.'}</p>}
          <div className="catalogo-linha">
            {!fechado && podeEditar && mesPodeFechar(mes, hoje) && <Button onClick={() => setPedido({ tipo: 'fechar', mes })}>Fechar o mês</Button>}
            {fechado && adm && <Button variant="secondary" onClick={() => setPedido({ tipo: 'reabrir', mes })}>Reabrir</Button>}
            {podeExportar && <Button variant="secondary" loading={exportar.isPending} onClick={() => exportar.mutate()}>Planilha do contador ({visao === 'mes' ? 'mês' : 'ano'})</Button>}
          </div>
          {podeExportar && <p className="hv-hint">CSV que abre no Excel, com CPF/CNPJ do cliente e o número da nota. O download fica registrado.</p>}
        </div>
      </Panel>

      {cats.data && <Categorias cats={cats.data} podeEditar={podeEditar} />}
      <DialogoMes pedido={pedido} aoFechar={() => setPedido(null)} />
    </>
  )
}
