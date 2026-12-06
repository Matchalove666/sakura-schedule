#!/usr/bin/env node
/**
 * 生成 PWA 打包目录 dist/pwa/（可直接部署到任意静态托管 / CDN）。
 * 用法：node tools/build-pwa.mjs  （或 npm run build:pwa）
 */
import { cpSync, mkdirSync, rmSync, existsSync } from 'node:fs';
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

console.log('已生成 ' + out + '（含 index.html / assets / icons / manifest / sw.js）');
