// Gera site/compartilhar.png (1200x630), a imagem que aparece quando o link do site é
// compartilhado em redes sociais e no WhatsApp. Usa a série anual de letalidade violenta
// do estado em site/dados/estado_mensal.json.
// Uso: node scripts/imagem_compartilhamento.js   (precisa do Playwright com o Chromium)
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const raiz = path.join(__dirname, '..');
const dados = JSON.parse(fs.readFileSync(path.join(raiz, 'site/dados/estado_mensal.json'), 'utf8'));

// Totais anuais, só de anos com os 12 meses
const porAno = {};
dados.meses.forEach((m, i) => {
  const v = dados.serie.letalidade_violenta[i];
  if (v == null) return;
  (porAno[m.slice(0, 4)] ||= []).push(v);
});
const anos = Object.keys(porAno).filter((a) => porAno[a].length === 12).sort();
const totais = anos.map((a) => porAno[a].reduce((s, v) => s + v, 0));
const fmt = (n) => n.toLocaleString('pt-BR');

// Gráfico em SVG: área + linha, com o primeiro e o último ano marcados
const L = 1040, A = 250, mx = 70, my = 40;
const max = Math.max(...totais) * 1.08;
const x = (i) => mx + (i / (anos.length - 1)) * (L - 2 * mx);
const y = (v) => my + A - (v / max) * A;
const pontos = totais.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
const ult = anos.length - 1;
const svg = `
<svg width="${L}" height="${A + my + 40}" viewBox="0 0 ${L} ${A + my + 40}">
  <line x1="${mx}" x2="${L - mx}" y1="${y(0)}" y2="${y(0)}" stroke="#b9b6ae" stroke-width="2"/>
  <polygon points="${x(0)},${y(0)} ${pontos} ${x(ult)},${y(0)}" fill="#245c86" opacity=".12"/>
  <polyline points="${pontos}" fill="none" stroke="#245c86" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>
  <circle cx="${x(0)}" cy="${y(totais[0])}" r="8" fill="#245c86"/>
  <circle cx="${x(ult)}" cy="${y(totais[ult])}" r="8" fill="#c2552b"/>
  <text x="${x(0)}" y="${y(totais[0]) - 20}" font-size="30" font-weight="700" fill="#1d1f22">${fmt(totais[0])}</text>
  <text x="${x(ult)}" y="${y(totais[ult]) - 20}" font-size="30" font-weight="700" fill="#c2552b" text-anchor="end">${fmt(totais[ult])}</text>
  <text x="${x(0)}" y="${y(0) + 34}" font-size="24" fill="#5b6068">${anos[0]}</text>
  <text x="${x(ult)}" y="${y(0) + 34}" font-size="24" fill="#5b6068" text-anchor="end">${anos[ult]}</text>
</svg>`;

const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><style>
  body { margin: 0; width: 1200px; height: 630px; background: #f7f6f3; font-family: Inter, sans-serif; color: #1d1f22; }
  .quadro { box-sizing: border-box; width: 1200px; height: 630px; padding: 56px 80px 0; border-top: 14px solid #245c86; }
  h1 { margin: 0; font-size: 62px; letter-spacing: -1.5px; line-height: 1.05; }
  p { margin: 18px 0 0; font-size: 27px; color: #5b6068; line-height: 1.3; }
  .grafico { margin: 26px 0 0 -70px; }
  .rotulo { position: absolute; right: 80px; top: 262px; font-size: 22px; color: #5b6068; text-align: right; }
</style></head><body><div class="quadro">
  <h1>Segurança pública no RJ</h1>
  <p>Crimes por município, comparação entre os estados, ação policial<br>e gasto com segurança. Dados abertos, atualizados toda semana.</p>
  <div class="rotulo">Mortes violentas por ano no estado<br>(letalidade violenta, ISP-RJ)</div>
  <div class="grafico">${svg}</div>
</div></body></html>`;

(async () => {
  const navegador = await chromium.launch();
  const pagina = await navegador.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await pagina.setContent(html);
  await pagina.screenshot({ path: path.join(raiz, 'site/compartilhar.png') });
  await navegador.close();
  console.log(`site/compartilhar.png: ${anos[0]}-${anos[ult]}, ${fmt(totais[0])} -> ${fmt(totais[ult])}`);
})();
