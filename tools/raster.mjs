/* 一次性工具：用无头 Edge 把 SVG 光栅化成 PNG（透明背景保留）
   用法：node tools/raster.mjs <svg文件> <像素尺寸> <输出png>
   例：node tools/raster.mjs icons/design/sakura/final/icon-sakura.svg 512 out.png */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9341;
const profile = path.join(process.env.TEMP || '.', 'sakura-rast-' + Date.now());
const svgFile = process.argv[2];
const sizeArg = String(process.argv[3] || '512');
const [size, sizeH] = sizeArg.split('x').map(Number);
const W = size, H = sizeH || size;
const outPng = process.argv[4];

if (!svgFile || !outPng) { console.error('用法: node tools/raster.mjs <svg> <size> <out>'); process.exit(1); }

const svg = fs.readFileSync(path.resolve(svgFile), 'utf8');
const b64 = Buffer.from(svg).toString('base64');

const child = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  '--remote-debugging-port=' + PORT,
  '--user-data-dir=' + profile,
  '--window-size=640,640', 'about:blank'
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function pageInfo() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch('http://127.0.0.1:' + PORT + '/json/list');
      const pages = await res.json();
      const p = pages.find(x => x.type === 'page');
      if (p) return p;
    } catch (e) {}
    await sleep(250);
  }
  throw new Error('CDP 没起来');
}

const page = await pageInfo();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let id = 0;
const pending = new Map();
ws.onmessage = ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const { resolve } = pending.get(m.id); pending.delete(m.id); resolve(m.result); }
};
const send = (method, params) => new Promise(resolve => {
  const mid = ++id; pending.set(mid, { resolve });
  ws.send(JSON.stringify({ id: mid, method, params }));
});

const expr = `(async () => {
  const img = new Image();
  img.src = 'data:image/svg+xml;base64,${b64}';
  await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('svg load failed')); });
  const c = document.createElement('canvas');
  c.width = ${W}; c.height = ${H};
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, ${W}, ${H});
  ctx.drawImage(img, 0, 0, ${W}, ${H});
  return c.toDataURL('image/png').split(',')[1];
})()`;

const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
const val = r && r.result && r.result.value;
if (!val) { console.error('光栅化失败：', JSON.stringify(r && r.result)); process.exit(1); }
fs.writeFileSync(path.resolve(outPng), Buffer.from(val, 'base64'));
console.log('ok ->', outPng, '(' + W + 'x' + H + ')');
child.kill();
process.exit(0);
