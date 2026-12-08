/* i18n.test.js — 中英切换缺词条检测回归测试（Node 直跑：node tests/i18n.test.js） */
const assert = require('node:assert/strict');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
}

const I18n = require('../assets/js/i18n.js');

console.log('\n翻译');
t('已知词条可翻译', () => {
  assert.equal(I18n.translate('周一'), 'Mon');
  assert.equal(I18n.translate('樱花课程表'), 'Sakura Schedule');
});
t('未收录词条保持原文并进入缺失集合', () => {
  I18n.beginCollect();
  const raw = '这是一条尚未收录的界面文案';
  assert.equal(I18n.translate(raw), raw);
  assert.ok(I18n.missingKeys().includes(raw));
});
t('纯英文/空白不计入缺失', () => {
  I18n.beginCollect();
  I18n.translate('Hello');
  I18n.translate('');
  assert.equal(I18n.missingKeys().length, 0);
});

console.log('\n繁体转换');
t('简繁单字转换', () => {
  assert.equal(I18n.toTraditional('课程表'), '課程表');
  assert.equal(I18n.toTraditional('数据与备份'), '數據與備份');
  assert.equal(I18n.toTraditional('本周节奏'), '本週節奏');
});
t('多字短语优先处理歧义', () => {
  assert.equal(I18n.toTraditional('这里'), '這裡');
  assert.equal(I18n.toTraditional('以后'), '以後');
  assert.equal(I18n.toTraditional('本周'), '本週');
});
t('英文与数字原样保留', () => {
  assert.equal(I18n.toTraditional('Week 1 / 18'), 'Week 1 / 18');
  assert.equal(I18n.toTraditional(''), '');
});

console.log('\n系统语言检测');
t('简中/繁中/英文判定', () => {
  const setNav = lang => Object.defineProperty(globalThis, 'navigator', {
    value: { language: lang, languages: [lang] }, configurable: true, writable: true
  });
  setNav('zh-CN'); assert.equal(I18n.detectSystemLang(), 'zh');
  setNav('zh-TW'); assert.equal(I18n.detectSystemLang(), 'zh-TW');
  setNav('zh-Hant-HK'); assert.equal(I18n.detectSystemLang(), 'zh-TW');
  setNav('en-US'); assert.equal(I18n.detectSystemLang(), 'en');
});

console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
