/* 樱花课程表 · 节假日/调休数据测试（2026 官方安排） */
const assert = require('node:assert/strict');
const H = require('../assets/js/holidays.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + e.message); }
}

const d = s => new Date(s + 'T00:00:00');

console.log('\n节假日识别');
t('国庆节首日', () => assert.equal(H.holidayOf(d('2026-10-01')), '国庆节'));
t('国庆节末日', () => assert.equal(H.holidayOf(d('2026-10-07')), '国庆节'));
t('春节区间内', () => assert.equal(H.holidayOf(d('2026-02-18')), '春节'));
t('普通工作日不是节假日', () => assert.equal(H.holidayOf(d('2026-10-08')), null));
t('普通周末不是节假日', () => assert.equal(H.holidayOf(d('2026-03-07')), null));

console.log('\n调休识别');
t('国庆调休上班日', () => assert.equal(H.makeupOf(d('2026-10-10')), '国庆调休'));
t('春节调休上班日', () => assert.equal(H.makeupOf(d('2026-02-14')), '春节调休'));
t('非调休日', () => assert.equal(H.makeupOf(d('2026-10-11')), null));

console.log('\n最近节假日');
t('1月前看到元旦', () => assert.equal(H.nextHoliday(d('2025-12-20')).name, '元旦'));
t('年末无更多节假日', () => assert.equal(H.nextHoliday(d('2026-12-07')), null));

console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
process.exitCode = fail ? 1 : 0;
