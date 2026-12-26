/* store.test.js — 仓储层持久化回归测试（Node 直跑：node tests/store.test.js）
 * 覆盖：初始化、损坏恢复、保存失败事件、导入语义、配额估算、IndexedDB 协调恢复。 */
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
global.CustomEvent = class extends global.Event { constructor(type, o) { super(type); this.detail = o && o.detail; } };
global.dispatchEvent = e => { events.push(e.type); };

/* 最小 IndexedDB mock（仅实现 store.js 用到的 open/objectStoreNames/createObjectStore/transaction/get/put） */
function makeFakeIDB() {
  const maps = {};
  const names = new Set();
  const open = () => {
    const req = {};
    setTimeout(() => {
      const conn = {
        objectStoreNames: { contains: n => names.has(n) },
        createObjectStore: n => { names.add(n); if (!maps[n]) maps[n] = new Map(); },
        transaction: storeName => {
          if (!maps[storeName]) maps[storeName] = new Map();
          const st = maps[storeName];
          const tx = {
            objectStore: () => ({
              get: k => { const rq = {}; setTimeout(() => { rq.result = st.get(k) || null; if (rq.onsuccess) rq.onsuccess(); }, 0); return rq; },
              put: (v, k) => { st.set(k, v); }
            })
          };
          setTimeout(() => { if (tx.oncomplete) tx.oncomplete(); }, 0);
          return tx;
        }
      };
      req.result = conn;
      if (req.onupgradeneeded) req.onupgradeneeded();
      if (req.onsuccess) req.onsuccess();
    }, 0);
    return req;
  };
  const seed = (store, key, value) => { names.add(store); if (!maps[store]) maps[store] = new Map(); maps[store].set(key, value); };
  return { open, seed };
}

let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
}

require('../assets/js/domain.js');
const D = globalThis.SakuraDomain;
const Store = require('../assets/js/store.js');

(async () => {
  console.log('\n初始化与保存');
  await t('空存储首次初始化创建默认课表', () => {
    Store.init();
    assert.ok(Store.schedules.length >= 1);
    assert.ok(mem['sakura.db.v1']);
    assert.ok(mem['sakura.db.rev']);
  });

  console.log('\n损坏数据处理');
  await t('损坏数据重建并旁路保留原文、发出 sakura:corrupt', () => {
    const garbage = '{{{{ 这不是合法 JSON';
    mem['sakura.db.v1'] = garbage;
    const before = events.length;
    Store.init();
    assert.equal(mem['sakura.db.v1.corrupt'], garbage);
    assert.ok(events.slice(before).includes('sakura:corrupt'));
    assert.ok(Store.schedules.length >= 1);
  });

  console.log('\n保存失败');
  await t('setItem 抛错时 save 返回 false 并发出 sakura:save-error', () => {
    failSet = true;
    const before = events.length;
    const ok = Store.save();
    assert.equal(ok, false);
    assert.ok(events.slice(before).includes('sakura:save-error'));
    failSet = false;
  });

  console.log('\n导入语义（本地同步写失败不回滚，交由 IndexedDB 兜底）');
  await t('保存失败时 importJSON 仍保留内存数据、不抛错', () => {
    Store.resetAll();
    const sid = Store.activeScheduleId;
    Store.addCourses(sid, [{ name: '高等数学', teacher: '张老师', sessions: [{ day: 1, start: 1, end: 2, weeks: [1] }] }]);
    const backup = Store.exportJSON();
    Store.resetAll();
    assert.equal(Store.db.courses.length, 0);

    failSet = true;
    let threw = false;
    try { Store.importJSON(backup, false); } catch (e) { threw = true; }
    failSet = false;
    assert.ok(!threw);
    assert.equal(Store.db.courses.length, 1, '导入后课程应保留在内存（不回滚）');
  });
  await t('正常情况下 importJSON 生效', () => {
    Store.resetAll();
    const backup = Store.exportJSON();
    Store.resetAll();
    Store.addCourses(Store.activeScheduleId, [{ name: '语文', sessions: [{ day: 2, start: 3, end: 4, weeks: [1] }] }]);
    assert.equal(Store.db.courses.length, 1);
    Store.importJSON(backup, false);
    assert.equal(Store.db.courses.length, 0);
  });

  console.log('\n配额估算');
  await t('usage() 给出字节数与 5MB 配额、比例', () => {
    Store.resetAll();
    Store.addCourses(Store.activeScheduleId, [{ name: '数据结构', sessions: [{ day: 1, start: 1, end: 2, weeks: [1] }] }]);
    const u = Store.usage();
    assert.ok(u.usageBytes > 0);
    assert.equal(u.quotaBytes, 5 * 1024 * 1024);
    assert.ok(u.ratio > 0 && u.ratio < 0.01);
    assert.ok(Store.sizeBytes() > 0);
  });

  console.log('\n节次预设迁移');
  const LEGACY_12 = [
    ['08:00', '08:45'], ['08:55', '09:40'], ['10:00', '10:45'], ['10:55', '11:40'],
    ['14:00', '14:45'], ['14:55', '15:40'], ['16:00', '16:45'], ['16:55', '17:40'],
    ['19:00', '19:45'], ['19:55', '20:40'], ['20:50', '21:35'], ['21:45', '22:30']
  ];
  const LEGACY_13 = [
    ['08:00', '08:45'], ['08:55', '09:40'], ['10:00', '10:45'], ['10:55', '11:40'],
    ['14:00', '14:45'], ['14:55', '15:40'], ['15:55', '16:40'], ['16:50', '17:35'],
    ['17:45', '18:30'], ['19:00', '19:45'], ['19:55', '20:40'], ['20:50', '21:35'],
    ['21:45', '22:20']
  ];
  const toSecs = list => list.map((t, i) => ({ no: i + 1, start: t[0], end: t[1] }));
  const seedDb = (sections, extra) => {
    mem['sakura.db.v1'] = JSON.stringify({
      version: 1,
      activeScheduleId: 's1',
      schedules: [Object.assign({
        id: 's1', name: '测试', startDate: '2026-09-07', totalWeeks: 18,
        sections, createdAt: 1, updatedAt: 1
      }, extra || {})],
      courses: [], overrides: [], settings: {}
    });
    mem['sakura.db.rev'] = '1';
    Store.init();
    return Store.activeSchedule();
  };

  await t('老数据的 13 节历史预设自动升级（第5节13:30、第6节14:30、第9节18:00结束）', () => {
    const s = seedDb(toSecs(LEGACY_13));
    assert.equal(s.sections.length, 13);
    assert.equal(s.sections[4].start, '13:30');
    assert.equal(s.sections[5].start, '14:30');
    assert.equal(s.sections[8].end, '18:00');
    assert.equal(s.sectionsPreset, D.SECTIONS_REV);
  });
  await t('老数据的 12 节历史预设也自动升级到 13 节', () => {
    const s = seedDb(toSecs(LEGACY_12));
    assert.equal(s.sections.length, 13);
    assert.equal(s.sections[4].start, '13:30');
    assert.equal(s.sectionsPreset, D.SECTIONS_REV);
  });
  await t('用户自定义节次保持不变并标记为自定义', () => {
    const custom = toSecs(LEGACY_13);
    custom[5] = { no: 6, start: '15:00', end: '15:45' };
    const s = seedDb(custom);
    assert.equal(s.sections[5].start, '15:00');
    assert.equal(s.sectionsPreset, 0);
  });
  await t('sectionsPreset=2 的课表升级到当前预设', () => {
    const v2 = toSecs(LEGACY_13);
    v2[4] = { no: 5, start: '13:30', end: '14:15' };
    v2[5] = { no: 6, start: '14:25', end: '15:10' };
    v2[6] = { no: 7, start: '15:25', end: '16:10' };
    v2[7] = { no: 8, start: '16:20', end: '17:05' };
    v2[8] = { no: 9, start: '17:15', end: '18:00' };
    const s = seedDb(v2, { sectionsPreset: 2 });
    assert.equal(s.sections[5].start, '14:30');
    assert.equal(s.sectionsPreset, D.SECTIONS_REV);
  });
  await t('sectionsPreset=0 的课表即使节次等于旧预设也不被覆盖', () => {
    const s = seedDb(toSecs(LEGACY_13), { sectionsPreset: 0 });
    assert.equal(s.sections[5].start, '14:55');
    assert.equal(s.sectionsPreset, 0);
  });
  await t('恢复默认节次后预设标记回当前版本', () => {
    const s = seedDb(toSecs(LEGACY_13), { sectionsPreset: 0 });
    Store.updateSchedule(s.id, {
      sections: D.DEFAULT_SECTIONS.map(x => ({ ...x })),
      sectionsPreset: D.SECTIONS_REV
    });
    assert.equal(Store.activeSchedule().sectionsPreset, D.SECTIONS_REV);
    assert.equal(Store.activeSchedule().sections[5].start, '14:30');
  });

  console.log('\nIndexedDB 协调恢复');
  await t('无 IndexedDB 时 hydrate 返回 false', async () => {
    delete global.indexedDB;
    assert.equal(await Store.hydrate(), false);
  });
  await t('localStorage 落后时 hydrate 从 IndexedDB 恢复', async () => {
    const idb = makeFakeIDB();
    global.indexedDB = { open: idb.open };
    Store.resetAll();
    const sid = Store.activeScheduleId;
    Store.addCourses(sid, [
      { name: '语文', sessions: [{ day: 1, start: 1, end: 2, weeks: [1] }] },
      { name: '数学', sessions: [{ day: 2, start: 3, end: 4, weeks: [1] }] }
    ]);
    const twoCourse = JSON.parse(Store.exportJSON()).db;
    Store.resetAll();
    assert.equal(Store.db.courses.length, 0);

    idb.seed('kv', 'db', { rev: 999999, db: JSON.stringify(twoCourse) });
    const restored = await Store.hydrate();
    assert.equal(restored, true);
    assert.equal(Store.db.courses.length, 2, '应从 IndexedDB 恢复出 2 门课');
    delete global.indexedDB;
  });

  console.log('\n导出 / 导入往返');
  await t('exportJSON → importJSON 结构不变（不凭空补 apiKey）', async () => {
    Store.resetAll();
    const before = JSON.stringify(Store.db);
    const json = Store.exportJSON();
    Store.importJSON(json, false);
    assert.equal(JSON.stringify(Store.db), before);
    assert.equal(Store.db.settings.ai.apiKey, undefined);
  });

  console.log('\n课表背景图设置');
  await t('背景图只接受压缩后的图片 data URL，遮罩浓度限制在 0–85', () => {
    Store.init();
    const snap = JSON.parse(Store.exportJSON());
    snap.db.settings.bgImage = 'javascript:alert(1)';
    snap.db.settings.bgDim = 999;
    Store.importJSON(JSON.stringify(snap), false);
    assert.equal(Store.settings.bgImage, '');
    assert.equal(Store.settings.bgDim, 85);
    snap.db.settings.bgImage = 'data:image/jpeg;base64,' + 'A'.repeat(1200);
    snap.db.settings.bgDim = -5;
    Store.importJSON(JSON.stringify(snap), false);
    assert.ok(Store.settings.bgImage.startsWith('data:image/jpeg;base64,'));
    assert.equal(Store.settings.bgDim, 0);
  });

  console.log('\n主题设置');
await t('深色主题 night 在重新初始化后保持不变', () => {
  mem['sakura.db.v1'] = JSON.stringify({
    version: 2,
    activeScheduleId: 's1',
    schedules: [{
      id: 's1', name: '测试', startDate: '2026-09-07', totalWeeks: 18,
      sections: toSecs(LEGACY_12), createdAt: 1, updatedAt: 1
    }],
    courses: [], overrides: [],
    settings: { theme: 'night', haptics: false, toneDefault: 3 }
  });
  mem['sakura.db.rev'] = '1';
  Store.init();
  assert.equal(Store.settings.theme, 'night');
});
await t('非法主题在 normalize 时回落到 sakura', () => {
  const raw = JSON.parse(mem['sakura.db.v1']);
  raw.settings.theme = 'neon';
  mem['sakura.db.v1'] = JSON.stringify(raw);
  Store.init();
  assert.equal(Store.settings.theme, 'sakura');
});
await t('shiftCourse 整体平移周次时同步平移 stoppedFrom', () => {
  const sid = Store.activeSchedule().id;
  const c = Store.upsertCourse({
    scheduleId: sid, name: '平移停课测试',
    sessions: [{ day: 1, start: 1, end: 2, weeks: [1, 2, 3, 4, 5, 6], stoppedFrom: 5 }]
  });
  Store.shiftCourse(c.id, 1);
  assert.equal(Store.course(c.id).sessions[0].stoppedFrom, 6);
  Store.shiftCourse(c.id, -1);
  assert.equal(Store.course(c.id).sessions[0].stoppedFrom, 5);
});
await t('课程 exam / tasks / attendance 与 autoMuteInClass 往返归一化保持一致', () => {
  const sid = Store.activeSchedule().id;
  const c = Store.upsertCourse({
    scheduleId: sid, name: '期末测试课',
    sessions: [{ day: 2, start: 1, end: 2, weeks: [1, 2] }],
    exam: { date: '2027-01-15', start: '09:00', end: '11:00', room: '教A-301', seat: '18' },
    tasks: [{ id: 't1', text: '实验报告一', due: '2027-01-10', done: false }],
    attendance: { leave: 1, absent: 2, limit: 3 }
  });
  Store.updateSettings({ autoMuteInClass: true });
  const snap = JSON.stringify(Store.db);
  Store.importJSON(Store.exportJSON());
  assert.equal(JSON.stringify(Store.db), snap);
  const c2 = Store.course(c.id);
  assert.equal(c2.exam.room, '教A-301');
  assert.equal(c2.tasks.length, 1);
  assert.equal(c2.attendance.absent, 2);
  assert.equal(Store.settings.autoMuteInClass, true);
});
await t('duplicateCourse 复制课程时不共享/不带走原课程的考试、作业与考勤', () => {
  const sid = Store.activeSchedule().id;
  const c = Store.upsertCourse({
    scheduleId: sid, name: '数据结构',
    sessions: [{ day: 3, start: 1, end: 2, weeks: [1, 2, 3] }],
    exam: { date: '2027-01-20', start: '14:00', end: '16:00', room: '教B-101', seat: '5' },
    tasks: [{ id: 't_dup', text: '二叉树实验', due: '', done: false }],
    attendance: { leave: 2, absent: 1, limit: 3 }
  });
  const copy = Store.duplicateCourse(c.id);
  assert.equal(copy.exam.date, '');
  assert.equal(copy.tasks.length, 0);
  assert.equal(copy.attendance.leave, 0);
  assert.equal(copy.attendance.absent, 0);
  copy.sessions[0].weeks.push(4);
  assert.equal(Store.course(c.id).sessions[0].weeks.length, 3);
});
await t('mergeRemote 并集合并：只补本地没有的课程，同 id 本地优先', () => {
  const sid = Store.activeSchedule().id;
  const local = Store.upsertCourse({
    scheduleId: sid, name: '本地课程',
    sessions: [{ day: 1, start: 1, end: 2, weeks: [1, 2, 3] }]
  });
  const remote = JSON.parse(JSON.stringify(Store.db));
  remote.courses.push({
    id: 'crs-remote-1', scheduleId: sid, name: '远端课程',
    sessions: [{ id: 'ses-remote-1', day: 2, start: 1, end: 2, weeks: [1, 2] }]
  });
  remote.courses.find(c => c.id === local.id).name = '远端改过的名字';

  const stats = Store.mergeRemote({ db: remote });
  assert.equal(stats.courses, 1);
  assert.equal(Store.course(local.id).name, '本地课程');
  assert.ok(Store.course('crs-remote-1'));
});
await t('mergeRemote 不动 settings 与当前课表，只并入缺失的调课', () => {
  const sid = Store.activeSchedule().id;
  Store.updateSettings({ theme: 'sakura' });
  Store.db.overrides.push({ id: 'ovr-local', scheduleId: sid, courseId: 'x', sessionId: 'ses-local', date: '2026-09-07', kind: 'cancel', start: '', end: '', location: '', note: '' });

  const remote = JSON.parse(JSON.stringify(Store.db));
  remote.settings.theme = 'night';
  remote.activeScheduleId = 'sch-remote';
  remote.overrides.push({ id: 'ovr-remote', scheduleId: sid, courseId: 'x', sessionId: 'ses-remote', date: '2026-09-08', kind: 'move', start: '10:00', end: '11:00', location: '远', note: '' });

  const stats = Store.mergeRemote({ db: remote });
  assert.equal(stats.overrides, 1);
  assert.equal(Store.settings.theme, 'sakura');
  assert.notEqual(Store.activeSchedule().id, 'sch-remote');
  assert.equal(Store.overridesOf(sid).length, 2);
});

console.log('\n备忘与提醒按课表隔离');
await t('addMemo 写入当前课表，切换课表后旧课表的备忘不再出现在 memos', () => {
  Store.resetAll();
  const a = Store.activeSchedule().id;
  const m = Store.addMemo({ text: '交高数作业', due: '2026-12-30', dueTime: '09:00' });
  assert.equal(m.scheduleId, a);
  assert.equal(Store.memos.length, 1);
  const b = Store.createSchedule('下学期');
  assert.equal(Store.activeSchedule().id, b.id);
  assert.equal(Store.memos.length, 0, '切到新课表后不应看到旧课表的备忘');
  Store.addMemo({ text: '新学期的提醒' });
  assert.equal(Store.memos.length, 1);
  assert.equal(Store.memos[0].text, '新学期的提醒');
  Store.setActive(a);
  assert.equal(Store.memos.length, 1);
  assert.equal(Store.memos[0].text, '交高数作业');
});
await t('旧数据没有 scheduleId 的备忘迁移到当前课表，非法 scheduleId 兜底到当前课表', () => {
  Store.resetAll();
  const sid = Store.activeSchedule().id;
  Store.addMemo({ text: '旧备忘' });
  const backup = JSON.parse(Store.exportJSON());
  delete backup.db.memos[0].scheduleId;
  Store.importJSON(JSON.stringify(backup), false);
  assert.equal(Store.memos.length, 1);
  assert.equal(Store.memos[0].scheduleId, sid);
  const backup2 = JSON.parse(Store.exportJSON());
  backup2.db.memos[0].scheduleId = 'sch-not-exist';
  Store.importJSON(JSON.stringify(backup2), false);
  assert.equal(Store.memos[0].scheduleId, sid);
});
await t('deleteSchedule 同时清理该课表名下的备忘', () => {
  Store.resetAll();
  const a = Store.activeSchedule().id;
  Store.addMemo({ text: 'A 的备忘' });
  const b = Store.createSchedule('要删掉的课表');
  Store.addMemo({ text: 'B 的备忘' });
  assert.equal(Store.db.memos.length, 2);
  assert.equal(Store.deleteSchedule(b.id), true);
  assert.equal(Store.db.memos.length, 1);
  assert.equal(Store.db.memos[0].text, 'A 的备忘');
  Store.setActive(a);
  assert.equal(Store.memos[0].text, 'A 的备忘');
});

await t('全量体检回归：doneAt/paletteId 持久化、mergeRemote 并入备忘、copySchedule 深拷贝与 normalize 防注入', () => {
  Store.resetAll();
  const sid = Store.activeSchedule().id;
  Store.updateStyle({ paletteId: 'morandi' });
  const m = Store.addMemo({ text: '交实验报告' });
  Store.toggleMemo(m.id, true);
  assert.ok(Store.memos[0].doneAt > 0);
  const c = Store.upsertCourse({
    scheduleId: sid, name: '高数',
    tasks: [{ text: '习题1', done: true, doneAt: 1700000000000 }],
    sessions: [{ day: 1, start: 1, end: 2, weeks: [1] }]
  });
  assert.equal(Store.course(c.id).tasks[0].doneAt, 1700000000000);
  Store.init();
  assert.equal(Store.activeSchedule().style.paletteId, 'morandi');
  assert.ok(Store.memos[0].doneAt > 0, '重载后备忘 doneAt 不应丢失');
  assert.equal(Store.course(c.id).tasks[0].doneAt, 1700000000000, '重载后课程任务 doneAt 不应丢失');

  /* copySchedule 深拷贝 tasks */
  const copied = Store.copySchedule(sid, '副本');
  const copiedCourse = Store.coursesOf(copied.id)[0];
  copiedCourse.tasks[0].text = '已改副本';
  assert.equal(Store.course(c.id).tasks[0].text, '习题1');

  /* mergeRemote 并入远端备忘与课程任务 */
  const stats = Store.mergeRemote({
    schedules: [{ id: sid, name: 'x', startDate: '2026-03-02', totalWeeks: 18, sections: Store.activeSchedule().sections }],
    courses: [{ id: c.id, scheduleId: sid, name: '高数', tasks: [{ id: 'tsk-rem', text: '远端作业', done: false }], sessions: [{ day: 1, start: 1, end: 2, weeks: [1] }] }],
    overrides: [],
    memos: [{ id: 'mem-rem-1', scheduleId: sid, text: '远端备忘', pinned: true, done: false }]
  });
  assert.equal(stats.memos, 1);
  assert.ok(Store.db.memos.some(x => x.id === 'mem-rem-1'));
  assert.ok(Store.course(c.id).tasks.some(x => x.id === 'tsk-rem'));

  /* normalize 清洗恶意 id 与非法节次时间 */
  const badBackup = JSON.parse(Store.exportJSON());
  badBackup.db.schedules[0].id = '"><img src=x onerror=alert(1)>';
  badBackup.db.schedules[0].sections[0].start = '"><script>';
  Store.importJSON(JSON.stringify(badBackup), false);
  assert.ok(!Store.activeSchedule().id.includes('<'), '恶意课表 id 应被清洗');
  assert.equal(Store.activeSchedule().sections[0].start, '08:00', '非法节次时间应回落默认值');
});

console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
})();
