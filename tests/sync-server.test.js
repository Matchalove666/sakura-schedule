/* ============================================================================
 * sync-server.test.js — 在 Node 里跑真实 Worker（D1 用内置 SQLite 模拟）
 * 覆盖：注册 → 登录 → 上传 → 冲突 → 下载 → 恢复码重设 → 注销
 * ==========================================================================*/
'use strict';

const path = require('path');
const { makeD1, hasSqlite } = require('./_d1.js');
const C = require('../assets/js/sync-crypto.js');

const BASE = 'https://sakura-sync.test';

if (!hasSqlite) {
  console.log('\n跳过：当前 Node 没有 node:sqlite（需要 22.5+），Worker 端到端测试未运行\n');
  process.exit(0);
}
let pass = 0, fail = 0;

function ok(v, msg) { if (!v) throw new Error(msg || '断言失败'); }
function eq(a, b, msg) { if (a !== b) throw new Error((msg || '') + ' 期望 ' + JSON.stringify(b) + '，实际 ' + JSON.stringify(a)); }

async function t(name, fn) {
  try { await fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + e.message); }
}

(async () => {
  const worker = (await import('../server/src/index.js')).default;
  const env = { DB: makeD1(path.join(__dirname, '..', 'server', 'schema.sql')) };

  async function call(method, p, body, token, ip) {
    const headers = { 'content-type': 'application/json' };
    if (token) headers.authorization = 'Bearer ' + token;
    headers['cf-connecting-ip'] = ip || '203.0.113.9';
    const res = await worker.fetch(new Request(BASE + p, {
      method: method,
      headers: headers,
      body: body == null ? undefined : JSON.stringify(body)
    }), env);
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data: data };
  }

  async function credentials(password) {
    const salt = C.randomSalt();
    const keys = await C.deriveKeys(password, salt);
    const verifier = await C.verifierOf(keys.authKey);
    const code = C.randomRecovery();
    const recovery = await C.recoveryVerifier(code);
    const keyWrap = await C.wrapKey(await C.recoveryKey(code), keys.encKey, 'alice');
    return { salt, keys, verifier, code, recovery, keyWrap };
  }

  const cred = await credentials('old-password-1');

  console.log('\n健康检查与 CORS');

  await t('GET /health 返回 ok', async () => {
    const r = await call('GET', '/health');
    eq(r.status, 200);
    eq(r.data.ok, true);
  });

  await t('OPTIONS 预检返回 204 且允许 Authorization', async () => {
    const res = await worker.fetch(new Request(BASE + '/auth/login', {
      method: 'OPTIONS', headers: { origin: 'https://sakura.local' }
    }), env);
    eq(res.status, 204);
    eq(res.headers.get('access-control-allow-origin'), '*');
    ok((res.headers.get('access-control-allow-headers') || '').indexOf('authorization') >= 0, '缺少 allow-headers');
  });

  console.log('\n注册与登录');

  await t('注册成功并拿到 token', async () => {
    const r = await call('POST', '/auth/register', {
      name: 'alice', verifier: cred.verifier, salt: cred.salt,
      recovery: cred.recovery, keyWrap: cred.keyWrap
    });
    eq(r.status, 201);
    ok(r.data.token && r.data.token.length > 20, '没拿到 token');
    eq(r.data.name, 'alice');
    cred.token = r.data.token;
  });

  await t('用户名重复返回 409', async () => {
    const r = await call('POST', '/auth/register', {
      name: 'alice', verifier: cred.verifier, salt: cred.salt,
      recovery: cred.recovery, keyWrap: cred.keyWrap
    });
    eq(r.status, 409);
    eq(r.data.error, 'name_taken');
  });

  await t('取盐接口对存在的用户返回同一个盐', async () => {
    const a = await call('GET', '/auth/salt?name=alice');
    const b = await call('GET', '/auth/salt?name=alice');
    eq(a.status, 200);
    eq(a.data.salt, cred.salt);
    eq(a.data.salt, b.data.salt);
  });

  await t('取盐接口对不存在的用户也返回盐（防枚举）', async () => {
    const r = await call('GET', '/auth/salt?name=nobody-here');
    eq(r.status, 200);
    ok(r.data.salt && r.data.salt.length >= 8, '没返回盐');
    ok(r.data.salt !== cred.salt, '不该返回别人的盐');
  });

  await t('密码正确可登录', async () => {
    const r = await call('POST', '/auth/login', { name: 'alice', verifier: cred.verifier });
    eq(r.status, 200);
    ok(r.data.token, '没拿到 token');
  });

  await t('密码错误返回 401', async () => {
    const r = await call('POST', '/auth/login', { name: 'alice', verifier: 'a'.repeat(64) });
    eq(r.status, 401);
    eq(r.data.error, 'bad_credentials');
  });

  console.log('\n备份上传与冲突');

  await t('未登录不能读备份', async () => {
    const r = await call('GET', '/v1/backup');
    eq(r.status, 401);
  });

  const blob1 = await C.encrypt(cred.keys.encKey, JSON.stringify({ v: 1 }), 'alice');
  const blob2 = await C.encrypt(cred.keys.encKey, JSON.stringify({ v: 2 }), 'alice');

  await t('首次上传得到第 1 版', async () => {
    const r = await call('PUT', '/v1/backup', { baseRev: 0, blob: blob1 }, cred.token);
    eq(r.status, 200);
    eq(r.data.rev, 1);
  });

  await t('基于第 1 版再传得到第 2 版', async () => {
    const r = await call('PUT', '/v1/backup', { baseRev: 1, blob: blob2 }, cred.token);
    eq(r.status, 200);
    eq(r.data.rev, 2);
  });

  await t('拿旧版本号上传被拒绝（409 带最新版本）', async () => {
    const r = await call('PUT', '/v1/backup', { baseRev: 1, blob: blob1 }, cred.token);
    eq(r.status, 409);
    eq(r.data.error, 'conflict');
    eq(r.data.rev, 2);
  });

  await t('下载拿到最新密文并能解开', async () => {
    const r = await call('GET', '/v1/backup', null, cred.token);
    eq(r.status, 200);
    eq(r.data.rev, 2);
    const plain = await C.decrypt(cred.keys.encKey, r.data.blob, 'alice');
    eq(JSON.parse(plain).v, 2);
  });

  await t('超大备份被拒绝', async () => {
    const r = await call('PUT', '/v1/backup', { baseRev: 2, blob: 'x'.repeat(300 * 1024) }, cred.token);
    eq(r.status, 413);
  });

  console.log('\n恢复码重设密码');

  const fresh = await credentials('new-password-2');

  await t('恢复码正确时能取回 keyWrap 与密文', async () => {
    const r = await call('POST', '/auth/recover', { name: 'alice', recovery: cred.recovery });
    eq(r.status, 200);
    eq(r.data.rev, 2);
    const encKey = await C.unwrapKey(await C.recoveryKey(cred.code), r.data.keyWrap, 'alice');
    eq(C.bytesToHex(encKey), C.bytesToHex(cred.keys.encKey), '解出的钥匙不一致');
    const plain = await C.decrypt(encKey, r.data.blob, 'alice');
    eq(JSON.parse(plain).v, 2);
  });

  await t('恢复码错误返回 401', async () => {
    const r = await call('POST', '/auth/recover', { name: 'alice', recovery: 'b'.repeat(64) });
    eq(r.status, 401);
  });

  await t('提交新凭据后旧密码失效、新密码可用', async () => {
    const plain = JSON.stringify({ v: 3 });
    const blob3 = await C.encrypt(fresh.keys.encKey, plain, 'alice');
    const r = await call('POST', '/auth/recover/commit', {
      name: 'alice', recovery: cred.recovery, verifier: fresh.verifier,
      salt: fresh.salt, keyWrap: fresh.keyWrap, blob: blob3
    });
    eq(r.status, 200);
    ok(r.data.token, '没拿到新 token');

    const oldLogin = await call('POST', '/auth/login', { name: 'alice', verifier: cred.verifier });
    eq(oldLogin.status, 401, '旧密码应该失效');

    const newLogin = await call('POST', '/auth/login', { name: 'alice', verifier: fresh.verifier });
    eq(newLogin.status, 200);
  });

  await t('重设后云端备份已用新密钥重新加密', async () => {
    const r = await call('GET', '/v1/backup', null, (await call('POST', '/auth/login', {
      name: 'alice', verifier: fresh.verifier
    })).data.token);
    const plain = await C.decrypt(fresh.keys.encKey, r.data.blob, 'alice');
    eq(JSON.parse(plain).v, 3);
  });

  console.log('\n注销');

  await t('密码不对不能注销', async () => {
    const token = (await call('POST', '/auth/login', { name: 'alice', verifier: fresh.verifier })).data.token;
    const r = await call('DELETE', '/v1/account', { verifier: 'c'.repeat(64) }, token);
    eq(r.status, 401);
  });

  await t('注销后账号与备份都被删除', async () => {
    const token = (await call('POST', '/auth/login', { name: 'alice', verifier: fresh.verifier })).data.token;
    const del = await call('DELETE', '/v1/account', { verifier: fresh.verifier }, token);
    eq(del.status, 200);

    const login = await call('POST', '/auth/login', { name: 'alice', verifier: fresh.verifier });
    eq(login.status, 401);

    const saltAgain = await call('GET', '/auth/salt?name=alice');
    ok(saltAgain.data.salt !== fresh.salt, '用户应已删除（盐不再固定）');
  });

  console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败\n');
  process.exit(fail ? 1 : 0);
})().catch(e => {
  console.error('未捕获错误', e);
  process.exit(1);
});
