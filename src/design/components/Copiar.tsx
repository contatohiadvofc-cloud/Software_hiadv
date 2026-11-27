import { copiarTexto } from '../../data/processos'
import { useToast } from './Toast'

/** Botão "Copiar" de 44px ao lado de um dado (CNJ, telefone, CPF). */
export function Copiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const toast = useToast()
  return (
    <button type="button" className="copiar" aria-label={`Copiar ${rotulo}`}
      onClick={async () => toast(await copiarTexto(texto) ? `${rotulo[0].toUpperCase()}${rotulo.slice(1)} copiado.` : 'Não deu para copiar. Selecione e copie.')}>
      Copiar
    </button>
  )
}
