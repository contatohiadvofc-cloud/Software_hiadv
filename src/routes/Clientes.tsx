import { Carregando } from '../design/components/Carregando'
import { useEffect, useMemo, useState } from 'react'
import './trabalho.css'
import { usePodeTela } from '../lib/podeTela'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { Panel } from '../design/components/Panel'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { codigoDoCliente, dadosParaComparar, inicialDoNome, nomeLimpo, ordenarClientes, telefoneTela, type OrdemClientes } from '../data/clientes'
import { Button } from '../design/components/Button'
import { useToast } from '../design/components/Toast'
import { ImportarClientesDialog, NovoClienteDialog } from './Cadastro'
import { AlternarVisao, type Visao } from '../design/components/Padrao'

const desdeFmt = new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric', timeZone: 'America/Sao_Paulo' })
const desdeTela = (iso: string) => desdeFmt.format(new Date(iso)).replace('.', '')
const celular = () => typeof window !== 'undefined' && window.matchMedia?.('(max-width: 720px)').matches

function Duplicados() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const q = useQuery({ queryKey: ['duplicados', perfil?.escritorioId], queryFn: () => api.duplicados(), enabled: !!perfil })
  const ignorar = useMutation({
    mutationFn: ({ a, b }: { a: string; b: string }) => api.ignorarDuplicado(a, b),
    onSuccess: () => { toast('Marcado como pessoas diferentes.'); qc.invalidateQueries({ queryKey: ['duplicados'] }) },
    onError: (e) => toast((e as Error).message),
  })
  const pares = q.data ?? []
  if (!q.isSuccess || pares.length === 0) return null
  return (
    <details className="hv-panel dup-painel" open={!celular()} role="region" aria-label="Possíveis duplicados">
      <summary className="hv-panel-head dup-resumo">Possíveis duplicados ({pares.length})</summary>
      <p className="hv-panel-body muted">Confira se são a mesma pessoa. Nada é juntado sozinho: se forem a mesma, mantenha um cadastro e passe os casos para ele.</p>
      <ul className="seu-dia-lista">
        {pares.map((p) => (
          <li key={`${p.a.id}-${p.b.id}`} className="hv-row atencao-item dup-par">
            <span className="tipo">{p.motivos.join(' · ')}</span>
            <span className="dup-linha">
              {[p.a, p.b].map((x) => (
                <Link key={x.id} to="/clientes/$id" params={{ id: x.id }} className="dup-item">
                  <b>{nomeLimpo(x.nome)}</b>
                  <small>{dadosParaComparar(x, desdeTela).join(' · ')}</small>
                </Link>
              ))}
            </span>
            <span className="atencao-acao"><Button size="sm" variant="ghost" disabled={ignorar.isPending} onClick={() => ignorar.mutate({ a: p.a.id, b: p.b.id })}>São pessoas diferentes</Button></span>
          </li>
        ))}
      </ul>
    </details>
  )
}

export function Clientes() {
  const api = useApi()
  const { perfil } = useSessao()
  const [texto, setTexto] = useState('')
  const [termo, setTermo] = useState('')
  const [visao, setVisao] = useState<Visao>('lista')
  const [ordem, setOrdem] = useState<OrdemClientes>('nome')
  const pode = usePodeTela()
  const [dialogo, setDialogo] = useState<'novo' | 'importar' | null>(null)
  const nav = useNavigate()
  useEffect(() => { const t = setTimeout(() => setTermo(texto.trim()), 250); return () => clearTimeout(t) }, [texto])
  const gestor = perfil?.papel === 'master' || !!perfil?.code
  const q = useQuery({ queryKey: ['clientes', perfil?.escritorioId, termo.length >= 2 ? termo : ''], queryFn: () => api.clientes(termo), enabled: !!perfil })
  const lista = useMemo(() => ordenarClientes(q.data ?? [], ordem), [q.data, ordem])
  const buscando = termo.length >= 2

  return (
    <div className="pagina">
      <div className="pagina-cabeca">
        <div><h1>Clientes</h1>{q.isSuccess && <p className="muted">{q.data.length === 100 ? 'Mostrando os 100 primeiros' : buscando ? `${q.data.length} ${q.data.length === 1 ? 'encontrado' : 'encontrados'}` : `${q.data.length} ${q.data.length === 1 ? 'cliente' : 'clientes'}`}</p>}</div>
        <div className="pagina-acoes">
          {gestor && <Button variant="secondary" onClick={() => setDialogo('importar')}>Importar planilha</Button>}
          {pode('clientes', 'criar') && <Button onClick={() => setDialogo('novo')}>Novo cliente</Button>}
        </div>
      </div>
      <NovoClienteDialog aberto={dialogo === 'novo'} aoFechar={() => setDialogo(null)} aoCriar={(id) => { setDialogo(null); nav({ to: '/clientes/$id', params: { id } }) }} />
      {gestor && <ImportarClientesDialog aberto={dialogo === 'importar'} aoFechar={() => setDialogo(null)} />}
      {gestor && !buscando && <Duplicados />}

      <Panel>
        <div className="hv-barra clientes-barra">
          <label htmlFor="cli-busca" className="sr-only">Buscar cliente por nome, código da pasta, CPF ou telefone</label>
          <input id="cli-busca" className="hv-input" type="search" placeholder="Nome, código, CPF ou telefone" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <label htmlFor="cli-ordem" className="sr-only">Ordenar</label>
          <select id="cli-ordem" className="hv-input clientes-ordem" value={ordem} onChange={(e) => setOrdem(e.target.value as OrdemClientes)}>
            <option value="nome">Nome (A-Z)</option><option value="recentes">Mais recentes</option><option value="antigos">Mais antigos</option>
          </select>
          <AlternarVisao valor={visao} aoMudar={setVisao} />
        </div>
        {q.isLoading && <Carregando painel texto="Carregando…" />}
        {q.isError && <ErrorState onRetry={() => q.refetch()} />}
        {q.isSuccess && q.data.length === 0 && <Empty title={buscando ? 'Nenhum cliente encontrado.' : 'Nenhum cliente cadastrado ainda.'}>{buscando ? 'Confira a grafia, ou busque pelo código da pasta, CPF ou telefone (só os números já bastam).' : 'Os clientes entram aqui ao converter um atendimento em contrato, ou pelo cadastro manual.'}</Empty>}
        {q.isSuccess && q.data.length > 0 && visao === 'cartoes' && (
          <ul className="hv-cartoes">
            {lista.map((c) => (
              <li key={c.id}>
                <Link to="/clientes/$id" params={{ id: c.id }} className="hv-cartao">
                  <span className="cliente-inicial" aria-hidden="true">{inicialDoNome(c.nome)}</span>
                  <span className="fin-titulo">{nomeLimpo(c.nome)}</span>
                  {codigoDoCliente(c) && <span className="fin-sub">Pasta {codigoDoCliente(c)}</span>}
                  <span className="fin-sub">{c.telefone ? telefoneTela(c.telefone) : 'Sem telefone'}</span>
                  {c.desde && <span className="fin-sub">Desde {desdeTela(c.desde)}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {q.isSuccess && q.data.length > 0 && visao === 'lista' && (
          <ul className="seu-dia-lista">
            {lista.map((c) => {
              const nome = nomeLimpo(c.nome), codigo = codigoDoCliente(c)
              const selos = [c.casos ? `${c.casos} ${c.casos === 1 ? 'caso' : 'casos'}` : null, c.processos ? `${c.processos} ${c.processos === 1 ? 'processo' : 'processos'}` : null].filter(Boolean)
              return (
              <li key={c.id}>
                <Link to="/clientes/$id" params={{ id: c.id }} className="hv-row cliente-linha">
                  <span className="cliente-inicial" aria-hidden="true">{inicialDoNome(c.nome)}</span>
                  <span className="texto"><span className="titulo">{nome}</span><span className="sub">{[codigo && `Pasta ${codigo}`, c.telefone ? telefoneTela(c.telefone) : 'Sem telefone', ...selos].filter(Boolean).join(' · ')}</span></span>
                  <span className="quem">{c.desde ? `Desde ${desdeTela(c.desde)}` : ''}</span>
                </Link>
              </li>
              )
            })}
          </ul>
        )}
      </Panel>
    </div>
  )
}
