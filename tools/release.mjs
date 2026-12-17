#!/usr/bin/env node
/**
 * 发布脚本：一条命令走完「版本号同步 → 检查/测试/构建 → 提交推送 → 等 CI → 下载 APK」。
 *
 * 用法：
 *   node tools/release.mjs patch  "feat: xxx (1.13.2)"   # patch +1
 *   node tools/release.mjs minor  "feat: xxx (1.14.0)"
 *   node tools/release.mjs 1.14.0 "feat: xxx"            # 直接指定版本号
 *
 * 约定：
 *   - CHANGELOG.md 的版本条目请在运行前手动写好（脚本只同步机械版本号，不代写说明）。
 *   - 依赖 node >= 20、git、gh（已登录）。运行前确认工作区改动已暂存或可全部提交。
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(path.join(root, p), 'utf8');
const write = (p, s) => writeFileSync(path.join(root, p), s, 'utf8');
// 参数数组 + execFileSync：不经 shell，跨平台无引号问题
// 例外：Node 22 起在 Windows 上直接 spawn .cmd（npm.cmd）会 EINVAL，需要走 cmd.exe
const run = (cmd, args, opts) => execFileSync(cmd, args, {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32' && /\.(cmd|bat)$/i.test(cmd),
  ...opts
});
const out = (cmd, args) => execFileSync(cmd, args, { cwd: root, encoding: 'utf8' }).trim();
const sleepSync = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
/* Windows 下 npm 是 npm.cmd（批处理），execFileSync 需带 .cmd 后缀 */
const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const bump = process.argv[2];
const message = process.argv[3] || ('release: v' + bump);
if (!bump) {
  console.error('用法：node tools/release.mjs <patch|minor|major|版本号> ["提交信息"]');
  process.exit(1);
}

/* 1. 计算新版本 */
const cur = JSON.parse(read('package.json')).version;
const [ma, mi, pa] = cur.split('.').map(Number);
let next;
if (bump === 'patch') next = `${ma}.${mi}.${pa + 1}`;
else if (bump === 'minor') next = `${ma}.${mi + 1}.0`;
else if (bump === 'major') next = `${ma + 1}.0.0`;
else if (/^\d+\.\d+\.\d+$/.test(bump)) next = bump;
else { console.error('版本号或 bump 类型不合法：' + bump); process.exit(1); }
console.log(`\n== 版本 ${cur} → ${next} ==`);

/* 2. 同步版本号（6 处，一处不漏） */
const pkg = JSON.parse(read('package.json'));
pkg.version = next;
write('package.json', JSON.stringify(pkg, null, 2) + '\n');

let lock = read('package-lock.json');
/* 兼容 CRLF：Windows 上 checkout 出来的 package-lock.json 是 \r\n */
lock = lock.replace(
  new RegExp('"version": "' + cur + '",(\\r?\\n)  "lockfileVersion"'),
  '"version": "' + next + '",$1  "lockfileVersion"'
);
lock = lock.replace(
  new RegExp('"name": "sakura-schedule",(\\r?\\n)      "version": "' + cur + '"'),
  '"name": "sakura-schedule",$1      "version": "' + next + '"'
);
write('package-lock.json', lock);

let nextCode = 0;
let manifest = read('android/app/src/main/AndroidManifest.xml');
manifest = manifest.replace(/android:versionCode="(\d+)"/, (_, code) => {
  nextCode = Number(code) + 1;
  return 'android:versionCode="' + nextCode + '"';
});
manifest = manifest.replace(/android:versionName="[^"]*"/, 'android:versionName="' + next + '"');
write('android/app/src/main/AndroidManifest.xml', manifest);

let ui = read('assets/js/ui.js');
ui = ui.replace(/const APP_VERSION = '[^']*'/, "const APP_VERSION = '" + next + "'");
write('assets/js/ui.js', ui);

for (const f of ['README.md', 'README.en.md']) {
  let s = read(f);
  s = s.replace(/当前版本 `[^`]+`/g, '当前版本 `' + next + '`');
  s = s.replace(/Current version `[^`]+`/g, 'Current version `' + next + '`');
  write(f, s);
}
/* Service Worker 的缓存版本：漏了会让网页版一直吃旧缓存 */
let sw = read('sw.js');
sw = sw.replace(/const VERSION = '[^']*'/, "const VERSION = '" + next + "'");
write('sw.js', sw);

/* android/README 的版本行 */
let bandroid = read('android/README.md');
bandroid = bandroid.replace(/`v\d+\.\d+\.\d+`（`versionCode=\d+`）/, '`v' + next + '`（`versionCode=' + nextCode + '`）');
write('android/README.md', bandroid);

/* 交接文档的快照行与 DEVLOG 的当前状态行 */
const today = new Date().toISOString().slice(0, 10);
let handoff = read('docs/HANDOFF.md');
handoff = handoff.replace(/> 快照：\*\*v[\d.]+，[\d-]+\*\*/, '> 快照：**v' + next + '，' + today + '**');
write('docs/HANDOFF.md', handoff);

let devlog = read('docs/DEVLOG.md');
devlog = devlog.replace(/## 5\. 当前状态（v[\d.]+，[\d-]+）/, '## 5. 当前状态（v' + next + '，' + today + '）');
write('docs/DEVLOG.md', devlog);

console.log('版本号已同步（package.json / package-lock ×2 / AndroidManifest / ui.js / README ×2 / sw.js / android README / HANDOFF / DEVLOG）。');

/* 3. 语法检查 + 测试 + 构建 */
const jsFiles = [];
for (const dir of ['assets/js', 'tests', 'tools']) {
  for (const f of readdirSync(path.join(root, dir))) {
    if (/\.(js|mjs)$/.test(f)) jsFiles.push(path.join(dir, f));
  }
}
for (const f of ['build.js', 'serve.js']) jsFiles.push(f);
console.log('\n== 语法检查 ==');
for (const f of jsFiles) run('node', ['--check', f]);
console.log('\n== 测试 ==');
run(npmBin, ['test']);
console.log('\n== 构建单文件 ==');
run(npmBin, ['run', 'build']);

/* 4. 提交并推送 */
console.log('\n== 提交推送 ==');
run('git', ['add', '-A']);
run('git', ['commit', '-m', message]);
run('git', ['push', 'origin', 'main']);

/* 5. 等 CI 完成 */
console.log('\n== 等待 CI ==');
const head = out('git', ['rev-parse', 'HEAD']);
let runId = '';
for (let i = 0; i < 30 && !runId; i++) {
  try {
    const list = JSON.parse(out('gh', ['run', 'list', '--branch', 'main', '--limit', '1', '--json', 'databaseId,headSha,status']));
    if (list[0] && list[0].headSha === head && list[0].status !== 'completed') runId = String(list[0].databaseId);
  } catch (e) { /* 还没注册，稍后重试 */ }
  if (!runId) sleepSync(1000);
}
if (!runId) { console.error('未能定位本次 CI run，请用 `gh run list` 查看。'); process.exit(1); }
console.log('run id: ' + runId);
try {
  run('gh', ['run', 'watch', runId, '--exit-status', '--interval', '10']);
} catch (e) {
  console.error('\nCI 未通过，请用 `gh run list` 查看失败原因。');
  process.exit(1);
}

/* 6. 下载 APK */
console.log('\n== 下载 APK ==');
mkdirSync(path.join(root, 'dist'), { recursive: true });
run('gh', ['release', 'download', 'v' + next, '-p', '*.apk', '--dir', 'dist', '--clobber']);
console.log('\n== 完成 ==  APK 已下载到 dist/ 下，可交付。');
