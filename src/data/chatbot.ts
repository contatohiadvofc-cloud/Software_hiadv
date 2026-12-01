// Chatbot de primeiro atendimento (Sênior): roteiro declarativo, sem código e sem IA.
// O roteiro é só dados (perguntas, opções e para onde cada resposta leva), conferido por validarRoteiro
// antes de salvar (regra 3: nada executável). As frases de ética da OAB são fixas e entram sempre.

export type CampoLead = 'nome' | 'assunto' | 'area' | 'nenhum'
export type Opcao = { rotulo: string; proximo: string }
export type Passo = {
  id: string
  pergunta: string
  /** texto: resposta livre; opcoes: botões; fim: encerra e passa ao responsável. */
  tipo: 'texto' | 'opcoes' | 'fim'
  /** Onde a resposta é guardada no atendimento. */
  campo: CampoLead
  opcoes?: Opcao[]
  /** Próximo passo para respostas livres. */
  proximo?: string
}
export type Roteiro = { versao: 1; inicio: string; passos: Passo[]; /** Ligado no WhatsApp (só leitura; vem do servidor). */ ativo?: boolean }

/** Frases que o chatbot sempre diz e que o escritório não pode tirar (sem promessa de resultado). */
export const FRASE_ABERTURA = 'Este é o atendimento automático do escritório. Um advogado vai analisar o seu caso pessoalmente.'
export const FRASE_FINAL = 'Obrigado! Um advogado da equipe vai analisar as informações e falar com você. Não é possível dizer agora se há direito ao benefício nem valores.'

/** Palavras que soam como promessa e não podem aparecer nas perguntas. */
const PROMESSAS = /\b(garant\w*|com certeza|100\s?%|certeza de ganhar|vai ganhar|ganho certo|sem risco|aprovad[oa] na hora)\b/i

export const LIMITES = { passos: 20, opcoes: 6, pergunta: 400, rotulo: 40 }

export const ROTEIRO_PADRAO: Roteiro = {
  versao: 1,
  inicio: 'nome',
  passos: [
    { id: 'nome', pergunta: 'Para começar, qual é o seu nome completo?', tipo: 'texto', campo: 'nome', proximo: 'assunto' },
    { id: 'assunto', pergunta: 'Sobre o que você quer falar?', tipo: 'opcoes', campo: 'area', opcoes: [
      { rotulo: 'Acidente ou doença', proximo: 'relato' },
      { rotulo: 'Aposentadoria', proximo: 'relato' },
      { rotulo: 'BPC/LOAS', proximo: 'relato' },
      { rotulo: 'Outro assunto', proximo: 'relato' },
    ] },
    { id: 'relato', pergunta: 'Conte em poucas palavras o que aconteceu e quando.', tipo: 'texto', campo: 'assunto', proximo: 'documentos' },
    { id: 'documentos', pergunta: 'Você tem laudos, exames ou atestados?', tipo: 'opcoes', campo: 'nenhum', opcoes: [
      { rotulo: 'Sim, tenho', proximo: 'fim' },
      { rotulo: 'Ainda não', proximo: 'fim' },
    ] },
    { id: 'fim', pergunta: 'Se quiser, já pode mandar fotos dos documentos por aqui.', tipo: 'fim', campo: 'nenhum' },
  ],
}

/** Confere o roteiro inteiro. Devolve a lista de problemas (vazia = pode salvar). O servidor confere de novo. */
export function validarRoteiro(r: Roteiro): string[] {
  const erros: string[] = []
  if (!r || r.versao !== 1 || !Array.isArray(r.passos)) return ['Roteiro inválido.']
  if (!r.passos.length) return ['Inclua ao menos uma pergunta.']
  if (r.passos.length > LIMITES.passos) erros.push(`Até ${LIMITES.passos} perguntas.`)
  const ids = new Set<string>()
  for (const p of r.passos) {
    if (!/^[a-z0-9_]{1,30}$/.test(p.id)) erros.push(`Identificador inválido: "${p.id}".`)
    if (ids.has(p.id)) erros.push(`Identificador repetido: "${p.id}".`)
    ids.add(p.id)
  }
  if (!ids.has(r.inicio)) erros.push('Escolha a primeira pergunta.')
  for (const p of r.passos) {
    const nome = `"${p.id}"`
    const t = (p.pergunta ?? '').trim()
    if (t.length < 3 || t.length > LIMITES.pergunta) erros.push(`${nome}: pergunta com 3 a ${LIMITES.pergunta} letras.`)
    if (PROMESSAS.test(t)) erros.push(`${nome}: tire a promessa de resultado.`)
    if (/<[a-z/!]|\{\{|\$\{|javascript:/i.test(t)) erros.push(`${nome}: use só texto.`)
    if (!['texto', 'opcoes', 'fim'].includes(p.tipo)) erros.push(`${nome}: tipo inválido.`)
    if (!['nome', 'assunto', 'area', 'nenhum'].includes(p.campo)) erros.push(`${nome}: campo inválido.`)
    if (p.tipo === 'texto' && (!p.proximo || !ids.has(p.proximo))) erros.push(`${nome}: escolha a próxima pergunta.`)
    if (p.tipo === 'opcoes') {
      const ops = p.opcoes ?? []
      if (ops.length < 2 || ops.length > LIMITES.opcoes) erros.push(`${nome}: de 2 a ${LIMITES.opcoes} opções.`)
      for (const o of ops) {
        const rot = (o.rotulo ?? '').trim()
        if (!rot || rot.length > LIMITES.rotulo) erros.push(`${nome}: opção com 1 a ${LIMITES.rotulo} letras.`)
        if (!ids.has(o.proximo)) erros.push(`${nome}: a opção "${rot}" precisa levar a outra pergunta.`)
      }
    }
  }
  if (!r.passos.some((p) => p.tipo === 'fim')) erros.push('Inclua um passo final, que passa o atendimento à equipe.')
  if (!erros.length && temCiclo(r)) erros.push('O roteiro volta para uma pergunta já feita. Ajuste para sempre seguir até o final.')
  return [...new Set(erros)]
}

/** Há caminho que nunca chega ao fim (volta a um passo já visitado)? */
function temCiclo(r: Roteiro): boolean {
  const mapa = new Map(r.passos.map((p) => [p.id, p]))
  const seguintes = (p: Passo) => (p.tipo === 'texto' ? [p.proximo!] : p.tipo === 'opcoes' ? (p.opcoes ?? []).map((o) => o.proximo) : [])
  const estado = new Map<string, 1 | 2>()
  const visitar = (id: string): boolean => {
    if (estado.get(id) === 1) return true
    if (estado.get(id) === 2) return false
    estado.set(id, 1)
    const p = mapa.get(id)
    if (p && seguintes(p).some(visitar)) return true
    estado.set(id, 2)
    return false
  }
  return visitar(r.inicio)
}

export type Fala = { quem: 'bot' | 'pessoa'; texto: string }
export type Simulacao = { falas: Fala[]; respostas: Partial<Record<CampoLead, string>>; terminou: boolean; aguardando: Passo | null }

/** Roda o roteiro com as respostas dadas, sem enviar nada. Opções aceitam o número ou o texto do botão. */
export function simularRoteiro(r: Roteiro, entradas: string[]): Simulacao {
  const mapa = new Map(r.passos.map((p) => [p.id, p]))
  const falas: Fala[] = [{ quem: 'bot', texto: FRASE_ABERTURA }]
  const respostas: Simulacao['respostas'] = {}
  let atual = mapa.get(r.inicio) ?? null
  let i = 0
  for (let guarda = 0; atual && guarda < LIMITES.passos + entradas.length + 1; guarda++) {
    const botoes = atual.tipo === 'opcoes' ? `\n${(atual.opcoes ?? []).map((o, k) => `${k + 1}. ${o.rotulo}`).join('\n')}` : ''
    falas.push({ quem: 'bot', texto: atual.pergunta + botoes })
    if (atual.tipo === 'fim') { falas.push({ quem: 'bot', texto: FRASE_FINAL }); return { falas, respostas, terminou: true, aguardando: null } }
    if (i >= entradas.length) return { falas, respostas, terminou: false, aguardando: atual }
    const e = entradas[i++].trim().slice(0, 1000)
    falas.push({ quem: 'pessoa', texto: e })
    if (atual.tipo === 'texto') {
      if (atual.campo !== 'nenhum') respostas[atual.campo] = e
      atual = mapa.get(atual.proximo!) ?? null
      continue
    }
    const ops = atual.opcoes ?? []
    const n = Number(e)
    const escolha = Number.isInteger(n) && n >= 1 && n <= ops.length ? ops[n - 1] : ops.find((o) => o.rotulo.toLowerCase() === e.toLowerCase())
    if (!escolha) { falas.push({ quem: 'bot', texto: 'Não entendi. Responda com o número de uma das opções.' }); continue }
    if (atual.campo !== 'nenhum') respostas[atual.campo] = escolha.rotulo
    atual = mapa.get(escolha.proximo) ?? null
  }
  return { falas, respostas, terminou: false, aguardando: null }
}

/** Resumo para o responsável, no fim do roteiro. */
export function resumoChatbot(s: Simulacao): string {
  const r = s.respostas
  return [r.nome && `Nome: ${r.nome}`, r.area && `Assunto: ${r.area}`, r.assunto && `Relato: ${r.assunto}`].filter(Boolean).join('\n') || 'Sem respostas.'
}
