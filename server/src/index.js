/* ============================================================================
 * 樱花课程表 · 同步后端（Cloudflare Worker + D1）
 *
 * 设计前提：端到端加密。客户端用密码派生两把钥匙（authKey / encKey），
 * 只把 sha256(authKey) 和密文发上来；服务端既没有密码，也没有 encKey，
 * 所以即使数据库泄露也解不开任何人的课表。
 *
 * 免费版每请求只有 10ms CPU，所以这里不做 PBKDF2 —— 派生全在客户端。
 * 本文件只做：哈希、比对、限流、存密文。
 * ==========================================================================*/

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'access-control-max-age': '86400'
};

const TOKEN_DAYS = 7;
const MAX_BLOB = 256 * 1024;          // 密文上限 256 KB
const HEX64 = /^[0-9a-f]{64}$/;
const NAME_RE = /^[a-z0-9_\u4e00-\u9fa5-]{3,24}$/;

function json(data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, CORS)
  });
}

function fail(code, message, status) {
  return json({ error: code, message: message || code }, status || 400);
}

function now() {
  return Math.floor(Date.now() / 1000);
}

function b64url(bytes) {
  let s = '';
  const arr = new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256hex(input) {
  const data = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const digest = await crypto.subtle.digest('SHA-256', data);
  const arr = new Uint8Array(digest);
  let out = '';
  for (let i = 0; i < arr.length; i++) out += arr[i].toString(16).padStart(2, '0');
  return out;
}

/** 计数限流：窗口内超过 limit 次即拒绝 */
async function hit(env, key, limit, windowSec) {
  const t = now();
  const row = await env.DB.prepare('SELECT n, reset_at FROM attempts WHERE key = ?').bind(key).first();
  if (!row || row.reset_at < t) {
    await env.DB.prepare(
      'INSERT INTO attempts (key, n, reset_at) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET n = 1, reset_at = ?'
    ).bind(key, t + windowSec, t + windowSec).run();
    return true;
  }
  if (row.n >= limit) return false;
  await env.DB.prepare('UPDATE attempts SET n = n + 1 WHERE key = ?').bind(key).run();
  return true;
}

async function clientIp(request) {
  return request.headers.get('cf-connecting-ip') || '0.0.0.0';
}

async function body(request) {
  try {
    const data = await request.json();
    return data && typeof data === 'object' ? data : null;
  } catch (e) {
    return null;
  }
}

function validName(name) {
  return typeof name === 'string' && NAME_RE.test(name.toLowerCase());
}

function tokenExpiry() {
  return now() + TOKEN_DAYS * 86400;
}

async function issueToken(env, name) {
  const raw = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const exp = tokenExpiry();
  await env.DB.prepare('INSERT INTO sessions (token, name, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256hex(raw), name, now(), exp).run();
  return { token: raw, expiresAt: exp };
}

/** 校验 Bearer token，返回用户名或 null */
async function whoami(env, request) {
  const header = request.headers.get('authorization') || '';
  const m = header.match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  const row = await env.DB.prepare('SELECT name, expires_at FROM sessions WHERE token = ?')
    .bind(await sha256hex(m[1].trim())).first();
  if (!row || row.expires_at < now()) return null;
  return row.name;
}

/** 顺手清理过期数据，避免表无限增长（约 1/8 概率触发，单次成本可忽略） */
async function sweep(env) {
  if (Math.random() > 0.125) return;
  const t = now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(t),
    env.DB.prepare('DELETE FROM attempts WHERE reset_at < ?').bind(t)
  ]);
}

/* ------------------------------ 路由 ------------------------------ */

async function register(env, request) {
  const ip = await clientIp(request);
  if (!(await hit(env, 'ip:' + ip, 20, 3600))) return fail('rate_limited', '请求太频繁，稍再试', 429);

  const b = await body(request);
  if (!b) return fail('invalid_request', '请求格式不对');
  const name = String(b.name || '').toLowerCase().trim();
  if (!validName(name)) return fail('invalid_request', '用户名 3–24 位，只能字母数字下划线中文');
  if (!HEX64.test(String(b.verifier || ''))) return fail('invalid_request', 'verifier 格式不对');
  if (!HEX64.test(String(b.recovery || ''))) return fail('invalid_request', 'recovery 格式不对');
  if (!b.salt || String(b.salt).length < 8 || String(b.salt).length > 64) return fail('invalid_request', 'salt 格式不对');
  if (!b.keyWrap || String(b.keyWrap).length > 4096) return fail('invalid_request', 'keyWrap 格式不对');

  const exists = await env.DB.prepare('SELECT name FROM users WHERE name = ?').bind(name).first();
  if (exists) return fail('name_taken', '这个用户名已被占用', 409);

  const t = now();
  try {
    await env.DB.prepare(
      'INSERT INTO users (name, verifier, salt, recovery, key_wrap, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).bind(name, b.verifier, String(b.salt), b.recovery, String(b.keyWrap), t, t).run();
  } catch (e) {
    return fail('name_taken', '这个用户名已被占用', 409);
  }
  const token = await issueToken(env, name);
  return json(Object.assign({ name: name }, token), 201);
}

/** 取派生用盐：换设备时客户端没有本地缓存，先拿盐再算 verifier */
async function salt(env, request) {
  const ip = await clientIp(request);
  if (!(await hit(env, 'ip:' + ip, 120, 3600))) return fail('rate_limited', '请求太频繁，稍再试', 429);
  const url = new URL(request.url);
  const name = String(url.searchParams.get('name') || '').toLowerCase().trim();
  if (!validName(name)) return fail('invalid_request', '用户名不合法');
  const row = await env.DB.prepare('SELECT salt FROM users WHERE name = ?').bind(name).first();
  /* 不存在的用户也返回一个盐，避免被用来枚举用户名 */
  return json({ name: name, salt: row ? row.salt : b64url(crypto.getRandomValues(new Uint8Array(16))) });
}

async function login(env, request) {
  const ip = await clientIp(request);
  const b = await body(request);
  if (!b) return fail('invalid_request', '请求格式不对');
  const name = String(b.name || '').toLowerCase().trim();
  const verifier = String(b.verifier || '');
  if (!validName(name) || !HEX64.test(verifier)) return fail('invalid_request', '用户名或密码不对');

  if (!(await hit(env, 'ip:' + ip, 60, 900))) return fail('rate_limited', '请求太频繁，稍再试', 429);
  if (!(await hit(env, 'login:' + name, 8, 900))) return fail('rate_limited', '尝试次数过多，15 分钟后再试', 429);

  const row = await env.DB.prepare('SELECT verifier, salt FROM users WHERE name = ?').bind(name).first();
  if (!row || row.verifier !== verifier) return fail('bad_credentials', '用户名或密码不对', 401);

  await sweep(env);
  const token = await issueToken(env, name);
  return json(Object.assign({ name: name, salt: row.salt }, token));
}

async function logout(env, request) {
  const name = await whoami(env, request);
  if (!name) return fail('unauthorized', '登录已过期', 401);
  const header = request.headers.get('authorization') || '';
  const raw = header.replace(/^Bearer\s+/i, '').trim();
  await env.DB.prepare('DELETE FROM sessions WHERE token = ?').bind(await sha256hex(raw)).run();
  return json({ ok: true });
}

/** 恢复第一步：用恢复码换回 keyWrap 与密文（不改变任何状态） */
async function recoverChallenge(env, request) {
  const ip = await clientIp(request);
  if (!(await hit(env, 'ip:' + ip, 30, 900))) return fail('rate_limited', '请求太频繁，稍再试', 429);

  const b = await body(request);
  if (!b) return fail('invalid_request', '请求格式不对');
  const name = String(b.name || '').toLowerCase().trim();
  const recovery = String(b.recovery || '');
  if (!validName(name) || !HEX64.test(recovery)) return fail('invalid_request', '用户名或恢复码不对');
  if (!(await hit(env, 'rec:' + name, 8, 900))) return fail('rate_limited', '尝试次数过多，15 分钟后再试', 429);

  const row = await env.DB.prepare('SELECT recovery, key_wrap FROM users WHERE name = ?').bind(name).first();
  if (!row || row.recovery !== recovery) return fail('bad_credentials', '用户名或恢复码不对', 401);

  const backup = await env.DB.prepare('SELECT rev, blob, updated_at FROM backups WHERE name = ?').bind(name).first();
  return json({
    name: name,
    keyWrap: row.key_wrap,
    rev: backup ? backup.rev : 0,
    blob: backup ? backup.blob : '',
    updatedAt: backup ? backup.updated_at : 0
  });
}

/** 恢复第二步：客户端重加密后提交新凭据 + 新密文 */
async function recoverCommit(env, request) {
  const b = await body(request);
  if (!b) return fail('invalid_request', '请求格式不对');
  const name = String(b.name || '').toLowerCase().trim();
  const recovery = String(b.recovery || '');
  if (!validName(name) || !HEX64.test(recovery)) return fail('invalid_request', '参数不对');
  if (!HEX64.test(String(b.verifier || ''))) return fail('invalid_request', 'verifier 格式不对');
  if (!b.salt || !b.keyWrap) return fail('invalid_request', '缺少新凭据');
  if (!(await hit(env, 'rec:' + name, 8, 900))) return fail('rate_limited', '尝试次数过多，15 分钟后再试', 429);

  const row = await env.DB.prepare('SELECT recovery FROM users WHERE name = ?').bind(name).first();
  if (!row || row.recovery !== recovery) return fail('bad_credentials', '用户名或恢复码不对', 401);

  const t = now();
  await env.DB.prepare(
    'UPDATE users SET verifier = ?, salt = ?, key_wrap = ?, updated_at = ? WHERE name = ?'
  ).bind(b.verifier, String(b.salt), String(b.keyWrap), t, name).run();

  if (typeof b.blob === 'string' && b.blob) {
    if (b.blob.length > MAX_BLOB) return fail('too_large', '备份太大', 413);
    await env.DB.prepare(
      'INSERT INTO backups (name, rev, blob, size, updated_at) VALUES (?, 1, ?, ?, ?) ' +
      'ON CONFLICT(name) DO UPDATE SET rev = rev + 1, blob = ?, size = ?, updated_at = ?'
    ).bind(name, b.blob, b.blob.length, t, b.blob, b.blob.length, t).run();
  }
  await env.DB.prepare('DELETE FROM sessions WHERE name = ?').bind(name).run();
  const token = await issueToken(env, name);
  return json(Object.assign({ name: name }, token));
}

async function getBackup(env, request) {
  const name = await whoami(env, request);
  if (!name) return fail('unauthorized', '登录已过期', 401);
  const row = await env.DB.prepare('SELECT rev, blob, updated_at FROM backups WHERE name = ?').bind(name).first();
  if (!row) return json({ rev: 0, blob: '', updatedAt: 0 });
  return json({ rev: row.rev, blob: row.blob, updatedAt: row.updated_at });
}

async function putBackup(env, request) {
  const name = await whoami(env, request);
  if (!name) return fail('unauthorized', '登录已过期', 401);
  const b = await body(request);
  if (!b || typeof b.blob !== 'string') return fail('invalid_request', '缺少 blob');
  if (b.blob.length > MAX_BLOB) return fail('too_large', '备份太大（上限 256 KB）', 413);

  const baseRev = Number(b.baseRev) || 0;
  const current = await env.DB.prepare('SELECT rev FROM backups WHERE name = ?').bind(name).first();
  const rev = current ? current.rev : 0;
  if (baseRev !== rev) {
    return json({ error: 'conflict', message: '另一台设备改过', rev: rev }, 409);
  }

  const t = now();
  if (!current) {
    await env.DB.prepare('INSERT INTO backups (name, rev, blob, size, updated_at) VALUES (?, 1, ?, ?, ?)')
      .bind(name, b.blob, b.blob.length, t).run();
    return json({ rev: 1 });
  }
  await env.DB.prepare('UPDATE backups SET rev = rev + 1, blob = ?, size = ?, updated_at = ? WHERE name = ?')
    .bind(b.blob, b.blob.length, t, name).run();
  return json({ rev: rev + 1 });
}

async function deleteAccount(env, request) {
  const name = await whoami(env, request);
  if (!name) return fail('unauthorized', '登录已过期', 401);
  const b = await body(request);
  if (!b || !HEX64.test(String(b.verifier || ''))) return fail('invalid_request', '需要密码确认');
  const row = await env.DB.prepare('SELECT verifier FROM users WHERE name = ?').bind(name).first();
  if (!row || row.verifier !== b.verifier) return fail('bad_credentials', '密码不对', 401);

  await env.DB.batch([
    env.DB.prepare('DELETE FROM backups WHERE name = ?').bind(name),
    env.DB.prepare('DELETE FROM sessions WHERE name = ?').bind(name),
    env.DB.prepare('DELETE FROM attempts WHERE key = ?').bind('login:' + name),
    env.DB.prepare('DELETE FROM attempts WHERE key = ?').bind('rec:' + name),
    env.DB.prepare('DELETE FROM users WHERE name = ?').bind(name)
  ]);
  return json({ ok: true });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS });
    }
    if (path === '/' || path === '/health') {
      return json({ ok: true, service: 'sakura-sync', version: 1 });
    }

    try {
      if (path === '/auth/salt' && request.method === 'GET') return await salt(env, request);
      if (path === '/auth/register' && request.method === 'POST') return await register(env, request);
      if (path === '/auth/login' && request.method === 'POST') return await login(env, request);
      if (path === '/auth/logout' && request.method === 'POST') return await logout(env, request);
      if (path === '/auth/recover' && request.method === 'POST') return await recoverChallenge(env, request);
      if (path === '/auth/recover/commit' && request.method === 'POST') return await recoverCommit(env, request);
      if (path === '/v1/backup' && request.method === 'GET') return await getBackup(env, request);
      if (path === '/v1/backup' && request.method === 'PUT') return await putBackup(env, request);
      if (path === '/v1/account' && request.method === 'DELETE') return await deleteAccount(env, request);
      return fail('not_found', '没有这个接口', 404);
    } catch (e) {
      console.error('[sakura-sync]', e && e.stack ? e.stack : e);
      return fail('server_error', '服务端出错了', 500);
    }
  }
};
