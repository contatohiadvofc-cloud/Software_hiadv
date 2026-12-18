// Meu Processo de demonstração: cliente fictício, nada é salvo.
import type { MpApi, MpInicio, MpMensagem } from './dados'

const dias = (n: number, h = 14, m = 30) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(h, m, 0, 0); return d.toISOString() }

/** Respostas de exemplo da equipe, só na demonstração. No uso real quem responde é a equipe do escritório. */
export function respostaDemo(texto: string): string {
  const t = texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const tem = (...p: string[]) => p.some((x) => t.includes(x))
  if (tem('agencia', 'endereco', 'onde fica', 'local', 'onde e')) return 'A perícia é na Agência do INSS de Joaçaba, Rua Getúlio Vargas, 100. O endereço e a data também ficam no topo da tela inicial, em "Próximos compromissos". Chegue com 30 minutos de antecedência.'
  if (tem('pericia', 'medico', 'levar')) return 'Na perícia, leve documento com foto, a carteira de trabalho e todos os exames, laudos e atestados. Dois dias antes a gente conversa com você para explicar como funciona.'
  if (tem('raio', 'exame', 'documento', 'foto', 'laudo', 'enviar')) return 'Pode mandar pela aba Documentos: toque no pedido "Exame de raio-X do joelho", tire a foto ou escolha o PDF. O app avisa se a foto ficou escura ou tremida.'
  if (tem('quanto', 'valor', 'dinheiro', 'receber', 'pagamento')) return 'Valores só depois da decisão e dos cálculos. Assim que houver uma posição, ela aparece aqui nas novidades e a equipe explica com calma.'
  if (tem('demora', 'quando', 'prazo', 'tempo', 'andamento')) return 'O processo está na etapa 3 de 6, aguardando a perícia. Cada novidade aparece aqui assim que a equipe confere.'
  if (tem('obrigad', 'valeu', 'ok', 'certo', 'beleza')) return 'Por nada, Rita! Qualquer dúvida, é só escrever aqui.'
  if (tem('oi', 'ola', 'bom dia', 'boa tarde', 'boa noite')) return 'Oi, Rita! Tudo bem? Em que podemos ajudar?'
  return 'Recebemos a sua mensagem, Rita. A equipe responde por aqui no horário de atendimento.'
}

export function criarMpDemo(): MpApi {
  const inicio: MpInicio = {
    escritorio: { nome: 'Silva & Prado Advocacia', whatsapp: '49999990000', cidade: 'Joaçaba/SC' },
    cliente: 'Rita',
    casos: [{ area: 'Auxílio-acidente', fase: 'Aguardando a perícia', etapa: 3, etapas: 6, desde: dias(-12).slice(0, 10), concluido: false }],
    compromissos: [{ tipo: 'Perícia', quando: dias(7), local: 'Agência do INSS de Joaçaba, Rua Getúlio Vargas, 100' }],
    atualizacoes: [
      { id: 'u1', titulo: 'Sua perícia foi marcada', texto: 'A perícia é no dia indicado acima. Leve documento com foto e todos os exames e atestados que tiver. Dois dias antes, a equipe vai conversar com você para explicar como funciona.', em: dias(0, 9, 10), lida: false },
      { id: 'u2', titulo: 'O INSS foi chamado a responder', texto: 'O processo foi enviado ao INSS para ele se manifestar. É uma etapa normal e não depende de nada da sua parte agora.', em: dias(-6, 16, 2), lida: true },
      { id: 'u3', titulo: 'Seu processo foi aberto na Justiça', texto: 'O seu pedido foi registrado na Justiça e já tem número de processo. A partir de agora, as novidades aparecem aqui.', em: dias(-12, 11, 40), lida: true },
    ],
    pendencias: [{ id: 'p1', titulo: 'Exame de raio-X do joelho', detalhe: 'Pode ser foto legível do laudo, frente e verso.', status: 'aberta', motivo: null, prazo: dias(5).slice(0, 10), arquivos: 0 }],
    naoLidas: 1,
    expiraEm: dias(80),
  }
  const msgs: MpMensagem[] = [
    { id: 'm1', autor: 'cliente', texto: 'Boa tarde! Preciso levar alguma coisa na perícia?', em: dias(-1, 15, 12) },
    { id: 'm2', autor: 'equipe', texto: 'Oi, Rita! Leve documento com foto, a carteira de trabalho e todos os exames. Dois dias antes a gente conversa com você.', em: dias(-1, 15, 40) },
  ]
  const lembretes = { disponivel: true, temTelefone: true, whatsapp: false }
  return {
    async lembretes() { return { ...lembretes } },
    async aceitarLembretes(whatsapp) { lembretes.whatsapp = whatsapp },
    async inicio() { return structuredClone(inicio) },
    async lidas(ids) { for (const a of inicio.atualizacoes) if (ids.includes(a.id)) a.lida = true },
    async mensagens() { inicio.naoLidas = 0; return msgs.map((m) => ({ ...m })) },
    async enviar(texto) {
      const t = texto.trim(); if (!t) return; if (t.length > 2000) throw new Error('A mensagem precisa ter até 2.000 caracteres.')
      msgs.push({ id: `m${Date.now()}`, autor: 'cliente', texto: t, em: new Date().toISOString() })
      msgs.push({ id: `m${Date.now()}r`, autor: 'equipe', texto: respostaDemo(t), em: new Date(Date.now() + 1000).toISOString() })
    },
    async enviarDocumento(id, arquivos) {
      const p = inicio.pendencias.find((x) => x.id === id); if (!p || !arquivos.length) throw new Error('Escolha ao menos uma foto ou arquivo.')
      p.status = 'enviada'; p.motivo = null; p.arquivos += arquivos.length
    },
  }
}
