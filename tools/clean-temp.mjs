/* ============================================================================
 * clean-temp.mjs — 清理 UI 验证留下的浏览器临时目录
 *
 * tools/cdp.mjs 每次都会在系统 Temp 里建一个 Edge profile（上百 MB）。
 * 旧版本没有删掉它们，攒了一批。这个脚本负责把历史遗留清干净。
 *
 * 用法（默认只列出，不动手）：
 *   node tools/clean-temp.mjs
 *   node tools/clean-temp.mjs --yes                 # 删除 sakura-cdp-* 与 tide-cdp-*
 *   node tools/clean-temp.mjs --yes --include-v     # 连 v-<时间戳> 一起删（来源不在本仓库）
 *   node tools/clean-temp.mjs --yes --dry-run       # 只演练，打印会删什么
 *
 * 只删系统 Temp 下「名字完全匹配」的直接子目录，不碰其他任何东西。
 * ==========================================================================*/
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = new Set(process.argv.slice(2));
const yes = args.has('--yes');
const dry = args.has('--dry-run');
const includeV = args.has('--include-v');

/* 只认这三种：本项目工具的当前/旧前缀，以及同格式的 v-<13 位时间戳> */
const PATTERNS = [/^sakura-cdp-\d+$/, /^tide-cdp-\d+$/];
if (includeV) PATTERNS.push(/^v-\d{10,14}$/);

const tmp = os.tmpdir();
let names = [];
try { names = fs.readdirSync(tmp); } catch (e) {
  console.error('读不了临时目录：' + tmp);
  process.exit(1);
}

const hits = [];
for (const name of names) {
  if (!PATTERNS.some(re => re.test(name))) continue;
  const full = path.join(tmp, name);
  let dir = false;
  try { dir = fs.statSync(full).isDirectory(); } catch (e) { continue; }
  if (!dir) continue;
  let mtime = 0;
  try { mtime = fs.statSync(full).mtimeMs; } catch (e) { /* ignore */ }
  hits.push({ name, full, mtime });
}

hits.sort((a, b) => a.mtime - b.mtime);
const fmt = ts => (ts ? new Date(ts).toLocaleString('zh-CN', { hour12: false }) : '—');

console.log('临时目录：' + tmp);
console.log('命中 ' + hits.length + ' 个：\n');
hits.slice(0, 15).forEach(h => console.log('  ' + fmt(h.mtime) + '  ' + h.name));
if (hits.length > 15) console.log('  …还有 ' + (hits.length - 15) + ' 个');
if (hits.length) {
  console.log('\n最早 ' + fmt(hits[0].mtime) + ' · 最新 ' + fmt(hits[hits.length - 1].mtime));
}

if (!hits.length) process.exit(0);

if (!yes) {
  console.log('\n以上只是清单，没有删除。确认后加 --yes 执行：');
  console.log('  node tools/clean-temp.mjs --yes' + (includeV ? '' : '    （v-* 需要额外加 --include-v）'));
  process.exit(0);
}

let removed = 0;
let failed = 0;
for (const h of hits) {
  if (dry) { console.log('  [dry] ' + h.name); removed++; continue; }
  try {
    fs.rmSync(h.full, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
    removed++;
  } catch (e) {
    failed++;
    console.log('  删不掉（可能被浏览器占用）：' + h.name);
  }
}

console.log('\n' + (dry ? '演练：将删除 ' : '已删除 ') + removed + ' 个' + (failed ? '，失败 ' + failed + ' 个' : ''));
if (failed) console.log('失败的通常是 Edge 还开着。关掉所有 Edge 窗口后重跑一次即可。');
