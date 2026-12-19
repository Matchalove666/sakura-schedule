/* 樱花课程表 · AI 助手逻辑测试
 * 覆盖：意图解析、动作解析、无 Key 判定、apply/undo、网络错误/超时/重试/错误分类。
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

  console.log('\n网络错误 / 超时 / 重试');

  const origFetch = globalThis.fetch;
  function fakeResp(status, txt) {
    return { ok: status >= 200 && status < 300, status: status, text: async () => txt };
  }
  function chatBody(reply) {
    const content = JSON.stringify({ reply: reply || '好的', actions: [] });
    return JSON.stringify({ choices: [{ message: { content: content } }] });
  }

  await t('网络失败会自动重试并最终提示网络错误', async () => {
    let calls = 0;
    globalThis.fetch = async () => { calls++; throw new TypeError('Failed to fetch'); };
    await assert.rejects(
      () => AI.chat('你好', [], { retries: 1, retryDelayMs: 1 }),
      /网络请求失败/
    );
    assert.equal(calls, 2);
  });

  await t('瞬时失败重试一次后成功', async () => {
    let calls = 0;
    globalThis.fetch = async () => {
      calls++;
      if (calls === 1) throw new TypeError('Failed to fetch');
      return fakeResp(200, chatBody('重试成功'));
    };
    const r = await AI.chat('你好', [], { retries: 1, retryDelayMs: 1 });
    assert.equal(calls, 2);
    assert.equal(r.reply, '重试成功');
  });

  await t('HTTP 401 不重试并提示 Key 无效', async () => {
    let calls = 0;
    globalThis.fetch = async () => { calls++; return fakeResp(401, '{"error":"bad key"}'); };
    await assert.rejects(
      () => AI.chat('你好', [], { retries: 2, retryDelayMs: 1 }),
      /API Key 无效/
    );
    assert.equal(calls, 1);
  });

  await t('HTTP 5xx 重试后仍失败并提示服务不可用', async () => {
    let calls = 0;
    globalThis.fetch = async () => { calls++; return fakeResp(503, 'oops'); };
    await assert.rejects(
      () => AI.chat('你好', [], { retries: 1, retryDelayMs: 1 }),
      /模型服务暂时不可用（HTTP 503）/
    );
    assert.equal(calls, 2);
  });

  await t('HTTP 429 限流重试后成功', async () => {
    let calls = 0;
    globalThis.fetch = async () => {
      calls++;
      return calls === 1 ? fakeResp(429, 'rate limit') : fakeResp(200, chatBody('限流后成功'));
    };
    const r = await AI.chat('你好', [], { retries: 1, retryDelayMs: 1 });
    assert.equal(calls, 2);
    assert.equal(r.reply, '限流后成功');
  });

  await t('网页 fetch 超时会中止并提示超时', async () => {
    let calls = 0;
    globalThis.fetch = (url, init) => new Promise((resolve, reject) => {
      calls++;
      init.signal.addEventListener('abort', () => {
        const e = new Error('The operation was aborted');
        e.name = 'AbortError';
        reject(e);
      });
    });
    await assert.rejects(
      () => AI.chat('你好', [], { timeoutMs: 30, retries: 0 }),
      /请求超时/
    );
    assert.equal(calls, 1);
  });

  await t('Android 桥超时：回调不来也会拒绝而不是挂起', async () => {
    globalThis.AndroidSakura = { aiRequest() { /* 永不回调 */ } };
    await assert.rejects(
      () => AI.chat('你好', [], { timeoutMs: 30, retries: 0 }),
      /请求超时/
    );
  });

  await t('Android 桥正常回调解析出 reply', async () => {
    let gotId = '';
    globalThis.AndroidSakura = {
      aiRequest(id) {
        gotId = id;
        setTimeout(() => AI.onResult(id, { ok: true, status: 200, body: chatBody('桥成功') }), 5);
      }
    };
    const r = await AI.chat('你好', [], { timeoutMs: 500, retries: 0 });
    assert.equal(gotId.indexOf('ai'), 0);
    assert.equal(r.reply, '桥成功');
  });

  await t('Android 桥必须以对象方法调用（脱离接收者会报 non-injected object）', async () => {
    let receiverOk = false;
    globalThis.AndroidSakura = {
      aiRequest(id) {
        receiverOk = this === globalThis.AndroidSakura;
        if (!receiverOk) throw new Error("Java bridge method can't be invoked on a non-injected object");
        setTimeout(() => AI.onResult(id, { ok: true, status: 200, body: chatBody('带接收者成功') }), 5);
      }
    };
    const r = await AI.chat('你好', [], { timeoutMs: 500, retries: 0 });
    assert.equal(receiverOk, true);
    assert.equal(r.reply, '带接收者成功');
  });

  await t('Android 桥 HTTP 错误按状态分类', async () => {
    globalThis.AndroidSakura = {
      aiRequest(id) {
        setTimeout(() => AI.onResult(id, { ok: true, status: 429, body: 'rate limit' }), 5);
      }
    };
    await assert.rejects(
      () => AI.chat('你好', [], { timeoutMs: 500, retries: 0 }),
      /请求过于频繁/
    );
  });

  await t('桌面桥 electronAi 优先于网页 fetch，并带 Bearer 头', async () => {
    delete globalThis.AndroidSakura;
    let payload = null;
    globalThis.fetch = async () => { throw new Error('不应走 fetch'); };
    globalThis.electronAi = {
      request: async p => { payload = p; return { ok: true, status: 200, body: chatBody('桌面成功') }; }
    };
    const r = await AI.chat('你好', [], { retries: 0 });
    assert.equal(r.reply, '桌面成功');
    assert.ok(payload && /\/chat\/completions$/.test(payload.url));
    assert.equal(payload.headers['Authorization'], 'Bearer sk-test');
    assert.ok(payload.body.indexOf('"model":"deepseek-chat"') >= 0);
  });

  /* 清理网络 mock，恢复全局 fetch */
  delete globalThis.AndroidSakura;
  delete globalThis.electronAi;
  globalThis.fetch = origFetch;

  console.log('\n结果：' + pass + ' 通过，' + fail + ' 失败');
  process.exitCode = fail ? 1 : 0;
})();
