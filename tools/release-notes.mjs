#!/usr/bin/env node
/**
 * 生成 GitHub Release 的更新说明：与 App 内公告（assets/js/release-notes.js 的 RELEASE_NOTES）保持同一来源，
 * 保证「下载页看到的公告」和「下载后 App 内看到的公告」完全一致。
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

/* 从 release-notes.js 的 RELEASE_NOTES 提取公告（单一来源，杜绝下载页/App 内两套文案不一致） */
const rn = readFileSync(path.join(root, 'assets/js/release-notes.js'), 'utf8');
const m = rn.match(/const RELEASE_NOTES = (\[[\s\S]*?\n\s*\]);/);
let note = null;
if (m) {
  try {
    // RELEASE_NOTES 是纯字面量（version/date/zh/en 均为字符串或字符串数组），直接求值安全无副作用
    const notes = new Function('return ' + m[1] + ';')();
    note = Array.isArray(notes) ? (notes.find(n => n && n.version === version) || null) : null;
  } catch (e) {
    note = null;
  }
}

const zh = (note && note.zh) || {};
const items = (note && Array.isArray(zh.items) ? zh.items : []).filter(Boolean);
const date = note && note.date ? note.date : '';
const title = '**更新内容（v' + version + (date ? ' · ' + date : '') + '）**';
const notice = [
  '',
  '---',
  '',
  '> APK 为自动构建的 **debug 签名** 版本，签名固定、可覆盖安装；正式分发请使用自己的 keystore。'
].join('\n');

if (!items.length) {
  process.stdout.write(
    title + '\n\n本版本暂无详细说明，见 [CHANGELOG.md](CHANGELOG.md)。\n' + notice + '\n'
  );
  process.exit(0);
}

process.stdout.write(title + '\n\n' + items.map(t => '- ' + t).join('\n') + '\n' + notice + '\n');
