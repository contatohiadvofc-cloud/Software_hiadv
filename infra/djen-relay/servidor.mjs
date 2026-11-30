// Ponte DJEN do HiAdv: roda num servidor no Brasil (Oracle Cloud, São Paulo).
// Só repassa consultas de leitura à API pública de comunicações do CNJ.
// Não guarda nada: nem consulta, nem resposta. Sem dependências externas (Node 20+).
import http from 'node:http';

const PORTA = Number(process.env.PORTA || 8787);
const TOKEN = process.env.DJEN_RELAY_TOKEN || '';
const DESTINO = 'https://comunicaapi.pje.jus.br/api/v1/comunicacao';
const PERMITIDOS = new Set([
  'numeroProcesso', 'numeroOab', 'ufOab', 'nomeParte', 'nomeAdvogado', 'siglaTribunal',
  'dataDisponibilizacaoInicio', 'dataDisponibilizacaoFim', 'itensPorPagina', 'pagina',
]);
const LIMITE_POR_MINUTO = Number(process.env.LIMITE_POR_MINUTO || 120);

if (TOKEN.length < 32) {
  console.error('Defina DJEN_RELAY_TOKEN com pelo menos 32 caracteres.');
  process.exit(1);
}

let janela = Date.now();
let usados = 0;
function dentroDoLimite() {
  const agora = Date.now();
  if (agora - janela > 60_000) { janela = agora; usados = 0; }
  usados += 1;
  return usados <= LIMITE_POR_MINUTO;
}

function iguais(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function responde(res, status, corpo) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(typeof corpo === 'string' ? corpo : JSON.stringify(corpo));
}

export function montarDestino(urlPedida) {
  const entrada = new URL(urlPedida, 'http://local');
  const saida = new URL(DESTINO);
  for (const [k, v] of entrada.searchParams) {
    if (PERMITIDOS.has(k) && v.length <= 200) saida.searchParams.set(k, v);
  }
  return saida;
}

export const servidor = http.createServer(async (req, res) => {
  const caminho = new URL(req.url || '/', 'http://local').pathname;
  if (req.method === 'GET' && caminho === '/saude') return responde(res, 200, { ok: true });
  if (req.method !== 'GET' || caminho !== '/comunicacao') return responde(res, 404, { erro: 'nao-encontrado' });
  const auth = String(req.headers.authorization || '');
  if (!iguais(auth, 'Bearer ' + TOKEN)) return responde(res, 401, { erro: 'nao-autorizado' });
  if (!dentroDoLimite()) return responde(res, 429, { erro: 'limite' });

  const destino = montarDestino(req.url || '/');
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 25_000);
  try {
    const r = await fetch(destino, { headers: { Accept: 'application/json' }, signal: c.signal });
    const texto = await r.text();
    console.log(new Date().toISOString(), r.status, texto.length);
    return responde(res, r.status, texto || '{}');
  } catch (e) {
    console.error(new Date().toISOString(), 'falha', String(e?.message || e));
    return responde(res, 502, { erro: 'djen-indisponivel' });
  } finally {
    clearTimeout(t);
  }
});

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  servidor.listen(PORTA, '127.0.0.1', () => console.log('Ponte DJEN na porta', PORTA));
}
