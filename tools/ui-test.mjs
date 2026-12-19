#!/usr/bin/env node
/**
 * UI 冒烟测试入口（跨平台）：起本地静态服务 → 无头浏览器跑 tests/ui-smoke.js → 汇总并设置退出码。
 *
 * 用法：npm run test:ui   （等价于 node tools/ui-test.mjs）
 * 需要本机装有 Edge 或 Chrome；找不到时可用环境变量 SAKURA_BROWSER 指定浏览器可执行文件。
 * Windows / macOS / Linux 通用，CI 的 windows-latest 也走这个入口。
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 5188);
const url = `http://127.0.0.1:${port}/`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* 0) 本地服务：退出时务必关掉，避免占着端口 */
let server = null;
function stopServer() {
  if (server && !server.killed) { try { server.kill(); } catch (e) { /* 已经退出 */ } }
  server = null;
}
process.on('exit', stopServer);

server = spawn(process.execPath, [path.join(root, 'serve.js')], {
  cwd: root,
  env: { ...process.env, PORT: String(port) },
  stdio: 'ignore'
});

let up = false;
for (let i = 0; i < 40; i++) {
  try {
    const r = await fetch(url);
    if (r.ok) { up = true; break; }
  } catch (e) { /* 还没起来 */ }
  await sleep(250);
}
if (!up) {
  console.error('本地服务没起来：' + url);
  stopServer();
  process.exit(1);
}

/* 1) 无头浏览器跑冒烟脚本 */
const cdp = spawn(process.execPath, [path.join(root, 'tools', 'cdp.mjs')], {
  cwd: root,
  env: { ...process.env, EXPR_FILE: path.join(root, 'tests', 'ui-smoke.js'), URL: url },
  stdio: ['ignore', 'pipe', 'pipe']
});
let stdout = '';
let stderr = '';
cdp.stdout.on('data', d => { stdout += d; });
cdp.stderr.on('data', d => { stderr += d; });
const code = await new Promise(resolve => cdp.on('close', resolve));
stopServer();

/* 2) 解析结果：cdp.mjs 先打印求值返回的 JSON（根对象的 } 顶格），后面可能跟 console 日志 */
const lines = stdout.split(/\r?\n/);
const start = lines.findIndex(l => l.startsWith('{'));
let end = -1;
if (start >= 0) {
  for (let i = start + 1; i < lines.length; i++) {
    if (lines[i] === '}') { end = i; break; }
  }
}
let data = null;
if (start >= 0 && end > start) {
  try { data = JSON.parse(lines.slice(start, end + 1).join('\n')); } catch (e) { data = null; }
}
if (!data || !Array.isArray(data.results)) {
  console.error('UI 冒烟没有返回结果（cdp 退出码 ' + code + '）');
  if (stdout.trim()) console.error(stdout);
  if (stderr.trim()) console.error(stderr);
  process.exit(1);
}

/* 3) 汇总；有失败就非零退出，让 CI 变红 */
const fails = data.results.filter(r => !r.pass);
console.log('UI 冒烟：' + data.total + ' 项，通过 ' + (data.total - fails.length) + '，失败 ' + fails.length);
for (const f of fails) console.log('  ✗ ' + f.name + (f.extra ? '  [' + f.extra + ']' : ''));
if (code !== 0 || fails.length) {
  if (stderr.trim()) console.error(stderr);
  process.exit(1);
}
