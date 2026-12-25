#!/usr/bin/env node
/**
 * 文档一致性校验（BUILDING.md §10）——本地 `node tools/check-docs.mjs` 与 CI 的 test job 都会跑。
 *
 * 1) 版本号一致：package.json / package-lock.json（顶层 + packages[""]）/ sw.js VERSION /
 *    assets/js/ui.js APP_VERSION / AndroidManifest.xml versionName（与 android/README.md 的 versionCode）/
 *    README.md / README.en.md / docs/HANDOFF.md 快照行 / docs/DEVLOG.md §5 标题。
 * 2) 活文档里不得写死测试数量：测试数每个版本都会变，写死必漂；统一写「数量以实际输出为准」。
 *    历史档案（CHANGELOG.md、docs/DEVLOG.md 的历史条目、docs/HANDOFF.md 的「已完成（供对照）」、
 *    docs/ARCHITECTURE.md §10.8 之后的逐版本记录）不查。
 *
 * 退出码：0 通过；1 有问题（逐条列出文件:行号）。
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(path.join(root, p), 'utf8');
const problems = [];
const fail = (file, line, msg) => problems.push(`${file}${line ? ':' + line : ''}: ${msg}`);
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/* ---------- 1. 版本号一致 ---------- */

const pkgVersion = JSON.parse(read('package.json')).version;

function expectVersion(file, re, label) {
  const text = read(file);
  const m = re.exec(text);
  if (!m) {
    fail(file, 0, `没找到${label}（文档结构可能改过，请同步更新 tools/check-docs.mjs）`);
    return null;
  }
  if (m[1] !== pkgVersion) {
    fail(file, lineOf(text, m.index), `${label}写的是 ${m[1]}，但 package.json 是 ${pkgVersion}`);
  }
  return m;
}

expectVersion('package-lock.json', /^ {2}"version": "([^"]+)"/m, ' package-lock 顶层版本');
expectVersion('package-lock.json', /"packages": \{\s*"": \{\s*"name": "sakura-schedule",\s*"version": "([^"]+)"/, ' package-lock packages[""].version ');
expectVersion('sw.js', /const VERSION = '([^']+)'/, ' sw.js VERSION ');
expectVersion('assets/js/ui.js', /const APP_VERSION = '([^']+)'/, ' ui.js APP_VERSION ');
expectVersion('README.md', /当前版本 `([^`]+)`/, ' README.md 当前版本 ');
expectVersion('README.en.md', /Current version `([^`]+)`/, ' README.en.md Current version ');
expectVersion('docs/HANDOFF.md', /> 快照：\*\*v([\d.]+)，/, ' HANDOFF 快照行 ');
expectVersion('docs/DEVLOG.md', /^## 5\. 当前状态（v([\d.]+)，/m, ' DEVLOG §5 当前状态标题 ');

const manifest = read('android/app/src/main/AndroidManifest.xml');
const mName = /android:versionName="([^"]+)"/.exec(manifest);
const mCode = /android:versionCode="(\d+)"/.exec(manifest);
if (!mName) fail('android/app/src/main/AndroidManifest.xml', 0, '没找到 android:versionName');
else if (mName[1] !== pkgVersion) {
  fail('android/app/src/main/AndroidManifest.xml', lineOf(manifest, mName.index), `versionName 是 ${mName[1]}，但 package.json 是 ${pkgVersion}`);
}
if (!mCode) fail('android/app/src/main/AndroidManifest.xml', 0, '没找到 android:versionCode');

const androidReadme = read('android/README.md');
const mAndroid = /`v(\d+\.\d+\.\d+)`（`versionCode=(\d+)`）/.exec(androidReadme);
if (!mAndroid) {
  fail('android/README.md', 0, '没找到 `vX.Y.Z`（`versionCode=N`）版本行');
} else {
  const line = lineOf(androidReadme, mAndroid.index);
  if (mAndroid[1] !== pkgVersion) fail('android/README.md', line, `版本写的是 v${mAndroid[1]}，但 package.json 是 ${pkgVersion}`);
  if (mCode && mAndroid[2] !== mCode[1]) fail('android/README.md', line, `versionCode=${mAndroid[2]} 与 AndroidManifest.xml 的 versionCode=${mCode[1]} 不一致`);
}

/* ---------- 2. 活文档里不得写死测试数量 ---------- */

/* 活文档范围：整份，或只取 [start, stop) 之间（其余是历史档案，保留旧数字不回改）。 */
const LIVE_DOCS = [
  { file: 'README.md' },
  { file: 'README.en.md' },
  { file: 'CONTRIBUTING.md' },
  { file: 'docs/USER_GUIDE.md' },
  { file: 'docs/HANDOFF.md', stop: /^### 已完成（供对照）/ },
  { file: 'docs/DEVLOG.md', start: /^## 5\. 当前状态/, stop: /^## 6\. / },
  { file: 'docs/ARCHITECTURE.md', stop: /^### 10\.8 / },
];

/* 「写死测试数量」的常见写法（中文 / 英文 / 代码注释里的裸数字）。 */
const COUNT_CLAIMS = [
  { re: /\d+\s*项/, why: '「N 项」' },
  { re: /\b\d+\s*(?:items?|checks?)\b/i, why: '「N items / checks」' },
  { re: /\b\d+-check\b/i, why: '「N-check」' },
  { re: /tests?:\s*\d+/i, why: '「tests: N」' },
  { re: /(?<![\d.])\d{1,4}\s*(?:通过|passed)\b/i, why: '「N 通过 / N passed」' },
  { re: /(?:npm (?:run )?test(?::ui)?|test:ui)[^\n]*?#\s*\d{1,4}\b/, why: '测试命令注释里的写死数量（# N）' },
  { re: /\bdomain\s+\d+\s*\+/i, why: '分套件计数（domain N + …）' },
];

function liveLines({ file, start, stop }) {
  const abs = path.join(root, file);
  if (!existsSync(abs)) return [];
  const lines = read(file).split(/\r?\n/);
  const out = [];
  let on = !start;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i];
    if (start && !on && start.test(t)) on = true;
    if (on && stop && stop.test(t)) break;
    if (on) out.push({ n: i + 1, t });
  }
  return out;
}

let scannedLines = 0;
for (const doc of LIVE_DOCS) {
  for (const { n, t } of liveLines(doc)) {
    scannedLines++;
    for (const { re, why } of COUNT_CLAIMS) {
      const m = re.exec(t);
      if (m) {
        fail(doc.file, n, `写死了测试数量（${why}：${JSON.stringify(m[0].trim())}）——请改成「数量以实际输出为准」，历史数字只留在 CHANGELOG / DEVLOG 历史条目里`);
        break;
      }
    }
  }
}

/* ---------- 3. PWA 离线缓存清单覆盖 index.html 的本地脚本/样式 ---------- */

const html = read('index.html');
const sw = read('sw.js');
const swAssets = new Set([...sw.matchAll(/'(\.\/[^']+)'/g)].map(m => m[1].replace(/^\.\//, '')));
const localRefs = [
  ...[...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]),
  ...[...html.matchAll(/<link[^>]+href="([^"]+\.css)"/g)].map(m => m[1])
].filter(x => !/^https?:\/\//i.test(x));
for (const ref of localRefs) {
  if (!swAssets.has(ref)) fail('sw.js', 0, `ASSETS 漏掉 index.html 引用的本地资源 ${ref}（离线时该资源不可用）`);
}

/* ---------- 输出 ---------- */

if (problems.length) {
  console.error(`文档校验未通过（${problems.length} 处）：\n`);
  for (const p of problems) console.error('  ✗ ' + p);
  console.error('\n规则见 BUILDING.md §10：版本号全部一致；活文档不写死测试数量，统一「数量以实际输出为准」。');
  process.exit(1);
}
console.log(`文档校验通过：版本 v${pkgVersion}（全部版本标记一致），活文档 ${scannedLines} 行未发现写死的测试数量。`);