import { build } from 'esbuild';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import http from 'node:http';

const OUT = 'karacsonyi-szanko.html';
// SITE_URL=https://pelda.hu/szanko/ npm run build → saját tárhelyhez abszolút előnézeti kép-címek
const SITE = process.env.SITE_URL ? process.env.SITE_URL.replace(/\/?$/, '/') : '';
const TITLE = 'Karácsonyi posta', DESC = 'Huszonnégy levél, hét kilométer havas út. Hajtsd a lovas szánkót hegyen, falvakon és befagyott tavon át szenteste!';
function head() {
  const b64 = (f, t) => existsSync(f) ? `data:${t};base64,${readFileSync(f).toString('base64')}` : '', png = b64('assets/icon-180.png', 'image/png');
  return '<link rel="artifact-thumbnail" href="thumb.jpg">'
    + `<meta name="description" content="${DESC}"><meta property="og:type" content="website"><meta property="og:locale" content="hu_HU"><meta property="og:title" content="${TITLE}"><meta property="og:description" content="${DESC}"><meta property="og:image" content="${SITE}thumb.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Lovas szánkó egy kivilágított, havas faluban"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${SITE}thumb.jpg">`
    + (SITE && `<meta property="og:url" content="${SITE}"><link rel="canonical" href="${SITE}">`)
    + `<link rel="icon" type="image/svg+xml" href="${b64('assets/icon.svg', 'image/svg+xml')}">` + (png && `<link rel="apple-touch-icon" href="${png}">`);
}
async function make() {
  const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false, target: 'es2022', legalComments: 'eof' });
  const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const html = readFileSync('src/index.html', 'utf8').replace('<!--HEAD-->', head).replace('<!--BUNDLE-->', () => `<script>${js}</script>`);
  writeFileSync(OUT, html);
  console.log(OUT, (html.length / 1024).toFixed(0) + ' KB');
}
await make();
if (process.argv.includes('--serve')) {
  http.createServer(async (q, s) => {
    if (q.url.split('?')[0] !== '/') { s.writeHead(404); return s.end(); }
    try { await make(); s.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); s.end(readFileSync(OUT)); }
    catch (e) { s.writeHead(500); s.end(String(e)); }
  }).listen(5178, '127.0.0.1', () => console.log('http://localhost:5178'));
}
