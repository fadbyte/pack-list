// Tiny static server that mimics GitHub Pages' project sub-path: http://localhost:4173/pack-list/
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), BASE = '/pack-list/', PORT = +process.env.PORT || 4173;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
http.createServer((req, res) => {
  let u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/pack-list') { res.writeHead(301, { Location: BASE }); return res.end(); }
  if (!u.startsWith(BASE)) { res.writeHead(404); return res.end('not found'); }
  let rel = u.slice(BASE.length) || 'index.html';
  if (rel.endsWith('/')) rel += 'index.html';
  const f = path.join(ROOT, rel);
  if (!f.startsWith(ROOT) || /(^|\/)(node_modules|\.git|tests|qa|scripts)(\/|$)/.test(rel) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' });
  fs.createReadStream(f).pipe(res);
}).listen(PORT, () => console.log('serving ' + ROOT + ' at http://localhost:' + PORT + BASE));
