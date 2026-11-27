import { useEffect, useState } from 'react'
import { onlineManager, useIsMutating } from '@tanstack/react-query'

/** Faixa de uma linha quando a internet cai (empurra o conteúdo, não cobre o topo). O detalhe aparece ao tocar. */
export function AvisoSemInternet() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine) && onlineManager.isOnline())
  const [voltou, setVoltou] = useState(false)
  const [detalhe, setDetalhe] = useState(false)
  const pendentes = useIsMutating()
  useEffect(() => {
    const mudar = (on: boolean) => {
      setOnline((antes) => { if (on && !antes) { setVoltou(true); setTimeout(() => setVoltou(false), 3500) } return on })
      onlineManager.setOnline(on)
    }
    if (!navigator.onLine) mudar(false)
    const off = () => mudar(false), on = () => mudar(true)
    addEventListener('offline', off); addEventListener('online', on)
    return () => { removeEventListener('offline', off); removeEventListener('online', on) }
  }, [])
  if (online && !voltou) return null
  if (online) return <div className="sem-net" role="status" data-voltou>Internet de volta. Tudo sincronizado.</div>
  return (
    <div className="sem-net" role="status">
      <span>Sem internet. Mostrando dados salvos{pendentes ? ` · ${pendentes} para enviar` : ''}.</span>
      <button type="button" aria-expanded={detalhe} onClick={() => setDetalhe((v) => !v)}>{detalhe ? 'Ocultar' : 'Detalhes'}</button>
      {detalhe && (
        <p className="sem-net-detalhe">
          Você vê o último estado guardado neste aparelho. {pendentes
            ? `${pendentes === 1 ? '1 alteração será enviada' : `${pendentes} alterações serão enviadas`} quando a conexão voltar.`
            : 'O que você salvar agora é enviado quando a conexão voltar.'}
        </p>
      )}
    </div>
  )
}
