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

/* 把 CHANGELOG 小节的 markdown 折成「一条更新一行」：
   - 只保留列表项；`### Fixed` 这类分节标题、`---`、引用行全部跳过
   - 列表项的续行并回同一条；去掉 **粗体** / `代码` / __粗体__
   这样 GitHub 页面是列表，App 的更新弹窗也是一条一个圆点。 */
function cleanMd(t) {
  return String(t)
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

const items = [];
let skipDetail = false;
for (const raw of body.join('\n').split(/\r?\n/)) {
  const t = raw.trim();
  /* CHANGELOG 里的「（详情：…）」只是给仓库看的实现细节，不进 Release 说明 */
  if (skipDetail) {
    if (/）\s*$/.test(t)) skipDetail = false;
    continue;
  }
  if (/^（详情[：:]/.test(t)) {
    if (!/）\s*$/.test(t)) skipDetail = true;
    continue;
  }
  if (!t) continue;
  if (/^#{1,6}\s/.test(t)) continue;
  if (/^[-*_]{3,}$/.test(t)) continue;
  if (t.startsWith('>')) continue;
  const m = t.match(/^[-*+]\s+(.*)$/);
  if (m) { items.push(m[1]); continue; }
  if (items.length) {
    const prev = items[items.length - 1];
    items[items.length - 1] = prev + (/[A-Za-z0-9.,;:]$/.test(prev) ? ' ' : '') + t;
  }
}

const noteLines = items.map(cleanMd).filter(Boolean);
const title = '**更新内容（v' + version + (date ? ' · ' + date : '') + '）**';
const notice = [
  '',
  '---',
  '',
  '> APK 为自动构建的 **debug 签名** 版本，签名固定、可覆盖安装；正式分发请使用自己的 keystore。'
].join('\n');

if (!noteLines.length) {
  process.stdout.write(
    title + '\n\n本版本暂无详细说明，见 [CHANGELOG.md](CHANGELOG.md)。\n' + notice + '\n'
  );
  process.exit(0);
}

process.stdout.write(title + '\n\n' + noteLines.map(t => '- ' + t).join('\n') + '\n' + notice + '\n');
