import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useApi } from '../lib/contexto'
import { contratoFechadoEm, type Ficha } from '../data/ficha'
import { dataTela } from '../data/publicacoes'
import { diaSP } from '../data/seuDia'
import { separarCodigoNome } from '../data/clientes'
import { usePodeTela } from '../lib/podeTela'
import { Button } from '../design/components/Button'
import { CampoData } from '../design/components/CampoData'
import { useToast } from '../design/components/Toast'
import { GerarDocumentoDialog } from './GerarDocumento'
import { NovoHonorarioDialog } from './Financeiro'

/** Botão do topo da ficha: abre os passos do contrato ou mostra a data em que foi fechado. */
export function BotaoContrato({ f, aberto, aoAlternar }: { f: Ficha; aberto: boolean; aoAlternar: () => void }) {
  const pode = usePodeTela()
  const fechado = contratoFechadoEm(f.historico)
  if (!pode('casos', 'editar') && !pode('financeiro', 'criar')) return fechado ? <span className="hv-badge" data-tone="success">Contrato fechado em {dataTela(fechado)}</span> : null
  if (fechado) return <button type="button" className="hv-badge ficha-contrato-selo" data-tone="success" aria-expanded={aberto} aria-controls="ficha-contrato" onClick={aoAlternar}>Contrato fechado em {dataTela(fechado)}</button>
  return <Button size="sm" aria-expanded={aberto} aria-controls="ficha-contrato" onClick={aoAlternar}>Fechar contrato</Button>
}

/** hiadv69: os três passos do contrato a partir do caso: gerar o documento, lançar o honorário e registrar a data. */
export function FecharContrato({ f, aoMudar, aoFechar }: { f: Ficha; aoMudar: () => void; aoFechar: () => void }) {
  const api = useApi()
  const toast = useToast()
  const pode = usePodeTela()
  const fechado = contratoFechadoEm(f.historico)
  const hoje = diaSP(new Date())
  const [data, setData] = useState(hoje)
  const [doc, setDoc] = useState(false)
  const [hon, setHon] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const cliente = f.clienteId ? { id: f.clienteId, nome: separarCodigoNome(f.cliente).nome } : null
  const registrar = useMutation({
    mutationFn: (d: string | null) => api.fecharContratoCaso(f.id, d),
    onSuccess: (_r, d) => {
      setErro(null); aoMudar()
      if (d) toast(`Contrato fechado em ${dataTela(d)}.`, 'neutral', { rotulo: 'Desfazer', fazer: () => registrar.mutate(null) })
      else toast('Registro desfeito.')
    },
    onError: (e) => setErro((e as Error).message),
  })
  return (
    <section id="ficha-contrato" aria-labelledby="ficha-contrato-titulo" className="ficha-contrato">
      <div className="ficha-secao-cabeca">
        <h3 id="ficha-contrato-titulo">Fechar contrato</h3>
        <Button size="sm" variant="ghost" onClick={aoFechar}>Recolher</Button>
      </div>
      <ol className="ficha-contrato-passos">
        <li>
          <div><strong>Gerar o contrato</strong><span className="muted">Do modelo da Biblioteca, com os dados do cliente e deste caso.</span></div>
          <Button size="sm" variant="secondary" disabled={!cliente} onClick={() => setDoc(true)}>Gerar contrato</Button>
        </li>
        {pode('financeiro', 'criar') && (
          <li>
            <div><strong>Lançar o honorário</strong><span className="muted">Já ligado a este caso.</span></div>
            <Button size="sm" variant="secondary" disabled={!cliente} onClick={() => setHon(true)}>Lançar honorário</Button>
          </li>
        )}
        {pode('casos', 'editar') && (
          <li>
            <div><strong>{fechado ? `Fechado em ${dataTela(fechado)}` : 'Registrar no caso'}</strong><span className="muted">{fechado ? 'Aparece na linha do tempo.' : 'A data entra na linha do tempo.'}</span></div>
            {fechado
              ? <Button size="sm" variant="ghost" loading={registrar.isPending} onClick={() => registrar.mutate(null)}>Desfazer registro</Button>
              : (
                <form className="ficha-check-form" onSubmit={(e) => { e.preventDefault(); if (data) registrar.mutate(data) }}>
                  <label htmlFor="contrato-data">Data da assinatura</label>
                  <CampoData id="contrato-data" valor={data} max={hoje} obrigatorio aoMudar={setData} />
                  <Button size="sm" type="submit" loading={registrar.isPending} disabled={!data}>Contrato fechado</Button>
                </form>
              )}
          </li>
        )}
      </ol>
      {!cliente && <p className="hv-hint">Ligue um cliente ao caso para gerar o contrato e lançar o honorário.</p>}
      {erro && <p className="hv-error" role="alert">{erro}</p>}
      {cliente && <GerarDocumentoDialog aberto={doc} aoFechar={() => setDoc(false)} cliente={cliente} caso={f.id} titulo="Gerar contrato" />}
      {cliente && <NovoHonorarioDialog aberto={hon} aoFechar={() => setHon(false)} cliente={cliente} caso={f.id} />}
    </section>
  )
}
