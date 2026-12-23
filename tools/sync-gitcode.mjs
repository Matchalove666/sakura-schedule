#!/usr/bin/env node
/**
 * 同步 Release 与 APK 附件到 GitCode（免费国内直链镜像）。
 *
 * 环境变量：
 *   GITCODE_TOKEN  必填（未配置时优雅跳过，不阻断 CI）
 *   GITCODE_REPO   可选，默认 Matchalove666/sakura-schedule
 *   TAG            必填，如 v1.46.1
 *   NOTES_FILE     可选，Release 说明文件路径
 *   APK_PATH       必填，APK 本地路径
 */
import { readFileSync, statSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const token = (process.env.GITCODE_TOKEN || '').trim();
if (!token) {
  console.log('未配置 GITCODE_TOKEN，跳过 GitCode Release 同步');
  process.exit(0);
}

const repo = (process.env.GITCODE_REPO || 'Matchalove666/sakura-schedule').trim();
const parts = repo.split('/');
if (parts.length !== 2 || !parts[0] || !parts[1]) {
  console.error('GITCODE_REPO 格式无效，应为 owner/repo');
  process.exit(1);
}
const [owner, repoName] = parts;
const tag = (process.env.TAG || '').trim();
const apkPath = (process.env.APK_PATH || '').trim();
const notesFile = (process.env.NOTES_FILE || '').trim();

if (!tag || !apkPath || !existsSync(apkPath)) {
  console.error('缺少 TAG 或 APK_PATH 文件不存在');
  process.exit(1);
}

const notes = (notesFile && existsSync(notesFile))
  ? readFileSync(notesFile, 'utf8')
  : ('樱花课程表 ' + tag);

const redact = s => String(s || '').split(token).join('***');

async function main() {
  /* 1. 推送 main 分支与对应 tag 到 GitCode（确保创建 Release 时 tag 可用；若是浅克隆先补全历史） */
  const remoteUrl = `https://oauth2:${encodeURIComponent(token)}@gitcode.com/${repo}.git`;
  try {
    const isShallow = execFileSync('git', ['rev-parse', '--is-shallow-repository'], { encoding: 'utf8' }).trim();
    if (isShallow === 'true') {
      execFileSync('git', ['fetch', '--unshallow'], { stdio: 'pipe' });
    }
    execFileSync('git', ['push', remoteUrl, 'HEAD:refs/heads/main'], { stdio: 'pipe' });
    execFileSync('git', ['push', '--force', remoteUrl, `HEAD:refs/tags/${tag}`], { stdio: 'pipe' });
    console.log(`已推送代码与标签 ${tag} 到 GitCode`);
  } catch (e) {
    throw new Error('推送到 GitCode 失败：' + redact(e.stderr || e.message));
  }

  /* 2. 创建 Release（若已存在则跳过） */
  const baseApi = `https://api.gitcode.com/api/v5/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`;
  const authHeaders = {
    'private-token': token,
    'Content-Type': 'application/json'
  };
  const createRes = await fetch(`${baseApi}/releases`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      tag_name: tag,
      name: `樱花课程表 ${tag}`,
      body: notes,
      target_commitish: 'main',
      prerelease: false
    })
  });
  if (createRes.ok) {
    console.log(`已在 GitCode 创建 Release ${tag}`);
  } else if (createRes.status === 409 || createRes.status === 422 || createRes.status === 400) {
    const t = await createRes.text().catch(() => '');
    if (/exist|already|重复|已存在/i.test(t) || createRes.status === 409) {
      console.log(`GitCode Release ${tag} 已存在，继续上传附件`);
    } else {
      throw new Error(`创建 GitCode Release 失败 HTTP ${createRes.status}: ${redact(t)}`);
    }
  } else {
    const t = await createRes.text().catch(() => '');
    throw new Error(`创建 GitCode Release 失败 HTTP ${createRes.status}: ${redact(t)}`);
  }

  /* 3. 获取预签名上传地址并直传 APK */
  const fileName = path.basename(apkPath);
  const stat = statSync(apkPath);
  const urlRes = await fetch(
    `${baseApi}/releases/${encodeURIComponent(tag)}/upload_url?file_name=${encodeURIComponent(fileName)}&file_size=${stat.size}`,
    { method: 'GET', headers: { 'private-token': token } }
  );
  if (!urlRes.ok) {
    const t = await urlRes.text().catch(() => '');
    throw new Error(`获取 GitCode 上传地址失败 HTTP ${urlRes.status}: ${redact(t)}`);
  }
  const urlData = await urlRes.json();
  const uploadUrl = (urlData && (urlData.url || urlData.upload_url)) || '';
  if (!uploadUrl) {
    throw new Error('GitCode 未返回有效的上传地址');
  }
  const extraHeaders = (urlData && urlData.headers && typeof urlData.headers === 'object') ? urlData.headers : {};
  const putHeaders = { 'Content-Type': 'application/octet-stream', ...extraHeaders };
  delete putHeaders['private-token'];
  delete putHeaders['Private-Token'];

  const buf = readFileSync(apkPath);
  const putRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: putHeaders,
    body: buf
  });
  if (!putRes.ok) {
    const t = await putRes.text().catch(() => '');
    throw new Error(`上传 APK 到 GitCode 对象存储失败 HTTP ${putRes.status}: ${redact(t)}`);
  }

  console.log(`GitCode APK 上传完成：https://gitcode.com/${repo}/releases/download/${tag}/${fileName}`);
}

main().catch(err => {
  console.error(redact(err && err.message ? err.message : err));
  process.exit(1);
});
