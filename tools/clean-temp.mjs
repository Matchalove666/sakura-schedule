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
import { execFileSync } from 'node:child_process';

const args = new Set(process.argv.slice(2));
const yes = args.has('--yes');
const dry = args.has('--dry-run');
const includeV = args.has('--include-v');
const includeCopies = args.has('--include-copies');

/* 本项目临时目录的已知前缀。早期验证脚本用过 rast / shot / mobile / theme 等，
   只认 -cdp- 会漏一大批，所以这里列全；没有时间戳后缀的（sakura-inspect / sakura-run）
   也一并覆盖。删除前还会校验目录内容，避免误删同名但无关的目录。 */
const WORDS = ['cdp', 'rast', 'rast-batch', 'shot', 'shot2', 'mobile', 'verify', 'theme', 'theme2', 'drag', 'diag', 'inspect', 'run'];
const PATTERNS = [new RegExp('^(sakura|tide)-(' + WORDS.join('|') + ')(-\\d{10,14})?$')];
if (includeV) PATTERNS.push(/^v-\d{10,14}$/);

/* 只删真正的浏览器配置目录：至少要有 Default / Crashpad / GPUPersistentCache 之一 */
function looksLikeProfile(dir) {
  return ['Default', 'Crashpad', 'GPUPersistentCache', 'GrShaderCache']
    .some(n => { try { return fs.existsSync(path.join(dir, n)); } catch (e) { return false; } });
}

/* 早期还把仓库文件平铺复制到 Temp 做过检查（sakura-inspect / sakura-run），
   特征是里面有项目根文件的副本。默认不动，加 --include-copies 才删。 */
function looksLikeProjectCopy(dir) {
  const markers = ['BUILDING.md', 'CHANGELOG.md', 'README.en.md', 'LICENSES'];
  if (markers.some(n => { try { return fs.existsSync(path.join(dir, n)); } catch (e) { return false; } })) return true;
  /* 另一种是展平复制（sakura-inspect）：README.md + 一堆 .java/.js 散文件 */
  try {
    const names = fs.readdirSync(dir);
    return names.indexOf('README.md') >= 0 && names.length >= 5 &&
      names.some(n => /\.(java|js|md)$/.test(n));
  } catch (e) {
    return false;
  }
}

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
  const isProfile = looksLikeProfile(full);
  const isCopy = includeCopies && looksLikeProjectCopy(full);
  if (!isProfile && !isCopy) continue;   /* v-* 是别人的，内容不校验 */
  let mtime = 0;
  try { mtime = fs.statSync(full).mtimeMs; } catch (e) { /* ignore */ }
  hits.push({ name, full, mtime, kind: isProfile ? 'profile' : 'copy' });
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

/* Windows 上 rd /s /q 比 Node 的递归删除快很多（大量小文件场景差几倍） */
function removeDir(dir) {
  if (process.platform === 'win32') {
    try {
      execFileSync('cmd', ['/c', 'rd', '/s', '/q', dir], { stdio: 'ignore', timeout: 120000 });
      if (!fs.existsSync(dir)) return true;
    } catch (e) { /* 落到下面的兜底 */ }
  }
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 2, retryDelay: 150 });
    return !fs.existsSync(dir);
  } catch (e) {
    return false;
  }
}

let removed = 0;
let failed = 0;
let n = 0;
const total = hits.length;
const t0 = Date.now();
console.log('开始清理 ' + total + ' 个目录，每个都会打印进度：\n');

for (const h of hits) {
  n++;
  if (dry) { console.log('  [dry] ' + h.name); removed++; continue; }
  const ok = removeDir(h.full);
  if (ok) removed++; else { failed++; console.log('  跳过（可能被浏览器占用）：' + h.name); }
  if (ok && (n % 10 === 0 || n === total)) {
    const sec = Math.max(1, Math.round((Date.now() - t0) / 1000));
    console.log('  进度 ' + n + '/' + total + ' · 已删 ' + removed + ' 个 · 用时 ' + sec + 's');
  }
}

console.log('\n' + (dry ? '演练：将删除 ' : '已删除 ') + removed + ' 个' + (failed ? '，失败 ' + failed + ' 个' : ''));
if (failed) console.log('失败的通常是 Edge 还开着。关掉所有 Edge 窗口后重跑一次即可。');
