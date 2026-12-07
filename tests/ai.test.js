/* 樱花课程表 · AI 助手逻辑测试
 * 覆盖：意图解析、动作解析、无 Key 判定、apply/undo。
 * 依赖 domain.js 的纯逻辑；SakuraStore 用最小 mock（ai.js 只调用其少数几个方法）。 */
const assert = require('node:assert/strict');
const D = require('../assets/js/domain.js');

let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
}

/* ---- 最小 SakuraStore mock ---- */
function makeStore() {
  return {
    settings: { theme: 'sakura', ai: { baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' } },
    courses: [],
    calls: [],
    activeSchedule() {
      return { id: 'sch1', name: '测试课表', startDate: '2026-09-07', totalWeeks: 18, sections: D.DEFAULT_SECTIONS };
    },
    coursesOf() { return this.courses; },
    upsertCourse(d) { this.calls.push(['upsertCourse', d]); return d; },
    deleteCourse(id) { this.calls.push(['deleteCourse', id]); },
    upsertOverride(d) { this.calls.push(['upsertOverride', d]); },
    replaceCourses(sid, drafts) { this.calls.push(['replaceCourses', drafts]); return drafts.length; },
    exportJSON() { return JSON.stringify({ db: { settings: this.settings } }); },
    importJSON(text) { this.calls.push(['importJSON', text]); return { schedules: 1, courses: 0 }; }
  };
}

const store = makeStore();
globalThis.SakuraDomain = D;
globalThis.SakuraStore = store;
/* AI 密钥现在从 SakuraSecret 读，这里用最小 mock 模拟 */
let mockKey = '';
globalThis.SakuraSecret = { getKey: () => mockKey };
const AI = require('../assets/js/ai.js');

const COURSE = {
  id: 'c1', scheduleId: 'sch1', name: '数据结构', teacher: '王老师', location: 'B-203',
  color: '#3F7DA3', note: '',
  sessions: [{ id: 's1', day: 3, start: 3, end: 4, weeks: [1, 2, 3], location: 'B-203', teacher: '' }]
};

(async () => {
  console.log('\n意图解析');
  await t('JSON 对象 → reply + actions', () => {
    const r = AI.parseIntent('{"reply":"好","actions":[{"op":"answer"}]}');
    assert.equal(r.reply, '好');
    assert.equal(r.actions.length, 1);
  });
  await t('markdown 包裹的 JSON 也能解析', () => {
    const r = AI.parseIntent('```json\n{"reply":"ok","actions":[]}\n```');
    assert.equal(r.reply, 'ok');
  });
  await t('纯文本回落为 reply、无动作', () => {
    const r = AI.parseIntent('你好，请帮我看看课表');
    assert.equal(r.reply, '你好，请帮我看看课表');
    assert.deepEqual(r.actions, []);
  });
  await t('空内容不报错', () => {
    const r = AI.parseIntent('');
    assert.deepEqual(r.actions, []);
  });

  console.log('\n配置判定');
  await t('无 Key 视为未配置', () => {
    mockKey = '';
    assert.equal(AI.configured(), false);
  });
  await t('有 Key 视为已配置', () => {
    mockKey = 'sk-test';
    assert.equal(AI.configured(), true);
  });

  console.log('\n动作解析');
  await t('add_course', () => {
    store.courses = [];
    const r = AI.resolve([{ op: 'add_course', data: { name: '高数', teacher: '李', location: 'A-101', sessions: [{ day: 1, start: 1, end: 2, weeks: [1, 2] }] } }]);
    assert.equal(r.errors.length, 0);
    assert.equal(r.preview.length, 1);
    assert.equal(r.preview[0].kind, 'add');
  });
  await t('update_course 按名称匹配', () => {
    store.courses = [COURSE];
    const r = AI.resolve([{ op: 'update_course', match: { name: '数据结构' }, patch: { teacher: '赵老师' } }]);
    assert.equal(r.errors.length, 0);
    assert.ok(r.preview[0].detail.indexOf('老师') >= 0);
  });
  await t('delete_course', () => {
    store.courses = [COURSE];
    const r = AI.resolve([{ op: 'delete_course', match: { name: '数据结构' } }]);
    assert.equal(r.errors.length, 0);
    assert.equal(r.preview[0].kind, 'del');
  });
  await t('set_weeks 产出周次摘要', () => {
    store.courses = [COURSE];
    const r = AI.resolve([{ op: 'set_weeks', match: { name: '数据结构' }, weeks: '1-16' }]);
    assert.equal(r.errors.length, 0);
    assert.ok(r.preview[0].detail.indexOf('周') >= 0);
  });
  await t('找不到课程会报错', () => {
    store.courses = [];
    const r = AI.resolve([{ op: 'delete_course', match: { name: '不存在的课' } }]);
    assert.equal(r.errors.length, 1);
  });
  await t('未知 op 会报错', () => {
    store.courses = [];
    const r = AI.resolve([{ op: 'do_something_else' }]);
    assert.equal(r.errors.length, 1);
  });

  console.log('\n应用与撤销');
  await t('apply 落库并留快照', () => {
    store.courses = [];
    store.calls.length = 0;
    const r = AI.resolve([{ op: 'add_course', data: { name: '体育', sessions: [{ day: 2, start: 5, end: 6, weeks: [1, 2, 3] }] } }]);
    const n = AI.apply(r.preview);
    assert.equal(n, 1);
    assert.ok(store.calls.some(c => c[0] === 'upsertCourse'));
  });
  await t('undo 恢复快照', () => {
    store.calls.length = 0;
    assert.equal(AI.undo(), true);
    assert.ok(store.calls.some(c => c[0] === 'importJSON'));
  });

  console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
  process.exitCode = fail ? 1 : 0;
})();
