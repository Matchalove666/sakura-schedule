'use strict';
const assert = require('node:assert/strict');
const C = require('../assets/js/context.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.error('  ✗ ' + name + '\n    ' + e.message); }
}

console.log('\n本地情境感知（预埋引擎）');

t('默认所有开关均为 false（不擅自运行）', () => {
  assert.equal(C.FLAGS.clipboardSniff, false);
  assert.equal(C.FLAGS.notificationWatch, false);
  assert.equal(C.FLAGS.campusContext, false);
  assert.equal(C.FLAGS.focusReminder, false);
  assert.equal(C.handleNotificationPayload({ title: '停课通知', text: '明天高等数学停课' }), null);
  assert.equal(C.evaluateCampusContext(), null);
  assert.equal(C.evaluateFocusState(), null);
});

t('inspectClipboard 识别分享码与教务网址', () => {
  const sc = C.inspectClipboard('SAKURA:abcd1234EFGH5678');
  assert.equal(sc && sc.type, 'share-code');
  const sc1 = C.inspectClipboard('SAKURA1-eyJ2IjoxLCJuIjoiVGVzdCJ9');
  assert.equal(sc1 && sc1.type, 'share-code');
  const edu = C.inspectClipboard('https://jwglxt.example.edu.cn/xtgl/login_slogin.html');
  assert.equal(edu && edu.type, 'edu-url');
  assert.equal(C.inspectClipboard('今天天气真不错'), null);
});

t('parseNotice 识别停课 / 调课 / 换教室 / 考试并提取提示', () => {
  const cancel = C.parseNotice('通知：明天 14:00-15:40 高等数学停课一次');
  assert.equal(cancel && cancel.kind, 'cancel');
  assert.equal(cancel.dateHint, '明天');
  assert.equal(cancel.timeHint, '14:00–15:40');

  const room = C.parseNotice('大学物理教室变更，改到 教A-401');
  assert.ok(room && room.kinds.includes('room'));
  assert.equal(room.roomHint, '教A-401');

  const move = C.parseNotice('因调课，本周五的高数改到下周一上课');
  assert.equal(move && move.roomHint, '', '时间短语不应被误识别成教室名');

  const exam = C.parseNotice('线性代数期末考试安排在 12月28日 09:00-11:00');
  assert.equal(exam && exam.kind, 'exam');
  assert.equal(exam.dateHint, '12月28日');

  assert.equal(C.parseNotice('晚上一起去吃火锅吧'), null);
});

(async () => {
  const res = await C.checkClipboardNow(async () => 'SAKURA:abcd1234EFGH5678');
  try {
    assert.equal(res, null);
    pass++;
    console.log('  ✓ checkClipboardNow 在关闭状态下恒返回 null');
  } catch (e) {
    fail++;
    console.error('  ✗ checkClipboardNow 在关闭状态下恒返回 null\n    ' + e.message);
  }
  console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
})();
