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

  function validDate(y, mo, d) {
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
    const dt = new Date(y, mo - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
  }

  function validHM(h, mi) {
    return h >= 0 && h <= 23 && mi >= 0 && mi <= 59;
  }

  function formatLocalDate(dt, hasTime) {
    if (!(dt instanceof Date) || isNaN(dt.getTime())) return { due: '', dueTime: '' };
    return {
      due: dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()),
      dueTime: hasTime ? (pad2(dt.getHours()) + ':' + pad2(dt.getMinutes())) : ''
    };
  }

  function parseDateTime(raw) {
    if (raw && typeof raw === 'object') {
      raw = raw.datetime || raw.date || raw.start || '';
    }
    const s = cleanStr(raw);
    if (!s) return { due: '', dueTime: '' };
    /* iCalendar YYYYMMDD or YYYYMMDDTHHMMSS(Z) */
    let m = s.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z|[+-]\d{2}:?\d{2})?)?$/i);
    if (m) {
      const y = +m[1], mo = +m[2], d = +m[3];
      if (!validDate(y, mo, d)) return { due: '', dueTime: '' };
      if (m[4] != null && m[5] != null) {
        const h = +m[4], mi = +m[5], sec = +(m[6] || 0);
        if (!validHM(h, mi)) return { due: '', dueTime: '' };
        if (m[7]) {
          const tz = m[7].toUpperCase() === 'Z' ? 'Z' : (m[7].includes(':') ? m[7] : (m[7].slice(0, 3) + ':' + m[7].slice(3)));
          const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${pad2(sec)}${tz}`;
          return formatLocalDate(new Date(iso), true);
        }
        return { due: m[1] + '-' + m[2] + '-' + m[3], dueTime: m[4] + ':' + m[5] };
      }
      return { due: m[1] + '-' + m[2] + '-' + m[3], dueTime: '' };
    }
    /* ISO / common YYYY-MM-DD / YYYY/MM/DD [HH:MM[:SS][Z|±HH:MM]] */
    m = s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ Tt]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?/);
    if (m) {
      const y = +m[1], mo = +m[2], d = +m[3];
      if (!validDate(y, mo, d)) return { due: '', dueTime: '' };
      if (m[4] != null && m[5] != null) {
        const h = +m[4], mi = +m[5], sec = +(m[6] || 0);
        if (!validHM(h, mi)) return { due: m[1] + '-' + pad2(mo) + '-' + pad2(d), dueTime: '' };
        if (m[7]) {
          const tz = m[7].toUpperCase() === 'Z' ? 'Z' : (m[7].includes(':') ? m[7] : (m[7].slice(0, 3) + ':' + m[7].slice(3)));
          const iso = `${m[1]}-${pad2(mo)}-${pad2(d)}T${pad2(h)}:${pad2(mi)}:${pad2(sec)}${tz}`;
          return formatLocalDate(new Date(iso), true);
        }
        return { due: m[1] + '-' + pad2(mo) + '-' + pad2(d), dueTime: pad2(h) + ':' + m[5] };
      }
      return { due: m[1] + '-' + pad2(mo) + '-' + pad2(d), dueTime: '' };
    }
    return { due: '', dueTime: '' };
  }

  function parsePriority(raw, isIcs, isTodoist) {
    if (raw == null || raw === '') return 0;
    const s = cleanStr(raw).toLowerCase();
    if (isIcs) {
      const n = Number(s);
      if (n >= 1 && n <= 4) return 2;
      if (n === 5) return 1;
      return 0;
    }
    if (isTodoist) {
      /* Todoist CSV: 1=最高(p1), 2=高(p2), 3=中(p3), 4=普通(p4) */
      if (s === '1' || s === 'p1') return 2;
      if (s === '2' || s === 'p2' || s === '3' || s === 'p3') return 1;
      if (s === '4' || s === 'p4') return 0;
    }
    if (/紧急|high|urgent|p1|highest|critical|!!|🔺/u.test(s) || s === '2' || s === '5') return 2;
    if (/重要|medium|med|normal-high|p2|important|!|⏫|🔼/u.test(s) || s === '1' || s === '3') return 1;
    return 0;
  }

  function unescapeIcs(v) {
    return String(v || '')
      .replace(/\\([nN,;\\])/g, (_, ch) => (ch === 'n' || ch === 'N') ? '\n' : ch)
      .trim();
  }

  /** 解析 .ics (VTODO / VEVENT) */
  function parseICS(text) {
    const src = String(text || '').replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').replace(/\r/g, '\n');
    const items = [];
    const blockRe = /BEGIN:(VTODO|VEVENT)([\s\S]*?)END:\1/gi;
    let m;
    while ((m = blockRe.exec(src))) {
      const body = m[2].replace(/BEGIN:VALARM[\s\S]*?END:VALARM/gi, '');
      const get = key => {
        const rm = body.match(new RegExp('^' + key + '(?:;(?:[^:"]|"[^"]*")*)?:(.*)$', 'im'));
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

    const titlePats = [/^(标题|名称|任务|内容|事项|title|name|task|subject|summary)$/];
    const notePats = [/^(备注|详情|描述|说明|note|notes|description|body|memo)$/];
    const duePats = [/^(截止日期|日期|到期|due|due date|date|duedate|start date)$/];
    const timePats = [/^(时间|提醒时间|due time|time|duetime)$/];
    const priPats = [/^(优先级|重要程度|重要等级|priority|level)$/];
    const donePats = [/^(状态|已完成|完成|done|completed|status|checked)$/];
    const pinPats = [/^(置顶|星标|pinned|starred|pin|favorite)$/];

    /* 滴答清单 CSV 前几行是导出元信息（Date/Version），扫描前 10 行定位真正表头 */
    let headerIdx = -1;
    for (let r = 0; r < Math.min(rows.length, 10); r++) {
      const h = rows[r].map(c => cleanStr(c).toLowerCase());
      const hits = [titlePats, notePats, duePats, priPats, donePats].filter(pats => h.some(x => pats.some(p => p.test(x)))).length
        + (h.includes('content') ? 1 : 0);
      if (hits >= 2 || (r === 0 && (hits >= 1))) { headerIdx = r; break; }
    }

    const head = headerIdx >= 0 ? rows[headerIdx].map(h => cleanStr(h).toLowerCase()) : [];
    const findCol = pats => head.findIndex(h => pats.some(p => p.test(h)));
    let iTitle = findCol(titlePats);
    let iNote = findCol(notePats);
    const iContent = head.indexOf('content');
    const iType = head.indexOf('type');
    const isTodoist = iType === 0 && iContent >= 0;
    if (iTitle < 0 && iContent >= 0) iTitle = iContent;
    else if (iNote < 0 && iContent >= 0 && iContent !== iTitle) iNote = iContent;
    const iDue = findCol(duePats);
    const iTime = findCol(timePats);
    const iPri = findCol(priPats);
    const iDone = findCol(donePats);
    const iPin = findCol(pinPats);

    const hasHeader = headerIdx >= 0 && (iTitle >= 0 || iDue >= 0 || iNote >= 0);
    const startRow = hasHeader ? headerIdx + 1 : 0;
    const colTitle = iTitle >= 0 ? iTitle : 0;
    const items = [];
    for (let r = startRow; r < rows.length; r++) {
      const cols = rows[r];
      if (isTodoist) {
        const rowType = cleanStr(cols[iType]).toLowerCase();
        if (rowType && rowType !== 'task') continue;
      }
      const title = cleanStr(cols[colTitle]);
      if (!title) continue;
      const note = (iNote >= 0 && iNote !== colTitle) ? cleanStr(cols[iNote]) : '';
      const dt = iDue >= 0 ? parseDateTime(cols[iDue]) : { due: '', dueTime: '' };
      let dueTime = dt.dueTime;
      if (iTime >= 0 && !dueTime) {
        const tm = cleanStr(cols[iTime]).match(/(\d{1,2}):(\d{2})/);
        if (tm) dueTime = pad2(tm[1]) + ':' + tm[2];
      }
      const pri = iPri >= 0 ? parsePriority(cols[iPri], false, isTodoist) : 0;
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
    const root = (data && data.db && typeof data.db === 'object') ? data.db : data;
    const arr = Array.isArray(root) ? root
      : (root && Array.isArray(root.memos) ? root.memos
      : (root && Array.isArray(root.tasks) ? root.tasks
      : (root && Array.isArray(root.items) ? root.items
      : (root && Array.isArray(root.notes) ? root.notes
      : (root && Array.isArray(root.data) ? root.data : null)))));
    if (!arr) return { items: [], format: 'json', error: '未识别到任务列表' };
    const items = [];
    arr.forEach(it => {
      if (!it || typeof it !== 'object') return;
      const rawTitle = it.text || it.title || it.content || it.name || it.summary || it.task || '';
      const title = cleanStr(rawTitle);
      if (!title) return;
      const rawNote = it.note || it.description || it.desc || it.body || (it.title && it.content ? it.content : '') || '';
      const dueRaw = (it.due && typeof it.due === 'object')
        ? (it.due.datetime || it.due.date || '')
        : (it.due || it.dueDate || it.due_date || it.date || '');
      const dt = parseDateTime(dueRaw);
      let dueTime = it.dueTime || it.due_time || dt.dueTime || '';
      if (dueTime) {
        const tm = String(dueTime).match(/(\d{1,2}):(\d{2})/);
        dueTime = tm ? (pad2(tm[1]) + ':' + tm[2]) : '';
      }
      const isTodoistObj = it.content != null && (it.project_id != null || (it.due && typeof it.due === 'object'));
      const pri = isTodoistObj
        ? (Number(it.priority) >= 4 ? 2 : Number(it.priority) >= 2 ? 1 : 0)
        : parsePriority(it.priority, false, false);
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
      if (/(?:🔺|‼|!{2,})/u.test(line)) { pri = 2; line = line.replace(/(?:🔺|‼)/gu, ' '); }
      else if (/(?:⏫|🔼)/u.test(line)) { pri = 1; line = line.replace(/(?:⏫|🔼)/gu, ' '); }
      const pinned = /★|⭐/u.test(line);
      line = line.replace(/(?:★|⭐)/gu, ' ').replace(/\s+/g, ' ').trim();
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
