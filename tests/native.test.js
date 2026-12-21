/* native.test.js — Android 桥 JS 侧：测试上课提醒（临时「测试课程」闹钟）回归测试
   Node 直跑：node tests/native.test.js */
const assert = require('node:assert/strict');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
}

/* 在 Node 里搭一个最小的 window + AndroidSakura 桥，让 native.js 以为自己在 WebView 里 */
global.window = global;
const D = require('../assets/js/domain.js');
global.SakuraI18n = null;

const store = {
  settings: {
    reminder: true, leadMinutes: 10, endReminder: false, endLeadMinutes: 0,
    notifyVibrate: true, notifyPersistent: false, dailyDigest: false
  },
  activeSchedule() {
    return { id: 'sch-test', name: '测试课表', startDate: D.ymd(new Date()), totalWeeks: 18, sections: D.DEFAULT_SECTIONS };
  },
  coursesOf() { return []; },
  overridesOf() { return []; }
};
global.SakuraStore = store;

let synced = null;
let exactOpened = 0;
let batteryAsked = 0;
let appSettingsOpened = 0;
let fullScreenOpened = 0;
global.AndroidSakura = {
  status() { return JSON.stringify({ native: true, notifications: true, exact: false, calendar: true, alarms: 0, batteryFree: false, fullScreen: false }); },
  syncAlarms(json) { synced = JSON.parse(json || '[]'); },
  openExactAlarmSettings() { exactOpened++; },
  requestIgnoreBattery() { batteryAsked++; },
  openAppSettings() { appSettingsOpened++; },
  openFullScreenSettings() { fullScreenOpened++; }
};

require('../assets/js/native.js');
const N = global.SakuraNative;

console.log('\n测试上课提醒（原生闹钟链路）');

t('testClassReminder 生成 5 秒后到点的「测试课程」上课闹钟', () => {
  synced = null;
  const t0 = Date.now();
  const ok = N.testClassReminder(5000);
  const t1 = Date.now();
  assert.equal(ok, true);
  assert.ok(Array.isArray(synced) && synced.length === 1, '应同步 1 条闹钟，实际 ' + (synced && synced.length));
  const a = synced[0];
  assert.equal(a.title, '测试课程');
  assert.equal(a.head, '上课了');
  assert.equal(a.lead, 0, 'lead 为 0：到点即响');
  assert.ok(a.at >= t0 + 5000 && a.at <= t1 + 5000, 'at 应在点击后 5 秒左右，实际 ' + (a.at - t0) + 'ms');
  assert.ok(/^\d{2}:\d{2} · 测试提醒$/.test(a.body), 'body 应含时间与「测试提醒」：' + a.body);
  assert.ok(String(a.id).indexOf('test|') === 0, 'id 应带 test| 前缀：' + a.id);
  assert.equal(a.date, D.ymd(new Date(a.at)));
  assert.equal(a.persistent, false);
  assert.equal(a.vibrate, true);
});

t('测试闹钟进入 alarmList，且不修改课表 / 设置数据', () => {
  const before = JSON.stringify(store.settings);
  const list = N.alarmList();
  assert.equal(list.length, 1);
  assert.ok(String(list[0].id).indexOf('test|') === 0);
  assert.equal(JSON.stringify(store.settings), before, '测试不应改动 settings');
  assert.equal(store.coursesOf().length, 0, '测试课程不进课表');
});

t('「开启提醒」关着时测试闹钟仍能排上', () => {
  store.settings.reminder = false;
  const list = N.alarmList();
  assert.equal(list.length, 1);
  assert.equal(list[0].title, '测试课程');
  store.settings.reminder = true;
});

t('过期后的测试闹钟不再进入 alarmList', () => {
  const realNow = Date.now;
  try {
    Date.now = () => realNow() + 10 * 60 * 1000;
    const list = N.alarmList();
    assert.equal(list.filter(a => String(a.id).indexOf('test|') === 0).length, 0);
  } finally {
    Date.now = realNow;
  }
});

console.log('\n精确闹钟（Android 12+「闹钟和提醒」）');

t('status 透传精确闹钟状态', () => {
  const st = N.status();
  assert.equal(st.exact, false);
});

t('openExactAlarmSettings 透传到原生设置页', () => {
  const before = exactOpened;
  N.openExactAlarmSettings();
  assert.equal(exactOpened, before + 1);
});

console.log('\n后台运行引导（自启动 / 电池优化）');

t('requestIgnoreBattery 透传到系统「忽略电池优化」确认框', () => {
  const before = batteryAsked;
  N.requestIgnoreBattery();
  assert.equal(batteryAsked, before + 1);
});

t('openAppSettings 透传到应用信息页', () => {
  const before = appSettingsOpened;
  N.openAppSettings();
  assert.equal(appSettingsOpened, before + 1);
});

t('status 透传原生已存闹钟条数与电池优化状态', () => {
  const st = N.status();
  assert.equal(st.alarms, 0);
  assert.equal(st.batteryFree, false);
});

console.log('\n全屏提醒（测试全屏提醒）');

t('testFullScreenReminder 生成 5 秒后到点、带全屏标记的「测试课程」闹钟', () => {
  synced = null;
  const t0 = Date.now();
  const ok = N.testFullScreenReminder(5000);
  const t1 = Date.now();
  assert.equal(ok, true);
  assert.ok(Array.isArray(synced) && synced.length === 1, '应同步 1 条，实际 ' + (synced && synced.length));
  const a = synced[0];
  assert.equal(a.title, '测试课程');
  assert.equal(a.full, true, '全屏提醒测试的闹钟应带 full 标记');
  assert.equal(a.lead, 0);
  assert.ok(String(a.id).indexOf('testfs|') === 0, 'id 应带 testfs| 前缀：' + a.id);
  assert.ok(a.at >= t0 + 5000 && a.at <= t1 + 5000, 'at 应在 5 秒左右');
  assert.ok(/^\d{2}:\d{2} · 全屏提醒测试$/.test(a.body), 'body 应含时间与「全屏提醒测试」：' + a.body);
});

t('status 透传全屏通知权限状态', () => {
  assert.equal(N.status().fullScreen, false);
});

t('openFullScreenSettings 透传到系统「全屏通知」设置页', () => {
  const before = fullScreenOpened;
  N.openFullScreenSettings();
  assert.equal(fullScreenOpened, before + 1);
});

console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败\n');
process.exit(fail ? 1 : 0);
