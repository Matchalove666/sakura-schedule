/* store.test.js — 仓储层数据安全回归测试（Node 直跑：node tests/store.test.js）
 * 覆盖：正常初始化、损坏数据旁路保留 + 事件、保存失败事件、导入前快照与失败回滚。 */
const assert = require('node:assert/strict');

/* ---- 最小浏览器环境 mock ---- */
global.window = globalThis;
const mem = {};
let failSet = false;
global.localStorage = {
  getItem(k) { return (k in mem ? mem[k] : null); },
  setItem(k, v) { if (failSet) throw new Error('quota exceeded'); mem[k] = String(v); },
  removeItem(k) { delete mem[k]; }
};
const events = [];
global.Event = class { constructor(type) { this.type = type; } };
global.dispatchEvent = e => { events.push(e.type); };

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
}

require('../assets/js/domain.js');
const Store = require('../assets/js/store.js');

console.log('\n初始化与保存');
t('空存储首次初始化创建默认课表', () => {
  Store.init();
  assert.ok(Store.schedules.length >= 1);
  assert.ok(mem['sakura.db.v1']);
});

console.log('\n损坏数据处理');
t('损坏数据重建并旁路保留原文、发出 sakura:corrupt', () => {
  const garbage = '{{{{ 这不是合法 JSON';
  mem['sakura.db.v1'] = garbage;
  const before = events.length;
  Store.init();
  assert.equal(mem['sakura.db.v1.corrupt'], garbage);
  assert.ok(events.slice(before).includes('sakura:corrupt'));
  assert.ok(Store.schedules.length >= 1);
});

console.log('\n保存失败');
t('setItem 抛错时 save 返回 false 并发出 sakura:save-error', () => {
  failSet = true;
  const before = events.length;
  const ok = Store.save();
  assert.equal(ok, false);
  assert.ok(events.slice(before).includes('sakura:save-error'));
  failSet = false;
});

console.log('\n导入回滚');
t('保存失败时 importJSON 回滚到导入前状态并抛错', () => {
  Store.resetAll();
  const sid = Store.activeScheduleId;
  Store.addCourses(sid, [{ name: '高等数学', teacher: '张老师', sessions: [{ day: 1, start: 1, end: 2, weeks: [1] }] }]);
  assert.equal(Store.db.courses.length, 1);
  const backup = Store.exportJSON();

  Store.resetAll();
  assert.equal(Store.db.courses.length, 0);

  failSet = true;
  let threw = false;
  try { Store.importJSON(backup, false); } catch (e) { threw = true; }
  assert.ok(threw);
  assert.equal(Store.db.courses.length, 0, '导入失败后课程数应回滚为 0');
  failSet = false;
});
t('正常情况下 importJSON 生效', () => {
  Store.resetAll();
  const backup = Store.exportJSON();
  Store.resetAll();
  Store.addCourses(Store.activeScheduleId, [{ name: '语文', sessions: [{ day: 2, start: 3, end: 4, weeks: [1] }] }]);
  assert.equal(Store.db.courses.length, 1);
  // 再导回一份空备份，验证覆盖导入正常
  Store.importJSON(backup, false);
  assert.equal(Store.db.courses.length, 0);
});

console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
