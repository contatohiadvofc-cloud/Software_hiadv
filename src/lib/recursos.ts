/**
 * Recursos congelados (reposicionamento do HiAdv: núcleo = intimações, prazos, casos/tarefas,
 * financeiro básico e Meu Processo). O código continua no repositório; só fica fora do app.
 *
 * Para reativar um recurso, mude a chave para `true` e rode build + testes
 * (os e2e marcados com test.skip "congelado" voltam a valer).
 */

/** Recrutamento/RH: telas Recrutamento, Convites, Vaga pública, Resposta do candidato e manuais ligados. Reativar: mudar para true. */
export const RECURSO_RECRUTAMENTO = false

/** Chamadas de voz internas nas Conversas (só para quem tem acesso ao HiAdv), com aviso de chamada recebida. Ligadas em 30/11/2026. */
export const RECURSO_CHAMADAS = true

/** Vídeo nas chamadas (câmera, compartilhar tela, gravar, janela flutuante). Desligado por decisão de 30/11/2026: só voz. */
export const RECURSO_VIDEO = false

/** Rotas que somem quando o recurso está congelado. */
export function rotaCongelada(caminho: string): boolean {
  if (!RECURSO_RECRUTAMENTO && (/^\/recrutamento(\/|$)/.test(caminho) || /^\/vagas\//.test(caminho) || /^\/resposta\//.test(caminho))) return true
  return false
}
