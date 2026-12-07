#!/usr/bin/env node
/**
 * 生成 PWA 打包目录 dist/pwa/（可直接部署到任意静态托管 / CDN）。
 * 用法：node tools/build-pwa.mjs  （或 npm run build:pwa）
 */
import { cpSync, mkdirSync, rmSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist', 'pwa');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

/* PWA 需要的文件：入口 + 资源 + 清单 + Service Worker + 图标 */
const copy = ['index.html', 'manifest.webmanifest', 'sw.js', 'assets', 'icons'];
for (const p of copy) {
  const src = path.join(root, p);
  if (!existsSync(src)) continue;
  cpSync(src, path.join(out, p), { recursive: true });
}

/* 把 sw.js 的缓存版本号同步为 package.json 的版本，保证升级后缓存名变化 */
const swPath = path.join(out, 'sw.js');
if (existsSync(swPath)) {
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  let sw = readFileSync(swPath, 'utf8');
  sw = sw.replace(/const VERSION = '[^']*'/, `const VERSION = '${pkg.version}'`);
  writeFileSync(swPath, sw);
}

console.log('已生成 ' + out + '（含 index.html / assets / icons / manifest / sw.js，已注入版本号）');
