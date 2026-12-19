/* global chrome, HiAdvLeitor */
const $ = (id) => document.getElementById(id)
let lido = []
const ROTULO = { comentario: 'Comentário', exigencia: 'Exigência', decisao: 'Decisão', agendamento: 'Agendamento' }

async function codigo() { return (await chrome.storage.local.get('codigo')).codigo || null }
async function mostrar() {
  const c = await codigo()
  $('semCodigo').hidden = !!c; $('comCodigo').hidden = !c
}
function msg(t, tipo) { $('msg').textContent = t; $('msg').className = tipo || '' }

$('salvar').onclick = async () => {
  const d = HiAdvLeitor.lerCodigo($('codigo').value)
  if (!d) { alertar('Esse código não é do HiAdv. Copie de novo em Integrações.'); return }
  await chrome.storage.local.set({ codigo: $('codigo').value.trim() }); $('codigo').value = ''; mostrar()
}
function alertar(t) { let p = $('semCodigo').querySelector('.erro'); if (!p) { p = document.createElement('p'); p.className = 'erro'; $('semCodigo').append(p) } p.textContent = t }
$('trocar').onclick = async () => { await chrome.storage.local.remove('codigo'); mostrar() }

$('ler').onclick = async () => {
  msg(''); $('previa').hidden = true
  const [aba] = await chrome.tabs.query({ active: true, currentWindow: true })
  let host = ''
  try { host = new URL(aba.url).hostname } catch { /* aba sem endereço */ }
  if (!/(^|\.)inss\.gov\.br$/.test(host)) { msg('Abra o Meu INSS ou o INSS Digital nesta aba e tente de novo.', 'erro'); return }
  const [r] = await chrome.scripting.executeScript({ target: { tabId: aba.id }, func: () => (window.getSelection()?.toString().trim() || document.body.innerText) })
  lido = HiAdvLeitor.lerTela(r?.result || '')
  if (!lido.length) { msg('Não reconheci requerimentos nesta tela. Abra a lista de requerimentos ou o detalhe de um deles. Se preferir, selecione o trecho com o mouse e toque em Ler.', 'erro'); return }
  const ev = lido.reduce((n, x) => n + x.eventos.length, 0)
  $('lista').innerHTML = ''
  const ul = document.createElement('ul')
  for (const x of lido) {
    const li = document.createElement('li')
    li.textContent = `Protocolo ${x.protocolo}${x.servico ? ' · ' + x.servico : ''}${x.situacao ? ' · ' + x.situacao : ''}`
    if (x.eventos.length) { const sub = document.createElement('ul'); for (const e of x.eventos.slice(0, 5)) { const s = document.createElement('li'); s.textContent = `${e.quando.split('-').reverse().join('/')} · ${ROTULO[e.tipo]}: ${e.texto.slice(0, 90)}`; sub.append(s) } li.append(sub) }
    ul.append(li)
  }
  $('lista').append(ul)
  msg(`${lido.length} requerimento(s) e ${ev} comentário(s). Confira e envie.`)
  $('previa').hidden = false
}

$('enviar').onclick = async () => {
  const d = HiAdvLeitor.lerCodigo(await codigo())
  if (!d) { msg('Código inválido. Troque o código.', 'erro'); return }
  $('enviar').disabled = true; msg('Enviando…')
  try {
    const r = await fetch(`${d.u}/rest/v1/rpc/hiadv_inss_receber`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: d.k, Authorization: `Bearer ${d.k}` }, body: JSON.stringify({ p_chave: d.t, p_dados: { requerimentos: lido } }) })
    const j = await r.json()
    if (!r.ok) throw new Error(j?.message || 'Não foi possível enviar.')
    const cota = j.cota != null ? ` Monitor GERID: ${j.usados} de ${j.cota} protocolos ativos.` : ''
    const fora = j.fora_da_cota ? ` ${j.fora_da_cota} protocolo(s) novo(s) ficaram de fora: o escritório chegou ao limite da faixa. O gestor troca a faixa em Seu HiAdv.` : ''
    msg(`Pronto: ${j.novos} novidade(s) registradas. ${j.vinculados} ligado(s) a casos${j.sem_caso ? `, ${j.sem_caso} sem caso com esse protocolo` : ''}.${cota}${fora}`, j.fora_da_cota ? 'erro' : 'ok')
    $('previa').hidden = true
  } catch (e) { msg(e.message, 'erro') } finally { $('enviar').disabled = false }
}
mostrar()
