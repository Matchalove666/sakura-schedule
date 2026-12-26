/* ============================================================================
 * 樱花课程表 · Sakura Schedule
 * domain.js — 纯逻辑层（不碰 DOM、不碰存储）
 *
 * 对齐《WakeUp课程表 复现规格书》第 5 / 7 / 9 节：
 *   - 周次模型：开学日期 + 总周数 → 当前第几周
 *   - 周次表达式：1-16 / 单周 / 双周 / 1,3,5,12
 *   - 课程 1—N 周次明细（sessions），同一门课可多段不同时间/地点
 *   - 冲突判定、今日状态、CSV / ICS / 分享码编解码
 * ==========================================================================*/
(function (global) {
  'use strict';

  const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const WEEKDAYS_SHORT = ['一', '二', '三', '四', '五', '六', '日'];

  // 鲜明、辨识度高的课程色（饱和但不刺眼，浅色块上文字可读）
  const PALETTE = [
    '#E53935', '#1E88E5', '#43A047', '#FB8C00', '#8E24AA',
    '#D81B60', '#00ACC1', '#F4511E', '#3949AB', '#00897B',
    '#C0CA33', '#5E35B1'
  ];

  // 打乱后的色卡：导入时按这个顺序取，保证同一批里尽量不重复且随机
  function shuffledPalette() {
    const arr = PALETTE.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /* 默认节次预设的版本号。改动 DEFAULT_SECTIONS 时必须同步 +1，
   * 老课表才会在下次启动时自动跟随（用户手动改过节次的除外）。 */
  const SECTIONS_REV = 3;

  const DEFAULT_SECTIONS = [
    ['08:00', '08:45'], ['08:55', '09:40'], ['10:00', '10:45'], ['10:55', '11:40'],
    ['13:30', '14:15'], ['14:30', '15:15'], ['15:25', '16:10'], ['16:20', '17:05'],
    ['17:15', '18:00'], ['19:00', '19:45'], ['19:55', '20:40'], ['20:50', '21:35'],
    ['21:45', '22:20']
  ].map((t, i) => ({ no: i + 1, start: t[0], end: t[1] }));

  /* 历史默认预设：只用于判断老数据「从未自定义过节次」，不参与渲染 */
  const LEGACY_SECTION_PRESETS = [
    /* 12 节（v1.19.0 之前） */
    [['08:00', '08:45'], ['08:55', '09:40'], ['10:00', '10:45'], ['10:55', '11:40'],
     ['14:00', '14:45'], ['14:55', '15:40'], ['16:00', '16:45'], ['16:55', '17:40'],
     ['19:00', '19:45'], ['19:55', '20:40'], ['20:50', '21:35'], ['21:45', '22:30']],
    /* 13 节（v1.19.0–v1.19.1） */
    [['08:00', '08:45'], ['08:55', '09:40'], ['10:00', '10:45'], ['10:55', '11:40'],
     ['14:00', '14:45'], ['14:55', '15:40'], ['15:55', '16:40'], ['16:50', '17:35'],
     ['17:45', '18:30'], ['19:00', '19:45'], ['19:55', '20:40'], ['20:50', '21:35'],
     ['21:45', '22:20']],
    /* 13 节（v1.19.2） */
    [['08:00', '08:45'], ['08:55', '09:40'], ['10:00', '10:45'], ['10:55', '11:40'],
     ['13:30', '14:15'], ['14:25', '15:10'], ['15:25', '16:10'], ['16:20', '17:05'],
     ['17:15', '18:00'], ['19:00', '19:45'], ['19:55', '20:40'], ['20:50', '21:35'],
     ['21:45', '22:20']]
  ];

  /* 图片导入课表时给用户挑的内置作息方案（节次 → 时间）；「图片识别」和「沿用当前课表」由界面另外列出 */
  const SECTION_PRESETS = [
    { id: 'p13', name: '默认 13 节', sections: DEFAULT_SECTIONS },
    { id: 'p12', name: '12 节 · 含晚自习', sections: LEGACY_SECTION_PRESETS[0].map((t, i) => ({ no: i + 1, start: t[0], end: t[1] })) },
    { id: 'p10', name: '10 节 · 白天为主', sections: [
      ['08:00', '08:45'], ['08:55', '09:40'], ['10:00', '10:45'], ['10:55', '11:40'],
      ['14:00', '14:45'], ['14:55', '15:40'], ['16:00', '16:45'], ['16:55', '17:40'],
      ['19:00', '19:45'], ['19:55', '20:40']
    ].map((t, i) => ({ no: i + 1, start: t[0], end: t[1] })) }
  ];

  function sectionsEqual(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      const x = a[i] || {};
      const y = b[i] || {};
      if (String(x.start) !== String(y.start) || String(x.end) !== String(y.end)) return false;
    }
    return true;
  }

  /** 这段节次是否等于某一版历史默认预设（等于说明用户没手动改过） */
  function matchesLegacySectionPreset(sections) {
    return LEGACY_SECTION_PRESETS.some(p =>
      sectionsEqual(sections, p.map((t, i) => ({ no: i + 1, start: t[0], end: t[1] })))
    );
  }

  /** 调整一天的总节数：增加时按最后一节的时长 + 10 分钟课间顺延，减少时截断 */
  function resizeSections(sections, count) {
    const list = (Array.isArray(sections) ? sections : []).map((s, i) => ({
      no: i + 1,
      start: (s && s.start) || '08:00',
      end: (s && s.end) || '08:45'
    }));
    const target = Math.max(1, Math.min(20, Number(count) || list.length || 1));
    if (!list.length) {
      const out = [];
      for (let i = 0; i < target; i++) {
        const start = 8 * 60 + i * 55;
        out.push({ no: i + 1, start: minToHM(start), end: minToHM(start + 45) });
      }
      return out;
    }
    if (target <= list.length) {
      return list.slice(0, target).map((s, i) => ({ ...s, no: i + 1 }));
    }
    const out = list.slice();
    const dayEnd = 23 * 60 + 55;
    while (out.length < target) {
      const last = out[out.length - 1];
      const dur = Math.max(30, hmToMin(last.end) - hmToMin(last.start) || 45);
      const lastEnd = hmToMin(last.end);
      /* 正常往后再排；当天排不下就停，宁可少几节也不产生重叠或倒序 */
      let start = lastEnd + 10;
      let end = start + dur;
      if (end > dayEnd) {
        start = lastEnd;
        end = Math.min(start + dur, dayEnd);
      }
      if (end <= start || start < lastEnd) break;
      out.push({ no: out.length + 1, start: minToHM(start), end: minToHM(end) });
    }
    return out;
  }

  /** 智能调整：按「每节课时长 + 课间时长」，把早上 / 下午 / 晚上三个板块排成节次表。
   *  opts = { duration: 每节分钟数, breakMin: 课间分钟数, blocks: [{ start:'HH:MM', end:'HH:MM' }, ...] }
   *  每个板块从 start 开始往后排，最后一节须在 end 前结束；排不下 0 节。
   *  大课间自动推断：板块结束时间比「N 节 + (N-1) 个普通课间」多出的时间，即第 2 节后的大课间。
   *  返回 { ok, sections:[{no,start,end}], counts:[各板块节数], total, bigBreaks:[{after,minutes}], error }（纯函数，可在 Node 里单测）。 */
  function smartSections(opts) {
    const o = opts || {};
    const duration = Math.round(Number(o.duration));
    const brk = Math.max(0, Math.round(Number(o.breakMin) || 0));
    const blocks = Array.isArray(o.blocks) ? o.blocks : [];
    const counts = blocks.map(() => 0);
    const bigBreaks = [];
    if (!Number.isFinite(duration) || duration < 1 || duration > 180) {
      return { ok: false, sections: [], counts, total: 0, bigBreaks, error: '每节时长需在 1–180 分钟之间' };
    }
    if (brk > 180) {
      return { ok: false, sections: [], counts, total: 0, bigBreaks, error: '课间时长需在 0–180 分钟之间' };
    }
    const sections = [];
    for (let b = 0; b < blocks.length; b++) {
      const blk = blocks[b] || {};
      const s = hmToMin(blk.start);
      const e = hmToMin(blk.end);
      if (s == null || e == null || e <= s) continue;
      const span = e - s;
      if (span < duration) continue;
      /* 最多能排下的节数（全部按普通课间算） */
      const n = Math.floor((span + brk) / (duration + brk));
      if (n < 1) continue;
      /* 板块结束时间比「N 节 + (N-1) 个普通课间」多出的时间 */
      const extra = span - (n * duration + (n - 1) * brk);
      /* 有多余时间且至少 3 节时，在第 2 节后插入大课间（大课间 = 普通课间 + 多余时间） */
      const hasBig = extra > 0 && n >= 3;
      let t = s;
      for (let i = 0; i < n; i++) {
        const no = sections.length + 1;
        sections.push({ no, start: minToHM(t), end: minToHM(t + duration) });
        const isBig = hasBig && i === 1;
        const gap = isBig ? brk + extra : brk;
        if (isBig) bigBreaks.push({ after: no, minutes: gap });
        t += duration + gap;
      }
      counts[b] = n;
    }
    const total = sections.length;
    if (total < 1) {
      return { ok: false, sections, counts, total, bigBreaks, error: '按当前设置排不出课节，请检查三个板块的起止时间和每节时长' };
    }
    if (total > 20) {
      return { ok: false, sections: sections.slice(0, 20), counts, total, bigBreaks, error: '一共排出 ' + total + ' 节，超过上限 20 节' };
    }
    return { ok: true, sections, counts, total, bigBreaks, error: '' };
  }

  const pad = n => String(n).padStart(2, '0');

  function ymd(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function parseYMD(s) {
    const m = String(s || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!m) return null;
    const y = +m[1], mo = +m[2], day = +m[3];
    const d = new Date(y, mo - 1, day);
    if (isNaN(d.getTime()) || d.getFullYear() !== y || d.getMonth() !== mo - 1 || d.getDate() !== day) return null;
    return d;
  }
  function dateOnly(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function addDays(d, n) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() + n);
    return x;
  }
  function mondayOf(d) {
    const x = dateOnly(d);
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
  }
  function daysBetween(a, b) {
    return Math.round((mondayOf(b) - mondayOf(a)) / 86400000);
  }
  function fmtMD(d) { return (d.getMonth() + 1) + '/' + d.getDate(); }
  function fmtCn(d) { return (d.getMonth() + 1) + '月' + d.getDate() + '日'; }
  function fmtMDLong(d) { return pad(d.getMonth() + 1) + '.' + pad(d.getDate()); }
  function weekdayOf(d) { return (d.getDay() + 6) % 7 + 1; } // 1=周一 … 7=周日

  /* 按「起始日」循环重排星期顺序：weekStart 作为第一列，之后的星期依次循环。
     weekStart 不在 [dayFrom, dayTo] 范围内时保持原顺序。 */
  function reorderDays(dayFrom, dayTo, weekStart) {
    const from = Math.max(1, Math.min(7, Number(dayFrom) || 1));
    const to = Math.max(from, Math.min(7, Number(dayTo) || 7));
    const days = [];
    for (let d = from; d <= to; d++) days.push(d);
    const start = Number(weekStart) || 1;
    const idx = days.indexOf(start);
    if (idx <= 0) return days;
    return days.slice(idx).concat(days.slice(0, idx));
  }

  /* ---------------- 学期与周 ---------------- */

  function clampWeek(sem, w) {
    const total = Math.max(1, Number(sem && sem.totalWeeks) || 18);
    return Math.min(total, Math.max(1, Math.round(w)));
  }

  function weekOf(sem, date) {
    const start = parseYMD(sem && sem.startDate) || mondayOf(date || new Date());
    const base = mondayOf(start);
    const cur = mondayOf(date || new Date());
    const diff = Math.round((Date.UTC(cur.getFullYear(), cur.getMonth(), cur.getDate()) - Date.UTC(base.getFullYear(), base.getMonth(), base.getDate())) / 86400000);
    return Math.floor(diff / 7) + 1;
  }

  function weekDates(sem, week) {
    const start = mondayOf(parseYMD(sem.startDate) || new Date());
    const monday = addDays(start, (clampWeek(sem, week) - 1) * 7);
    return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  }

  function semesterProgress(sem, date) {
    const total = Math.max(1, Number(sem.totalWeeks) || 18);
    const w = weekOf(sem, date);
    const dow = weekdayOf(date || new Date());
    const passed = (Math.min(Math.max(w, 0), total) - 1) * 7 + dow;
    return Math.max(0, Math.min(1, passed / (total * 7)));
  }

  /* ---------------- 周次表达式 ---------------- */

  function parseWeeks(input, max) {
    max = Math.max(1, Number(max) || 30);
    if (Array.isArray(input)) {
      return [...new Set(input.map(Number).filter(n => n >= 1 && n <= max))].sort((a, b) => a - b);
    }
    if (typeof input === 'number') return input >= 1 && input <= max ? [input] : [];

    let s = String(input == null ? '' : input).trim();
    s = s.replace(/odd/gi, '单').replace(/even/gi, '双');
    const rawSegs = s.split(/[,，、;；/]/).filter(Boolean);
    const earlierHasZhou = rawSegs.length > 1 && rawSegs.slice(0, -1).some(seg => /周/.test(seg));
    s = s.replace(/第/g, '').replace(/周/g, '').replace(/[（）()【】\[\]]/g, '').replace(/\s+/g, '');
    if (!s) return [];
    if (s === '全' || s === '全部' || s === '全学期' || s === '全周') return Array.from({ length: max }, (_, i) => i + 1);

    const tokens = s.split(/[,，、;；/]/).filter(Boolean);
    // 形如「1-16,单周」或「1-8,10-16(单)」：仅当整句只出现一次奇偶限定且位于末尾/独立片段，且前面片段未各自标「周」（避免把「1-8周,9-16周(单)」里的 1-8 周也染成单周）
    let globalParity = 0;
    const parityTokens = [];
    tokens.forEach((tok, idx) => {
      const p = tok.indexOf('单') >= 0 ? 1 : tok.indexOf('双') >= 0 ? 2 : 0;
      if (p) parityTokens.push({ idx, p, pure: !tok.replace(/[单双]/g, '') });
    });
    if (parityTokens.length === 1 && (parityTokens[0].pure || (!earlierHasZhou && tokens.length > 1 && parityTokens[0].idx === tokens.length - 1))) {
      globalParity = parityTokens[0].p;
    }

    const out = new Set();
    tokens.forEach(tok => {
      let parity = 0;
      if (tok.indexOf('单') >= 0) parity = 1;
      else if (tok.indexOf('双') >= 0) parity = 2;
      let part = tok.replace(/[单双全]/g, '');
      if (!part) {
        if (tokens.length === 1 && parity) {
          for (let n = 1; n <= max; n++) {
            if (parity === 1 && n % 2 === 0) continue;
            if (parity === 2 && n % 2 === 1) continue;
            out.add(n);
          }
        }
        return;
      }
      if (!parity) parity = globalParity;

      const range = part.match(/^(\d+)[-~—–至到](\d+)$/);
      if (range) {
        let a = +range[1], b = +range[2];
        if (a > b) { const t = a; a = b; b = t; }
        for (let n = Math.max(1, a); n <= Math.min(max, b); n++) {
          if (parity === 1 && n % 2 === 0) continue;
          if (parity === 2 && n % 2 === 1) continue;
          out.add(n);
        }
      } else if (/^\d+$/.test(part)) {
        const n = +part;
        if (n < 1 || n > max) return;
        if (parity === 1 && n % 2 === 0) return;
        if (parity === 2 && n % 2 === 1) return;
        out.add(n);
      } else if (!part && parity) {
        for (let n = 1; n <= max; n++) {
          if (parity === 1 && n % 2 === 0) continue;
          if (parity === 2 && n % 2 === 1) continue;
          out.add(n);
        }
      }
    });
    return [...out].sort((a, b) => a - b);
  }

  function weeksToRanges(weeks) {
    const arr = [...new Set(weeks)].sort((a, b) => a - b);
    const runs = [];
    arr.forEach(n => {
      const last = runs[runs.length - 1];
      if (last && n === last[1] + 1) last[1] = n;
      else runs.push([n, n]);
    });
    return runs;
  }

  function summarizeWeeks(weeksInput, max) {
    max = Math.max(1, Number(max) || 30);
    const weeks = parseWeeks(weeksInput, max);
    if (!weeks.length) return '未设置周次';
    if (weeks.length === max) return '全学期';

    const stepOk = step => weeks.every((n, i) => i === 0 || n - weeks[i - 1] === step);
    const odd = weeks.length > 2 && weeks.every(n => n % 2 === 1) && stepOk(2);
    const even = weeks.length > 2 && weeks.every(n => n % 2 === 0) && stepOk(2);
    if (odd) return weeks[0] + '–' + weeks[weeks.length - 1] + ' 周 · 单周';
    if (even) return weeks[0] + '–' + weeks[weeks.length - 1] + ' 周 · 双周';

    const runs = weeksToRanges(weeks);
    const text = runs.map(([a, b]) => {
      if (a === b) return String(a);
      return b - a >= 2 ? a + '–' + b : a + '、' + b;
    }).join('、');
    return text + ' 周';
  }

  /* ---------------- 节次 / 时间 ---------------- */

  function hmToMin(hm) {
    const m = String(hm || '').match(/^(\d{1,2}):(\d{2})$/);
    return m ? (+m[1]) * 60 + (+m[2]) : null;
  }
  function minToHM(min) {
    const x = ((Math.round(min) % 1440) + 1440) % 1440;
    return pad(Math.floor(x / 60)) + ':' + pad(x % 60);
  }
  function nowMinutes(d) { return d.getHours() * 60 + d.getMinutes(); }

  function sectionTime(sections, no) {
    const s = (sections || []).find(x => Number(x.no) === Number(no));
    return s ? { start: s.start, end: s.end, startMin: hmToMin(s.start), endMin: hmToMin(s.end) } : null;
  }

  function sessionSpan(sections, session) {
    const count = (sections || []).length;
    if (!count) return { start: '', end: '', startMin: null, endMin: null };
    // 越界节次夹回 [1, count]，避免 sectionTime 返回 null 导致今日/时钟状态误判
    const s = Math.min(count, Math.max(1, Number(session.start) || 1));
    const e = Math.min(count, Math.max(s, Number(session.end) || 1));
    const a = sectionTime(sections, s);
    const b = sectionTime(sections, e);
    if (!a || !b) return { start: '', end: '', startMin: null, endMin: null };
    return { start: a.start, end: b.end, startMin: a.startMin, endMin: b.endMin };
  }

  /* ---------------- 冲突 ---------------- */

  function sessionsOverlap(a, b) {
    if (Number(a.day) !== Number(b.day)) return false;
    if (Number(a.start) > Number(b.end) || Number(b.start) > Number(a.end)) return false;
    const wa = a.weeks || [], wb = b.weeks || [];
    return wa.some(w => wb.indexOf(w) >= 0);
  }

  function findConflicts(courses) {
    const ids = new Set();
    for (let i = 0; i < courses.length; i++) {
      for (let k = i + 1; k < courses.length; k++) {
        const A = courses[i], B = courses[k];
        if (A.id === B.id) continue;
        const hit = (A.sessions || []).some(sa => (B.sessions || []).some(sb => sessionsOverlap(sa, sb)));
        if (hit) { ids.add(A.id); ids.add(B.id); }
      }
    }
    return ids;
  }

  /* ---------------- 周视图布局 ---------------- */

  /**
   * 是否「明确单双周」：周次全部同一奇偶、且相邻间隔为 2（如 1,3,5… 或 2,4,6…）。
   * 只有这类课程在非本周时才保留并淡化（隔周的另一半），普通周次课程非本周直接隐藏。
   */
  function isOddEvenWeeks(weeks) {
    const arr = [...new Set((weeks || []).map(Number).filter(n => n >= 1))].sort((a, b) => a - b);
    if (arr.length < 2) return false;
    const parity = arr[0] % 2;
    return arr.every((n, i) => n % 2 === parity && (i === 0 || n - arr[i - 1] === 2));
  }

  /**
   * 把课程摊平成某一周的格子，并计算重叠车道。
   * @returns {Array<{courseId, sessionId, day, start, end, lane, lanes, dim, ...}>}
   */
  function weekBlocks(courses, week, opts) {
    opts = opts || {};
    const includeAll = opts.includeAll !== false;
    const raw = [];
    (courses || []).forEach(course => {
      (course.sessions || []).forEach(session => {
        const inWeek = (session.weeks || []).indexOf(week) >= 0;
        if (!inWeek) {
          if (!includeAll) return;
          /* 非本周只保留明确单双周的课程（淡化），其余隐藏 */
          if (!isOddEvenWeeks(session.weeks)) return;
        }
        raw.push({
          courseId: course.id,
          sessionId: session.id,
          course: course,
          session,
          day: Number(session.day),
          start: Number(session.start),
          end: Number(session.end),
          location: session.location || course.location || '',
          teacher: session.teacher || course.teacher || '',
          dim: !inWeek
        });
      });
    });

    const byDay = {};
    raw.forEach(b => { (byDay[b.day] = byDay[b.day] || []).push(b); });

    Object.keys(byDay).forEach(day => {
      layoutLanes(byDay[day]);
    });

    return raw;
  }

  function layoutLanes(items) {
    const sorted = items.slice().sort((a, b) => a.start - b.start || a.end - b.end);
    let lanes = [];
    let clusterEnd = -Infinity;

    const flush = () => {
      const count = lanes.length;
      lanes.forEach(list => list.forEach(it => { it.lane = list.index; it.lanes = count; }));
      lanes = [];
    };

    sorted.forEach(it => {
      if (it.start > clusterEnd) {
        flush();
        clusterEnd = it.end;
      } else {
        clusterEnd = Math.max(clusterEnd, it.end);
      }
      let lane = lanes.find(list => list[list.length - 1].end < it.start);
      if (!lane) { lane = []; lane.index = lanes.length; lanes.push(lane); }
      lane.push(it);
    });
    flush();

    items.forEach(it => {
      if (it.lane == null) { it.lane = 0; it.lanes = 1; }
    });
  }

  /* ---------------- 今日 / 现在 ---------------- */

  function todaySessions(courses, sections, week, date) {
    const day = weekdayOf(date);
    const list = [];
    (courses || []).forEach(course => {
      (course.sessions || []).forEach(session => {
        if (Number(session.day) !== day) return;
        if ((session.weeks || []).indexOf(week) < 0) return;
        if (Number(session.stoppedFrom) > 0 && week >= Number(session.stoppedFrom)) return;
        const span = sessionSpan(sections, session);
        list.push({
          course, session, start: span.start, end: span.end,
          startMin: span.startMin, endMin: span.endMin,
          location: session.location || course.location || '',
          teacher: session.teacher || course.teacher || ''
        });
      });
    });
    return list.sort((a, b) => (a.startMin || 0) - (b.startMin || 0));
  }

  function sessionsOnDate(courses, sections, week, date) {
    const day = weekdayOf(date);
    const list = [];
    (courses || []).forEach(course => {
      (course.sessions || []).forEach(session => {
        if (Number(session.day) !== day) return;
        if ((session.weeks || []).indexOf(week) < 0) return;
        if (Number(session.stoppedFrom) > 0 && week >= Number(session.stoppedFrom)) return;
        const span = sessionSpan(sections, session);
        list.push({
          course, session, day, start: span.start, end: span.end, startMin: span.startMin, endMin: span.endMin,
          location: session.location || course.location || '',
          teacher: session.teacher || course.teacher || ''
        });
      });
    });
    return list.sort((a, b) => (a.startMin || 0) - (b.startMin || 0));
  }

  /**
   * 把同一天、同一门课、时间相接的多个时段合并成一个「课段」。
   *
   * 一门连堂课如果被录成 1 节、2 节、3 节三条 session（导入或手动分段常见），
   * 提醒会连弹三次。合并后只保留整段的开始与结束：
   * 第一节开始时提醒一次，整段结束时才提醒下课。
   *
   * gapMinutes 是允许的最大间隔，默认 45 分钟（大于任何课间，小于上下午之间）。
   */
  function mergeAdjacentSessions(items, gapMinutes) {
    const gap = gapMinutes == null ? 45 : Math.max(0, Number(gapMinutes) || 0);
    const groups = new Map();
    (items || []).forEach(item => {
      if (!item || !item.course || item.startMin == null || item.endMin == null) return;
      const dateKey = item.dateStr || ('d' + item.day);
      const key = dateKey + '|' + item.course.id;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    });

    const out = [];
    groups.forEach(group => {
      const sorted = group.slice().sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
      let cur = null;
      sorted.forEach(item => {
        if (cur && item.startMin <= cur.endMin + gap) {
          /* 只延长结束时间；开始时间沿用第一节，提醒锚点不会变 */
          if (item.endMin > cur.endMin) {
            cur.endMin = item.endMin;
            cur.end = item.end;
            cur.lastSession = item.session;
          }
          cur.mergedCount += 1;
          return;
        }
        cur = Object.assign({}, item, { mergedCount: 1, lastSession: item.session });
        out.push(cur);
      });
    });

    return out.sort((a, b) => {
      const da = a.dateStr || '', db = b.dateStr || '';
      if (da && db && da !== db) return da < db ? -1 : 1;
      return (a.day - b.day) || (a.startMin - b.startMin);
    });
  }

  /**
   * 现在的状态：在上课 / 课间 / 今天结束 / 还没上课 / 休息日
   */
  function stateFromList(list, now, week, totalWeeks) {
    now = now || new Date();
    totalWeeks = Math.max(1, Number(totalWeeks) || 18);
    const inSemester = week >= 1 && week <= totalWeeks;
    const mins = nowMinutes(now);
    let current = null, next = null;

    for (const item of list) {
      if (item.startMin == null || item.endMin == null) continue;
      if (mins >= item.startMin && mins < item.endMin) current = item;
      if (mins < item.startMin && !next) next = item;
    }
    if (current) {
      return {
        kind: 'class', week, inSemester, current, next, list,
        progress: (mins - current.startMin) / Math.max(1, current.endMin - current.startMin),
        minutesLeft: current.endMin - mins
      };
    }
    if (next) {
      return { kind: 'before', week, inSemester, current: null, next, list, minutesToNext: next.startMin - mins };
    }
    if (list.length) {
      let maxEnd = -1;
      for (const item of list) {
        if (item.endMin != null && item.endMin > maxEnd) maxEnd = item.endMin;
      }
      if (maxEnd >= 0 && mins >= maxEnd) {
        return { kind: 'done', week, inSemester, list, minutesSince: mins - maxEnd };
      }
    }
    if (!list.length) {
      return { kind: now.getDay() === 0 || now.getDay() === 6 ? 'weekend' : 'empty', week, inSemester, list };
    }
    return { kind: 'before', week, inSemester, next: list[0], list };
  }

  function nowState(courses, sections, sem, now, overrides) {
    now = now || new Date();
    const week = weekOf(sem, now);
    /* 传了 overrides 就按「发生」计算（含单日调课/停课，调课后的时间与取消都生效） */
    const list = (overrides && overrides.length)
      ? dayOccurrences(sem, courses, now, overrides).list
      : sessionsOnDate(courses, sections, week, now);
    return stateFromList(list, now, week, Number(sem.totalWeeks) || 18);
  }

  /* ---------------- 临时单次调整（overrides） ---------------- */

  function dateOfWeek(sem, week, day) {
    const start = mondayOf(parseYMD(sem.startDate) || new Date());
    const w = Math.max(1, Math.min(Number(sem.totalWeeks) || 18, Number(week) || 1));
    return addDays(start, (w - 1) * 7 + (Number(day) - 1));
  }

  /** 把钟表时间映射成「节次坐标」：0 = 第 1 节开始，n = 最后一节结束 */
  function timeToPos(sections, minutes) {
    const n = (sections || []).length;
    if (!n) return 0;
    const first = hmToMin(sections[0].start);
    const last = hmToMin(sections[n - 1].end);
    if (minutes <= first) return 0;
    if (minutes >= last) return n;
    for (let i = 0; i < n; i++) {
      const s = hmToMin(sections[i].start);
      const e = hmToMin(sections[i].end);
      if (minutes >= s && minutes <= e) return i + (minutes - s) / Math.max(1, e - s);
      const next = i + 1 < n ? hmToMin(sections[i + 1].start) : e;
      if (minutes > e && minutes < next) return i + 1;
    }
    return n;
  }

  function findOverride(overrides, sessionId, dateStr) {
    return (overrides || []).find(o => o && o.sessionId === sessionId && o.date === dateStr) || null;
  }

  /**
   * 某一周的所有「发生」——已套用临时调整。
   * 返回 { list, cancelled, week, dates }
   */
  function weekOccurrences(sem, courses, week, overrides, opts) {
    opts = opts || {};
    const includeAll = opts.includeAll !== false;
    const dates = weekDates(sem, week);
    const list = [];
    const cancelled = [];

    (courses || []).forEach(course => {
      (course.sessions || []).forEach(session => {
        const weeks = session.weeks || [];
        const date = dates[Number(session.day) - 1];
        if (!date) return;
        const dateStr = ymd(date);
        const ov = findOverride(overrides, session.id, dateStr);
        const inWeek = weeks.indexOf(week) >= 0;
        const isCancel = ov && ov.kind === 'cancel';
        const isMove = ov && ov.kind === 'move';
        const stoppedFrom = Number(session.stoppedFrom) || 0;
        const isStopped = stoppedFrom > 0 && week >= stoppedFrom && inWeek && !isMove;
        /* 调课（move/cancel）显式指定了这一天：按「本周」处理，不淡化，也不因「无未来周」隐藏 */
        if (!inWeek && !isMove && !isCancel) {
          if (!includeAll) return;
          /* 非本周：只有明确单双周的课程才淡化显示（隔周的另一半），普通周次课程直接隐藏；
             单双周也仅当「紧邻下周」还会上且未被停课时才淡化，避免翻到课程结束后或停课前仍残留半透明块。 */
          if (!isOddEvenWeeks(weeks)) return;
          if (weeks.indexOf(week + 1) < 0) return;
          if (stoppedFrom > 0 && week + 1 >= stoppedFrom) return;
        }
        const span = sessionSpan(sem.sections, session);
        const base = {
          course, session, week, date, dateStr, day: Number(session.day),
          start: span.start, end: span.end, startMin: span.startMin, endMin: span.endMin,
          location: session.location || course.location || '',
          teacher: session.teacher || course.teacher || '',
          moved: false, override: null, dim: (!inWeek && !isMove) || isStopped, stopped: isStopped
        };
        if (isCancel) {
          cancelled.push(Object.assign({}, base, { override: ov || null, posStart: Number(session.start) - 1, posEnd: Number(session.end) }));
          return;
        }
        if (isStopped && !includeAll) return;
        if (isMove) {
          const sMin = hmToMin(ov.start);
          const eMin = hmToMin(ov.end);
          if (sMin != null && eMin != null && eMin > sMin) {
            base.startMin = sMin;
            base.endMin = eMin;
            base.start = ov.start;
            base.end = ov.end;
            if (ov.location) base.location = ov.location;
            base.moved = true;
            base.override = ov;
          }
        }
        base.posStart = base.moved
          ? timeToPos(sem.sections, base.startMin)
          : Number(session.start) - 1;
        base.posEnd = base.moved
          ? timeToPos(sem.sections, base.endMin)
          : Number(session.end);
        if (!(base.posEnd > base.posStart)) base.posEnd = base.posStart + 1;
        list.push(base);
      });
    });

    list.sort((a, b) => a.day - b.day || a.startMin - b.startMin);
    cancelled.sort((a, b) => a.day - b.day || a.startMin - b.startMin);
    return { list, cancelled, week, dates };
  }

  /** 按「节次坐标」排车道，支持浮动时间 */
  function layoutOccurrences(blocks) {
    const byDay = {};
    blocks.forEach(b => { (byDay[b.day] = byDay[b.day] || []).push(b); });
    Object.keys(byDay).forEach(day => {
      const items = byDay[day].slice().sort((a, b) => a.posStart - b.posStart || a.posEnd - b.posEnd);
      let lanes = [];
      let clusterEnd = -Infinity;
      const flush = () => {
        const count = lanes.length;
        lanes.forEach(list => list.forEach(it => { it.lane = list.index; it.lanes = count; }));
        lanes = [];
      };
      items.forEach(it => {
        if (it.posStart >= clusterEnd) { flush(); clusterEnd = it.posEnd; }
        else clusterEnd = Math.max(clusterEnd, it.posEnd);
        let lane = lanes.find(l => l[l.length - 1].posEnd <= it.posStart);
        if (!lane) { lane = []; lane.index = lanes.length; lanes.push(lane); }
        lane.push(it);
      });
      flush();
      items.forEach(it => { if (it.lane == null) { it.lane = 0; it.lanes = 1; } });
    });
    return blocks;
  }

  function occurrenceConflicts(blocks) {
    const ids = new Set();
    for (let i = 0; i < blocks.length; i++) {
      for (let k = i + 1; k < blocks.length; k++) {
        const a = blocks[i], b = blocks[k];
        if (a.dim || b.dim || a.day !== b.day) continue;
        if (a.posStart < b.posEnd && b.posStart < a.posEnd) {
          ids.add(a.course.id);
          ids.add(b.course.id);
        }
      }
    }
    return ids;
  }

  function occurrencesBetween(sem, courses, fromDate, toDate, overrides) {
    const total = Math.max(1, Number(sem.totalWeeks) || 18);
    const fromDay = dateOnly(fromDate);
    const toDay = dateOnly(toDate);
    const startWeek = Math.max(1, weekOf(sem, fromDay));
    const endWeek = Math.min(total, Math.max(1, weekOf(sem, toDay)));
    const out = [];
    for (let w = startWeek; w <= endWeek; w++) {
      const occ = weekOccurrences(sem, courses, w, overrides, { includeAll: false });
      occ.list.forEach(item => {
        if (item.date < fromDay || item.date > toDay) return;
        out.push(item);
      });
    }
    out.sort((a, b) => a.date - b.date || a.startMin - b.startMin);
    return out;
  }

  function dayOccurrences(sem, courses, date, overrides) {
    const week = weekOf(sem, date);
    if (week < 1 || week > (Number(sem.totalWeeks) || 18)) return { list: [], cancelled: [] };
    const occ = weekOccurrences(sem, courses, week, overrides, { includeAll: false });
    const key = ymd(date);
    return {
      list: occ.list.filter(x => x.dateStr === key),
      cancelled: occ.cancelled.filter(x => x.dateStr === key)
    };
  }

  /* ---------------- CSV ---------------- */

  const CSV_HEADER = ['课程', '教师', '教室', '星期', '开始节次', '结束节次', '周次', '备注'];

  function csvCell(v) {
    const s = v == null ? '' : String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  /* 课程表导出用的统一二维行（表头 + 每个时间段一行），CSV 与 XLS 共用 */
  function coursesToRows(courses) {
    const rows = [CSV_HEADER.slice()];
    (courses || []).forEach(course => {
      (course.sessions || []).forEach(s => {
        rows.push([
          course.name, s.teacher || course.teacher || '', s.location || course.location || '',
          WEEKDAYS[Number(s.day) - 1] || '', s.start, s.end,
          (s.weeks || []).join(','), course.note || ''
        ]);
      });
    });
    return rows;
  }

  function coursesToCSV(courses) {
    return '\ufeff' + coursesToRows(courses).map(row => row.map(csvCell).join(',')).join('\r\n');
  }

  /* ---------------- XLS（Excel 2003 XML / SpreadsheetML，纯文本，Excel/WPS 直接打开） ---------------- */

  function xmlEscape(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function coursesToXLS(courses) {
    const rowXml = coursesToRows(courses).map(row =>
      '<Row>' + row.map(cell => '<Cell><Data ss:Type="String">' + xmlEscape(cell) + '</Data></Cell>').join('') + '</Row>'
    ).join('');
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" ' +
      'xmlns:o="urn:schemas-microsoft-com:office:office" ' +
      'xmlns:x="urn:schemas-microsoft-com:office:excel" ' +
      'xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      '<Worksheet ss:Name="课表"><Table>' + rowXml + '</Table></Worksheet></Workbook>';
  }

  function parseCSVText(text) {
    const src = String(text || '').replace(/^\ufeff/, '');
    const rows = [];
    let row = [], cell = '', quoted = false;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (quoted) {
        if (ch === '"') {
          if (src[i + 1] === '"') { cell += '"'; i++; }
          else quoted = false;
        } else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (ch === '\r') { /* skip */ }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(c => String(c).trim() !== ''));
  }

  const DAY_ALIASES = {
    '周一': 1, '星期一': 1, '礼拜一': 1, '一': 1, '1': 1, 'mon': 1, 'monday': 1,
    '周二': 2, '星期二': 2, '礼拜二': 2, '二': 2, '2': 2, 'tue': 2, 'tuesday': 2,
    '周三': 3, '星期三': 3, '礼拜三': 3, '三': 3, '3': 3, 'wed': 3, 'wednesday': 3,
    '周四': 4, '星期四': 4, '礼拜四': 4, '四': 4, '4': 4, 'thu': 4, 'thursday': 4,
    '周五': 5, '星期五': 5, '礼拜五': 5, '五': 5, '5': 5, 'fri': 5, 'friday': 5,
    '周六': 6, '星期六': 6, '礼拜六': 6, '六': 6, '6': 6, 'sat': 6, 'saturday': 6,
    '周日': 7, '周天': 7, '星期日': 7, '星期天': 7, '礼拜日': 7, '日': 7, '天': 7, '7': 7, 'sun': 7, 'sunday': 7
  };

  function parseWeekday(v) {
    const key = String(v == null ? '' : v).trim().toLowerCase();
    return DAY_ALIASES[key] || null;
  }

  function csvToCourses(text, maxWeeks) {
    const rows = parseCSVText(text);
    if (!rows.length) return { courses: [], warnings: ['文件是空的。'] };
    const header = rows[0].map(h => String(h).trim());
    const find = names => {
      for (const n of names) {
        const i = header.findIndex(h => h === n);
        if (i >= 0) return i;
      }
      for (const n of names) {
        const i = header.findIndex(h => h.indexOf(n) >= 0);
        if (i >= 0) return i;
      }
      return -1;
    };
    const idx = {
      name: find(['课程', '课程名', '名称']),
      teacher: find(['教师', '老师']),
      location: find(['教室', '地点', '上课地点']),
      day: find(['星期', '周几']),
      start: find(['开始节次', '起始节', '开始节']),
      end: find(['结束节次', '结束节']),
      weeks: find(['周次', '上课周']),
      note: find(['备注', '说明'])
    };
    if (idx.name < 0 || idx.day < 0 || idx.start < 0) {
      return { courses: [], warnings: ['缺少必要表头：课程 / 星期 / 开始节次。'] };
    }
    const warnings = [];
    const map = new Map();
    const palette = shuffledPalette();

    rows.slice(1).forEach((r, n) => {
      const name = String(r[idx.name] || '').trim();
      if (!name) return;
      const day = parseWeekday(r[idx.day]);
      const start = parseInt(r[idx.start], 10);
      let end = idx.end >= 0 ? parseInt(r[idx.end], 10) : NaN;
      if (!day) { warnings.push('第 ' + (n + 2) + ' 行：星期看不懂，已跳过。'); return; }
      if (!(start > 0)) { warnings.push('第 ' + (n + 2) + ' 行：开始节次不是数字，已跳过。'); return; }
      if (!(end >= start)) end = start;
      const weeks = idx.weeks >= 0 ? parseWeeks(r[idx.weeks], maxWeeks || 30) : parseWeeks('1-' + (maxWeeks || 18), maxWeeks || 18);
      if (!weeks.length) { warnings.push('第 ' + (n + 2) + ' 行：周次为空，已跳过。'); return; }

      const teacher = idx.teacher >= 0 ? String(r[idx.teacher] || '').trim() : '';
      const location = idx.location >= 0 ? String(r[idx.location] || '').trim() : '';
      const note = idx.note >= 0 ? String(r[idx.note] || '').trim() : '';
      const key = name + '|' + teacher + '|' + note;
      let course = map.get(key);
      if (!course) {
        course = {
          name, teacher, note, location,
          color: palette[map.size % palette.length],
          sessions: []
        };
        map.set(key, course);
      }
      course.sessions.push({ weeks, day, start, end, location, teacher });
    });

    return { courses: [...map.values()], warnings };
  }

  /* ---------------- 分享码 ---------------- */

  function b64urlEncode(bytes) {
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64urlDecode(str) {
    const s = String(str).replace(/-/g, '+').replace(/_/g, '/');
    const pad2 = s + '==='.slice((s.length + 3) % 4);
    const bin = atob(pad2);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function encodeShare(schedule) {
    const payload = {
      v: 1,
      n: schedule.name,
      s: schedule.startDate,
      w: schedule.totalWeeks,
      /* v1.45：分享码升级为「完整克隆」——节次时间 + 课表外观也一并带过去，接收方无需再配置 */
      st: (schedule.sections || []).map(x => [x.start, x.end]),
      stl: schedule.style || null,
      c: (schedule.courses || []).map(c => [
        c.name, c.teacher || '', c.color || '', c.note || '',
        (c.sessions || []).map(s => [weeksToRanges(s.weeks || []).map(r => r[0] === r[1] ? String(r[0]) : r[0] + '-' + r[1]).join(','), s.day, s.start, s.end, s.location || c.location || '', s.teacher || ''])
      ])
    };
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    return 'SAKURA1-' + b64urlEncode(bytes);
  }

  function decodeShare(code, maxWeeks) {
    const rawSrc = String(code || '').trim();
    if (!rawSrc) throw new Error('分享码是空的');
    let raw = rawSrc.replace(/\s+/g, '');
    const idx = raw.indexOf('SAKURA1-');
    if (idx >= 0) {
      const tail = raw.slice(idx + 8);
      const m = tail.match(/^[A-Za-z0-9_-]+/);
      raw = m ? m[0] : tail;
    }
    let data;
    try {
      const text = new TextDecoder().decode(b64urlDecode(raw));
      data = JSON.parse(text);
    } catch (e) {
      /* atob / JSON.parse 的原始英文异常不直接暴露给用户 */
      throw new Error('分享码格式不对，可能复制不完整');
    }
    if (!data || !Array.isArray(data.c)) throw new Error('分享码内容不完整');
    const total = Math.max(1, Number(data.w) || 18);
    const isHM = v => typeof v === 'string' && /^\d{1,2}:\d{2}$/.test(v);
    const parsedSecs = Array.isArray(data.st)
      ? data.st.map(x => ({ start: isHM(x && x[0]) ? x[0] : '', end: isHM(x && x[1]) ? x[1] : '' }))
          .filter(x => x.start && x.end)
          .map((x, i) => ({ no: i + 1, start: x.start, end: x.end }))
      : [];
    const sections = parsedSecs.length ? parsedSecs : null;
    const style = (data.stl && typeof data.stl === 'object' && !Array.isArray(data.stl)) ? data.stl : null;
    const courses = data.c.map((c, i) => ({
      id: 'share-' + i + '-' + Math.random().toString(36).slice(2, 7),
      name: c[0] || '未命名课程',
      teacher: c[1] || '',
      color: c[2] || PALETTE[i % PALETTE.length],
      note: c[3] || '',
      sessions: (c[4] || []).map((s, k) => ({
        id: 'share-s-' + i + '-' + k,
        weeks: parseWeeks(s[0], Math.max(total, maxWeeks || total)),
        day: Math.min(7, Math.max(1, Number(s[1]) || 1)),
        start: Math.max(1, Number(s[2]) || 1),
        end: Math.max(Number(s[2]) || 1, Number(s[3]) || 1),
        location: s[4] || '',
        teacher: s[5] || ''
      }))
    }));
    return { name: data.n || '导入的课表', startDate: data.s || ymd(mondayOf(new Date())), totalWeeks: total, sections, style, courses };
  }

  /* ---------------- ICS ---------------- */

  function icsEscape(s) {
    return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }
  function icsTime(dateStr, hm) {
    return dateStr.replace(/-/g, '') + 'T' + String(hm || '00:00').replace(':', '') + '00';
  }
  function toICS(sem, courses, now, overrides) {
    const stamp = (now || new Date()).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const lines = [
      'BEGIN:VCALENDAR', 'VERSION:2.0',
      'PRODID:-//Sakura Schedule//ZH-CN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'X-WR-CALNAME:' + icsEscape(sem.name || '樱花课程表')
    ];
    (courses || []).forEach(course => {
      (course.sessions || []).forEach((s, si) => {
        const span = sessionSpan(sem.sections || DEFAULT_SECTIONS, s);
        const stoppedFrom = Number(s.stoppedFrom) > 0 ? Number(s.stoppedFrom) : 0;
        (s.weeks || []).forEach(w => {
          const d = addDays(mondayOf(parseYMD(sem.startDate) || new Date()), (w - 1) * 7 + (Number(s.day) - 1));
          const dateStr = ymd(d);
          /* 单日调课 / 停课：停课不导出，调课用调整后的时间与地点 */
          const ov = findOverride(overrides, s.id, dateStr);
          if (ov && ov.kind === 'cancel') return;
          if (stoppedFrom && w >= stoppedFrom && !(ov && ov.kind === 'move')) return;
          let startHm = span.start || '08:00';
          let endHm = span.end || '08:45';
          let loc = s.location || course.location || '';
          if (ov && ov.kind === 'move' &&
              hmToMin(ov.start) != null && hmToMin(ov.end) != null && hmToMin(ov.end) > hmToMin(ov.start)) {
            startHm = ov.start;
            endHm = ov.end;
            if (ov.location) loc = ov.location;
          }
          lines.push(
            'BEGIN:VEVENT',
            'UID:sakura-' + w + '-' + String(course.id).replace(/[^a-zA-Z0-9]/g, '') + '-' + si + '@local',
            'DTSTAMP:' + stamp,
            'DTSTART:' + icsTime(dateStr, startHm),
            'DTEND:' + icsTime(dateStr, endHm),
            'SUMMARY:' + icsEscape(course.name),
            'LOCATION:' + icsEscape(loc),
            'DESCRIPTION:' + icsEscape([s.teacher || course.teacher, course.note].filter(Boolean).join(' · ')),
            'END:VEVENT'
          );
        });
      });
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }

  const API = {
    WEEKDAYS, WEEKDAYS_SHORT, PALETTE, shuffledPalette, DEFAULT_SECTIONS, SECTIONS_REV, SECTION_PRESETS,
    sectionsEqual, matchesLegacySectionPreset, resizeSections, smartSections, CSV_HEADER,
    pad, ymd, parseYMD, dateOnly, addDays, mondayOf, daysBetween,
    fmtMD, fmtCn, fmtMDLong, weekdayOf,
    clampWeek, weekOf, weekDates, semesterProgress, reorderDays,
    parseWeeks, weeksToRanges, summarizeWeeks, isOddEvenWeeks,
    hmToMin, minToHM, nowMinutes, sectionTime, sessionSpan,
    sessionsOverlap, findConflicts, weekBlocks, layoutLanes,
    todaySessions, sessionsOnDate, mergeAdjacentSessions, nowState, stateFromList,
    dateOfWeek, timeToPos, findOverride, weekOccurrences, layoutOccurrences,
    occurrenceConflicts, occurrencesBetween, dayOccurrences,
    coursesToCSV, coursesToXLS, parseCSVText, csvToCourses, parseWeekday,
    encodeShare, decodeShare, toICS
  };

  global.SakuraDomain = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
