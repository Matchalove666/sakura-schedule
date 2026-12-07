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

console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
