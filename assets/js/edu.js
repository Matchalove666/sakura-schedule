/* ============================================================================
 * edu.js — 教务系统直连导入（先支持 强智 jsxsd / 新正方 jwglxt）
 *
 * 思路：账号密码只在 App 内嵌的学校官方登录页里输入（验证码 / 统一身份认证
 * 都由学校页面自己处理），登录成功后由原生桥带着 Cookie 去读课表接口；
 * 这里只做 URL 规范化、页面/JSON 解析与流程编排，不接触账号密码。
 *
 * 暴露：global.SakuraEdu（Node 下 module.exports，便于跑单测）
 * ==========================================================================*/
(function (global) {
  'use strict';

  const PROTOCOLS = {
    qz: { id: 'qz', name: '强智教务（jsxsd）' },
    zf_new: { id: 'zf_new', name: '新正方教务（jwglxt）' }
  };

  const pad2 = n => String(n).padStart(2, '0');

  function eduErr(code, message) {
    const e = new Error(message || code);
    e.code = code || 'ERROR';
    return e;
  }

  /* ------------------------------ 文本 / HTML 工具 ------------------------------ */

  const ENT = {
    nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ', amp: '&', lt: '<', gt: '>',
    quot: '"', apos: "'", middot: '·', mdash: '—', ndash: '–', hellip: '…',
    ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', times: '×'
  };
  function decodeEntities(s) {
    return String(s == null ? '' : s).replace(/&(#[xX]?[0-9a-fA-F]+|[a-zA-Z]+);/g, (m, code) => {
      const k = code.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(ENT, k)) return ENT[k];
      if (k.charAt(0) === '#') {
        const n = k.charAt(1) === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
        if (isFinite(n) && n > 0 && n < 0x10000) return String.fromCharCode(n);
      }
      return ' ';
    });
  }
  function stripTags(html) {
    let s = String(html == null ? '' : html);
    s = s.replace(/<!--[\s\S]*?-->/g, '');
    s = s.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
    s = s.replace(/<br\s*\/?>/gi, '\n');
    s = s.replace(/<\/(p|div|tr|li|h[1-6]|table)>/gi, '\n');
    s = s.replace(/<[^>]+>/g, '');
    return decodeEntities(s);
  }
  function cleanText(s) {
    return String(s == null ? '' : s).replace(/[\u00a0\u3000]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function htmlText(html) {
    return cleanText(stripTags(html));
  }

  /** 页面是不是登录页 / 会话已失效（而不是正常的课表内容） */
  function looksLikeLogin(html, url) {
    const s = String(html == null ? '' : html);
    const u = String(url || '');
    const head = s.slice(0, 6000);
    const hasKb = /kbtable|kbcontent|"kbList"|'kbList'/i.test(head);
    if (hasKb) return false;
    if (/login_slogin|\/cas\/login|\/authserver\/login|login\.jsp/i.test(u)) return true;
    if (/<input[^>]+type\s*=\s*["']?\s*password/i.test(head)) return true;
    if (/统一身份认证|统一认证|请先登录|重新登录|用户登录|身份认证|login_slogin|name\s*=\s*["']?password/i.test(head)) return true;
    return false;
  }

  /* ------------------------------ URL 识别 / 规范化 ------------------------------ */

  function ensureScheme(input) {
    let s = String(input == null ? '' : input).trim();
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) s = 'http://' + s.replace(/^\/+/, '');
    return s;
  }
  function detectProtocol(input) {
    const s = String(input || '').toLowerCase();
    if (/jsxsd|qiangzhi|强智/.test(s)) return 'qz';
    if (/jwglxt|xtgl\/login|xskbcx|zhengfang|正方/.test(s)) return 'zf_new';
    return '';
  }
  /**
   * 把用户输入的教务地址整理成 { protocol, base, loginUrl }：
   * - 强智：base 到 xxx_jsxsd，登录页 base + '/'
   * - 新正方：base 到 jwglxt（或根），登录页 base + '/xtgl/login_slogin.html'
   */
  function normalizeEduUrl(protocol, input) {
    const raw = ensureScheme(input);
    if (!raw) return null;
    let u;
    try { u = new URL(raw); } catch (e) { return null; }
    if (!/^https?:$/.test(u.protocol)) return null;
    const path = u.pathname || '/';
    if (protocol === 'qz') {
      const m = path.match(/^(.*?jsxsd)(?:\/.*)?$/i);
      const basePath = m ? m[1] : ((path === '/' || !path) ? '/jsxsd' : path.replace(/\/+$/, ''));
      const base = u.origin + basePath;
      return { protocol: 'qz', origin: u.origin, base: base, loginUrl: base + '/' };
    }
    if (protocol === 'zf_new') {
      let basePath = '';
      const m = path.match(/^(.*?\/jwglxt)(?:\/.*)?$/i);
      if (m) basePath = m[1];
      else {
        const idx = path.search(/\/xtgl\//i);
        if (idx >= 0) basePath = path.slice(0, idx);
        else basePath = path === '/' ? '' : path.replace(/\/+$/, '');
      }
      const base = u.origin + basePath;
      return { protocol: 'zf_new', origin: u.origin, base: base, loginUrl: base + '/xtgl/login_slogin.html' };
    }
    return null;
  }

  /* ------------------------------ 周次 / 节次 / 时间解析 ------------------------------ */

  /**
   * 周次文本 → 升序周次数组。兼容：
   * "1-16周" "第1-16周(单)" "2-16周(双)" "1-8周,10-16周" "5-15,17(周)" "1-16(周) 1-2节"(节次部分需先去掉)
   */
  function parseWeeksText(raw, maxWeeks) {
    let s = String(raw == null ? '' : raw)
      .replace(/（/g, '(').replace(/）/g, ')')
      .replace(/[－–—~～]/g, '-')
      .replace(/第/g, '')
      .replace(/周次/g, '')
      .replace(/\(周\)/g, ' ')
      .replace(/（周）/g, ' ')
      .trim();
    if (!s) return [];
    const limit = Math.max(1, Math.min(60, Number(maxWeeks) || 30));
    const segs = s.split(/[,，、;；]/);
    const set = new Set();
    segs.forEach(seg => {
      seg = seg.trim();
      if (!seg) return;
      const odd = /单/.test(seg);
      const even = /双/.test(seg);
      const nums = seg.match(/\d+/g) || [];
      if (!nums.length) return;
      let a = parseInt(nums[0], 10);
      let b = nums.length > 1 ? parseInt(nums[1], 10) : a;
      if (!(a >= 1)) return;
      if (b < a) { const t = a; a = b; b = t; }
      const hi = Math.min(limit, b);
      for (let w = a; w <= hi; w++) {
        if (odd && w % 2 === 0) continue;
        if (even && w % 2 === 1) continue;
        set.add(w);
      }
    });
    return [...set].sort((x, y) => x - y);
  }

  /**
   * 节次文本 → [{start,end}, ...]。兼容 "1-2节" "1-2" "3节" "0102" "3-4,6-7"。
   * 会先剔除 "08:30-10:00" 这类时间范围，避免把 30-10 当节次。
   */
  function parseSectionSpec(raw) {
    let s = String(raw == null ? '' : raw)
      .replace(/[（）()]/g, ' ')
      .replace(/[－–—~～]/g, '-')
      .replace(/\d{1,2}\s*:\s*\d{2}\s*-\s*\d{1,2}\s*:\s*\d{2}/g, ' ')
      .replace(/节/g, ' ')
      .trim();
    if (!s) return [];
    const out = [];
    s.split(/[,，、;；/]/).forEach(part => {
      part = part.trim();
      if (!part) return;
      let a = 0, b = 0;
      const m = part.match(/(\d+)\s*-\s*(\d+)/);
      if (m) {
        a = parseInt(m[1], 10);
        b = parseInt(m[2], 10);
      } else {
        const digits = part.replace(/\D+/g, '');
        if (!digits) return;
        if (digits.length >= 3 && digits.length % 2 === 0) {
          const pairs = digits.match(/\d{2}/g).map(Number);
          a = pairs[0];
          b = pairs[pairs.length - 1];
        } else if (digits.length === 2) {
          const n1 = Number(digits[0]), n2 = Number(digits[1]);
          if (n1 >= 1 && n2 >= n1 && n2 <= 7) { a = n1; b = n2; }
          else { a = Number(digits); b = a; }
        } else {
          a = Number(digits);
          b = a;
        }
      }
      if (!(a >= 1)) return;
      if (b < a) { const t = a; a = b; b = t; }
      if (b > 30) b = 30;
      out.push({ start: a, end: b });
    });
    return out;
  }

  /** 强智的 "周次(节次)" 文本：解析出周次和其中的节次（没有则 start/end 为 null） */
  function parseQzTimeText(raw) {
    let s = String(raw == null ? '' : raw)
      .replace(/（/g, '(').replace(/）/g, ')')
      .replace(/[－–—~～]/g, '-')
      .trim();
    let secRaw = '';
    let m = s.match(/[\[(]([^\]\)]*节[^\]\)]*)[\])]/);
    if (m) { secRaw = m[1]; s = s.replace(m[0], ' '); }
    if (!secRaw) {
      m = s.match(/(?:^|\s)(\d+\s*(?:-\s*\d+)?\s*节)(?=\s|$)/);
      if (m) { secRaw = m[1]; s = s.replace(m[1], ' '); }
    }
    const sec = secRaw ? (parseSectionSpec(secRaw)[0] || null) : null;
    return {
      weeks: parseWeeksText(s, 30),
      start: sec ? sec.start : null,
      end: sec ? sec.end : null
    };
  }

  function normTime(raw) {
    const m = String(raw == null ? '' : raw).trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (!m) return '';
    const h = Number(m[1]), mi = Number(m[2]);
    if (h > 23 || mi > 59) return '';
    return pad2(h) + ':' + m[2];
  }

  /* ------------------------------ 强智课表 HTML 解析 ------------------------------ */

  function removeHiddenBlocks(html) {
    let h = String(html || '').replace(/<!--[\s\S]*?-->/g, '');
    /* 隐藏的重复层（悬停提示层）：<div style="display:none">…</div> */
    for (let i = 0; i < 3; i++) {
      const next = h.replace(/<(div|span|font|p)\b[^>]*style\s*=\s*["'][^"']*display\s*:\s*none[^"']*["'][^>]*>[\s\S]*?<\/\1>/gi, '');
      if (next === h) break;
      h = next;
    }
    return h;
  }

  function qzCellBlocks(cellHtml) {
    const h = removeHiddenBlocks(cellHtml);
    const blocks = [];
    const divRe = /<div\b[^>]*class\s*=\s*["'][^"']*kbcontent[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi;
    let m;
    while ((m = divRe.exec(h))) blocks.push(m[1]);
    if (!blocks.length && htmlText(h)) {
      /* 老版强智不带 kbcontent class：先把同格里的多个 div 拆开（同格多门课），再兜底整格 */
      const divs = h.match(/<div\b[^>]*>[\s\S]*?<\/div>/gi) || [];
      if (divs.length > 1) {
        divs.forEach(d => {
          const inner = d.replace(/^<div\b[^>]*>/i, '').replace(/<\/div>$/i, '');
          if (htmlText(inner)) blocks.push(inner);
        });
      } else {
        blocks.push(h);
      }
    }
    const out = [];
    blocks.forEach(b => {
      String(b).split(/-{5,}/).forEach(part => {
        if (htmlText(part)) out.push(part);
      });
    });
    return out;
  }

  function qzBlockCourse(blockHtml, rowSec) {
    const titled = {};
    const tagRe = /<(font|span|div|td|a|p)\b[^>]*\btitle\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/\1>/gi;
    let m;
    while ((m = tagRe.exec(blockHtml))) {
      const key = cleanText(decodeEntities(m[2]));
      const val = htmlText(m[3]);
      if (key && val && !Object.prototype.hasOwnProperty.call(titled, key)) titled[key] = val;
    }
    const timeTitle = titled['周次(节次)'] || titled['周次（节次）'] || titled['周次'] || titled['上课周次'] || titled['时间'] || '';
    const teacherTitle = titled['老师'] || titled['教师'] || titled['任课教师'] || '';
    const roomTitle = titled['教室'] || titled['上课地点'] || titled['地点'] || '';

    const rawLines = stripTags(blockHtml).split(/\n+/).map(cleanText).filter(ln => {
      if (!ln) return false;
      if (/^-+$/.test(ln)) return false;
      if (/^(nbsp;?|&nbsp;?|P|O)$/i.test(ln)) return false;
      return true;
    });
    let name = titled['课程'] || titled['课程名'] || '';
    const restLines = [];
    rawLines.forEach((ln, idx) => {
      if (!name && idx === 0) { name = ln; return; }
      if (ln === name) return;
      restLines.push(ln);
    });
    if (!name) return null;

    let teacher = teacherTitle;
    let room = roomTitle;
    let timeText = timeTitle;
    const looksTime = ln => /\d/.test(ln) && /(周|节)/.test(ln) && !/[楼室馆场]/.test(ln);
    restLines.forEach(ln => {
      if (teacherTitle && ln === teacherTitle) return;
      if (roomTitle && ln === roomTitle) return;
      if (timeTitle && ln === timeTitle) return;
      if (looksTime(ln)) {
        if (!timeText) timeText = ln;
        return;
      }
      if (!teacher) { teacher = ln; return; }
      if (!room) { room = ln; }
    });

    const t = parseQzTimeText(timeText);
    let start = t.start, end = t.end;
    if (start == null && rowSec) { start = rowSec.start; end = rowSec.end; }
    if (start == null || end == null) return null;
    if (!t.weeks.length) return null;
    return { name: name, teacher: teacher || '', room: room || '', weeks: t.weeks, start: start, end: end };
  }

  function parseQiangzhiTimetable(html, opts) {
    opts = opts || {};
    const out = { courses: [], sections: null, term: null, warnings: [], meta: { protocol: 'qz' } };
    const raw = String(html == null ? '' : html).replace(/<!--[\s\S]*?-->/g, '');
    let tableHtml = '';
    let m = raw.match(/<table\b[^>]*\bid\s*=\s*["']?kbtable["']?[^>]*>([\s\S]*?)<\/table>/i);
    if (!m) {
      const tables = raw.match(/<table\b[\s\S]*?<\/table>/gi) || [];
      for (const t of tables) {
        if (/kbcontent/i.test(t)) {
          const tm = t.match(/^<table\b[^>]*>([\s\S]*?)<\/table>$/i);
          if (tm) { tableHtml = tm[1]; break; }
        }
      }
    } else tableHtml = m[1];
    if (!tableHtml) {
      out.error = looksLikeLogin(raw, opts.url) ? 'LOGIN' : 'NO_TABLE';
      if (out.error === 'LOGIN') out.warnings.push('登录状态已失效，请重新登录教务系统。');
      return out;
    }
    tableHtml = removeHiddenBlocks(tableHtml);

    const rows = [];
    const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    let tr;
    while ((tr = trRe.exec(tableHtml))) {
      const cells = [];
      const cellRe = /<(t[dh])\b[^>]*>([\s\S]*?)<\/\1>/gi;
      let c;
      while ((c = cellRe.exec(tr[1]))) cells.push({ tag: c[1].toLowerCase(), html: c[2] });
      if (cells.length) rows.push(cells);
    }
    if (!rows.length) { out.error = 'NO_TABLE'; return out; }

    const dayDigit = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 7, '天': 7 };
    let cols = [1, 2, 3, 4, 5, 6, 7].map(i => ({ day: i, idx: i }));
    const courseMap = new Map();
    const secTimes = {};
    let dataRowIdx = 0;
    let skipped = 0;

    const addSession = (name, teacher, room, day, start, end, weeks) => {
      const key = name + '|' + (teacher || '');
      let course = courseMap.get(key);
      if (!course) {
        course = { name: name, teacher: teacher || '', location: room || '', note: '', sessions: [] };
        courseMap.set(key, course);
      }
      if (!course.location && room) course.location = room;
      const sid = [day, start, end, weeks.join(',')].join('|');
      const exist = course.sessions.find(s => [s.day, s.start, s.end, s.weeks.join(',')].join('|') === sid);
      if (exist) {
        if (!exist.location && room) exist.location = room;
        if (!exist.teacher && teacher) exist.teacher = teacher;
        return;
      }
      course.sessions.push({ day: day, start: start, end: end, weeks: weeks.slice(), location: room || '', teacher: teacher || '' });
    };

    rows.forEach(cells => {
      const texts = cells.map(c => htmlText(c.html));
      const joined = texts.join(' ');
      const bodyHtml = cells.map(c => c.html).join('');
      if (!dataRowIdx && !/kbcontent/i.test(bodyHtml) && /星期一|周一/.test(joined) && /节次|星期|周次/.test(texts[0] || '')) {
        const found = [];
        texts.forEach((t, i) => {
          const dm = t.match(/(?:星期|周)([一二三四五六日天])/);
          if (dm) found.push({ day: dayDigit[dm[1]], idx: i });
        });
        if (found.length >= 5) cols = found;
        return;
      }
      if (!/kbcontent/i.test(bodyHtml) && !texts.slice(1).some(t => t && t !== ' ')) return;
      const labelText = texts[0] || '';
      const labelNoTime = labelText.replace(/\d{1,2}\s*:\s*\d{2}\s*-\s*\d{1,2}\s*:\s*\d{2}/g, ' ');
      dataRowIdx++;
      let rowSec = parseSectionSpec(labelNoTime)[0] || null;
      if (!rowSec) {
        const node = dataRowIdx * 2 - 1;
        rowSec = { start: node, end: node + 1 };
      }
      const tm = labelText.match(/(\d{1,2}):(\d{2})\s*[-–—~]\s*(\d{1,2}):(\d{2})/);
      if (tm && rowSec.start === rowSec.end) {
        secTimes[rowSec.start] = { start: pad2(tm[1]) + ':' + tm[2], end: pad2(tm[3]) + ':' + tm[4] };
      }
      cols.forEach(col => {
        const cell = cells[col.idx];
        if (!cell) return;
        const blocks = qzCellBlocks(cell.html);
        blocks.forEach(block => {
          const parsed = qzBlockCourse(block, rowSec);
          if (!parsed) { if (htmlText(block)) skipped++; return; }
          addSession(parsed.name, parsed.teacher, parsed.room, col.day, parsed.start, parsed.end, parsed.weeks);
        });
      });
    });

    out.courses = [...courseMap.values()].filter(c => c.sessions.length);
    if (skipped) out.warnings.push('有 ' + skipped + ' 个课程格子没认出，导入后请核对。');
    if (!out.courses.length) {
      out.warnings.push('没有从教务系统读到课程，可能登录未成功、本学期没有课或页面改版了。');
    } else if (!out.sections) {
      const keys = Object.keys(secTimes).map(Number).sort((a, b) => a - b);
      const contiguous = keys.length >= 2 && keys[0] === 1 && keys.every((k, i) => k === i + 1);
      if (contiguous) {
        out.sections = keys.map(k => ({ no: k, start: secTimes[k].start, end: secTimes[k].end }));
      } else {
        out.warnings.push('强智教务未提供逐节时间，请在下方选择或自定义上课节次时间。');
      }
    }
    return out;
  }

  /* ------------------------------ 新正方解析 ------------------------------ */

  function parseZfDay(item) {
    const n = Number(String(item && item.xqj != null ? item.xqj : '').replace(/[^\d]/g, ''));
    if (n >= 1 && n <= 7) return n;
    const txt = String((item && (item.xqjmc || item.xqj)) || '');
    const m = txt.match(/(?:星期|周)?([一二三四五六日天])/);
    if (m) {
      const map = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 7, '天': 7 };
      return map[m[1]] || 0;
    }
    return 0;
  }

  function parseZhengfangData(data, opts) {
    opts = opts || {};
    const warnings = [];
    const sections = Array.isArray(opts.sections) && opts.sections.length ? opts.sections : null;
    let obj = data;
    if (typeof data === 'string') {
      let text = data.replace(/^\uFEFF/, '').trim();
      try { obj = JSON.parse(text); } catch (e) {
        const i = text.indexOf('{'), j = text.lastIndexOf('}');
        if (i >= 0 && j > i) { try { obj = JSON.parse(text.slice(i, j + 1)); } catch (e2) { obj = null; } }
        if (!obj) return { error: looksLikeLogin(text, opts.url) ? 'LOGIN' : 'PARSE', courses: [], sections: sections, term: opts.term || null, warnings: warnings, meta: { protocol: 'zf_new' } };
      }
    }
    if (!obj || typeof obj !== 'object') {
      return { error: 'PARSE', courses: [], sections: sections, term: opts.term || null, warnings: warnings, meta: { protocol: 'zf_new' } };
    }
    const list = Array.isArray(obj.kbList) ? obj.kbList : (Array.isArray(obj) ? obj : []);
    const courseMap = new Map();
    const campuses = [];
    let skipped = 0;
    list.forEach(item => {
      if (!item || typeof item !== 'object') return;
      const name = cleanText(item.kcmc || '');
      if (!name) return;
      const teacher = cleanText(item.xm || item.jsxm || '');
      const room = cleanText(item.cdmc || '');
      const campus = cleanText(item.xqmc || '');
      if (campus && campuses.indexOf(campus) < 0) campuses.push(campus);
      const day = parseZfDay(item);
      const secs = parseSectionSpec(item.jcs || item.jc || '');
      const weeks = parseWeeksText(item.zcd || item.zc || '', 30);
      if (!day || !secs.length || !weeks.length) { skipped++; return; }
      const key = name + '|' + teacher;
      let course = courseMap.get(key);
      if (!course) {
        course = { name: name, teacher: teacher, location: room, note: '', sessions: [] };
        courseMap.set(key, course);
      }
      if (!course.location && room) course.location = room;
      secs.forEach(sec => {
        const sid = [day, sec.start, sec.end, weeks.join(',')].join('|');
        const exist = course.sessions.find(s => [s.day, s.start, s.end, s.weeks.join(',')].join('|') === sid);
        if (exist) { if (!exist.location && room) exist.location = room; return; }
        course.sessions.push({ day: day, start: sec.start, end: sec.end, weeks: weeks.slice(), location: room, teacher: teacher });
      });
    });
    const courses = [...courseMap.values()].filter(c => c.sessions.length);
    if (skipped) warnings.push('有 ' + skipped + ' 条课程缺少星期/节次/周次，已跳过。');
    if (!courses.length) warnings.push('教务系统返回的课表是空的，可能这学期没有课，或学年/学期选择不对。');
    return {
      courses: courses,
      sections: sections,
      term: opts.term || null,
      warnings: warnings,
      meta: {
        protocol: 'zf_new',
        campus: campuses,
        xnm: opts.xnm || '',
        xqm: opts.xqm || '',
        xqhId: opts.xqhId || ''
      }
    };
  }

  function pickSelectValue(html, id) {
    const re = new RegExp('<select\\b[^>]*\\bid\\s*=\\s*["\']' + id + '["\'][^>]*>([\\s\\S]*?)</select>', 'i');
    const m = String(html || '').match(re);
    if (!m) return '';
    const opts = m[1].match(/<option\b[^>]*>[\s\S]*?<\/option>/gi) || [];
    let first = '', selected = '';
    opts.forEach(o => {
      const vm = o.match(/value\s*=\s*["']?([^"'\s>]+)/i);
      const v = vm ? vm[1] : '';
      if (!v) return;
      if (!first) first = v;
      if (/\bselected\b/i.test(o)) selected = v;
    });
    return selected || first;
  }

  /** 从新正方课表查询页 HTML 里取当前学年/学期/校区（下拉框选中值） */
  function parseZhengfangIndex(html) {
    const s = String(html || '');
    let xnm = pickSelectValue(s, 'xnm');
    let xqm = pickSelectValue(s, 'xqm');
    let xqhId = pickSelectValue(s, 'xqh_id');
    if (!xnm) {
      const m = s.match(/name\s*=\s*["']?xnm["']?[^>]*value\s*=\s*["']?(\d{4})/i);
      if (m) xnm = m[1];
    }
    if (!xqm) {
      const m = s.match(/name\s*=\s*["']?xqm["']?[^>]*value\s*=\s*["']?(\d+)/i);
      if (m) xqm = m[1];
    }
    return { xnm: xnm || '', xqm: xqm || '', xqhId: xqhId || '' };
  }

  function guessZhengfangTerm(now) {
    const d = now || new Date();
    const y = d.getFullYear(), m = d.getMonth() + 1;
    if (m >= 8) return { xnm: String(y), xqm: '3' };
    if (m === 1) return { xnm: String(y - 1), xqm: '3' };
    return { xnm: String(y - 1), xqm: '12' };
  }

  /** 校历数据（[{zs,rq:'2026-09-14/2026-09-20'}]）→ {start,end,weeks} */
  function parseZhengfangCalendar(data) {
    let arr = data;
    if (typeof data === 'string') { try { arr = JSON.parse(data.replace(/^\uFEFF/, '').trim()); } catch (e) { return null; } }
    if (arr && !Array.isArray(arr) && Array.isArray(arr.items)) arr = arr.items;
    if (!Array.isArray(arr) || !arr.length) return null;
    const dates = [];
    arr.forEach(x => {
      if (!x) return;
      const s = String(x.rq || '') + ' ' + String(x.zcrq || '') + ' ' + String(x.zcrq2 || '');
      const found = s.match(/\d{4}-\d{2}-\d{2}/g) || [];
      found.forEach(dt => dates.push(dt));
    });
    if (!dates.length) return null;
    dates.sort();
    const start = dates[0], end = dates[dates.length - 1];
    const sd = new Date(start + 'T00:00:00'), ed = new Date(end + 'T00:00:00');
    if (isNaN(sd.getTime()) || isNaN(ed.getTime()) || ed < sd) return null;
    let weeks = Math.round((ed.getTime() - sd.getTime() + 86400000) / (7 * 86400000));
    if (!(weeks >= 1 && weeks <= 30)) weeks = arr.length;
    return { start: start, end: end, weeks: weeks };
  }

  /** 逐节作息（[{jcmc:'1',qssj:'08:00',jssj:'08:45'}]）→ [{no,start,end}] */
  function parseZhengfangPeriods(data) {
    let arr = data;
    if (typeof data === 'string') { try { arr = JSON.parse(data.replace(/^\uFEFF/, '').trim()); } catch (e) { return null; } }
    if (!Array.isArray(arr)) return null;
    const map = new Map();
    arr.forEach(x => {
      if (!x || typeof x !== 'object') return;
      const no = parseInt(String(x.jcmc != null ? x.jcmc : (x.jc != null ? x.jc : '')).replace(/[^\d]/g, ''), 10);
      const st = normTime(x.qssj != null ? x.qssj : x.kssj);
      const en = normTime(x.jssj != null ? x.jssj : x.jiesj);
      if (no >= 1 && no <= 30 && st && en && st < en && !map.has(no)) map.set(no, { no: no, start: st, end: en });
    });
    if (map.size < 2) return null;
    const maxNo = Math.max(...map.keys());
    if (maxNo > 30) return null;
    const out = [];
    for (let i = 1; i <= maxNo; i++) {
      if (!map.has(i)) return null;
      out.push(map.get(i));
    }
    return out;
  }

  /* ------------------------------ 请求编排（注入 request，便于测试） ------------------------------ */

  function encodeForm(obj) {
    const parts = [];
    Object.keys(obj || {}).forEach(k => {
      const v = obj[k];
      if (v == null) return;
      parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v)));
    });
    return parts.join('&');
  }

  async function fetchZhengfangTimetable(opts) {
    const base = String((opts && opts.base) || '').replace(/\/+$/, '');
    const request = opts && opts.request;
    if (!base || typeof request !== 'function') throw eduErr('ARG', '缺少教务地址或网络通道');
    const refer = base + '/xtgl/index_initMenu.html';
    const jsonHeaders = {
      'Accept': 'application/json, text/javascript, */*; q=0.01',
      'X-Requested-With': 'XMLHttpRequest',
      'Referer': refer
    };
    const post = (path, form) => request({
      method: 'POST', url: base + path,
      headers: Object.assign({}, jsonHeaders, { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' }),
      body: encodeForm(form || {})
    });
    const get = path => request({
      method: 'GET', url: base + path,
      headers: { 'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8', 'Referer': refer },
      body: ''
    });
    const loginErr = () => eduErr('LOGIN', '登录状态已失效，请重新登录教务系统');

    /* 1. 课表查询页：取当前学年/学期 */
    let pageTerm = { xnm: '', xqm: '', xqhId: '' };
    try {
      const idx = await get('/kbcx/xskbcx_cxXskbcxIndex.html?gnmkdm=N2151&layout=default');
      if (idx && idx.body) {
        if (looksLikeLogin(String(idx.body).slice(0, 5000), idx.url)) throw loginErr();
        pageTerm = parseZhengfangIndex(idx.body);
      }
    } catch (e) {
      if (e && e.code === 'LOGIN') throw e;
    }

    const guess = guessZhengfangTerm(new Date());
    const guessed = !pageTerm.xnm || !pageTerm.xqm;
    const xnm0 = pageTerm.xnm || guess.xnm;
    const xqm0 = pageTerm.xqm || guess.xqm;
    const terms = [{ xnm: xnm0, xqm: xqm0 }];
    const altXqm = xqm0 === '3' ? '12' : (xqm0 === '12' ? '3' : '');
    /* 只有没从页面读到当前学期（靠日期猜的）才试另一学期，避免把上学期的课当成本学期导入 */
    if (guessed && altXqm) terms.push({ xnm: xnm0, xqm: altXqm });

    /* 2. 读课表 JSON（兼容两个常见入口；当前学期为空时再试另一学期） */
    let data = null, usedTerm = null;
    let lastErr = null;
    const kbPaths = ['/kbcx/xskbcx_cxXsKb.html?gnmkdm=N2151', '/kbcx/xskbcx_cxXsgrkb.html?gnmkdm=N2151'];
    for (const kbPath of kbPaths) {
      for (const t of terms) {
        let r;
        try { r = await post(kbPath, { xnm: t.xnm, xqm: t.xqm }); }
        catch (e) { lastErr = e; continue; }
        if (!r) continue;
        const text = String(r.body || '').replace(/^\uFEFF/, '').trim();
        if (!text) continue;
        if (looksLikeLogin(text.slice(0, 5000), r.url)) throw loginErr();
        if (r.status && r.status >= 400) continue;
        let obj = null;
        try { obj = JSON.parse(text); } catch (e) {
          const i = text.indexOf('{'), j = text.lastIndexOf('}');
          if (i >= 0 && j > i) { try { obj = JSON.parse(text.slice(i, j + 1)); } catch (e2) { obj = null; } }
        }
        if (obj && Array.isArray(obj.kbList)) {
          if (obj.kbList.length) { data = obj; usedTerm = t; break; }
          if (!data) { data = obj; usedTerm = t; }
        }
      }
      if (data && data.kbList && data.kbList.length) break;
    }
    if (!data) {
      throw eduErr('PARSE', '没能读取课表数据' + (lastErr && lastErr.message ? '：' + lastErr.message : '，教务系统返回格式和预期不一样'));
    }
    const tUse = usedTerm || { xnm: xnm0, xqm: xqm0 };
    const kbList = Array.isArray(data.kbList) ? data.kbList : [];

    /* 3. 校历（开学日期 / 总周数），失败不阻塞 */
    let term = null;
    try {
      const rw = await post('/kbcx/xskbcxZccx_cxZcByXnxq.html?gnmkdm=N2154', { xnm: tUse.xnm, xqm: tUse.xqm });
      if (rw && rw.body && !looksLikeLogin(String(rw.body).slice(0, 3000), rw.url)) term = parseZhengfangCalendar(rw.body);
    } catch (e) { term = null; }

    /* 4. 逐节作息：按校区 id 尝试 */
    const ids = [];
    kbList.forEach(it => {
      const id = it && it.xqh_id != null ? String(it.xqh_id).trim() : '';
      if (id && ids.indexOf(id) < 0) ids.push(id);
    });
    if (pageTerm.xqhId && ids.indexOf(pageTerm.xqhId) < 0) ids.push(pageTerm.xqhId);
    ['1', '02'].forEach(x => { if (ids.indexOf(x) < 0) ids.push(x); });
    let sections = null;
    for (const cid of ids.slice(0, 4)) {
      try {
        const rp = await post('/kbcx/xskbcx_cxRjc.html?gnmkdm=N2151', { xnm: tUse.xnm, xqm: tUse.xqm, xqh_id: cid });
        if (!rp || !rp.body) continue;
        if (looksLikeLogin(String(rp.body).slice(0, 3000), rp.url)) continue;
        const secs = parseZhengfangPeriods(rp.body);
        if (secs && secs.length >= 2) { sections = secs; break; }
      } catch (e) { /* 换下一个校区 */ }
    }

    const parsed = parseZhengfangData(data, {
      sections: sections, term: term, xnm: tUse.xnm, xqm: tUse.xqm,
      xqhId: (kbList.find(it => it && it.xqh_id) || {}).xqh_id || pageTerm.xqhId || ''
    });
    parsed.meta = Object.assign({ protocol: 'zf_new', base: base }, parsed.meta || {});
    if (parsed.courses.length && !sections) parsed.warnings.push('没取到逐节作息时间，请在下方选择或自定义上课节次时间。');
    if (parsed.courses.length && !term) parsed.warnings.push('没取到校历，导入后请确认第一周从哪天开始。');
    return parsed;
  }

  async function fetchQiangzhiTimetable(opts) {
    const base = String((opts && opts.base) || '').replace(/\/+$/, '');
    const request = opts && opts.request;
    if (!base || typeof request !== 'function') throw eduErr('ARG', '缺少教务地址或网络通道');
    const loginErr = () => eduErr('LOGIN', '登录状态已失效，请重新登录教务系统');
    const urls = [
      base + '/xskb/xskb_list.do?Ves632DSdyV=NEW_XSD_PYGL',
      base + '/xskb/xskb_list.do'
    ];
    let lastBody = '', lastUrl = '';
    for (const url of urls) {
      let r;
      try {
        r = await request({
          method: 'GET', url: url,
          headers: { 'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8', 'Referer': base + '/' },
          body: ''
        });
      } catch (e) { continue; }
      if (!r) continue;
      lastBody = String(r.body || '');
      lastUrl = r.url || url;
      if (looksLikeLogin(lastBody.slice(0, 6000), lastUrl)) throw loginErr();
      if (!lastBody) continue;
      const parsed = parseQiangzhiTimetable(lastBody, { url: lastUrl });
      if (parsed.error === 'LOGIN') throw loginErr();
      if (parsed.error === 'NO_TABLE') continue;
      parsed.meta = Object.assign({ protocol: 'qz', base: base }, parsed.meta || {});
      return parsed;
    }
    if (looksLikeLogin(lastBody.slice(0, 6000), lastUrl)) throw loginErr();
    throw eduErr('PARSE', '没有在教务系统页面里找到课表，可能登录未成功、页面改版或网络不通');
  }

  async function fetchTimetable(protocol, base, request) {
    if (protocol === 'qz') return fetchQiangzhiTimetable({ base: base, request: request });
    if (protocol === 'zf_new') return fetchZhengfangTimetable({ base: base, request: request });
    throw eduErr('ARG', '暂不支持这种教务系统');
  }

  const API = {
    PROTOCOLS,
    detectProtocol,
    normalizeEduUrl,
    ensureScheme,
    parseWeeksText,
    parseSectionSpec,
    parseQzTimeText,
    parseQiangzhiTimetable,
    parseZhengfangData,
    parseZhengfangIndex,
    parseZhengfangCalendar,
    parseZhengfangPeriods,
    guessZhengfangTerm,
    looksLikeLogin,
    fetchQiangzhiTimetable,
    fetchZhengfangTimetable,
    fetchTimetable,
    stripTags,
    htmlText
  };
  global.SakuraEdu = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
