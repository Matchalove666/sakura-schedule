/* ============================================================================
 * dev-sync-server.js — 本地联调用的同步后端
 *
 * 用真实 Worker 代码 + Node 内置 SQLite 模拟 D1，起一个 http 服务，
 * 前端把「服务器地址」填 http://127.0.0.1:8787 就能走通注册/登录/同步。
 *
 * 用法：node tools/dev-sync-server.js [端口]
 * 需要 Node 22.5+（node:sqlite）
 * ==========================================================================*/
'use strict';

const http = require('http');
const path = require('path');
const { makeD1, hasSqlite } = require('../tests/_d1.js');

if (!hasSqlite) {
  console.error('需要 Node 22.5+（缺少 node:sqlite）');
  process.exit(1);
}

const PORT = Number(process.argv[2]) || 8787;

(async () => {
  const worker = (await import('../server/src/index.js')).default;
  const env = { DB: makeD1(path.join(__dirname, '..', 'server', 'schema.sql')) };

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks);

    const headers = Object.assign({}, req.headers);
    if (!headers['cf-connecting-ip']) headers['cf-connecting-ip'] = '127.0.0.1';

    const request = new Request('http://127.0.0.1:' + PORT + req.url, {
      method: req.method,
      headers: headers,
      body: ['GET', 'HEAD', 'OPTIONS'].indexOf(req.method) >= 0 ? undefined : raw
    });

    try {
      const response = await worker.fetch(request, env);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (e) {
      console.error('[dev-sync]', e);
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'dev_error', message: String(e && e.message || e) }));
    }
  });

  server.listen(PORT, '127.0.0.1', () => {
    console.log('同步后端（本地）已启动：http://127.0.0.1:' + PORT);
    console.log('在「设置 → 账号与同步」里把服务器地址填成上面这个即可。');
  });
})();
