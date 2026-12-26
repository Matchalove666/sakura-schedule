/* ============================================================================
 * ai.js — AI 助手：让用户用自然语言调整课表
 * 依赖：SakuraDomain / SakuraStore；原生壳通过 AndroidSakura.aiRequest 透传 HTTP（绕开 CORS）
 * 流程：用户输入 → 构建 system prompt（含当前课表快照）→ 调用 LLM（严格 JSON 输出）
 *       → 解析成「改动清单」→ UI 预览 → 用户确认 → 落到 SakuraStore
 * ==========================================================================*/
(function (global) {
  'use strict';

  const D = global.SakuraDomain;
  const S = global.SakuraStore;

  const WD = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const pending = {};        // id -> { resolve, reject }
  let seq = 0;
  let lastSnapshot = null;   // 确认应用前的快照，用于撤销

  function cfg() {
    const a = (S.settings && S.settings.ai) || {};
    const key = (global.SakuraSecret && global.SakuraSecret.getKey()) || '';
    return {
      baseUrl: String(a.baseUrl || 'https://api.deepseek.com').replace(/\/$/, ''),
      apiKey: key,
      model: String(a.model || 'deepseek-chat').trim()
    };
  }

  function configured() {
    return cfg().apiKey.length > 0;
  }

  function normName(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/[\s·.,、()（）【】\[\]《》\-—_+]/g, '');
  }

  function num(v, d, min, max) {
    const n = Number(v);
    if (!isFinite(n)) return d;
    return Math.min(max, Math.max(min, n));
  }

  /* ------------------------- 由原生壳回调 ------------------------- */
  function onResult(id, payload) {
    const p = pending[id];
    if (!p) return;
    delete pending[id];
    if (payload && payload.ok) {
      const status = Number(payload.status) || 200;
      if (status >= 400) { p.reject(httpErr(status, payload.body || '')); return; }
      let data;
      try { data = JSON.parse(payload.body); } catch (e) { data = { _raw: payload.body }; }
      p.resolve({ data, status });
    } else {
      const msg = String((payload && payload.error) || '请求失败');
      if (/timeout|timed out|超时/i.test(msg)) { p.reject(timeoutErr(0)); return; }
      p.reject(errWith('NETWORK', '网络请求失败：' + msg, { retryable: true }));
    }
  }

  /* ------------------------- 请求：超时 / 重试 / 错误分类 ------------------------- */
  /* 默认：网页 fetch 单次 60s；Android 桥 155s（原生侧 连接 30s + 读取 120s，略留余量）；
     瞬时失败（网络错误 / 超时 / 429 / 5xx）自动重试 1 次，4xx 不重试 */
  const REQ = { timeoutMs: 60000, bridgeTimeoutMs: 155000, retries: 1, retryDelayMs: 600 };

  function errWith(code, msg, extra) {
    const e = new Error(msg);
    e.code = code;
    e._cls = true;
    if (extra) Object.assign(e, extra);
    return e;
  }

  function timeoutErr(secs) {
    return errWith('TIMEOUT', '请求超时' + (secs ? '（' + secs + ' 秒）' : '') + '，请检查网络后重试', { retryable: true });
  }

  function httpErr(status, text) {
    const raw = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (status === 401 || status === 403) return errWith('AUTH', 'API Key 无效或没有权限（HTTP ' + status + '）', { status: status, retryable: false });
    if (status === 404) return errWith('NOT_FOUND', '接口地址不存在（HTTP 404），请检查服务地址', { status: status, retryable: false });
    if (status === 429) return errWith('RATE_LIMIT', '请求过于频繁（HTTP 429），请稍后再试', { status: status, retryable: true });
    if (status >= 500) return errWith('SERVER', '模型服务暂时不可用（HTTP ' + status + '）', { status: status, retryable: true });
    return errWith('HTTP', '请求失败（HTTP ' + status + '）' + (raw ? '：' + raw : ''), { status: status, retryable: false });
  }

  function isRetryable(err) {
    if (!err) return false;
    if (typeof err.retryable === 'boolean') return err.retryable;
    return err.code === 'NETWORK' || err.code === 'TIMEOUT' || err.code === 'SERVER' || err.code === 'RATE_LIMIT';
  }

  function requestOnce(messages, opts) {
    const c = cfg();
    const url = c.baseUrl + '/chat/completions';
    const payload = {
      model: c.model,
      messages: messages,
      temperature: 0.2,
      stream: false
    };
    /* 视觉模型不一定支持 response_format，识别图片时关掉 */
    if (!opts || opts.json !== false) payload.response_format = { type: 'json_object' };
    const body = JSON.stringify(payload);
    const auth = 'Bearer ' + c.apiKey;

    return new Promise((resolve, reject) => {
      const id = 'ai' + (++seq) + '_' + Math.random().toString(36).slice(2, 7);
      let settled = false;
      let timer = null;
      const done = (err, val) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        delete pending[id];
        if (err) reject(err); else resolve(val);
      };
      pending[id] = {
        resolve: v => done(null, v),
        reject: e => done(e)
      };

      const hasBridge = !!(global.AndroidSakura && typeof global.AndroidSakura.aiRequest === 'function');
      const hasDesktop = !!(global.electronAi && typeof global.electronAi.request === 'function');
      const timeoutMs = Math.max(1, Number(opts && opts.timeoutMs) || (hasBridge ? REQ.bridgeTimeoutMs : REQ.timeoutMs));
      const secs = Math.max(1, Math.round(timeoutMs / 1000));

      /* Android 壳：Java 后台线程发 POST，onResult 回调；回调不来也会超时清理。
         注意：Java 桥方法必须带接收者调用（global.AndroidSakura.aiRequest(...)），
         摘出来单独调会抛 “Java bridge method can't be invoked on a non-injected object”。 */
      if (hasBridge) {
        timer = setTimeout(() => done(timeoutErr(secs)), timeoutMs);
        try { global.AndroidSakura.aiRequest(id, url, body, auth); }
        catch (e) { done(errWith('NETWORK', '网络请求失败：' + ((e && e.message) || e), { retryable: true })); }
        return;
      }

      /* Electron 桌面壳：主进程转发 POST，绕开渲染进程 CORS */
      if (hasDesktop) {
        timer = setTimeout(() => done(timeoutErr(secs)), timeoutMs);
        Promise.resolve()
          .then(() => global.electronAi.request({
            url: url,
            headers: { 'Content-Type': 'application/json', 'Authorization': auth },
            body: body,
            timeoutMs: timeoutMs
          }))
          .then(res => {
            if (!res || !res.ok) {
              const st = Number(res && res.status) || 0;
              if (!st) {
                const msg = (res && res.error) ? String(res.error) : '网络请求失败';
                const cls = /timeout|abort/i.test(msg) ? 'TIMEOUT' : 'NETWORK';
                done(errWith(cls, msg, { retryable: true }));
              } else {
                done(httpErr(st, res && res.body));
              }
              return;
            }
            const status = Number(res.status) || 200;
            let data;
            try { data = JSON.parse(res.body || ''); } catch (e) { data = { _raw: res.body || '' }; }
            done(null, { data: data, status: status });
          })
          .catch(e => {
            done(errWith('NETWORK', '网络请求失败：' + ((e && e.message) || e), { retryable: true }));
          });
        return;
      }

      // 网页版兜底：多数厂商不开 CORS，这里大概率会失败，属预期
      const ctl = new AbortController();
      let timedOut = false;
      timer = setTimeout(() => {
        timedOut = true;
        try { ctl.abort(); } catch (e) { /* 忽略 */ }
        done(timeoutErr(secs));
      }, timeoutMs);
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': auth },
        body: body,
        signal: ctl.signal
      })
        .then(async r => {
          const txt = await r.text();
          if (!r.ok) throw httpErr(r.status, txt);
          let data;
          try { data = JSON.parse(txt); } catch (e) { data = { _raw: txt }; }
          done(null, { data: data, status: r.status });
        })
        .catch(err => {
          if (err && err._cls) { done(err); return; }
          if (timedOut) { done(timeoutErr(secs)); return; }
          done(errWith('NETWORK', '网络请求失败，请检查网络或接口地址（网页版还可能受浏览器 CORS 限制）', { retryable: true }));
        });
    });
  }

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  async function request(messages, opts) {
    const o = opts || {};
    const retries = Number.isInteger(o.retries) ? Math.max(0, Math.min(3, o.retries)) : REQ.retries;
    const delay = Number.isFinite(o.retryDelayMs) ? Math.max(0, o.retryDelayMs) : REQ.retryDelayMs;
    for (let attempt = 0; ; attempt++) {
      try { return await requestOnce(messages, opts); }
      catch (err) {
        if (attempt >= retries || !isRetryable(err)) throw err;
        await sleep(delay);
      }
    }
  }

  function extractContent(resp) {
    const data = resp.data || {};
    const m = data.choices && data.choices[0] && data.choices[0].message;
    return (m && m.content) || '';
  }

  function parseIntent(content) {
    let obj = null;
    try { obj = JSON.parse(content); } catch (e) {
      const m = String(content).match(/\{[\s\S]*\}/);
      if (m) { try { obj = JSON.parse(m[0]); } catch (e2) { obj = null; } }
    }
    if (!obj || typeof obj !== 'object') return { reply: String(content || '').trim(), actions: [] };
    return {
      reply: String(obj.reply || obj.message || '').trim(),
      actions: Array.isArray(obj.actions) ? obj.actions : []
    };
  }

  /* ------------------------- prompt ------------------------- */
  function scheduleSummary() {
    const sem = S.activeSchedule();
    const courses = S.coursesOf(sem.id);
    const secRows = sem.sections.map((s, i) => (i + 1) + '=' + s.start + '-' + s.end).join('，');
    const courseRows = courses.map(c => {
      const ss = c.sessions.map(s =>
        WD[num(s.day, 1, 1, 7) - 1] + ' 第' + s.start + '-' + s.end + '节 周[' + (s.weeks.join(',') || '无') + ']' +
        (s.location || c.location ? ' 教室' + (s.location || c.location) : '')
      ).join('；');
      return c.name + '｜教师' + (c.teacher || '未填') + '｜地点' + (c.location || '未填') + '｜颜色' + c.color + '：' + (ss || '无时段');
    }).join('\n');
    const now = new Date();
    const week = D.weekOf ? D.weekOf(sem, now) : '';
    return '当前课表：' + (sem.name || '') +
      '\n总周数：' + sem.totalWeeks + '，现在是第 ' + week + ' 周，今天 ' + D.ymd(now) + '（' + WD[D.weekdayOf(now) - 1] + '）。' +
      '\n节次时间（编号=开始-结束）：' + secRows +
      '\n\n课程列表：\n' + (courseRows || '（空）');
  }

  function systemPrompt() {
    return [
      '你是「樱花课程表」App 里的课表助手。用户用中文口语让你调整课表，你只输出一个 JSON 对象，不要输出任何解释、注释或 markdown。',
      'JSON 结构：{"reply":"一句简短的中文说明","actions":[ ... ]}',
      '',
      '节次是整数编号（1 起），星期 day 取值 1-7（1=周一…7=周日）。周次 weeks 用整数数组，如 [1,2,3,4,5,6]；也可以用紧凑字符串"1-16"、"1,3,5"、"单周1-15"、"双周2-16"。',
      '颜色从这些里挑：#3F7DA3 #2F8A7C #B5762F #A45B67 #6B6FA8 #4E8D6E #C05B4B #7A7A7A #8A6A9E #6B8FA8 #C08A3E #9A5C7A（选相近的即可，或给任意 #RRGGBB）。',
      '',
      'actions 支持以下 op：',
      '1. add_course 新增课程：{"op":"add_course","data":{"name":"课程名","teacher":"老师","location":"教室","color":"#3F7DA3","note":"备注","sessions":[{"day":1,"start":1,"end":2,"weeks":[1,2,3],"location":"教室"}]}}',
      '2. update_course 修改课程信息：{"op":"update_course","match":{"name":"要改的课程名"},"patch":{"teacher":"新老师"}}（patch 可含 name/teacher/location/color/note 中任意几项）',
      '3. delete_course 删除课程：{"op":"delete_course","match":{"name":"课程名"}}',
      '4. replace_sessions 替换某门课的时间段（改时间/挪课/改教室都用它）：{"op":"replace_sessions","match":{"name":"课程名"},"sessions":[...]}',
      '5. set_weeks 改某门课所有时段的周次：{"op":"set_weeks","match":{"name":"课程名"},"weeks":"1-16"}',
      '6. override 单次临时调课：{"op":"override","match":{"name":"课程名"},"date":"2026-12-09","start":"19:00","end":"20:40","cancel":false}（cancel=true 表示那天取消；start/end 用 24 小时 HH:MM；不带日期就按当前周对应的那天）',
      '7. replace_all 从零生成整张课表：{"op":"replace_all","courses":[{"name":"课程名","teacher":"","location":"","color":"#3F7DA3","sessions":[...]}]}',
      '8. 只是问答、不改数据时，actions 留空数组，答案写进 reply。',
      '',
      '规则：课程名尽量精确匹配现有课程；找不到就当作新课程处理并说明。没把握的字段就省略。时段 start/end 必须落进节次时间表里。',
      '',
      scheduleSummary()
    ].join('\n');
  }

  /* ------------------------- 意图解析与预览 ------------------------- */
  function findCourse(match, courses) {
    const q = normName(match && (match.name || match.query || ''));
    if (!q) throw new Error('没说明是哪门课');
    const valid = courses.filter(c => normName(c.name));
    const exact = valid.find(c => normName(c.name) === q);
    if (exact) return exact;
    const hits = valid.filter(c =>
      normName(c.name).indexOf(q) >= 0 || q.indexOf(normName(c.name)) >= 0);
    if (!hits.length) throw new Error('找不到课程「' + (match.name || q) + '」');
    return hits[0];
  }

  function buildSessions(list, sem) {
    const out = (list || []).map(s => ({
      day: num(s.day, 1, 1, 7),
      start: num(s.start, 1, 1, 20),
      end: num(s.end, num(s.start, 1, 1, 20), 1, 20),
      weeks: D.parseWeeks(s.weeks, sem.totalWeeks),
      location: String(s.location || '').trim(),
      teacher: String(s.teacher || '').trim()
    })).filter(s => s.weeks.length && s.end >= s.start);
    return out;
  }

  function courseToDraft(c, sessions) {
    return {
      id: c.id, scheduleId: c.scheduleId,
      name: c.name, teacher: c.teacher, location: c.location, color: c.color, note: c.note,
      sessions: sessions || c.sessions
    };
  }

  function resolveOne(a, sem, courses) {
    const op = a.op || '';
    if (op === 'answer' || op === '') return [];
    if (op === 'add_course') {
      const d = a.data || {};
      const name = String(d.name || '').trim();
      if (!name) throw new Error('新增课程缺少名称');
      const sessions = buildSessions(d.sessions, sem);
      if (!sessions.length) throw new Error('新增课程「' + name + '」没有可用时间段');
      return [{
        kind: 'add', title: '新增课程', detail: name + ' · ' + sessions.length + ' 个时段',
        apply: () => S.upsertCourse({
          scheduleId: sem.id, name, teacher: d.teacher || '', location: d.location || '',
          color: d.color || D.PALETTE[0], note: d.note || '', sessions
        })
      }];
    }
    if (op === 'update_course') {
      const c = findCourse(a.match, courses);
      const patch = a.patch || {};
      const fields = ['name', 'teacher', 'location', 'color', 'note'].filter(k => patch[k] != null);
      if (!fields.length) throw new Error('没说明要改哪项');
      const detail = c.name + '：' + fields.map(k => k === 'name' ? '改名' + patch.name : k === 'teacher' ? '老师' : k === 'location' ? '教室' : k === 'color' ? '颜色' : '备注').join('、');
      return [{
        kind: 'edit', title: '修改课程', detail,
        apply: () => S.upsertCourse({
          id: c.id,
          scheduleId: c.scheduleId,
          name: patch.name != null ? patch.name : c.name,
          teacher: patch.teacher != null ? patch.teacher : c.teacher,
          location: patch.location != null ? patch.location : c.location,
          color: patch.color != null ? patch.color : c.color,
          note: patch.note != null ? patch.note : c.note,
          sessions: c.sessions.map(s => ({ ...s }))
        })
      }];
    }
    if (op === 'delete_course') {
      const c = findCourse(a.match, courses);
      return [{ kind: 'del', title: '删除课程', detail: c.name, apply: () => S.deleteCourse(c.id) }];
    }
    if (op === 'replace_sessions') {
      const c = findCourse(a.match, courses);
      const sessions = buildSessions(a.sessions, sem);
      if (!sessions.length) throw new Error('「' + c.name + '」的时间段为空');
      const desc = sessions.map(s => WD[s.day - 1] + ' 第' + s.start + '-' + s.end + '节').join('、');
      return [{
        kind: 'edit', title: '调整时段', detail: c.name + ' → ' + desc,
        apply: () => S.upsertCourse(courseToDraft(c, sessions))
      }];
    }
    if (op === 'set_weeks') {
      const c = findCourse(a.match, courses);
      const weeks = D.parseWeeks(a.weeks, sem.totalWeeks);
      if (!weeks.length) throw new Error('周次为空');
      const sessions = c.sessions.map(s => ({ ...s, weeks: weeks.slice() }));
      return [{
        kind: 'edit', title: '调整周次', detail: c.name + ' → ' + D.summarizeWeeks(weeks, sem.totalWeeks),
        apply: () => S.upsertCourse(courseToDraft(c, sessions))
      }];
    }
    if (op === 'override') {
      const c = findCourse(a.match, courses);
      let date = String(a.date || '').trim();
      if (!date && c.sessions && c.sessions.length) {
        const now = new Date();
        const curWeek = D.clampWeek(sem, D.weekOf(sem, now));
        const d0 = D.dateOfWeek(sem, curWeek, c.sessions[0].day);
        if (d0) date = D.ymd(d0);
      }
      const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? D.parseYMD(date) : null;
      if (!parsedDate) throw new Error('临时调课需要有效的 YYYY-MM-DD 日期');
      const dow = D.weekdayOf(parsedDate);
      const sess = c.sessions.filter(s => Number(s.day) === dow);
      if (!sess.length) throw new Error(c.name + ' 在 ' + date + ' 那天没有课');
      const s = sess[0];
      const cancel = !!a.cancel;
      const toTime = (v, isEnd) => {
        if (v == null) return '';
        const str = String(v).trim();
        if (/^\d{1,2}:\d{2}$/.test(str)) return str.padStart(5, '0');
        const n = Number(str);
        if (n >= 1 && n <= sem.sections.length) return sem.sections[n - 1][isEnd ? 'end' : 'start'];
        return '';
      };
      const span = D.sessionSpan(sem.sections, s);
      const start = cancel ? '' : (toTime(a.start, false) || span.start);
      const end = cancel ? '' : (toTime(a.end, true) || span.end);
      if (!cancel && D.hmToMin(start) != null && D.hmToMin(end) != null && D.hmToMin(end) <= D.hmToMin(start)) {
        throw new Error('调课结束时间要晚于开始时间');
      }
      const detail = c.name + ' · ' + date + ' ' + WD[dow - 1] + (cancel ? '：取消' : '：改到 ' + start + '–' + end);
      return [{
        kind: 'edit', title: '临时调课', detail,
        apply: () => S.upsertOverride({
          scheduleId: sem.id, courseId: c.id, sessionId: s.id, date,
          kind: cancel ? 'cancel' : 'move', start, end, location: a.location || '', note: a.note || ''
        })
      }];
    }
    if (op === 'replace_all') {
      const drafts = (a.courses || []).map(d => ({
        name: String(d.name || '').trim(), teacher: d.teacher || '', location: d.location || '',
        color: d.color || D.PALETTE[0], note: d.note || '', sessions: buildSessions(d.sessions, sem)
      })).filter(d => d.name && d.sessions.length);
      if (!drafts.length) throw new Error('没有可生成的课程');
      return [{
        kind: 'all', title: '整表重排', detail: '用 ' + drafts.length + ' 门课覆盖当前课表',
        apply: () => S.replaceCourses(sem.id, drafts)
      }];
    }
    throw new Error('不认识的指令 ' + op);
  }

  function resolveActions(actions) {
    const sem = S.activeSchedule();
    const courses = S.coursesOf(sem.id);
    const preview = [];
    const errors = [];
    (actions || []).forEach((a, i) => {
      try {
        const items = resolveOne(a || {}, sem, courses);
        if (items && items.length) preview.push(...items);
      } catch (e) {
        errors.push((e && e.message) || String(e));
      }
    });
    return { preview, errors, empty: !preview.length && !errors.length };
  }

  /* ------------------------- 对外 API ------------------------- */
  const api = {
    configured,
    onResult,
    parseIntent,

    async chat(text, history, opts) {
      if (!configured()) throw new Error('还没配置 AI：去「个人 → AI 助手」填 API Key');
      const messages = [
        { role: 'system', content: systemPrompt() },
        ...(history || []),
        { role: 'user', content: text }
      ];
      const resp = await request(messages, opts);
      const parsed = parseIntent(extractContent(resp));
      const resolved = resolveActions(parsed.actions);
      return { reply: parsed.reply, resolved };
    },

    resolve(actions) { return resolveActions(actions); },

    preview(parsed) { return resolveActions(parsed.actions); },

    /* 确认应用：先留快照，供撤销 */
    apply(previewItems) {
      lastSnapshot = S.exportJSON({ sanitize: false });
      let n = 0;
      (previewItems || []).forEach(it => {
        try { it.apply(); n++; } catch (e) { console.warn('[sakura-ai] 应用失败', e); }
      });
      return n;
    },

    undo() {
      if (!lastSnapshot) return false;
      try { S.importJSON(lastSnapshot, false); lastSnapshot = null; return true; } catch (e) { return false; }
    },

    async test(opts) {
      if (!configured()) throw new Error('还没填 API Key');
      const resp = await request([
        { role: 'system', content: '你只输出一个 JSON 对象：{"reply":"ok"}' },
        { role: 'user', content: 'ping' }
      ], opts);
      const parsed = parseIntent(extractContent(resp));
      return { ok: true, reply: parsed.reply || '连接成功' };
    },

    /* 识别课程表图片：把 dataURL 交给用户配置的视觉模型，返回结构化课表 */
    async recognizeImage(dataUrl, totalWeeks, opts) {
      if (!configured()) throw new Error('先在「设置 → AI 助手」里配置接口和 API Key');
      const TI = global.SakuraImport;
      if (!TI || !TI.parseTimetableJson) throw new Error('识别模块没加载');
      const prompt = TI.visionPrompt ? TI.visionPrompt(totalWeeks) : '请把课程表图片识别成 JSON。';
      const resp = await request([
        { role: 'system', content: prompt },
        {
          role: 'user',
          content: [
            { type: 'text', text: '请识别这张课程表图片，按约定只输出 JSON。' },
            { type: 'image_url', image_url: { url: dataUrl } }
          ]
        }
      ], Object.assign({}, opts, { json: false }));
      try {
        return TI.parseTimetableJson(extractContent(resp), totalWeeks);
      } catch (e) {
        const hint = e && e.message ? e.message : '识别失败';
        throw new Error(hint + '（当前模型可能不支持图片，换用视觉模型如 gpt-4o-mini / qwen-vl-plus / glm-4v）');
      }
    }
  };

  global.SakuraAI = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
