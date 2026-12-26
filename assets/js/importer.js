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
      const weeksM = rest.match(/(\d+(?:-\d+)?周(?:[（(]?[单双]周?[)）]?)?(?:[,，、](?:\d+(?:-\d+)?周(?:[（(]?[单双]周?[)）]?)?))*)/);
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
  const EDU_BLOCK_HEAD_RE = /[（(]第?\s*(\d+)\s*(?:[-–—~至]\s*(\d+))?\s*节[)）]\s*((?:第\s*)?\d+(?:\s*[-–—~至]\s*\d+)?(?:\s*[（(]\s*[单双]\s*周?\s*[)）]|\s*[单双])?(?:\s*[,，、]\s*(?:第\s*)?\d+(?:\s*[-–—~至]\s*\d+)?(?:\s*[（(]\s*[单双]\s*周?\s*[)）]|\s*[单双])?)*\s*周?(?:\s*[（(]\s*[单双]\s*周?\s*[)）]|\s*[单双]周?)?)/g;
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

  /* ------------------------- Excel / Word 网格 → 课程 ------------------------- */
  function parseGrid(rows, totalWeeks) {
    const maxWeeks = Math.max(30, Number(totalWeeks) || 18);
    const WD_MAP = {
      '星期一': 0, '周一': 0, '礼拜一': 0, 'mon': 0, 'monday': 0,
      '星期二': 1, '周二': 1, '礼拜二': 1, 'tue': 1, 'tues': 1, 'tuesday': 1,
      '星期三': 2, '周三': 2, '礼拜三': 2, 'wed': 2, 'wednesday': 2,
      '星期四': 3, '周四': 3, '礼拜四': 3, 'thu': 3, 'thur': 3, 'thurs': 3, 'thursday': 3,
      '星期五': 4, '周五': 4, '礼拜五': 4, 'fri': 4, 'friday': 4,
      '星期六': 5, '周六': 5, '礼拜六': 5, 'sat': 5, 'saturday': 5,
      '星期日': 6, '星期天': 6, '周日': 6, '周天': 6, '礼拜日': 6, '礼拜天': 6, 'sun': 6, 'sunday': 6
    };
    const SINGLE_WD = { '一': 0, '二': 1, '三': 2, '四': 3, '五': 4, '六': 5, '日': 6, '天': 6 };

    /* 找表头行（扫描前 12 行，兼容 星期一/周一/星期天/Mon..Sun 及单字 一..日） */
    let headerRow = -1, dayCols = {};
    for (let r = 0; r < rows.length && r < 12; r++) {
      const row = rows[r] || [];
      const found = {};
      const singleFound = {};
      row.forEach((cell, c) => {
        const s = String(cell == null ? '' : cell).replace(/\s+/g, '');
        const low = s.toLowerCase();
        if (Object.prototype.hasOwnProperty.call(WD_MAP, low)) {
          if (found[WD_MAP[low]] == null) found[WD_MAP[low]] = c;
          return;
        }
        if (Object.prototype.hasOwnProperty.call(SINGLE_WD, s)) {
          if (singleFound[SINGLE_WD[s]] == null) singleFound[SINGLE_WD[s]] = c;
        }
      });
      if (Object.keys(found).length >= 3) { headerRow = r; dayCols = found; break; }
      if (Object.keys(singleFound).length >= 5) { headerRow = r; dayCols = singleFound; break; }
    }
    if (headerRow < 0) return [];

    /* 从节次单元格文本提取 (start, end)：支持「N-M节」「第N节」「N」及中文「第一二节」「第九十节」 */
    const periodRange = cell => {
      const raw = String(cell == null ? '' : cell).replace(/\d{1,2}\s*[:：]\s*\d{2}\s*[-–—~～至]\s*\d{1,2}\s*[:：]\s*\d{2}/g, ' ').replace(/\s+/g, '');
      if (!raw) return null;
      const cn = ocrPeriodOf(raw, false);
      if (cn) return cn;
      const v = raw.replace(/^第/, '').replace(/节$/, '');
      const mm = v.match(/^(\d+)[-–—~]+(\d+)$/);
      if (mm) return { start: Number(mm[1]), end: Number(mm[2]) };
      const sm = v.match(/^(\d+)$/);
      if (sm) {
        const n = Number(sm[1]);
        if (n >= 1 && n <= 20) return { start: n, end: n };
      }
      return null;
    };

    /* 找节次列：在第一个星期列之前搜索（兼容左侧带「上午/下午」双列） */
    const firstDayCol = Math.min(...Object.values(dayCols));
    const maxPeriodCol = Math.max(3, isFinite(firstDayCol) ? firstDayCol : 3);
    let periodCol = -1;
    for (let c = maxPeriodCol - 1; c >= 0; c--) {
      let hits = 0;
      for (let r = headerRow + 1; r < rows.length; r++) {
        if (periodRange((rows[r] || [])[c])) hits++;
      }
      if (hits >= 1) { periodCol = c; break; }
    }
    if (periodCol < 0) return [];

    const courses = [];
    for (let r = headerRow + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const pr = periodRange(row[periodCol]);
      if (!pr) continue;
      for (const d in dayCols) {
        const cell = row[dayCols[d]];
        if (!cell || !String(cell).trim()) continue;
        const list = parseCellAll(String(cell), Number(d) + 1, pr.start, pr.end, maxWeeks);
        list.forEach(info => courses.push(info));
      }
    }
    /* 相邻同课程同星期同周次、节次连续则合并时段（网格里跨节或合并单元格常被拆到多行） */
    const mergeSame = list => {
      const byKey = new Map();
      for (const c of list) {
        const s = c.sessions[0];
        const key = c.name + '|' + s.day + '|' + (c.location || '') + '|' + s.weeks.join(',');
        if (!byKey.has(key)) { byKey.set(key, c); continue; }
        const prev = byKey.get(key);
        const ps = prev.sessions;
        const last = ps[ps.length - 1];
        if (s.start === last.end + 1 || (s.start >= last.start && s.start <= last.end)) {
          last.end = Math.max(last.end, s.end);
        } else {
          ps.push({ ...s });
        }
      }
      return [...byKey.values()];
    };
    const mergedCourses = mergeSame(courses);

    // 归并（跨星期同课程，保留各时段独立地点/教师与周次）
    const map = new Map();
    for (const c of mergedCourses) {
      const key = c.name;
      if (!map.has(key)) map.set(key, { name: c.name, teacher: c.teacher, location: c.location, sessions: [] });
      const m = map.get(key);
      if (c.teacher && !m.teacher) m.teacher = c.teacher;
      if (c.location && !m.location) m.location = c.location;
      c.sessions.forEach(s => {
        const wkKey = s.weeks.join(',');
        const exist = m.sessions.find(x => x.day === s.day && x.start === s.start && x.end === s.end && x.weeks.join(',') === wkKey);
        if (!exist) {
          m.sessions.push({
            day: s.day, start: s.start, end: s.end, weeks: s.weeks.slice(),
            location: s.location || c.location || '',
            teacher: s.teacher || c.teacher || ''
          });
        } else {
          if (!exist.location && (s.location || c.location)) exist.location = s.location || c.location;
          if (!exist.teacher && (s.teacher || c.teacher)) exist.teacher = s.teacher || c.teacher;
        }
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

  const CELL_WEEK_RE = /\d+(?:[-–—~]\d+)?周(?:\s*[（(]\s*[单双]\s*周?\s*[)）]|\s*[单双]周?)?(?:[,，、]\s*\d+(?:[-–—~]\d+)?周(?:\s*[（(]\s*[单双]\s*周?\s*[)）]|\s*[单双]周?)?)*/;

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

    /* 周次行：含「N周」或「N-M周」的行（支持多段与单双周） */
    let weeksStr = null, weeksLineIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(CELL_WEEK_RE);
      if (m) { weeksStr = m[0]; weeksLineIdx = i; break; }
    }
    const wk = weeksStr ? D.parseWeeks(weeksStr, maxWeeks) : [];
    if (!wk.length) return null;

    /* 课程名：周次行之前的内容里，找含课程号或纯课程名的行 */
    let name = '', nameLineIdx = -1;
    for (let i = 0; i < weeksLineIdx; i++) {
      const ln = lines[i];
      /* 去掉课程号前缀（8位数字-）和 [班号] */
      let cand = ln.replace(/^\s*\d{8}-/, '').replace(/\[\s*\d{1,3}\s*\]/g, '');
      cand = cand.replace(/[，,、].*$/, '').trim();
      if (cand && !/^\d+[-–—~]+\d+节?$/.test(cand)) { name = cand; nameLineIdx = i; break; }
    }
    if (!name) return null;

    /* 教师：优先显式前缀或逗号人名；其次课程名行与周次行之间的独立人名行（支持单教师） */
    let teacher = '';
    for (let i = 0; i < lines.length; i++) {
      const tm = lines[i].match(/^(?:教师|老师|任课教师|主讲)\s*[:：]\s*(.+)$/);
      if (tm) { teacher = tm[1].trim(); break; }
    }
    if (!teacher) {
      for (let i = 0; i < weeksLineIdx; i++) {
        const ln = lines[i];
        if (/[，,]/.test(ln) && !/\d{8}-/.test(ln)) { teacher = ln.replace(/\s+/g, ''); break; }
      }
    }
    if (!teacher && nameLineIdx >= 0) {
      for (let i = nameLineIdx + 1; i < weeksLineIdx; i++) {
        const ln = lines[i].trim();
        if (ln && !/^\d+[-–—~]+\d+节?$/.test(ln) && !/\d{8}-/.test(ln) && !/^(?:地点|教室|场地)\s*[:：]/.test(ln)) {
          teacher = ln;
          break;
        }
      }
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
        const cand = ln.replace(/^(?:上课地点|地点|教室|场地)\s*[:：]\s*/, '').replace(/\s+/g, '');
        if (cand && !/\d+周/.test(cand) && !/星期/.test(cand) && !/\d+-\d+节/.test(cand) && !/^(?:教师|老师|任课教师|主讲)\s*[:：]/.test(ln) && cand !== '无' && cand !== '待定') {
          location = cand;
          break;
        }
      }
    }
    if (!location) {
      /* 兜底：教室特征词开头 */
      for (let i = weeksLineIdx; i < lines.length; i++) {
        const m = lines[i].match(/(实|教|楼|馆|栋|区|层|场|园|珠)[A-Za-z0-9\u4e00-\u9fa5]*$/);
        if (m) { location = m[0]; break; }
      }
    }

    return { name, teacher, location, sessions: [{ day, start, end, weeks: wk, location, teacher }] };
  }

  /* 一格多课拆分：当单元格内有多个周次行（如单双周两门课堆在同一格）时逐门解析 */
  function parseCellAll(text, day, start, end, maxWeeks) {
    const raw = String(text || '');
    const sepBlocks = raw.split(/\n\s*-{4,}\s*\n|\n\s*\n/).map(s => s.trim()).filter(Boolean);
    if (sepBlocks.length > 1) {
      const multi = sepBlocks.map(b => parseCell(b, day, start, end, maxWeeks)).filter(Boolean);
      if (multi.length > 1) return multi;
    }
    const lines = raw.split(/\r?\n/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const wkIdx = [];
    lines.forEach((ln, i) => { if (CELL_WEEK_RE.test(ln)) wkIdx.push(i); });
    if (wkIdx.length <= 1) {
      const one = parseCell(raw, day, start, end, maxWeeks);
      return one ? [one] : [];
    }
    const isRoomish = ln => /^(?:上课地点|地点|教室|场地)\s*[:：]/.test(ln) || /(教|楼|室|馆|场|栋|机房|实验)/.test(ln) || /^[A-Za-z]{1,3}[-–—]?\d{3,}$/.test(ln);
    const chunks = [];
    let cur = [];
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      const curHasWk = cur.some(x => CELL_WEEK_RE.test(x));
      const restHasWk = lines.slice(i).some(x => CELL_WEEK_RE.test(x));
      if (curHasWk && restHasWk && !isRoomish(ln) && !CELL_WEEK_RE.test(ln)) {
        if (cur.length) chunks.push(cur.join('\n'));
        cur = [];
      }
      cur.push(ln);
    }
    if (cur.length) chunks.push(cur.join('\n'));
    const out = chunks.map(ch => parseCell(ch, day, start, end, maxWeeks)).filter(Boolean);
    if (out.length) return out;
    const fallback = parseCell(raw, day, start, end, maxWeeks);
    return fallback ? [fallback] : [];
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
    if (n.endsWith('.wakeup_schedule')) return 'wakeup';
    if (n.endsWith('.ics')) return 'ics';
    if (n.endsWith('.json')) return 'json';
    if (n.endsWith('.txt') || n.endsWith('.text') || n.endsWith('.md') || n.endsWith('.csv')) return 'text';
    return '';
  }

  function bufToText(arrayBuffer) {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(arrayBuffer);
    } catch (e) {
      try { return new TextDecoder('gb18030').decode(arrayBuffer); }
      catch (e2) { return new TextDecoder('utf-8').decode(arrayBuffer); }
    }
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

  /* 把 Word(.docx) 转出的 HTML 里的 <table> 解析成二维数组（展开 rowspan / colspan，单元格内保留换行） */
  function htmlTablesToRows(html) {
    const tables = String(html || '').match(/<table\b[^>]*>[\s\S]*?<\/table>/gi) || [];
    const stripCell = s => String(s || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\r/g, '')
      .split('\n').map(x => x.trim()).filter(Boolean).join('\n');
    const out = [];
    tables.forEach(tb => {
      const grid = [];
      const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
      let tr, rIdx = 0;
      while ((tr = trRe.exec(tb))) {
        if (!grid[rIdx]) grid[rIdx] = [];
        const row = grid[rIdx];
        let cIdx = 0;
        const cellRe = /<(t[dh])\b([^>]*)>([\s\S]*?)<\/\1>/gi;
        let c, found = false;
        while ((c = cellRe.exec(tr[1]))) {
          found = true;
          while (row[cIdx] !== undefined) cIdx++;
          const attrs = c[2] || '';
          const rsM = attrs.match(/\browspan\s*=\s*["']?(\d+)/i);
          const csM = attrs.match(/\bcolspan\s*=\s*["']?(\d+)/i);
          const rs = Math.max(1, Math.min(20, rsM ? parseInt(rsM[1], 10) : 1));
          const cs = Math.max(1, Math.min(20, csM ? parseInt(csM[1], 10) : 1));
          const txt = stripCell(c[3]);
          for (let dr = 0; dr < rs; dr++) {
            for (let dc = 0; dc < cs; dc++) {
              if (!grid[rIdx + dr]) grid[rIdx + dr] = [];
              if (grid[rIdx + dr][cIdx + dc] === undefined) {
                /* 纵向合并单元格把文字复制到后续行，parseGrid 会自动把相邻同周次课程合并成跨节 */
                grid[rIdx + dr][cIdx + dc] = dc === 0 ? txt : '';
              }
            }
          }
          cIdx += cs;
        }
        if (found) rIdx++;
      }
      const clean = grid.filter(r => Array.isArray(r) && r.length).map(r => r.map(v => v == null ? '' : v));
      if (clean.length) out.push(clean);
    });
    return out;
  }

  async function extractDocx(arrayBuffer) {
    if (!global.mammoth) throw new Error('Word 解析组件没加载');
    const r = await global.mammoth.extractRawText({ arrayBuffer });
    const text = r.value || '';
    let tables = [];
    if (typeof global.mammoth.convertToHtml === 'function') {
      try {
        const hr = await global.mammoth.convertToHtml({ arrayBuffer });
        if (hr && hr.value) tables = htmlTablesToRows(hr.value);
      } catch (e) { /* 回退纯文本 */ }
    }
    return { text, tables };
  }

  function sheetToRowsWithMerges(ws) {
    const rows = global.XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
    const merges = ws && Array.isArray(ws['!merges']) ? ws['!merges'] : [];
    merges.forEach(mg => {
      if (!mg || !mg.s || !mg.e) return;
      const topRow = rows[mg.s.r];
      const val = topRow && topRow[mg.s.c] != null ? String(topRow[mg.s.c]) : '';
      if (!val.trim()) return;
      for (let r = mg.s.r; r <= mg.e.r; r++) {
        if (!rows[r]) rows[r] = [];
        for (let c = mg.s.c; c <= mg.e.c; c++) {
          if (r === mg.s.r && c === mg.s.c) continue;
          if (!rows[r][c] || !String(rows[r][c]).trim()) {
            /* 纵向合并（如跨 2 节课程）展开值以便 parseGrid 自动合并节次；横向合并只保留首列避免重复课程 */
            if (c === mg.s.c) rows[r][c] = val;
          }
        }
      }
    });
    return rows;
  }

  function extractXlsx(arrayBuffer) {
    if (!global.XLSX) throw new Error('Excel 解析组件没加载');
    const wb = global.XLSX.read(arrayBuffer, { type: 'array' });
    const sheets = (wb.SheetNames || []).map(name => {
      const ws = wb.Sheets[name];
      const rows = sheetToRowsWithMerges(ws);
      const text = rows.map(r => r.map(c => (c == null ? '' : String(c))).join(' ')).join('\n');
      return { name, rows, text };
    });
    const first = sheets[0] || { rows: [], text: '' };
    return { rows: first.rows, text: first.text, sheets };
  }

  /* ------------------------- 节次时间识别 ------------------------- */
  /* 从导入文本里提取「HH:MM–HH:MM」这类时间区间，识别出课表内部写的节次时间表。
     - 过滤掉明显不是节次的噪声（时长 < 25 分钟或 > 150 分钟）；
     - 若整体中位时长 ≥ 80 分钟（常见截图/PDF 把两节连堂合并写成 08:00–09:40），自动按 10 分钟课间拆成两节单节。
     至少识别到 5 节才视为有效；否则返回 null（由调用方回退默认或让用户确认）。 */
  function detectSectionTimes(text) {
    const t = String(text || '');
    const re = /(\d{1,2})[:：](\d{2})\s*[-–—~～至]\s*(\d{1,2})[:：](\d{2})/g;
    const found = [];
    let m;
    while ((m = re.exec(t))) {
      /* 跳过「午休 / 晚餐 / 休息」等非上课时间段 */
      const before = t.slice(Math.max(0, m.index - 12), m.index);
      if (/(午休|午餐|午饭|晚餐|晚饭|休息|饭点)\s*[:：]?\s*$/.test(before)) continue;
      const s = +m[1] * 60 + +m[2];
      const e = +m[3] * 60 + +m[4];
      const dur = e - s;
      if (dur >= 25 && dur <= 150 && s >= 6 * 60 && e <= 23 * 60 + 30) {
        found.push({
          start: String(m[1]).padStart(2, '0') + ':' + m[2],
          end: String(m[3]).padStart(2, '0') + ':' + m[4],
          startMin: s,
          endMin: e,
          dur
        });
      }
    }
    const seen = new Set();
    const uniq = found.filter(x => {
      const k = x.start + '-' + x.end;
      if (seen.has(k)) return false;
      seen.add(k); return true;
    }).sort((a, b) => a.startMin - b.startMin);
    if (!uniq.length) return null;

    const toHM = mins => String(Math.floor(mins / 60)).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
    const durs = uniq.map(x => x.dur).sort((a, b) => a - b);
    const medDur = durs[Math.floor((durs.length - 1) / 2)];
    let list = uniq;
    if (medDur >= 80) {
      const split = [];
      for (const x of uniq) {
        if (x.dur >= 80 && x.dur <= 115) {
          const half = Math.round((x.dur - 10) / 2);
          split.push({ start: toHM(x.startMin), end: toHM(x.startMin + half), startMin: x.startMin });
          split.push({ start: toHM(x.endMin - half), end: toHM(x.endMin), startMin: x.endMin - half });
        } else {
          split.push({ start: x.start, end: x.end, startMin: x.startMin });
        }
      }
      list = split.sort((a, b) => a.startMin - b.startMin);
    }
    if (list.length < 5) return null;
    return list.map((x, i) => ({ no: i + 1, start: x.start, end: x.end }));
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

  /* ------------------------- 图片 OCR（本机离线 ML Kit / WinRT / Vision / Tesseract） ------------------------- */
  /* 输入：{ width, height, lines: [{ t, x, y, w, h, els? }], cells?: [{ x, y, w, h }] }。
     核心流水线：
       1. detectOcrCells：从原始像素提取彩色/有框课程卡片矩形，解决无边框卡片顶底留白被腰斩及跨节节次误判；
       2. 多制式表头 + fitOcrDayColumns：支持「星期一/周一/週一/禮拜一/Mon..Sun/单字 一..日」及漏字等距列插值/外推；
       3. splitOcrLineByCols：按 els 词级坐标或空格切分跨列粘连行；
       4. detectOcrSectionTimes：支持左侧栏竖排堆叠的节次起止时间（1 / 08:00 / 08:45）；
       5. parseOcrCell：支持中文连节（第一二节/第九十节）、同行混排（地点 · 教师）与常见 OCR 形近错字修正。 */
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

  /* 中文连续节次序列：兼容「第一二节→[1,2]」「第九十节→[9,10]」「第十节→[10]」「第十一十二节/第十一二节→[11,12]」 */
  function ocrCnSeq(str) {
    const s = String(str || '').trim();
    if (!s) return [];
    const out = [];
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      const next = s[i + 1] || '';
      if (ch === '十') {
        const b = OCR_CN[next];
        if (b && b <= 9) { out.push(10 + b); i += 2; continue; }
        out.push(10); i += 1; continue;
      }
      if (ch === '二' && next === '十') {
        out.push(20); i += 2; continue;
      }
      const d = OCR_CN[ch];
      if (d && d <= 9) {
        /* 一天不超过 20 节，「三..九 + 十」只能是「第 N、10 节」（如第九十节 = 9-10 节） */
        const prev = out.length ? out[out.length - 1] : 0;
        if (prev >= 11 && prev < 19 && 10 + d === prev + 1 && next !== '十') {
          out.push(10 + d);
        } else {
          out.push(d);
        }
        i += 1;
        continue;
      }
      i += 1;
    }
    return out.filter(n => n >= 1 && n <= 20);
  }

  function ocrNormDigits(s) {
    return String(s || '')
      .replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFF10 + 48))
      .replace(/節/g, '节')
      /* Windows WinRT 中文 OCR 常把连字符「-」认成汉字「一」：第1一2节 / 1一16周 / 教B一302。
         仅归一化「数字或字母 + 一 + 数字」，避免误伤「大一」「第一二节」等正常中文。 */
      .replace(/([0-9A-Za-z])\s*一\s*(?=[0-9])/g, '$1-');
  }

  /* 清理 OCR 行两端的竖线、货币符号等噪声，并把「1-16 周」里的空格去掉 */
  function ocrClean(s) {
    return ocrNormDigits(String(s || '').replace(/\s+/g, ' ').trim())
      .replace(/^[|｜丨¦$¢£¥'"“”‘’`~_=+*•·\-\s]+/, '')
      .replace(/[|｜丨¦/\\,，;；:：~_=+*•·\-\s]+$/, '')
      .replace(/(\d)\s*周/g, '$1周')
      .trim();
  }

  /* 节次标签：宽松模式兼容「第1-2节」被认成「1-25」「3-45」「$7-85」「9-105」以及中文连节「第一二节」「第九十节」 */
  function ocrPeriodOf(text, loose) {
    let s = ocrNormDigits(text).replace(/\s+/g, '');
    if (!s) return null;
    s = s.replace(/^[\[【(（]([\d\-–—~至,，]+)[\]】)）]节?$/, '$1节');
    if (loose) s = s.replace(/^[^\d一二三四五六七八九十第]+/, '');
    /* 修正常见 OCR 数字形近误识：如 1-1O节 → 1-10节、I-2节 → 1-2节 */
    s = s.replace(/(^|[第\-–—~至\d])[Oo](?=[\d节\-–—~至]|$)/g, '$10')
      .replace(/(^|[第\-–—~至])[lI](?=[\d节\-–—~至]|$)/g, '$11');
    let m = s.match(/^第?(\d{1,2})(?:[-–—~至,，](\d{1,3}))+节?$/);
    if (m) {
      const nums = (s.match(/\d{1,3}/g) || []).map(Number);
      let a = nums[0], b = nums[nums.length - 1];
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
    m = s.match(/^第?([一二三四五六七八九十]{1,6})(?:[-–—~至、,，]([一二三四五六七八九十]{1,4}))?节$/);
    if (m) {
      if (m[2]) {
        const aSeq = ocrCnSeq(m[1]), bSeq = ocrCnSeq(m[2]);
        const a = aSeq.length ? aSeq[0] : ocrCnNum(m[1]);
        const b = bSeq.length ? bSeq[bSeq.length - 1] : ocrCnNum(m[2]);
        if (a >= 1 && b >= a && b <= 20) return { start: a, end: b };
      } else {
        const seq = ocrCnSeq(m[1]);
        if (seq.length >= 2 && seq[seq.length - 1] >= seq[0]) {
          return { start: seq[0], end: seq[seq.length - 1] };
        }
        const a = seq.length === 1 ? seq[0] : ocrCnNum(m[1]);
        if (a >= 1 && a <= 20) return { start: a, end: a };
      }
    }
    return null;
  }

  const OCR_DAY_CHAR = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 7, '天': 7, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7 };
  const OCR_EN_DAY = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 };

  function ocrDayTokens(line) {
    const t = ocrNormDigits(line && line.t || '');
    const out = [];
    const els = line && Array.isArray(line.els) ? line.els : null;
    /* 若有词级坐标 els，先按词块精确提取位置 */
    if (els && els.length) {
      for (let i = 0; i < els.length; i++) {
        const et = ocrNormDigits(els[i].t || '').trim();
        const em = et.match(/^(?:[星呈是]期|[周週]|礼拜|禮拜)\s*([一二三四五六日天1-7])$/);
        if (em && OCR_DAY_CHAR[em[1]]) {
          out.push({ day: OCR_DAY_CHAR[em[1]], cx: (Number(els[i].x) || 0) + (Number(els[i].w) || 0) / 2 });
          continue;
        }
        if (/^(?:[星呈是]期|[周週]|礼拜|禮拜)$/.test(et) && i + 1 < els.length) {
          const nt = ocrNormDigits(els[i + 1].t || '').trim();
          if (OCR_DAY_CHAR[nt]) {
            const x0 = Number(els[i].x) || 0;
            const x1 = (Number(els[i + 1].x) || 0) + (Number(els[i + 1].w) || 0);
            out.push({ day: OCR_DAY_CHAR[nt], cx: (x0 + x1) / 2 });
            i++;
            continue;
          }
        }
        const enm = et.match(/^(Mon(?:day)?|Tue(?:s(?:day)?)?|Wed(?:nesday)?|Thu(?:r(?:s(?:day)?)?)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)$/i);
        if (enm) {
          const d = OCR_EN_DAY[enm[1].slice(0, 3).toLowerCase()];
          if (d) out.push({ day: d, cx: (Number(els[i].x) || 0) + (Number(els[i].w) || 0) / 2 });
        }
      }
      if (out.length) return out;
    }
    const re = /(?:[星呈是]期|[周週]|礼拜|禮拜)\s*([一二三四五六日天1-7])/g;
    let m;
    while ((m = re.exec(t))) {
      const day = OCR_DAY_CHAR[m[1]] || 0;
      if (!day) continue;
      const len = Math.max(1, t.length);
      out.push({ day, cx: line.x + line.w * ((m.index + m[0].length / 2) / len) });
    }
    if (!out.length) {
      const enRe = /\b(Mon(?:day)?|Tue(?:s(?:day)?)?|Wed(?:nesday)?|Thu(?:r(?:s(?:day)?)?)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)\b/gi;
      while ((m = enRe.exec(t))) {
        const day = OCR_EN_DAY[m[1].slice(0, 3).toLowerCase()] || 0;
        if (!day) continue;
        const len = Math.max(1, t.length);
        out.push({ day, cx: line.x + line.w * ((m.index + m[0].length / 2) / len) });
      }
    }
    return out;
  }

  /* 扫描单字星期表头（如樱花课程表 / WakeUp / 小爱的「一 二 三 四 五 六 日」） */
  function detectSingleCharDayHeader(lines, medH, height) {
    const singleMap = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 7, '天': 7 };
    const cands = [];
    const maxY = Math.max(medH * 8, height * 0.45);
    lines.forEach(l => {
      if (l.cy > maxY || l.h > medH * 2.4) return;
      const clean = l.t.trim();
      if (singleMap[clean]) {
        cands.push({ day: singleMap[clean], cx: l.cx, cy: l.cy, bottom: l.y + l.h });
        return;
      }
      if (/[节節周週课課:：]/.test(clean)) return;
      if (Array.isArray(l.els) && l.els.length >= 2) {
        const sub = [];
        l.els.forEach(el => {
          const et = String(el.t || '').trim();
          if (singleMap[et]) {
            const ex = Number(el.x) || 0, ew = Number(el.w) || 0, ey = Number(el.y) || l.y, eh = Number(el.h) || l.h;
            sub.push({ day: singleMap[et], cx: ex + ew / 2, cy: ey + eh / 2, bottom: ey + eh });
          }
        });
        if (sub.length >= 2) { cands.push(...sub); return; }
      }
      const parts = clean.split(/\s+/);
      if (parts.length >= 2 && parts.every(p => singleMap[p] || /^\d{1,2}[月/.]?\d{0,2}日?$/.test(p))) {
        let pos = 0;
        const len = Math.max(1, clean.length);
        parts.forEach(p => {
          const idx = clean.indexOf(p, pos);
          pos = idx + p.length;
          if (singleMap[p]) {
            cands.push({ day: singleMap[p], cx: l.x + l.w * ((idx + p.length / 2) / len), cy: l.cy, bottom: l.y + l.h });
          }
        });
      }
    });
    if (cands.length < 2) return null;
    let bestCols = [], bestBottom = 0;
    cands.forEach(anchor => {
      const band = cands.filter(c => Math.abs(c.cy - anchor.cy) <= medH * 1.35)
        .sort((a, b) => a.cx - b.cx);
      if (band.length < 2) return;
      /* 取严格满足 day 递增且 cx 递增的最长子序列，排除偶发杂字 */
      const dp = band.map(x => [x]);
      for (let i = 0; i < band.length; i++) {
        for (let j = 0; j < i; j++) {
          if (band[j].day < band[i].day && band[i].cx - band[j].cx > medH * 0.6 && dp[j].length + 1 > dp[i].length) {
            dp[i] = dp[j].concat([band[i]]);
          }
        }
      }
      dp.forEach(seq => {
        if (seq.length > bestCols.length) {
          bestCols = seq;
          bestBottom = Math.max(...seq.map(x => x.bottom));
        }
      });
    });
    if (bestCols.length < 2) return null;
    return { dayCols: bestCols.map(x => ({ day: x.day, cx: x.cx })), headerBottom: bestBottom };
  }

  /* 等距列网格拟合：内部缺列（如认出 四、五、日 漏了 六）自动插值；
     边缘缺列（如浅色细笔画漏了 一、二、三）在该列存在日期数字或课程卡片/文字时自动外推补齐 */
  function fitOcrDayColumns(dayCols, lines, cells, width, headerBottom, medH) {
    const sorted = dayCols.slice().sort((a, b) => a.day - b.day);
    if (sorted.length < 2) return sorted;
    const unitSteps = [];
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const dd = sorted[j].day - sorted[i].day;
        const dx = sorted[j].cx - sorted[i].cx;
        if (dd > 0 && dx > 0) unitSteps.push(dx / dd);
      }
    }
    if (!unitSteps.length) return sorted;
    unitSteps.sort((a, b) => a - b);
    const step = unitSteps[Math.floor(unitSteps.length / 2)];
    if (!(step > medH * 0.8)) return sorted;

    /* 找左侧节次栏右边界，防止向左外推侵占节次号列 */
    let leftRailRight = 0;
    lines.forEach(l => {
      if (l.cy > headerBottom && l.x < width * 0.18 && ocrPeriodOf(l.t, true)) {
        leftRailRight = Math.max(leftRailRight, l.x + l.w);
      }
    });

    const anchor0 = sorted[Math.floor(sorted.length / 2)];
    const predictCx = d => anchor0.cx + (d - anchor0.day) * step;
    const byDay = new Map();
    sorted.forEach(d => byDay.set(d.day, d.cx));
    const minDay = sorted[0].day, maxDay = sorted[sorted.length - 1].day;

    for (let d = minDay + 1; d < maxDay; d++) {
      if (!byDay.has(d)) byDay.set(d, predictCx(d));
    }

    const hasColumnEvidence = cx => {
      const l = cx - step * 0.44, r = cx + step * 0.44;
      if (cx - step * 0.36 < leftRailRight || cx + step * 0.32 > width) return false;
      if (Array.isArray(cells) && cells.some(c => {
        const ccx = c.x + c.w / 2, ccy = c.y + c.h / 2;
        return ccy > headerBottom && ccx >= l && ccx <= r;
      })) return true;
      return lines.some(ln => {
        if (Math.abs(ln.cy - headerBottom) <= medH * 2.6) {
          const parts = ln.t.trim().split(/\s+/);
          if (parts.length >= 2 && parts.every(p => /^(?:\d{1,2}[/.月]\d{1,2}日?|[12]?\d|3[01])$/.test(p))) {
            let pos = 0;
            const totalLen = Math.max(1, ln.t.length);
            for (const p of parts) {
              const idx = ln.t.indexOf(p, pos);
              pos = idx + p.length;
              const pcx = ln.x + ln.w * ((idx + p.length / 2) / totalLen);
              if (pcx >= l && pcx <= r) return true;
            }
          }
        }
        if (ln.cx < l || ln.cx > r) return false;
        if (Math.abs(ln.cy - headerBottom) <= medH * 2.6 && /^(?:\d{1,2}[/.月]\d{1,2}日?|[12]?\d|3[01])$/.test(ln.t.trim())) return true;
        if (ln.cy > headerBottom + medH * 0.8 && !ocrNoise(ln.t) && !ocrPeriodOf(ln.t, true)) return true;
        return false;
      });
    };

    /* 即使中间某天没排课（空列），只要更左侧/更右侧列在边界内有课程或日期证据，整段连续星期列一并补齐 */
    let leftMost = minDay;
    for (let d = minDay - 1; d >= 1; d--) {
      const cx = predictCx(d);
      if (cx - step * 0.36 < leftRailRight) break;
      if (hasColumnEvidence(cx)) leftMost = d;
    }
    for (let d = leftMost; d < minDay; d++) byDay.set(d, predictCx(d));

    let rightMost = maxDay;
    for (let d = maxDay + 1; d <= 7; d++) {
      const cx = predictCx(d);
      if (cx + step * 0.32 > width) break;
      if (hasColumnEvidence(cx)) rightMost = d;
    }
    for (let d = maxDay + 1; d <= rightMost; d++) byDay.set(d, predictCx(d));
    return [...byDay.entries()].sort((a, b) => a[0] - b[0]).map(([day, cx]) => ({ day, cx }));
  }

  /* 视觉彩色/有框课程卡片检测（纯像素算法，无 DOM 依赖，Node 与浏览器通用） */
  function detectOcrCells(rgba, width, height) {
    const w = Number(width) || 0, h = Number(height) || 0;
    if (!rgba || w < 80 || h < 80 || rgba.length < w * h * 4) return [];
    const step = Math.max(1, Math.min(4, Math.floor(Math.min(w, h) / 420)));
    const gw = Math.floor(w / step), gh = Math.floor(h / step);
    if (gw < 30 || gh < 30) return [];

    /* 1. 用 16x16x16 颜色桶统计主体网格区域的背景主色（兼容浅色/樱花粉/深色模式） */
    const hist = new Int32Array(4096);
    const xStart = Math.floor(gw * 0.06), xEnd = Math.ceil(gw * 0.96);
    const yStart = Math.floor(gh * 0.08), yEnd = Math.ceil(gh * 0.94);
    for (let gy = yStart; gy < yEnd; gy += 2) {
      const py = gy * step;
      for (let gx = xStart; gx < xEnd; gx += 2) {
        const idx = (py * w + gx * step) * 4;
        const bin = ((rgba[idx] >> 4) << 8) | ((rgba[idx + 1] >> 4) << 4) | (rgba[idx + 2] >> 4);
        hist[bin]++;
      }
    }
    let bestBin = 0, bestCnt = -1;
    for (let i = 0; i < 4096; i++) {
      if (hist[i] > bestCnt) { bestCnt = hist[i]; bestBin = i; }
    }
    const br0 = (bestBin >> 8) & 15, bg0 = (bestBin >> 4) & 15, bb0 = bestBin & 15;
    let sumR = 0, sumG = 0, sumB = 0, cnt = 0;
    for (let gy = yStart; gy < yEnd; gy += 2) {
      const py = gy * step;
      for (let gx = xStart; gx < xEnd; gx += 2) {
        const idx = (py * w + gx * step) * 4;
        const r = rgba[idx], g = rgba[idx + 1], b = rgba[idx + 2];
        if (Math.abs((r >> 4) - br0) <= 1 && Math.abs((g >> 4) - bg0) <= 1 && Math.abs((b >> 4) - bb0) <= 1) {
          sumR += r; sumG += g; sumB += b; cnt++;
        }
      }
    }
    const bgR = cnt ? Math.round(sumR / cnt) : (br0 * 17);
    const bgG = cnt ? Math.round(sumG / cnt) : (bg0 * 17);
    const bgB = cnt ? Math.round(sumB / cnt) : (bb0 * 17);
    const bgSat = Math.max(bgR, bgG, bgB) - Math.min(bgR, bgG, bgB);

    /* 2. 采样网格像素并标记非背景色块（排除灰色细网格线） */
    const n = gw * gh;
    const gr = new Uint8Array(n), gg = new Uint8Array(n), gb = new Uint8Array(n);
    const fg = new Uint8Array(n);
    const rowCnt = new Int32Array(gh), colCnt = new Int32Array(gw);
    for (let gy = 0; gy < gh; gy++) {
      const py = gy * step;
      for (let gx = 0; gx < gw; gx++) {
        const idx = (py * w + gx * step) * 4;
        const r = rgba[idx], g = rgba[idx + 1], b = rgba[idx + 2];
        const k = gy * gw + gx;
        gr[k] = r; gg[k] = g; gb[k] = b;
        const dr = Math.abs(r - bgR), dg = Math.abs(g - bgG), db = Math.abs(b - bgB);
        const maxD = Math.max(dr, dg, db);
        const l1 = dr + dg + db;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        if ((maxD >= 11 && l1 >= 22) || (sat - bgSat >= 10 && maxD >= 8)) {
          fg[k] = 1;
          rowCnt[gy]++;
          colCnt[gx]++;
        }
      }
    }

    /* 剔除贯穿全表的细横竖网格线（跨度 >68% 且厚度 <=2 格） */
    const thinRow = new Uint8Array(gh), thinCol = new Uint8Array(gw);
    for (let gy = 0; gy < gh; gy++) {
      if (rowCnt[gy] > gw * 0.68) {
        const prevHeavy = gy > 1 && rowCnt[gy - 2] > gw * 0.68;
        const nextHeavy = gy + 2 < gh && rowCnt[gy + 2] > gw * 0.68;
        if (!prevHeavy && !nextHeavy) thinRow[gy] = 1;
      }
    }
    for (let gx = 0; gx < gw; gx++) {
      if (colCnt[gx] > gh * 0.60) {
        const prevHeavy = gx > 1 && colCnt[gx - 2] > gh * 0.60;
        const nextHeavy = gx + 2 < gw && colCnt[gx + 2] > gh * 0.60;
        if (!prevHeavy && !nextHeavy) thinCol[gx] = 1;
      }
    }
    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        if (thinRow[gy] || thinCol[gx]) fg[gy * gw + gx] = 0;
      }
    }

    /* 3. 颜色一致性连通域搜索：只沿相似底色扩散（自动绕开字迹并切开相邻异色卡片） */
    const vis = new Uint8Array(n);
    const queue = new Int32Array(n);
    const minCardW = Math.max(6, Math.floor(gw * 0.045));
    const maxCardW = Math.ceil(gw * 0.38);
    const minCardH = Math.max(6, Math.floor(gh * 0.026));
    const maxCardH = Math.ceil(gh * 0.78);
    const cells = [];

    for (let gy = 1; gy < gh - 1; gy++) {
      for (let gx = 1; gx < gw - 1; gx++) {
        const start = gy * gw + gx;
        if (!fg[start] || vis[start]) continue;
        const sr = gr[start], sg = gg[start], sb = gb[start];
        /* 种子点需是平滑底色块（3x3 邻域至少 5 个同色前景点），跳过孤立文字笔画 */
        let smooth = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nk = (gy + dy) * gw + (gx + dx);
            if (fg[nk] && Math.max(Math.abs(gr[nk] - sr), Math.abs(gg[nk] - sg), Math.abs(gb[nk] - sb)) <= 18) smooth++;
          }
        }
        if (smooth < 6) continue;

        let qh = 0, qt = 0;
        queue[qt++] = start;
        vis[start] = 1;
        let minX = gx, maxX = gx, minY = gy, maxY = gy, count = 0;

        while (qh < qt) {
          const cur = queue[qh++];
          const cy = Math.floor(cur / gw), cx = cur - cy * gw;
          count++;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
          const cr = gr[cur], cg = gg[cur], cb = gb[cur];
          const nbrs = [cur - 1, cur + 1, cur - gw, cur + gw];
          for (let m = 0; m < 4; m++) {
            const nb = nbrs[m];
            if (nb < 0 || nb >= n || vis[nb] || !fg[nb]) continue;
            const ny = Math.floor(nb / gw), nx = nb - ny * gw;
            if (Math.abs(nx - cx) + Math.abs(ny - cy) !== 1) continue;
            /* 同时限制与当前像素、以及与种子底色的偏离，防止渐变抗锯齿跨进相邻异色卡片 */
            if (Math.max(Math.abs(gr[nb] - cr), Math.abs(gg[nb] - cg), Math.abs(gb[nb] - cb)) <= 16 &&
                Math.max(Math.abs(gr[nb] - sr), Math.abs(gg[nb] - sg), Math.abs(gb[nb] - sb)) <= 34) {
              vis[nb] = 1;
              queue[qt++] = nb;
            }
          }
        }

        const bw = maxX - minX + 1, bh = maxY - minY + 1;
        if (bw < minCardW || bw > maxCardW || bh < minCardH || bh > maxCardH) continue;
        const boxArea = bw * bh;
        /* 卡片内除了少量文字挖空外，同色填充率应较高（排除散碎笔画或细框） */
        if (count < boxArea * 0.36) continue;

        /* 检查垂直方向是否由两张同色卡片紧贴叠成（中间存在背景色水平缝隙） */
        const subRanges = [];
        let segStart = minY;
        for (let ry = minY + 3; ry <= maxY - 3; ry++) {
          let rowMatch = 0;
          for (let rx = minX; rx <= maxX; rx++) {
            const rk = ry * gw + rx;
            if (fg[rk] && Math.max(Math.abs(gr[rk] - sr), Math.abs(gg[rk] - sg), Math.abs(gb[rk] - sb)) <= 34) rowMatch++;
          }
          if (rowMatch < bw * 0.18) {
            if (ry - segStart >= minCardH) subRanges.push([segStart, ry - 1]);
            segStart = ry + 1;
          }
        }
        if (maxY - segStart + 1 >= minCardH) subRanges.push([segStart, maxY]);

        subRanges.forEach(([y0, y1]) => {
          cells.push({
            x: minX * step,
            y: y0 * step,
            w: bw * step,
            h: (y1 - y0 + 1) * step
          });
        });
      }
    }
    return cells.sort((a, b) => a.y - b.y || a.x - b.x);
  }

  /* 从左侧节次栏提取竖排堆叠或同行作息时间（如 1 / 08:00 / 08:45） */
  function detectOcrSectionTimes(lines, leftEdge, headerBottom) {
    const rail = (lines || []).filter(l => l.cx < leftEdge && l.cy > headerBottom);
    if (!rail.length) return null;
    const times = [];
    rail.forEach(l => {
      const m = String(l.t || '').match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g);
      if (!m) return;
      if (m.length >= 2) {
        const s = normTime(m[0]), e = normTime(m[1]);
        if (s && e && s < e) {
          times.push({ t: s, cy: l.cy - 0.1 });
          times.push({ t: e, cy: l.cy + 0.1 });
        }
      } else {
        const nt = normTime(m[0]);
        if (nt) times.push({ t: nt, cy: l.cy });
      }
    });
    if (times.length < 4) return null;
    times.sort((a, b) => a.cy - b.cy);
    const pairs = [];
    for (let i = 0; i + 1 < times.length; i += 2) {
      const s = times[i].t, e = times[i + 1].t;
      if (s < e && (!pairs.length || pairs[pairs.length - 1].end <= s)) {
        pairs.push({ start: s, end: e });
      } else {
        /* 混入了一个杂散时间点时尝试错位一格重新配对 */
        i -= 1;
      }
    }
    return normalizeSections(pairs);
  }

  /* 同行跨列粘连文字切分：仅当行宽明显跨出单列或词块间有跨列大空隙时切分，避免单格略宽副标题（如「教A-302 · 张明」）尾词溢入邻列 */
  function splitOcrLineByCols(line, cols, leftEdge, step) {
    const findCol = cx => {
      if (cx < leftEdge) return -1;
      for (let i = 0; i < cols.length; i++) {
        if (cx >= cols[i].l && cx < cols[i].r) return i;
      }
      return -1;
    };
    const colW = step || (cols[0] ? (cols[0].r - cols[0].l) : 100);
    const cStart = findCol(line.x + Math.min(12, line.w * 0.15));
    const cEnd = findCol(line.x + line.w - Math.min(12, line.w * 0.15));
    let hasBigElGap = false;
    if (Array.isArray(line.els) && line.els.length > 1) {
      for (let i = 1; i < line.els.length; i++) {
        const prevEnd = (Number(line.els[i - 1].x) || 0) + (Number(line.els[i - 1].w) || 0);
        const curX = Number(line.els[i].x) || 0;
        if (curX - prevEnd > Math.max(16, line.h * 1.15) && findCol(prevEnd) !== findCol(curX)) {
          hasBigElGap = true;
          break;
        }
      }
    }
    if (cStart === cEnd || cStart < 0 || cEnd < 0 || (line.w <= colW * 1.06 && !hasBigElGap)) {
      const ci = findCol(line.cx);
      return ci >= 0 ? [{ ci, line }] : [];
    }
    if (Array.isArray(line.els) && line.els.length > 1) {
      const buckets = new Map();
      line.els.forEach(el => {
        const ex = Number(el.x) || 0, ew = Math.max(1, Number(el.w) || 1);
        const ey = Number(el.y) || line.y, eh = Math.max(1, Number(el.h) || line.h);
        const et = String(el.t || '').trim();
        if (!et) return;
        const ci = findCol(ex + ew / 2);
        if (ci < 0) return;
        if (!buckets.has(ci)) buckets.set(ci, []);
        buckets.get(ci).push({ t: et, x: ex, y: ey, w: ew, h: eh });
      });
      if (buckets.size > 1) {
        const out = [];
        buckets.forEach((els, ci) => {
          els.sort((a, b) => a.x - b.x);
          const x0 = Math.min(...els.map(e => e.x));
          const y0 = Math.min(...els.map(e => e.y));
          const x1 = Math.max(...els.map(e => e.x + e.w));
          const y1 = Math.max(...els.map(e => e.y + e.h));
          let txt = els[0].t;
          for (let i = 1; i < els.length; i++) {
            const gap = els[i].x - (els[i - 1].x + els[i - 1].w);
            const bothCjk = /[\u4e00-\u9fff]/.test(els[i - 1].t.slice(-1)) && /[\u4e00-\u9fff]/.test(els[i].t[0]);
            txt += (bothCjk && gap <= Math.max(els[i].h, 12) * 0.8) ? els[i].t : (' ' + els[i].t);
          }
          const t = ocrClean(txt);
          if (t && !ocrNoise(t)) {
            out.push({ ci, line: { t, x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 } });
          }
        });
        if (out.length) return out;
      }
    }
    if (line.t.indexOf(' ') > 0) {
      const parts = line.t.split(/\s+/).filter(Boolean);
      if (parts.length > 1) {
        const buckets = new Map();
        let pos = 0;
        const totalLen = Math.max(1, line.t.length);
        parts.forEach(p => {
          const idx = line.t.indexOf(p, pos);
          pos = idx + p.length;
          const x0 = line.x + line.w * (idx / totalLen);
          const x1 = line.x + line.w * ((idx + p.length) / totalLen);
          const ci = findCol((x0 + x1) / 2);
          if (ci < 0) return;
          if (!buckets.has(ci)) buckets.set(ci, { texts: [], x0, x1 });
          const b = buckets.get(ci);
          b.texts.push(p);
          b.x0 = Math.min(b.x0, x0);
          b.x1 = Math.max(b.x1, x1);
        });
        if (buckets.size > 1) {
          const out = [];
          buckets.forEach((b, ci) => {
            const t = ocrClean(b.texts.join(' '));
            if (t && !ocrNoise(t)) {
              out.push({ ci, line: { t, x: b.x0, y: line.y, w: Math.max(1, b.x1 - b.x0), h: line.h, cx: (b.x0 + b.x1) / 2, cy: line.cy } });
            }
          });
          if (out.length) return out;
        }
      }
    }
    const ci = findCol(line.cx);
    return ci >= 0 ? [{ ci, line }] : [];
  }

  function ocrNoise(t) {
    const s = ocrNormDigits(t).trim();
    if (!s) return true;
    if (/^(今天|明天|昨天|返回|周视图|月视图|日视图|设置|添加|分享|本周|下周|上周|第\s*\d+\s*周|课表|课程表|我的课表)$/.test(s)) return true;
    if (/^\d{1,2}月\d{1,2}日?$/.test(s) || /^\d{1,2}月$/.test(s) || /^\d{1,2}[/.]\d{1,2}$/.test(s)) return true;
    if (/^\d{1,2}:\d{2}(?:\s*[-–—~]\s*\d{1,2}:\d{2})?$/.test(s)) return true;
    if (/^20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}$/.test(s)) return true;
    return false;
  }

  /* 地点特征词，或「教A-101 / A101 / 一教205」这类房间号（纯数字开头的不算，避免把周次 1-16 当成教室） */
  const ocrIsLoc = s => {
    const t = String(s || '').replace(/^@/, '').trim();
    return /(楼|室|场|馆|栋|机房|操场|泳池|校区|实验中心|报告厅|阶梯)/.test(t) ||
      /^[A-Za-z\u4e00-\u9fa5][A-Za-z\u4e00-\u9fa5]{0,4}[- ]?[A-Za-z]?\d{2,4}[A-Za-z]?$/.test(t);
  };

  function ocrNormWeekText(s) {
    return ocrNormDigits(s)
      .replace(/週/g, '周')
      .replace(/單/g, '单')
      .replace(/雙/g, '双')
      .replace(/(\d)\s*[Oo]\s*(?=[\d\-–—~至周])/g, '$10')
      .replace(/(^|[\-–—~至\s])[lI](?=\s*[\-–—~至\d周])/g, '$11')
      .replace(/(\d{1,2}\s*[-–—~至]\s*\d{1,2})\s*[同圆用网](?=\s|$|[（(单双])/g, '$1周');
  }

  /* 单个格子（多行文字）→ 一门课；周次缺失时默认全学期（带 _inferredWeeks 标记） */
  function parseOcrCell(text, day, start, end, totalWeeks) {
    const lines = String(text || '').split(/\r?\n/)
      .map(ocrClean)
      .filter(s => s && !ocrNoise(s));
    if (!lines.length) return null;
    const isPeriod = s => /^第?\d{1,2}(?:\s*[-–—~至]\s*\d{1,2})?[节節]$/.test(s);
    const isTag = s => /^(理论教学|实验教学|体育教学|实践教学|理论|实验|体育|必修|选修|考试|考查|考查课|考试课|公选|专选|任选)$/.test(s);
    const isTeacherLike = s => /^[\u4e00-\u9fa5·]{2,4}(?:[、,，]\s*[\u4e00-\u9fa5·]{2,4})*$/.test(s) && !ocrIsLoc(s) && !isTag(s);
    const isParity = s => /^[（(]?\s*[单單双雙]\s*[周週]?\s*[)）]?$/.test(s);
    const roomLike = s => ocrIsLoc(s);

    /* 识别同行混排「教 A-302 · 张明」「@教A302 / 李华」 */
    const splitMixedLocTeacher = raw => {
      const clean = String(raw || '').trim();
      const parts = clean.split(/\s*(?:[·•｜|]|\/)\s*/).map(x => x.trim()).filter(Boolean);
      if (parts.length !== 2) return null;
      const a = parts[0], b = parts[1];
      const aLoc = a.charAt(0) === '@' || roomLike(a) || /^(地点|教室|场地|上课地点)[:：]/.test(a);
      const bLoc = b.charAt(0) === '@' || roomLike(b) || /^(地点|教室|场地|上课地点)[:：]/.test(b);
      const aTch = isTeacherLike(a) || /^(任课)?(老师|教师)[:：]/.test(a);
      const bTch = isTeacherLike(b) || /^(任课)?(老师|教师)[:：]/.test(b);
      if (aLoc && (bTch || (!bLoc && /^[\u4e00-\u9fa5A-Za-z]{2,8}$/.test(b)))) {
        return { loc: a.replace(/^@/, ''), tch: b };
      }
      if (bLoc && (aTch || (!aLoc && /^[\u4e00-\u9fa5A-Za-z]{2,8}$/.test(a)))) {
        return { loc: b.replace(/^@/, ''), tch: a };
      }
      return null;
    };

    /* 周次行：N-M周 / 1-16（丢了「周」）/ 1-16F / 1-1O周 / [1-16] / 全学期 / 单周·双周 */
    let weeks = null, wkIdx = -1, wkPre = '', wkPost = '', inferred = false;
    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      if (isPeriod(rawLine)) continue;
      const s = ocrNormWeekText(rawLine);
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
      m = s.match(/^[\[【(（]?(?:第)?\s*\d{1,2}\s*[-–—~至]\s*\d{1,2}\s*[Ff\]】)）]?\s*(?:[（(]?\s*[单双]\s*周?\s*[)）]?)?$/);
      if (m) {
        const w = D.parseWeeks(m[0].replace(/[\[\]【】()（）Ff]/g, ''), totalWeeks);
        if (w.length) { weeks = w; wkIdx = i; break; }
      }
      if (/^(全|全部|全学期|全周|全學期)$/.test(s)) {
        weeks = Array.from({ length: Math.max(1, totalWeeks) }, (_, k) => k + 1);
        wkIdx = i; break;
      }
    }
    if (!weeks || !weeks.length) {
      /* 只有「单周 / 双周」一行：按奇偶取全学期 */
      const pi = lines.findIndex(isParity);
      if (pi >= 0) {
        const odd = /[单單]/.test(lines[pi]);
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

    const stripTeacher = s => s.replace(/^(任课)?(老师|教师|教師)[:：]?\s*/, '');
    const stripLoc = s => s.replace(/^(地点|教室|场地|上课地点|上課地點)[:：]?\s*/, '');
    let name = '', teacher = '', location = '';
    const items = [];
    head.forEach((s, idx) => {
      if (/^(任课)?(老师|教师|教師)[:：]/.test(s)) { if (!teacher) teacher = stripTeacher(s); return; }
      if (/^(地点|教室|场地|上课地点|上課地點)[:：]/.test(s)) { if (!location) location = stripLoc(s); return; }
      if (idx > 0) {
        const mixed = splitMixedLocTeacher(s);
        if (mixed) {
          if (!location && mixed.loc) location = stripLoc(mixed.loc);
          if (!teacher && mixed.tch) teacher = stripTeacher(mixed.tch);
          return;
        }
      }
      if (s.charAt(0) === '@') { if (!location) location = s.slice(1).trim(); return; }
      const at = s.indexOf('@');
      if (at > 0) {
        items.push(s.slice(0, at).trim());
        const rest = s.slice(at + 1).trim();
        const mixed = splitMixedLocTeacher('@' + rest);
        if (mixed) {
          if (!location && mixed.loc) location = stripLoc(mixed.loc);
          if (!teacher && mixed.tch) teacher = stripTeacher(mixed.tch);
        } else if (!location) {
          location = rest;
        }
        return;
      }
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

    /* 周次行之后：地点 / 教师（含「地点 · 教师」同行混排） */
    tail.forEach(s => {
      if (!s || isPeriod(s) || isTag(s) || isParity(s)) return;
      if (/^(任课)?(老师|教师|教師)[:：]/.test(s)) { if (!teacher) teacher = stripTeacher(s); return; }
      if (/^(地点|教室|场地|上课地点|上課地點)[:：]/.test(s)) { if (!location) location = stripLoc(s); return; }
      const mixed = splitMixedLocTeacher(s);
      if (mixed) {
        if (!location && mixed.loc) location = stripLoc(mixed.loc);
        if (!teacher && mixed.tch) teacher = stripTeacher(mixed.tch);
        return;
      }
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
    const rawCells = ocr && Array.isArray(ocr.cells) ? ocr.cells : [];
    const lines = raw.map(l => {
      const rawT = l && (l.t != null ? l.t : l.text);
      const t = ocrClean(rawT == null ? '' : rawT);
      const x = Number(l && l.x) || 0;
      const y = Number(l && l.y) || 0;
      const w = Math.max(0, Number(l && l.w) || 0);
      const h = Math.max(1, Number(l && l.h) || 1);
      const els = l && Array.isArray(l.els) ? l.els : undefined;
      return { t, x, y, w, h, cx: x + w / 2, cy: y + h / 2, els };
    }).filter(l => l.t);
    if (lines.length < 4) {
      return { courses: [], sections: null, term: null, warnings: ['图片里没识别到足够的文字，换一张更清晰的课表截图试试。'] };
    }
    const allText = lines.map(l => l.t).join('\n');
    const medH = (() => { const a = lines.map(l => l.h).sort((x, y) => x - y); return a[Math.floor(a.length / 2)] || 20; })();
    const width = Number(ocr && ocr.width) || Math.max(...lines.map(l => l.x + l.w), 1);
    const height = Number(ocr && ocr.height) || Math.max(...lines.map(l => l.y + l.h), 1);

    /* 表头：1. 同行多个「星期X / 周X / Mon..Sun」；2. 同高度多行星期标签；3. 单字「一 二 三 四 五 六 日」 */
    let header = null, best = [];
    lines.forEach(l => {
      const toks = ocrDayTokens(l);
      if (toks.length > best.length) { best = toks; header = l; }
    });
    let dayCols = [], headerBottom = 0;
    if (best.length >= 2 && header) {
      dayCols = best.slice().sort((a, b) => a.cx - b.cx);
      headerBottom = header.y + header.h;
    }
    if (dayCols.length < 3) {
      const cands = lines.filter(l => ocrDayTokens(l).length === 1 && l.t.replace(/\s+/g, '').length <= 9);
      if (cands.length >= 2) {
        let bestNear = [];
        cands.forEach(anchor => {
          const near = cands.filter(l => Math.abs(l.cy - anchor.cy) <= medH * 1.5);
          if (near.length > bestNear.length) bestNear = near;
        });
        if (bestNear.length > dayCols.length) {
          const dayMap = new Map();
          bestNear.forEach(l => { const tk = ocrDayTokens(l)[0]; if (tk && !dayMap.has(tk.day)) dayMap.set(tk.day, { day: tk.day, cx: l.cx }); });
          if (dayMap.size >= 2) {
            dayCols = [...dayMap.values()].sort((a, b) => a.cx - b.cx);
            headerBottom = Math.max(...bestNear.map(l => l.y + l.h));
          }
        }
      }
    }
    if (dayCols.length < 2) {
      const single = detectSingleCharDayHeader(lines, medH, height);
      if (single) {
        dayCols = single.dayCols;
        headerBottom = single.headerBottom;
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
    dayCols = fitOcrDayColumns(uniqDays, lines, rawCells, width, headerBottom, medH);

    /* 若表头紧挨着一行纯日期号（如 25 26 27 28 29 30 31），把 headerBottom 下推越过日期行 */
    const dateRow = lines.filter(l => l.cy > headerBottom && l.cy <= headerBottom + medH * 2.2 &&
      /^(?:\d{1,2}[/.月]\d{1,2}日?|[12]?\d|3[01])(?:\s+(?:\d{1,2}[/.月]\d{1,2}日?|[12]?\d|3[01]))*$/.test(l.t.trim()));
    if (dateRow.length >= 2 || (dateRow.length === 1 && /\s/.test(dateRow[0].t))) {
      headerBottom = Math.max(headerBottom, ...dateRow.map(l => l.y + l.h));
    }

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
      /* 过滤竖排节次栏偶发把时间/杂字误识成乱序节次的情况：保持单调递增 */
      if (last && r.start < last.start) return;
      rows.push({ cy: r.cy, start: r.start, end: r.end });
    });
    const hasRows = rows.length > 0;
    const bands = [];
    rows.forEach((r, i) => {
      const top = i === 0 ? headerBottom : (rows[i - 1].cy + r.cy) / 2;
      const bottom = i === rows.length - 1 ? height : (r.cy + rows[i + 1].cy) / 2;
      bands.push({ top, bottom, start: r.start, end: r.end });
    });

    /* 按星期列归集文字行（自动切分同行跨列粘连文字；跳过表头、左侧节次列、日期/周次等噪声） */
    const colLines = cols.map(() => []);
    lines.forEach(l => {
      if (l.cy <= headerBottom || ocrNoise(l.t)) return;
      if (l.cx < leftEdge && l.x + l.w <= leftEdge + 6) return;
      const pieces = splitOcrLineByCols(l, cols, leftEdge, step);
      pieces.forEach(({ ci, line }) => {
        if (!ocrNoise(line.t)) colLines[ci].push(line);
      });
    });

    /* 归集每列的视觉课程卡片框（若有） */
    const colCells = cols.map(() => []);
    rawCells.forEach(c => {
      if (!c || !(c.w > 0 && c.h > 0)) return;
      const ccx = c.x + c.w / 2, ccy = c.y + c.h / 2;
      if (ccy <= headerBottom || ccx < leftEdge) return;
      for (let i = 0; i < cols.length; i++) {
        if (ccx >= cols[i].l && ccx < cols[i].r) { colCells[i].push(c); break; }
      }
    });

    /* 同列内优先按视觉卡片框聚合（防止无边框跨节卡片顶底留白被腰斩），未落入卡片的文字按 y 间距聚合 */
    const hasWeeksLine = s => {
      const ns = ocrNormWeekText(s);
      return /\d+\s*周/.test(ns) || /^(全|全部|全学期|全周|全學期)$/.test(ns) ||
        /^[\[【(（]?\d{1,2}\s*[-–—~至]\s*\d{1,2}\s*[Ff\]】)）]?\s*(?:[（(]?\s*[单双]\s*周?\s*[)）]?)?$/.test(ns) ||
        /^[（(]?\s*[单双]\s*周?\s*[)）]?$/.test(ns);
    };
    const blocks = [];
    const emitBlockParts = (day, groupLines, visualCell) => {
      if (!groupLines.length) return;
      const sorted = groupLines.slice().sort((a, b) => a.cy - b.cy || a.x - b.x);
      const baseCellTop = visualCell ? visualCell.y : sorted[0].y;
      const parts = [];
      let part = [];
      for (let i = 0; i < sorted.length; i++) {
        const ln = sorted[i];
        const restHasWeeks = sorted.slice(i).some(x => hasWeeksLine(x.t));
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
        const top = visualCell && parts.length === 1 ? visualCell.y : Math.min(...p.map(x => x.y));
        const bottom = visualCell && parts.length === 1 ? (visualCell.y + visualCell.h) : Math.max(...p.map(x => x.y + x.h));
        blocks.push({
          day,
          lines: p,
          top,
          bottom,
          cellTop: baseCellTop,
          hasVisualCell: !!(visualCell && parts.length === 1)
        });
      });
    };

    cols.forEach((col, ci) => {
      const list = colLines[ci].slice().sort((a, b) => a.cy - b.cy || a.x - b.x);
      const cellsHere = colCells[ci];
      const cellBuckets = cellsHere.map(() => []);
      const loose = [];
      const pad = Math.max(4, medH * 0.35);
      list.forEach(l => {
        let hit = -1;
        for (let k = 0; k < cellsHere.length; k++) {
          const c = cellsHere[k];
          if (l.cx >= c.x - pad && l.cx <= c.x + c.w + pad && l.cy >= c.y - pad && l.cy <= c.y + c.h + pad) {
            hit = k;
            break;
          }
        }
        if (hit >= 0) cellBuckets[hit].push(l);
        else loose.push(l);
      });
      cellsHere.forEach((c, k) => {
        if (cellBuckets[k].length) emitBlockParts(col.day, cellBuckets[k], c);
      });
      let cur = [];
      loose.forEach(l => {
        const last = cur[cur.length - 1];
        /* 单元格内可能因 OCR 漏识某行（如教师名）出现较大空档，放宽到 2.4 倍行高；
           相邻节次行间距远大于此值，不会把不同行带粘在一起 */
        if (last && (l.y - (last.y + last.h)) > medH * 2.4) {
          emitBlockParts(col.day, cur, null);
          cur = [];
        }
        cur.push(l);
      });
      if (cur.length) emitBlockParts(col.day, cur, null);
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
        if (b.hasVisualCell) {
          /* 有视觉卡片边界：直接按整张卡片覆盖的行带（重叠 >=36%）精确确定跨节范围 */
          const hitIdx = [];
          bands.forEach((bd, i) => {
            const bandH = Math.max(1, bd.bottom - bd.top);
            const ov = Math.min(b.bottom, bd.bottom) - Math.max(b.top, bd.top);
            if (ov >= bandH * 0.36) hitIdx.push(i);
          });
          if (hitIdx.length) {
            start = bands[hitIdx[0]].start;
            end = bands[hitIdx[hitIdx.length - 1]].end;
          } else {
            let bestD = Infinity, bi = 0;
            bands.forEach((bd, i) => { const dd = Math.abs((bd.top + bd.bottom) / 2 - cy); if (dd < bestD) { bestD = dd; bi = i; } });
            start = bands[bi].start;
            end = bands[bi].end;
          }
        } else {
          /* 纯文字块：用顶部定位起始行带，避免多行文字块底部微越下一行中线被误判成跨节 */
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
        }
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
        if (!dup) m.sessions.push({ day: s.day, start: s.start, end: s.end, weeks: s.weeks, location: s.location || c.location || '', teacher: s.teacher || c.teacher || '' });
      });
    });
    const courses = [...map.values()].filter(c => c.sessions.length);
    if (!courses.length) warnings.push('没识别出课程：尽量用清晰、正对、包含完整星期与节次的课表截图。');
    else {
      if (skipped) warnings.push('有 ' + skipped + ' 个课程块没认出周次/课名，已跳过。');
      if (inferred) warnings.push('有 ' + inferred + ' 门课没写周次，已默认全学期，导入后请核对。');
    }
    const term = detectTermDates(allText);
    const sections = detectSectionTimes(allText) || detectOcrSectionTimes(lines, leftEdge, headerBottom);
    return { courses, sections, term: term && term.start ? term : null, warnings };
  }

  /* ------------------------- WakeUp 课程表迁移解析 ------------------------- */
  /**
   * 解析 WakeUp 导出的 .wakeup_schedule 文件（5 行 JSON 格式）或等价 JSON：
   *   行 1：作息表元信息
   *   行 2：作息节次节点数组 [{ node, startTime, endTime }]
   *   行 3：学期配置 { maxWeek, startDate, tableName }
   *   行 4：课程基表 [{ id, courseName, color, note }]
   *   行 5：课程明细 [{ id, day, startNode, step, startWeek, endWeek, type(0全/1单/2双), room, teacher }]
   */
  function parseWakeUpSchedule(rawText, totalWeeks) {
    const lines = String(rawText || '').replace(/\r\n?/g, '\n').split('\n').map(s => s.trim()).filter(Boolean);
    if (!lines.length) throw new Error('文件内容为空，无法解析 WakeUp 课表');
    const parsed = [];
    for (let i = 0; i < lines.length; i++) {
      try { parsed.push(JSON.parse(lines[i])); } catch (e) { /* 忽略非 JSON 说明行 */ }
    }
    let timeNodes = null, tableCfg = null, baseArr = null, detailArr = null;
    if (parsed.length >= 5 && Array.isArray(parsed[1]) && Array.isArray(parsed[3]) && Array.isArray(parsed[4])) {
      timeNodes = parsed[1];
      tableCfg = (parsed[2] && typeof parsed[2] === 'object') ? parsed[2] : null;
      baseArr = parsed[3];
      detailArr = parsed[4];
    } else {
      /* 容错：按数组特征匹配 */
      for (const item of parsed) {
        if (Array.isArray(item) && item.length) {
          const f = item[0];
          if (f && typeof f === 'object') {
            if (!timeNodes && 'startTime' in f && 'endTime' in f) timeNodes = item;
            else if (!detailArr && 'startNode' in f && 'day' in f) detailArr = item;
            else if (!baseArr && 'courseName' in f) baseArr = item;
          }
        } else if (item && typeof item === 'object' && ('maxWeek' in item || 'startDate' in item)) {
          tableCfg = item;
        }
      }
    }
    if (!baseArr || !detailArr) throw new Error('不是有效的 WakeUp 课表文件（.wakeup_schedule）');

    const maxW = Math.max(1, Math.min(30, Number((tableCfg && tableCfg.maxWeek) || totalWeeks) || 20));
    const baseById = new Map();
    baseArr.forEach(b => {
      if (!b || !b.courseName) return;
      const rawColor = typeof b.color === 'string' ? b.color.trim() : '';
      const color = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor
        : (/^#[0-9a-fA-F]{8}$/.test(rawColor) ? '#' + rawColor.slice(3) : '');
      baseById.set(String(b.id), {
        name: String(b.courseName).trim(),
        color,
        note: String(b.note || '').trim(),
        teacher: '',
        location: '',
        sessions: []
      });
    });

    detailArr.forEach(d => {
      if (!d) return;
      const c = baseById.get(String(d.id));
      if (!c) return;
      const day = Math.max(1, Math.min(7, Number(d.day) || 1));
      const start = Math.max(1, Number(d.startNode) || 1);
      const step = Math.max(1, Number(d.step) || 1);
      const end = start + step - 1;
      const sw = Math.max(1, Number(d.startWeek) || 1);
      const ew = Math.min(maxW, Math.max(sw, Number(d.endWeek) || maxW));
      const tp = Number(d.type) || 0; // 0 全周, 1 单周, 2 双周
      const weeks = [];
      for (let w = sw; w <= ew; w++) {
        if (tp === 1 && w % 2 === 0) continue;
        if (tp === 2 && w % 2 === 1) continue;
        weeks.push(w);
      }
      if (!weeks.length) return;
      const room = String(d.room || '').trim();
      const teacher = String(d.teacher || '').trim();
      if (!c.location && room) c.location = room;
      if (!c.teacher && teacher) c.teacher = teacher;
      c.sessions.push({ day, start, end, weeks, location: room, teacher });
    });

    const courses = [...baseById.values()].filter(c => c.sessions.length > 0);
    if (!courses.length) throw new Error('WakeUp 文件里没有解析出有效课程');

    let sections = null;
    if (Array.isArray(timeNodes) && timeNodes.length) {
      const sorted = timeNodes
        .filter(n => {
          if (!n || !(Number(n.node) >= 1)) return false;
          const st = normTime(n.startTime), et = normTime(n.endTime);
          return !!(st && et && st < et);
        })
        .sort((a, b) => Number(a.node) - Number(b.node))
        .slice(0, 20)
        .map((n, i) => ({ no: i + 1, start: normTime(n.startTime), end: normTime(n.endTime) }));
      if (sorted.length >= 2) sections = sorted;
    }

    let term = null;
    if (tableCfg && typeof tableCfg.startDate === 'string' && /^\d{4}-\d{1,2}-\d{1,2}$/.test(tableCfg.startDate.trim())) {
      const p = tableCfg.startDate.trim().split('-');
      term = { start: p[0] + '-' + String(p[1]).padStart(2, '0') + '-' + String(p[2]).padStart(2, '0'), end: null };
    }
    return { courses, sections, term, warnings: [] };
  }

  /* ------------------------- .ics 日历文件导入 ------------------------- */
  function parseIcsSchedule(rawText, totalWeeks) {
    const unfolded = String(rawText || '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '');
    const blocks = unfolded.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/gi) || [];
    if (!blocks.length) throw new Error('ICS 日历里没有找到课程事件（VEVENT）');
    const maxW = Math.max(1, Math.min(30, Number(totalWeeks) || 20));
    const pad2 = n => String(n).padStart(2, '0');
    const unesc = s => String(s || '').replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N') ? ' ' : c).trim();
    const parseDT = s => {
      const m = String(s || '').match(/(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/i);
      if (!m) return null;
      if (m[4] && m[7]) {
        const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)));
        return {
          date: new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()),
          hm: pad2(dt.getHours()) + ':' + pad2(dt.getMinutes())
        };
      }
      return {
        date: new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])),
        hm: m[4] ? (m[4] + ':' + m[5]) : null
      };
    };
    const BYDAY_MAP = { MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6, SU: 7 };
    const events = [];
    blocks.forEach(blk => {
      const body = blk.replace(/BEGIN:VALARM[\s\S]*?END:VALARM/gi, '');
      const get = key => {
        const re = new RegExp('^' + key + '(?:;(?:[^:"]|"[^"]*")*)?:(.*)$', 'im');
        const m = body.match(re);
        return m ? unesc(m[1]) : '';
      };
      const name = get('SUMMARY');
      const dtStart = parseDT(get('DTSTART'));
      const dtEnd = parseDT(get('DTEND'));
      if (!name || !dtStart) return;
      const location = get('LOCATION');
      const desc = get('DESCRIPTION');
      const rrule = get('RRULE');
      let count = 1, interval = 1, untilDate = null, freq = 'WEEKLY', byDays = null;
      if (rrule) {
        const fm = rrule.match(/FREQ=([A-Z]+)/i);
        const cm = rrule.match(/COUNT=(\d+)/i);
        const im = rrule.match(/INTERVAL=(\d+)/i);
        const um = rrule.match(/UNTIL=(\d{8}(?:T\d{6}Z)?)/i);
        const bm = rrule.match(/BYDAY=([A-Z,]+)/i);
        if (fm) freq = fm[1].toUpperCase();
        if (cm) count = Math.max(1, Math.min(60, Number(cm[1])));
        if (im) interval = Math.max(1, Math.min(4, Number(im[1])));
        if (um) {
          const ud = parseDT(um[1]);
          if (ud) untilDate = ud.date;
        }
        if (bm) {
          const ds = bm[1].toUpperCase().split(',').map(x => BYDAY_MAP[x.slice(-2)]).filter(Boolean);
          if (ds.length) byDays = [...new Set(ds)].sort((a, b) => a - b);
        }
      }
      events.push({ name, dtStart, dtEnd, location, desc, count, interval, untilDate, freq, byDays });
    });
    if (!events.length) throw new Error('ICS 文件里没有有效的课程时间');

    /* 以最早课程所在周的周一作为第 1 周基准 */
    let minTime = Infinity;
    events.forEach(e => { if (e.dtStart.date.getTime() < minTime) minTime = e.dtStart.date.getTime(); });
    const base = new Date(minTime);
    const wd0 = (base.getDay() + 6) % 7;
    base.setDate(base.getDate() - wd0);
    base.setHours(0, 0, 0, 0);
    const baseUtc = Date.UTC(base.getFullYear(), base.getMonth(), base.getDate());
    const weekNumOf = d => Math.floor(Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - baseUtc) / 86400000) / 7) + 1;
    const termStart = base.getFullYear() + '-' + pad2(base.getMonth() + 1) + '-' + pad2(base.getDate());

    /* 用默认节次把 HH:MM 映射到最接近的起止节次 */
    const defSecs = (global.SakuraDomain && global.SakuraDomain.DEFAULT_SECTIONS) || [
      { no: 1, start: '08:00', end: '08:45' }, { no: 2, start: '08:55', end: '09:40' },
      { no: 3, start: '10:00', end: '10:45' }, { no: 4, start: '10:55', end: '11:40' },
      { no: 5, start: '13:30', end: '14:15' }, { no: 6, start: '14:25', end: '15:10' },
      { no: 7, start: '15:20', end: '16:05' }, { no: 8, start: '16:25', end: '17:10' },
      { no: 9, start: '17:20', end: '18:05' }, { no: 10, start: '19:00', end: '19:45' },
      { no: 11, start: '19:55', end: '20:40' }, { no: 12, start: '20:50', end: '21:35' }
    ];
    const toMin = hm => { const p = String(hm || '').split(':'); return p.length === 2 ? Number(p[0]) * 60 + Number(p[1]) : null; };
    const mapHM = (hm, isEnd) => {
      const m = toMin(hm);
      if (m == null) return 1;
      let best = 1, bestD = 1e9;
      defSecs.forEach((s, idx) => {
        const ref = toMin(isEnd ? s.end : s.start);
        const d = Math.abs(m - ref);
        if (d < bestD) { bestD = d; best = idx + 1; }
      });
      return best;
    };

    const byKey = new Map();
    const pushOcc = (ev, day, start, end, w, teacher) => {
      if (w < 1 || w > maxW) return;
      const key = ev.name;
      if (!byKey.has(key)) byKey.set(key, { name: ev.name, teacher, location: ev.location, note: '', sessions: [] });
      const c = byKey.get(key);
      if (!c.location && ev.location) c.location = ev.location;
      if (!c.teacher && teacher) c.teacher = teacher;
      const existing = c.sessions.find(s => s.day === day && s.start === start && s.end === end && (s.location || '') === (ev.location || ''));
      if (existing) {
        if (existing.weeks.indexOf(w) < 0) { existing.weeks.push(w); existing.weeks.sort((a, b) => a - b); }
      } else {
        c.sessions.push({ day, start, end, weeks: [w], location: ev.location, teacher });
      }
    };
    events.forEach(ev => {
      const d0 = ev.dtStart.date;
      const d0Utc = Date.UTC(d0.getFullYear(), d0.getMonth(), d0.getDate());
      const untilUtc = ev.untilDate ? Date.UTC(ev.untilDate.getFullYear(), ev.untilDate.getMonth(), ev.untilDate.getDate()) : null;
      const day0 = ((d0.getDay() + 6) % 7) + 1;
      const start = mapHM(ev.dtStart.hm, false);
      const end = Math.max(start, mapHM(ev.dtEnd && ev.dtEnd.hm ? ev.dtEnd.hm : ev.dtStart.hm, true));
      const tMatch = ev.desc.match(/(?:教师|老师|Teacher)[：:]\s*([^\s,，;；]+)/i);
      const teacher = tMatch ? tMatch[1] : '';
      if (ev.freq === 'DAILY') {
        let cur = new Date(d0.getTime());
        const limit = ev.untilDate ? 210 : ev.count;
        for (let k = 0; k < limit; k++) {
          const curUtc = Date.UTC(cur.getFullYear(), cur.getMonth(), cur.getDate());
          if (untilUtc != null && curUtc > untilUtc) break;
          const d = ((cur.getDay() + 6) % 7) + 1;
          pushOcc(ev, d, start, end, weekNumOf(cur), teacher);
          cur.setDate(cur.getDate() + ev.interval);
        }
        return;
      }
      const targetDays = (ev.byDays && ev.byDays.length) ? ev.byDays : [day0];
      const w0 = weekNumOf(d0);
      if (untilUtc != null) {
        for (let step = 0; step < 30; step++) {
          const w = w0 + step * ev.interval;
          if (w > maxW) break;
          targetDays.forEach(day => {
            const occDate = new Date(base.getTime());
            occDate.setDate(occDate.getDate() + (w - 1) * 7 + (day - 1));
            const occUtc = Date.UTC(occDate.getFullYear(), occDate.getMonth(), occDate.getDate());
            if (occUtc >= d0Utc && occUtc <= untilUtc) pushOcc(ev, day, start, end, w, teacher);
          });
        }
      } else {
        let emitted = 0;
        for (let step = 0; step < 30 && emitted < ev.count; step++) {
          const w = w0 + step * ev.interval;
          if (w > maxW) break;
          for (const day of targetDays) {
            if (step === 0 && day < day0) continue;
            if (emitted >= ev.count) break;
            pushOcc(ev, day, start, end, w, teacher);
            emitted++;
          }
        }
      }
    });
    const courses = [...byKey.values()].filter(c => c.sessions.length);
    if (!courses.length) throw new Error('ICS 日历中没有在学期范围内的课程');
    return { courses, sections: null, term: { start: termStart, end: null }, warnings: [] };
  }

  /* ------------------------- 主流课程表软件格式统一适配 -------------------------
   * 自动识别：
   *   1. WakeUp 课程表（.wakeup_schedule 5 行 JSON）
   *   2. 拾光课程表（ShiGuangSchedule：{ courses, timeSlots, config }）
   *   3. 小爱课程表（AISchedule：[{ name, position, teacher, weeks, day, sections:[{section}] }] 或 { courseInfos }）
   *   4. 超级课程表 / 纯纯课程表 / 嘎嘎课程表（ClassTable / Timetable：{ courseList / lessons / schedule / items } 或课程数组）
   *   5. 樱花课程表自身导出的 JSON 备份（提取当前课表）
   */
  function parseThirdPartySchedule(rawText, totalWeeks) {
    const text = String(rawText || '').replace(/^\uFEFF/, '').trim();
    if (!text) throw new Error('文件内容为空');
    const maxW = Math.max(1, Number(totalWeeks) || 20);

    /* 1. WakeUp 5 行 JSON 格式优先探测 */
    const nonEmptyLines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (nonEmptyLines.length >= 5 && nonEmptyLines[0].startsWith('{') && nonEmptyLines[1].startsWith('[')) {
      try {
        return parseWakeUpSchedule(text, maxW);
      } catch (e) { /* 不是 WakeUp，继续尝试标准 JSON */ }
    }

    let obj = null;
    try { obj = JSON.parse(text); } catch (e) {
      throw new Error('不是有效的课表 JSON 文件，请确认导出格式');
    }
    if (!obj || typeof obj !== 'object') throw new Error('课表文件格式无法识别');

    /* 2. 樱花课程表自身完整备份 JSON（兼容顶层或 { app, db: { schedules, courses } }） */
    const sakuraRoot = (obj.db && typeof obj.db === 'object') ? obj.db : obj;
    if (Array.isArray(sakuraRoot.schedules) && Array.isArray(sakuraRoot.courses) && sakuraRoot.schedules.length) {
      const targetSch = sakuraRoot.schedules.find(s => s.id === sakuraRoot.activeScheduleId) || sakuraRoot.schedules[0];
      const cs = sakuraRoot.courses.filter(c => !targetSch || c.scheduleId === targetSch.id).map(c => ({
        name: String(c.name || '').trim(),
        teacher: String(c.teacher || '').trim(),
        location: String(c.location || '').trim(),
        note: String(c.note || '').trim(),
        sessions: (c.sessions || []).map(s => ({
          day: Number(s.day) || 1,
          start: Number(s.start) || 1,
          end: Number(s.end) || Number(s.start) || 1,
          weeks: Array.isArray(s.weeks) ? s.weeks.map(Number).filter(w => w >= 1 && w <= 30) : [],
          location: String(s.location || '').trim(),
          teacher: String(s.teacher || '').trim()
        })).filter(s => s.weeks.length)
      })).filter(c => c.name && c.sessions.length);
      if (cs.length) {
        return {
          courses: cs,
          sections: Array.isArray(targetSch.sections) && targetSch.sections.length ? targetSch.sections : null,
          term: targetSch.startDate ? { start: targetSch.startDate, end: null, totalWeeks: Number(targetSch.totalWeeks) || 0 } : null,
          warnings: [],
          sourceApp: '樱花课程表'
        };
      }
    }

    /* 3. 提取候选课程数组与可选作息/学期配置 */
    const rawArr = Array.isArray(obj) ? obj
      : (Array.isArray(obj.courses) ? obj.courses
        : Array.isArray(obj.courseInfos) ? obj.courseInfos
        : Array.isArray(obj.courseList) ? obj.courseList
        : Array.isArray(obj.lessons) ? obj.lessons
        : Array.isArray(obj.schedule) ? obj.schedule
        : Array.isArray(obj.items) ? obj.items
        : Array.isArray(obj.data) ? obj.data
        : (obj.data && Array.isArray(obj.data.courses) ? obj.data.courses : []));

    if (!rawArr.length) throw new Error('JSON 中没有找到课程列表');

    /* 识别来源软件名（用于友好提示） */
    let sourceApp = '第三方课表';
    if (Array.isArray(obj.timeSlots) && obj.config) sourceApp = '拾光课程表';
    else if (Array.isArray(obj.courseInfos) || (rawArr[0] && Array.isArray(rawArr[0].sections) && rawArr[0].sections[0] && rawArr[0].sections[0].section != null)) sourceApp = '小爱课程表';
    else if (Array.isArray(obj.courseList) || (rawArr[0] && (rawArr[0].startNode != null || rawArr[0].courseName != null))) sourceApp = '超级 / 纯纯课程表';
    else if (Array.isArray(obj.lessons) || Array.isArray(obj.schedule)) sourceApp = '嘎嘎 / 通用课表';

    const byName = new Map();
    const parseWeeksAny = (it) => {
      if (Array.isArray(it.weeks) && it.weeks.length) {
        return [...new Set(it.weeks.map(Number).filter(w => w >= 1 && w <= 30))].sort((a, b) => a - b);
      }
      if (typeof it.weeks === 'string' && it.weeks.trim()) {
        return D.parseWeeks(it.weeks, maxW);
      }
      if (typeof it.weekStr === 'string' && it.weekStr.trim()) {
        return D.parseWeeks(it.weekStr, maxW);
      }
      const sw = Number(it.startWeek || it.fromWeek || 0);
      const ew = Number(it.endWeek || it.toWeek || 0);
      if (sw >= 1 && ew >= sw) {
        const wt = Number(it.weekType != null ? it.weekType : (it.type != null ? it.type : 0)); // 0全 1单 2双
        const arr = [];
        for (let w = sw; w <= Math.min(30, ew); w++) {
          if (wt === 1 && w % 2 === 0) continue;
          if (wt === 2 && w % 2 === 1) continue;
          arr.push(w);
        }
        return arr;
      }
      return Array.from({ length: maxW }, (_, i) => i + 1);
    };

    rawArr.forEach(it => {
      if (!it || typeof it !== 'object') return;
      const name = String(it.name || it.courseName || it.className || it.title || '').trim();
      if (!name) return;
      const teacher = String(it.teacher || it.teacherName || it.instructor || '').trim();
      const loc = String(it.position || it.location || it.classroom || it.room || it.place || '').trim();
      const note = String(it.note || it.remark || '').trim();

      /* 若条目已带标准 sessions 数组（如嘎嘎课程表/部分 JSON） */
      if (Array.isArray(it.sessions) && it.sessions.length && typeof it.sessions[0] === 'object' && it.sessions[0].day != null) {
        let c = byName.get(name);
        if (!c) { c = { name, teacher, location: loc, note, sessions: [] }; byName.set(name, c); }
        it.sessions.forEach(s => {
          const day = Math.min(7, Math.max(1, Number(s.day) || 1));
          const start = Math.max(1, Number(s.start != null ? s.start : s.startSection) || 1);
          const end = Math.max(start, Number(s.end != null ? s.end : (s.endSection != null ? s.endSection : start + (Number(s.step) || 1) - 1)) || start);
          const weeks = parseWeeksAny(s);
          if (weeks.length) c.sessions.push({ day, start, end, weeks, location: String(s.location || s.position || loc).trim(), teacher: String(s.teacher || teacher).trim() });
        });
        return;
      }

      const dayRaw = it.day != null ? it.day : (it.dayOfWeek != null ? it.dayOfWeek : it.weekday);
      const day = Math.min(7, Math.max(1, Number(dayRaw) || 1));
      let start = 1, end = 1;
      let ranges = null; // 非连续节次时拆成多个连续区间
      if (Array.isArray(it.sections) && it.sections.length) {
        const nums = it.sections.map(s => Number(typeof s === 'object' ? (s.section != null ? s.section : s.no) : s)).filter(n => n >= 1 && n <= 20).sort((a, b) => a - b);
        if (nums.length) {
          ranges = [];
          let rs = nums[0], re = nums[0];
          for (let i = 1; i < nums.length; i++) {
            if (nums[i] === re + 1) { re = nums[i]; continue; }
            ranges.push([rs, re]);
            rs = re = nums[i];
          }
          ranges.push([rs, re]);
        }
      } else {
        start = Math.max(1, Number(it.startSection != null ? it.startSection : (it.startNode != null ? it.startNode : it.start)) || 1);
        const step = Number(it.step || it.length || it.span || 0);
        end = Number(it.endSection != null ? it.endSection : (it.endNode != null ? it.endNode : (it.end != null ? it.end : (step > 0 ? start + step - 1 : start)))) || start;
        if (end < start) end = start;
      }
      const weeks = parseWeeksAny(it);
      if (!weeks.length) return;
      let c = byName.get(name);
      if (!c) {
        c = { name, teacher, location: loc, note, sessions: [] };
        byName.set(name, c);
      } else {
        if (!c.teacher && teacher) c.teacher = teacher;
        if (!c.location && loc) c.location = loc;
      }
      if (ranges && ranges.length) {
        ranges.forEach(([s0, s1]) => c.sessions.push({ day, start: s0, end: s1, weeks, location: loc, teacher }));
      } else {
        c.sessions.push({ day, start, end, weeks, location: loc, teacher });
      }
    });

    const courses = [...byName.values()].filter(c => c.sessions.length);
    if (!courses.length) throw new Error('没能从该课表文件中识别出有效课程');

    /* 提取作息时间（拾光 timeSlots / 通用 sections / nodes） */
    const rawSlots = Array.isArray(obj.timeSlots) ? obj.timeSlots
      : (Array.isArray(obj.sections) ? obj.sections
        : (Array.isArray(obj.nodes) ? obj.nodes : []));
    const sections = rawSlots
      .map((s, idx) => ({
        no: Number(s && (s.number != null ? s.number : (s.no != null ? s.no : s.node))) || (idx + 1),
        start: normTime(s && (s.startTime || s.start)),
        end: normTime(s && (s.endTime || s.end))
      }))
      .filter(s => s.start && s.end)
      .sort((a, b) => a.no - b.no);

    /* 提取开学日期 */
    const cfg = obj.config && typeof obj.config === 'object' ? obj.config : obj;
    const sdRaw = String(cfg.semesterStartDate || cfg.startDate || cfg.termStart || '').trim();
    const term = /^\d{4}-\d{2}-\d{2}$/.test(sdRaw) ? { start: sdRaw, end: null } : null;

    return {
      courses,
      sections: sections.length ? sections : null,
      term,
      warnings: [],
      sourceApp
    };
  }

  /* ------------------------- 主入口 ------------------------- */
  async function importFile(file, totalWeeks) {
    const type = detectType(file);
    if (!type) throw new Error('只支持 PDF / Word / Excel / 主流课表（WakeUp / 拾光 / 小爱 / 超级 / 纯纯）/ ICS / 文本文件');
    const buf = await file.arrayBuffer();
    let courses = [];
    let text = '';
    let sections = null;
    if (type === 'wakeup') {
      return parseWakeUpSchedule(bufToText(buf), totalWeeks);
    } else if (type === 'ics') {
      return parseIcsSchedule(bufToText(buf), totalWeeks);
    } else if (type === 'json') {
      return parseThirdPartySchedule(bufToText(buf), totalWeeks);
    } else if (type === 'pdf') {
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
      const dr = await extractDocx(buf);
      text = dr.text || '';
      courses = parseTimetableText(text, totalWeeks);
      if (!courses.length && dr.tables && dr.tables.length) {
        for (const tb of dr.tables) {
          courses = parseGrid(tb, totalWeeks);
          if (!courses.length) courses = parseWeekGrid(tb);
          if (courses.length) break;
        }
      }
      sections = detectSectionTimes(text);
    } else if (type === 'xlsx') {
      const r = extractXlsx(buf);
      const list = (r.sheets && r.sheets.length) ? r.sheets : [{ rows: r.rows, text: r.text }];
      text = r.text;
      for (const sh of list) {
        let c = parseTimetableText(sh.text, totalWeeks);
        if (!c.length) c = parseGrid(sh.rows, totalWeeks);
        if (!c.length) c = parseWeekGrid(sh.rows);
        if (c.length) {
          courses = c;
          text = sh.text;
          break;
        }
      }
      sections = detectSectionTimes(text);
    } else if (type === 'text') {
      text = bufToText(buf);
      const trimmed = text.replace(/^\uFEFF/, '').trim();
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try { return parseThirdPartySchedule(trimmed, totalWeeks); } catch (e) { /* 回退到普通文本课表 */ }
      }
      if ((file.name || '').toLowerCase().endsWith('.csv')) {
        const csvRes = D.csvToCourses(text, totalWeeks);
        if (csvRes && csvRes.courses && csvRes.courses.length) courses = csvRes.courses;
        if (!courses.length) courses = parseGrid(D.parseCSVText(text), totalWeeks);
        if (!courses.length) courses = parseWeekGrid(D.parseCSVText(text));
      }
      if (!courses.length) courses = parseTimetableText(text, totalWeeks);
      if (!courses.length) {
        const csvRes = D.csvToCourses(text, totalWeeks);
        if (csvRes && csvRes.courses && csvRes.courses.length) courses = csvRes.courses;
      }
      sections = detectSectionTimes(text);
    }
    if (!courses.length) throw new Error('没能识别出课程，试试换个文件，或用 AI 助手粘贴文字');
    return { courses, term: detectTermDates(text), sections };
  }

  global.SakuraImport = {
    importFile, detectType, bufToText, htmlTablesToRows, parseTimetableText, parseGrid, parseCellAll, parseWeekGrid,
    pdfToColumnText, pdfToGrid, pdfItemsToText, pdfDayColumns, parseEduPdfColumn, parsePdfCourseColumns,
    detectPdfSectionTimes, detectPeriodFromCell, detectSectionTimes, detectOcrSectionTimes, detectOcrCells,
    ocrPeriodOf, detectTermDates, parseTimetableJson, normalizeSections, normTime, visionPrompt, parseOcrTimetable,
    parseWakeUpSchedule, parseIcsSchedule, parseThirdPartySchedule
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.SakuraImport;
})(typeof window !== 'undefined' ? window : globalThis);
