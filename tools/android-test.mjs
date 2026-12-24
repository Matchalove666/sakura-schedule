#!/usr/bin/env node
/**
 * 安卓原生纯逻辑单元测试（不依赖 Android SDK / Gradle / JUnit，只要能找到 JDK 的 javac/java）：
 *   - android/app/src/main/java/cn/sakura/schedule/NativeLogic.java
 *   - android/app/src/test/java/cn/sakura/schedule/NativeLogicTest.java
 * 用法：node tools/android-test.mjs   （或 npm run test:android）
 * JDK 查找顺序：JAVA_HOME → 仓库自带 .android-build/jdk/* → PATH 里的 javac/java → Linux /usr/lib/jvm/*。
 */
import { existsSync, readdirSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = process.platform === 'win32' ? '.exe' : '';
const jdkRoots = [
  path.join(root, '.android-build', 'jdk'),
  path.join(root, 'android', '.android-build', 'jdk')
];
if (process.platform === 'linux' && existsSync('/usr/lib/jvm')) jdkRoots.push('/usr/lib/jvm');

function findJdk() {
  const candidates = [];
  if (process.env.JAVA_HOME) candidates.push(process.env.JAVA_HOME);
  for (const base of jdkRoots) {
    if (!existsSync(base)) continue;
    for (const d of readdirSync(base)) candidates.push(path.join(base, d));
    candidates.push(base);
  }
  for (const dir of candidates) {
    const javac = path.join(dir, 'bin', 'javac' + exe);
    const java = path.join(dir, 'bin', 'java' + exe);
    if (existsSync(javac) && existsSync(java)) return { javac, java };
  }
  /* PATH 兜底（CI 的 ubuntu-latest / setup-java 走这里） */
  const probe = spawnSync('javac', ['-version'], { stdio: 'ignore' });
  if (!probe.error && probe.status === 0) return { javac: 'javac', java: 'java' };
  return null;
}

const jdk = findJdk();
if (!jdk) {
  console.error('未找到 JDK（javac/java）。请设置 JAVA_HOME，或在本机准备好 .android-build/jdk 后再运行。');
  process.exit(1);
}

const srcMain = path.join(root, 'android', 'app', 'src', 'main', 'java', 'cn', 'sakura', 'schedule', 'NativeLogic.java');
const srcTest = path.join(root, 'android', 'app', 'src', 'test', 'java', 'cn', 'sakura', 'schedule', 'NativeLogicTest.java');
const outDir = path.join(root, 'android', 'build', 'test-classes');
mkdirSync(outDir, { recursive: true });

console.log('== 编译安卓原生纯逻辑测试 ==');
const compile = spawnSync(jdk.javac, ['-encoding', 'UTF-8', '-d', outDir, srcMain, srcTest], { stdio: 'inherit' });
if (compile.status !== 0) process.exit(compile.status || 1);

console.log('== 运行安卓原生纯逻辑测试 ==');
const run = spawnSync(jdk.java, ['-Dfile.encoding=UTF-8', '-cp', outDir, 'cn.sakura.schedule.NativeLogicTest'], { stdio: 'inherit' });
process.exit(run.status === null ? 1 : run.status);