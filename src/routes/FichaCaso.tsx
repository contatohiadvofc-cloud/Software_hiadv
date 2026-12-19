import { InssLinhaCaso } from './LeitorInss'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import './trabalho.css'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useApi, useSessao } from '../lib/contexto'
import { Dialog } from '../design/components/Dialog'
import { Button } from '../design/components/Button'
import { Badge } from '../design/components/Badge'
import { ErrorState } from '../design/components/ErrorState'
import { useToast } from '../design/components/Toast'
import { validarCampo, valorParaTela, type CampoDef } from '../data/campos'
import { BENEFICIO_DEFS, diferencas, etapaDeExigencia, prazoInterno, protocoloDoCaso, proximaEtapa, resumoPassagem, validarExigencia, validarProtocolo, valorParaEdicao, type Ficha } from '../data/ficha'
import { exigenciaDaMudanca } from '../data/quadro'
import { CampoData } from '../design/components/CampoData'
import { usePodeTela } from '../lib/podeTela'
import { useAreas } from '../data/consultas'
import { diaSP } from '../data/seuDia'
import { nomeDaEtapa, rotuloEtapa } from '../data/quadro'
import { separarCodigoNome } from '../data/clientes'
import { cnjValido, mascaraCnj, numeroProcessoTela } from '../data/processos'
import { BotaoCopiar } from './DetalheProcesso'
import { focarAoMontar } from '../lib/foco'
import { PecasDoCaso } from './Pecas'
import { BotaoCopiarLink } from '../shell/Abas'
import { LinhaDoTempoCaso } from './LinhaDoTempoCaso'
import { mascaraCep, mascaraCnpj, mascaraCpf, mascaraDocumento, mascaraNb, mascaraTelefone } from '../data/mascaras'
import { nomeProduto } from '../data/cadastro'
import { BotaoContrato, FecharContrato } from './FecharContrato'
import { ParceirosDoCaso, useMeuCompartilhamento } from './Parceiros'
import { ComMencoes, DICA_MENCAO, TextoComMencao } from '../design/components/TextoComMencao'
import { useMencionar, usePessoasMencao } from '../lib/mencionar'

/** Nome do caso na Caixa de entrada de quem foi mencionado. */
const tituloCaso = (f: Ficha) => [f.produto, separarCodigoNome(f.cliente).nome || f.cliente].filter(Boolean).join(' · ')


/** Campos de código com máscara, pela chave do campo. */
const MASCARAS: Record<string, [(v: string) => string, string]> = {
  nb: [mascaraNb, '000.000.000-0'], cpf: [mascaraCpf, '000.000.000-00'], cnpj: [mascaraCnpj, '00.000.000/0000-00'],
  documento: [mascaraDocumento, 'CPF ou CNPJ'], cep: [mascaraCep, '00000-000'], telefone: [mascaraTelefone, '(49) 99999-0000'], whatsapp: [mascaraTelefone, '(49) 99999-0000'],
}

function Entrada({ d, valor, erro, aoMudar }: { d: CampoDef; valor: string; erro?: string; aoMudar: (v: string) => void }) {
  const id = `campo-${d.chave}`
  const comum = { id, 'aria-invalid': erro ? ('true' as const) : undefined, 'aria-describedby': erro ? `${id}-erro` : undefined }
  let controle
  if (d.tipo === 'texto_longo') controle = <textarea {...comum} className="hv-input textarea" rows={4} value={valor} onChange={(e) => aoMudar(e.target.value)} />
  else if (d.tipo === 'lista' || d.tipo === 'sim_nao') {
    const base = d.tipo === 'sim_nao' ? [['true', 'Sim'], ['false', 'Não']] : (d.opcoes ?? []).map((o) => [o, o])
    // valor antigo digitado à mão continua aparecendo e pode ser mantido
    const opcoes = valor && !base.some(([v]) => v === valor) ? [[valor, `${valor} (anterior)`], ...base] : base
    controle = (
      <select {...comum} className="hv-input" value={valor} onChange={(e) => aoMudar(e.target.value)}>
        <option value="">–</option>
        {opcoes.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
      </select>
    )
  } else if (d.tipo === 'data') controle = <CampoData id={id} valor={valor} aoMudar={aoMudar} invalido={!!erro} descritoPor={erro ? `${id}-erro` : undefined} />
  else if (MASCARAS[d.chave]) { const [mascara, ph] = MASCARAS[d.chave]; controle = <input {...comum} className="hv-input num" inputMode="numeric" autoComplete="off" placeholder={ph} value={valor} onChange={(e) => aoMudar(mascara(e.target.value))} /> }
  else controle = (
    <input {...comum} className="hv-input" type="text" inputMode={d.tipo === 'moeda' || d.tipo === 'numero' ? 'decimal' : undefined}
      placeholder={d.tipo === 'moeda' ? '0,00' : undefined} value={valor} onChange={(e) => aoMudar(e.target.value)} />
  )
  return (
    <div className="hv-field" data-largo={d.tipo === 'texto_longo' ? 'true' : undefined}>
      <label htmlFor={id}>{d.rotulo}</label>
      {controle}
      {erro && <span id={`${id}-erro`} className="hv-error" role="alert">{erro}</span>}
    </div>
  )
}

/** Grupo de campos com título próprio dentro de uma seção (ex.: "Benefício", "Acidente"). */
export type GrupoCampos = { titulo: string; chaves: string[] }

const vazioNaTela = (v: unknown) => v === null || v === undefined || v === ''

function SecaoCampos({ id, titulo, defs, valores, vazio, aoSalvar, grupos }: {
  id: string; titulo: string; defs: CampoDef[]; valores: Record<string, unknown>; vazio: string
  aoSalvar: (mudou: Record<string, string>) => Promise<number>
  grupos?: GrupoCampos[]
}) {
  const toast = useToast()
  const [editando, setEditando] = useState(false)
  const [rascunho, setRascunho] = useState<Record<string, string>>({})
  const [erros, setErros] = useState<Record<string, string>>({})
  const salvar = useMutation({
    mutationFn: aoSalvar,
    onSuccess: (n) => { toast(n === 0 ? 'Nada mudou.' : `${n} ${n === 1 ? 'campo salvo' : 'campos salvos'}.`); setEditando(false) },
    onError: (e) => toast(`Não foi possível salvar: ${(e as Error).message}`, 'danger'),
  })

  function abrir() {
    setRascunho(Object.fromEntries(defs.map((d) => [d.chave, valorParaEdicao(d, valores[d.chave])])))
    setErros({}); setEditando(true)
  }
  function enviar(e: FormEvent) {
    e.preventDefault()
    const novos: Record<string, string> = {}
    // só confere o que mudou: um valor antigo fora da lista continua valendo até alguém trocar
    for (const d of defs) { const v = rascunho[d.chave] ?? ''; if (v === valorParaEdicao(d, valores[d.chave])) continue; const m = validarCampo(d, v); if (m) novos[d.chave] = m }
    setErros(novos)
    if (Object.keys(novos).length) return
    const mudou = diferencas(defs, valores, rascunho)
    if (Object.keys(mudou).length === 0) { setEditando(false); toast('Nada mudou.'); return }
    salvar.mutate(mudou)
  }

  return (
    <section aria-labelledby={id}>
      <div className="ficha-secao-cabeca">
        <h3 id={id}>{titulo}</h3>
        {defs.length > 0 && !editando && <Button size="sm" variant="ghost" onClick={abrir} aria-label={`Editar ${titulo.toLowerCase()}`}>Editar</Button>}
      </div>
      {defs.length === 0 && <p className="muted">{vazio}</p>}
      {defs.length > 0 && !editando && (grupos ?? [{ titulo: '', chaves: defs.map((d) => d.chave) }]).map((g) => {
        const doGrupo = g.chaves.map((c) => defs.find((d) => d.chave === c)).filter((d): d is CampoDef => !!d)
        if (!doGrupo.length) return null
        return (
          <div key={g.titulo || 'todos'} className="ficha-grupo">
            {g.titulo && <h4 className="ficha-grupo-titulo">{g.titulo}</h4>}
            <dl className="ficha-campos">
              {doGrupo.map((d) => {
                const vazioAqui = vazioNaTela(valores[d.chave])
                return (
                  <div key={d.chave} className="ficha-campo" data-largo={d.tipo === 'texto_longo' ? 'true' : undefined} data-vazio={vazioAqui ? 'true' : undefined}>
                    <dt>{d.rotulo}</dt>
                    <dd>{vazioAqui
                      ? <button type="button" className="ficha-campo-vazio" onClick={abrir} aria-label={`${d.rotulo}: não informado`}>Não informado</button>
                      : valorParaTela(d, valores[d.chave])}</dd>
                  </div>
                )
              })}
            </dl>
          </div>
        )
      })}
      {editando && (
        <form className="ficha-form" onSubmit={enviar} noValidate>
          {(grupos ?? [{ titulo: '', chaves: defs.map((d) => d.chave) }]).map((g) => {
            const doGrupo = g.chaves.map((c) => defs.find((d) => d.chave === c)).filter((d): d is CampoDef => !!d)
            if (!doGrupo.length) return null
            return (
              <fieldset key={g.titulo || 'todos'} className="ficha-grupo">
                {g.titulo && <legend className="ficha-grupo-titulo">{g.titulo}</legend>}
                <div className="ficha-campos">
                  {doGrupo.map((d) => <Entrada key={d.chave} d={d} valor={rascunho[d.chave] ?? ''} erro={erros[d.chave]} aoMudar={(v) => setRascunho((r) => ({ ...r, [d.chave]: v }))} />)}
                </div>
              </fieldset>
            )
          })}
          <div className="catalogo-linha">
            <Button type="submit" disabled={salvar.isPending}>{salvar.isPending ? 'Salvando…' : 'Salvar'}</Button>
            <Button variant="ghost" onClick={() => setEditando(false)}>Cancelar</Button>
          </div>
        </form>
      )}
    </section>
  )
}

const dataCurta = (d: string) => { const [a, m, dd] = d.slice(0, 10).split('-'); return `${dd}/${m}/${a}` }

function Checklist({ f, aoMudar }: { f: Ficha; aoMudar: () => void }) {
  const api = useApi()
  const toast = useToast()
  const [marcando, setMarcando] = useState<string | null>(null)
  const [data, setData] = useState(diaSP(new Date()))
  const m = useMutation({
    mutationFn: (v: { item: string; data: string | null }) => api.marcarChecklist(f.id, v.item, v.data),
    onSuccess: (_r, v) => { toast(v.data ? 'Item marcado.' : 'Item desmarcado.'); setMarcando(null); aoMudar() },
    onError: (e) => toast(`Não foi possível: ${(e as Error).message}`, 'danger'),
  })
  const feitos = f.checklist.filter((c) => c.feito).length
  return (
    <section aria-labelledby="ficha-check">
      <div className="ficha-secao-cabeca">
        <h3 id="ficha-check">Checklist</h3>
        {f.checklist.length > 0 && <span className="muted">{feitos} de {f.checklist.length}</span>}
      </div>
      {f.checklist.length === 0 ? <p className="muted">Sem checklist para este tipo de caso.</p> : (
        <ul className="ficha-check">
          {f.checklist.map((c) => (
            <li key={c.item} data-feito={c.feito ? 'true' : undefined}>
              <span className="ficha-check-linha">
                <span><span aria-hidden="true">{c.feito ? '✓' : '○'}</span> {c.rotulo}{c.feito && c.data && <span className="muted"> · {dataCurta(c.data)}</span>}</span>
                {c.feito
                  ? <Button size="sm" variant="ghost" aria-label={`Desmarcar ${c.rotulo}`} disabled={m.isPending} onClick={() => m.mutate({ item: c.item, data: null })}>Desmarcar</Button>
                  : marcando !== c.item && <Button size="sm" variant="ghost" aria-label={`Marcar ${c.rotulo}`} onClick={() => { setData(diaSP(new Date())); setMarcando(c.item) }}>Marcar</Button>}
              </span>
              {marcando === c.item && (
                <form className="ficha-check-form" onSubmit={(e) => { e.preventDefault(); m.mutate({ item: c.item, data }) }}>
                  <label htmlFor={`dt-${c.item}`}>Data do documento</label>
                  <CampoData id={`dt-${c.item}`} valor={data} max={diaSP(new Date())} obrigatorio aoMudar={setData} />
                  <Button size="sm" type="submit" disabled={m.isPending || !data}>Confirmar</Button>
                  <Button size="sm" variant="ghost" onClick={() => setMarcando(null)}>Cancelar</Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Relato({ f, aoSalvo }: { f: Ficha; aoSalvo: () => void }) {
  const api = useApi()
  const toast = useToast()
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState('')
  const { perfil } = useSessao()
  const mencionaveis = usePessoasMencao()
  const mencionar = useMencionar()
  const salvar = useMutation({
    mutationFn: (t: string) => api.salvarRelato(f.id, t),
    onSuccess: (_x, t) => { toast('Relato salvo.'); setEditando(false); aoSalvo(); void mencionar({ origem: 'caso', origemId: f.id, titulo: tituloCaso(f), texto: t, antes: f.relato ?? '' }) },
    onError: (e) => toast(`Não foi possível salvar: ${(e as Error).message}`, 'danger'),
  })
  return (
    <section aria-labelledby="ficha-relato">
      <div className="ficha-secao-cabeca">
        <h3 id="ficha-relato">Relato do cliente</h3>
        {!editando && <Button size="sm" variant="ghost" onClick={() => { setTexto(f.relato ?? ''); setEditando(true) }}>{f.relato ? 'Editar relato' : 'Escrever relato'}</Button>}
      </div>
      {!editando && (f.relato
        ? <p className="ficha-relato"><ComMencoes texto={f.relato} pessoas={mencionaveis} /></p>
        : <p className="muted">Conte aqui, com as palavras do cliente, o que aconteceu: como foi o acidente ou a doença, o trabalho que fazia na época, o tratamento e o que mudou na vida dele. Os agentes usam este texto para preparar as peças.</p>)}
      {editando && (
        <form className="ficha-form" onSubmit={(e) => { e.preventDefault(); salvar.mutate(texto) }}>
          <div className="hv-field">
            <label htmlFor="relato-texto" className="sr-only">Relato do cliente</label>
            <TextoComMencao id="relato-texto" className="hv-input textarea" rows={8} maxLength={20000} valor={texto} aoMudar={setTexto} ref={focarAoMontar} pessoas={mencionaveis} eu={perfil?.email} aria-describedby="relato-dica" />
            <p id="relato-dica" className="hv-hint">{DICA_MENCAO}</p>
            <span className="hv-hint">{texto.length.toLocaleString('pt-BR')} de 20.000 caracteres</span>
          </div>
          <div className="catalogo-linha">
            <Button type="submit" disabled={salvar.isPending}>{salvar.isPending ? 'Salvando…' : 'Salvar relato'}</Button>
            <Button variant="ghost" onClick={() => setEditando(false)}>Cancelar</Button>
          </div>
        </form>
      )}
    </section>
  )
}

type Acao = 'protocolo' | 'exigencia' | 'via' | null

function Andamento({ f, aoMudar, aoAbrirCaso }: { f: Ficha; aoMudar: () => void; aoAbrirCaso: (id: string) => void }) {
  const api = useApi()
  const toast = useToast()
  const qc = useQueryClient()
  const { perfil } = useSessao()
  const areas = useAreas()
  const hoje = diaSP(new Date())
  const [acao, setAcao] = useState<Acao>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [numero, setNumero] = useState('')
  const [data, setData] = useState(hoje)
  const [descricao, setDescricao] = useState('')
  const [fatal, setFatal] = useState('')
  const [folga, setFolga] = useState(2)
  const [via, setVia] = useState('')
  const [motivo, setMotivo] = useState('')

  const protocolo = protocoloDoCaso(f)
  const temProtocolado = f.etapas.some((e) => e.status === 'protocolado')
  const etapaExig = etapaDeExigencia(f.etapas)
  const outras = (areas.data ?? []).filter((a) => a.area !== f.area)
  const abrir = (a: Acao) => { setErro(null); setAcao(a); setNumero(''); setData(hoje); setDescricao(''); setFatal(''); setFolga(2); setVia(outras[0]?.area ?? ''); setMotivo('') }
  const falhou = (e: unknown) => setErro((e as Error).message)

  const protocolar = useMutation({
    mutationFn: () => api.protocolar(f.id, numero, data),
    onSuccess: () => { toast('Protocolo registrado. O caso foi para Protocolado.'); setAcao(null); aoMudar() },
    onError: falhou,
  })
  const exigir = useMutation({
    mutationFn: () => api.registrarExigencia(f.id, { descricao, prazoFatal: fatal, folga, responsavel: null }),
    onSuccess: (r) => {
      const [a, m, d] = r.interno.split('-')
      toast(`Exigência registrada. Tarefa criada com prazo interno ${d}/${m}/${a}.`)
      setAcao(null); aoMudar(); qc.invalidateQueries({ queryKey: ['tarefas', perfil?.escritorioId] })
    },
    onError: falhou,
  })
  const mudar = useMutation({
    mutationFn: () => api.mudarVia(f.id, via, motivo),
    onSuccess: (novo) => {
      toast(`Caso aberto em ${outras.find((a) => a.area === via)?.nome ?? via}. O caso de origem continua onde está.`)
      setAcao(null); aoMudar(); qc.invalidateQueries({ queryKey: ['quadro', perfil?.escritorioId, via] }); aoAbrirCaso(novo)
    },
    onError: falhou,
  })

  function enviar(e: FormEvent) {
    e.preventDefault()
    if (acao === 'protocolo' && f.area === 'judicial' && numero.replace(/\D/g, '').length === 20 && !cnjValido(numero)) return setErro('O número do processo não confere (dígito verificador). Confira.')
    if (acao === 'protocolo') { const v = validarProtocolo(f.area, numero, data, hoje); if (v) return setErro(v); protocolar.mutate() }
    if (acao === 'exigencia') { const v = validarExigencia({ descricao, prazoFatal: fatal, folga, responsavel: null }, hoje); if (v) return setErro(v); exigir.mutate() }
    if (acao === 'via') { if (!via) return setErro('Escolha a via.'); mudar.mutate() }
  }
  const ocupado = protocolar.isPending || exigir.isPending || mudar.isPending

  return (
    <section aria-labelledby="ficha-andamento">
      <div className="ficha-secao-cabeca"><h3 id="ficha-andamento">Andamento</h3></div>
      <p className="ficha-protocolo">
        {protocolo
          ? <>Protocolo <strong>{protocolo.numero}</strong>{protocolo.data && <span className="muted"> · {dataCurta(protocolo.data)}</span>}</>
          : f.status === 'protocolado'
            ? <span className="ficha-falta">Falta o número do protocolo.</span>
            : <span className="muted">Sem protocolo registrado.</span>}
      </p>
      {acao === null && (
        <div className="catalogo-linha">
          {temProtocolado && (f.status !== 'protocolado' || !protocolo) && <Button size="sm" variant="secondary" onClick={() => abrir('protocolo')}>Registrar protocolo</Button>}
          <Button size="sm" variant="secondary" onClick={() => abrir('exigencia')}>Registrar exigência</Button>
          {outras.length > 0 && <Button size="sm" variant="ghost" onClick={() => abrir('via')}>Mudar de via</Button>}
        </div>
      )}
      {acao !== null && (
        <form className="ficha-form" onSubmit={enviar} noValidate>
          {acao === 'protocolo' && <>
            <div className="hv-field">
              <label htmlFor="prot-num">{f.area === 'judicial' ? 'Número do processo (CNJ)' : 'Número do protocolo'}</label>
              <input id="prot-num" className="hv-input" value={numero} maxLength={40} ref={focarAoMontar} inputMode={f.area === 'judicial' ? 'numeric' : undefined}
                aria-invalid={f.area === 'judicial' && numero.replace(/\D/g, '').length === 20 && !cnjValido(numero) ? 'true' : undefined}
                onChange={(e) => setNumero(f.area === 'judicial' ? mascaraCnj(e.target.value) : e.target.value)}
                placeholder={f.area === 'judicial' ? '0000000-00.0000.0.00.0000' : ''} />
              {f.area === 'judicial' && numero.replace(/\D/g, '').length === 20 && !cnjValido(numero) && <span className="hv-error" role="alert">O dígito verificador não confere. Confira o número.</span>}
            </div>
            <div className="hv-field">
              <label htmlFor="prot-data">Data do protocolo</label>
              <CampoData id="prot-data" valor={data} aoMudar={setData} />
            </div>
            <p className="hv-hint">O caso vai para Protocolado com esta prova registrada no histórico.</p>
          </>}
          {acao === 'exigencia' && <>
            <div className="hv-field">
              <label htmlFor="exig-desc">O que foi exigido</label>
              <textarea id="exig-desc" className="hv-input textarea" rows={3} maxLength={1500} value={descricao} ref={focarAoMontar} onChange={(e) => setDescricao(e.target.value)} />
            </div>
            <div className="hv-field">
              <label htmlFor="exig-fatal">Prazo fatal</label>
              <CampoData id="exig-fatal" valor={fatal} aoMudar={setFatal} />
            </div>
            <div className="hv-field">
              <label htmlFor="exig-folga">Folga antes do fatal (dias úteis)</label>
              <input id="exig-folga" type="number" className="hv-input" min={0} max={10} value={folga} onChange={(e) => setFolga(Number(e.target.value))} />
              {fatal && fatal >= hoje && <span className="hv-hint">Prazo interno previsto: {dataCurta(prazoInterno(fatal, folga, hoje))} (o servidor também desconta feriados).</span>}
            </div>
            <p className="hv-hint">{etapaExig ? `Cria a tarefa e leva o caso para “${rotuloEtapa(etapaExig, f.area)}”.` : 'Cria a tarefa com os dois prazos; o caso fica na etapa atual.'}</p>
          </>}
          {acao === 'via' && <>
            <div className="hv-field">
              <label htmlFor="via-nova">Nova via</label>
              <select id="via-nova" className="hv-input" value={via} onChange={(e) => setVia(e.target.value)}>
                {outras.map((a) => <option key={a.area} value={a.area}>{a.nome}</option>)}
              </select>
            </div>
            <div className="hv-field">
              <label htmlFor="via-motivo">Motivo (opcional)</label>
              <input id="via-motivo" className="hv-input" value={motivo} maxLength={500} onChange={(e) => setMotivo(e.target.value)} />
            </div>
            <p className="hv-hint">Abre um caso novo na via escolhida, ligado a este e com os dados e o relato já preenchidos. Este caso continua onde está.</p>
          </>}
          {erro && <p className="hv-error" role="alert">{erro}</p>}
          <div className="catalogo-linha">
            <Button type="submit" disabled={ocupado}>{ocupado ? 'Registrando…' : acao === 'via' ? 'Abrir caso na nova via' : 'Confirmar'}</Button>
            <Button variant="ghost" onClick={() => setAcao(null)}>Cancelar</Button>
          </div>
        </form>
      )}
    </section>
  )
}

/** Passagem de bastão (pedido B): leva o caso à próxima etapa com resumo automático e aviso do checklist que falta. */
function Passagem({ f, aoMudar, aoFechar }: { f: Ficha; aoMudar: () => void; aoFechar: () => void }) {
  const api = useApi()
  const toast = useToast()
  const qc = useQueryClient()
  const { perfil } = useSessao()
  const pode = usePodeTela()
  const sugestao = proximaEtapa(f.etapas, f.status)
  const [aberto, setAberto] = useState(false)
  const [destino, setDestino] = useState(sugestao ?? '')
  const [nota, setNota] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [arquivar, setArquivar] = useState(false)
  const mencionaveis = usePessoasMencao()
  const mencionar = useMencionar()
  const faltam = f.checklist.filter((c) => !c.feito)
  const etapa = f.etapas.find((e) => e.status === destino)
  const ex = etapa ? exigenciaDaMudanca(etapa) : { motivo: false, confirmar: false }
  const resumo = destino ? resumoPassagem(f, destino, nota, rotuloEtapa) : ''
  const mover = useMutation({
    mutationFn: () => api.moverCaso(f.id, destino, resumo),
    onSuccess: () => { toast(`Caso passado para “${rotuloEtapa(destino, f.area)}”.`); void mencionar({ origem: 'caso', origemId: f.id, titulo: tituloCaso(f), texto: nota, antes: '' }); setAberto(false); setNota(''); aoMudar() },
    onError: (e) => setErro((e as Error).message),
  })
  const arq = useMutation({
    mutationFn: (desfazer: boolean) => api.arquivarCaso(f.id, desfazer),
    onSettled: () => { qc.invalidateQueries({ queryKey: ['quadro', perfil?.escritorioId, f.area] }); qc.invalidateQueries({ queryKey: ['cliente'] }) },
    onError: (e) => toast(`Não foi possível arquivar: ${(e as Error).message}`, 'danger'),
  })
  if (!pode('casos', 'editar')) return null
  return (
    <section aria-labelledby="ficha-passagem">
      <div className="ficha-secao-cabeca"><h3 id="ficha-passagem">Passar adiante</h3></div>
      {!aberto ? (
        <div className="catalogo-linha">
          <Button size="sm" onClick={() => { setDestino(sugestao ?? f.etapas.find((e) => e.status !== f.status)?.status ?? ''); setErro(null); setAberto(true) }}>{sugestao ? `Passar para ${rotuloEtapa(sugestao, f.area)}` : 'Mudar de etapa'}</Button>
          {pode('casos', 'excluir') && !arquivar && <Button size="sm" variant="ghost" onClick={() => setArquivar(true)}>Arquivar caso</Button>}
        </div>
      ) : (
        <form className="ficha-form" noValidate onSubmit={(e) => {
          e.preventDefault()
          if (!destino) return setErro('Escolha a etapa.')
          if (ex.motivo && nota.trim().length < 3) return setErro('Esta etapa pede o motivo: escreva na nota.')
          mover.mutate()
        }}>
          <div className="hv-field">
            <label htmlFor="pb-destino">Para a etapa</label>
            <select id="pb-destino" className="hv-input" value={destino} onChange={(e) => setDestino(e.target.value)}>
              {f.etapas.filter((e) => e.status !== f.status).map((e) => <option key={e.status} value={e.status}>{nomeDaEtapa(e)}{e.final ? ' (encerra)' : ''}</option>)}
            </select>
          </div>
          {faltam.length > 0 && <p className="tarefa-aviso-fatal" role="status">Checklist de saída incompleto: falta {faltam.map((c) => c.rotulo).join(', ')}. Dá para passar mesmo assim; fica registrado.</p>}
          <div className="hv-field">
            <label htmlFor="pb-nota">{ex.motivo ? 'Motivo (obrigatório)' : 'Nota para quem recebe (opcional)'}</label>
            <TextoComMencao id="pb-nota" className="hv-input textarea" rows={3} maxLength={600} valor={nota} aoMudar={setNota} pessoas={mencionaveis} eu={perfil?.email} aria-describedby="pb-nota-dica" />
            <p id="pb-nota-dica" className="hv-hint">{DICA_MENCAO}</p>
          </div>
          <div className="hv-field"><span className="hv-hint">Resumo que vai no histórico:</span><p className="ficha-relato muted">{resumo}</p></div>
          {erro && <p className="hv-error" role="alert">{erro}</p>}
          <div className="catalogo-linha">
            <Button type="submit" disabled={mover.isPending}>{mover.isPending ? 'Passando…' : ex.confirmar ? 'Confirmar encerramento' : 'Passar o caso'}</Button>
            <Button variant="ghost" onClick={() => setAberto(false)}>Cancelar</Button>
          </div>
        </form>
      )}
      {arquivar && (
        <div className="tarefa-confirmar" role="alertdialog" aria-label="Confirmar arquivamento do caso">
          <p>Arquivar este caso? Ele sai do quadro; histórico, checklist e documentos ficam guardados. Dá para desfazer logo em seguida.</p>
          <div className="catalogo-linha">
            <Button variant="danger" onClick={() => arq.mutate(false, { onSuccess: () => { toast('Caso arquivado.', 'neutral', { rotulo: 'Desfazer', fazer: () => arq.mutate(true) }); aoFechar() } })}>Arquivar caso</Button>
            <Button variant="ghost" onClick={() => setArquivar(false)}>Manter</Button>
          </div>
        </div>
      )}
    </section>
  )
}

const GRUPOS_BENEFICIO: GrupoCampos[] = [
  { titulo: 'Benefício', chaves: ['nb', 'protocolo_adm', 'dib', 'dcb'] },
  { titulo: 'Acidente', chaves: ['data_acidente', 'uf', 'causa_acidente', 'profissao_epoca'] },
  { titulo: 'Sequela', chaves: ['sequela'] },
]

function Conteudo({ f, aoAbrirCaso, aoFechar }: { f: Ficha; aoAbrirCaso: (id: string) => void; aoFechar: () => void }) {
  const api = useApi()
  const { perfil } = useSessao()
  const qc = useQueryClient()
  const [contrato, setContrato] = useState(false)
  const meu = useMeuCompartilhamento(f.id)
  const atualizar = () => {
    qc.invalidateQueries({ queryKey: ['ficha', perfil?.escritorioId, f.id] })
    qc.invalidateQueries({ queryKey: ['quadro', perfil?.escritorioId, f.area] })
    qc.invalidateQueries({ queryKey: ['linha'] })
  }

  return (
    <div className="hv-dialog-body ficha">
      <div className="ficha-topo">
        <Badge tone="info">{rotuloEtapa(f.status, f.area)}</Badge>
        {f.produto && <span className="muted">{nomeProduto(f.produto)}</span>}
        {separarCodigoNome(f.cliente).codigo && <span className="hv-badge" title="Código da pasta no escritório">Pasta {separarCodigoNome(f.cliente).codigo}</span>}
        {f.numeroCnj && <span className="muted processo-cnj">Processo {numeroProcessoTela(f.numeroCnj)}</span>}
        {f.numeroCnj && <BotaoCopiar texto={numeroProcessoTela(f.numeroCnj)} />}
        {f.clienteId && <Link to="/clientes/$id" params={{ id: f.clienteId }} className="ficha-cliente-link">Editar cliente</Link>}
        <BotaoContrato f={f} aberto={contrato} aoAlternar={() => setContrato((v) => !v)} />
      </div>

      {contrato && <FecharContrato key={`ct-${f.id}`} f={f} aoMudar={atualizar} aoFechar={() => setContrato(false)} />}

      <Passagem key={`pb-${f.id}-${f.status}`} f={f} aoMudar={atualizar} aoFechar={aoFechar} />

      <Andamento key={`an-${f.id}`} f={f} aoMudar={atualizar} aoAbrirCaso={aoAbrirCaso} />

      <Relato key={`r-${f.id}`} f={f} aoSalvo={atualizar} />

      {f.beneficio && (
        <SecaoCampos key={`b-${f.id}`} id="ficha-benef" titulo="Dados do benefício" defs={BENEFICIO_DEFS} valores={f.beneficio} vazio="" grupos={GRUPOS_BENEFICIO}
          aoSalvar={async (m) => { const n = await api.salvarBeneficio(f.id, m); atualizar(); return n }} />
      )}

      {(!f.beneficio || f.defs.length > 0) && (
        <SecaoCampos key={`a-${f.id}`} id="ficha-dados" titulo="Dados da área" defs={f.defs} valores={f.campos} vazio="Esta área ainda não tem campos próprios."
          aoSalvar={async (m) => { const n = await api.salvarCampos(f.id, m); atualizar(); return n }} />
      )}

      <Checklist f={f} aoMudar={atualizar} />

      {/* hiadv84: parceiro com "sem documentos" não vê as peças do caso */}
      {(!meu || meu.veDocumentos) && <PecasDoCaso casoId={f.id} />}

      {f.beneficio && <InssLinhaCaso casoId={f.id} />}

      <ParceirosDoCaso key={`pc-${f.id}`} f={f} aoMudar={atualizar} />

      {/* hiadv51: tarefas, prazos, publicações, andamentos, perícias, audiências, honorários e o histórico do caso */}
      <LinhaDoTempoCaso key={`lt-${f.id}`} f={f} />
    </div>
  )
}

/* ---------- como a ficha abre (computador): painel ao lado, nova aba ou tela cheia ---------- */
export type ModoFicha = 'lado' | 'aba' | 'cheia'
const CHAVE_MODO = 'hiadv-ficha-modo'
const CHAVE_LARGURA = 'hiadv-ficha-largura'
export const LARGURA_MIN = 380
const ESPACO_MIN = 420

export function lerModoFicha(): ModoFicha {
  try { const v = localStorage.getItem(CHAVE_MODO); return v === 'aba' || v === 'cheia' ? v : 'lado' } catch { return 'lado' }
}
function gravarModoFicha(m: ModoFicha) { try { localStorage.setItem(CHAVE_MODO, m) } catch { /* sem armazenamento */ } }
/** Largura do painel dentro do que cabe na tela (o resto do sistema fica com pelo menos 420 px). */
export function limitarLargura(px: number, tela: number): number {
  return Math.round(Math.max(LARGURA_MIN, Math.min(px, tela - ESPACO_MIN)))
}
/** Espaço da tela para o painel: a janela menos o menu da esquerda. */
const espacoTela = () => window.innerWidth - (document.querySelector('.lateral')?.getBoundingClientRect().width ?? 0)
const noComputador = () => typeof window !== 'undefined' && !window.matchMedia('(max-width: 768px)').matches

type Aberta = { id: string; nome: string }
type FichaCtx = { abrir: (id: string, nome: string) => void; abrirEmAba?: (caminho: string) => void }
const Contexto = createContext<FichaCtx | null>(null)
export const caminhoDoCaso = (id: string) => `/area/caso/${id}`

const ICONE_MODO: Record<ModoFicha, string> = {
  lado: 'M4 4h16v16H4zM14 4v16',
  aba: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  cheia: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
}
const ROTULO_MODO: Record<ModoFicha, string> = { lado: 'Painel ao lado', aba: 'Abrir em nova aba', cheia: 'Tela cheia' }

function EscolhaModo({ atual, aoEscolher }: { atual: ModoFicha | null; aoEscolher: (m: ModoFicha) => void }) {
  return (
    <div className="ficha-modos" role="group" aria-label="Como abrir as fichas">
      {(['lado', 'aba', 'cheia'] as const).map((m) => (
        <button key={m} type="button" className="ficha-modo" aria-pressed={atual === m} title={ROTULO_MODO[m]} aria-label={ROTULO_MODO[m]} onClick={() => aoEscolher(m)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONE_MODO[m]} /></svg>
        </button>
      ))}
    </div>
  )
}

function useFicha(id: string | null) {
  const api = useApi()
  const { perfil } = useSessao()
  return useQuery({ queryKey: ['ficha', perfil?.escritorioId, id], queryFn: () => api.ficha(id!), enabled: !!id })
}

function CorpoFicha({ id, aoAbrirCaso, aoFechar }: { id: string; aoAbrirCaso: (id: string) => void; aoFechar: () => void }) {
  const q = useFicha(id)
  if (q.isLoading) return <p className="hv-dialog-body muted" role="status">Abrindo a ficha…</p>
  if (q.isError) return <div className="hv-dialog-body"><ErrorState onRetry={() => q.refetch()} /></div>
  return q.data ? <Conteudo f={q.data} aoAbrirCaso={aoAbrirCaso} aoFechar={aoFechar} /> : null
}

/** Painel ao lado: não bloqueia o resto do sistema e a largura muda arrastando a divisória. */
function PainelLado({ aberta, aoFechar, aoTrocar, aoAbrirCaso }: { aberta: Aberta; aoFechar: () => void; aoTrocar: (m: ModoFicha) => void; aoAbrirCaso: (id: string) => void }) {
  const q = useFicha(aberta.id)
  const [largura, setLargura] = useState(() => {
    let v = 560
    try { v = Number(localStorage.getItem(CHAVE_LARGURA)) || 560 } catch { /* padrão */ }
    return limitarLargura(v, espacoTela())
  })
  const arrasto = useRef<number | null>(null)
  const caixa = useRef<HTMLDivElement>(null)
  useEffect(() => {
    document.documentElement.style.setProperty('--painel-lado', `${largura}px`)
    try { localStorage.setItem(CHAVE_LARGURA, String(largura)) } catch { /* sem armazenamento */ }
  }, [largura])
  useEffect(() => () => { document.documentElement.style.removeProperty('--painel-lado') }, [])
  // Quem abriu a ficha: ao fechar, o foco volta para ele.
  const origem = useRef<HTMLElement | null>(null)
  if (origem.current === null && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) origem.current = document.activeElement
  useEffect(() => () => { const el = origem.current; if (el?.isConnected && !el.closest('.ficha-lado')) el.focus({ preventScroll: true }) }, [])
  useEffect(() => { caixa.current?.focus() }, [aberta.id])
  // Esc fecha quando o foco está na ficha (e não num campo sendo preenchido).
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement
      if (e.key === 'Escape' && caixa.current?.contains(alvo) && !alvo.closest('input, textarea, select')) aoFechar()
    }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [aoFechar])
  useEffect(() => {
    const ajustar = () => setLargura((l) => limitarLargura(l, espacoTela()))
    window.addEventListener('resize', ajustar)
    return () => window.removeEventListener('resize', ajustar)
  }, [])
  const titulo = separarCodigoNome(q.data?.cliente ?? aberta.nome).nome
  return createPortal(
    <div ref={caixa} className="ficha-lado" role="dialog" aria-modal="false" style={{ width: largura }} aria-labelledby="ficha-lado-t" tabIndex={-1}>
      <button type="button" className="ficha-lado-divisor" aria-label="Largura da ficha: arraste, ou use as setas" title="Arraste para mudar a largura"
        onPointerDown={(e) => { arrasto.current = e.pointerId; e.currentTarget.setPointerCapture?.(e.pointerId); document.body.dataset.arrastando = 'sim' }}
        onPointerMove={(e) => { if (arrasto.current === e.pointerId) setLargura(limitarLargura(window.innerWidth - e.clientX, espacoTela())) }}
        onPointerUp={() => { arrasto.current = null; delete document.body.dataset.arrastando }}
        onPointerCancel={() => { arrasto.current = null; delete document.body.dataset.arrastando }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') { e.preventDefault(); setLargura((l) => limitarLargura(l + 40, espacoTela())) }
          if (e.key === 'ArrowRight') { e.preventDefault(); setLargura((l) => limitarLargura(l - 40, espacoTela())) }
        }} />
      <div className="hv-dialog-head ficha-lado-cabeca">
        <h2 id="ficha-lado-t">{titulo}</h2>
        <BotaoCopiarLink caminho={caminhoDoCaso(aberta.id)} oQue="do caso" />
        <EscolhaModo atual="lado" aoEscolher={aoTrocar} />
        <button type="button" className="hv-btn hv-dialog-x" data-variant="ghost" data-size="sm" aria-label="Fechar" onClick={aoFechar}><span aria-hidden="true">×</span></button>
      </div>
      <CorpoFicha id={aberta.id} aoAbrirCaso={aoAbrirCaso} aoFechar={aoFechar} />
    </div>,
    document.body,
  )
}

/**
 * Casca do app: guarda a ficha aberta no painel ao lado ou em tela cheia, para que ela continue aberta
 * enquanto a pessoa troca de tela. `abrirEmAba` vem das abas internas.
 */
export function FichaGlobal({ children, abrirEmAba }: { children: ReactNode; abrirEmAba?: (caminho: string) => boolean }) {
  const qc = useQueryClient()
  const [aberta, setAberta] = useState<Aberta | null>(null)
  const [modo, setModo] = useState<ModoFicha>(lerModoFicha)
  const fechar = useCallback(() => { setAberta(null); void qc.invalidateQueries() }, [qc])
  const abrir = useCallback((id: string, nome: string) => {
    const m = lerModoFicha()
    if (m === 'aba' && abrirEmAba?.(caminhoDoCaso(id))) return
    setModo(m === 'aba' ? 'lado' : m)
    setAberta({ id, nome })
  }, [abrirEmAba])
  const trocar = (m: ModoFicha) => {
    gravarModoFicha(m)
    if (m === 'aba' && aberta) { if (abrirEmAba?.(caminhoDoCaso(aberta.id))) fechar(); return }
    setModo(m)
  }
  const abrirOutro = (id: string) => setAberta((a) => ({ id, nome: a?.nome ?? '' }))
  const valor = useMemo<FichaCtx>(() => ({ abrir }), [abrir])
  return (
    <Contexto.Provider value={valor}>
      {children}
      {aberta && modo === 'lado' && <PainelLado aberta={aberta} aoFechar={fechar} aoTrocar={trocar} aoAbrirCaso={abrirOutro} />}
      {aberta && modo === 'cheia' && <FichaJanela id={aberta.id} nome={aberta.nome} variante="cheia" aoFechar={fechar} aoTrocar={trocar} aoAbrirCaso={abrirOutro} />}
    </Contexto.Provider>
  )
}

function FichaJanela({ id, nome, variante, aoFechar, aoTrocar, aoAbrirCaso }: { id: string; nome: string; variante: 'painel' | 'cheia'; aoFechar: () => void; aoTrocar?: (m: ModoFicha) => void; aoAbrirCaso: (id: string) => void }) {
  const q = useFicha(id)
  return (
    <Dialog open onOpenChange={(v) => !v && aoFechar()} title={separarCodigoNome(q.data?.cliente ?? nome).nome} variant={variante}
      acoes={<><BotaoCopiarLink caminho={caminhoDoCaso(id)} oQue="do caso" />{aoTrocar && <EscolhaModo atual={variante === 'cheia' ? 'cheia' : null} aoEscolher={aoTrocar} />}</>}>
      <CorpoFicha id={id} aoAbrirCaso={aoAbrirCaso} aoFechar={aoFechar} />
    </Dialog>
  )
}

/**
 * Ficha do caso. No computador, abre do jeito que a pessoa escolheu (painel ao lado, nova aba ou tela cheia)
 * e quem chamou volta ao normal na hora; no celular, continua a folha que sobe de baixo.
 */
export function FichaCaso({ casoId, nome, aoFechar }: { casoId: string | null; nome: string; aoFechar: () => void }) {
  const ctx = useContext(Contexto)
  const [local, setLocal] = useState<string | null>(null)
  useEffect(() => {
    if (!casoId) { setLocal(null); return }
    if (ctx && noComputador()) { ctx.abrir(casoId, nome); aoFechar(); return }
    setLocal(casoId)
    // aoFechar/nome mudam a cada render de quem chama: só o caso aberto importa aqui.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [casoId])
  if (!local) return null
  return <FichaJanela id={local} nome={nome} variante="painel" aoFechar={aoFechar} aoAbrirCaso={setLocal} />
}

/** A ficha como página: usada quando ela abre numa aba (endereço /area/caso/:id). */
export function FichaCasoPagina() {
  const { id } = useParams({ strict: false }) as { id?: string }
  const nav = useNavigate()
  const q = useFicha(id ?? null)
  const [modo, setModo] = useState<ModoFicha>(lerModoFicha)
  if (!id) return null
  const titulo = q.data ? separarCodigoNome(q.data.cliente).nome : 'Caso'
  return (
    <div className="pagina ficha-pagina">
      <div className="pagina-cabeca">
        <h1>{titulo}</h1>
        <div className="ficha-pagina-modo"><BotaoCopiarLink caminho={caminhoDoCaso(id)} oQue="do caso" /><span className="muted">Abrir as fichas em</span><EscolhaModo atual={modo} aoEscolher={(m) => { gravarModoFicha(m); setModo(m) }} /></div>
      </div>
      <div className="ficha-pagina-corpo">
        <CorpoFicha id={id} aoAbrirCaso={(outro) => void nav({ to: '/area/caso/$id', params: { id: outro } })} aoFechar={() => void nav({ to: '/seu-dia' })} />
      </div>
    </div>
  )
}
