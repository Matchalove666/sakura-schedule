/* importer.test.js — 智能导入解析回归测试（Node 直跑：node tests/importer.test.js） */
const assert = require('node:assert/strict');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
}

require('../assets/js/domain.js');
const T = require('../assets/js/importer.js');

console.log('\n自描述文本解析');
t('单门课：课程名/教师/教室/节次/周次解析正确', () => {
  const out = T.parseTimetableText('12345678-高等数学[01] 张老师 1-16周,星期1,1-2节,教A101', 18);
  assert.equal(out.length, 1);
  assert.equal(out[0].name, '高等数学');
  assert.equal(out[0].teacher, '张老师');
  assert.equal(out[0].location, '教A101');
  assert.equal(out[0].sessions[0].day, 1);
  assert.equal(out[0].sessions[0].start, 1);
  assert.equal(out[0].sessions[0].end, 2);
  assert.equal(out[0].sessions[0].weeks.length, 16);
});
t('多门课均被识别', () => {
  const out = T.parseTimetableText(
    '12345678-高等数学[01] 张老师 1-16周,星期1,1-2节,教A101 ' +
    '23456789-大学英语[02] 李老师 1-8周,星期3,3-4节,教B202',
    18
  );
  assert.equal(out.length, 2);
  assert.equal(out[1].name, '大学英语');
});

console.log('\n网格表解析');
t('行=节次、列=星期的网格表可解析', () => {
  const rows = [
    ['', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'],
    ['1-2节', '高等数学\n1-16周\n教A101', '', '大学英语\n1-8周\n教B202']
  ];
  const out = T.parseGrid(rows, 18);
  assert.equal(out.length, 2);
  const gs = out.find(c => c.name === '高等数学');
  assert.ok(gs);
  assert.equal(gs.sessions[0].day, 1);
  const eng = out.find(c => c.name === '大学英语');
  assert.equal(eng.sessions[0].day, 3);
});

console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
