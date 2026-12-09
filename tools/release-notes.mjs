#!/usr/bin/env node
/**
 * 从 CHANGELOG.md 提取指定版本的条目，生成 GitHub Release 的更新说明。
 *
 * 用法：
 *   node tools/release-notes.mjs            # 用 package.json 的 version
 *   node tools/release-notes.mjs 1.19.3     # 指定版本
 *   node tools/release-notes.mjs > notes.md # 交给 gh release --notes-file
 *
 * 找不到对应版本时输出兜底文案，不报错，避免阻断 CI 发布。
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = (process.argv[2] || pkg.version).trim();

const changelog = readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const lines = changelog.split(/\r?\n/);

const esc = version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const startRe = new RegExp('^## \\[' + esc + '\\]');
const headingRe = /^## \[/;

let inside = false;
let date = '';
const body = [];

for (const line of lines) {
  if (!inside && startRe.test(line)) {
    inside = true;
    const m = line.match(/-\s*(\d{4}-\d{2}-\d{2})/);
    if (m) date = m[1];
    continue;
  }
  if (inside && headingRe.test(line)) break;
  if (inside) body.push(line);
}

const text = body.join('\n').replace(/\n{3,}/g, '\n\n').trim();
const title = '## 更新内容（v' + version + (date ? ' · ' + date : '') + '）';
const notice = [
  '',
  '---',
  '',
  '> APK 为自动构建的 **debug 签名** 版本，签名固定、可覆盖安装；正式分发请使用自己的 keystore。'
].join('\n');

if (!text) {
  process.stdout.write(
    '## 更新内容（v' + version + '）\n\n本版本暂无详细说明，见 [CHANGELOG.md](CHANGELOG.md)。\n' + notice + '\n'
  );
  process.exit(0);
}

process.stdout.write(title + '\n\n' + text + '\n' + notice + '\n');
