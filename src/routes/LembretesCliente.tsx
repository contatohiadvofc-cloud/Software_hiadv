import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useApi, useSessao } from '../lib/contexto'
import { Button } from '../design/components/Button'
import { Carregando } from '../design/components/Carregando'
import { Empty } from '../design/components/Empty'
import { ErrorState } from '../design/components/ErrorState'
import { useToast } from '../design/components/Toast'
import { MODELO_PADRAO, TEXTO_MODELO, validarLembretes } from '../data/lembretes'

/**
 * Configurações › Lembretes ao cliente. O Meu Processo lembra sozinho (7 dias, véspera e no dia).
 * O WhatsApp só sai com o modelo aprovado pela Meta, com o Gestor ligando aqui e o cliente aceitando no app.
 */
export function LembretesCliente() {
  const api = useApi()
  const qc = useQueryClient()
  const toast = useToast()
  const { perfil } = useSessao()
  const q = useQuery({ queryKey: ['lembretes-config', perfil?.escritorioId], queryFn: () => api.lembretesConfig(), enabled: !!perfil })
  const [modelo, setModelo] = useState(MODELO_PADRAO)
  const [confirmo, setConfirmo] = useState(false)
  const [verTexto, setVerTexto] = useState(false)
  useEffect(() => { if (q.data) setModelo(q.data.modelo) }, [q.data])
  const salvar = useMutation({
    mutationFn: (whatsapp: boolean) => api.salvarLembretesConfig({ whatsapp, modelo, idioma: q.data?.idioma ?? 'pt_BR', confirmo }),
    onSuccess: (_, whatsapp) => { toast(whatsapp ? 'Lembretes pelo WhatsApp ligados.' : 'Lembretes pelo WhatsApp desligados.'); setConfirmo(false); qc.invalidateQueries({ queryKey: ['lembretes-config'] }) },
    onError: (e) => toast((e as Error).message),
  })
  if (q.isLoading) return <Carregando painel texto="Carregando…" />
  if (q.isError) return <ErrorState onRetry={() => q.refetch()} />
  const c = q.data
  const meuProcesso = <p className="cfg-linha"><span className="cfg-estado" data-ok="sim">Meu Processo: lembrete 7 dias antes, na véspera e no dia</span></p>
  if (!c) return <div className="hv-panel-body lembretes-cfg">{meuProcesso}<Empty title="Lembretes pelo WhatsApp ainda não ativados no servidor." /></div>
  const erro = validarLembretes({ whatsapp: true, modelo, idioma: c.idioma, confirmo })
  return (
    <div className="hv-panel-body lembretes-cfg">
      {meuProcesso}
      <p className="cfg-linha">
        <span className="cfg-estado" data-ok={c.whatsapp ? 'sim' : 'nao'}>{c.whatsapp ? `WhatsApp ligado (modelo ${c.modelo})` : 'WhatsApp desligado'}</span>
        {c.whatsapp && <span className="muted num">{c.clientesAceitaram} {c.clientesAceitaram === 1 ? 'cliente aceitou' : 'clientes aceitaram'} · {c.enviados30d} enviados em 30 dias{c.falhas30d ? ` · ${c.falhas30d} falharam` : ''}</span>}
      </p>
      {!c.whatsappConectado && !c.whatsapp ? (
        <p className="muted">Para lembrar também pelo WhatsApp, ligue antes o WhatsApp do escritório. <Link to="/integracoes">Abrir Integrações</Link></p>
      ) : c.whatsapp ? (
        <Button variant="secondary" loading={salvar.isPending} onClick={() => salvar.mutate(false)}>Desligar o WhatsApp</Button>
      ) : (
        <>
          <p className="muted">Vai só para quem aceitar no Meu Processo, com o modelo aprovado pela Meta (categoria Utilidade). Sem CID, laudo ou número do processo.</p>
          <button type="button" className="hv-link" aria-expanded={verTexto} onClick={() => setVerTexto(!verTexto)}>{verTexto ? 'Esconder o texto do modelo' : 'Ver o texto para cadastrar na Meta'}</button>
          {verTexto && <pre className="lembretes-modelo">{TEXTO_MODELO}</pre>}
          <div className="hv-field">
            <label htmlFor="lem-modelo">Nome do modelo na Meta</label>
            <input id="lem-modelo" className="hv-input" value={modelo} autoCapitalize="none" spellCheck={false} onChange={(e) => setModelo(e.target.value)} />
          </div>
          <label className="alternar hv-check"><input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} /> O modelo já está aprovado pela Meta</label>
          <Button disabled={!!erro} loading={salvar.isPending} onClick={() => salvar.mutate(true)}>Ligar o WhatsApp</Button>
        </>
      )}
    </div>
  )
}
