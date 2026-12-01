import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { useRecursos } from '../data/consultas'
import { FRASE_ABERTURA, FRASE_FINAL, LIMITES, ROTEIRO_PADRAO, resumoChatbot, simularRoteiro, validarRoteiro, type Passo, type Roteiro } from '../data/chatbot'
import { Button } from '../design/components/Button'
import { Carregando } from '../design/components/Carregando'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { useToast } from '../design/components/Toast'
import './chatbot.css'

const CAMPOS: { id: Passo['campo']; nome: string }[] = [
  { id: 'nenhum', nome: 'Não guardar' }, { id: 'nome', nome: 'Nome' }, { id: 'area', nome: 'Assunto' }, { id: 'assunto', nome: 'Relato' },
]
const TIPOS: { id: Passo['tipo']; nome: string }[] = [{ id: 'texto', nome: 'Resposta livre' }, { id: 'opcoes', nome: 'Opções' }, { id: 'fim', nome: 'Final (passa à equipe)' }]

function novoId(r: Roteiro): string {
  for (let i = r.passos.length + 1; ; i++) if (!r.passos.some((p) => p.id === `p${i}`)) return `p${i}`
}

function EditorPasso({ p, r, mudar, remover }: { p: Passo; r: Roteiro; mudar: (n: Passo) => void; remover: () => void }) {
  const outros = r.passos.filter((x) => x.id !== p.id)
  const destino = (valor: string | undefined, aoMudar: (v: string) => void, rotulo: string) => (
    <select className="hv-input" aria-label={rotulo} value={valor ?? ''} onChange={(e) => aoMudar(e.target.value)}>
      <option value="">Escolha</option>
      {outros.map((x) => <option key={x.id} value={x.id}>{x.id}: {x.pergunta.slice(0, 40)}</option>)}
    </select>
  )
  return (
    <li className="cb-passo">
      <div className="cb-passo-topo">
        <b>{p.id}{r.inicio === p.id ? ' · primeira' : ''}</b>
        <Button size="sm" variant="ghost" onClick={remover} disabled={r.passos.length <= 1} aria-label={`Remover ${p.id}`}>Remover</Button>
      </div>
      <label className="hv-field">
        <span>Pergunta</span>
        <textarea className="hv-input" rows={2} maxLength={LIMITES.pergunta} value={p.pergunta} onChange={(e) => mudar({ ...p, pergunta: e.target.value })} />
      </label>
      <div className="cb-linha">
        <label className="hv-field"><span>Tipo</span>
          <select className="hv-input" value={p.tipo} onChange={(e) => {
            const tipo = e.target.value as Passo['tipo']
            mudar({ ...p, tipo, opcoes: tipo === 'opcoes' ? (p.opcoes?.length ? p.opcoes : [{ rotulo: 'Sim', proximo: '' }, { rotulo: 'Não', proximo: '' }]) : undefined, proximo: tipo === 'texto' ? p.proximo : undefined })
          }}>{TIPOS.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select>
        </label>
        {p.tipo !== 'fim' && <label className="hv-field"><span>Guardar a resposta em</span>
          <select className="hv-input" value={p.campo} onChange={(e) => mudar({ ...p, campo: e.target.value as Passo['campo'] })}>{CAMPOS.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
        </label>}
      </div>
      {p.tipo === 'texto' && <div className="hv-field"><span>Depois vai para</span>{destino(p.proximo, (v) => mudar({ ...p, proximo: v }), `Próxima de ${p.id}`)}</div>}
      {p.tipo === 'opcoes' && (
        <ol className="cb-opcoes">
          {(p.opcoes ?? []).map((o, k) => (
            <li key={k} className="cb-linha">
              <input className="hv-input" aria-label={`Opção ${k + 1} de ${p.id}`} maxLength={LIMITES.rotulo} value={o.rotulo}
                onChange={(e) => mudar({ ...p, opcoes: p.opcoes!.map((x, j) => (j === k ? { ...x, rotulo: e.target.value } : x)) })} />
              {destino(o.proximo, (v) => mudar({ ...p, opcoes: p.opcoes!.map((x, j) => (j === k ? { ...x, proximo: v } : x)) }), `Destino da opção ${k + 1} de ${p.id}`)}
              <Button size="sm" variant="ghost" disabled={(p.opcoes?.length ?? 0) <= 2} onClick={() => mudar({ ...p, opcoes: p.opcoes!.filter((_, j) => j !== k) })} aria-label={`Tirar opção ${k + 1} de ${p.id}`}>Tirar</Button>
            </li>
          ))}
          {(p.opcoes?.length ?? 0) < LIMITES.opcoes && <li><Button size="sm" variant="secondary" onClick={() => mudar({ ...p, opcoes: [...(p.opcoes ?? []), { rotulo: '', proximo: '' }] })}>Incluir opção</Button></li>}
        </ol>
      )}
    </li>
  )
}

function Simulador({ r }: { r: Roteiro }) {
  const [entradas, setEntradas] = useState<string[]>([])
  const [texto, setTexto] = useState('')
  const valido = validarRoteiro(r).length === 0
  const s = valido ? simularRoteiro(r, entradas) : null
  useEffect(() => { setEntradas([]) }, [r])
  if (!s) return <p className="muted">Corrija o roteiro para testar.</p>
  const enviar = (e: FormEvent) => { e.preventDefault(); if (!texto.trim()) return; setEntradas([...entradas, texto]); setTexto('') }
  return (
    <div className="cb-simulador">
      <ol className="cb-falas" aria-label="Conversa de teste" aria-live="polite">
        {s.falas.map((f, i) => <li key={i} data-quem={f.quem}>{f.texto}</li>)}
      </ol>
      {s.terminou
        ? <><p className="cb-resumo"><b>Resumo para o responsável</b><br />{resumoChatbot(s)}</p><Button size="sm" variant="secondary" onClick={() => setEntradas([])}>Testar de novo</Button></>
        : <form className="cb-linha" onSubmit={enviar}>
            <input className="hv-input" aria-label="Sua resposta de teste" value={texto} maxLength={1000} onChange={(e) => setTexto(e.target.value)} />
            <Button type="submit" size="sm">Responder</Button>
          </form>}
      <p className="hv-hint">Teste: nada é enviado a ninguém.</p>
    </div>
  )
}

export function ChatbotRoteiro() {
  const api = useApi()
  const { perfil } = useSessao()
  const qc = useQueryClient()
  const toast = useToast()
  const { pode, carregado } = useRecursos()
  const q = useQuery({ queryKey: ['chatbot', perfil?.escritorioId], queryFn: () => api.chatbotRoteiro(), enabled: !!perfil && pode('chatbot') })
  const [r, setR] = useState<Roteiro | null>(null)
  useEffect(() => { if (q.isSuccess) setR(structuredClone(q.data ?? ROTEIRO_PADRAO)) }, [q.isSuccess, q.data])
  const ativo = !!q.data?.ativo
  const ativar = useMutation({
    mutationFn: (v: boolean) => api.chatbotAtivar(v),
    onSuccess: (_d, v) => { toast(v ? 'Chatbot ligado no WhatsApp.' : 'Chatbot desligado.'); qc.invalidateQueries({ queryKey: ['chatbot'] }) },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  const salvar = useMutation({
    mutationFn: () => api.salvarChatbot(r!),
    onSuccess: () => { toast('Roteiro salvo.'); qc.invalidateQueries({ queryKey: ['chatbot'] }) },
    onError: (e) => toast((e as Error).message, 'danger'),
  })
  if (!carregado) return <Carregando painel texto="Carregando…" />
  if (!pode('chatbot')) return <Empty title="O chatbot de primeiro atendimento faz parte do plano Sênior." />
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />
  if (!r) return <Carregando painel texto="Carregando…" />
  const erros = validarRoteiro(r)
  const mudarPasso = (i: number, n: Passo) => {
    const antigo = r.passos[i].id
    setR({ ...r, passos: r.passos.map((x, j) => (j === i ? n : x)), inicio: r.inicio === antigo ? n.id : r.inicio })
  }
  const removerPasso = (i: number) => {
    const id = r.passos[i].id
    const passos = r.passos.filter((_, j) => j !== i)
    setR({ ...r, passos, inicio: r.inicio === id ? passos[0].id : r.inicio })
  }
  return (
    <div className="hv-panel-body cb">
      <p className="cb-fixa"><b>Sempre no início:</b> {FRASE_ABERTURA}</p>
      <label className="hv-field cb-inicio"><span>Primeira pergunta</span>
        <select className="hv-input" value={r.inicio} onChange={(e) => setR({ ...r, inicio: e.target.value })}>{r.passos.map((p) => <option key={p.id} value={p.id}>{p.id}</option>)}</select>
      </label>
      <ol className="cb-passos">{r.passos.map((p, i) => <EditorPasso key={i} p={p} r={r} mudar={(n) => mudarPasso(i, n)} remover={() => removerPasso(i)} />)}</ol>
      <div className="cb-linha">
        <Button variant="secondary" size="sm" disabled={r.passos.length >= LIMITES.passos} onClick={() => setR({ ...r, passos: [...r.passos, { id: novoId(r), pergunta: '', tipo: 'texto', campo: 'nenhum', proximo: '' }] })}>Incluir pergunta</Button>
        <Button variant="ghost" size="sm" onClick={() => setR(structuredClone(ROTEIRO_PADRAO))}>Voltar ao modelo</Button>
      </div>
      <p className="cb-fixa"><b>Sempre no final:</b> {FRASE_FINAL}</p>
      {erros.length > 0 && <ul className="hv-error cb-erros" role="alert">{erros.slice(0, 6).map((e) => <li key={e}>{e}</li>)}</ul>}
      <div className="cb-linha"><Button disabled={erros.length > 0} loading={salvar.isPending} onClick={() => salvar.mutate()}>Salvar roteiro</Button></div>
      <h3>Testar o roteiro</h3>
      <Simulador r={r} />
      <h3>No WhatsApp do escritório</h3>
      <p className="muted">{ativo
        ? 'Ligado: cada contato novo recebe as perguntas do roteiro salvo. No fim, o caso vai para o responsável com o resumo.'
        : 'Desligado: os contatos chegam em Atendimentos e a equipe responde.'}</p>
      <div className="cb-linha">
        <Button variant={ativo ? 'secondary' : 'primary'} disabled={!q.data} loading={ativar.isPending} onClick={() => ativar.mutate(!ativo)}>{ativo ? 'Desligar no WhatsApp' : 'Ligar no WhatsApp'}</Button>
        {!q.data && <span className="hv-hint">Salve o roteiro antes de ligar.</span>}
      </div>
    </div>
  )
}
