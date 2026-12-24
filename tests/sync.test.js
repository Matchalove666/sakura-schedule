/* ============================================================================
 * sync.test.js — 账号同步的密钥派生与加解密
 * ==========================================================================*/
'use strict';

const C = require('../assets/js/sync-crypto.js');

let pass = 0, fail = 0;

function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + e.message); }
}

async function ta(name, fn) {
  try { await fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + e.message); }
}

function eq(a, b, msg) {
  if (a !== b) throw new Error((msg || '') + ' 期望 ' + b + '，实际 ' + a);
}

function ok(v, msg) {
  if (!v) throw new Error(msg || '断言失败');
}

(async () => {
  console.log('\n密钥派生');

  await ta('同密码同盐派生出相同的钥匙', async () => {
    const salt = C.randomSalt();
    const a = await C.deriveKeys('correct horse', salt);
    const b = await C.deriveKeys('correct horse', salt);
    eq(C.bytesToHex(a.encKey), C.bytesToHex(b.encKey));
    eq(C.bytesToHex(a.authKey), C.bytesToHex(b.authKey));
  });

  await ta('不同盐派生出不同钥匙', async () => {
    const a = await C.deriveKeys('correct horse', C.randomSalt());
    const b = await C.deriveKeys('correct horse', C.randomSalt());
    ok(C.bytesToHex(a.encKey) !== C.bytesToHex(b.encKey), '不同盐不该相同');
  });

  await ta('认证钥匙与加密钥匙互不相同', async () => {
    const k = await C.deriveKeys('correct horse', 'salt-123456');
    eq(k.authKey.length, 32);
    eq(k.encKey.length, 32);
    ok(C.bytesToHex(k.authKey) !== C.bytesToHex(k.encKey), '两把钥匙不该一样');
  });

  await ta('verifier 是 64 位十六进制且不等于钥匙本身', async () => {
    const k = await C.deriveKeys('correct horse', 'salt-123456');
    const v = await C.verifierOf(k.authKey);
    ok(/^[0-9a-f]{64}$/.test(v), 'verifier 格式不对');
    ok(v !== C.bytesToHex(k.authKey), 'verifier 不该等于钥匙');
  });

  console.log('\n备份加解密');

  await ta('密文可以解回原文', async () => {
    const k = await C.deriveKeys('pw', 'salt-123456');
    const plain = JSON.stringify({ schedules: [{ name: '大一上' }], 备注: '中文' });
    const blob = await C.encrypt(k.encKey, plain, 'alice');
    eq(await C.decrypt(k.encKey, blob, 'alice'), plain);
  });

  await ta('同一明文两次加密结果不同（IV 随机）', async () => {
    const k = await C.deriveKeys('pw', 'salt-123456');
    const one = await C.encrypt(k.encKey, 'same', 'alice');
    const two = await C.encrypt(k.encKey, 'same', 'alice');
    ok(one !== two, '两次密文不该相同');
  });

  await ta('换个用户名（AAD 不同）解不开', async () => {
    const k = await C.deriveKeys('pw', 'salt-123456');
    const blob = await C.encrypt(k.encKey, 'secret', 'alice');
    let threw = false;
    try { await C.decrypt(k.encKey, blob, 'bob'); } catch (e) { threw = true; }
    ok(threw, 'AAD 变了应该解密失败');
  });

  await ta('换密码解不开旧密文', async () => {
    const oldKey = await C.deriveKeys('pw', 'salt-123456');
    const newKey = await C.deriveKeys('pw2', 'salt-123456');
    const blob = await C.encrypt(oldKey.encKey, 'secret', 'alice');
    let threw = false;
    try { await C.decrypt(newKey.encKey, blob, 'alice'); } catch (e) { threw = true; }
    ok(threw, '换密码应该解不开');
  });

  console.log('\n恢复码');

  await ta('恢复码是 5 组 4 位', async () => {
    const code = C.randomRecovery();
    ok(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){4}$/.test(code), '格式不对：' + code);
  });

  await ta('恢复码输入容错（大小写、横线、易混字符）', async () => {
    const code = '0QGC-9TH0-VRRB-KKC0-QGKZ';
    eq(C.normalizeRecovery(code.toLowerCase()), '0QGC9TH0VRRBKKC0QGKZ');
    eq(C.normalizeRecovery('0QGC 9TH0 VRRB KKC0 QGKZ'), '0QGC9TH0VRRBKKC0QGKZ');
    eq(C.normalizeRecovery('OQGC-9THO-VRRB-KKCO-QGKZ'), '0QGC9TH0VRRBKKC0QGKZ');
    eq(C.normalizeRecovery('0QGC-9TH0-VRRB-KKC0-QGKZ'.replace(/0/g, 'O')), '0QGC9TH0VRRBKKC0QGKZ');
  });

  await ta('恢复码太短会报错', async () => {
    let threw = false;
    try { await C.recoveryKey('ABC'); } catch (e) { threw = true; }
    ok(threw, '短码应该被拒绝');
  });

  console.log('\n恢复流程（keyWrap）');

  await ta('恢复码能解出 encKey，并用新密码重新加密', async () => {
    const name = 'alice';
    const code = C.randomRecovery();
    const rk = await C.recoveryKey(code);

    const oldKeys = await C.deriveKeys('old-password', C.randomSalt());
    const wrap = await C.wrapKey(rk, oldKeys.encKey, name);
    const plain = JSON.stringify({ hello: '课表' });
    const blob = await C.encrypt(oldKeys.encKey, plain, name);

    /* 忘了密码：用恢复码解出 encKey，再解备份 */
    const recovered = await C.unwrapKey(await C.recoveryKey(code), wrap, name);
    eq(C.bytesToHex(recovered), C.bytesToHex(oldKeys.encKey), '恢复出的钥匙不一致');
    eq(await C.decrypt(recovered, blob, name), plain);

    /* 换新密码：新钥匙重新加密，旧钥匙作废 */
    const newKeys = await C.deriveKeys('new-password', C.randomSalt());
    const rewrapped = await C.wrapKey(rk, newKeys.encKey, name);
    const reblob = await C.encrypt(newKeys.encKey, plain, name);
    eq(await C.decrypt(newKeys.encKey, reblob, name), plain);

    const againKeys = await C.unwrapKey(await C.recoveryKey(code), rewrapped, name);
    eq(C.bytesToHex(againKeys), C.bytesToHex(newKeys.encKey), '重包后的钥匙不一致');

    let threw = false;
    try { await C.decrypt(newKeys.encKey, blob, name); } catch (e) { threw = true; }
    ok(threw, '旧密文不该还能用新钥匙解开');
  });

  await ta('错误的恢复码解不开 keyWrap', async () => {
    const name = 'alice';
    const rk = await C.recoveryKey(C.randomRecovery());
    const keys = await C.deriveKeys('pw', 'salt-123456');
    const wrap = await C.wrapKey(rk, keys.encKey, name);
    const wrong = await C.recoveryKey(C.randomRecovery());
    let threw = false;
    try { await C.unwrapKey(wrong, wrap, name); } catch (e) { threw = true; }
    ok(threw, '错误的恢复码应该失败');
  });

  await ta('同步载荷剔除本机背景图（避免密文超过服务端 256KB 上限），其余设置保留', async () => {
    const mem = {};
    globalThis.localStorage = {
      getItem: k => (k in mem ? mem[k] : null),
      setItem: (k, v) => { mem[k] = String(v); },
      removeItem: k => { delete mem[k]; }
    };
    globalThis.SakuraStore = { settings: { bgImage: 'x', bgDim: 45 } };
    globalThis.SakuraSyncCrypto = C;
    require('../assets/js/sync.js');
    const Sync = globalThis.SakuraSync;
    const json = JSON.stringify({
      app: 'sakura-schedule',
      db: { settings: { bgImage: 'data:image/jpeg;base64,' + 'A'.repeat(800), bgDim: 45, theme: 'sakura' } }
    });
    const out = JSON.parse(Sync.cloudPayload(json));
    eq(out.db.settings.bgImage, undefined);
    eq(out.db.settings.bgDim, 45);
    eq(out.db.settings.theme, 'sakura');
    eq(Sync.cloudPayload('{bad json'), '{bad json');
  });

  await ta('mergeUpload 冲突时拉云端、合并后按最新 rev 上传', async () => {
    const name = 'alice';
    const keys = await C.deriveKeys('pw', 'salt-123456');
    const mem2 = {
      'sakura.sync.v1': JSON.stringify({
        name: name, token: 'tok',
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
        encKey: C.bytesToB64(keys.encKey),
        endpoint: 'https://sync.test'
      })
    };
    globalThis.localStorage = {
      getItem: k => (k in mem2 ? mem2[k] : null),
      setItem: (k, v) => { mem2[k] = String(v); },
      removeItem: k => { delete mem2[k]; }
    };

    const remoteDb = { db: { schedules: [{ id: 's1', name: 'x' }], courses: [{ id: 'crs-remote', scheduleId: 's1', name: '远端' }], overrides: [], settings: {} } };
    const remoteBlob = await C.encrypt(keys.encKey, JSON.stringify(remoteDb), name);

    let mergedArg = null;
    globalThis.SakuraStore = {
      settings: {},
      mergeRemote(r) { mergedArg = r; return { schedules: 0, courses: 1, overrides: 0 }; },
      exportJSON() { return JSON.stringify({ db: { schedules: [], courses: [], overrides: [], settings: {} } }); }
    };

    const methods = [];
    globalThis.fetch = async (url, opts) => {
      methods.push((opts && opts.method) || 'GET');
      if ((opts && opts.method) === 'PUT') return { ok: true, json: async () => ({ rev: 7 }) };
      return { ok: true, json: async () => ({ rev: 6, blob: remoteBlob, updatedAt: 1 }) };
    };

    delete require.cache[require.resolve('../assets/js/sync.js')];
    require('../assets/js/sync.js');
    const Sync2 = globalThis.SakuraSync;

    const r = await Sync2.mergeUpload();
    eq(r.rev, 7);
    eq(r.courses, 1);
    ok(mergedArg && mergedArg.db && mergedArg.db.courses[0].id === 'crs-remote', '应把云端明文交给 mergeRemote');
    eq(methods.length, 2);
    eq(methods[0], 'GET');
    eq(methods[1], 'PUT');
  });

  console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败\n');
  process.exit(fail ? 1 : 0);
})().catch(e => {
  console.error('未捕获错误', e);
  process.exit(1);
});
