import { Marca } from '../shell/Marca'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useSearch } from '@tanstack/react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useApi } from '../lib/contexto'
import { IMPLANTACAO, PERGUNTAS, PLANOS_VISIVEIS, WHATSAPP_HIADV, alternar, codigoValido, plano as dadosPlano, preco, recomendar, errosAdesao, mascaraWhatsapp, type ErrosAdesao,
  type FormAdesao, type PlanoId, type Respostas } from '../data/adesao'
import { Field } from '../design/components/Field'

type Etapa = 'inicio' | number | 'relatorio' | 'enviado'
const VAZIO: FormAdesao = { nome: '', email: '', whatsapp: '', oab: '', escritorio: '', cidade: '', uf: '', consentimento: false }

function Sinal() {
  return <span className="ad-marca"><Marca tamanho={28} /></span>
}

/** Página pública: 5 perguntas, o plano recomendado e o pedido de adesão. Nada é liberado sem a equipe do HiAdv. */
export function Aderir() {
  const api = useApi()
  const busca = useSearch({ strict: false }) as { ref?: string; previa?: string }
  const ref = busca.ref && codigoValido(busca.ref) ? busca.ref.toUpperCase() : null
  const vagas = useQuery({ queryKey: ['adesao-vagas'], queryFn: () => api.adesaoVagas(), retry: false, refetchOnWindowFocus: false })
  const [etapa, setEtapa] = useState<Etapa>('inicio')
  const [r, setR] = useState<Respostas>({})
  const [escolhido, setEscolhido] = useState<PlanoId | null>(null)
  const [f, setF] = useState<FormAdesao>(VAZIO)
  const [erro, setErro] = useState<string | null>(null)
  const [erros, setErros] = useState<ErrosAdesao>({})
  const muda = (campo: keyof FormAdesao, v: string | boolean) => { setF({ ...f, [campo]: v }); if (erros[campo as keyof ErrosAdesao]) setErros({ ...erros, [campo]: undefined }) }
  const rec = useMemo(() => recomendar(r), [r])
  const plano = escolhido ?? rec.plano
  const fundador = (vagas.data ?? 0) > 0

  useEffect(() => { document.title = 'Aderir ao HiAdv' }, [])
  useEffect(() => { window.scrollTo?.(0, 0) }, [etapa])

  const enviar = useMutation({
    mutationFn: () => api.adesaoEnviar({ ...f, plano, recomendado: rec.plano, respostas: plano === IMPLANTACAO.plano ? r : { ...r, implantacao: undefined }, ref }),
    onSuccess: () => setEtapa('enviado'),
    onError: (e) => setErro((e as Error).message),
  })
  function pedir(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    const e2 = errosAdesao(f); setErros(e2)
    const primeiro = (['nome', 'email', 'whatsapp', 'uf', 'consentimento'] as const).find((k) => e2[k])
    if (primeiro) {
      // Leva até o primeiro campo com erro, com o foco nele.
      const el = document.getElementById(`ad-${primeiro}`)
      el?.focus(); el?.scrollIntoView?.({ block: 'center' })
      return
    }
    enviar.mutate()
  }

  const passo = typeof etapa === 'number' ? PERGUNTAS[etapa] : null
  const respondida = passo ? (passo.multipla ? ((r[passo.id] as string[] | undefined)?.length ?? 0) > 0 : !!r[passo.id]) : false
  const avancar = () => setEtapa(typeof etapa === 'number' && etapa < PERGUNTAS.length - 1 ? etapa + 1 : 'relatorio')
  const p = dadosPlano(plano)

  return (
    <main className="ad">
      <div className="ad-coluna">
        <header className="ad-topo"><Sinal />{ref && <span className="ad-ref">Indicação {ref}</span>}<a className="voltar-site" href={ref ? `/?ref=${ref}` : '/'}><span aria-hidden="true">‹</span> Voltar ao site</a></header>

        {etapa === 'inicio' && (
          <section className="ad-inicio" aria-labelledby="ad-titulo">
            {busca.previa === 'usada' && <p className="ad-nota" role="status">Você já fez a prévia hoje neste aparelho. O próximo passo é o teste de 14 dias, com os dados do seu escritório e sem perder nada ao contratar.</p>}
            <h1 id="ad-titulo">Qual HiAdv combina com o seu escritório?</h1>
            <p>Cinco perguntas, menos de um minuto. No fim você vê o plano recomendado, o que ele inclui e pede a adesão. Quem libera o acesso é a equipe do HiAdv, pelo WhatsApp.</p>
            <button type="button" className="ad-botao ad-botao-claro" onClick={() => setEtapa(0)}>Começar</button>
            {fundador && <p className="ad-nota">Lançamento: restam {vagas.data} de 20 vagas de fundador.</p>}
          </section>
        )}

        {passo && typeof etapa === 'number' && (
          <section className="ad-cartao" aria-labelledby="ad-pergunta">
            <div className="ad-progresso" role="progressbar" aria-label="Progresso" aria-valuemin={1} aria-valuemax={PERGUNTAS.length} aria-valuenow={etapa + 1}>
              <span style={{ width: `${((etapa + 1) / PERGUNTAS.length) * 100}%` }} />
            </div>
            <p className="ad-contador">Pergunta {etapa + 1} de {PERGUNTAS.length}</p>
            <h2 id="ad-pergunta">{passo.titulo}</h2>
            {passo.dica && <p className="ad-dica">{passo.dica}</p>}
            <div className="ad-opcoes" role="group" aria-labelledby="ad-pergunta">
              {passo.opcoes.map((o) => {
                const marcado = passo.multipla ? ((r[passo.id] as string[] | undefined) ?? []).includes(o.valor) : r[passo.id] === o.valor
                return (
                  <button key={o.valor} type="button" className="ad-opcao" aria-pressed={marcado}
                    onClick={() => {
                      if (passo.multipla) setR({ ...r, [passo.id]: alternar(r[passo.id] as string[] | undefined, o.valor, passo.max) })
                      else { setR({ ...r, [passo.id]: o.valor }); setTimeout(avancar, 160) }
                    }}>
                    {o.rotulo}
                  </button>
                )
              })}
            </div>
            <div className="ad-navega">
              <button type="button" className="ad-voltar" onClick={() => setEtapa(etapa === 0 ? 'inicio' : etapa - 1)}>Voltar</button>
              {passo.multipla && <button type="button" className="ad-botao" disabled={!respondida} onClick={avancar}>{etapa === PERGUNTAS.length - 1 ? 'Ver meu plano' : 'Continuar'}</button>}
            </div>
          </section>
        )}

        {etapa === 'relatorio' && (
          <>
            <section className="ad-cartao ad-relatorio" aria-labelledby="ad-plano">
              <p className="ad-contador">Seu plano recomendado</p>
              <h2 id="ad-plano" className="ad-plano-nome">{dadosPlano(rec.plano).nome}</h2>
              <ul className="ad-motivos">{rec.motivos.map((m) => <li key={m}>{m}</li>)}</ul>
              {rec.plano === 'supremo' && rec.comecarCom && (
                <p className="ad-aviso">O Master é liberado quando a Sara Integrada ficar pronta. Você pode entrar na lista agora ou começar pelo {dadosPlano(rec.comecarCom).nome} e mudar depois.</p>
              )}
            </section>

            <section className="ad-cartao" aria-labelledby="ad-escolha">
              <h2 id="ad-escolha">Escolha o plano</h2>
              <div className="ad-planos" role="radiogroup" aria-labelledby="ad-escolha">
                {PLANOS_VISIVEIS.map((x) => (
                  <button key={x.id} type="button" role="radio" aria-checked={plano === x.id} className="ad-plano" onClick={() => setEscolhido(x.id)}>
                    <span className="ad-plano-topo"><strong>{x.nome}</strong>{x.id === rec.plano && <span className="ad-selo">Recomendado</span>}{x.emBreve && <span className="ad-selo ad-selo-claro">Em breve</span>}</span>
                    <span className="ad-preco">{x.aPartirDe && <small>a partir de </small>}{preco(fundador ? x.fundador : x.preco)}<small>/mês</small></span>
                    {fundador && x.fundador < x.preco && <span className="ad-depois">Fundador por 12 meses, depois {preco(x.preco)}</span>}
                    <span className="ad-resumo">{x.resumo}</span>
                  </button>
                ))}
              </div>
              <h3 className="ad-sub">O que o {p.nome} inclui</h3>
              <ul className="ad-inclui">{p.destaques.map((d) => <li key={d}>{d}</li>)}</ul>
              <p className="ad-dica">{p.limites}. Teste grátis de 90 dias com tudo liberado. Sem cartão para começar.</p>
              {p.id !== IMPLANTACAO.plano && <p className="ad-dica">A configuração é pelo Manual, no seu ritmo, e a migração da sua planilha de clientes é gratuita.</p>}
            </section>

            {p.id === IMPLANTACAO.plano && (
              <section className="ad-cartao" aria-labelledby="ad-implantacao">
                <h2 id="ad-implantacao">Como você quer começar?</h2>
                <div className="ad-planos" role="radiogroup" aria-labelledby="ad-implantacao">
                  <button type="button" role="radio" aria-checked={r.implantacao !== 'assistida'} className="ad-plano" onClick={() => setR({ ...r, implantacao: 'sozinho' })}>
                    <span className="ad-plano-topo"><strong>Implantar sozinho</strong></span>
                    <span className="ad-resumo">Siga o Manual em Configurações, no seu ritmo. Sem custo extra.</span>
                  </button>
                  <button type="button" role="radio" aria-checked={r.implantacao === 'assistida'} className="ad-plano" onClick={() => setR({ ...r, implantacao: 'assistida' })}>
                    <span className="ad-plano-topo"><strong>Implantação assistida</strong><span className="ad-selo">7 dias</span></span>
                    <span className="ad-preco">{preco(IMPLANTACAO.valor)}<small> uma vez</small></span>
                    <span className="ad-resumo">Opcional no Master. O fundador Deividy acompanha o escritório por 7 dias: configura, integra e treina a equipe, uma etapa por dia.</span>
                  </button>
                </div>
                {r.implantacao === 'assistida' && (
                  <>
                    <p className="ad-dica">{IMPLANTACAO.inclui}</p>
                    <ol className="ad-semanas">{IMPLANTACAO.etapas.map((s) => <li key={s.titulo}><strong>{s.titulo}</strong><ul>{s.itens.map((i) => <li key={i}>{i}</li>)}</ul></li>)}</ol>
                    <p className="ad-dica">Pagamento: {IMPLANTACAO.pagamento}. A mensalidade do plano é à parte.</p>
                  </>
                )}
              </section>
            )}

            <section className="ad-cartao" aria-labelledby="ad-dados">
              <h2 id="ad-dados">{p.emBreve ? `Entrar na lista do ${p.nome}` : 'Pedir adesão'}</h2>
              <p className="ad-dica">{p.emBreve ? `Avisamos você pelo WhatsApp assim que o ${p.nome} for liberado. Nada é cobrado agora.` : 'A equipe do HiAdv chama você pelo WhatsApp para liberar o acesso e ajudar na configuração.'}</p>
              <form className="ad-form" onSubmit={pedir} noValidate>
                <Field label="Nome completo" id="ad-nome" name="name" autoComplete="name" enterKeyHint="next" maxLength={160} value={f.nome} onChange={(e) => muda('nome', e.target.value)} error={erros.nome} />
                <Field label="E-mail" id="ad-email" name="email" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="next" autoComplete="email" maxLength={160} value={f.email} onChange={(e) => muda('email', e.target.value)} error={erros.email} />
                <Field label="WhatsApp" id="ad-whatsapp" name="tel" type="tel" inputMode="tel" autoComplete="tel" enterKeyHint="next" maxLength={20} placeholder="(49) 99999-0000" value={f.whatsapp} onChange={(e) => muda('whatsapp', mascaraWhatsapp(e.target.value))} error={erros.whatsapp} />
                <div className="ad-duas">
                  <Field label="OAB (opcional)" maxLength={20} placeholder="SC 12.345" value={f.oab} onChange={(e) => setF({ ...f, oab: e.target.value })} />
                  <Field label="Escritório (opcional)" maxLength={160} value={f.escritorio} onChange={(e) => setF({ ...f, escritorio: e.target.value })} />
                </div>
                <div className="ad-duas ad-cidade">
                  <Field label="Cidade (opcional)" maxLength={80} value={f.cidade} onChange={(e) => setF({ ...f, cidade: e.target.value })} />
                  <Field label="UF" id="ad-uf" maxLength={2} autoCapitalize="characters" value={f.uf} onChange={(e) => muda('uf', e.target.value.toUpperCase())} error={erros.uf} />
                </div>
                <label className="ad-consent" data-erro={erros.consentimento ? '' : undefined}>
                  <input type="checkbox" id="ad-consentimento" checked={f.consentimento} onChange={(e) => muda('consentimento', e.target.checked)}
                    aria-invalid={erros.consentimento ? 'true' : undefined} aria-describedby={erros.consentimento ? 'ad-consentimento-erro' : undefined} />
                  <span>Concordo que o HiAdv use estes dados só para falar comigo sobre a adesão, como explica a <a href="/privacidade/" target="_blank" rel="noopener">Política de Privacidade</a>.</span>
                </label>
                {erros.consentimento && <p className="ad-erro" id="ad-consentimento-erro" role="alert">{erros.consentimento}</p>}
                {erro && <p className="ad-erro" role="alert">{erro}</p>}
                <div className="ad-navega">
                  <button type="button" className="ad-voltar" onClick={() => setEtapa(PERGUNTAS.length - 1)}>Voltar</button>
                  <button type="submit" className="ad-botao" disabled={enviar.isPending}>{enviar.isPending ? 'Enviando…' : p.emBreve ? 'Entrar na lista' : 'Pedir adesão'}</button>
                </div>
              </form>
            </section>
          </>
        )}

        {etapa === 'enviado' && (
          <section className="ad-inicio" aria-labelledby="ad-ok" role="status">
            <h1 id="ad-ok">{p.emBreve ? 'Você está na lista.' : 'Pedido recebido.'}</h1>
            <p>{p.emBreve ? `Assim que o ${p.nome} for liberado, avisamos você pelo WhatsApp.` : 'Em breve a equipe do HiAdv chama você pelo WhatsApp para liberar o acesso. Se preferir, fale agora.'}</p>
            <a className="ad-botao ad-botao-claro" href={`https://wa.me/55${WHATSAPP_HIADV}?text=${encodeURIComponent(`Olá! Acabei de pedir ${p.emBreve ? `para entrar na lista do ${p.nome}` : `a adesão ao plano ${p.nome}`} do HiAdv.`)}`} target="_blank" rel="noopener noreferrer">Falar no WhatsApp</a>
          </section>
        )}

        <footer className="ad-rodape">HiAdv · gestão para escritórios de advocacia · hiadvofc@gmail.com</footer>
      </div>
    </main>
  )
}
