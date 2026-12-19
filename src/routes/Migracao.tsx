import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import './migracao.css'
import { useApi, useSessao } from '../lib/contexto'
import { separarLinhas } from '../data/cadastro'
import {
  CAMPOS, TITULO_MIGRACAO, adivinharMapa, csvComProblemas, modeloCsv, montarItens, prepararItens,
  type LoteMigracao, type ResultadoMigracao, type TipoMigracao,
} from '../data/migracao'
import { lerXlsx } from '../lib/xlsx'
import { Button } from '../design/components/Button'
import { Dialog } from '../design/components/Dialog'
import { useToast } from '../design/components/Toast'

const LIMITE = 1000

function baixar(nome: string, conteudo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** CSV do Excel brasileiro costuma vir em Windows-1252: tenta UTF-8 e, se não for, lê como 1252 (acentos certos). */
export function decodificarTexto(bytes: ArrayBuffer): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { return new TextDecoder('windows-1252').decode(bytes) }
}

const plural = (n: number, tipo: TipoMigracao) => `${n} ${n === 1 ? TITULO_MIGRACAO[tipo].um : TITULO_MIGRACAO[tipo].varios}`

/**
 * Lê a planilha (arquivo .xlsx/.csv ou células coladas), deixa escolher o que é cada coluna,
 * confere no servidor sem gravar e só então importa. Usado em Clientes e na Migração.
 */
export function ImportadorPlanilha({ tipo, aoGravar }: { tipo: TipoMigracao; aoGravar?: (r: ResultadoMigracao) => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const eid = perfil?.escritorioId
  const precisaEquipe = tipo !== 'clientes'
  const equipe = useQuery({ queryKey: ['equipe', eid], queryFn: () => api.equipe(), enabled: !!perfil && precisaEquipe, staleTime: 10 * 60_000 })
  const [tabela, setTabela] = useState<string[][] | null>(null)
  const [mapa, setMapa] = useState<(string | null)[]>([])
  const [comCabecalho, setComCabecalho] = useState(true)
  const [texto, setTexto] = useState('')
  const [arquivo, setArquivo] = useState<string | null>(null)
  const [sim, setSim] = useState<ResultadoMigracao | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const id = `mig-${tipo}`

  function usar(t: string[][]) {
    setSim(null); setErro(null)
    if (!t.length) { setTabela(null); setMapa([]); return }
    const g = adivinharMapa(t[0], tipo)
    setTabela(t); setMapa(g.mapa); setComCabecalho(g.comCabecalho)
  }
  async function lerArquivo(f: File | undefined) {
    if (!f) return
    if (f.size > 5_000_000) return setErro('Arquivo grande demais (até 5 MB).')
    try {
      const bytes = await f.arrayBuffer()
      if (/\.xlsx$/i.test(f.name)) usar(await lerXlsx(bytes))
      else if (/\.xls$/i.test(f.name)) return setErro('Esse é o formato antigo do Excel (.xls). Salve como .xlsx ou CSV e escolha de novo.')
      else usar(separarLinhas(decodificarTexto(bytes)))
      setArquivo(f.name); setTexto('')
    } catch (e) { setErro((e as Error).message || 'Não consegui ler o arquivo.') }
  }

  const campos = CAMPOS[tipo]
  const usados = new Set(mapa.filter(Boolean) as string[])
  const faltam = campos.filter((c) => c.obrigatorio && !usados.has(c.chave)).map((c) => c.nome)
  const semCliente = tipo !== 'clientes' && !['cpf', 'codigo', 'nome', ...(tipo === 'prazos' ? ['processo'] : [])].some((k) => usados.has(k))
  const itens = tabela ? montarItens(tabela, mapa, comCabecalho) : []
  const muitas = itens.length > LIMITE
  const pronto = !!tabela && itens.length > 0 && !faltam.length && !semCliente && !muitas && (!precisaEquipe || !equipe.isLoading)

  const preparar = () => prepararItens(tipo, itens, equipe.data ?? [])
  const conferir = useMutation({ mutationFn: () => api.migracaoImportar(tipo, preparar(), true), onSuccess: setSim, onError: (e) => setErro((e as Error).message) })
  const gravar = useMutation({
    mutationFn: () => api.migracaoImportar(tipo, preparar(), false),
    onSuccess: (r) => {
      toast(`${plural(r.novos, tipo)} ${r.novos === 1 ? 'importado' : 'importados'}.`)
      for (const k of ['clientes', 'duplicados', 'quadro', 'casos', 'tarefas', 'itensDoDia', 'migracao-lotes']) qc.invalidateQueries({ queryKey: [k] })
      setSim(null); setTabela(null); setMapa([]); setTexto(''); setArquivo(null)
      aoGravar?.(r)
    },
    onError: (e) => setErro((e as Error).message),
  })
  const mudarMapa = (col: number, v: string) => { setSim(null); setMapa(mapa.map((m, i) => (i === col ? (v || null) : m === v && v ? null : m))) }
  const previa = tabela ? (comCabecalho ? tabela.slice(1, 6) : tabela.slice(0, 5)) : []
  const colunas = tabela ? Math.max(...tabela.slice(0, 50).map((l) => l.length)) : 0

  return (
    <div className="mig-importador">
      <div className="mig-entrada">
        <div className="hv-field">
          <label htmlFor={`${id}-arquivo`}>Arquivo do Excel ou CSV</label>
          <input id={`${id}-arquivo`} className="hv-input" type="file" accept=".xlsx,.xls,.csv,.txt,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => { void lerArquivo(e.target.files?.[0]); e.target.value = '' }} />
        </div>
        <div className="hv-field">
          <label htmlFor={`${id}-texto`}>Ou cole as células aqui</label>
          <textarea id={`${id}-texto`} className="hv-input textarea" rows={3} value={texto} onChange={(e) => { setTexto(e.target.value); setArquivo(null); usar(e.target.value.trim() ? separarLinhas(e.target.value) : []) }} />
        </div>
        <Button variant="ghost" size="sm" onClick={() => baixar(`modelo-${tipo}.csv`, modeloCsv(tipo))}>Baixar modelo</Button>
      </div>

      {tabela && (
        <>
          <p className="hv-hint" role="status">
            {arquivo ? `${arquivo}: ` : ''}{itens.length} {itens.length === 1 ? 'linha encontrada' : 'linhas encontradas'}.
            {muitas && ` Importe em partes de até ${LIMITE.toLocaleString('pt-BR')}.`}
          </p>
          <label className="mig-cab"><input type="checkbox" checked={comCabecalho} onChange={(e) => { setComCabecalho(e.target.checked); setSim(null) }} /> A primeira linha é o cabeçalho</label>
          <div className="mig-previa" role="region" aria-label="Prévia da planilha" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  {Array.from({ length: colunas }, (_, i) => (
                    <th key={i} scope="col">
                      <select className="hv-input mig-coluna" aria-label={`Coluna ${i + 1}${comCabecalho && tabela[0][i] ? ` (${tabela[0][i]})` : ''}`} value={mapa[i] ?? ''} onChange={(e) => mudarMapa(i, e.target.value)}>
                        <option value="">Ignorar</option>
                        {campos.map((c) => <option key={c.chave} value={c.chave}>{c.nome}</option>)}
                      </select>
                      {comCabecalho && <span className="mig-titulo">{tabela[0][i] || `Coluna ${i + 1}`}</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previa.map((l, r) => <tr key={r}>{Array.from({ length: colunas }, (_, i) => <td key={i} className={mapa[i] ? '' : 'mig-ignorada'}>{l[i] ?? ''}</td>)}</tr>)}
              </tbody>
            </table>
          </div>
          {faltam.length > 0 && <p className="hv-hint mig-falta">Escolha a coluna de: {faltam.join(', ')}.</p>}
          {semCliente && <p className="hv-hint mig-falta">Escolha a coluna que diz quem é o cliente (CPF, código da pasta ou nome{tipo === 'prazos' ? ') ou o número do processo.' : ').'}</p>}
        </>
      )}

      {sim && (
        <div className="imp-resumo" role="status">
          <p><strong className="num">{sim.novos}</strong> {sim.novos === 1 ? 'novo' : 'novos'} · <strong className="num">{sim.existentes}</strong> já {sim.existentes === 1 ? 'cadastrado' : 'cadastrados'} · <strong className="num">{sim.erros}</strong> com problema</p>
          {sim.erros > 0 && (
            <ul className="imp-erros">
              {sim.linhas.filter((l) => l.resultado === 'erro').slice(0, 30).map((l) => <li key={l.linha}>Linha {l.linha}{l.nome ? ` (${l.nome})` : ''}: {l.motivo}</li>)}
            </ul>
          )}
          {sim.linhas.some((l) => l.resultado === 'novo' && l.motivo) && (
            <ul className="imp-avisos">
              {sim.linhas.filter((l) => l.resultado === 'novo' && l.motivo).slice(0, 10).map((l) => <li key={l.linha}>Linha {l.linha}{l.nome ? ` (${l.nome})` : ''}: {l.motivo}</li>)}
            </ul>
          )}
          {sim.erros > 0 && (
            <p className="hv-hint">
              As linhas com problema ficam de fora.{' '}
              <button type="button" className="mig-link" onClick={() => baixar(`${tipo}-com-problema.csv`, csvComProblemas(tabela ?? [], comCabecalho, sim.linhas))}>Baixar linhas com problema</button>
            </p>
          )}
        </div>
      )}
      {erro && <p className="hv-error" role="alert">{erro}</p>}

      <div className="catalogo-linha">
        {!sim ? (
          <Button disabled={!pronto || conferir.isPending} onClick={() => { setErro(null); conferir.mutate() }}>
            {conferir.isPending ? 'Conferindo…' : 'Conferir antes de importar'}
          </Button>
        ) : (
          <Button disabled={sim.novos === 0 || gravar.isPending} onClick={() => gravar.mutate()}>
            {gravar.isPending ? 'Importando…' : `Importar ${plural(sim.novos, tipo)}`}
          </Button>
        )}
      </div>
    </div>
  )
}

const PASSOS: { tipo: TipoMigracao; titulo: string; dica: string }[] = [
  { tipo: 'clientes', titulo: '1. Clientes', dica: 'Nome, CPF, telefone, e-mail e código da pasta. CPF já cadastrado não duplica.' },
  { tipo: 'casos', titulo: '2. Casos', dica: 'Cada caso pelo CPF, código ou nome do cliente, com área, benefício, número do processo e responsável.' },
  { tipo: 'prazos', titulo: '3. Prazos', dica: 'Viram tarefas com prazo fatal (e o interno, se houver), ligadas ao processo ou ao caso.' },
]

const TIPO_LOTE: Record<TipoMigracao, string> = { clientes: 'Clientes', casos: 'Casos', prazos: 'Prazos' }
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

/** Configurações › Migração de dados (só o gestor): clientes, casos e prazos do sistema anterior, nessa ordem. */
export function Migracao() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const [passo, setPasso] = useState<TipoMigracao>('clientes')
  const [desfazer, setDesfazer] = useState<LoteMigracao | null>(null)
  const lotes = useQuery({ queryKey: ['migracao-lotes', perfil?.escritorioId], queryFn: () => api.migracaoLotes(), enabled: !!perfil })
  const desfazerM = useMutation({
    mutationFn: (id: string) => api.migracaoDesfazer(id),
    onSuccess: () => {
      toast('Importação desfeita. O que ela criou foi arquivado.')
      for (const k of ['clientes', 'quadro', 'casos', 'tarefas', 'itensDoDia', 'migracao-lotes']) qc.invalidateQueries({ queryKey: [k] })
      setDesfazer(null)
    },
  })
  const atual = PASSOS.find((p) => p.tipo === passo)!
  const semServidor = lotes.data === null

  return (
    <div className="hv-panel-body mig">
      <div className="etapas-abas biblioteca-abas" role="tablist" aria-label="Passos da migração">
        {PASSOS.map((p) => <button key={p.tipo} type="button" role="tab" className="etapa-aba" aria-selected={passo === p.tipo} onClick={() => setPasso(p.tipo)}>{p.titulo}</button>)}
      </div>
      <p className="muted">{atual.dica}</p>
      {semServidor && passo !== 'clientes'
        ? <p className="hv-hint">A importação de casos e prazos ainda não foi ativada no servidor deste escritório.</p>
        : <ImportadorPlanilha key={passo} tipo={passo} aoGravar={() => { if (passo === 'clientes') setPasso('casos'); else if (passo === 'casos') setPasso('prazos') }} />}

      {!!lotes.data?.length && (
        <section className="mig-lotes" aria-labelledby="mig-lotes-t">
          <h3 id="mig-lotes-t">Importações feitas</h3>
          <ul>
            {lotes.data.map((l) => (
              <li key={l.id} className="mig-lote">
                <span><strong>{TIPO_LOTE[l.tipo]}</strong> · <span className="num">{l.criados}</span> · <span className="num">{quando(l.criadoEm)}</span>{l.desfeitoEm ? ' · desfeita' : ''}</span>
                {l.podeDesfazer && <Button size="sm" variant="ghost" onClick={() => { desfazerM.reset(); setDesfazer(l) }}>Desfazer</Button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <Dialog open={!!desfazer} onOpenChange={(o) => { if (!o) setDesfazer(null) }} title="Desfazer esta importação?">
        {desfazer && (
          <div className="hv-dialog-body">
            <p>{TIPO_LOTE[desfazer.tipo]}: {desfazer.criados} {desfazer.criados === 1 ? 'item criado' : 'itens criados'} em {quando(desfazer.criadoEm)} vão para o arquivo. Só o que esta importação criou é tocado, e fica registrado na auditoria.</p>
            {desfazerM.error && <p className="hv-error" role="alert">{(desfazerM.error as Error).message}</p>}
            <div className="catalogo-linha">
              <Button variant="danger" loading={desfazerM.isPending} onClick={() => desfazerM.mutate(desfazer.id)}>Desfazer importação</Button>
              <Button variant="ghost" onClick={() => setDesfazer(null)}>Cancelar</Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  )
}
