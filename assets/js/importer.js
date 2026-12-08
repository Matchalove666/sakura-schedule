/* ============================================================================
 * importer.js — 智能导入：PDF / Word(.docx) / Excel(.xlsx) → 识别课程表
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

  /* ------------------------- Excel 网格 → 课程 ------------------------- */
  /* 行=节次、列=星期，单元格内是「课程名/教师/周次/教室」 */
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

    // 找节次列：第一列里形如「N-M节」或「第N-M节」
    let periodCol = -1;
    for (let c = 0; c < 3; c++) {
      for (let r = headerRow + 1; r < rows.length; r++) {
        const v = String((rows[r] || [])[c] == null ? '' : (rows[r] || [])[c]).replace(/\s+/g, '');
        if (/^\d+[-–—~]+\d+节$/.test(v) || /^第\d+[-–—~]+\d+节$/.test(v) || /^\d+[-–—~]+\d+$/.test(v)) { periodCol = c; break; }
      }
      if (periodCol >= 0) break;
    }
    if (periodCol < 0) return [];

    const courses = [];
    for (let r = headerRow + 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const pv = String(row[periodCol] == null ? '' : row[periodCol]).replace(/\s+/g, '').replace(/^第/, '').replace(/节$/, '');
      const pm = pv.match(/^(\d+)[-–—~]+(\d+)$/);
      if (!pm) continue;
      const start = Number(pm[1]), end = Number(pm[2]);
      for (const d in dayCols) {
        const cell = row[dayCols[d]];
        if (!cell || !String(cell).trim()) continue;
        const info = parseCell(String(cell), Number(d) + 1, start, end, maxWeeks);
        if (info) courses.push(info);
      }
    }
    // 归并
    const map = new Map();
    for (const c of courses) {
      const key = c.name;
      if (!map.has(key)) map.set(key, { name: c.name, teacher: c.teacher, location: c.location, sessions: [] });
      const m = map.get(key);
      if (c.teacher && !m.teacher) m.teacher = c.teacher;
      if (c.location && !m.location) m.location = c.location;
      if (!m.sessions.some(s => s.day === c.sessions[0].day && s.start === c.sessions[0].start && s.end === c.sessions[0].end))
        m.sessions.push(c.sessions[0]);
    }
    return [...map.values()];
  }

  function parseCell(text, day, start, end, maxWeeks) {
    const lines = String(text).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (!lines.length) return null;
    let name = lines[0].replace(/\s+/g, '');
    name = name.replace(/\[.*?\]$/, ''); // 去掉 [班号]
    if (!name) return null;
    let teacher = '', location = '', weeks = null;
    for (let i = 1; i < lines.length; i++) {
      const ln = lines[i].replace(/\s+/g, '');
      if (!ln) continue;
      if (weeks == null && /^\d/.test(ln) && /周$/.test(ln)) weeks = ln;
      else if (/[\u4e00-\u9fa5]/.test(ln) && !/[，,、]/.test(ln) && location === '') location = ln;
      else if (location === '' && /^[A-Za-z0-9]/.test(ln)) location = ln;
      else teacher += (teacher ? ',' : '') + ln;
    }
    const wk = weeks ? D.parseWeeks(weeks, maxWeeks) : [];
    if (!wk.length) return null;
    return { name, teacher, location, sessions: [{ day, start, end, weeks: wk }] };
  }

  /* ------------------------- 文件 → 文本 ------------------------- */
  function detectType(file) {
    const n = (file.name || '').toLowerCase();
    if (n.endsWith('.pdf')) return 'pdf';
    if (n.endsWith('.docx') || n.endsWith('.doc')) return 'docx';
    if (n.endsWith('.xlsx') || n.endsWith('.xls')) return 'xlsx';
    return '';
  }

  async function extractPdf(arrayBuffer) {
    const pdfjs = global.pdfjsLib;
    if (!pdfjs) throw new Error('PDF 解析组件没加载');
    if (global.PDFJS_WORKER_SRC && !pdfjs.GlobalWorkerOptions.workerSrc) {
      try {
        const blob = new Blob([global.PDFJS_WORKER_SRC], { type: 'text/javascript' });
        pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
      } catch (e) { /* 走主线程 */ }
    }
    const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
    let text = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      content.items.forEach(it => { text += it.str + ' '; });
      text += '\n';
    }
    return text;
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
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) dates.push({ y, mo, d, idx: m.index });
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

  /* ------------------------- 主入口 ------------------------- */
  async function importFile(file, totalWeeks) {
    const type = detectType(file);
    if (!type) throw new Error('只支持 PDF / Word / Excel 文件');
    const buf = await file.arrayBuffer();
    let courses = [];
    let text = '';
    if (type === 'pdf') {
      text = await extractPdf(buf);
      courses = parseTimetableText(text, totalWeeks);
    } else if (type === 'docx') {
      text = await extractDocx(buf);
      courses = parseTimetableText(text, totalWeeks);
    } else if (type === 'xlsx') {
      const r = extractXlsx(buf);
      text = r.text;
      courses = parseTimetableText(text, totalWeeks);
      if (!courses.length) courses = parseGrid(r.rows, totalWeeks);
    }
    if (!courses.length) throw new Error('没能识别出课程，试试换个文件，或用 AI 助手粘贴文字');
    return { courses, term: detectTermDates(text), sections: detectSectionTimes(text) };
  }

  global.SakuraImport = { importFile, parseTimetableText, parseGrid, detectSectionTimes };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.SakuraImport;
})(typeof window !== 'undefined' ? window : globalThis);
