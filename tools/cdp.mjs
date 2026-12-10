/* 本地 QA：无头 Edge + CDP，量布局 / 截图 / 收集控制台错误
   用法：node tools/cdp.mjs "表达式" [截图路径] */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9333;
const profile = path.join(process.env.TEMP || '.', 'sakura-cdp-' + Date.now());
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
if (res.exceptionDetails) console.log('EVAL ERROR', res.exceptionDetails.text);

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
child.kill();
