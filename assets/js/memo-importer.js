/* ============================================================================
 * memo-importer.js — 任务栏多格式导入解析器
 * 支持主流备忘 / 待办 / 日历格式：
 *   1. .ics (iCalendar VTODO / VEVENT：Apple/Google/系统日历、滴答清单、Nextcloud Tasks)
 *   2. .csv (滴答清单 TickTick、Todoist、Notion、Excel、通用 CSV)
 *   3. .json (樱花备忘、Tasks.org、Super Productivity、Todoist、通用备忘 JSON)
 *   4. .md / .txt (Markdown 任务清单 - [ ] / - [x]、Obsidian Tasks 📅/⏰/🔺⏫、手机备忘纯文本)
 * ==========================================================================*/
(function (global) {
  'use strict';

  function cleanStr(s) {
    return String(s == null ? '' : s).replace(/^\uFEFF/, '').trim();
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function parseDateTime(raw) {
    const s = cleanStr(raw);
    if (!s) return { due: '', dueTime: '' };
    /* iCalendar YYYYMMDD or YYYYMMDDTHHMMSS(Z) */
    let m = s.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
    if (m) {
      return {
        due: m[1] + '-' + m[2] + '-' + m[3],
        dueTime: (m[4] && m[5]) ? (m[4] + ':' + m[5]) : ''
      };
    }
    /* ISO / common YYYY-MM-DD / YYYY/MM/DD [HH:MM] */
    m = s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ Tt]+(\d{1,2}):(\d{2}))?/);
    if (m) {
      return {
        due: m[1] + '-' + pad2(m[2]) + '-' + pad2(m[3]),
        dueTime: (m[4] && m[5]) ? (pad2(m[4]) + ':' + m[5]) : ''
      };
    }
    return { due: '', dueTime: '' };
  }

  function parsePriority(raw, isIcs) {
    if (raw == null || raw === '') return 0;
    const s = cleanStr(raw).toLowerCase();
    if (isIcs) {
      const n = Number(s);
      if (n >= 1 && n <= 4) return 2;
      if (n === 5) return 1;
      return 0;
    }
    if (/紧急|high|urgent|p1|p4|highest|critical|!!|🔺/.test(s) || s === '2' || s === '5') return 2;
    if (/重要|medium|med|normal-high|p2|p3|important|!|⏫|🔼/.test(s) || s === '1' || s === '3') return 1;
    return 0;
  }

  function unescapeIcs(v) {
    return String(v || '')
      .replace(/\\n/gi, '\n')
      .replace(/\\,/g, ',')
      .replace(/\\;/g, ';')
      .replace(/\\\\/g, '\\')
      .trim();
  }

  /** 解析 .ics (VTODO / VEVENT) */
  function parseICS(text) {
    const src = String(text || '').replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').replace(/\r/g, '\n');
    const items = [];
    const blockRe = /BEGIN:(VTODO|VEVENT)([\s\S]*?)END:\1/gi;
    let m;
    while ((m = blockRe.exec(src))) {
      const body = m[2];
      const get = key => {
        const rm = body.match(new RegExp('^' + key + '(?:;[^:]*)?:(.*)$', 'im'));
        return rm ? unescapeIcs(rm[1]) : '';
      };
      const title = get('SUMMARY');
      if (!title) continue;
      const note = get('DESCRIPTION');
      const dtRaw = get('DUE') || get('DTSTART');
      const dt = parseDateTime(dtRaw);
      const pri = parsePriority(get('PRIORITY'), true);
      const status = get('STATUS').toUpperCase();
      items.push({
        text: title.slice(0, 120),
        note: note.slice(0, 500),
        due: dt.due,
        dueTime: dt.dueTime,
        priority: pri,
        pinned: pri === 2,
        done: status === 'COMPLETED' || status === 'CANCELLED'
      });
    }
    return { items, format: 'ics' };
  }

  /** RFC4180 轻量 CSV 分行解析 */
  function parseCsvRows(text) {
    const s = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) {
        if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') q = false;
        else cell += ch;
      } else {
        if (ch === '"') q = true;
        else if (ch === ',') { row.push(cell); cell = ''; }
        else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
        else cell += ch;
      }
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(c => cleanStr(c) !== ''));
  }

  /** 解析 .csv (滴答清单 / Todoist / Notion / Excel / 手机备忘) */
  function parseCSV(text) {
    const rows = parseCsvRows(text);
    if (!rows.length) return { items: [], format: 'csv' };
    const head = rows[0].map(h => cleanStr(h).toLowerCase());
    const findCol = pats => head.findIndex(h => pats.some(p => p.test(h)));
    const iTitle = findCol([/^(标题|名称|任务|内容|事项|title|name|task|subject|summary)$/]);
    const iNote = findCol([/^(备注|详情|描述|说明|note|notes|description|content|body|memo)$/]);
    const iDue = findCol([/^(截止日期|日期|到期|due|due date|date|duedate|start date)$/]);
    const iTime = findCol([/^(时间|提醒时间|due time|time|duetime)$/]);
    const iPri = findCol([/^(优先级|重要程度|重要等级|priority|level)$/]);
    const iDone = findCol([/^(状态|已完成|完成|done|completed|status|checked)$/]);
    const iPin = findCol([/^(置顶|星标|pinned|starred|pin|favorite)$/]);

    const hasHeader = iTitle >= 0 || iDue >= 0 || iNote >= 0;
    const startRow = hasHeader ? 1 : 0;
    const colTitle = iTitle >= 0 ? iTitle : 0;
    const items = [];
    for (let r = startRow; r < rows.length; r++) {
      const cols = rows[r];
      const title = cleanStr(cols[colTitle]);
      if (!title) continue;
      const note = (iNote >= 0 && iNote !== colTitle) ? cleanStr(cols[iNote]) : '';
      const dt = iDue >= 0 ? parseDateTime(cols[iDue]) : { due: '', dueTime: '' };
      let dueTime = dt.dueTime;
      if (iTime >= 0 && !dueTime) {
        const tm = cleanStr(cols[iTime]).match(/(\d{1,2}):(\d{2})/);
        if (tm) dueTime = pad2(tm[1]) + ':' + tm[2];
      }
      const pri = iPri >= 0 ? parsePriority(cols[iPri], false) : 0;
      const doneRaw = iDone >= 0 ? cleanStr(cols[iDone]).toLowerCase() : '';
      const done = /^(true|1|yes|y|done|completed|已完成|完成|√|✓|x)$/.test(doneRaw);
      const pinRaw = iPin >= 0 ? cleanStr(cols[iPin]).toLowerCase() : '';
      const pinned = /^(true|1|yes|y|starred|pinned|是|置顶|★)$/.test(pinRaw);
      items.push({ text: title.slice(0, 120), note: note.slice(0, 500), due: dt.due, dueTime, priority: pri, pinned, done });
    }
    return { items, format: 'csv' };
  }

  /** 解析 .json (樱花备忘 / Todoist / Tasks.org / Super Productivity / 通用 JSON) */
  function parseJSON(text) {
    let data;
    try { data = JSON.parse(cleanStr(text)); } catch (e) { return { items: [], format: 'json', error: 'JSON 格式不对' }; }
    const arr = Array.isArray(data) ? data
      : (data && Array.isArray(data.memos) ? data.memos
      : (data && Array.isArray(data.tasks) ? data.tasks
      : (data && Array.isArray(data.items) ? data.items
      : (data && Array.isArray(data.notes) ? data.notes
      : (data && Array.isArray(data.data) ? data.data : null)))));
    if (!arr) return { items: [], format: 'json', error: '未识别到任务列表' };
    const items = [];
    arr.forEach(it => {
      if (!it || typeof it !== 'object') return;
      const rawTitle = it.text || it.title || it.content || it.name || it.summary || it.task || '';
      const title = cleanStr(rawTitle);
      if (!title) return;
      const rawNote = it.note || it.description || it.desc || it.body || (it.title && it.content ? it.content : '') || '';
      const dt = parseDateTime(it.due || it.dueDate || it.due_date || it.date || (it.due && it.due.date) || '');
      let dueTime = it.dueTime || it.due_time || dt.dueTime || '';
      if (dueTime) {
        const tm = String(dueTime).match(/(\d{1,2}):(\d{2})/);
        dueTime = tm ? (pad2(tm[1]) + ':' + tm[2]) : '';
      }
      const pri = parsePriority(it.priority, false);
      const done = !!(it.done || it.completed || it.checked || it.isCompleted || String(it.status || '').toUpperCase() === 'COMPLETED');
      const pinned = !!(it.pinned || it.starred || it.isPinned || it.favorite);
      items.push({ text: title.slice(0, 120), note: cleanStr(rawNote).slice(0, 500), due: dt.due, dueTime, priority: pri, pinned, done });
    });
    return { items, format: 'json' };
  }

  /** 解析 .md / .txt (Markdown 任务清单 / Obsidian Tasks / 手机自带备忘纯文本) */
  function parseText(text) {
    const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/);
    const items = [];
    lines.forEach(raw => {
      let line = raw.trim();
      if (!line || /^#{1,6}\s/.test(line) || /^---+$/.test(line)) return;
      let done = false;
      const cb = line.match(/^(?:[-*+]\s+)?\[([ xX✓√])\]\s*(.+)$/);
      if (cb) {
        done = cb[1] !== ' ';
        line = cb[2].trim();
      } else {
        line = line.replace(/^(?:[-*+•·]\s+|\d+[.、)]\s+)/, '').trim();
      }
      if (!line) return;
      /* 提取 Obsidian Tasks 日期/时间/优先级标记 */
      let due = '', dueTime = '', pri = 0;
      const dm = line.match(/(?:📅|📆|🗓️|due:\s*)\s*(\d{4}[-/.]\d{1,2}[-/.]\d{1,2})/i);
      if (dm) {
        const dt = parseDateTime(dm[1]);
        due = dt.due;
        line = line.replace(dm[0], ' ');
      }
      const tm = line.match(/(?:⏰|🕒|time:\s*)\s*(\d{1,2}:\d{2})/i);
      if (tm) {
        dueTime = pad2(tm[1].split(':')[0]) + ':' + tm[1].split(':')[1];
        line = line.replace(tm[0], ' ');
      }
      if (/[🔺‼]|!{2,}/.test(line)) { pri = 2; line = line.replace(/[🔺‼]/g, ' '); }
      else if (/[⏫🔼]/.test(line)) { pri = 1; line = line.replace(/[⏫🔼]/g, ' '); }
      const pinned = /★|⭐/.test(line);
      line = line.replace(/[★⭐]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!line) return;
      items.push({ text: line.slice(0, 120), note: '', due, dueTime, priority: pri, pinned, done });
    });
    return { items, format: 'text' };
  }

  /** 自动按扩展名与内容分流解析 */
  function parseAuto(text, filename) {
    const raw = cleanStr(text);
    const name = String(filename || '').toLowerCase();
    if (!raw) return { items: [], format: 'empty' };
    if (/\.ics$/.test(name) || /BEGIN:V(CALENDAR|TODO|EVENT)/i.test(raw)) return parseICS(raw);
    if (/\.json$/.test(name) || /^[\[{]/.test(raw)) {
      const r = parseJSON(raw);
      if (r.items.length || /\.json$/.test(name)) return r;
    }
    if (/\.csv$/.test(name)) return parseCSV(raw);
    if (/\.(md|markdown|txt)$/.test(name)) return parseText(raw);
    /* 兜底嗅探 CSV vs 纯文本 */
    if (raw.indexOf(',') >= 0 && /(标题|title|task|due|日期)/i.test(raw.split(/\r?\n/)[0] || '')) {
      return parseCSV(raw);
    }
    return parseText(raw);
  }

  const API = { parseICS, parseCSV, parseJSON, parseText, parseAuto, parseDateTime };
  global.SakuraMemoImporter = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
