import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { useRecursos } from '../data/consultas'
import { DIAS_SEMANA, rotuloMotivo, resumoHorario, validarDistribuicao, type Distribuicao, type Horario, type PessoaDistribuicao } from '../data/distribuicao'
import { Button } from '../design/components/Button'
import { Carregando } from '../design/components/Carregando'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { useToast } from '../design/components/Toast'
import './acessos.css'

const iniciais = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]!.toUpperCase()).join('')

function EditorHorario({ id, h, aoMudar, rotulo }: { id: string; h: Horario; aoMudar: (h: Horario) => void; rotulo: string }) {
  return (
    <div className="dist-horario">
      <div className="ac-dias" role="group" aria-label={`Dias: ${rotulo}`}>
        {DIAS_SEMANA.map((d) => (
          <label key={d.dia} className="ac-dia" data-marcado={h.dias.includes(d.dia) || undefined}>
            <input type="checkbox" aria-label={`${d.nome}: ${rotulo}`} checked={h.dias.includes(d.dia)}
              onChange={(e) => aoMudar({ ...h, dias: e.target.checked ? [...h.dias, d.dia].sort((a, b) => a - b) : h.dias.filter((x) => x !== d.dia) })} />
            <span>{d.curto}</span>
          </label>
        ))}
      </div>
      <div className="ac-horas">
        <label className="ac-campo" htmlFor={`${id}-ini`}><span>Das</span>
          <input id={`${id}-ini`} className="hv-input num" type="time" step={300} aria-label={`Começa: ${rotulo}`} value={h.inicio} onChange={(e) => aoMudar({ ...h, inicio: e.target.value })} /></label>
        <label className="ac-campo" htmlFor={`${id}-fim`}><span>Às</span>
          <input id={`${id}-fim`} className="hv-input num" type="time" step={300} aria-label={`Termina: ${rotulo}`} value={h.fim} onChange={(e) => aoMudar({ ...h, fim: e.target.value })} /></label>
      </div>
    </div>
  )
}

/** Configurações › Rotina da equipe: quem recebe as conversas novas do WhatsApp, do site e do Lead Ads. Só o gestor. */
export function DistribuicaoConversas() {
  const api = useApi()
  const { perfil } = useSessao()
  const qc = useQueryClient()
  const toast = useToast()
  const { pode, carregado } = useRecursos()
  const liberado = pode('whatsapp') || pode('captacao')
  const q = useQuery({ queryKey: ['distribuicao', perfil?.escritorioId], queryFn: () => api.distribuicao(), enabled: !!perfil && liberado })
  const [d, setD] = useState<Distribuicao | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [abertoHorario, setAbertoHorario] = useState<string | null>(null)
  const salvar = useMutation({
    mutationFn: (x: Distribuicao) => api.salvarDistribuicao(x),
    onSuccess: (x) => { setD(null); qc.setQueryData(['distribuicao', perfil?.escritorioId], x); toast('Distribuição salva.') },
    onError: (e) => setErro((e as Error).message),
  })
  if (!carregado) return <Carregando painel texto="Carregando…" />
  if (!liberado) return <Empty title="A distribuição das conversas faz parte do plano Pleno, com o WhatsApp vinculado." />
  if (q.isLoading) return <Carregando painel texto="Carregando…" />
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />
  if (!q.data) return <Empty title="A distribuição das conversas ainda não foi ativada no servidor.">Enquanto isso, cada conversa nova vai para quem tem menos atendimentos abertos.</Empty>
  const base = q.data
  const atual = d ?? base
  const alterado = !!d && JSON.stringify(d) !== JSON.stringify(base)
  const nome = (email: string | null) => atual.pessoas.find((p) => p.email === email)?.nome ?? email ?? ''
  const mudarPessoa = (email: string, f: (p: PessoaDistribuicao) => PessoaDistribuicao) => setD({ ...atual, pessoas: atual.pessoas.map((p) => (p.email === email ? f(p) : p)) })
  const mover = (i: number, passo: -1 | 1) => {
    const j = i + passo
    if (j < 0 || j >= atual.pessoas.length) return
    const ps = [...atual.pessoas]; [ps[i], ps[j]] = [ps[j], ps[i]]
    setD({ ...atual, pessoas: ps })
  }
  function enviar(e: FormEvent) {
    e.preventDefault()
    const v = validarDistribuicao(atual)
    if (v) return setErro(v)
    setErro(null); salvar.mutate(atual)
  }
  const agora = base.configurado && base.agora?.email ? `${nome(base.agora.email)}${rotuloMotivo(base.agora.motivo) ? ` · ${rotuloMotivo(base.agora.motivo)!.toLowerCase()}` : ''}` : null

  return (
    <form className="hv-panel-body rg dist" onSubmit={enviar} noValidate>
      <p className="dist-agora">
        {agora ? <>Conversa nova agora vai para <b>{agora}</b>.</> : base.configurado ? 'Ninguém disponível agora.' : 'Ainda vale o padrão: quem tem menos conversas abertas, a qualquer hora.'}
      </p>

      <fieldset className="rg-grupo">
        <legend className="rg-grupo-t">Como dividir</legend>
        <div className="hv-chips dist-modo" role="group" aria-label="Como dividir">
          {([['vez', 'Um de cada vez'], ['carga', 'Menos conversas abertas']] as const).map(([m, r]) => (
            <button key={m} type="button" className="hv-chip" aria-pressed={atual.modo === m} onClick={() => setD({ ...atual, modo: m })}>{r}</button>
          ))}
        </div>
      </fieldset>

      <fieldset className="rg-grupo">
        <legend className="rg-grupo-t">Expediente do escritório</legend>
        <p className="rg-dica">Fora dele, a conversa fica com quem começa primeiro.</p>
        <EditorHorario id="dc-esc" rotulo="expediente do escritório" h={atual.expediente} aoMudar={(h) => setD({ ...atual, expediente: h })} />
      </fieldset>

      <fieldset className="rg-grupo">
        <legend className="rg-grupo-t">Quem recebe</legend>
        {atual.modo === 'vez' && <p className="rg-dica">A vez segue esta ordem.</p>}
        <ul className="dist-pessoas">
          {atual.pessoas.map((p, i) => (
            <li key={p.email} className="dist-pessoa">
              <label className="dist-linha">
                <input type="checkbox" checked={p.incluida} onChange={(e) => mudarPessoa(p.email, (x) => ({ ...x, incluida: e.target.checked }))} />
                <span className="dist-av" aria-hidden="true">{iniciais(p.nome)}</span>
                <span className="dist-nome">{p.nome}</span>
                <span className="dist-carga num">{p.abertas} {p.abertas === 1 ? 'aberta' : 'abertas'}</span>
              </label>
              {p.incluida && (
                <div className="dist-pessoa-extra">
                  <button type="button" className="dist-link" aria-expanded={abertoHorario === p.email} onClick={() => setAbertoHorario(abertoHorario === p.email ? null : p.email)}>
                    {p.horario ? resumoHorario(p.horario) : 'Expediente do escritório'}
                  </button>
                  {atual.modo === 'vez' && (
                    <span className="dist-ordem">
                      <button type="button" aria-label={`Subir ${p.nome}`} disabled={i === 0} onClick={() => mover(i, -1)}>↑</button>
                      <button type="button" aria-label={`Descer ${p.nome}`} disabled={i === atual.pessoas.length - 1} onClick={() => mover(i, 1)}>↓</button>
                    </span>
                  )}
                </div>
              )}
              {p.incluida && abertoHorario === p.email && (
                <div className="dist-proprio">
                  <label className="dist-check">
                    <input type="checkbox" checked={!!p.horario}
                      onChange={(e) => mudarPessoa(p.email, (x) => ({ ...x, horario: e.target.checked ? { ...atual.expediente, dias: [...atual.expediente.dias] } : null }))} />
                    Horário próprio
                  </label>
                  {p.horario && <EditorHorario id={`dc-${i}`} rotulo={p.nome} h={p.horario} aoMudar={(h) => mudarPessoa(p.email, (x) => ({ ...x, horario: h }))} />}
                </div>
              )}
            </li>
          ))}
        </ul>
      </fieldset>

      <div className="rg-linha">
        <div className="rg-texto"><label htmlFor="dc-retorno" className="rg-titulo">Cliente que volta</label><span className="rg-dica">Fica com o mesmo atendente. Zero desliga.</span></div>
        <div className="rg-passo">
          <button type="button" aria-label="Diminuir: cliente que volta" onClick={() => setD({ ...atual, retornoDias: Math.max(0, atual.retornoDias - 15) })} disabled={atual.retornoDias <= 0}>−</button>
          <input id="dc-retorno" aria-label="Dias para o cliente que volta" type="number" inputMode="numeric" min={0} max={365} value={atual.retornoDias} onChange={(e) => setD({ ...atual, retornoDias: Number(e.target.value) })} />
          <button type="button" aria-label="Aumentar: cliente que volta" onClick={() => setD({ ...atual, retornoDias: Math.min(365, atual.retornoDias + 15) })} disabled={atual.retornoDias >= 365}>+</button>
          <span className="rg-unidade">dias</span>
        </div>
      </div>

      {erro && <p className="hv-error" role="alert">{erro}</p>}
      <div className="rg-salvar" data-alterado={alterado || !base.configurado || undefined}>
        <span>{alterado ? 'Há alterações não salvas.' : base.configurado ? 'Tudo salvo.' : 'Salve para começar a valer.'}</span>
        {alterado && <Button type="button" variant="ghost" onClick={() => { setD(null); setErro(null) }}>Descartar</Button>}
        <Button type="submit" disabled={salvar.isPending || (base.configurado && !alterado)}>{salvar.isPending ? 'Salvando…' : 'Salvar distribuição'}</Button>
      </div>
    </form>
  )
}
