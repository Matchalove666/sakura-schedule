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

  console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
})();
