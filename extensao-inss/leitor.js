// Leitor do INSS: transforma o texto da tela (Meu INSS / INSS Digital) em requerimentos com situação e comentários.
// Lê só o que está na tela; não guarda CPF nem senha. Se não reconhecer, devolve lista vazia (nada é inventado).
(function (raiz) {
  const SITUACOES = ['Em análise', 'Em exigência', 'Exigência', 'Concluída', 'Concluído', 'Cancelada', 'Cancelado', 'Pendente', 'Deferido', 'Indeferido', 'Aguardando cumprimento de exigência', 'Aguardando perícia', 'Aguardando avaliação social', 'Em recurso']
  const DATA = /(\d{2})\/(\d{2})\/(\d{4})/
  const iso = (m) => `${m[3]}-${m[2]}-${m[1]}`

  function tipoDe(texto) {
    const t = texto.toLowerCase()
    if (/exig[eê]ncia|apresentar|cumprir|anexar|juntar/.test(t)) return 'exigencia'
    if (/indeferid|deferid|concedid|concess[aã]o|negad/.test(t)) return 'decisao'
    if (/per[ií]cia|agendad|avalia[cç][aã]o social|comparecer/.test(t)) return 'agendamento'
    return 'comentario'
  }

  function situacaoDe(bloco) {
    const m = bloco.match(/(?:Situa[cç][aã]o|Status)\s*[:\-]?\s*([^\n]{2,80})/i)
    if (m) return m[1].trim()
    for (const s of SITUACOES) if (new RegExp(`(^|\\n)\\s*${s}\\s*(\\n|$)`, 'i').test(bloco)) return s
    return null
  }

  function servicoDe(bloco) {
    const m = bloco.match(/(?:Servi[cç]o|Benef[ií]cio)\s*[:\-]\s*([^\n]{3,120})/i)
    if (m) return m[1].trim()
    const l = bloco.split('\n').map((x) => x.trim()).find((x) => /^(Aux[ií]lio|Aposentadoria|Benef[ií]cio|BPC|Pens[aã]o|Sal[aá]rio|Recurso|Revis[aã]o)/i.test(x))
    return l ? l.slice(0, 120) : null
  }

  // Comentários: linhas que começam com data (com ou sem hora) depois de um título "Comentários", "Despachos" ou "Histórico".
  function eventosDe(bloco) {
    const i = bloco.search(/Coment[aá]rios?|Despachos?|Hist[oó]rico|Andamentos?/i)
    if (i < 0) return []
    const linhas = bloco.slice(i).split('\n').map((x) => x.trim()).filter(Boolean).slice(1)
    const ev = []
    for (const l of linhas) {
      const m = l.match(DATA)
      if (m && l.indexOf(m[0]) <= 2) {
        const texto = l.slice(l.indexOf(m[0]) + 10).replace(/^\s*(?:às|-|–)?\s*\d{2}:\d{2}(?::\d{2})?\s*[-–:]?\s*/, '').replace(/^[\s\-–:]+/, '')
        ev.push({ quando: iso(m), texto })
      } else if (ev.length) {
        ev[ev.length - 1].texto = (ev[ev.length - 1].texto + ' ' + l).trim()
      }
    }
    return ev.filter((e) => e.texto.length > 0).map((e) => ({ tipo: tipoDe(e.texto), quando: e.quando, texto: e.texto.slice(0, 4000) }))
  }

  function lerTela(texto) {
    const t = String(texto || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ')
    const re = /Protocolo\s*(?:n[ºo°.]*)?\s*[:\-]?\s*(\d[\d.\-/ ]{5,24}\d)/gi
    const achados = []
    let m
    while ((m = re.exec(t))) achados.push({ i: m.index, protocolo: m[1].replace(/\D/g, '') })
    const saida = []
    achados.forEach((a, k) => {
      if (!/^\d{6,20}$/.test(a.protocolo)) return
      const bloco = t.slice(a.i, k + 1 < achados.length ? achados[k + 1].i : undefined)
      const ja = saida.find((s) => s.protocolo === a.protocolo)
      const item = { protocolo: a.protocolo, servico: servicoDe(bloco), situacao: situacaoDe(bloco), eventos: eventosDe(bloco) }
      if (ja) { ja.servico ||= item.servico; ja.situacao ||= item.situacao; ja.eventos.push(...item.eventos) } else saida.push(item)
    })
    return saida.slice(0, 200)
  }

  /** Código que o HiAdv mostra: HIADV1.<base64 de {u, k, t}>. */
  function lerCodigo(codigo) {
    const c = String(codigo || '').trim()
    if (!c.startsWith('HIADV1.')) return null
    try {
      const d = JSON.parse(atob(c.slice(7)))
      if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(d.u) || typeof d.k !== 'string' || !/^[0-9a-f]{64}$/.test(d.t)) return null
      return d
    } catch { return null }
  }

  const api = { lerTela, lerCodigo, tipoDe }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  raiz.HiAdvLeitor = api
})(typeof window !== 'undefined' ? window : globalThis)
