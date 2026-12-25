/* secret.test.js — 敏感信息存储三端路由回归测试（Node 直跑：node tests/secret.test.js） */
const assert = require('node:assert/strict');

/* 最小浏览器环境 mock */
global.window = globalThis;
const mem = {};
global.sessionStorage = {
  getItem(k) { return (k in mem ? mem[k] : null); },
  setItem(k, v) { mem[k] = String(v); },
  removeItem(k) { delete mem[k]; }
};

const Secret = require('../assets/js/secret.js');

let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
}

(async () => {
  console.log('\nWeb 后端（sessionStorage）');
  await t('默认 web 后端、非系统钥匙串', () => {
    assert.equal(Secret.backend(), 'web');
    assert.equal(Secret.hasSecure(), false);
  });
  await t('setKey 写入 sessionStorage 并缓存', async () => {
    await Secret.setKey('sk-web-1');
    assert.equal(Secret.getKey(), 'sk-web-1');
    assert.equal(mem['sakura.ai.key'], 'sk-web-1');
  });
  await t('load 从 sessionStorage 恢复', async () => {
    await Secret.setKey('');
    mem['sakura.ai.key'] = 'sk-web-2';
    await Secret.load();
    assert.equal(Secret.getKey(), 'sk-web-2');
  });
  await t('deleteKey 清除', async () => {
    await Secret.deleteKey();
    assert.equal(Secret.getKey(), '');
    assert.ok(!('sakura.ai.key' in mem));
  });

  console.log('\nAndroid 后端（Keystore）');
  let stored = '';
  global.AndroidSakura = {
    secretGet: () => stored,
    secretSet: v => { stored = String(v == null ? '' : v); },
    secretDelete: () => { stored = ''; }
  };
  await t('识别 android 后端、安全存储', () => {
    assert.equal(Secret.backend(), 'android');
    assert.equal(Secret.hasSecure(), true);
  });
  await t('setKey 走 Android 桥', async () => {
    await Secret.setKey('sk-android');
    assert.equal(stored, 'sk-android');
    assert.equal(Secret.getKey(), 'sk-android');
  });
  await t('load 从 Android 桥恢复', async () => {
    await Secret.setKey('');
    stored = 'sk-android-2';
    await Secret.load();
    assert.equal(Secret.getKey(), 'sk-android-2');
  });
  await t('deleteKey 调 Android 桥', async () => {
    await Secret.deleteKey();
    assert.equal(stored, '');
    assert.equal(Secret.getKey(), '');
  });

  console.log('\nWebDAV 应用密码独立槽');
  delete global.AndroidSakura;
  await t('Web 后端 WebDAV 密码存 sessionStorage，独立于 AI Key', async () => {
    await Secret.setWebdav('wd-pass-1');
    assert.equal(mem['sakura.webdav.pass'], 'wd-pass-1');
    assert.equal(await Secret.getWebdav(), 'wd-pass-1');
    await Secret.setKey('sk-keep');
    assert.equal(await Secret.getWebdav(), 'wd-pass-1');
    assert.equal(Secret.getKey(), 'sk-keep');
  });
  let wdStored = '';
  global.AndroidSakura = {
    secretGet: () => stored,
    secretSet: v => { stored = String(v == null ? '' : v); },
    secretDelete: () => { stored = ''; },
    webdavSecretGet: () => wdStored,
    webdavSecretSet: v => { wdStored = String(v == null ? '' : v); }
  };
  await t('Android 后端 WebDAV 密码走独立 Keystore 槽，不覆盖 AI Key', async () => {
    await Secret.setWebdav('wd-android');
    assert.equal(wdStored, 'wd-android');
    assert.equal(await Secret.getWebdav(), 'wd-android');
    await Secret.setKey('sk-android-3');
    assert.equal(wdStored, 'wd-android');
    assert.equal(stored, 'sk-android-3');
  });

  console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
  process.exitCode = fail ? 1 : 0;
})();
