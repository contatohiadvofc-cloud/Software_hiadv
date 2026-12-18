import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useApi, useSessao } from '../lib/contexto'
import { Button } from '../design/components/Button'
import { Carregando } from '../design/components/Carregando'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { useToast } from '../design/components/Toast'
import { MODELO_PADRAO, TEXTO_MODELO, validarChaveConversapp, validarLembretes, type Provedor } from '../data/lembretes'

/**
 * Configurações › Lembretes ao cliente. O Meu Processo lembra sozinho (7 dias, véspera e no dia).
 * O WhatsApp só sai com o modelo aprovado pela Meta, com o Gestor ligando aqui e o cliente aceitando no app.
 * Sai pelo Conversapp (quem já atende por lá) ou direto pela Meta (conector WhatsApp em Integrações).
 */
export function LembretesCliente() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const q = useQuery({ queryKey: ['lembretes-config', perfil?.escritorioId], queryFn: () => api.lembretesConfig(), enabled: !!perfil })
  const [modelo, setModelo] = useState(MODELO_PADRAO)
  const [provedor, setProvedor] = useState<Provedor>('conversapp')
  const [canal, setCanal] = useState('')
  const [chave, setChave] = useState('')
  const [confirmo, setConfirmo] = useState(false)
  const [verTexto, setVerTexto] = useState(false)
  useEffect(() => { if (q.data) { setModelo(q.data.modelo); setProvedor(q.data.provedor); setCanal(q.data.conversappCanal ?? '') } }, [q.data])
  const atualizar = () => qc.invalidateQueries({ queryKey: ['lembretes-config'] })
  const salvar = useMutation({
    mutationFn: (whatsapp: boolean) => api.salvarLembretesConfig({ whatsapp, modelo, idioma: q.data?.idioma ?? 'pt_BR', confirmo, provedor, canal }),
    onSuccess: (_, whatsapp) => { toast(whatsapp ? 'Lembretes pelo WhatsApp ligados.' : 'Lembretes pelo WhatsApp desligados.'); setConfirmo(false); atualizar() },
    onError: (e) => toast((e as Error).message),
  })
  const guardarChave = useMutation({
    mutationFn: () => api.salvarChaveConversapp(chave),
    onSuccess: () => { toast(chave.trim() ? 'Chave do Conversapp guardada.' : 'Chave do Conversapp apagada.'); setChave(''); atualizar() },
    onError: (e) => toast((e as Error).message),
  })
  if (q.isLoading) return <Carregando painel texto="Carregando…" />
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />
  const c = q.data
  const meuProcesso = <p className="cfg-linha"><span className="cfg-estado" data-ok="sim">Meu Processo: lembrete 7 dias antes, na véspera e no dia</span></p>
  if (!c) return <div className="hv-panel-body lembretes-cfg">{meuProcesso}<Empty title="Lembretes pelo WhatsApp ainda não ativados no servidor." /></div>
  const erro = validarLembretes({ whatsapp: true, modelo, idioma: c.idioma, confirmo, provedor, canal })
    ?? (provedor === 'conversapp' && !c.conversappFinal ? 'Guarde a chave da API do Conversapp.' : null)
    ?? (provedor === 'meta' && !c.whatsappConectado ? 'Ligue o WhatsApp em Integrações.' : null)
  const via = c.provedor === 'conversapp' ? 'pelo Conversapp' : 'direto pela Meta'
  return (
    <div className="hv-panel-body lembretes-cfg">
      {meuProcesso}
      <p className="cfg-linha">
        <span className="cfg-estado" data-ok={c.whatsapp ? 'sim' : 'nao'}>{c.whatsapp ? `WhatsApp ligado ${via} (modelo ${c.modelo})` : 'WhatsApp desligado'}</span>
        {c.whatsapp && <span className="muted num">{c.clientesAceitaram} {c.clientesAceitaram === 1 ? 'cliente aceitou' : 'clientes aceitaram'} · {c.enviados30d} enviados em 30 dias{c.falhas30d ? ` · ${c.falhas30d} falharam` : ''}</span>}
      </p>
      {c.whatsapp ? (
        <Button variant="secondary" loading={salvar.isPending} onClick={() => salvar.mutate(false)}>Desligar o WhatsApp</Button>
      ) : (
        <>
          <p className="muted">Vai só para quem aceitar no Meu Processo, com o modelo aprovado pela Meta (categoria Utilidade). Sem CID, laudo ou número do processo.</p>
          <fieldset className="lembretes-via">
            <legend>Enviar por</legend>
            <label className="alternar hv-check"><input type="radio" name="lem-via" checked={provedor === 'conversapp'} onChange={() => setProvedor('conversapp')} /> Conversapp (mesmo número do atendimento)</label>
            <label className="alternar hv-check"><input type="radio" name="lem-via" checked={provedor === 'meta'} onChange={() => setProvedor('meta')} /> WhatsApp oficial ligado no HiAdv</label>
          </fieldset>
          {provedor === 'conversapp' ? (
            <>
              <div className="hv-field">
                <label htmlFor="lem-chave">Chave da API do Conversapp</label>
                <div className="lembretes-chave">
                  <input id="lem-chave" className="hv-input" type="password" autoComplete="off" value={chave} placeholder={c.conversappFinal ? `Guardada (…${c.conversappFinal})` : 'Cole a chave'} onChange={(e) => setChave(e.target.value)} />
                  <Button variant="secondary" disabled={!chave.trim() || !!validarChaveConversapp(chave)} loading={guardarChave.isPending} onClick={() => guardarChave.mutate()}>Guardar chave</Button>
                </div>
              </div>
              <div className="hv-field">
                <label htmlFor="lem-canal">Canal (número) no Conversapp</label>
                <input id="lem-canal" className="hv-input" value={canal} autoCapitalize="none" spellCheck={false} placeholder="código do número, ex.: bdfc75a9-…" onChange={(e) => setCanal(e.target.value)} />
              </div>
            </>
          ) : !c.whatsappConectado && <p className="muted">Ligue antes o WhatsApp do escritório. <Link to="/integracoes">Abrir Integrações</Link></p>}
          <button type="button" className="hv-link" aria-expanded={verTexto} onClick={() => setVerTexto(!verTexto)}>{verTexto ? 'Esconder o texto do modelo' : 'Ver o texto do modelo para aprovar'}</button>
          {verTexto && <pre className="lembretes-modelo">{TEXTO_MODELO}</pre>}
          <div className="hv-field">
            <label htmlFor="lem-modelo">Nome do modelo aprovado</label>
            <input id="lem-modelo" className="hv-input" value={modelo} autoCapitalize="none" spellCheck={false} onChange={(e) => setModelo(e.target.value)} />
          </div>
          <label className="alternar hv-check"><input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} /> O modelo já está aprovado pela Meta</label>
          <Button disabled={!!erro} loading={salvar.isPending} onClick={() => salvar.mutate(true)}>Ligar o WhatsApp</Button>
        </>
      )}
    </div>
  )
}
