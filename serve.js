/* 极简静态服务器，只用于本地预览/截图 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname);
const port = Number(process.env.PORT || 5188);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.bcmap': 'application/octet-stream'
};

http.createServer((req, res) => {
  const raw = String(req.url || '/').split('?')[0];
  let p;
  try { p = decodeURIComponent(raw); } catch (e) { res.writeHead(400); res.end('bad request'); return; }
  if (p.indexOf('\0') >= 0) { res.writeHead(400); res.end('bad request'); return; }
  if (p === '/') p = '/index.html';
  const file = path.resolve(root, '.' + p);
  const rel = path.relative(root, file);
  /* 目录穿越校验：解析后的路径必须仍在站点根目录内 */
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) { res.writeHead(403); res.end('forbidden'); return; }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(buf);
  });
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port));
