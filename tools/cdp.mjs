/* 本地 QA：无头 Edge + CDP，量布局 / 截图 / 收集控制台错误
   用法：node tools/cdp.mjs "表达式" [截图路径] */
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/* 浏览器可执行文件：优先环境变量 SAKURA_BROWSER，其次各平台常见的 Edge / Chrome 路径 */
const BROWSER_CANDIDATES = process.env.SAKURA_BROWSER ? [process.env.SAKURA_BROWSER] : (
  process.platform === 'win32' ? [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'
  ] : process.platform === 'darwin' ? [
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ] : [
    '/usr/bin/microsoft-edge', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
  ]
);
const EDGE = BROWSER_CANDIDATES.find(p => fs.existsSync(p));
if (!EDGE) {
  console.error('找不到可用的浏览器（Edge / Chrome）。可用环境变量 SAKURA_BROWSER 指定可执行文件路径。');
  process.exit(1);
}
const PORT = 9333;
const profile = path.join(os.tmpdir(), 'sakura-cdp-' + Date.now());

/* ---------------------------------------------------------------------------
 * 临时目录卫生：Edge 的 --user-data-dir 每次都有上百 MB（缓存 / GPUCache /
 * Crashpad），用完必须删。以前只调了 child.kill()，Windows 上它只杀父进程，
 * 子进程还占着文件，目录就永远留在 Temp 里。这里做两件事：
 *   1. 启动时扫掉两小时前的遗留 profile（含改名前 tide-cdp-* 前缀）
 *   2. 结束时杀进程树并删除本次目录；异常退出也走同一套清理
 * -------------------------------------------------------------------------*/
const PROFILE_PREFIX = /^(sakura-cdp|tide-cdp)-\d+$/;

function killTree(pid) {
  try {
    if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(pid, 'SIGKILL');
  } catch (e) { /* 已经退出 */ }
}

function removeProfile(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* 下次扫描再删 */ }
}

function sweepOldProfiles(maxAgeMs) {
  const tmp = os.tmpdir();
  let removed = 0;
  let bytes = 0;
  let names = [];
  try { names = fs.readdirSync(tmp); } catch (e) { return 0; }
  for (const name of names) {
    if (!PROFILE_PREFIX.test(name)) continue;
    const full = path.join(tmp, name);
    try {
      const st = fs.statSync(full);
      if (Date.now() - st.mtimeMs < maxAgeMs) continue;
      fs.rmSync(full, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
      removed++;
    } catch (e) { /* 被占用就留给下一次 */ }
  }
  return removed;
}

const sweptProfiles = sweepOldProfiles(2 * 3600 * 1000);
if (sweptProfiles) console.log('已清理 ' + sweptProfiles + ' 个旧浏览器临时目录');
const url = process.env.URL || 'http://127.0.0.1:5188/';
const expression = process.env.EXPR_FILE
  ? fs.readFileSync(process.env.EXPR_FILE, 'utf8')
  : (process.argv[2] || 'document.title');
const shot = process.argv[3] || '';

const WIDTH = Number(process.env.W || 1440);
const HEIGHT = Number(process.env.H || 1024);
const MOBILE = process.env.MOBILE === '1';
const child = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  '--remote-debugging-port=' + PORT,
  '--user-data-dir=' + profile,
  '--window-size=' + WIDTH + ',' + HEIGHT,
  'about:blank'
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));

/* 异常退出（Ctrl+C / 未捕获错误）也要收尾，避免再攒目录 */
let cleanedUp = false;
function cleanup() {
  if (cleanedUp) return;
  cleanedUp = true;
  try { killTree(child.pid); } catch (e) { /* ignore */ }
  if (process.env.KEEP_PROFILE !== '1') removeProfile(profile);
}
process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(130); });
process.on('SIGTERM', () => { cleanup(); process.exit(143); });

async function list() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch('http://127.0.0.1:' + PORT + '/json/list');
      const pages = await res.json();
      const page = pages.find(p => p.type === 'page');
      if (page) return page;
    } catch (e) { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('CDP 没起来');
}

const page = await list();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let id = 0;
const pending = new Map();
const logs = [];
ws.onmessage = ev => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve } = pending.get(msg.id);
    pending.delete(msg.id);
    resolve(msg.result);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    logs.push('EXCEPTION ' + JSON.stringify(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
  } else if (msg.method === 'Runtime.consoleAPICalled') {
    logs.push('CONSOLE ' + msg.params.type + ' ' + msg.params.args.map(a => a.value || a.description).join(' '));
  }
};
const send = (method, params) => new Promise(resolve => {
  const mid = ++id;
  pending.set(mid, { resolve });
  ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
});

await send('Runtime.enable');
await send('Page.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
if (process.env.INJECT_FILE) {
  const src = fs.readFileSync(process.env.INJECT_FILE, 'utf8');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: src });
}
if (process.env.TRANSPARENT === '1') {
  await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
}
await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: MOBILE ? 2 : 1, mobile: MOBILE });
await send('Page.navigate', { url });
await sleep(2200);

const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
console.log(typeof res.result?.value === 'string' ? res.result.value : JSON.stringify(res.result?.value, null, 2));
if (res.exceptionDetails) { console.log('EVAL ERROR', res.exceptionDetails.text); process.exitCode = 1; }

if (shot) {
  await sleep(500);
  const clipEnv = process.env.CLIP;
  let params = { format: 'png', captureBeyondViewport: false };
  if (clipEnv) {
    const [x, y, width, height, scale] = clipEnv.split(',').map(Number);
    params = { format: 'png', clip: { x, y, width, height, scale: scale || 1 }, captureBeyondViewport: false };
  }
  const png = await send('Page.captureScreenshot', params);
  fs.writeFileSync(shot, Buffer.from(png.data, 'base64'));
  console.log('screenshot →', shot);
}
if (logs.length) console.log('\n--- console ---\n' + logs.join('\n'));

ws.close();
killTree(child.pid);
await sleep(400);
if (process.env.KEEP_PROFILE === '1') {
  console.log('profile 保留在 ' + profile);
} else {
  removeProfile(profile);
}
