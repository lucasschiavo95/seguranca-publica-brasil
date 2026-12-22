/* O que os testes do site no navegador dividem: o servidor local, a contagem de falhas e os formatos. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

// SITE_DIR aponta para outra cópia do site (serve para conferir que os testes acham um erro posto de propósito)
const SITE = path.resolve(process.env.SITE_DIR || path.resolve(__dirname, '..', 'site'));
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain' };

let falhas = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'OK   ' : 'FALHA'} ${msg}`); if (!cond) falhas += 1; };
// Uma linha por conferência, com os primeiros erros quando há
const semErros = (erros, msg) => ok(!erros.length, `${msg}${erros.length ? `: ${erros.length} erro(s)\n      ${erros.slice(0, 5).join('\n      ')}` : ''}`);

// Servidor estático mínimo, só para os testes
function servir() {
  const srv = http.createServer((req, res) => {
    let url;
    try { url = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); res.end(); return; }
    const arq = path.join(SITE, url.endsWith('/') ? url + 'index.html' : url);
    if (!arq.startsWith(SITE) || !fs.existsSync(arq) || fs.statSync(arq).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq)] || 'application/octet-stream' });
    fs.createReadStream(arq).pipe(res);
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv)));
}

// Abre o servidor e o navegador, roda os testes e sai com erro se algum falhar
async function rodar(testes) {
  const srv = await servir();
  const navegador = await chromium.launch();
  try {
    await testes(navegador, `http://127.0.0.1:${srv.address().port}`);
  } catch (erro) {
    ok(false, `o teste parou no meio: ${erro.stack}`);
  } finally {
    await navegador.close();
    srv.close();
  }
  console.log(`\n${falhas} teste(s) falharam.`);
  process.exit(falhas ? 1 : 0);
}

const dados = (arq) => JSON.parse(fs.readFileSync(path.join(SITE, 'dados', arq), 'utf8'));
// Números como o site escreve, feitos aqui sem usar o código dele
const casas = (n) => (v) => v.toFixed(n).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))(?<!,\d*)/g, '.');
const [f0, f1, f2] = [casas(0), casas(1), casas(2)];
const RUIM = /\b(NaN|undefined|null|Infinity)\b|\[object/;

module.exports = { SITE, ok, semErros, rodar, dados, f0, f1, f2, RUIM };
