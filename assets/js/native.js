/* ============================================================================
 * native.js — 与 Android 壳通信（只在 APK 里生效）
 * 职责：把未来 30 天的「课程发生」交给原生闹钟；把 8 周的课表写进系统日历
 * ==========================================================================*/
(function (global) {
  'use strict';

  const D = global.SakuraDomain;
  const S = global.SakuraStore;
  const bridge = global.AndroidSakura || null;
  const available = !!bridge;
  let pendingCalendar = false;
  let eduLoginResolve = null;
  let eduSeq = 0;
  const eduPending = new Map();
  let ocrSeq = 0;
  const ocrPending = new Map();
  /* 设置页「测试上课提醒」生成的临时课程：只存在内存里，不进课表、不落盘，过期自动丢弃 */
  let testAlarm = null;
  const TEST_ALARM_TTL = 30000;
  /* 桌面小组件临时禁用（保留代码）：恢复时改为 true 即可 */
  const WIDGET_ENABLED = false;

  function parse(text, fallback) {
    try { return JSON.parse(text); } catch (e) { return fallback; }
  }

  /* 按当前界面语言翻译：只有英文界面才翻成英文（否则中文界面的通知会变英文） */
  function tr(s) {
    const I = global.SakuraI18n;
    if (!I) return s;
    const lang = I.currentLang ? I.currentLang() : 'zh';
    if (lang === 'en') return I.translate(s);
    if (lang === 'zh-TW' && I.toTraditional) return I.toTraditional(s);
    return s;
  }

  function status() {
    if (!bridge) return { native: false, notifications: false, exact: false, calendar: false };
    return parse(bridge.status(), { native: true, notifications: false, exact: false, calendar: false });
  }

  function dayStart(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function currentContext() {
    const sem = S.activeSchedule();
    return {
      sem,
      courses: S.coursesOf(sem.id),
      overrides: S.overridesOf(sem.id)
    };
  }

  /** 未来 60 天，按分钟拉起闹钟。最多 200 条，避免系统限制 */
  function alarmList() {
    const list = [];
    /* 测试上课提醒（设置页按钮触发）：5 秒后到点的「测试课程」，即使「开启提醒」关着也照常排，方便单独验证通知链路 */
    if (testAlarm && testAlarm.at > Date.now() - TEST_ALARM_TTL) list.push(testAlarm);
    const remindOn = !!S.settings.reminder;
    const muteOn = !!S.settings.autoMuteInClass;
    if (!remindOn && !muteOn) return list;
    const ctx = currentContext();
    const from = dayStart(new Date());
    const to = D.addDays(from, 60);
    const lead = Math.max(0, Number(S.settings.leadMinutes) || 0);
    const endOn = !!S.settings.endReminder;
    const endLead = Math.max(0, Number(S.settings.endLeadMinutes) || 0);
    const vibrate = !!S.settings.notifyVibrate;
    const persistent = !!S.settings.notifyPersistent;
    /* 连堂课（同一天同一门课被录成多条节次）合并成一段：按结束时间过滤，避免上课中途打开 App 把正在进行的 |end / |mute_off 闹钟误取消 */
    const nowMs = Date.now();
    D.mergeAdjacentSessions(
      D.occurrencesBetween(ctx.sem, ctx.courses, from, to, ctx.overrides)
        .filter(o => {
          if (!o.start || !o.end) return false;
          const endMs = new Date(o.dateStr + 'T' + o.end).getTime();
          return isFinite(endMs) && (endMs + endLead * 60000) > nowMs;
        })
    )
      .forEach(o => {
        const at = new Date(o.dateStr + 'T' + o.start).getTime();
        const end = new Date(o.dateStr + 'T' + o.end).getTime();
        const where = tr(o.location || '地点未填') + (o.moved ? ' · ' + tr('临时调整') : '');
        if (remindOn) {
          if (at - lead * 60000 > nowMs) {
            list.push({
              id: o.session.id + '|' + o.dateStr,
              at, end,
              date: o.dateStr, session: o.session.id, course: o.course.id,
              head: tr(lead > 0 ? '还有 ' + lead + ' 分钟上课' : '上课了'),
              title: o.course.name,
              body: o.start + ' · ' + where,
              location: o.location || '',
              lead, vibrate, persistent
            });
          }
          /* 临近 5 分钟常驻横幅：仅在开启「常驻通知」且主提前量不是 5 分钟时排程，避免 lead=5 时同一秒连弹两条重复通知 */
          if (persistent && lead !== 5 && at - 5 * 60000 > nowMs && at <= nowMs + 14 * 86400000) {
            list.push({
              id: o.session.id + '|' + o.dateStr + '|island',
              at, end,
              date: o.dateStr, session: o.session.id, course: o.course.id,
              head: tr('还有 5 分钟上课'),
              title: o.course.name,
              body: o.start + ' · ' + where,
              location: o.location || '',
              lead: 5, vibrate, persistent: true
            });
          }
          if (endOn && end + endLead * 60000 > nowMs) {
            list.push({
              id: o.session.id + '|' + o.dateStr + '|end',
              at: end + endLead * 60000,
              end: 0,
              date: o.dateStr, session: o.session.id, course: o.course.id,
              head: tr('下课了'),
              title: o.course.name + ' · ' + tr('下课'),
              body: o.end + ' ' + tr('下课') + (o.location ? ' · ' + tr(o.location) : ''),
              location: o.location || '',
              lead: 0, vibrate, persistent: false
            });
          }
        }
        /* 上课自动静音 / 下课自动恢复（未来 14 天内，独立于课前弹窗提醒，需 Android 勿扰权限） */
        if (muteOn && at <= nowMs + 14 * 86400000) {
          if (at > nowMs) {
            list.push({
              id: o.session.id + '|' + o.dateStr + '|mute_on',
              at, end: 0, date: o.dateStr, session: o.session.id, course: o.course.id,
              head: '', title: o.course.name, body: '', location: '', lead: 0, vibrate: false, persistent: false
            });
          }
          if (end > at && end > nowMs) {
            list.push({
              id: o.session.id + '|' + o.dateStr + '|mute_off',
              at: end, end: 0, date: o.dateStr, session: o.session.id, course: o.course.id,
              head: '', title: o.course.name, body: '', location: '', lead: 0, vibrate: false, persistent: false
            });
          }
        }
      });
    /* 考试考前 60 分钟提醒闹钟（使用本地日期构造，避免单数字小时 ISO 解析异常） */
    if (remindOn) (ctx.courses || []).forEach(c => {
      const ex = c && c.exam;
      if (!ex || !ex.date) return;
      const exDay = D.parseYMD(ex.date);
      if (!exDay) return;
      const hm = ex.start || '09:00';
      const hmMatch = /^(\d{1,2}):(\d{2})$/.exec(String(hm).trim());
      const eh = hmMatch ? Math.min(23, Math.max(0, Number(hmMatch[1]))) : 9;
      const em = hmMatch ? Math.min(59, Math.max(0, Number(hmMatch[2]))) : 0;
      const at = new Date(exDay.getFullYear(), exDay.getMonth(), exDay.getDate(), eh, em).getTime();
      if (!isFinite(at) || at <= Date.now() || at > Date.now() + 60 * 86400000) return;
      const where = [ex.room, ex.seat ? (tr('座位 ') + ex.seat) : ''].filter(Boolean).join(' · ');
      list.push({
        id: 'exam|' + c.id + '|' + ex.date,
        at, end: 0, date: ex.date, session: '', course: c.id,
        head: tr('考试提醒 · 还有 60 分钟开考'),
        title: c.name + ' · ' + tr('考试'),
        body: String(eh).padStart(2, '0') + ':' + String(em).padStart(2, '0') + (where ? ' · ' + where : ''),
        location: ex.room || '',
        lead: 60, vibrate, persistent: false
      });
    });
    /* 备忘与提醒到点闹钟（独立备忘 + 绑定课程备忘，仅排未完成且含具体日期与时间的条目） */
    if (remindOn) {
      const addMemoAlarm = (id, title, body, due, dueTime) => {
        if (!due || !dueTime) return;
        const dd = D.parseYMD(due);
        const hm = /^(\d{1,2}):(\d{2})$/.exec(String(dueTime).trim());
        if (!dd || !hm) return;
        const at = new Date(dd.getFullYear(), dd.getMonth(), dd.getDate(), Number(hm[1]), Number(hm[2])).getTime();
        if (!isFinite(at) || at <= Date.now() || at > Date.now() + 60 * 86400000) return;
        list.push({
          id: 'memo|' + id,
          at, end: 0, date: due, session: '', course: '',
          head: tr('备忘与提醒'),
          title: String(title || '').slice(0, 60),
          body: String(body || dueTime).slice(0, 80),
          location: '', lead: 0, vibrate, persistent: false
        });
      };
      (Array.isArray(S.memos) ? S.memos : []).forEach(m => {
        if (m && !m.done && m.due && m.dueTime) {
          addMemoAlarm(m.id, m.text, m.due.slice(5) + ' ' + m.dueTime, m.due, m.dueTime);
        }
      });
      (ctx.courses || []).forEach(c => {
        (c.tasks || []).forEach(t => {
          if (t && !t.done && t.due && t.dueTime) {
            addMemoAlarm(c.id + '_' + t.id, t.text, c.name + ' · ' + t.dueTime, t.due, t.dueTime);
          }
        });
      });
    }
    /* 每日早报：合并连堂课后统计当日真实课程数，推送「今日 N 节课 · 首节 …」 */
    if (remindOn && S.settings.dailyDigest) {
      const m = /^(\d{1,2}):(\d{2})$/.exec(String(S.settings.dailyDigestTime || '07:30'));
      const hh = Math.min(23, Math.max(0, Number(m ? m[1] : 7)));
      const mm = Math.min(59, Math.max(0, Number(m ? m[2] : 30)));
      const byDate = new Map();
      D.mergeAdjacentSessions(
        D.occurrencesBetween(ctx.sem, ctx.courses, from, to, ctx.overrides)
      ).forEach(o => {
        if (!o || !o.dateStr) return;
        if (!byDate.has(o.dateStr)) byDate.set(o.dateStr, []);
        byDate.get(o.dateStr).push(o);
      });
      byDate.forEach((dayList, dateStr) => {
        const d = D.parseYMD(dateStr);
        if (!d) return;
        const at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm).getTime();
        if (at <= Date.now()) return;
        const sorted = dayList.slice().sort((a, b) => (a.startMin || 0) - (b.startMin || 0));
        const first = sorted[0];
        if (!first) return;
        list.push({
          id: 'digest|' + dateStr,
          at, end: 0,
          date: dateStr,
          head: tr('今日 ' + sorted.length + ' 节课'),
          title: first.course.name,
          body: first.start + ' · ' + tr(first.location || '地点未填'),
          location: first.location || '',
          lead: 0, vibrate, persistent: false
        });
      });
    }
    return list.sort((a, b) => (a.at - (a.lead || 0) * 60000) - (b.at - (b.lead || 0) * 60000)).slice(0, 400);
  }

  function syncAlarms() {
    if (!bridge) return;
    try { bridge.syncAlarms(JSON.stringify(alarmList())); } catch (e) { console.warn('[sakura] 闹钟同步失败', e); }
    syncWidget();
  }

  /** 未来 8 周，写进系统日历 */
  function calendarList() {
    const ctx = currentContext();
    const from = dayStart(new Date());
    const to = D.addDays(from, 56);
    return D.occurrencesBetween(ctx.sem, ctx.courses, from, to, ctx.overrides)
      .filter(o => o.start && o.end && new Date(o.dateStr + 'T' + o.start).getTime() > Date.now())
      .slice(0, 260)
      .map(o => ({
        start: new Date(o.dateStr + 'T' + o.start).getTime(),
        end: new Date(o.dateStr + 'T' + o.end).getTime(),
        title: o.course.name,
        location: o.location || '',
        description: ['[sakura]', o.teacher, o.moved ? tr('临时调整') : '', o.override && o.override.note ? o.override.note : '']
          .filter(Boolean).join(' · ')
      }));
  }

  function syncCalendar() {
    if (!bridge) return { ok: false, message: '不在手机 App 里' };
    const st = status();
    if (!st.calendar) {
      pendingCalendar = true;
      bridge.requestCalendar();
      return { ok: true, message: '正在申请日历权限…' };
    }
    bridge.syncCalendar(JSON.stringify(calendarList()));
    return { ok: true, message: '正在写入系统日历…' };
  }

  /* ------------------------------ 桌面小组件 ------------------------------ */

  /** 组装桌面小组件要展示的今日摘要 */
  function widgetData() {
    const sem = S.activeSchedule();
    const courses = S.coursesOf(sem.id);
    const overrides = S.overridesOf(sem.id);
    const now = new Date();
    const occ = D.dayOccurrences(sem, courses, now, overrides);
    const list = occ.list;
    const st = D.stateFromList(list, now, D.weekOf(sem, now), sem.totalWeeks);
    const H = global.SakuraHolidays;
    const hol = H ? H.holidayOf(now) : null;
    const minsNow = D.nowMinutes(now);

    let summary = '', course = '', sub = '';
    if (hol) {
      summary = hol + ' · 放假';
    } else if (st.kind === 'class') {
      summary = '正在上课';
      course = st.current.course.name;
      sub = st.current.end + ' 下课 · ' + (st.current.location || '地点未填');
    } else if (st.kind === 'before') {
      summary = '下一节';
      course = st.next.course.name;
      sub = st.next.start + ' · ' + (st.next.location || '地点未填');
    } else if (st.kind === 'done') {
      summary = '今天的课上完了';
    } else {
      summary = st.kind === 'weekend' ? '周末 · 没有课' : '今天没有课';
    }

    const done = list.filter(x => x.endMin != null && x.endMin <= minsNow).length;
    return {
      theme: (S.settings && S.settings.theme) || 'sakura',
      title: sem.name || '樱花课程表',
      date: (now.getMonth() + 1) + '月' + now.getDate() + '日 ' + D.WEEKDAYS[D.weekdayOf(now) - 1],
      summary: summary,
      course: course,
      sub: sub,
      meta: list.length ? '今日 ' + list.length + ' 节 · 已上 ' + done + ' 节' : '今日无课'
    };
  }

  function syncWidget() {
    if (!WIDGET_ENABLED) return;
    if (!bridge || !bridge.setWidgetData) return;
    try { bridge.setWidgetData(JSON.stringify(widgetData())); } catch (e) { /* 小组件不可用时忽略 */ }
  }

  const api = {
    available,
    status,
    alarmList,
    syncAlarms,
    syncCalendar,
    syncWidget,
    setLang(lang) { if (bridge && bridge.setLang) bridge.setLang(String(lang || '')); },
    requestNotifications() { if (bridge) bridge.requestNotifications(); },
    requestCalendar() { if (bridge) bridge.requestCalendar(); },
    testNotification() { if (bridge && bridge.testNotification) bridge.testNotification(); },
    /* 设置页「测试上课提醒」：临时生成一门 5 秒后开始的「测试课程」，走真实闹钟链路弹上课通知，不写进课表 */
    testClassReminder(delayMs) {
      if (!bridge || !bridge.syncAlarms) return false;
      const ms = Math.max(1000, Math.min(60000, Number(delayMs) || 5000));
      const at = Date.now() + ms;
      const d = new Date(at);
      const hhmm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      testAlarm = {
        id: 'test|' + at,
        at, end: 0,
        date: D.ymd(d),
        session: 'test-session',
        course: 'test-course',
        head: tr('上课了'),
        title: tr('测试课程'),
        body: hhmm + ' · ' + tr('测试提醒'),
        location: '',
        lead: 0,
        vibrate: !!S.settings.notifyVibrate,
        persistent: false
      };
      try { bridge.syncAlarms(JSON.stringify(alarmList())); } catch (e) { testAlarm = null; return false; }
      return true;
    },
    openNotificationSettings() { if (bridge) bridge.openNotificationSettings(); },
    /* 精确闹钟（Android 12+「闹钟和提醒」特殊访问权限）设置页 */
    openExactAlarmSettings() { if (bridge && bridge.openExactAlarmSettings) bridge.openExactAlarmSettings(); },
    /* 后台运行引导：系统「忽略电池优化」确认框 / 应用信息页（自启动、耗电管理都在里面） */
    requestIgnoreBattery() { if (bridge && bridge.requestIgnoreBattery) bridge.requestIgnoreBattery(); },
    openAppSettings() { if (bridge && bridge.openAppSettings) bridge.openAppSettings(); },
    openDndSettings() { if (bridge && bridge.openDndSettings) bridge.openDndSettings(); },
    downloadUpdate(url, filename, mirrors) {
      if (!bridge) return;
      if (bridge.downloadUpdateMulti && Array.isArray(mirrors) && mirrors.length) {
        bridge.downloadUpdateMulti(JSON.stringify(mirrors), filename);
      } else if (bridge.downloadUpdate) {
        bridge.downloadUpdate(url, filename);
      }
    },
    isWifi() {
      try { return !!(bridge && bridge.isWifi && bridge.isWifi()); } catch (e) { return false; }
    },
    checkCachedApk(filename) {
      try { return (bridge && bridge.checkCachedApk) ? String(bridge.checkCachedApk(filename) || '') : ''; } catch (e) { return ''; }
    },
    cancelUpdateDownload() {
      if (bridge && bridge.cancelUpdateDownload) bridge.cancelUpdateDownload();
    },
    openExternalUrl(url) {
      const u = String(url || '');
      if (!/^https?:\/\//i.test(u)) return;
      if (bridge && bridge.openExternalUrl) bridge.openExternalUrl(u);
      else if (global.open) global.open(u, '_blank', 'noopener');
    },
    installApk(path) { if (bridge) bridge.installApk(path); },
    openInstallSettings() { if (bridge && bridge.openInstallSettings) bridge.openInstallSettings(); },
    openCalendarApp() { if (bridge) bridge.openCalendarApp(); },
    saveFile(filename, mime, text) {
      if (bridge) bridge.saveFile(filename, String(mime || 'text/plain').split(';')[0], text);
    },
    saveImage(filename, dataUrl) {
      if (bridge && bridge.saveImage) bridge.saveImage(filename, dataUrl);
    },
    consumeOpenRequest() {
      if (!bridge || !bridge.consumeOpenRequest) return null;
      try {
        const raw = bridge.consumeOpenRequest();
        if (!raw) return null;
        return typeof raw === 'string' ? parse(raw, null) : raw;
      } catch (e) { return null; }
    },
    /* ---- 教务系统导入：内嵌登录页 + 带 Cookie 的原生请求 ---- */
    eduAvailable() {
      return !!(bridge && bridge.eduOpenLogin && bridge.eduRequest);
    },
    eduLogin(url, opts) {
      return new Promise(resolve => {
        const done = { ok: false, captured: [] };
        if (!bridge || !bridge.eduOpenLogin) { resolve(done); return; }
        if (eduLoginResolve) { const old = eduLoginResolve; eduLoginResolve = null; old(done); }
        eduLoginResolve = resolve;
        const capture = !!(opts && opts.capture);
        const adapterScript = opts && opts.adapterScript ? String(opts.adapterScript) : '';
        try {
          if (adapterScript && bridge.eduOpenLoginWithAdapter) {
            bridge.eduOpenLoginWithAdapter(String(url || ''), capture, adapterScript);
          } else {
            bridge.eduOpenLogin(String(url || ''), capture);
          }
        }
        catch (e) { eduLoginResolve = null; resolve(done); }
      });
    },
    eduRequest(opts) {
      return new Promise((resolve, reject) => {
        if (!bridge || !bridge.eduRequest) { reject(new Error('当前环境不支持教务系统导入')); return; }
        const o = opts || {};
        const id = 'edu' + (++eduSeq);
        const timer = setTimeout(() => {
          if (eduPending.has(id)) {
            eduPending.delete(id);
            reject(new Error('请求超时，请检查网络后重试'));
          }
        }, 35000);
        eduPending.set(id, { resolve, reject, timer });
        try {
          bridge.eduRequest(id, String(o.method || 'GET'), String(o.url || ''), JSON.stringify(o.headers || {}), String(o.body == null ? '' : o.body));
        } catch (e) {
          clearTimeout(timer);
          eduPending.delete(id);
          reject(e);
        }
      });
    },
    eduClearCookies() {
      if (bridge && bridge.eduClearCookies) {
        try { bridge.eduClearCookies(); } catch (e) { /* 忽略 */ }
      }
    },
    /* ---- 离线 OCR（安卓原生 ML Kit 中文文字识别，未配置 AI 时识别课表图片） ---- */
    ocrAvailable() {
      return !!(bridge && typeof bridge.ocrImage === 'function');
    },
    ocrImage(dataUrl) {
      return new Promise((resolve, reject) => {
        if (!bridge || typeof bridge.ocrImage !== 'function') { reject(new Error('当前设备不支持离线图片识别')); return; }
        const id = 'ocr' + (++ocrSeq);
        const timer = setTimeout(() => {
          if (ocrPending.has(id)) {
            ocrPending.delete(id);
            reject(new Error('识别超时，请重试'));
          }
        }, 40000);
        ocrPending.set(id, { resolve, reject, timer });
        try {
          bridge.ocrImage(id, String(dataUrl || ''));
        } catch (e) {
          clearTimeout(timer);
          ocrPending.delete(id);
          reject(e);
        }
      });
    },
    consumeShortcut() {
      if (!bridge || typeof bridge.consumeShortcut !== 'function') return '';
      try { return String(bridge.consumeShortcut() || ''); } catch (e) { return ''; }
    },
    toast(msg) { if (bridge) bridge.toast(String(msg || '')); }
  };

  global.SakuraNative = api;

  /** 由 Android 壳调用 */
  global.sakuraNative = {
    onResume() {
      syncAlarms();
      global.dispatchEvent(new Event('sakura:resume'));
    },
    onConfigChanged() {
      global.dispatchEvent(new Event('sakura:config'));
    },
    onPermission(name, granted) {
      if (name === 'calendar' && granted && pendingCalendar) {
        pendingCalendar = false;
        syncCalendar();
      }
      /* 通知授权成功后立即同步闹钟，保证提醒功能可用 */
      if ((name === 'notification' || name === 'notifications') && granted) {
        syncAlarms();
      }
      global.dispatchEvent(new CustomEvent('sakura:permission', { detail: { name, granted } }));
    },
    onCalendarResult(payload) {
      const data = typeof payload === 'string' ? parse(payload, { ok: false, message: '返回内容看不懂' }) : payload;
      global.dispatchEvent(new CustomEvent('sakura:calendar', { detail: data }));
    },
    onUpdateProgress(downloaded, total, speed, source) {
      global.dispatchEvent(new CustomEvent('sakura:update-progress', {
        detail: {
          downloaded: Number(downloaded) || 0,
          total: Number(total) || 0,
          speed: Number(speed) || 0,
          source: String(source || '')
        }
      }));
    },
    onUpdateDownloaded(path) {
      global.dispatchEvent(new CustomEvent('sakura:update-downloaded', { detail: { path } }));
    },
    onUpdateDownloadFailed(message) {
      global.dispatchEvent(new CustomEvent('sakura:update-error', { detail: { message } }));
    },
    /* 点提醒通知：直达「今日」页（detail: { date, session, course, alarm }） */
    onOpenToday(payload) {
      const data = typeof payload === 'string' ? parse(payload, null) : payload;
      if (!data) return;
      global.dispatchEvent(new CustomEvent('sakura:open-today', { detail: data }));
    },
    /* 教务登录覆盖层关闭：ok=true 表示用户点了「完成登录，读取课表」；payload 为 {capture,html} */
    onEduLoginDone(ok, payloadJson) {
      const r = eduLoginResolve;
      eduLoginResolve = null;
      let captured = [], html = '', visualGrid = [], shiguang = null;
      try {
        if (payloadJson != null) {
          const p = typeof payloadJson === 'string' ? JSON.parse(payloadJson) : payloadJson;
          if (Array.isArray(p)) {
            captured = p;
          } else if (p && typeof p === 'object') {
            captured = Array.isArray(p.capture) ? p.capture : [];
            html = typeof p.html === 'string' ? p.html : '';
            visualGrid = Array.isArray(p.visualGrid) ? p.visualGrid : [];
            if (p.shiguang && typeof p.shiguang === 'object') shiguang = p.shiguang;
          }
        }
      } catch (e) { captured = []; html = ''; visualGrid = []; shiguang = null; }
      const data = { ok: !!ok, captured: captured, html: html, visualGrid: visualGrid, shiguang: shiguang };
      if (r) r(data);
      global.dispatchEvent(new CustomEvent('sakura:edu-login', { detail: data }));
    },
    /* 原生离线 OCR 的响应：{ id, ok, width, height, lines:[{t,x,y,w,h}] } 或 { id, ok:false, error } */
    onOcrResult(payload) {
      const data = typeof payload === 'string' ? parse(payload, null) : payload;
      if (!data || !data.id) return;
      const p = ocrPending.get(data.id);
      if (!p) return;
      ocrPending.delete(data.id);
      clearTimeout(p.timer);
      if (data.ok === false || data.error) { p.reject(new Error(data.error || '识别失败')); return; }
      p.resolve(data);
    },
    /* 原生 eduRequest 的响应：{ id, status, body, url, contentType, error } */
    onEduResult(payload) {
      const data = typeof payload === 'string' ? parse(payload, null) : payload;
      if (!data || !data.id) return;
      const p = eduPending.get(data.id);
      if (!p) return;
      eduPending.delete(data.id);
      clearTimeout(p.timer);
      if (data.error) { p.reject(new Error(data.error)); return; }
      p.resolve({
        status: Number(data.status) || 0,
        body: data.body || '',
        url: data.url || '',
        contentType: data.contentType || ''
      });
    }
  };
})(window);
