/* ============================================================================
 * importer.js — 智能导入：PDF / Word(.docx) / Excel(.xlsx/.xls) / 文本(.txt) → 识别课程表
 * 依赖：pdf.js(带 worker)、mammoth、SheetJS；解析复用 SakuraDomain.parseWeeks
 * 暴露：global.SakuraImport
 * ==========================================================================*/
(function (global) {
  'use strict';

  const D = global.SakuraDomain;

  /* ------------------------- 文本 → 课程（自描述格式） ------------------------- */
  /* 格式：`课程号-课程名[班号] 教师们 周次,星期D,S-E节,教室`，每个条目自带星期与节次 */
  function parseTimetableText(text, totalWeeks) {
    const maxWeeks = Math.max(30, Number(totalWeeks) || 18);
    let t = String(text || '')
      .replace(/\[\s*(\d+)\s*\]/g, '[$1]')   // [ 10] -> [10]
      .replace(/(\d)\s*节/g, '$1节')          // 7-10 节 -> 7-10节
      .replace(/(\d)\s*周/g, '$1周')          // 1-18 周 -> 1-18周
      .replace(/星期\s*(\d)/g, '星期$1')      // 星期 3 -> 星期3
      .replace(/[\r\n\f\t]+/g, ' ')
      .replace(/\s+/g, ' ');

    const entries = [];
    const blocks = t.split(/(?=\d{8}-)/);
    for (const raw of blocks) {
      const codeM = raw.match(/^(\d{8})-/);
      if (!codeM) continue;
      const code = codeM[1];
      const body = raw.slice(codeM[0].length);

      let name = '', rest = body;
      const brk = body.indexOf('[');
      if (brk >= 0) {
        name = body.slice(0, brk).replace(/\s+/g, '');
        const clsM = body.slice(brk).match(/^\[(\d+)\]/);
        rest = clsM ? body.slice(brk + clsM[0].length) : body.slice(brk);
      } else {
        const sp = body.search(/\s/);
        name = (sp >= 0 ? body.slice(0, sp) : body).replace(/\s+/g, '');
        rest = sp >= 0 ? body.slice(sp) : '';
      }
      if (!name) continue;

      const dayM = rest.match(/星期(\d)/);
      const periodM = rest.match(/(\d+)-(\d+)节/);
      if (!dayM || !periodM) continue;
      const weeksM = rest.match(/(\d+(?:-\d+)?周(?:,(?:\d+(?:-\d+)?周))*)/);
      const weeks = weeksM ? D.parseWeeks(weeksM[1], maxWeeks) : [];
      if (!weeks.length) continue;

      const teachers = (weeksM ? rest.slice(0, rest.indexOf(weeksM[1])) : rest).trim().replace(/\s+/g, '');
      const locM = rest.match(/\d+-\d+节\s*[,，]?\s*([\s\S]*?)(?=(?:\d+-\d+节)|(?:\d{8}-)|$)/);
      let location = locM ? locM[1].replace(/\s+/g, '').replace(/^[,，]|[,，]$/g, '') : '';
      if (location === '无' || location === '无教室' || location === '待定') location = '';

      entries.push({
        code, name,
        day: Number(dayM[1]), start: Number(periodM[1]), end: Number(periodM[2]),
        teacher: teachers, location, weeks
      });
    }

    /* 按课程号（或名称）归并 sessions，去重 */
    const map = new Map();
    for (const e of entries) {
      const key = e.code || e.name;
      if (!map.has(key)) map.set(key, { code: e.code, name: e.name, teacher: e.teacher, location: e.location, sessions: [] });
      const c = map.get(key);
      if (e.teacher && !c.teacher) c.teacher = e.teacher;
      if (e.location && !c.location) c.location = e.location;
      const dup = c.sessions.some(s => s.day === e.day && s.start === e.start && s.end === e.end && s.weeks.join() === e.weeks.join());
      if (!dup) c.sessions.push({ day: e.day, start: e.start, end: e.end, weeks: e.weeks });
    }
    return [...map.values()].map(c => ({
      name: c.name,
      teacher: c.teacher,
      location: c.location,
      sessions: c.sessions
    }));
  }

  /* ------------------------- PDF 坐标 → 按列文本 ------------------------- */
  /* 网格课表里每门课自带「星期X,N-M节」自描述信息，因此只需把文本项按 x 坐标
     聚类成「星期列」，每列内按 y 从上到下排序，得到连续的线性文本交给 parseTimetableText。
     列边界由表头「星期X」的 x 坐标确定。 */
  function pdfToColumnText(items) {
    const clean = (items || [])
      .filter(it => it && String(it.str || '').trim())
      .map(it => ({ str: String(it.str).trim(), x: Number(it.x) || 0, y: Number(it.y) || 0, page: it.page || 1 }));
    if (clean.length < 8) return null;

    /* 找表头「星期X」的 x 坐标，确定列边界 */
    const dayCols = [];
    for (const it of clean) {
      const m = it.str.match(/星期([一二三四五六日天])/);
      if (m) dayCols.push({ x: it.x, day: m[1] });
    }
    if (dayCols.length < 4) return null;
    dayCols.sort((a, b) => a.x - b.x);
    /* 去重（同一个星期可能多段文本） */
    const uniq = [];
    for (const d of dayCols) {
      if (!uniq.some(u => Math.abs(u.x - d.x) < 20)) uniq.push(d);
    }
    if (uniq.length < 4) return null;
    /* 列边界：相邻表头 x 的中点 */
    const bounds = [];
    for (let i = 0; i < uniq.length - 1; i++) bounds.push((uniq[i].x + uniq[i + 1].x) / 2);

    /* 按页处理 */
    const pages = [...new Set(clean.map(it => it.page))].sort((a, b) => a - b);
    const colTexts = [];
    for (const pg of pages) {
      const pgItems = clean.filter(it => it.page === pg);
      const maxY = Math.max(...pgItems.map(x => x.y));
      /* 每列收集 items */
      const cols = uniq.map(() => []);
      for (const it of pgItems) {
        const s = it.str;
        /* 跳过顶部非课程内容（表头「星期/节次」、标题「课表/时间表」等），
           但不误伤顶部紧邻表头的课程号行（含 8 位数字-） */
        const isTop = it.y > maxY - 52;
        if (isTop && /星期|节次|课表|时间表|课程表|schedule|timetable/i.test(s) && !/\d{8}-/.test(s)) continue;
        /* 跳过左侧「节次标签」列（如 1-2节、3-4节）：x 明显小于第一列 */
        if (/^\d+(-\d+)?节$/.test(s) && it.x < uniq[0].x - 20) continue;
        let ci = uniq.length - 1;
        for (let i = 0; i < bounds.length; i++) {
          if (it.x < bounds[i]) { ci = i; break; }
        }
        cols[ci].push(it);
      }
      /* 每列内按 y 降序、x 升序排序 */
      for (const col of cols) {
        col.sort((a, b) => (b.y - a.y) || (a.x - b.x));
        /* 同一视觉行（y 相近）内的 items 直接拼接，行间换行 */
        let text = '';
        let prevY = null, line = '';
        for (const it of col) {
          if (prevY == null || Math.abs(prevY - it.y) <= 3.5) {
            line += it.str;
          } else {
            text += line + '\n';
            line = it.str;
          }
          prevY = it.y;
        }
        text += line;
        colTexts.push(text.trim());
      }
    }
    return colTexts.filter(t => t).join('\n');
  }

  /* --------------------- 教务 PDF 网格课表（按星期列） --------------------- */
  /* 不少教务系统（如广州大学）导出的 PDF：页面横向旋转，表头「星期日…星期六」，
     左侧是节次与时间，课程格里写「课程名*」「(1-2节)1-6周/校区:…/场地:…/教师:…/…」，
     一格可含多门课，表格还会跨页把同一门课拆到两页。下面按表头 x 坐标把文本项分到
     星期列，整列按阅读顺序拼成连续文本，再按「(N-M节)周次」切块解析。 */
  const PDF_DAY_RE = /^(?:星期|周)([一二三四五六日天])$/;
  const PDF_DAY_NO = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 7, '天': 7 };

  function pdfDayColumns(items) {
    const clean = (items || []).filter(it => it && String(it.str || '').trim());
    if (clean.length < 8) return null;
    const heads = [];
    clean.forEach(it => {
      const m = String(it.str).trim().match(PDF_DAY_RE);
      if (m) heads.push({ x: Number(it.x) || 0, y: Number(it.y) || 0, page: it.page || 1, day: m[1] });
    });
    if (heads.length < 4) return null;
    const byPage = new Map();
    heads.forEach(h => {
      if (!byPage.has(h.page)) byPage.set(h.page, []);
      byPage.get(h.page).push(h);
    });
    /* 取表头最多的那一页做基准（同一份 PDF 各页版式一致，x 坐标相同） */
    let best = [];
    [...byPage.keys()].sort((a, b) => a - b).forEach(pg => {
      const uniq = [];
      byPage.get(pg).forEach(h => { if (!uniq.some(u => Math.abs(u.x - h.x) < 18)) uniq.push(h); });
      if (uniq.length > best.length) best = uniq;
    });
    if (best.length < 4) return null;
    best.sort((a, b) => a.x - b.x);
    let minGap = Infinity;
    for (let i = 0; i < best.length - 1; i++) minGap = Math.min(minGap, best[i + 1].x - best[i].x);
    const half = Math.max(24, (Number.isFinite(minGap) ? minGap : 80) / 2);
    const cols = best.map((h, i) => ({
      day: h.day,
      x: h.x,
      lo: i === 0 ? h.x - half : (best[i - 1].x + h.x) / 2,
      hi: i === best.length - 1 ? h.x + half : (h.x + best[i + 1].x) / 2
    }));
    const headYByPage = new Map();
    byPage.forEach((list, pg) => headYByPage.set(pg, Math.max(...list.map(h => h.y))));
    return { cols, headYByPage };
  }

  function pdfDayColumnText(items, layout, col) {
    const clean = [];
    (items || []).forEach(it => {
      const str = String(it.str || '').trim();
      if (!str || PDF_DAY_RE.test(str)) return;
      const x = Number(it.x) || 0, y = Number(it.y) || 0, page = it.page || 1;
      if (x < col.lo || x >= col.hi) return;
      const hy = layout.headYByPage.get(page);
      if (hy != null && y > hy + 6) return; /* 表头以上的标题 / 学号等 */
      clean.push({ str, x, y, page });
    });
    clean.sort((a, b) => (a.page - b.page) || (b.y - a.y) || (a.x - b.x));
    let text = '', line = '', prev = null;
    for (const it of clean) {
      if (prev && prev.page === it.page && Math.abs(prev.y - it.y) <= 4) line += it.str;
      else { text += line; line = it.str; }
      prev = it;
    }
    text += line;
    return text.replace(/\s+/g, '');
  }

  /* 单个星期列文本 → 课程条目。块头形如「(1-2节)1-6周」或「(9-11节)第11周」，
     元数据以 /校区:…/场地:…/教师:…/学分:… 形式跟在后面；同一格可有多块。 */
  const EDU_BLOCK_HEAD_RE = /\(第?\s*(\d+)\s*(?:[-–—~至]\s*(\d+))?\s*节\)\s*((?:第\s*)?\d+(?:\s*[-–—~至]\s*\d+)?(?:\s*[,，、]\s*(?:第\s*)?\d+(?:\s*[-–—~至]\s*\d+)?)*\s*周)/g;
  const EDU_TAIL_END_RE = /\/\s*学分\s*[:：]\s*\d+(?:\.\d+)?/g;

  function parseEduPdfColumn(text, day, maxWeeks) {
    const s = String(text || '');
    const matches = [];
    EDU_BLOCK_HEAD_RE.lastIndex = 0;
    let m;
    while ((m = EDU_BLOCK_HEAD_RE.exec(s))) {
      matches.push({
        index: m.index, end: m.index + m[0].length,
        start: Number(m[1]), endP: m[2] ? Number(m[2]) : Number(m[1]),
        weeksRaw: m[3]
      });
    }
    if (!matches.length) return [];
    const nameStartOf = i => {
      if (i === 0) return 0;
      const segStart = matches[i - 1].end;
      const seg = s.slice(segStart, matches[i].index);
      EDU_TAIL_END_RE.lastIndex = 0;
      let last = null, mm;
      while ((mm = EDU_TAIL_END_RE.exec(seg))) last = mm;
      if (last) return segStart + last.index + last[0].length;
      /* 少数导出没有「学分」字段：退到最后一个 / 之后 */
      const slash = seg.lastIndexOf('/');
      return slash >= 0 ? segStart + slash + 1 : segStart;
    };
    const starts = matches.map((_, i) => nameStartOf(i));
    const out = [];
    matches.forEach((mt, i) => {
      const rawName = s.slice(starts[i], mt.index).replace(/\s+/g, '');
      const name = rawName.replace(/[*&@#]+$/, '').trim();
      if (!name) return;
      const weeks = D.parseWeeks(mt.weeksRaw, maxWeeks);
      if (!weeks.length) return;
      const tailEnd = i + 1 < matches.length ? starts[i + 1] : s.length;
      const tail = s.slice(mt.end, tailEnd);
      const field = key => {
        const r = new RegExp('/(?:' + key + ')\\s*[:：]\\s*([^/]*)').exec(tail);
        const v = r ? r[1].trim() : '';
        return v === '无' ? '' : v;
      };
      out.push({
        name, day, start: mt.start, end: mt.endP, weeks,
        location: field('场地|上课地点|教室'),
        teacher: field('教师|老师')
      });
    });
    return out;
  }

  function parsePdfCourseColumns(items, totalWeeks) {
    const layout = pdfDayColumns(items);
    if (!layout) return [];
    const maxWeeks = Math.max(30, Number(totalWeeks) || 18);
    const byName = new Map();
    layout.cols.forEach(col => {
      const day = PDF_DAY_NO[col.day] || 7;
      const text = pdfDayColumnText(items, layout, col);
      parseEduPdfColumn(text, day, maxWeeks).forEach(e => {
        if (!byName.has(e.name)) byName.set(e.name, { name: e.name, teacher: '', location: '', sessions: [] });
        const c = byName.get(e.name);
        if (e.teacher && !c.teacher) c.teacher = e.teacher;
        if (e.location && !c.location) c.location = e.location;
        const dup = c.sessions.some(x => x.day === e.day && x.start === e.start && x.end === e.end && x.weeks.join() === e.weeks.join());
        if (!dup) c.sessions.push({
          day: e.day, start: e.start, end: e.end, weeks: e.weeks,
          location: e.location, teacher: e.teacher
        });
      });
    });
    return [...byName.values()].map(c => ({
      name: c.name, teacher: c.teacher, location: c.location,
      sessions: c.sessions.sort((a, b) => a.day - b.day || a.start - b.start)
    }));
  }

  /* 从 PDF 左侧节次列识别每节上下课时间（如 1 08:30 09:15 …；跨页断开的节次也能接上） */
  function detectPdfSectionTimes(items) {
    const layout = pdfDayColumns(items);
    if (!layout) return null;
    const firstX = Math.min(...layout.cols.map(c => c.x));
    const left = (items || []).filter(it => {
      const str = String(it.str || '').trim();
      if (!str || PDF_DAY_RE.test(str)) return false;
      return (Number(it.x) || 0) < firstX - 30;
    }).map(it => ({ str: String(it.str).trim(), x: Number(it.x) || 0, y: Number(it.y) || 0, page: it.page || 1 }));
    left.sort((a, b) => (a.page - b.page) || (b.y - a.y) || (a.x - b.x));
    const out = [];
    let pendingNo = 0, times = [];
    const flush = () => {
      if (pendingNo && times.length === 2 && times[1] > times[0]) {
        out.push({ no: pendingNo, start: times[0], end: times[1] });
      }
      pendingNo = 0; times = [];
    };
    for (const it of left) {
      const tm = /^(\d{1,2})[:：](\d{2})$/.exec(it.str);
      if (tm) {
        const hh = Number(tm[1]), mm = Number(tm[2]);
        if (hh < 24 && mm < 60 && pendingNo) {
          times.push(String(hh).padStart(2, '0') + ':' + tm[2]);
          if (times.length === 2) flush();
        }
        continue;
      }
      if (/^\d{1,2}$/.test(it.str)) {
        const n = Number(it.str);
        if (n >= 1 && n <= 20) { pendingNo = n; times = []; }
      }
    }
    flush();
    const uniq = [];
    out.sort((a, b) => a.no - b.no).forEach(x => { if (!uniq.some(u => u.no === x.no)) uniq.push(x); });
    if (uniq.length < 5) return null;
    return uniq.map((x, i) => ({ no: i + 1, start: x.start, end: x.end }));
  }

  /* 兜底：按 y 聚类成视觉行、行内按 x 排序，重建二维网格（供 parseGrid 使用） */
  function pdfToGrid(items) {
    const clean = (items || [])
      .filter(it => it && String(it.str || '').trim())
      .map(it => ({ str: String(it.str).trim(), x: Number(it.x) || 0, y: Number(it.y) || 0, page: it.page || 1 }));
    if (clean.length < 6) return null;
    const pages = [...new Set(clean.map(it => it.page))].sort((a, b) => a - b);
    const allRows = [];
    for (const pg of pages) {
      const pgItems = clean.filter(it => it.page === pg).sort((a, b) => (b.y - a.y) || (a.x - b.x));
      const rows = [];
      const TOL = 3.5;
      for (const it of pgItems) {
        let placed = false;
        for (const r of rows) {
          if (Math.abs(r.y - it.y) <= TOL) { r.cells.push(it); placed = true; break; }
        }
        if (!placed) rows.push({ y: it.y, cells: [it] });
      }
      for (const r of rows) r.cells.sort((a, b) => a.x - b.x);
      allRows.push(...rows.map(r => r.cells.map(c => c.str)));
    }
    return allRows;
  }

  /* ------------------------- Excel 网格 → 课程 ------------------------- */
  function parseGrid(rows, totalWeeks) {
    const maxWeeks = Math.max(30, Number(totalWeeks) || 18);
    const WD = ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];
    // 找表头行（含星期）
    let headerRow = -1, dayCols = {};
    for (let r = 0; r < rows.length && r < 6; r++) {
      const row = rows[r] || [];
      const found = {};
      row.forEach((cell, c) => {
        const s = String(cell == null ? '' : cell).replace(/\s+/g, '');
        const i = WD.findIndex(w => s === w || s === w.replace('星期', '周'));
        if (i >= 0) found[i] = c;
      });
      if (Object.keys(found).length >= 3) { headerRow = r; dayCols = found; break; }
    }
    if (headerRow < 0) return [];
    const dayIdx = {}; for (const d in dayCols) dayIdx[d] = dayCols[d];

    /* 找节次列：支持「N-M节」「第N节」「N」（单节）、以及带时间的「N 08:00」形式 */
    let periodCol = -1;
    for (let c = 0; c < 3; c++) {
      for (let r = headerRow + 1; r < rows.length; r++) {
        const v = String((rows[r] || [])[c] == null ? '' : (rows[r] || [])[c]).replace(/\s+/g, '');
        if (/^\d+[-–—~]+\d+节$/.test(v) || /^第\d+[-–—~]+\d+节$/.test(v) || /^\d+[-–—~]+\d+$/.test(v) ||
            /^第?\d+节?$/.test(v)) { periodCol = c; break; }
      }
      if (periodCol >= 0) break;
    }
    if (periodCol < 0) return [];

    /* 从节次单元格文本提取 (start, end)：单节则 start=end */
    const periodRange = cell => {
      let v = String(cell == null ? '' : cell).replace(/\s+/g, '').replace(/^第/, '').replace(/节$/, '');
      const mm = v.match(/^(\d+)[-–—~]+(\d+)$/);
      if (mm) return { start: Number(mm[1]), end: Number(mm[2]) };
      const sm = v.match(/^(\d+)/);
      if (sm) return { start: Number(sm[1]), end: Number(sm[1]) };
      return null;
    };

    const courses = [];
    for (let r = headerRow + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const pr = periodRange(row[periodCol]);
      if (!pr) continue;
      for (const d in dayCols) {
        const cell = row[dayCols[d]];
        if (!cell || !String(cell).trim()) continue;
        const info = parseCell(String(cell), Number(d) + 1, pr.start, pr.end, maxWeeks);
        if (info) courses.push(info);
      }
    }
    /* 相邻同课程同星期、节次连续则合并时段（网格里跨节的课程常被拆到多行） */
    const mergeSame = list => {
      const byKey = new Map();
      for (const c of list) {
        const s = c.sessions[0];
        const key = c.name + '|' + s.day + '|' + (c.location || '');
        if (!byKey.has(key)) { byKey.set(key, c); continue; }
        const prev = byKey.get(key);
        const ps = prev.sessions;
        const last = ps[ps.length - 1];
        if (s.start === last.end + 1 || s.start === last.end) {
          last.end = s.end;
        } else {
          ps.push({ ...s });
        }
      }
      return [...byKey.values()];
    };
    const mergedCourses = mergeSame(courses);

    // 归并（跨星期同课程）
    const map = new Map();
    for (const c of mergedCourses) {
      const key = c.name;
      if (!map.has(key)) map.set(key, { name: c.name, teacher: c.teacher, location: c.location, sessions: [] });
      const m = map.get(key);
      if (c.teacher && !m.teacher) m.teacher = c.teacher;
      if (c.location && !m.location) m.location = c.location;
      c.sessions.forEach(s => {
        if (!m.sessions.some(x => x.day === s.day && x.start === s.start && x.end === s.end))
          m.sessions.push(s);
      });
    }
    return [...map.values()];
  }

  /* 从单元格文字里识别它自己写的「节次」（如 5-7节 / 第5-6节 / 05-06(07)节），
     以课表里写的信息为准，覆盖按行位置推断的节次。 */
  function detectPeriodFromCell(text) {
    const s = String(text || '');
    let m;
    /* 紧凑型 NN-MM(KK)节：括号里的节也计入，取最大 → 05-06(07)节 = 5~7 节 */
    m = s.match(/(\d{1,2})\s*[-–—~至]\s*(\d{1,2})\s*[（(]\s*(\d{1,2})\s*[)）]\s*节/);
    if (m) return { start: Number(m[1]), end: Math.max(Number(m[2]), Number(m[3])) };
    /* 第N-M节 / N-M节 */
    m = s.match(/第?\s*(\d{1,2})\s*[-–—~至]\s*(\d{1,2})\s*节/);
    if (m) return { start: Number(m[1]), end: Number(m[2]) };
    /* 第N节（单节） */
    m = s.match(/第\s*(\d{1,2})\s*节/);
    if (m) return { start: Number(m[1]), end: Number(m[1]) };
    return null;
  }

  function parseCell(text, day, start, end, maxWeeks) {
    /* 单元格典型内容（换行分隔），两种常见格式：
       A. 课程号-课程名[班号] / 教师 / 周次,星期X,N-M节 / 教室
       B. 课程名 / 周次 / 教室（简单网格）
       按行解析，逐行判断角色。 */
    const lines = String(text || '').split(/\r?\n/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!lines.length) return null;

    /* 以课表里写的节次为准（如「05-06(07)节」→ 5~7 节），覆盖按行位置推断的起止 */
    const own = detectPeriodFromCell(text);
    if (own) { start = own.start; end = own.end; }

    /* 周次行：含「N周」或「N-M周」的行（可能逗号分隔多段） */
    let weeksStr = null, weeksLineIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/\d+(?:-\d+)?周(?:[,，]\s*\d+(?:-\d+)?周)*/);
      if (m) { weeksStr = m[0]; weeksLineIdx = i; break; }
    }
    const wk = weeksStr ? D.parseWeeks(weeksStr, maxWeeks) : [];
    if (!wk.length) return null;

    /* 课程名：周次行之前的内容里，找含课程号或纯课程名的行 */
    let name = '';
    for (let i = 0; i < weeksLineIdx; i++) {
      const ln = lines[i];
      /* 去掉课程号前缀（8位数字-）和 [班号] */
      let cand = ln.replace(/^\s*\d{8}-/, '').replace(/\[\s*\d{1,3}\s*\]/g, '');
      cand = cand.replace(/[，,、].*$/, '').trim();
      if (cand && !/^\d+[-–—~]+\d+节?$/.test(cand)) { name = cand; break; }
    }
    if (!name) return null;

    /* 教师：周次行之前的、含逗号分隔人名的行；或周次行之前的非课程名行 */
    let teacher = '';
    for (let i = 0; i < weeksLineIdx; i++) {
      const ln = lines[i];
      if (/[，,]/.test(ln) && !/\d{8}-/.test(ln)) { teacher = ln.replace(/\s+/g, ''); break; }
    }

    /* 教室：周次行之后的行；若周次行本身含「N-M节,教室」则取节后内容 */
    let location = '';
    for (let i = weeksLineIdx; i < lines.length; i++) {
      const ln = lines[i];
      const lm = ln.match(/\d+-\d+节\s*[,，]?\s*(.+)$/);
      if (lm) {
        const cand = lm[1].trim();
        if (cand && cand !== '无' && cand !== '无教室' && cand !== '待定') { location = cand; break; }
      } else {
        const cand = ln.replace(/\s+/g, '');
        if (cand && !/\d+周/.test(cand) && !/星期/.test(cand) && !/\d+-\d+节/.test(cand) && cand !== '无') { location = cand; break; }
      }
    }
    if (!location) {
      /* 兜底：教室特征词开头 */
      for (let i = weeksLineIdx; i < lines.length; i++) {
        const m = lines[i].match(/(实|教|楼|馆|栋|区|层|场|园|珠)[A-Za-z0-9\u4e00-\u9fa5]*$/);
        if (m) { location = m[0]; break; }
      }
    }

    return { name, teacher, location, sessions: [{ day, start, end, weeks: wk }] };
  }

  /* --------------------- 横向周课表（教务导出 .xls） --------------------- */
  /* 某些教务系统导出「按周横向展开」的课表：每块覆盖 N 周，行=大节，列=周内星期，
     单元格里是多行文本「课程名[类型]\n教师\n周次-节次\n教室\n…」。
     例：`病理学[理论教学]\n金贺\n1-0102\n教学楼A503\n绪论` 中 `1-0102` = 第 1 周第 1、2 节。
     星期行是单字「一/二/三…」，非「星期一」；故标准 parseGrid 不适用，需专门解析。 */
  const H_DAY = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 7, '天': 7 };

  function hWeekPeriod(str) {
    const m = /^(\d+)-(\d+)$/.exec(String(str || '').trim());
    if (!m) return null;
    const digits = m[2];
    const periods = [];
    for (let i = 0; i < digits.length; i += 2) periods.push(Number(digits.slice(i, i + 2)));
    if (!periods.length) return null;
    return { week: Number(m[1]), start: Math.min(...periods), end: Math.max(...periods) };
  }

  function hParseBlock(lines) {
    const name = String(lines[0] || '').replace(/\[.*\]$/, '').trim();
    if (!name) return null;
    const teacher = String(lines[1] || '').trim();
    let wp = null, wpIdx = -1;
    for (let i = 1; i < lines.length; i++) {
      const w = hWeekPeriod(lines[i]);
      if (w) { wp = w; wpIdx = i; break; }
    }
    if (!wp) return null;
    let location = '';
    const cand = String(lines[wpIdx + 1] || '').trim();
    if (cand && /楼|室|场|馆|池|栋|操场/.test(cand)) location = cand;
    return { name, teacher, location, week: wp.week, start: wp.start, end: wp.end };
  }

  function hSplitBlocks(cell) {
    const lines = String(cell).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const blocks = [];
    let cur = null;
    for (const ln of lines) {
      if (/\[.+?\]/.test(ln) && /[\u4e00-\u9fa5]/.test(ln)) {
        if (cur) blocks.push(cur);
        cur = [ln];
      } else if (cur) {
        cur.push(ln);
      }
    }
    if (cur) blocks.push(cur);
    return blocks;
  }

  function parseWeekGrid(rows) {
    let dayCol = null;
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] || [];
      if (String(row[0] || '').trim() === '星期') {
        const map = {};
        for (let c = 1; c < row.length; c++) {
          const d = H_DAY[String(row[c] || '').trim()];
          if (d) map[c] = d;
        }
        if (Object.keys(map).length >= 7) { dayCol = map; break; }
      }
    }
    if (!dayCol) return [];

    const map = new Map();
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] || [];
      if (!/大节/.test(String(row[0] || ''))) continue;
      for (let c = 1; c < row.length; c++) {
        const day = dayCol[c];
        if (!day) continue;
        const cell = String(row[c] || '').trim();
        if (!cell) continue;
        for (const b of hSplitBlocks(cell)) {
          const p = hParseBlock(b);
          if (!p) continue;
          const key = p.name + '|' + day + '|' + p.start + '|' + p.end;
          if (!map.has(key)) {
            map.set(key, { name: p.name, teacher: p.teacher, location: p.location, sessions: [{ day, start: p.start, end: p.end, weeks: [] }] });
          }
          const m = map.get(key);
          if (!m.teacher && p.teacher) m.teacher = p.teacher;
          if (!m.location && p.location) m.location = p.location;
          if (!m.sessions[0].weeks.includes(p.week)) m.sessions[0].weeks.push(p.week);
        }
      }
    }
    return [...map.values()].map(c => ({
      name: c.name, teacher: c.teacher, location: c.location,
      sessions: c.sessions.map(s => ({ day: s.day, start: s.start, end: s.end, weeks: s.weeks.sort((a, b) => a - b) }))
    }));
  }

  /* ------------------------- 文件 → 文本 ------------------------- */
  function detectType(file) {
    const n = (file.name || '').toLowerCase();
    if (n.endsWith('.pdf')) return 'pdf';
    if (n.endsWith('.docx')) return 'docx';
    if (n.endsWith('.doc')) return 'doc';   // 老版 Word 二进制，mammoth 不支持，走友好提示
    if (n.endsWith('.xlsx') || n.endsWith('.xls')) return 'xlsx';
    if (n.endsWith('.txt') || n.endsWith('.text') || n.endsWith('.md') || n.endsWith('.csv')) return 'text';
    return '';
  }

  function bufToText(arrayBuffer) {
    return new TextDecoder('utf-8').decode(arrayBuffer);
  }

  /* pdf.js 处理中文 PDF 时，如果字体是未内嵌的 STSong-Light + UniGB-UCS2-H 这类
     预定义 CMap（iText / 教务系统常见），需要额外加载 CMap 映射表才能把字形还原成文字；
     否则 getTextContent 返回空数组，看起来像「没识别出课程」。
     CMap 文件放在 assets/js/vendor/cmaps/；单文件版由 build.js 内联到 PDFJS_CMAP_DATA。 */
  function cMapBaseUrl() {
    try {
      if (global.location && /^https?:/.test(global.location.href || '')) {
        return new URL('assets/js/vendor/cmaps/', global.location.href).href;
      }
    } catch (e) { /* 回退相对路径 */ }
    return 'assets/js/vendor/cmaps/';
  }

  /* pdf.js 会用 new 构造它，并调用实例的 fetch({ name }) */
  function SakuraCMapReaderFactory(opts) {
    this.baseUrl = (opts && opts.baseUrl) || cMapBaseUrl();
    this.isCompressed = !opts || opts.isCompressed !== false;
  }
  SakuraCMapReaderFactory.prototype.fetch = async function (req) {
    const name = req && req.name;
    const inline = global.PDFJS_CMAP_DATA && name && global.PDFJS_CMAP_DATA[name];
    if (inline) {
      const bin = global.atob(inline);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { cMapData: bytes, compressionType: 1 }; /* 1 = BINARY (.bcmap) */
    }
    const base = this.baseUrl || cMapBaseUrl();
    const res = await global.fetch(base + name + '.bcmap');
    if (!res.ok) throw new Error('CMap ' + name + ' 加载失败（HTTP ' + res.status + '）');
    return { cMapData: new Uint8Array(await res.arrayBuffer()), compressionType: 1 };
  };

  async function extractPdf(arrayBuffer) {
    const pdfjs = global.pdfjsLib;
    if (!pdfjs) throw new Error('PDF 解析组件没加载');
    if (global.PDFJS_WORKER_SRC && !pdfjs.GlobalWorkerOptions.workerSrc) {
      try {
        const blob = new Blob([global.PDFJS_WORKER_SRC], { type: 'text/javascript' });
        pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
      } catch (e) { /* 走主线程 */ }
    }
    const pdf = await pdfjs.getDocument({
      data: arrayBuffer,
      cMapUrl: cMapBaseUrl(),
      cMapPacked: true,
      CMapReaderFactory: SakuraCMapReaderFactory
    }).promise;
    const items = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      content.items.forEach(it => {
        const str = String(it.str || '');
        if (!str.trim()) return;
        const tr = it.transform || [];
        let x = Number(tr[4]) || 0;
        let y = Number(tr[5]) || 0;
        /* 用 viewport 变换把 /Rotate 90 这类旋转页面统一成「x 向右、y 向上」，
           否则按列重建时行列会颠倒；未旋转页面与原来的坐标完全一致 */
        try {
          const tx = pdfjs.Util.transform(viewport.transform, tr);
          x = Number(tx[4]) || 0;
          y = viewport.height - (Number(tx[5]) || 0);
        } catch (e) { /* 保持原始坐标 */ }
        items.push({ str, x, y, page: i });
      });
    }
    if (!items.length) {
      throw new Error('PDF 里没有可提取的文字（可能是扫描图片，或字体缺少编码映射）');
    }
    /* 用坐标重建阅读顺序：按 y 聚类成视觉行（PDF 坐标 y 向上），行内按 x 排序，行间换行 */
    const text = pdfItemsToText(items);
    return { text, items };
  }

  /* 把带坐标的 PDF 文本项重建成可读文本：
     y 相邻的归为同一视觉行，行内按 x 排序；
     同一行内相邻项若属于同一「词」则直接拼接（中文/数字逐字拆分要还原），
     词与词之间用空格隔开（靠 x 间距判断）。 */
  function pdfItemsToText(items) {
    const list = (items || []).slice().sort((a, b) => (a.page - b.page) || (b.y - a.y) || (a.x - b.x));
    const lines = []; // 每行 { y, cells:[{str,x,w}] }
    const ROW_TOL = 4; // 同一视觉行的 y 波动容差
    for (const it of list) {
      let row = null;
      for (let i = lines.length - 1; i >= 0 && i >= lines.length - 3; i--) {
        if (lines[i].page === it.page && Math.abs(lines[i].y - it.y) <= ROW_TOL) { row = lines[i]; break; }
      }
      if (!row) { row = { page: it.page, y: it.y, cells: [] }; lines.push(row); }
      row.cells.push(it);
    }
    /* 每行按 x 排序，估算每个 item 的宽度，据此决定拼接还是空格 */
    const out = [];
    for (const row of lines) {
      row.cells.sort((a, b) => a.x - b.x);
      let line = '';
      let prevEnd = null;
      for (const c of row.cells) {
        const w = estimateWidth(c.str);
        const gap = prevEnd == null ? 999 : c.x - prevEnd;
        /* 字间距小于半个字符宽 → 属于同一词，直接拼接；否则加空格 */
        if (prevEnd != null && gap > 1.6) line += ' ';
        line += c.str;
        prevEnd = c.x + w;
      }
      out.push(line.trim());
    }
    return out.join('\n');
  }

  /* 粗略估算文本片段宽度（PDF 单位），用于判断词间距 */
  function estimateWidth(str) {
    let w = 0;
    for (const ch of String(str)) {
      const code = ch.codePointAt(0);
      if (ch >= '0' && ch <= '9') w += 6.5;
      else if (/[a-zA-Z]/.test(ch)) w += 7;
      else w += 10; // 中文/全角
    }
    return w;
  }

  async function extractDocx(arrayBuffer) {
    if (!global.mammoth) throw new Error('Word 解析组件没加载');
    const r = await global.mammoth.extractRawText({ arrayBuffer });
    return r.value || '';
  }

  function extractXlsx(arrayBuffer) {
    if (!global.XLSX) throw new Error('Excel 解析组件没加载');
    const wb = global.XLSX.read(arrayBuffer, { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows = global.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
    return { rows, text: rows.map(r => r.map(c => (c == null ? '' : String(c))).join(' ')).join('\n') };
  }

  /* ------------------------- 节次时间识别 ------------------------- */
  /* 从导入文本里提取「HH:MM–HH:MM」这类时间区间，识别出课表内部写的节次时间表。
     至少识别到 5 节才视为有效；否则返回 null（由调用方回退默认节次）。 */
  function detectSectionTimes(text) {
    const t = String(text || '');
    const re = /(\d{1,2}):(\d{2})\s*[-–—~～至]\s*(\d{1,2}):(\d{2})/g;
    const found = [];
    let m;
    while ((m = re.exec(t))) {
      const s = +m[1] * 60 + +m[2];
      const e = +m[3] * 60 + +m[4];
      if (e > s && e - s <= 180) {
        found.push({
          start: String(m[1]).padStart(2, '0') + ':' + m[2],
          end: String(m[3]).padStart(2, '0') + ':' + m[4],
          startMin: s
        });
      }
    }
    const seen = new Set();
    const uniq = found.filter(x => {
      const k = x.start + '-' + x.end;
      if (seen.has(k)) return false;
      seen.add(k); return true;
    }).sort((a, b) => a.startMin - b.startMin);
    if (uniq.length < 5) return null;
    return uniq.map((x, i) => ({ no: i + 1, start: x.start, end: x.end }));
  }

  /* ------------------------- 学期日期识别 ------------------------- */
  /* 从导入文本里找「学期开始 / 结束」日期；找不到返回 null */
  function detectTermDates(text) {
    const t = String(text || '');
    const dates = [];
    const re = /(20\d{2})\s*[年\-\/\.]\s*(\d{1,2})\s*[月\-\/\.]\s*(\d{1,2})日?/g;
    let m;
    while ((m = re.exec(t))) {
      const y = +m[1], mo = +m[2], d = +m[3];
      if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) continue;
      /* 打印 / 导出 / 生成时间不是学期日期（教务 PDF 页脚常见「打印时间:2026-12-21」） */
      const before = t.slice(Math.max(0, m.index - 14), m.index);
      if (/(打印|导出|生成|制表|下载)\s*时间?\s*[:：]?\s*$/.test(before)) continue;
      dates.push({ y, mo, d, idx: m.index });
    }
    if (!dates.length) return { start: null, end: null };
    const fmt = x => x ? x.y + '-' + String(x.mo).padStart(2, '0') + '-' + String(x.d).padStart(2, '0') : null;
    const near = kw => {
      const k = t.search(kw);
      if (k < 0) return null;
      return dates.reduce((best, dd) => Math.abs(dd.idx - k) < Math.abs((best || dd).idx - k) ? dd : best, null);
    };
    const start = near(/开学|学期开始|开始日期|起始|第\s*1\s*周|开课/) || dates[0];
    const end = near(/学期结束|结束日期|放假|结课|教学周|第\s*\d+\s*周.*结束/) || (dates.length > 1 ? dates[dates.length - 1] : null);
    return { start: fmt(start), end: fmt(end) };
  }

  /* ------------------------- 图片识别（视觉大模型返回 JSON） ------------------------- */

  function normTime(v) {
    const m = String(v == null ? '' : v).trim().match(/^(\d{1,2}):(\d{1,2})$/);
    if (!m) return '';
    const h = Number(m[1]);
    const mi = Number(m[2]);
    if (h > 23 || mi > 59) return '';
    return String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0');
  }

  /** 规范化模型返回的节次时间表；不足 2 节视为没给（返回 null） */
  function normalizeSections(raw) {
    if (!Array.isArray(raw)) return null;
    const out = [];
    raw.forEach(x => {
      const s = x && (x.start || x.startTime || x.begin);
      const e = x && (x.end || x.endTime || x.finish);
      const start = normTime(s);
      const end = normTime(e);
      if (start && end) out.push({ no: out.length + 1, start, end });
    });
    return out.length >= 2 ? out.slice(0, 20) : null;
  }

  function visionPrompt(totalWeeks) {
    const maxWeeks = Math.max(1, Math.min(30, Number(totalWeeks) || 18));
    return [
      '你是课程表识别器。用户会给一张课程表图片（截图或拍照）。只输出一个 JSON 对象，不要 markdown、不要解释。',
      'JSON 结构：',
      '{"courses":[{"name":"课程名","teacher":"教师","location":"上课地点","sessions":[{"day":1,"start":1,"end":2,"weeks":[1,2,3]}]}],"sections":[{"start":"08:00","end":"08:45"}],"term":{"startDate":"2026-09-07"},"warnings":["不确定的地方"]}',
      '规则：',
      '1. day：1=周一 … 7=周日。',
      '2. start/end：节次编号，从 1 开始。图片若只写具体时间（如 08:00-09:40），请换算成节次编号。',
      '3. sections：图片里有节次时间列/时间表时，按第 1 节到最后一节的顺序完整输出；没有就输出 []。',
      '4. weeks：周次整数数组。"1-16周"→[1,2,...,16]；"单周"取奇数；"双周"取偶数；看不到周次用 1-' + maxWeeks + '。',
      '5. teacher / location 看不清就留空字符串，不要编造。',
      '6. term.startDate：只有图片明确写了开学日期才填 YYYY-MM-DD，否则留空。',
      '7. 同一门课的多个时间段合并到同一个 sessions 数组里。',
      '8. warnings 用中文简短列出不确定或漏掉的内容，没有就给空数组。'
    ].join('\n');
  }

  /** 解析视觉模型返回的课表 JSON，做边界规范化 */
  function parseTimetableJson(text, totalWeeks) {
    const weeksMax = Math.max(30, Number(totalWeeks) || 18);
    const defWeeks = Math.max(1, Math.min(weeksMax, Number(totalWeeks) || 18));
    let obj = null;
    try {
      obj = JSON.parse(String(text || '').trim());
    } catch (e) {
      const m = String(text || '').match(/\{[\s\S]*\}/);
      if (m) { try { obj = JSON.parse(m[0]); } catch (e2) { obj = null; } }
    }
    if (!obj || typeof obj !== 'object') throw new Error('模型没有返回可解析的课表');
    if (!Array.isArray(obj.courses)) throw new Error('返回内容里没有 courses');

    /* 先按原始节次解析，判断作息表能不能覆盖所有课程，再决定采不采用它 */
    const raw = [];
    obj.courses.forEach(c => {
      if (!c || typeof c !== 'object') return;
      const name = String(c.name || c.course || c.title || '').trim();
      if (!name) return;
      const sessions = (Array.isArray(c.sessions) ? c.sessions : []).map(s => {
        if (!s || typeof s !== 'object') return null;
        const day = Math.min(7, Math.max(1, Math.round(Number(s.day) || 1)));
        let start = Math.round(Number(s.start));
        let end = Math.round(Number(s.end));
        if (!isFinite(start) || start < 1) start = 1;
        if (!isFinite(end) || end < start) end = start;
        let weeks = D.parseWeeks(s.weeks == null ? ('1-' + defWeeks) : s.weeks, weeksMax);
        if (!weeks.length) weeks = D.parseWeeks('1-' + defWeeks, weeksMax);
        return {
          day, start, end, weeks,
          location: String(s.location || '').trim(),
          teacher: String(s.teacher || '').trim()
        };
      }).filter(Boolean);
      if (!sessions.length) return;
      raw.push({
        name,
        teacher: String(c.teacher || '').trim(),
        location: String(c.location || '').trim(),
        note: String(c.note || '').trim(),
        sessions
      });
    });
    if (!raw.length) throw new Error('没有识别出课程，换一张更清楚的图片试试');

    const warnings = Array.isArray(obj.warnings)
      ? obj.warnings.map(w => String(w || '').trim()).filter(Boolean).slice(0, 5)
      : [];

    let sections = normalizeSections(obj.sections);
    const maxEnd = raw.reduce((m, c) => c.sessions.reduce((n, s) => Math.max(n, s.end), m), 0);

    /* 作息表只到第 N 节、课程却排到更后面：时间表不完整，宁可用默认节次 */
    if (sections && maxEnd > sections.length) {
      warnings.unshift('图片里的作息时间只到第 ' + sections.length + ' 节，已改用默认节次');
      sections = null;
    }

    const maxSec = sections ? sections.length : 20;
    const courses = raw.map(c => ({
      name: c.name,
      teacher: c.teacher,
      location: c.location,
      note: c.note,
      sessions: c.sessions.map(s => ({
        ...s,
        start: Math.min(maxSec, s.start),
        end: Math.min(maxSec, Math.max(s.start, s.end))
      }))
    }));

    let term = null;
    if (obj.term && typeof obj.term === 'object') {
      const start = String(obj.term.startDate || obj.term.start || '').trim();
      const end = String(obj.term.endDate || obj.term.end || '').trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(start)) {
        term = { start, end: /^\d{4}-\d{2}-\d{2}$/.test(end) ? end : '' };
      }
    }

    return { courses, sections, term, warnings };
  }

  /* ------------------------- 图片 OCR（安卓原生 ML Kit 文字行 + 坐标） ------------------------- */
  /* 输入：{ width, height, lines: [{ t, x, y, w, h }] }（ML Kit 返回的每行文字与像素坐标）。
     思路：用表头「星期X」的 x 坐标定星期列，左侧节次标签定节次行，把文字行按坐标归到格子
     （同列内相邻文字按 y 间距聚成课程块），再解析出课程名 / 教师 / 周次 / 教室。 */
  const OCR_CN = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };

  function ocrCnNum(s) {
    const t = String(s || '');
    if (!t) return 0;
    if (/^\d+$/.test(t)) return Number(t);
    const idx = t.indexOf('十');
    if (idx >= 0) {
      const a = idx === 0 ? 1 : (OCR_CN[t[idx - 1]] || 0);
      const b = idx === t.length - 1 ? 0 : (OCR_CN[t[idx + 1]] || 0);
      return a * 10 + b;
    }
    let n = 0;
    for (const ch of t) n = n * 10 + (OCR_CN[ch] || 0);
    return n;
  }

  /* 清理 OCR 行两端的竖线、货币符号等噪声，并把「1-16 周」里的空格去掉 */
  function ocrClean(s) {
    return String(s || '').replace(/\s+/g, ' ').trim()
      .replace(/^[|｜丨¦$¢£¥'"“”‘’`~_=+*•·\-\s]+/, '')
      .replace(/[|｜丨¦/\\,，;；:：~_=+*•·\-\s]+$/, '')
      .replace(/(\d)\s*周/g, '$1周')
      .trim();
  }

  /* 节次标签：宽松模式兼容「第1-2节」被认成「1-25」「3-45」「$7-85」「9-105」这类把「节」认成 5/6/8/9 的情况 */
  function ocrPeriodOf(text, loose) {
    let s = String(text || '').replace(/\s+/g, '');
    if (!s) return null;
    if (loose) s = s.replace(/^[^\d一二三四五六七八九十第]+/, '');
    let m = s.match(/^第?(\d{1,3})[-–—~至](\d{1,3})节?$/);
    if (m) {
      let a = +m[1], b = +m[2];
      if (loose && b > 20 && /[5689]$/.test(String(b))) {
        const nb = Math.floor(b / 10);
        if (nb >= a && nb <= 20) b = nb;
      }
      if (a >= 1 && b >= a && b <= 20) return { start: a, end: b };
    }
    m = s.match(/^第?(\d{1,3})节?$/);
    if (m) {
      let a = +m[1];
      if (loose && a > 20 && /[5689]$/.test(String(a))) {
        const na = Math.floor(a / 10);
        if (na >= 1 && na <= 20) a = na;
      }
      if (a >= 1 && a <= 20) return { start: a, end: a };
    }
    m = s.match(/^第?([一二三四五六七八九十]{1,3})(?:[-–—~至]([一二三四五六七八九十]{1,3}))?节$/);
    if (m) {
      const a = ocrCnNum(m[1]), b = m[2] ? ocrCnNum(m[2]) : a;
      if (a >= 1 && b >= a && b <= 20) return { start: a, end: b };
    }
    return null;
  }

  function ocrDayTokens(line) {
    const t = String(line.t || '');
    const out = [];
    const re = /(?:[星呈是]期|周)\s*([一二三四五六日天1-7])/g;
    let m;
    while ((m = re.exec(t))) {
      const ch = m[1];
      const day = ch === '日' || ch === '天' ? 7 : /^[1-7]$/.test(ch) ? Number(ch) : ({ '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6 }[ch] || 0);
      if (!day) continue;
      const len = Math.max(1, t.length);
      out.push({ day, cx: line.x + line.w * ((m.index + m[0].length / 2) / len) });
    }
    return out;
  }

  function ocrNoise(t) {
    const s = String(t || '').trim();
    if (!s) return true;
    if (/^(今天|明天|昨天|返回|周视图|月视图|日视图|设置|添加|分享|本周|下周|上周|第\s*\d+\s*周)$/.test(s)) return true;
    if (/^\d{1,2}月\d{1,2}日$/.test(s) || /^\d{1,2}[/.]\d{1,2}$/.test(s)) return true;
    if (/^\d{1,2}:\d{2}(?:\s*[-–—~]\s*\d{1,2}:\d{2})?$/.test(s)) return true;
    if (/^20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(s)) return true;
    return false;
  }

  /* 地点特征词，或「教A-101 / A101 / 一教205」这类房间号（纯数字开头的不算，避免把周次 1-16 当成教室） */
  const ocrIsLoc = s => {
    const t = String(s || '');
    return /(楼|室|场|馆|栋|机房|操场|泳池|校区)/.test(t) ||
      /^[A-Za-z\u4e00-\u9fa5][A-Za-z\u4e00-\u9fa5]{0,4}[- ]?[A-Za-z]?\d{2,4}[A-Za-z]?$/.test(t);
  };

  /* 单个格子（多行文字）→ 一门课；周次缺失时默认全学期（带 _inferredWeeks 标记） */
  function parseOcrCell(text, day, start, end, totalWeeks) {
    const lines = String(text || '').split(/\r?\n/)
      .map(ocrClean)
      .filter(s => s && !ocrNoise(s));
    if (!lines.length) return null;
    const isPeriod = s => /^第?\d{1,2}(?:\s*[-–—~至]\s*\d{1,2})?节$/.test(s);
    const isTag = s => /^(理论教学|实验教学|体育教学|实践教学|理论|实验|体育|必修|选修|考试|考查|考查课|考试课|公选|专选|任选)$/.test(s);
    const isTeacherLike = s => /^[\u4e00-\u9fa5·]{2,4}(?:[、,，]\s*[\u4e00-\u9fa5·]{2,4})*$/.test(s) && !ocrIsLoc(s) && !isTag(s);
    const isParity = s => /^[（(]?\s*[单双]\s*周?\s*[)）]?$/.test(s);
    const roomLike = s => ocrIsLoc(s);

    /* 周次行：N-M周 / 1-16（丢了「周」）/ 1-16F（「周」被认成 F）/ 全学期 / 单周·双周 */
    let weeks = null, wkIdx = -1, wkPre = '', wkPost = '', inferred = false;
    for (let i = 0; i < lines.length; i++) {
      const s = lines[i];
      if (isPeriod(s)) continue;
      let m = s.match(/(?:第)?\s*\d+(?:\s*[-–—~至]\s*\d+)?\s*周(?:\s*[、,，]\s*\d+(?:\s*[-–—~至]\s*\d+)?\s*周)*(?:\s*[、,，]?\s*[（(]?\s*[单双]\s*周?\s*[)）]?)?/);
      if (m) {
        const w = D.parseWeeks(m[0], totalWeeks);
        if (w.length) {
          weeks = w; wkIdx = i;
          wkPre = s.slice(0, m.index).trim();
          wkPost = s.slice(m.index + m[0].length).trim();
          break;
        }
      }
      m = s.match(/^(?:第)?\s*\d{1,2}\s*[-–—~至]\s*\d{1,2}\s*[Ff]?\s*(?:[（(]?\s*[单双]\s*周?\s*[)）]?)?$/);
      if (m) {
        const w = D.parseWeeks(m[0].replace(/[Ff]\s*$/, ''), totalWeeks);
        if (w.length) { weeks = w; wkIdx = i; break; }
      }
      if (/^(全|全部|全学期|全周)$/.test(s)) {
        weeks = Array.from({ length: Math.max(1, totalWeeks) }, (_, k) => k + 1);
        wkIdx = i; break;
      }
    }
    if (!weeks || !weeks.length) {
      /* 只有「单周 / 双周」一行：按奇偶取全学期 */
      const pi = lines.findIndex(isParity);
      if (pi >= 0) {
        const odd = /单/.test(lines[pi]);
        weeks = Array.from({ length: Math.max(1, totalWeeks) }, (_, k) => k + 1).filter(n => (n % 2 === 1) === odd);
        wkIdx = pi;
      }
    }
    if (!weeks || !weeks.length) {
      weeks = Array.from({ length: Math.max(1, totalWeeks) }, (_, k) => k + 1);
      inferred = true;
    }

    /* 周次行前后拆成 head / tail：head = 课名 + 教师（+ 可能的地点），tail = 地点 / 教师 */
    const head = [], tail = [];
    lines.forEach((s, i) => {
      if (i === wkIdx || isPeriod(s) || isTag(s)) return;
      if (wkIdx < 0 || i < wkIdx) head.push(s); else tail.push(s);
    });
    if (wkPre && !isPeriod(wkPre)) head.push(wkPre);
    if (wkPost) tail.unshift(wkPost);

    const stripTeacher = s => s.replace(/^(任课)?(老师|教师)[:：]?\s*/, '');
    const stripLoc = s => s.replace(/^(地点|教室|上课地点)[:：]?\s*/, '');
    let name = '', teacher = '', location = '';
    const items = [];
    head.forEach(s => {
      if (/^(任课)?(老师|教师)[:：]/.test(s)) { if (!teacher) teacher = stripTeacher(s); return; }
      if (/^(地点|教室|上课地点)[:：]/.test(s)) { if (!location) location = stripLoc(s); return; }
      if (s.charAt(0) === '@') { if (!location) location = s.slice(1).trim(); return; }
      const at = s.indexOf('@');
      if (at > 0) { items.push(s.slice(0, at).trim()); if (!location) location = s.slice(at + 1).trim(); return; }
      items.push(s);
    });
    /* 末尾的地点样式行（楼/室/场… 或 教A-101 这类房间号）先摘出来 */
    if (items.length >= 2 && !isTeacherLike(items[items.length - 1]) && roomLike(items[items.length - 1])) {
      const loc = items.pop();
      if (!location) location = loc;
    }
    /* 多行课名：周次行前的最后一行若像人名（2-4 个汉字）就当教师，其余行并回课名 */
    if (items.length >= 2 && isTeacherLike(items[items.length - 1])) {
      if (items.length === 3 && items[0].length <= 4 && isTeacherLike(items[1]) && items[1].length <= 3) {
        name = items[0];
        teacher = teacher || (items[1] + '、' + items[2]);
      } else {
        teacher = teacher || items[items.length - 1];
        name = items.slice(0, -1).join('');
      }
    } else {
      name = items.join('');
    }
    if (!name) {
      /* 整个格子都是地点样式的行：拿第一行当课名，避免整块被丢掉 */
      name = head[0] || tail[0] || '';
      if (location === name) location = '';
    }
    if (!name) return null;
    name = name.replace(/^\s*\d{8}-/, '').replace(/\[\s*\d{1,3}\s*\]/g, '')
      .replace(/\s*\[(理论教学|实验教学|体育教学|实践教学|理论|实验|体育|必修|选修|考试|考查|公选|专选|任选)\]$/g, '').trim();
    if (!name) return null;

    /* 周次行之后：地点 / 教师（像人名的优先当教师） */
    tail.forEach(s => {
      if (!s || isPeriod(s) || isTag(s) || isParity(s)) return;
      if (/^(任课)?(老师|教师)[:：]/.test(s)) { if (!teacher) teacher = stripTeacher(s); return; }
      if (/^(地点|教室|上课地点)[:：]/.test(s)) { if (!location) location = stripLoc(s); return; }
      if (s.charAt(0) === '@') { if (!location) location = s.slice(1).trim(); return; }
      if (!teacher && isTeacherLike(s)) { teacher = s; return; }
      if (!location) { location = s; return; }
    });
    if (location) location = stripLoc(location);
    if (/^(不用场地|无需场地|无需教室|无|暂无|无教室|待定)$/.test(location)) location = '';
    if (location === name) location = '';
    return { name, teacher, location, sessions: [{ day, start, end, weeks }], _inferredWeeks: inferred };
  }

  function parseOcrTimetable(ocr, totalWeeks) {
    const total = Math.max(1, Math.min(30, Number(totalWeeks) || 18));
    const maxWeeks = Math.max(30, total);
    const warnings = [];
    const raw = ocr && Array.isArray(ocr.lines) ? ocr.lines : [];
    const lines = raw.map(l => {
      const rawT = l && (l.t != null ? l.t : l.text);
      const t = ocrClean(rawT == null ? '' : rawT);
      const x = Number(l && l.x) || 0;
      const y = Number(l && l.y) || 0;
      const w = Math.max(0, Number(l && l.w) || 0);
      const h = Math.max(1, Number(l && l.h) || 1);
      return { t, x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
    }).filter(l => l.t);
    if (lines.length < 4) {
      return { courses: [], sections: null, term: null, warnings: ['图片里没识别到足够的文字，换一张更清晰的课表截图试试。'] };
    }
    const allText = lines.map(l => l.t).join('\n');
    const medH = (() => { const a = lines.map(l => l.h).sort((x, y) => x - y); return a[Math.floor(a.length / 2)] || 20; })();
    const width = Number(ocr && ocr.width) || Math.max(...lines.map(l => l.x + l.w), 1);
    const height = Number(ocr && ocr.height) || Math.max(...lines.map(l => l.y + l.h), 1);

    /* 表头：优先找含多个「星期X」的一行；否则找同一高度上的多个单日标签 */
    let header = null, best = [];
    lines.forEach(l => {
      const toks = ocrDayTokens(l);
      if (toks.length > best.length) { best = toks; header = l; }
    });
    let dayCols = [], headerBottom = 0;
    if (best.length >= 3 && header) {
      dayCols = best.slice().sort((a, b) => a.cx - b.cx);
      headerBottom = header.y + header.h;
    } else {
      const cands = lines.filter(l => /^(?:[星呈是]期|周)[一二三四五六日天1-7]$/.test(l.t.replace(/\s+/g, '')));
      if (cands.length >= 3) {
        const ys = cands.map(l => l.cy).sort((a, b) => a - b);
        const y0 = ys[Math.floor(ys.length / 2)];
        const near = cands.filter(l => Math.abs(l.cy - y0) <= medH * 1.5);
        const dayMap = new Map();
        near.forEach(l => { const tk = ocrDayTokens(l)[0]; if (tk && !dayMap.has(tk.day)) dayMap.set(tk.day, { day: tk.day, cx: l.cx }); });
        dayCols = [...dayMap.values()].sort((a, b) => a.cx - b.cx);
        headerBottom = Math.max(...near.map(l => l.y + l.h));
      }
    }
    if (dayCols.length < 2) {
      const courses = parseTimetableText(allText, maxWeeks);
      if (!courses.length) warnings.push('没识别到星期表头，尽量用包含「星期一…星期日」的完整课表截图。');
      const term0 = detectTermDates(allText);
      return { courses, sections: detectSectionTimes(allText), term: term0 && term0.start ? term0 : null, warnings };
    }
    const uniqDays = [];
    dayCols.forEach(d => { if (!uniqDays.some(x => x.day === d.day)) uniqDays.push(d); });
    dayCols = uniqDays;

    const centers = dayCols.map(d => d.cx);
    const gaps = [];
    for (let i = 1; i < centers.length; i++) gaps.push(centers[i] - centers[i - 1]);
    gaps.sort((a, b) => a - b);
    const step = gaps[Math.floor(gaps.length / 2)] || (width / dayCols.length);
    const leftEdge = Math.max(0, centers[0] - step / 2);
    const cols = dayCols.map((d, i) => ({
      day: d.day,
      l: i === 0 ? leftEdge : (centers[i - 1] + centers[i]) / 2,
      r: i === dayCols.length - 1 ? Math.max(width, centers[i] + step / 2) : (centers[i] + centers[i + 1]) / 2
    }));

    /* 左侧节次标签（在第一条星期列左边） */
    const rowLabels = [];
    lines.forEach(l => {
      if (l.cy <= headerBottom || l.cx >= leftEdge) return;
      const p = ocrPeriodOf(l.t, true);
      if (p) rowLabels.push({ cy: l.cy, start: p.start, end: p.end });
    });
    rowLabels.sort((a, b) => a.cy - b.cy);
    const rows = [];
    rowLabels.forEach(r => {
      const last = rows[rows.length - 1];
      if (last && Math.abs(r.cy - last.cy) <= medH * 0.8) return;
      rows.push({ cy: r.cy, start: r.start, end: r.end });
    });
    const hasRows = rows.length > 0;
    const bands = [];
    rows.forEach((r, i) => {
      const top = i === 0 ? headerBottom : (rows[i - 1].cy + r.cy) / 2;
      const bottom = i === rows.length - 1 ? height : (r.cy + rows[i + 1].cy) / 2;
      bands.push({ top, bottom, start: r.start, end: r.end });
    });

    /* 按星期列归集文字行（跳过表头、左侧节次列、日期/周次等噪声） */
    const colLines = cols.map(() => []);
    lines.forEach(l => {
      if (l.cy <= headerBottom || ocrNoise(l.t)) return;
      if (l.cx < leftEdge) return;
      for (let i = 0; i < cols.length; i++) {
        if (l.cx >= cols[i].l && l.cx < cols[i].r) { colLines[i].push(l); break; }
      }
    });

    /* 同列内按 y 间距聚成课程块；同一块里有多门课（多个周次行）时再拆 */
    const hasWeeksLine = s => /\d+\s*周/.test(s) || /^(全|全部|全学期|全周)$/.test(s) || /^\d{1,2}\s*[-–—~至]\s*\d{1,2}\s*[Ff]?\s*(?:[（(]?\s*[单双]\s*周?\s*[)）]?)?$/.test(s) || /^[（(]?\s*[单双]\s*周?\s*[)）]?$/.test(s);
    const blocks = [];
    cols.forEach((col, ci) => {
      const list = colLines[ci].slice().sort((a, b) => a.cy - b.cy || a.x - b.x);
      let cur = [];
      const flush = () => {
        if (!cur.length) return;
        const cellTop = cur[0].y;
        const parts = [];
        let part = [];
        for (let i = 0; i < cur.length; i++) {
          const ln = cur[i];
          const restHasWeeks = cur.slice(i).some(x => hasWeeksLine(x.t));
          const curHasWeeks = part.some(x => hasWeeksLine(x.t));
          if (curHasWeeks && restHasWeeks && !ocrIsLoc(ln.t) && ln.t.charAt(0) !== '@') {
            if (part.length) parts.push(part);
            part = [];
          }
          part.push(ln);
        }
        if (part.length) parts.push(part);
        parts.forEach(p => {
          if (!p.length) return;
          const top = Math.min(...p.map(x => x.y));
          const bottom = Math.max(...p.map(x => x.y + x.h));
          blocks.push({ day: col.day, lines: p, top, bottom, cellTop });
        });
        cur = [];
      };
      list.forEach(l => {
        const last = cur[cur.length - 1];
        if (last && (l.y - (last.y + last.h)) > medH * 0.9) flush();
        cur.push(l);
      });
      flush();
    });

    let bandMode = hasRows;
    if (!bands.length) {
      /* 没有节次列：按所有课程块的中心 y 聚成行，顺序映射成 1-2、3-4… 节（并提示核对） */
      const cs = blocks.map(b => (b.top + b.bottom) / 2).sort((a, b) => a - b);
      const rowY = [];
      cs.forEach(y => { if (!rowY.length || y - rowY[rowY.length - 1] > medH * 1.5) rowY.push(y); });
      rowY.forEach((y, i) => bands.push({ cy: y, start: i * 2 + 1, end: i * 2 + 2 }));
      bandMode = false;
      if (blocks.length) warnings.push('没识别到左侧节次列，按行顺序推断节次，请导入后核对。');
    }

    const parsed = [];
    let skipped = 0, inferred = 0;
    blocks.forEach(b => {
      const cy = (b.top + b.bottom) / 2;
      let start = 1, end = 2;
      if (bandMode) {
        /* 用课程块顶部（文字一般顶对齐在格子里）定位行带，避免多行文字块底部越过下一行中线被误判成跨节 */
        const probe = (b.cellTop != null ? b.cellTop : b.top) + medH * 0.6;
        let bi = bands.findIndex(bd => probe >= bd.top && probe < bd.bottom);
        if (bi < 0) {
          let bestD = Infinity; bi = 0;
          bands.forEach((bd, i) => { const dd = Math.abs((bd.top + bd.bottom) / 2 - probe); if (dd < bestD) { bestD = dd; bi = i; } });
        }
        let lastBi = bi;
        for (let k = bi + 1; k < bands.length; k++) {
          const bd = bands[k];
          const ov = Math.min(b.bottom, bd.bottom) - Math.max(b.top, bd.top);
          if (ov > (bd.bottom - bd.top) * 0.45) lastBi = k; else break;
        }
        start = bands[bi].start; end = bands[lastBi].end;
      } else {
        let bi = 0, bestD = Infinity;
        bands.forEach((bd, i) => { const dd = Math.abs(bd.cy - cy); if (dd < bestD) { bestD = dd; bi = i; } });
        start = bands[bi].start; end = bands[bi].end;
      }
      const text = b.lines.slice().sort((a, b2) => a.y - b2.y || a.x - b2.x).map(x => x.t).join('\n');
      const own = detectPeriodFromCell(text);
      if (own) { start = own.start; end = own.end; }
      let info = parseOcrCell(text, b.day, start, end, total);
      if (!info) info = parseCell(text, b.day, start, end, total);
      if (!info) { skipped++; return; }
      if (info._inferredWeeks) inferred++;
      parsed.push(info);
    });

    const map = new Map();
    parsed.forEach(c => {
      let m = map.get(c.name);
      if (!m) { m = { name: c.name, teacher: c.teacher || '', location: c.location || '', sessions: [] }; map.set(c.name, m); }
      if (!m.teacher && c.teacher) m.teacher = c.teacher;
      if (!m.location && c.location) m.location = c.location;
      c.sessions.forEach(s => {
        const dup = m.sessions.some(x => x.day === s.day && x.start === s.start && x.end === s.end && x.weeks.join(',') === s.weeks.join(','));
        if (!dup) m.sessions.push({ day: s.day, start: s.start, end: s.end, weeks: s.weeks, location: s.location || '', teacher: s.teacher || '' });
      });
    });
    const courses = [...map.values()].filter(c => c.sessions.length);
    if (!courses.length) warnings.push('没识别出课程：尽量用清晰、正对、包含完整星期与节次的课表截图。');
    else {
      if (skipped) warnings.push('有 ' + skipped + ' 个课程块没认出周次/课名，已跳过。');
      if (inferred) warnings.push('有 ' + inferred + ' 门课没写周次，已默认全学期，导入后请核对。');
    }
    const term = detectTermDates(allText);
    return { courses, sections: detectSectionTimes(allText), term: term && term.start ? term : null, warnings };
  }

  /* ------------------------- 主入口 ------------------------- */
  async function importFile(file, totalWeeks) {
    const type = detectType(file);
    if (!type) throw new Error('只支持 PDF / Word / Excel / 文本文件');
    const buf = await file.arrayBuffer();
    let courses = [];
    let text = '';
    let sections = null;
    if (type === 'pdf') {
      const r = await extractPdf(buf);
      text = r.text;
      /* 教务 PDF 网格（课程格里写「(N-M节)周次/场地/教师」）优先；再回退按列自描述文本 / 线性文本 / 网格 */
      courses = parsePdfCourseColumns(r.items, totalWeeks);
      if (!courses.length) {
        let colCourses = [];
        const colText = pdfToColumnText(r.items);
        if (colText) colCourses = parseTimetableText(colText, totalWeeks);
        courses = colCourses;
        if (!courses.length) {
          courses = parseTimetableText(text, totalWeeks);
          if (!courses.length) {
            const grid = pdfToGrid(r.items);
            if (grid && grid.length) courses = parseGrid(grid, totalWeeks);
          }
        }
      }
      sections = detectPdfSectionTimes(r.items) || detectSectionTimes(text);
    } else if (type === 'doc') {
      throw new Error('老版 .doc 暂不支持，请在 Word / WPS 里另存为 .docx 后重试');
    } else if (type === 'docx') {
      text = await extractDocx(buf);
      courses = parseTimetableText(text, totalWeeks);
      sections = detectSectionTimes(text);
    } else if (type === 'xlsx') {
      const r = extractXlsx(buf);
      text = r.text;
      courses = parseTimetableText(text, totalWeeks);
      if (!courses.length) courses = parseGrid(r.rows, totalWeeks);
      if (!courses.length) courses = parseWeekGrid(r.rows);
      sections = detectSectionTimes(text);
    } else if (type === 'text') {
      text = bufToText(buf);
      courses = parseTimetableText(text, totalWeeks);
      sections = detectSectionTimes(text);
    }
    if (!courses.length) throw new Error('没能识别出课程，试试换个文件，或用 AI 助手粘贴文字');
    return { courses, term: detectTermDates(text), sections };
  }

  global.SakuraImport = {
    importFile, detectType, parseTimetableText, parseGrid, parseWeekGrid, pdfToColumnText, pdfToGrid, pdfItemsToText,
    pdfDayColumns, parseEduPdfColumn, parsePdfCourseColumns, detectPdfSectionTimes, detectPeriodFromCell,
    detectSectionTimes, detectTermDates, parseTimetableJson, normalizeSections, normTime, visionPrompt, parseOcrTimetable
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.SakuraImport;
})(typeof window !== 'undefined' ? window : globalThis);
