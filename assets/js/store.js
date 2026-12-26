/* ============================================================================
 * store.js — 仓储层（本地优先，localStorage 持久化）
 * 数据结构对齐规格书 5.4 的 DDL：schedule / course / course_detail / time_section
 * ==========================================================================*/
(function (global) {
  'use strict';

  const D = global.SakuraDomain;
  const KEY = 'sakura.db.v1';
  const SCHEMA_VERSION = 2;

  const FEATURES = [
    'today', 'clock', 'transfer', 'search', 'addCourse', 'editCourse', 'tempOverride',
    'conflict', 'nowLine', 'weekChanges', 'weeklyStats', 'todayStats', 'tomorrow',
    'clockLater', 'sidebarProgress', 'sidebarGlance', 'sidebarNext', 'share', 'csv',
    'ics', 'backup', 'calendar', 'nativePanel', 'tips', 'keyboard', 'animations',
    'timeRail', 'emptySlot', 'themeToggle', 'ai', 'smart', 'holiday', 'burnIn'
  ];

  /* 暂时隐藏的功能（保留代码，随时可恢复）：clock 时钟页。
   * 恢复方式：把 'clock' 从数组移除即可。 */
  const HIDDEN_FEATURES = ['clock'];

  function defaultFeatures() {
    const out = {};
    FEATURES.forEach(k => { out[k] = !HIDDEN_FEATURES.includes(k); });
    return out;
  }

  const DEFAULT_SETTINGS = {
    theme: 'sakura',
    lang: 'auto',
    timeFormat: '24',
    rowHeight: 92,          // 旧字段，迁移到每套课表的 style
    showWeekend: true,      // 旧字段
    dimOtherWeeks: true,    // 旧字段
    reminder: false,
    leadMinutes: 20,
    endReminder: false,
    endLeadMinutes: 0,
    notifyPersistent: false,
    notifyVibrate: true,
    haptics: true,
    hapticsLevel: 2,
    motionEffects: true,      // 动态反馈（按压回弹、极淡柔光涟漪、微动效）
    autoDownloadUpdate: true, // Wi-Fi 下自动后台静默预下载新版本 APK
    autoMuteInClass: false,   // 上课自动静音 / 下课自动恢复（Android 勿扰权限）
    themeBoost: 50,
    themeFollow: false,
    bgImage: '',            // 周视图背景图（压缩后的 data URL，存本机，随备份导出）
    bgDim: 62,              // 背景图遮罩浓度：越高图越淡、文字越清楚
    dailyDigest: false,
    dailyDigestTime: '07:30',
    eduLast: null,
    ai: { baseUrl: 'https://api.deepseek.com', model: 'deepseek-chat' },
    notifyAsked: false,
    features: defaultFeatures(),
    lastImportAt: null,
    lastBackupAt: null
  };

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const num = (v, d, min, max) => {
    const n = Number(v);
    return Number.isFinite(n) ? clamp(n, min, max) : d;
  };
  const bool = (v, d) => (typeof v === 'boolean' ? v : d);
  const colorOk = c => (/^#[0-9a-fA-F]{6}$/.test(String(c || '')) ? c : '');

  /** 每套课表的外观 + 显示范围；字段对齐原 APK 的 TableConfig / ScheduleStyleConfig */
  function defaultStyle(sections, totalWeeks, legacy) {
    const old = legacy || {};
    const showWeekend = old.showWeekend !== false;
    return {
      itemHeight: num(old.rowHeight, 92, 60, 140),
      itemAlpha: 88,
      itemTextSize: 12.5,
      headerTextSize: 11,
      radius: 9,
      textColor: '',
      courseTextColor: '',
      strokeColor: '',
      courseTextCompose: false,
      strokeCompose: false,
      showTime: false,
      showLocation: true,
      showTeacher: true,
      showRemark: false,
      showTimeBar: true,
      dayLabel: 'cn',
      colorHue: null,
      colorFollow: 0,
      colorSat: 190,
      blockFill: 62,
      centerH: false,
      centerV: false,
      showGrid: true,
      dotted: false,
      showOtherWeek: old.dimOtherWeeks !== false,
      otherWeekAlpha: 42,
      showRoomPrefix: false,
      background: '',
      darkCover: true,
      weekFrom: 1,
      weekTo: Math.max(1, Number(totalWeeks) || 18),
      sectionFrom: 1,
      sectionTo: Math.max(1, (sections || []).length),
      dayFrom: 1,
      dayTo: showWeekend ? 7 : 5,
      autoHideWeekend: false,
      weekStart: 1,
      blankArea: 0,
      paletteId: ''
    };
  }

  function normalizeStyle(raw, sections, totalWeeks, legacy) {
    const d = defaultStyle(sections, totalWeeks, legacy);
    const s = raw && typeof raw === 'object' ? raw : {};
    const total = Math.max(1, Number(totalWeeks) || 18);
    const count = Math.max(1, (sections || []).length);
    const out = {
      itemHeight: num(s.itemHeight, d.itemHeight, 60, 140),
      itemAlpha: num(s.itemAlpha, d.itemAlpha, 0, 100),
      itemTextSize: num(s.itemTextSize, d.itemTextSize, 9, 18),
      headerTextSize: num(s.headerTextSize, d.headerTextSize, 8, 16),
      radius: num(s.radius, d.radius, 0, 24),
      textColor: colorOk(s.textColor),
      courseTextColor: colorOk(s.courseTextColor),
      strokeColor: colorOk(s.strokeColor),
      courseTextCompose: bool(s.courseTextCompose, false),
      strokeCompose: bool(s.strokeCompose, false),
      showTime: bool(s.showTime, d.showTime),
      showLocation: bool(s.showLocation, d.showLocation),
      showTeacher: bool(s.showTeacher, d.showTeacher),
      showRemark: bool(s.showRemark, d.showRemark),
      showTimeBar: bool(s.showTimeBar, d.showTimeBar),
      dayLabel: s.dayLabel === 'en' ? 'en' : 'cn',
      colorHue: s.colorHue == null || !Number.isFinite(Number(s.colorHue))
        ? null : ((Math.round(Number(s.colorHue)) % 360) + 360) % 360,
      colorFollow: num(s.colorFollow, 0, 0, 100),
      colorSat: num(s.colorSat, 190, 100, 280),
      blockFill: num(s.blockFill, 62, 8, 92),
      centerH: bool(s.centerH, d.centerH),
      centerV: bool(s.centerV, d.centerV),
      showGrid: bool(s.showGrid, d.showGrid),
      dotted: bool(s.dotted, d.dotted),
      showOtherWeek: bool(s.showOtherWeek, d.showOtherWeek),
      otherWeekAlpha: num(s.otherWeekAlpha, d.otherWeekAlpha, 0, 100),
      showRoomPrefix: bool(s.showRoomPrefix, d.showRoomPrefix),
      background: colorOk(s.background),
      darkCover: bool(s.darkCover, d.darkCover),
      weekFrom: num(s.weekFrom, 1, 1, total),
      weekTo: num(s.weekTo, total, 1, total),
      sectionFrom: num(s.sectionFrom, 1, 1, count),
      sectionTo: num(s.sectionTo, count, 1, count),
      dayFrom: num(s.dayFrom, 1, 1, 7),
      dayTo: num(s.dayTo, d.dayTo, 1, 7),
      autoHideWeekend: bool(s.autoHideWeekend, d.autoHideWeekend),
      weekStart: num(s.weekStart, 1, 1, 7),
      blankArea: num(s.blankArea, 0, 0, 240),
      paletteId: typeof s.paletteId === 'string' ? s.paletteId.trim().slice(0, 40) : ''
    };
    if (out.weekFrom > out.weekTo) out.weekFrom = out.weekTo;
    if (out.sectionFrom > out.sectionTo) out.sectionFrom = out.sectionTo;
    if (out.dayFrom > out.dayTo) out.dayFrom = out.dayTo;
    return out;
  }

  const uid = prefix => prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);

  function defaultSections() {
    return D.DEFAULT_SECTIONS.map(s => ({ ...s }));
  }

  /* 节次预设迁移：
   *   sectionsPreset > 0 → 节次来自该版默认预设，未被手动改过，可随版本升级自动跟随；
   *   sectionsPreset = 0 → 用户自定义过，永不自动覆盖；
   *   老数据没有该字段 → 与历史默认预设比对，能对上就视为「从未自定义」。
   * 返回 { sections, sectionsPreset }。 */
  function migrateSections(rawSchedule, sections) {
    const preset = rawSchedule.sectionsPreset;
    const rev = D.SECTIONS_REV;

    if (preset === 0) return { sections, sectionsPreset: 0 };

    if (typeof preset === 'number' && preset > 0) {
      if (preset === rev) return { sections, sectionsPreset: rev };
      if (preset < rev) return { sections: defaultSections(), sectionsPreset: rev };
      /* 来自更新版本的预设：不降级、不覆盖 */
      return { sections, sectionsPreset: preset };
    }

    /* 老数据：比对历史预设 */
    if (D.matchesLegacySectionPreset(sections)) {
      return { sections: defaultSections(), sectionsPreset: rev };
    }
    return { sections, sectionsPreset: 0 };
  }

  function makeSchedule(name, startDate, totalWeeks) {
    const now = Date.now();
    const weeks = Math.max(1, Math.min(30, totalWeeks || 18));
    const sections = defaultSections();
    return {
      id: uid('sch'),
      name: name || '我的课表',
      startDate: startDate || D.ymd(D.mondayOf(new Date())),
      totalWeeks: weeks,
      sections,
      sectionsPreset: D.SECTIONS_REV,
      weekOverride: 0,
      style: defaultStyle(sections, weeks),
      createdAt: now,
      updatedAt: now
    };
  }

  function cleanExam(raw) {
    const e = (raw && typeof raw === 'object') ? raw : {};
    return {
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(e.date || '')) ? String(e.date) : '',
      start: /^\d{2}:\d{2}$/.test(String(e.start || '')) ? String(e.start) : '',
      end: /^\d{2}:\d{2}$/.test(String(e.end || '')) ? String(e.end) : '',
      room: String(e.room || '').trim().slice(0, 40),
      seat: String(e.seat || '').trim().slice(0, 20)
    };
  }

  function cleanTasks(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.filter(t => t && String(t.text || '').trim()).slice(0, 30).map(t => {
      const done = !!t.done;
      return {
        id: safeId(t.id, 'tsk'),
        text: String(t.text || '').trim().slice(0, 80),
        note: String(t.note || '').trim().slice(0, 500),
        due: /^\d{4}-\d{2}-\d{2}$/.test(String(t.due || '')) ? String(t.due) : '',
        dueTime: /^\d{2}:\d{2}$/.test(String(t.dueTime || '')) ? String(t.dueTime) : '',
        priority: num(t.priority, 0, 0, 2),
        pinned: !!t.pinned,
        done,
        doneAt: done ? (Number(t.doneAt) || 0) : 0
      };
    });
  }

  function safeId(raw, prefix) {
    const s = String(raw || '').trim();
    return /^[A-Za-z0-9_.:-]{1,80}$/.test(s) ? s : uid(prefix);
  }
  function safeHM(raw, fallback) {
    const s = String(raw || '').trim();
    return /^\d{1,2}:\d{2}$/.test(s) ? s.padStart(5, '0') : fallback;
  }

  /* 备忘与提醒归属某张课表：旧数据没有 scheduleId 的归到当前课表（activeId） */
  function cleanMemos(raw, scheduleIds, activeId) {
    if (!Array.isArray(raw)) return [];
    const valid = Array.isArray(scheduleIds) ? new Set(scheduleIds) : null;
    const fallback = activeId || (valid && valid.size ? [...valid][0] : '');
    return raw.filter(m => m && String(m.text || '').trim()).slice(0, 120).map(m => {
      const sid = String(m.scheduleId || '');
      const done = !!m.done;
      return {
        id: safeId(m.id, 'mem'),
        scheduleId: valid ? (valid.has(sid) ? sid : fallback) : (sid || fallback),
        text: String(m.text || '').trim().slice(0, 120),
        note: String(m.note || '').trim().slice(0, 500),
        due: /^\d{4}-\d{2}-\d{2}$/.test(String(m.due || '')) ? String(m.due) : '',
        dueTime: /^\d{2}:\d{2}$/.test(String(m.dueTime || '')) ? String(m.dueTime) : '',
        priority: num(m.priority, 0, 0, 2),
        pinned: !!m.pinned,
        done,
        doneAt: done ? (Number(m.doneAt) || 0) : 0,
        createdAt: Number(m.createdAt) || Date.now()
      };
    });
  }

  function cleanAttendance(raw) {
    const a = (raw && typeof raw === 'object') ? raw : {};
    const marks = Array.isArray(a.marks)
      ? [...new Set(a.marks.map(x => String(x || '').trim()).filter(Boolean))].slice(0, 60)
      : [];
    return {
      leave: num(a.leave, 0, 0, 99),
      absent: num(a.absent, 0, 0, 99),
      limit: num(a.limit, 3, 1, 30),
      marks
    };
  }

  function makeCourse(scheduleId, data) {
    const schedule = db ? db.schedules.find(x => x.id === scheduleId) : null;
    const maxSec = Math.max(1, schedule ? (schedule.sections || []).length : 20);
    return {
      id: uid('crs'),
      scheduleId,
      name: data.name || '未命名课程',
      teacher: data.teacher || '',
      location: data.location || '',
      color: data.color || D.PALETTE[0],
      note: data.note || '',
      exam: cleanExam(data.exam),
      tasks: cleanTasks(data.tasks),
      attendance: cleanAttendance(data.attendance),
      sessions: (data.sessions || []).map(s => ({
        id: s.id || uid('ses'),
        day: Number(s.day) || 1,
        start: clamp(Number(s.start) || 1, 1, maxSec),
        end: clamp(Math.max(Number(s.start) || 1, Number(s.end) || 1), 1, maxSec),
        weeks: D.parseWeeks(s.weeks || [], 30),
        location: s.location || '',
        teacher: s.teacher || '',
        stoppedFrom: Number(s.stoppedFrom) > 0 ? Math.round(Number(s.stoppedFrom)) : 0
      }))
    };
  }

  /* ------------------------------ 初始空课表 ------------------------------ */

  function emptyData() {
    const semester = makeSchedule('我的课表');
    return {
      version: SCHEMA_VERSION,
      activeScheduleId: semester.id,
      schedules: [semester],
      courses: [],
      overrides: [],
      memos: [],
      settings: { ...DEFAULT_SETTINGS }
    };
  }
  /* ------------------------------ 读写 ------------------------------ */

  let db = null;

  /* ---------- 持久化：localStorage（同步启动 + 兜底） + IndexedDB（大容量耐久） ---------- */
  const REV_KEY = 'sakura.db.rev';
  const IDB_NAME = 'sakura-schedule';
  const IDB_STORE = 'kv';
  const IDB_DB_KEY = 'db';
  const LOCAL_QUOTA = 5 * 1024 * 1024;   // localStorage 常见配额约 5MB
  let rev = 0;
  let idbTimer = null;
  let quotaTimer = null;
  let lastQuotaLevel = 'ok';

  function sizeBytes() {
    const s = JSON.stringify(db) || '';
    try { return new global.TextEncoder().encode(s).length; } catch (e) { return s.length * 2; }
  }

  function emit(name, detail) {
    try {
      global.dispatchEvent(detail ? new CustomEvent(name, { detail }) : new Event(name));
    } catch (e) { /* 无 DOM 环境 */ }
  }

  function idbAvailable() { return typeof global.indexedDB !== 'undefined'; }

  function idbOpen() {
    return new Promise((resolve, reject) => {
      if (!idbAvailable()) return reject(new Error('no-idb'));
      const req = global.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(IDB_STORE)) d.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('idb-open'));
    });
  }
  function idbGet(conn) {
    return new Promise((resolve, reject) => {
      const tx = conn.transaction(IDB_STORE, 'readonly');
      const rq = tx.objectStore(IDB_STORE).get(IDB_DB_KEY);
      rq.onsuccess = () => resolve(rq.result || null);
      rq.onerror = () => reject(rq.error || new Error('idb-get'));
    });
  }
  function idbPut(conn, value) {
    return new Promise((resolve, reject) => {
      const tx = conn.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, IDB_DB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('idb-put'));
    });
  }

  function flushIdb() {
    idbTimer = null;
    if (!idbAvailable()) return;
    const payload = { rev, db: JSON.stringify(db) };
    idbOpen().then(c => idbPut(c, payload)).catch(e => {
      console.warn('[sakura] IndexedDB 写入失败', e);
      emit('sakura:save-error');
    });
  }
  function scheduleIdb() {
    if (!idbAvailable() || idbTimer) return;
    idbTimer = setTimeout(flushIdb, 250);
  }

  /* 配额估算：以「课表数据字节数 vs localStorage 5MB」为准——这是仍可能写满的薄弱环节 */
  function estimateLocal() {
    const usage = sizeBytes();
    return { usageBytes: usage, quotaBytes: LOCAL_QUOTA, ratio: LOCAL_QUOTA > 0 ? usage / LOCAL_QUOTA : 0 };
  }
  function levelFor(ratio) {
    if (ratio >= 0.92) return 'critical';
    if (ratio >= 0.7) return 'warn';
    return 'ok';
  }
  function checkQuota() {
    quotaTimer = null;
    const s = estimateLocal();
    const lvl = levelFor(s.ratio);
    if (lvl !== lastQuotaLevel) {
      lastQuotaLevel = lvl;
      if (lvl !== 'ok') emit('sakura:quota', s);
    }
  }
  function scheduleQuota() {
    if (quotaTimer) return;
    quotaTimer = setTimeout(checkQuota, 400);
  }

  function normalize(raw) {
    if (!raw || !Array.isArray(raw.schedules) || !raw.schedules.length) return null;
    const baseSettings = { ...DEFAULT_SETTINGS, ...(raw.settings || {}) };
    baseSettings.features = { ...defaultFeatures(), ...((raw.settings && raw.settings.features) || {}) };
    /* 迁移：隐藏的功能强制关闭（旧数据里可能是开启状态） */
    HIDDEN_FEATURES.forEach(k => { baseSettings.features[k] = false; });
    baseSettings.lang = ['auto', 'zh', 'zh-TW', 'en'].includes(baseSettings.lang) ? baseSettings.lang : 'auto';
    baseSettings.theme = ['dusk', 'sakura', 'light', 'night'].includes(baseSettings.theme) ? baseSettings.theme : 'sakura';
    baseSettings.timeFormat = baseSettings.timeFormat === '12' ? '12' : '24';
    baseSettings.reminder = bool(baseSettings.reminder, false);
    baseSettings.leadMinutes = num(baseSettings.leadMinutes, 20, 0, 60);
    baseSettings.endLeadMinutes = num(baseSettings.endLeadMinutes, 0, 0, 60);
    baseSettings.notifyPersistent = bool(baseSettings.notifyPersistent, false);
    baseSettings.notifyVibrate = bool(baseSettings.notifyVibrate, true);
    baseSettings.haptics = bool(baseSettings.haptics, true);
    baseSettings.hapticsLevel = num(baseSettings.hapticsLevel, 2, 1, 3);
    baseSettings.motionEffects = bool(baseSettings.motionEffects, true);
    baseSettings.autoDownloadUpdate = bool(baseSettings.autoDownloadUpdate, true);
    baseSettings.autoMuteInClass = bool(baseSettings.autoMuteInClass, false);
    baseSettings.themeBoost = num(baseSettings.themeBoost, 50, 0, 100);
    {
      /* 背景图只收压缩后的图片 data URL（防注入 / 防配额被超大字符串撑爆） */
      const img = baseSettings.bgImage;
      baseSettings.bgImage = (typeof img === 'string' && img.length <= 700000 &&
        /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(img)) ? img : '';
      baseSettings.bgDim = num(baseSettings.bgDim, 62, 0, 85);
    }
    {
      const e = baseSettings.eduLast && typeof baseSettings.eduLast === 'object' ? baseSettings.eduLast : null;
      baseSettings.eduLast = e && (e.protocol === 'qz' || e.protocol === 'zf_new') && e.url
        ? { protocol: e.protocol, url: String(e.url).slice(0, 500) } : null;
    }
    {
      const a = baseSettings.ai && typeof baseSettings.ai === 'object' ? baseSettings.ai : {};
      /* 没有 apiKey 字段就不凭空补：否则「导出 → 导入」往返后 settings 结构会变 */
      const ai = { baseUrl: String(a.baseUrl || 'https://api.deepseek.com').replace(/\/$/, '') };
      if (a.apiKey != null) ai.apiKey = String(a.apiKey || '').trim();
      ai.model = String(a.model || 'deepseek-chat').trim();
      baseSettings.ai = ai;
    }
    const settings = baseSettings;
    const legacy = {
      rowHeight: settings.rowHeight,
      showWeekend: settings.showWeekend,
      dimOtherWeeks: settings.dimOtherWeeks
    };
    const schIdMap = new Map();
    const schedules = raw.schedules.map(s => {
      const sid = safeId(s.id, 'sch');
      if (s.id && sid !== s.id) schIdMap.set(String(s.id), sid);
      const totalWeeks = Math.max(1, Math.min(30, Number(s.totalWeeks) || 18));
      const rawSections = Array.isArray(s.sections) && s.sections.length
        ? s.sections.map((x, i) => ({ no: i + 1, start: safeHM(x && x.start, '08:00'), end: safeHM(x && x.end, '08:45') }))
        : defaultSections();
      const migrated = migrateSections(s, rawSections);
      const sections = migrated.sections;
      return {
        ...s,
        id: sid,
        totalWeeks,
        sections,
        sectionsPreset: migrated.sectionsPreset,
        weekOverride: num(s.weekOverride, 0, 0, 30),
        style: normalizeStyle(s.style, sections, totalWeeks, legacy)
      };
    });
    const mapSchId = id => schIdMap.get(String(id || '')) || String(id || '');
    /* 每个课表自己的节数，课程时段越界时夹回有效范围，避免出现取不到时间的课程 */
    const secCounts = {};
    schedules.forEach(s => { secCounts[s.id] = (s.sections || []).length; });
    const crsIdMap = new Map();
    const sesIdMap = new Map();
    const courses = (Array.isArray(raw.courses) ? raw.courses : []).map(c => {
      const cid = safeId(c.id, 'crs');
      if (c.id && cid !== c.id) crsIdMap.set(String(c.id), cid);
      const cSid = mapSchId(c.scheduleId);
      const maxSec = Math.max(1, secCounts[cSid] || 20);
      return {
        ...c,
        id: cid,
        scheduleId: cSid,
        color: c.color || D.PALETTE[0],
        exam: cleanExam(c.exam),
        tasks: cleanTasks(c.tasks),
        attendance: cleanAttendance(c.attendance),
        sessions: (c.sessions || []).map(s => {
          const sesId = safeId(s.id, 'ses');
          if (s.id && sesId !== s.id) sesIdMap.set(String(s.id), sesId);
          return {
            id: sesId,
            day: Math.min(7, Math.max(1, Number(s.day) || 1)),
            start: clamp(Number(s.start) || 1, 1, maxSec),
            end: clamp(Math.max(Number(s.start) || 1, Number(s.end) || 1), 1, maxSec),
            weeks: D.parseWeeks(s.weeks || [], 30),
            location: s.location || '',
            teacher: s.teacher || '',
            stoppedFrom: Number(s.stoppedFrom) > 0 ? Math.round(Number(s.stoppedFrom)) : 0
          };
        })
      };
    });
    const rawActive = mapSchId(raw.activeScheduleId);
    const active = schedules.some(s => s.id === rawActive) ? rawActive : schedules[0].id;
    const overrides = (Array.isArray(raw.overrides) ? raw.overrides : [])
      .filter(o => o && o.sessionId && /^\d{4}-\d{2}-\d{2}$/.test(String(o.date || '')))
      .map(o => ({
        id: safeId(o.id, 'ovr'),
        scheduleId: mapSchId(o.scheduleId) || active,
        courseId: crsIdMap.get(String(o.courseId || '')) || safeId(o.courseId || '', 'crs'),
        sessionId: sesIdMap.get(String(o.sessionId || '')) || String(o.sessionId),
        date: String(o.date),
        kind: o.kind === 'cancel' ? 'cancel' : 'move',
        start: o.kind === 'cancel' ? (o.start ? safeHM(o.start, '') : '') : safeHM(o.start, '08:00'),
        end: o.kind === 'cancel' ? (o.end ? safeHM(o.end, '') : '') : safeHM(o.end, '08:45'),
        location: o.location || '',
        note: o.note || ''
      }));
    const rawMemos = Array.isArray(raw.memos)
      ? raw.memos.map(m => (m && schIdMap.has(String(m.scheduleId || '')) ? { ...m, scheduleId: mapSchId(m.scheduleId) } : m))
      : raw.memos;
    const memos = cleanMemos(rawMemos, schedules.map(s => s.id), active);
    return { version: SCHEMA_VERSION, activeScheduleId: active, schedules, courses, overrides, memos, settings };
  }

  function save() {
    rev += 1;
    let ok = true;
    /* 1) 同步写 localStorage：保证即时启动与兜底 */
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
      try { localStorage.setItem(REV_KEY, String(rev)); } catch (e) { /* 忽略 */ }
      emit('sakura:store');
    } catch (e) {
      ok = false;
      console.warn('[sakura] localStorage 保存失败（可能配额满）', e);
      emit('sakura:save-error');
      emit('sakura:quota', { level: 'critical', usageBytes: sizeBytes(), quotaBytes: LOCAL_QUOTA, ratio: 1 });
    }
    /* 2) 异步写 IndexedDB（大容量耐久）+ 配额检查 */
    scheduleIdb();
    scheduleQuota();
    return ok;
  }

  function init() {
    try { rev = Number(localStorage.getItem(REV_KEY)) || 0; } catch (e) { rev = 0; }
    let raw = null;
    let corrupted = false;
    const stored = localStorage.getItem(KEY);
    if (stored != null) {
      try { raw = JSON.parse(stored); } catch (e) { raw = null; corrupted = true; }
    }
    db = normalize(raw);
    if (!db) {
      /* 数据损坏时先把原始内容留一份到旁路键，便于人工恢复，再重建 */
      if (corrupted && stored != null) {
        try { localStorage.setItem(KEY + '.corrupt', stored); } catch (e) { /* 忽略 */ }
      }
      db = emptyData();
      save();
      if (corrupted) {
        try { global.dispatchEvent(new Event('sakura:corrupt')); } catch (e) { /* 无 DOM 环境 */ }
      }
    }
    /* 一次性迁移：把还停在旧默认值（饱和度 100 / 浓度 55）的课表换成新的默认观感。
       自己动过配色的（色相、跟随、别的饱和度）不动。 */
    /* 旧主题（mist / tide）与空值一律迁到樱花；'night' 是现行深色主题，不能重置 */
    if (db.settings.theme === 'mist' || db.settings.theme === 'tide' || !db.settings.theme) {
      db.settings.theme = 'sakura';
      save();
    }
    /* 迁移：1.11.1 起按键震动默认关闭；旧数据（version<2）的 haptics=true 是旧默认，重置为 false */
    if ((Number(raw && raw.version) || 1) < 2) {
      db.settings.haptics = false;
      save();
    }
    if (Number(db.settings.toneDefault || 0) < 3) {
      db.schedules.forEach(s => {
        const st = s.style || {};
        const sat = Number(st.colorSat);
        const fill = Number(st.blockFill);
        if (st.colorHue == null && !Number(st.colorFollow) &&
            (sat === 100 || sat === 180 || sat === 190) &&
            (fill === 55 || fill === 46 || fill === 50)) {
          st.colorSat = 190;
          st.blockFill = 62;
        }
      });
      db.settings.toneDefault = 3;
      save();
    }
    return db;
  }

  /* 启动后异步协调：若 IndexedDB 里的副本比 localStorage 新（本地同步写曾失败），则恢复 */
  async function hydrate() {
    if (!idbAvailable()) return false;
    try {
      const conn = await idbOpen();
      const payload = await idbGet(conn);
      if (!payload || typeof payload !== 'object' || payload.rev == null) return false;
      const idbRev = Number(payload.rev) || 0;
      if (idbRev <= rev) return false;
      const incoming = normalize(JSON.parse(payload.db || 'null'));
      if (!incoming) return false;
      db = incoming;
      rev = idbRev;
      try {
        localStorage.setItem(KEY, JSON.stringify(db));
        localStorage.setItem(REV_KEY, String(rev));
      } catch (e) { /* 本地写不回也没关系，内存已恢复 */ }
      emit('sakura:store');
      return true;
    } catch (e) {
      return false;
    }
  }

  const api = {
    init,
    save,
    hydrate,
    sizeBytes,
    usage() { return estimateLocal(); },
    flush() { flushIdb(); },
    get rev() { return rev; },
    get db() { return db; },
    get settings() { return db.settings; },
    get schedules() { return db.schedules; },
    get activeScheduleId() { return db.activeScheduleId; },

    activeSchedule() {
      return db.schedules.find(s => s.id === db.activeScheduleId) || db.schedules[0];
    },
    schedule(id) {
      return db.schedules.find(s => s.id === id) || null;
    },
    coursesOf(scheduleId) {
      return db.courses.filter(c => c.scheduleId === (scheduleId || db.activeScheduleId));
    },
    course(id) {
      return db.courses.find(c => c.id === id) || null;
    },

    overridesOf(scheduleId) {
      return db.overrides.filter(o => o.scheduleId === (scheduleId || db.activeScheduleId));
    },
    overrideFor(sessionId, date) {
      return db.overrides.find(o => o.sessionId === sessionId && o.date === date) || null;
    },
    upsertOverride(data) {
      if (!data || !data.sessionId || !data.date) return null;
      const existing = api.overrideFor(data.sessionId, data.date);
      if (data.kind !== 'move' && data.kind !== 'cancel') {
        if (existing) api.deleteOverride(existing.id);
        return null;
      }
      const clean = {
        scheduleId: data.scheduleId || db.activeScheduleId,
        courseId: data.courseId || '',
        sessionId: data.sessionId,
        date: data.date,
        kind: data.kind,
        start: data.kind === 'move' ? (data.start || '08:00') : '',
        end: data.kind === 'move' ? (data.end || '08:45') : '',
        location: data.location || '',
        note: data.note || ''
      };
      if (existing) Object.assign(existing, clean);
      else db.overrides.push({ id: uid('ovr'), ...clean });
      save();
      return clean;
    },
    deleteOverride(id) {
      const before = db.overrides.length;
      db.overrides = db.overrides.filter(o => o.id !== id);
      if (db.overrides.length !== before) save();
      return db.overrides.length !== before;
    },

    setActive(id) {
      if (!db.schedules.some(s => s.id === id)) return;
      db.activeScheduleId = id;
      save();
    },

    updateSettings(patch) {
      const next = { ...db.settings, ...patch };
      if (patch && patch.features) {
        next.features = { ...db.settings.features, ...patch.features };
      }
      if (patch && patch.lang) {
        next.lang = ['auto', 'zh', 'zh-TW', 'en'].includes(patch.lang) ? patch.lang : db.settings.lang;
      }
      db.settings = next;
      save();
      return db.settings;
    },

    updateStyle(patch) {
      const s = api.activeSchedule();
      s.style = normalizeStyle({ ...s.style, ...patch }, s.sections, s.totalWeeks);
      s.updatedAt = Date.now();
      save();
      return s.style;
    },

    updateSchedule(id, patch) {
      const s = api.schedule(id);
      if (!s) return null;
      const before = s.sections ? JSON.stringify(s.sections) : '';
      Object.assign(s, patch, { updatedAt: Date.now() });
      if (patch.sections) {
        s.sections = patch.sections.map((x, i) => ({ no: i + 1, start: x.start, end: x.end })).slice(0, 20);
      }
      /* 节次变了但调用方没声明预设来源 → 视为用户自定义，以后不再自动跟随默认表 */
      if ('sectionsPreset' in patch) {
        s.sectionsPreset = patch.sectionsPreset;
      } else if (s.sections && JSON.stringify(s.sections) !== before) {
        s.sectionsPreset = 0;
      }
      s.totalWeeks = clamp(Number(s.totalWeeks) || 18, 1, 30);
      s.style = normalizeStyle(s.style, s.sections, s.totalWeeks);
      save();
      return s;
    },

    createSchedule(name, opts) {
      const base = api.activeSchedule();
      const s = makeSchedule(name, opts && opts.startDate, opts && opts.totalWeeks);
      if (opts && opts.copySections && base) {
        s.sections = base.sections.map(x => ({ ...x }));
        s.sectionsPreset = base.sectionsPreset;
        s.style = normalizeStyle({ ...s.style, sectionTo: s.sections.length }, s.sections, s.totalWeeks);
      }
      db.schedules.push(s);
      db.activeScheduleId = s.id;
      save();
      return s;
    },

    copySchedule(id, newName) {
      const src = api.schedule(id);
      if (!src) return null;
      const now = Date.now();
      const copy = {
        ...src,
        id: uid('sch'),
        name: newName || src.name + ' · 副本',
        sections: src.sections.map(x => ({ ...x })),
        style: src.style ? JSON.parse(JSON.stringify(src.style)) : undefined,
        createdAt: now,
        updatedAt: now
      };
      db.schedules.push(copy);
      api.coursesOf(id).forEach(c => {
        db.courses.push({
          ...c,
          id: uid('crs'),
          scheduleId: copy.id,
          exam: c.exam ? { ...c.exam } : null,
          tasks: (c.tasks || []).map(t => ({ ...t, id: uid('tsk') })),
          attendance: c.attendance ? { ...c.attendance, marks: (c.attendance.marks || []).slice() } : { leave: 0, absent: 0, marks: [] },
          sessions: c.sessions.map(s => ({ ...s, id: uid('ses'), weeks: (s.weeks || []).slice() }))
        });
      });
      db.activeScheduleId = copy.id;
      save();
      return copy;
    },

    deleteSchedule(id) {
      if (db.schedules.length <= 1) return false;
      db.schedules = db.schedules.filter(s => s.id !== id);
      db.courses = db.courses.filter(c => c.scheduleId !== id);
      db.overrides = db.overrides.filter(o => o.scheduleId !== id);
      db.memos = (Array.isArray(db.memos) ? db.memos : []).filter(m => m.scheduleId !== id);
      if (db.activeScheduleId === id) db.activeScheduleId = db.schedules[0].id;
      save();
      return true;
    },

    renameSchedule(id, name) {
      const s = api.schedule(id);
      if (!s) return;
      s.name = name || s.name;
      s.updatedAt = Date.now();
      save();
    },

    /** 新建或更新课程；data.id 存在则更新 */
    upsertCourse(data) {
      const schedule = api.schedule(data.scheduleId || db.activeScheduleId);
      if (!schedule) return null;
      const maxSec = Math.max(1, (schedule.sections || []).length);
      const existing = data.id ? api.course(data.id) : null;
      const clean = {
        name: String(data.name || '').trim() || '未命名课程',
        teacher: String(data.teacher || '').trim(),
        location: String(data.location || '').trim(),
        color: data.color || D.PALETTE[0],
        note: String(data.note || '').trim(),
        exam: cleanExam(data.exam !== undefined ? data.exam : (existing && existing.exam)),
        tasks: cleanTasks(data.tasks !== undefined ? data.tasks : (existing && existing.tasks)),
        attendance: cleanAttendance(data.attendance !== undefined ? data.attendance : (existing && existing.attendance)),
        sessions: (data.sessions || []).map(s => ({
          id: s.id || uid('ses'),
          day: Math.min(7, Math.max(1, Number(s.day) || 1)),
          start: clamp(Number(s.start) || 1, 1, maxSec),
          end: clamp(Math.max(Number(s.start) || 1, Number(s.end) || 1), 1, maxSec),
          weeks: D.parseWeeks(s.weeks || [], Math.max(30, schedule.totalWeeks)),
          location: s.location || '',
          teacher: s.teacher || '',
          stoppedFrom: Number(s.stoppedFrom) > 0 ? Math.round(Number(s.stoppedFrom)) : 0
        }))
      };
      if (existing) {
        Object.assign(existing, clean);
        const sessionIds = new Set(existing.sessions.map(s => s.id));
        db.overrides = db.overrides.filter(o => o.courseId !== existing.id || sessionIds.has(o.sessionId));
        save();
        return existing;
      }
      const course = makeCourse(schedule.id, clean);
      db.courses.push(course);
      save();
      return course;
    },

    deleteCourse(id) {
      const before = db.courses.length;
      db.courses = db.courses.filter(c => c.id !== id);
      db.overrides = db.overrides.filter(o => o.courseId !== id);
      save();
      return db.courses.length < before;
    },

    duplicateCourse(id) {
      const src = api.course(id);
      if (!src) return null;
      const copy = {
        ...src,
        id: uid('crs'),
        name: src.name,
        exam: cleanExam(null),
        tasks: [],
        attendance: cleanAttendance(null),
        sessions: src.sessions.map(s => ({ ...s, id: uid('ses'), weeks: (s.weeks || []).slice() }))
      };
      db.courses.push(copy);
      save();
      return copy;
    },

    /** 调课：整体平移周次（±1 周），越界丢弃 */
    shiftCourse(id, delta) {
      const c = api.course(id);
      if (!c) return null;
      const sem = api.schedule(c.scheduleId);
      const max = sem ? sem.totalWeeks : 18;
      c.sessions.forEach(s => {
        s.weeks = [...new Set(s.weeks.map(w => w + delta))].filter(w => w >= 1 && w <= max).sort((a, b) => a - b);
        if (Number(s.stoppedFrom) > 0) {
          const nextStop = Math.round(Number(s.stoppedFrom)) + delta;
          s.stoppedFrom = nextStop > max ? 0 : Math.max(1, nextStop);
        }
      });
      c.sessions = c.sessions.filter(s => s.weeks.length);
      if (!c.sessions.length) {
        api.deleteCourse(c.id);
        return null;
      }
      save();
      return c;
    },

    addCourses(scheduleId, drafts) {
      const schedule = api.schedule(scheduleId || db.activeScheduleId);
      if (!schedule) return 0;
      let n = 0;
      // 导入时给没有颜色的课程随机分配颜色，尽量不重复
      const used = new Set(db.courses.filter(c => c.scheduleId === schedule.id).map(c => c.color));
      const palette = D.shuffledPalette();
      drafts.forEach(d => {
        const course = makeCourse(schedule.id, d);
        if (!course.sessions.length) return;
        if (!d.color) {
          course.color = palette.find(c => !used.has(c)) || palette[n % palette.length];
          used.add(course.color);
        }
        db.courses.push(course);
        n++;
      });
      save();
      return n;
    },

    replaceCourses(scheduleId, drafts) {
      db.courses = db.courses.filter(c => c.scheduleId !== scheduleId);
      return api.addCourses(scheduleId, drafts);
    },

    exportJSON(opts) {
      // 默认剥离 AI Key，避免备份文件泄露密钥；内部撤销（undo）用 opts.sanitize=false 保留完整快照
      const sanitize = !opts || opts.sanitize !== false;
      let snapshot = db;
      if (sanitize) {
        snapshot = JSON.parse(JSON.stringify(db));
        if (snapshot.settings && snapshot.settings.ai && snapshot.settings.ai.apiKey != null) {
          snapshot.settings.ai.apiKey = '';
        }
      }
      return JSON.stringify({
        app: 'sakura-schedule',
        exportedAt: new Date().toISOString(),
        db: snapshot
      }, null, 2);
    },

    importJSON(text, merge) {
      const parsed = JSON.parse(text);
      const incoming = normalize(parsed && parsed.db ? parsed.db : parsed);
      if (!incoming) throw new Error('备份文件结构不认识');
      if (merge) {
        const active = api.activeSchedule();
        const source = incoming.schedules.find(s => s.id === incoming.activeScheduleId);
        if (!source) throw new Error('备份里没有当前课表');
        active.name = source.name;
        active.startDate = source.startDate;
        active.totalWeeks = source.totalWeeks;
        active.sections = source.sections.map(x => ({ ...x }));
        active.updatedAt = Date.now();
        const sesIdMap = new Map();
        const crsIdMap = new Map();
        db.courses = db.courses.filter(c => c.scheduleId !== active.id);
        incoming.courses.filter(c => c.scheduleId === source.id).forEach(c => {
          const newCid = uid('crs');
          crsIdMap.set(c.id, newCid);
          db.courses.push({
            ...c,
            id: newCid,
            scheduleId: active.id,
            exam: c.exam ? { ...c.exam } : null,
            tasks: (c.tasks || []).map(t => ({ ...t, id: uid('tsk') })),
            attendance: c.attendance ? { ...c.attendance, marks: (c.attendance.marks || []).slice() } : { leave: 0, absent: 0, marks: [] },
            sessions: c.sessions.map(x => {
              const newSid = uid('ses');
              sesIdMap.set(x.id, newSid);
              return { ...x, id: newSid, weeks: (x.weeks || []).slice() };
            })
          });
        });
        db.overrides = db.overrides.filter(o => o.scheduleId !== active.id);
        (incoming.overrides || []).filter(o => o.scheduleId === source.id && sesIdMap.has(o.sessionId)).forEach(o => {
          db.overrides.push({
            ...o,
            id: uid('ovr'),
            scheduleId: active.id,
            courseId: crsIdMap.get(o.courseId) || '',
            sessionId: sesIdMap.get(o.sessionId)
          });
        });
        if (!Array.isArray(db.memos)) db.memos = [];
        const memoIds = new Set(db.memos.map(m => m.id));
        (incoming.memos || []).filter(m => !m.scheduleId || m.scheduleId === source.id).forEach(m => {
          if (!memoIds.has(m.id)) {
            db.memos.push({ ...m, scheduleId: active.id });
            memoIds.add(m.id);
          }
        });
        if (db.memos.length > 120) db.memos = db.memos.slice(0, 120);
      } else {
        db = incoming;
      }
      /* 同步存储写失败（配额满）不回滚内存——IndexedDB 异步持久化会兜底，只提示导出备份 */
      if (!save()) {
        console.warn('[sakura] 导入后同步写失败，已保留在内存并交由 IndexedDB 持久化');
      }
      return { schedules: db.schedules.length, courses: db.courses.length };
    },

    /* 云端冲突合并：把远端数据「并集」合并进本地——只补本地没有的课表/课程/调课，
       本地已有的保持不动（本地优先，本机是用户正在操作的设备）；settings 与当前
       选中课表不动。这样冲突时不会丢任何一边，用户之后可手动删掉不想要的。 */
    mergeRemote(remote) {
      const incoming = normalize(remote && remote.db ? remote.db : remote);
      if (!incoming) throw new Error('云端备份结构不认识');
      const stats = { schedules: 0, courses: 0, overrides: 0, memos: 0 };

      const schIds = new Set(db.schedules.map(s => s.id));
      (incoming.schedules || []).forEach(s => {
        if (!schIds.has(s.id)) { db.schedules.push(s); schIds.add(s.id); stats.schedules++; }
      });

      const crsById = new Map(db.courses.map(c => [c.id, c]));
      (incoming.courses || []).forEach(c => {
        const localC = crsById.get(c.id);
        if (!localC) {
          db.courses.push(c);
          crsById.set(c.id, c);
          stats.courses++;
        } else if (Array.isArray(c.tasks) && c.tasks.length) {
          /* 已存在的课程也补齐远端新增的课程任务 */
          if (!Array.isArray(localC.tasks)) localC.tasks = [];
          const tIds = new Set(localC.tasks.map(t => t.id));
          c.tasks.forEach(t => {
            if (!tIds.has(t.id)) { localC.tasks.push({ ...t }); tIds.add(t.id); }
          });
          if (localC.tasks.length > 30) localC.tasks = localC.tasks.slice(0, 30);
        }
      });

      const ovrKeys = new Set(db.overrides.map(o => o.sessionId + '|' + o.date));
      (incoming.overrides || []).forEach(o => {
        const k = o.sessionId + '|' + o.date;
        if (!ovrKeys.has(k)) { db.overrides.push(o); ovrKeys.add(k); stats.overrides++; }
      });

      if (!Array.isArray(db.memos)) db.memos = [];
      const memoIds = new Set(db.memos.map(m => m.id));
      (incoming.memos || []).forEach(m => {
        if (!memoIds.has(m.id)) {
          const sid = schIds.has(m.scheduleId) ? m.scheduleId : db.activeScheduleId;
          db.memos.push({ ...m, scheduleId: sid });
          memoIds.add(m.id);
          stats.memos++;
        }
      });
      if (db.memos.length > 120) db.memos = db.memos.slice(0, 120);

      save();
      return stats;
    },

    resetAll() {
      db = emptyData();
      save();
      return db;
    },

    clearCourses(scheduleId) {
      db.courses = db.courses.filter(c => c.scheduleId !== (scheduleId || db.activeScheduleId));
      save();
    },

    /* 当前课表的备忘与提醒（按 scheduleId 隔离；今日页、详情与提醒闹钟都只读这里） */
    get memos() {
      if (!Array.isArray(db.memos)) db.memos = [];
      const sid = db.activeScheduleId;
      return db.memos.filter(m => m && (!m.scheduleId || m.scheduleId === sid));
    },

    addMemo(data) {
      if (!Array.isArray(db.memos)) db.memos = [];
      const text = String((data && data.text) || '').trim().slice(0, 120);
      if (!text) return null;
      const wanted = String((data && data.scheduleId) || '');
      const sid = db.schedules.some(s => s.id === wanted) ? wanted : db.activeScheduleId;
      const item = {
        id: uid('mem'),
        scheduleId: sid,
        text,
        note: String((data && data.note) || '').trim().slice(0, 500),
        due: /^\d{4}-\d{2}-\d{2}$/.test(String((data && data.due) || '')) ? String(data.due) : '',
        dueTime: /^\d{2}:\d{2}$/.test(String((data && data.dueTime) || '')) ? String(data.dueTime) : '',
        priority: num(data && data.priority, 0, 0, 2),
        pinned: !!(data && data.pinned),
        done: false,
        createdAt: Date.now()
      };
      db.memos.unshift(item);
      if (db.memos.length > 120) db.memos = db.memos.slice(0, 120);
      save();
      return item;
    },

    toggleMemo(id, forceDone) {
      if (!Array.isArray(db.memos)) return null;
      const m = db.memos.find(x => x.id === id);
      if (!m) return null;
      m.done = typeof forceDone === 'boolean' ? forceDone : !m.done;
      m.doneAt = m.done ? Date.now() : 0;
      save();
      return m;
    },

    updateMemo(id, patch) {
      if (!Array.isArray(db.memos)) return null;
      const m = db.memos.find(x => x.id === id);
      if (!m || !patch) return null;
      if (patch.text != null) m.text = String(patch.text).trim().slice(0, 120) || m.text;
      if (patch.note != null) m.note = String(patch.note).trim().slice(0, 500);
      if (patch.due != null) m.due = /^\d{4}-\d{2}-\d{2}$/.test(String(patch.due)) ? String(patch.due) : '';
      if (patch.dueTime != null) m.dueTime = /^\d{2}:\d{2}$/.test(String(patch.dueTime)) ? String(patch.dueTime) : '';
      if (patch.priority != null) m.priority = num(patch.priority, 0, 0, 2);
      if (patch.pinned != null) m.pinned = !!patch.pinned;
      if (patch.done != null) {
        const nextDone = !!patch.done;
        if (nextDone !== m.done) m.doneAt = nextDone ? Date.now() : 0;
        m.done = nextDone;
      }
      save();
      return m;
    },

    deleteMemo(id) {
      if (!Array.isArray(db.memos)) return false;
      const before = db.memos.length;
      db.memos = db.memos.filter(x => x.id !== id);
      if (db.memos.length !== before) { save(); return true; }
      return false;
    },

    makeSchedule,
    makeCourse,
    DEFAULT_SETTINGS
  };

  global.SakuraStore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
