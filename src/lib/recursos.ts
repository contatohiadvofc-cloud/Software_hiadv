/**
 * Recursos congelados (reposicionamento do HiAdv: núcleo = intimações, prazos, casos/tarefas,
 * financeiro básico e Meu Processo). O código continua no repositório; só fica fora do app.
 *
 * Para reativar um recurso, mude a chave para `true` e rode build + testes
 * (os e2e marcados com test.skip "congelado" voltam a valer).
 */

/** Recrutamento/RH: telas Recrutamento, Convites, Vaga pública, Resposta do candidato e manuais ligados. Reativar: mudar para true. */
export const RECURSO_RECRUTAMENTO = false

/** Chamadas de voz/vídeo nas Conversas (iniciar, gravar, compartilhar tela, aviso de chamada recebida). Reativar: mudar para true. */
export const RECURSO_CHAMADAS = false

/** Rotas que somem quando o recurso está congelado. */
export function rotaCongelada(caminho: string): boolean {
  if (!RECURSO_RECRUTAMENTO && (/^\/recrutamento(\/|$)/.test(caminho) || /^\/vagas\//.test(caminho) || /^\/resposta\//.test(caminho))) return true
  return false
}
