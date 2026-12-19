/* feedback.test.js — 反馈诊断信息与错误缓冲回归测试（Node 直跑：node tests/feedback.test.js） */
const assert = require('node:assert/strict');

/* 最小浏览器环境 mock */
global.window = globalThis;
/* Node 21+ 内置了只读 navigator，须用 defineProperty 覆盖 */
Object.defineProperty(globalThis, 'navigator', {
  value: {
    userAgent: 'Mozilla/5.0 TestBrowser',
    language: 'zh-CN',
    clipboard: { writeText: async t => { global.__clip = t; } }
  },
  configurable: true, writable: true
});
global.screen = { width: 1080, height: 2400 };
global.devicePixelRatio = 2.75;
global.localStorage = { getItem(k) { return k === 'sakura.db.v1' ? 'x'.repeat(1200) : null; } };
global.indexedDB = {};
global.innerWidth = 1080;
global.innerHeight = 2400;

const FB = require('../assets/js/feedback.js');

let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
}

(async () => {
  console.log('\n诊断信息');
  await t('diagnostics 含版本/平台/UA/存储/屏幕', () => {
    const d = FB.diagnostics();
    assert.equal(d.version, 'unknown'); // 无 SakuraUI 时兜底
    assert.equal(d.platform, 'Web');
    assert.equal(d.ua, 'Mozilla/5.0 TestBrowser');
    assert.equal(d.lang, 'zh-CN');
    assert.equal(d.screen, '1080x2400@2.75');
    assert.ok(d.storage.indexOf('local 1200B') >= 0);
  });
  await t('platform 识别 Android / Electron', () => {
    global.SakuraNative = { available: true };
    assert.equal(FB.diagnostics().platform, 'Android');
    delete global.SakuraNative;
    global.electronSave = {};
    assert.equal(FB.diagnostics().platform, 'Electron');
    delete global.electronSave;
    assert.equal(FB.diagnostics().platform, 'Web');
  });

  console.log('\n错误缓冲');
  await t('环形缓冲容量上限 20 条', () => {
    for (let i = 0; i < 25; i++) FB.recordError('error', 'err ' + i, 'stack ' + i);
    const list = FB.errors();
    assert.equal(list.length, 20);
    assert.equal(list[0].msg, 'err 5'); // 最早 5 条被挤出
    assert.equal(list[19].msg, 'err 24');
  });
  await t('超长 message 截断到 300 字符', () => {
    FB.recordError('error', 'x'.repeat(500), '');
    const list = FB.errors();
    assert.equal(list[list.length - 1].msg.length, 300);
  });

  console.log('\n诊断文本与问卷 URL');
  await t('diagnosticText 含标题与报错段', () => {
    const txt = FB.diagnosticText();
    assert.ok(txt.indexOf('樱花课程表 · 问题反馈') >= 0);
    assert.ok(txt.indexOf('版本：v') >= 0);
    assert.ok(txt.indexOf('最近报错') >= 0);
  });
  await t('feedbackUrl 拼接 version/platform/ua 参数', () => {
    const u = FB.feedbackUrl();
    assert.ok(u.indexOf('?version=') >= 0);
    assert.ok(u.indexOf('&platform=') >= 0);
    assert.ok(u.indexOf('&ua=') >= 0);
  });

  console.log('\n复制诊断');
  await t('copyDiagnostics 走剪贴板并返回 true', async () => {
    const ok = await FB.copyDiagnostics();
    assert.equal(ok, true);
    assert.ok(global.__clip.indexOf('樱花课程表 · 问题反馈') >= 0);
  });

  console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
})();
