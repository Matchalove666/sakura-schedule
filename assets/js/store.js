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
    haptics: false,
    hapticsLevel: 2,
    themeBoost: 50,
    ai: { baseUrl: 'https://api.deepseek.com', apiKey: '', model: 'deepseek-chat' },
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
      weekStart: 1,
      blankArea: 0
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
      weekStart: num(s.weekStart, 1, 1, 7),
      blankArea: num(s.blankArea, 0, 0, 240)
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
      weekOverride: 0,
      style: defaultStyle(sections, weeks),
      createdAt: now,
      updatedAt: now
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
      sessions: (data.sessions || []).map(s => ({
        id: s.id || uid('ses'),
        day: Number(s.day) || 1,
        start: clamp(Number(s.start) || 1, 1, maxSec),
        end: clamp(Math.max(Number(s.start) || 1, Number(s.end) || 1), 1, maxSec),
        weeks: D.parseWeeks(s.weeks || [], 30),
        location: s.location || '',
        teacher: s.teacher || ''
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
      settings: { ...DEFAULT_SETTINGS }
    };
  }
  /* ------------------------------ 读写 ------------------------------ */

  let db = null;

  function normalize(raw) {
    if (!raw || !Array.isArray(raw.schedules) || !raw.schedules.length) return null;
    const baseSettings = { ...DEFAULT_SETTINGS, ...(raw.settings || {}) };
    baseSettings.features = { ...defaultFeatures(), ...((raw.settings && raw.settings.features) || {}) };
    /* 迁移：隐藏的功能强制关闭（旧数据里可能是开启状态） */
    HIDDEN_FEATURES.forEach(k => { baseSettings.features[k] = false; });
    baseSettings.lang = ['auto', 'zh', 'en'].includes(baseSettings.lang) ? baseSettings.lang : 'auto';
    baseSettings.timeFormat = baseSettings.timeFormat === '12' ? '12' : '24';
    baseSettings.reminder = bool(baseSettings.reminder, false);
    baseSettings.leadMinutes = num(baseSettings.leadMinutes, 20, 0, 60);
    baseSettings.endLeadMinutes = num(baseSettings.endLeadMinutes, 0, 0, 60);
    baseSettings.notifyPersistent = bool(baseSettings.notifyPersistent, false);
    baseSettings.notifyVibrate = bool(baseSettings.notifyVibrate, true);
    baseSettings.haptics = bool(baseSettings.haptics, false);
    baseSettings.hapticsLevel = num(baseSettings.hapticsLevel, 2, 1, 3);
    baseSettings.themeBoost = num(baseSettings.themeBoost, 50, 0, 100);
    {
      const a = baseSettings.ai && typeof baseSettings.ai === 'object' ? baseSettings.ai : {};
      baseSettings.ai = {
        baseUrl: String(a.baseUrl || 'https://api.deepseek.com').replace(/\/$/, ''),
        apiKey: String(a.apiKey || '').trim(),
        model: String(a.model || 'deepseek-chat').trim()
      };
    }
    const settings = baseSettings;
    const legacy = {
      rowHeight: settings.rowHeight,
      showWeekend: settings.showWeekend,
      dimOtherWeeks: settings.dimOtherWeeks
    };
    const schedules = raw.schedules.map(s => {
      const totalWeeks = Math.max(1, Math.min(30, Number(s.totalWeeks) || 18));
      const sections = Array.isArray(s.sections) && s.sections.length
        ? s.sections.map((x, i) => ({ no: i + 1, start: x.start || '08:00', end: x.end || '08:45' }))
        : defaultSections();
      return {
        ...s,
        totalWeeks,
        sections,
        weekOverride: num(s.weekOverride, 0, 0, 30),
        style: normalizeStyle(s.style, sections, totalWeeks, legacy)
      };
    });
    /* 每个课表自己的节数，课程时段越界时夹回有效范围，避免出现取不到时间的课程 */
    const secCounts = {};
    schedules.forEach(s => { secCounts[s.id] = (s.sections || []).length; });
    const courses = (Array.isArray(raw.courses) ? raw.courses : []).map(c => {
      const maxSec = Math.max(1, secCounts[c.scheduleId] || 20);
      return {
        ...c,
        color: c.color || D.PALETTE[0],
        sessions: (c.sessions || []).map(s => ({
          id: s.id || uid('ses'),
          day: Math.min(7, Math.max(1, Number(s.day) || 1)),
          start: clamp(Number(s.start) || 1, 1, maxSec),
          end: clamp(Math.max(Number(s.start) || 1, Number(s.end) || 1), 1, maxSec),
          weeks: D.parseWeeks(s.weeks || [], 30),
          location: s.location || '',
          teacher: s.teacher || ''
        }))
      };
    });
    const active = schedules.some(s => s.id === raw.activeScheduleId) ? raw.activeScheduleId : schedules[0].id;
    const overrides = (Array.isArray(raw.overrides) ? raw.overrides : [])
      .filter(o => o && o.sessionId && o.date)
      .map(o => ({
        id: o.id || uid('ovr'),
        scheduleId: o.scheduleId || active,
        courseId: o.courseId || '',
        sessionId: o.sessionId,
        date: o.date,
        kind: o.kind === 'cancel' ? 'cancel' : 'move',
        start: o.kind === 'cancel' ? (o.start || '') : (o.start || '08:00'),
        end: o.kind === 'cancel' ? (o.end || '') : (o.end || '08:45'),
        location: o.location || '',
        note: o.note || ''
      }));
    return { version: SCHEMA_VERSION, activeScheduleId: active, schedules, courses, overrides, settings };
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
      try { global.dispatchEvent(new Event('sakura:store')); } catch (e) { /* 无 DOM 环境 */ }
      return true;
    } catch (e) {
      console.warn('[sakura] 保存失败', e);
      try { global.dispatchEvent(new Event('sakura:save-error')); } catch (e2) { /* 无 DOM 环境 */ }
      return false;
    }
  }

  function init() {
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
    /* 主题只保留暮砂 / 樱花，旧主题一律迁到暮砂 */
    if (db.settings.theme === 'mist' || db.settings.theme === 'tide' || db.settings.theme === 'night' || !db.settings.theme) {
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

  const api = {
    init,
    save,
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
        next.lang = ['auto', 'zh', 'en'].includes(patch.lang) ? patch.lang : db.settings.lang;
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
      Object.assign(s, patch, { updatedAt: Date.now() });
      if (patch.sections) {
        s.sections = patch.sections.map((x, i) => ({ no: i + 1, start: x.start, end: x.end })).slice(0, 20);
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
          sessions: c.sessions.map(s => ({ ...s, id: uid('ses') }))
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
      const clean = {
        name: String(data.name || '').trim() || '未命名课程',
        teacher: String(data.teacher || '').trim(),
        location: String(data.location || '').trim(),
        color: data.color || D.PALETTE[0],
        note: String(data.note || '').trim(),
        sessions: (data.sessions || []).map(s => ({
          id: s.id || uid('ses'),
          day: Math.min(7, Math.max(1, Number(s.day) || 1)),
          start: clamp(Number(s.start) || 1, 1, maxSec),
          end: clamp(Math.max(Number(s.start) || 1, Number(s.end) || 1), 1, maxSec),
          weeks: D.parseWeeks(s.weeks || [], Math.max(30, schedule.totalWeeks)),
          location: s.location || '',
          teacher: s.teacher || ''
        }))
      };
      const existing = data.id ? api.course(data.id) : null;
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
        sessions: src.sessions.map(s => ({ ...s, id: uid('ses') }))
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
        if (snapshot.settings && snapshot.settings.ai) {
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
      /* 导入前快照，保存失败时回滚，避免「内存已改、磁盘没写」造成的数据错位 */
      const before = JSON.parse(JSON.stringify(db));
      if (merge) {
        const active = api.activeSchedule();
        const source = incoming.schedules.find(s => s.id === incoming.activeScheduleId);
        if (!source) throw new Error('备份里没有当前课表');
        active.name = source.name;
        active.startDate = source.startDate;
        active.totalWeeks = source.totalWeeks;
        active.sections = source.sections.map(x => ({ ...x }));
        active.updatedAt = Date.now();
        db.courses = db.courses.filter(c => c.scheduleId !== active.id);
        incoming.courses.filter(c => c.scheduleId === source.id).forEach(c => {
          db.courses.push({
            ...c,
            id: uid('crs'),
            scheduleId: active.id,
            sessions: c.sessions.map(x => ({ ...x, id: uid('ses') }))
          });
        });
      } else {
        db = incoming;
      }
      if (!save()) {
        db = before;
        throw new Error('保存失败，已回滚到导入前的状态');
      }
      return { schedules: db.schedules.length, courses: db.courses.length };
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

    makeSchedule,
    makeCourse,
    DEFAULT_SETTINGS
  };

  global.SakuraStore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
