import { InssLinhaCaso } from './LeitorInss'
import { useEffect, useState, type FormEvent } from 'react'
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
import { rotuloEtapa } from '../data/quadro'
import { separarCodigoNome } from '../data/clientes'
import { cnjValido, mascaraCnj, numeroProcessoTela } from '../data/processos'
import { BotaoCopiar } from './DetalheProcesso'
import { focarAoMontar } from '../lib/foco'
import { PecasDoCaso } from './Pecas'
import { LinhaDoTempoCaso } from './LinhaDoTempoCaso'
import { mascaraCep, mascaraCnpj, mascaraCpf, mascaraDocumento, mascaraNb, mascaraTelefone } from '../data/mascaras'
import { nomeProduto } from '../data/cadastro'
import { Link } from '@tanstack/react-router'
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
                      ? <button type="button" className="ficha-campo-vazio" onClick={abrir} aria-label={`Preencher ${d.rotulo}`}>Não informado</button>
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
          : <span className="muted">Sem protocolo registrado.</span>}
      </p>
      {acao === null && (
        <div className="catalogo-linha">
          {temProtocolado && f.status !== 'protocolado' && <Button size="sm" variant="secondary" onClick={() => abrir('protocolo')}>Registrar protocolo</Button>}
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
            <p className="hv-hint">{etapaExig ? `Cria a tarefa e leva o caso para “${rotuloEtapa(etapaExig)}”.` : 'Cria a tarefa com os dois prazos; o caso fica na etapa atual.'}</p>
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
    onSuccess: () => { toast(`Caso passado para “${rotuloEtapa(destino)}”.`); void mencionar({ origem: 'caso', origemId: f.id, titulo: tituloCaso(f), texto: nota, antes: '' }); setAberto(false); setNota(''); aoMudar() },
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
          <Button size="sm" onClick={() => { setDestino(sugestao ?? f.etapas.find((e) => e.status !== f.status)?.status ?? ''); setErro(null); setAberto(true) }}>{sugestao ? `Passar para ${rotuloEtapa(sugestao)}` : 'Mudar de etapa'}</Button>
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
              {f.etapas.filter((e) => e.status !== f.status).map((e) => <option key={e.status} value={e.status}>{rotuloEtapa(e.status)}{e.final ? ' (encerra)' : ''}</option>)}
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
  const atualizar = () => {
    qc.invalidateQueries({ queryKey: ['ficha', perfil?.escritorioId, f.id] })
    qc.invalidateQueries({ queryKey: ['quadro', perfil?.escritorioId, f.area] })
  }

  return (
    <div className="hv-dialog-body ficha">
      <div className="ficha-topo">
        <Badge tone="info">{rotuloEtapa(f.status)}</Badge>
        {f.produto && <span className="muted">{nomeProduto(f.produto)}</span>}
        {separarCodigoNome(f.cliente).codigo && <span className="hv-badge" title="Código da pasta no escritório">Pasta {separarCodigoNome(f.cliente).codigo}</span>}
        {f.numeroCnj && <span className="muted processo-cnj">Processo {numeroProcessoTela(f.numeroCnj)}</span>}
        {f.numeroCnj && <BotaoCopiar texto={numeroProcessoTela(f.numeroCnj)} />}
        {f.clienteId && <Link to="/clientes/$id" params={{ id: f.clienteId }} className="ficha-cliente-link">Editar cliente</Link>}
      </div>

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

      <PecasDoCaso casoId={f.id} />

      {f.beneficio && <InssLinhaCaso casoId={f.id} />}

      {/* hiadv51: tarefas, prazos, publicações, andamentos, perícias, audiências, honorários e o histórico do caso */}
      <LinhaDoTempoCaso key={`lt-${f.id}`} f={f} />
    </div>
  )
}

export function FichaCaso({ casoId, nome, aoFechar }: { casoId: string | null; nome: string; aoFechar: () => void }) {
  const api = useApi()
  const { perfil } = useSessao()
  const [aberto, setAberto] = useState(casoId)
  useEffect(() => { setAberto(casoId) }, [casoId])
  const q = useQuery({ queryKey: ['ficha', perfil?.escritorioId, aberto], queryFn: () => api.ficha(aberto!), enabled: !!aberto })
  return (
    <Dialog open={!!aberto} onOpenChange={(v) => !v && aoFechar()} title={separarCodigoNome(q.data?.cliente ?? nome).nome} variant="painel">
      {q.isLoading && <p className="hv-dialog-body muted" role="status">Abrindo a ficha…</p>}
      {q.isError && <div className="hv-dialog-body"><ErrorState onRetry={() => q.refetch()} /></div>}
      {q.data && <Conteudo f={q.data} aoAbrirCaso={setAberto} aoFechar={aoFechar} />}
    </Dialog>
  )
}
