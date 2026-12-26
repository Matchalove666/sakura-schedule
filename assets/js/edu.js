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
    zf_new: { id: 'zf_new', name: '新正方教务（jwglxt）' },
    servicehall: { id: 'servicehall', name: '服务大厅 / CAS 统一认证' },
    wisedu: { id: 'wisedu', name: '金智教务（eams）' },
    urp: { id: 'urp', name: 'URP 教务' },
    kingo: { id: 'kingo', name: '青果教务' },
    chaoxing: { id: 'chaoxing', name: '超星教务' }
  };
  /* 通用流程协议：没有专属解析器，走「内嵌登录 + 抓取 JSON/网页表格」 */
  const GENERIC_PROTOCOLS = ['servicehall', 'wisedu', 'urp', 'kingo', 'chaoxing'];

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
    if (/jsxsd|qiangzhi|强智|xskb\//.test(s)) return 'qz';
    if (/jwglxt|xtgl\/login|xskbcx|zhengfang|正方|ddlogin|sso\/ddlogin/.test(s)) return 'zf_new';
    if (/chaoxing|fanya|超星/.test(s)) return 'chaoxing';
    if (/kingo|青果/.test(s)) return 'kingo';
    if (/loginAction\.do|\/urp\/|urp\./.test(s)) return 'urp';
    if (/eams|wisedu|金智|login\.action/.test(s)) return 'wisedu';
    if (/cas\/login|cas_auth|\/cas\b|authserver|icas\.|auth4\.|ehall|统一身份认证|一网通办|服务大厅|\bsso\b/.test(s)) return 'servicehall';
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
    if (GENERIC_PROTOCOLS.indexOf(protocol) >= 0) {
      /* 通用协议（服务大厅 / 金智 / URP / 青果 / 超星）：登录页就是用户给的门户/CAS 地址，
         课表靠原生抓取桥捕获接口 JSON 或网页表格，这里只整理出一个可加载的入口地址。 */
      return { protocol: protocol, origin: u.origin, base: u.origin, loginUrl: raw };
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
    /* 若整段末尾带有统一单双周标注（如 "1-8,10-16周(单)"），提取并作为默认奇偶过滤 */
    let tailOdd = false, tailEven = false;
    const tailM = s.match(/(?:周|\))\s*\(?\s*(单|双)\s*\)?\s*$/);
    if (tailM && !/周/.test(s.slice(0, tailM.index)) && !/\(单\)|\(双\)|单周|双周/.test(s.slice(0, tailM.index))) {
      tailOdd = tailM[1] === '单';
      tailEven = tailM[1] === '双';
    }
    const segs = s.split(/[,，、;；]/);
    const set = new Set();
    segs.forEach(seg => {
      seg = seg.trim();
      if (!seg) return;
      const segOdd = /单/.test(seg);
      const segEven = /双/.test(seg);
      const odd = segOdd || (!segEven && tailOdd);
      const even = segEven || (!segOdd && tailEven);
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

  const CN_DIGIT = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 };

  /** 中文数字串 → 数值序列：「一二」→[1,2]，「十一十二」→[11,12]，「二十」→[20]。 */
  function cnNumSeq(raw) {
    const s = String(raw || '');
    const out = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (c === '十') {
        const d = CN_DIGIT[s[i + 1]];
        if (d) { out.push(10 + d); i += 2; } else { out.push(10); i += 1; }
      } else if (CN_DIGIT[c]) {
        if (s[i + 1] === '十') {
          const tens = CN_DIGIT[c];
          const d = CN_DIGIT[s[i + 2]];
          if (d) { out.push(tens * 10 + d); i += 3; } else { out.push(tens * 10); i += 2; }
        } else { out.push(CN_DIGIT[c]); i += 1; }
      } else i += 1;
    }
    return out;
  }

  /**
   * 中文节次标签 → {start,end}。兼容「第一二节」「第七八节」「第九十节」「第十一二节」
   * 「第十一十二节」「第五至七节」。行标签里「第十一二节」和「第十一十二节」都是 11–12。
   */
  function parseCnSectionSpec(raw) {
    const m = String(raw == null ? '' : raw).match(/([一二三四五六七八九十]+)(?:\s*[-–—~～至]\s*([一二三四五六七八九十]+))?/);
    if (!m) return null;
    if (m[2]) {
      const a = cnNumSeq(m[1])[0], b = cnNumSeq(m[2])[0];
      if (!a || !b) return null;
      return { start: Math.min(a, b), end: Math.max(a, b) };
    }
    /* 节次行标签里的「九十」是 9–10 的简写，不是 90 */
    if (m[1] === '九十') return { start: 9, end: 10 };
    const seq = cnNumSeq(m[1]);
    if (!seq.length) return null;
    /* 「第十一二节」被拆成 11 和 2：个位数字跟随前一个数的十位 → 12 */
    for (let i = 1; i < seq.length; i++) {
      if (seq[i] < 10 && seq[i - 1] >= 10) seq[i] += Math.floor(seq[i - 1] / 10) * 10;
    }
    if (seq.length === 1 && seq[0] > 30) return null;
    return { start: Math.min(seq[0], seq[seq.length - 1]), end: Math.max(seq[0], seq[seq.length - 1]) };
  }

  /**
   * 节次文本 → [{start,end}, ...]。兼容 "1-2节" "1-2" "3节" "0102" "3-4,6-7"，
   * 以及教务表格里常见的中文行标签「第一二节 / 第七八节 / 第九十节 / 第十一二节」，
   * 和强智的括号三段写法 "[05-06-07]节"（5–7 节）。
   * 会先剔除 "08:30-10:00" 这类时间范围，避免把 30-10 当节次。
   */
  function parseSectionSpec(raw) {
    let s = String(raw == null ? '' : raw)
      .replace(/[（）()\[\]【】]/g, ' ')
      .replace(/[－–—~～]/g, '-')
      .replace(/\d{1,2}\s*:\s*\d{2}\s*-\s*\d{1,2}\s*:\s*\d{2}/g, ' ')
      .replace(/节/g, ' ')
      .trim();
    if (!s) return [];
    const out = [];
    s.split(/[,，、;；/]/).forEach(part => {
      part = part.trim();
      if (!part) return;
      const cn = parseCnSectionSpec(part);
      if (cn) { out.push(cn); return; }
      let a = 0, b = 0;
      const chain = part.match(/\d{1,2}(?:\s*-\s*\d{1,2})+/);
      if (chain) {
        const seq = chain[0].match(/\d{1,2}/g) || [];
        a = parseInt(seq[0], 10);
        b = parseInt(seq[seq.length - 1], 10);
      } else {
        const digits = part.replace(/\D+/g, '');
        if (!digits) return;
        if (digits.length >= 3 && digits.length % 2 === 0) {
          const pairs = digits.match(/\d{2}/g).map(Number);
          a = pairs[0];
          b = pairs[pairs.length - 1];
        } else if (digits.length === 2) {
          const val = Number(digits);
          const n1 = Number(digits[0]), n2 = Number(digits[1]);
          if (val > 20 && n1 >= 2 && n2 > n1 && n2 <= 9) { a = n1; b = n2; }
          else { a = val; b = a; }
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
      /* 强智紧凑写法：[05-06-07]节 / 05-06-07节（节字在括号外面，可能是三段连写） */
      m = s.match(/[\[(]?\s*\d{1,2}(?:\s*-\s*\d{1,2})+\s*[\]）)]?\s*节/);
      if (m) { secRaw = m[0]; s = s.replace(m[0], ' '); }
    }
    if (!secRaw) {
      m = s.match(/第?\s*(?:\d+\s*(?:[-–—~～]\s*\d+)?|[一二三四五六七八九十]+(?:\s*[-–—~～至]\s*[一二三四五六七八九十]+)?)\s*节/);
      if (m) { secRaw = m[0]; s = s.replace(m[0], ' '); }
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

  function removeHiddenBlocks(html, opts) {
    const keepKb = !!(opts && opts.keepKb);
    let h = String(html || '').replace(/<!--[\s\S]*?-->/g, '');
    /* 隐藏的重复层（悬停提示层）：<div style="display:none">…</div>
       keepKb=true 时保留 class 带 kbcontent 的隐藏块：新版强智把老师/教室明细放在
       display:none 的 div.kbcontent 里，展示态 div.kbcontent1 只有课名和周次，删了就会丢地点。 */
    for (let i = 0; i < 3; i++) {
      const next = h.replace(/<(div|span|font|p)\b([^>]*?)style\s*=\s*["'][^"']*display\s*:\s*none[^"']*["']([^>]*?)>[\s\S]*?<\/\1>/gi,
        (all, tag, before, after) => (keepKb && /kbcontent/i.test(before + after)) ? all : '');
      if (next === h) break;
      h = next;
    }
    return h;
  }

  /** 单元格 → 课程块列表 [{ html, hidden }]。同格多门课用连续短横线分隔。 */
  function qzCellBlocks(cellHtml) {
    const h = String(cellHtml || '').replace(/<!--[\s\S]*?-->/g, '');
    const blocks = [];
    const divRe = /<div\b([^>]*)>([\s\S]*?)<\/div>/gi;
    let m;
    while ((m = divRe.exec(h))) {
      const attrs = m[1] || '';
      if (!/class\s*=\s*["'][^"']*kbcontent/i.test(attrs)) continue;
      blocks.push({ html: m[2], hidden: /style\s*=\s*["'][^"']*display\s*:\s*none/i.test(attrs) });
    }
    if (!blocks.length && htmlText(h)) {
      /* 老版强智不带 kbcontent class：先把同格里的多个 div 拆开（同格多门课），再兜底整格 */
      const divs = h.match(/<div\b[^>]*>[\s\S]*?<\/div>/gi) || [];
      if (divs.length > 1) {
        divs.forEach(d => {
          const attrs = (d.match(/^<div\b([^>]*)>/i) || [])[1] || '';
          const inner = d.replace(/^<div\b[^>]*>/i, '').replace(/<\/div>$/i, '');
          if (htmlText(inner)) blocks.push({ html: inner, hidden: /display\s*:\s*none/i.test(attrs) });
        });
      } else {
        blocks.push({ html: h, hidden: false });
      }
    }
    const out = [];
    blocks.forEach(b => {
      String(b.html).split(/-{5,}/).forEach(part => {
        if (htmlText(part)) out.push({ html: part, hidden: b.hidden });
      });
    });
    return out;
  }

  /**
   * 同一个格子里「展示态 kbcontent1」和「隐藏明细 kbcontent」往往是同一门课：
   * 按课程名合并，把展示态缺的老师/地点从明细里补上，避免同一格出两份重复课程。
   */
  function mergeCellCourses(list) {
    const norm = s => String(s || '').replace(/[\s()（）\[\]【】\-—_·.,，、:：]/g, '');
    const sameWeeks = (a, b) => a.weeks.length === b.weeks.length && a.weeks.every((w, i) => w === b.weeks[i]);
    const out = [];
    list.forEach(p => {
      const key = norm(p.name);
      let hit = null;
      for (const x of out) {
        if (norm(x.name) !== key) continue;
        if (sameWeeks(x, p)) { hit = x; break; }
      }
      if (!hit) { out.push({ ...p }); return; }
      if (!hit.teacher && p.teacher) hit.teacher = p.teacher;
      if (!hit.room && p.room) hit.room = p.room;
      /* 课程文字里写了节次（如 [05-06-07]节）的块更可信，覆盖按行号推断的节次 */
      if (p.ownSec && !hit.ownSec) { hit.start = p.start; hit.end = p.end; hit.ownSec = true; }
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
    const teacherTitle = titled['老师'] || titled['教师'] || titled['任课教师'] || titled['任课老师'] || '';
    const roomTitle = titled['教室'] || titled['上课教室'] || titled['上课地点'] || titled['地点'] || titled['场地'] || '';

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
    const looksTime = ln => (/\d/.test(ln) || /[一二三四五六七八九十]/.test(ln)) && /(周|节)/.test(ln) && !/[楼室馆场]/.test(ln);
    restLines.forEach(ln => {
      if (teacherTitle && ln === teacherTitle) return;
      if (roomTitle && ln === roomTitle) return;
      if (timeTitle && ln === timeTitle) return;
      if (looksTime(ln)) {
        /* 周次行和节次行可能分成两行（如 "1-16(周)" 与 "[05-06-07]节"），拼起来一起解析 */
        timeText = timeText ? (timeText + ' ' + ln) : ln;
        return;
      }
      if (!teacher) { teacher = ln; return; }
      if (!room) { room = ln; }
    });

    const t = parseQzTimeText(timeText);
    let start = t.start, end = t.end;
    const ownSec = start != null && end != null;
    if (start == null && rowSec) { start = rowSec.start; end = rowSec.end; }
    if (start == null || end == null) return null;
    if (!t.weeks.length) return null;
    return { name: name, teacher: teacher || '', room: room || '', weeks: t.weeks, start: start, end: end, ownSec: ownSec };
  }

  /** 解析 HTML <table> 为展开 rowspan / colspan 的二维网格，防止合并单元格与嵌套子表格导致星期列错位或截断 */
  function parseTableGrid(tableHtml) {
    let body = String(tableHtml || '').trim();
    const outerM = body.match(/^<table\b[^>]*>([\s\S]*)<\/table>$/i);
    if (outerM) body = outerM[1];
    /* 把单元格内的嵌套子表格压平，避免子表格里的 <tr>/<td> 打乱外层行/列边界 */
    if (/<table\b/i.test(body)) {
      const nested = extractBalancedTables(body);
      nested.forEach(nt => {
        const flat = nt
          .replace(/<\/(?:tr|table)>/gi, '<br>')
          .replace(/<\/?t(?:able|head|body|foot|r|d|h)\b[^>]*>/gi, ' ');
        body = body.replace(nt, flat);
      });
    }
    const grid = [];
    const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    let tr, rIdx = 0;
    while ((tr = trRe.exec(body))) {
      if (!grid[rIdx]) grid[rIdx] = [];
      const row = grid[rIdx];
      let cIdx = 0;
      const cellRe = /<(t[dh])\b([^>]*)>([\s\S]*?)<\/\1>/gi;
      let c, found = false;
      while ((c = cellRe.exec(tr[1]))) {
        found = true;
        while (row[cIdx]) cIdx++;
        const tag = c[1].toLowerCase();
        const attrs = c[2] || '';
        const html = c[3] || '';
        const rsM = attrs.match(/\browspan\s*=\s*["']?(\d+)/i);
        const csM = attrs.match(/\bcolspan\s*=\s*["']?(\d+)/i);
        const rowspan = Math.max(1, Math.min(20, rsM ? parseInt(rsM[1], 10) : 1));
        const colspan = Math.max(1, Math.min(20, csM ? parseInt(csM[1], 10) : 1));
        const text = stripTags(html);
        row[cIdx] = { tag: tag, text: text, html: html, rowspan: rowspan, colspan: colspan, isSpanned: false };
        for (let dr = 0; dr < rowspan; dr++) {
          for (let dc = 0; dc < colspan; dc++) {
            if (dr === 0 && dc === 0) continue;
            if (!grid[rIdx + dr]) grid[rIdx + dr] = [];
            if (!grid[rIdx + dr][cIdx + dc]) {
              grid[rIdx + dr][cIdx + dc] = { tag: tag, text: '', html: '', rowspan: 1, colspan: 1, isSpanned: true };
            }
          }
        }
        cIdx += colspan;
      }
      if (found) rIdx++;
    }
    return grid.filter(r => Array.isArray(r) && r.length);
  }

  /** 按嵌套深度提取完整的 <table>...</table>，避免单元格内嵌套子表格导致外层课表截断 */
  function extractBalancedTables(html) {
    const out = [];
    const re = /<\/?table\b[^>]*>/gi;
    let depth = 0, startIdx = -1, m;
    while ((m = re.exec(html))) {
      const isClose = m[0][1] === '/';
      if (!isClose) {
        if (depth === 0) startIdx = m.index;
        depth++;
      } else if (depth > 0) {
        depth--;
        if (depth === 0 && startIdx >= 0) {
          out.push(html.slice(startIdx, m.index + m[0].length));
          startIdx = -1;
        }
      }
    }
    return out;
  }

  function parseQiangzhiTimetable(html, opts) {
    opts = opts || {};
    const out = { courses: [], sections: null, term: null, warnings: [], meta: { protocol: 'qz' } };
    const raw = String(html == null ? '' : html).replace(/<!--[\s\S]*?-->/g, '');
    let tableHtml = '';
    const allTables = extractBalancedTables(raw);
    const kbById = allTables.find(t => /^<table\b[^>]*\bid\s*=\s*["']?kbtable["']?/i.test(t));
    const kbPicked = kbById || allTables.find(t => /kbcontent/i.test(t));
    if (kbPicked) {
      const tm = kbPicked.match(/^<table\b[^>]*>([\s\S]*)<\/table>$/i);
      if (tm) tableHtml = tm[1];
    }
    if (!tableHtml) {
      out.error = looksLikeLogin(raw, opts.url) ? 'LOGIN' : 'NO_TABLE';
      if (out.error === 'LOGIN') out.warnings.push('登录状态已失效，请重新登录教务系统。');
      return out;
    }
    tableHtml = removeHiddenBlocks(tableHtml, { keepKb: true });

    const rows = parseTableGrid(tableHtml);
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
        /* 同名课程老师没解析出来时并入已有那门，避免同一门课出现「有地点/没地点」两份 */
        for (const c of courseMap.values()) {
          if (c.name === name && (!teacher || !c.teacher || c.teacher === teacher)) { course = c; break; }
        }
        if (!course) {
          course = { name: name, teacher: teacher || '', location: room || '', note: '', sessions: [] };
          courseMap.set(key, course);
        } else if (!course.teacher && teacher) course.teacher = teacher;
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

    /* 预提取每行的节次范围，供跨行合并课程（rowspan > 1）推断结束节次 */
    const labelOfRow = cells => {
      const firstDayIdx = Math.min.apply(null, cols.map(c => c.idx));
      const limit = Math.max(1, isFinite(firstDayIdx) ? firstDayIdx : 1);
      for (let i = limit - 1; i >= 0; i--) {
        const txt = cells[i] ? htmlText(cells[i].html) : '';
        if (!txt) continue;
        const noTime = txt.replace(/\d{1,2}\s*:\s*\d{2}\s*-\s*\d{1,2}\s*:\s*\d{2}/g, ' ');
        const sp = parseSectionSpec(noTime)[0];
        if (sp) return { text: txt, sec: sp };
      }
      const fallback = cells[0] ? htmlText(cells[0].html) : '';
      return { text: fallback, sec: null };
    };

    const rowInfos = rows.map(cells => ({ cells: cells, texts: cells.map(c => c ? htmlText(c.html) : ''), header: false, labelText: '', rowSec: null }));
    rowInfos.forEach((info, rIdx) => {
      if (!dataRowIdx && rIdx < 4) {
        const found = [];
        info.texts.forEach((t, i) => {
          const dm = t.match(/(?:星期|周|礼拜)([一二三四五六日天])/);
          if (dm) { found.push({ day: dayDigit[dm[1]], idx: i }); return; }
          if (/^[一二三四五六日天]$/.test(t)) found.push({ day: dayDigit[t], idx: i });
        });
        if (found.length >= 5) { cols = found; info.header = true; return; }
      }
      const bodyHtml = info.cells.map(c => c ? c.html : '').join('');
      if (!/kbcontent/i.test(bodyHtml) && !info.texts.slice(1).some(t => t && t !== ' ')) return;
      const lb = labelOfRow(info.cells);
      info.labelText = lb.text;
      let rowSec = lb.sec;
      /* 表头/说明行不能计入 fallback 行号，否则后续课程会整体下移 */
      if (!rowSec && /^(节次|星期|周次|时间|课程|课表|备注|说明)/.test(info.labelText.trim())) { info.header = true; return; }
      dataRowIdx++;
      if (!rowSec) {
        const node = dataRowIdx * 2 - 1;
        rowSec = { start: node, end: node + 1 };
      }
      info.rowSec = rowSec;
    });

    rowInfos.forEach((info, rIdx) => {
      if (info.header || !info.rowSec) return;
      const rowSec = info.rowSec;
      const tm = info.labelText.match(/(\d{1,2}):(\d{2})\s*[-–—~]\s*(\d{1,2}):(\d{2})/);
      if (tm && rowSec.start === rowSec.end) {
        secTimes[rowSec.start] = { start: pad2(tm[1]) + ':' + tm[2], end: pad2(tm[3]) + ':' + tm[4] };
      }
      cols.forEach(col => {
        const cell = info.cells[col.idx];
        if (!cell || cell.isSpanned) return;
        let cellSec = rowSec;
        if (cell.rowspan > 1) {
          let endSec = rowSec.end;
          for (let k = 1; k < cell.rowspan && rIdx + k < rowInfos.length; k++) {
            const nr = rowInfos[rIdx + k];
            if (nr && nr.rowSec && nr.rowSec.end > endSec) endSec = nr.rowSec.end;
          }
          cellSec = { start: rowSec.start, end: endSec };
        }
        const blocks = qzCellBlocks(cell.html);
        const parsedList = [];
        blocks.forEach(block => {
          const parsed = qzBlockCourse(block.html, cellSec);
          if (!parsed) { if (!block.hidden && htmlText(block.html)) skipped++; return; }
          parsedList.push(parsed);
        });
        /* 展示态（只有课名+周次）和隐藏明细（含老师/教室）合并成一门课，地点才不会丢 */
        mergeCellCourses(parsedList).forEach(p => {
          addSession(p.name, p.teacher, p.room, col.day, p.start, p.end, p.weeks);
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

  /* ------------------------------ 服务大厅 / CAS（统一身份认证） ------------------------------ */
  /*
   * 服务大厅型教务（暨南大学等）：统一身份认证 CAS 登录后，课表是服务大厅里的一个应用，
   * 数据由前端调 JSON 接口渲染。这里不猜接口地址，而是配合原生抓取桥：在登录 WebView 里
   * 注入 fetch/XHR 钩子，把页面加载中出现的 JSON 响应都收集起来，再逐个用下面的通用解析器
   * 识别课表（字段名容错，兼容不同厂商/自定义字段）。
   */

  const HALL_DAY_ZH = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 7, '天': 7 };
  const HALL_DAY_EN = { mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, weds: 3, wednesday: 3, thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6, sun: 7, sunday: 7 };

  /** 星期 → 1..7（数字、中文「一/日/天」、英文缩写均可）；无法识别返回 0 */
  function parseDayValue(raw) {
    if (raw == null) return 0;
    if (typeof raw === 'number') return (raw >= 1 && raw <= 7) ? Math.round(raw) : 0;
    const s = String(raw).trim();
    if (!s) return 0;
    if (/^\d{1,2}$/.test(s)) { const n = Number(s); return (n >= 1 && n <= 7) ? n : 0; }
    const cm = s.match(/(?:星期|周|礼拜)?([一二三四五六日天])/);
    if (cm) return HALL_DAY_ZH[cm[1]] || 0;
    const low = s.toLowerCase();
    const en = low.match(/mon|tues|tue|weds|wed|thur|thurs|thu|fri|sat|sun/);
    if (en) return HALL_DAY_EN[en[0]] || 0;
    const n = Number(s.replace(/[^\d]/g, ''));
    return (n >= 1 && n <= 7) ? n : 0;
  }

  /** 从对象里按别名列表取第一个非空字段（先精确匹配，再大小写不敏感兜底：如 KCM/SKJS/JASMC） */
  function pickField(obj, aliases) {
    if (!obj || typeof obj !== 'object') return undefined;
    for (let i = 0; i < aliases.length; i++) {
      const k = aliases[i];
      if (Object.prototype.hasOwnProperty.call(obj, k)) {
        const v = obj[k];
        if (v != null && String(v).trim() !== '') return v;
      }
    }
    for (const k in obj) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
      if (aliases.indexOf(k.toLowerCase()) >= 0) {
        const v = obj[k];
        if (v != null && String(v).trim() !== '') return v;
      }
    }
    return undefined;
  }

  const HALL_FIELDS = {
    name: ['kcmc', 'courseName', 'course_name', 'coursename', 'coureName', 'name', 'course', 'title', 'className', 'classname', 'kc', 'mc', 'courseNameZh', 'kcName', 'kc_name', 'kcm', 'kcname'],
    teacher: ['xm', 'jsxm', 'jsmc', 'teacher', 'teachers', 'teacherName', 'teacher_name', 'teachername', 'instructor', 'renyuan', 'skjs', 'zjs', 'ls', 'jsh', 'zjjs', 'skjsxm', 'teacherNames', 'rkjs', 'attendClassTeacher'],
    room: ['cdmc', 'cd', 'room', 'classroom', 'roomName', 'room_name', 'location', 'address', 'place', 'jxl', 'js', 'classroomName', 'ddmc', 'dd', 'skdd', 'roomNo', 'jasmc', 'roomno', 'jxlh', 'jwdm', 'classroomno', 'skddmc', 'teachingBuildingName', 'building'],
    day: ['xqj', 'xq', 'day', 'weekday', 'dayOfWeek', 'day_of_week', 'week', 'zhou', 'xingqi', 'weekdayNo', 'dayNo', 'xqjNum', 'xqbh', 'skxq', 'weekNo', 'classDay'],
    section: ['jcs', 'jc', 'section', 'sections', 'jcdm', 'kcsj', 'jcStart', 'jcEnd', 'startSection', 'endSection', 'ksjc', 'jsjc', 'jcsStart', 'jcsEnd', 'startJc', 'endJc', 'jcRange', 'skjc', 'jcdm2', 'startUnit', 'endUnit', 'classSessions'],
    weeks: ['zcd', 'zc', 'weeks', 'week', 'zhouci', 'weekList', 'week_list', 'weeksList', 'weeksText', 'weekStr', 'weeksStr', 'zcstr', 'zz', 'zcdm', 'weekRange', 'zcs', 'skzc', 'weekNums', 'weekNumbers', 'classWeek', 'vaildWeeks', 'validWeeks']
  };
  /* 「时间地点」可能写成一整句的字段名候选（顺序不固定，走通用 parseScheduleText） */
  const HALL_SCHEDULE_FIELDS = ['ypsjdd', 'sksj', 'sjdd', 'sjkcdd', 'skdd', 'classTime', 'timePlace', 'timeplace', 'scheduleText', 'schedule', 'kcsjdd', 'rksjdd', 'jxbdd', 'timeAndPlace', 'sjxx'];

  /** 节次字段 → [{start,end}]：兼容 "3-4节"/"0102"/3、{start,end} 对象、起止分开的字段对 */
  function numOf(v) {
    const n = Number(String(v == null ? '' : v).replace(/[^\d]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function sectionSpecOf(item) {
    /* 1) 组合写法（单个字段里带 "3-4" / "0102" / "3"） */
    const comboKeys = ['jcs', 'jc', 'section', 'sections', 'jcdm', 'kcsj', 'jcRange', 'skjc', 'jcdm2'];
    const combo = pickField(item, comboKeys);
    if (combo != null) {
      if (typeof combo === 'object') {
        const st = numOf(combo.start != null ? combo.start : combo.startSection);
        const en = numOf(combo.end != null ? combo.end : combo.endSection);
        if (st >= 1 && en >= st && en <= 30) return [{ start: st, end: en }];
        return [];
      }
      return parseSectionSpec(combo);
    }
    /* 2) 起止分开写（含树维 startUnit/endUnit） */
    const pairs = [
      ['startSection', 'endSection'], ['jcStart', 'jcEnd'], ['ksjc', 'jsjc'],
      ['jcsStart', 'jcsEnd'], ['startJc', 'endJc'], ['startUnit', 'endUnit'], ['ks', 'js'], ['start', 'end']
    ];
    for (let i = 0; i < pairs.length; i++) {
      const st = numOf(pickField(item, [pairs[i][0]]));
      const en = numOf(pickField(item, [pairs[i][1]]));
      if (st >= 1 && en >= st && en <= 30) return [{ start: st, end: en }];
    }
    /* 3) URP 写法：起始节次 classSessions + 持续节数 continuingSession */
    const urpStart = numOf(pickField(item, ['classSessions', 'startNode']));
    const urpSpan = numOf(pickField(item, ['continuingSession', 'step']));
    if (urpStart >= 1 && urpSpan >= 1 && urpStart + urpSpan - 1 <= 30) {
      return [{ start: urpStart, end: urpStart + urpSpan - 1 }];
    }
    return [];
  }

  /** 周次位图（暨大等）："000000000000001"→[15]；"111111..."→[1..n]；非位图返回 null */
  function parseWeeksBitmap(s) {
    const str = String(s == null ? '' : s).trim();
    if (!/^[01]{5,}$/.test(str)) return null;
    const weeks = [];
    for (let i = 0; i < str.length; i++) if (str[i] === '1') weeks.push(i + 1);
    return weeks.length ? weeks : null;
  }

  /** 周次字段 → 升序周次数组：兼容 "1-16周"/"1-16"/[1,2,3]/[{week:1},...]/位图字符串 */
  function weeksOf(item) {
    const raw = pickField(item, HALL_FIELDS.weeks);
    if (raw == null) return [];
    if (Array.isArray(raw)) {
      const set = new Set();
      raw.forEach(w => {
        if (typeof w === 'number') { if (w >= 1 && w <= 30) set.add(w); return; }
        if (w && typeof w === 'object') {
          const n = Number(String(w.week != null ? w.week : (w.zhou != null ? w.zhou : (w.zc != null ? w.zc : ''))).replace(/[^\d]/g, ''));
          if (n >= 1 && n <= 30) set.add(n);
        }
      });
      return [...set].sort((a, b) => a - b);
    }
    const bmp = parseWeeksBitmap(raw);
    if (bmp) return bmp;
    return parseWeeksText(raw, 30);
  }

  /** 解析「已排时间地点」多时段文本：正确保留周次内部的逗号（如 2-8,10-16周、3周,5周,7-9周），支持逗号/分号/换行分隔多时段 */
  function parseYPSJDD(text) {
    const segs = [];
    const s = String(text == null ? '' : text).trim();
    if (!s) return segs;
    /* 先按分号/换行切分；再仅在「当前累积片段已包含星期」时的逗号处切分，
       确保 2-8,10-16周(单) 与 3周,5周,7-9周 不会被误切碎 */
    const rawParts = s.split(/[;；\r\n]+/);
    const parts = [];
    rawParts.forEach(chunk => {
      const tokens = chunk.split(/\s*[,，]\s*/);
      let cur = '';
      tokens.forEach(tok => {
        tok = tok.trim();
        if (!tok) return;
        if (cur && /星期[一二三四五六日天]/.test(cur)) {
          parts.push(cur);
          cur = tok;
        } else {
          cur = cur ? (cur + ',' + tok) : tok;
        }
      });
      if (cur) parts.push(cur);
    });
    const re = /^([\d,、\-–—~～周单双全第()（）\s]+?)\s*星期([一二三四五六日天])\s*(?:第\s*(\d+)\s*节\s*[-–—~～至]\s*第\s*(\d+)\s*节|第?\s*(\d+)\s*[-–—~～至]\s*(\d+)\s*节|第\s*(\d+)\s*节)\s*(.*)$/;
    parts.forEach(part => {
      const m = part.match(re);
      if (!m) return;
      const weeks = parseWeeksText(m[1], 30);
      const day = HALL_DAY_ZH[m[2]];
      const start = Number(m[3] || m[5] || m[7]);
      const end = Number(m[4] || m[6] || m[7]);
      const loc = cleanText(m[8]);
      if (weeks.length && day && start >= 1 && end >= start && end <= 30) {
        segs.push({ day: day, start: start, end: end, weeks: weeks, location: loc });
      }
    });
    return segs;
  }

  /** 从一段文本里提取周次（收集所有「范围+周 / 数字+周 / 范围+单双」token 合并；兜底纯数字范围 ≤30） */
  function extractWeeks(seg) {
    const s = String(seg == null ? '' : seg);
    if (!s) return [];
    const set = new Set();
    const re = /\d{1,2}\s*(?:[-–—~]\s*\d{1,2}\s*)?\s*周\s*[\(（]?\s*[单双]?\s*[\)）]?|\d{1,2}\s*(?:[-–—~]\s*\d{1,2}\s*)?\s*[\(（]\s*[单双]\s*[\)）]/g;
    let m;
    while ((m = re.exec(s))) parseWeeksText(m[0], 30).forEach(w => set.add(w));
    if (set.size) return [...set].sort((a, b) => a - b);
    m = s.match(/(?:^|[^\d])(\d{1,2})\s*[-–—~]\s*(\d{1,2})(?=$|[^\d])/);
    if (m && Number(m[2]) >= 1 && Number(m[2]) <= 30) return parseWeeksText(m[1] + '-' + m[2], 30);
    m = s.match(/(?:^|[^\d])(\d{1,2})(?=$|[^\d])/);
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= 30) return [Number(m[1])];
    return [];
  }

  /**
   * 通用「时间地点」自由文本解析：从一段文本里抽出多个 [周次, 星期, 节次, 地点] 片段。
   * 以「星期X」为锚点，周次可在星期前/后，节次可写 "第1-2节"/"1-2节"/"第1节"/"1,2节"，地点为剩余文本。
   * 比 parseYPSJDD 更宽，用于字段名未知或格式不固定的系统。
   */
  function parseScheduleText(text) {
    const out = [];
    const raw = String(text == null ? '' : text);
    if (!raw) return out;
    const s = raw
      .replace(/[（]/g, '(').replace(/[）]/g, ')')
      .replace(/[－–—~～]/g, '-')
      .replace(/：/g, ':').replace(/，/g, ',').replace(/、/g, ',')
      .replace(/；|;/g, '|').replace(/<br\s*\/?>/gi, '|').replace(/\n+/g, '|');
    const chunks = s.split('|');
    const dayRe = /(?:星期|周|礼拜)([一二三四五六日天])/g;
    chunks.forEach(chunk => {
      const c = chunk.trim();
      if (!c) return;
      dayRe.lastIndex = 0;
      const dayMatches = [];
      let m;
      while ((m = dayRe.exec(c))) dayMatches.push({ day: DAY_ZH[m[1]], index: m.index, end: m.index + m[0].length });
      for (let di = 0; di < dayMatches.length; di++) {
        const cur = dayMatches[di];
        const prevEnd = di > 0 ? dayMatches[di - 1].end : 0;
        const nextIdx = di + 1 < dayMatches.length ? dayMatches[di + 1].index : c.length;
        /* 多时段共处同一 chunk 时，按前一个时段的结尾边界与后一个时段的起始边界切分窗口，防止串节次/串周次/串教室 */
        let leftBound = Math.max(prevEnd, cur.index - 40);
        if (di > 0) {
          const between = c.slice(prevEnd, cur.index);
          const sepIdx = Math.max(between.lastIndexOf(','), between.lastIndexOf(' '), between.lastIndexOf('节'));
          if (sepIdx >= 0) {
            const afterPrevSec = between.indexOf(',', Math.max(0, between.indexOf('节')));
            if (afterPrevSec >= 0) leftBound = prevEnd + afterPrevSec + 1;
            else if (between.indexOf('节') >= 0) {
              const wkBefore = between.match(/\d{1,2}(?:-\d{1,2})?周(?:[（(][单双][)）])?\s*$/);
              if (wkBefore) leftBound = cur.index - wkBefore[0].length;
            }
          }
        }
        let rightBound = Math.min(nextIdx, cur.index + 80);
        if (di + 1 < dayMatches.length) {
          const betweenNext = c.slice(cur.end, nextIdx);
          const nextWkPrefix = betweenNext.match(/[,，\s]+(\d{1,2}(?:-\d{1,2})?周(?:[（(][单双][)）])?)\s*$/);
          if (nextWkPrefix) rightBound = nextIdx - nextWkPrefix[0].length;
        }
        const day = cur.day;
        const win = c.slice(leftBound, rightBound);
      let start = 0, end = 0;
      let sec = win.match(/第\s*(\d+)\s*节\s*[-–—~至]\s*第\s*(\d+)\s*节/);
      if (sec) { start = Number(sec[1]); end = Number(sec[2]); }
      else {
        sec = win.match(/第?\s*(\d+)\s*[-–—~]\s*(\d+)\s*节/);
        if (sec) { start = Number(sec[1]); end = Number(sec[2]); }
        else {
          sec = win.match(/第\s*(\d+)\s*节/);
          if (sec) start = end = Number(sec[1]);
          else {
            sec = win.match(/(\d+)\s*[,，]\s*(\d+)\s*节/);
            if (sec) { start = Number(sec[1]); end = Number(sec[2]); }
          }
        }
      }
      if (!(start >= 1)) continue;
      /* 去掉节次/星期后提取周次、地点 */
      const rest = win
        .replace(/第\s*\d+\s*节\s*[-–—~至]\s*第\s*\d+\s*节/g, ' ')
        .replace(/第?\s*\d+\s*[-–—~]\s*\d+\s*节/g, ' ')
        .replace(/第?\s*\d+\s*[,，]\s*\d+\s*节/g, ' ')
        .replace(/第\s*\d+\s*节/g, ' ')
        .replace(/(?:星期|周|礼拜)[一二三四五六日天]/g, ' ');
      const weeks = extractWeeks(rest);
      const loc = rest
        .replace(/\d{1,2}\s*(?:[-–—~]\s*\d{1,2}\s*)?\s*周/g, ' ')
        .replace(/\d{1,2}\s*(?:[-–—~]\s*\d{1,2}\s*)?\s*[\(（]\s*[单双]\s*[\)）]/g, ' ')
        .replace(/[\(（]\s*[单双]\s*[\)）]/g, ' ')
        .replace(/[()（）,，:：|]/g, ' ')
        .replace(/\s+/g, ' ').trim();
      if (end >= start && end <= 30) {
        out.push({ day: day, start: start, end: end, weeks: weeks.slice(), location: loc });
      }
      }
    });
    return out;
  }

  /** 日期字符串加 N 天 */
  function addDays(dateStr, days) {
    const d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d.getTime())) return '';
    d.setDate(d.getDate() + days);
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /** 在任意 JSON 里递归找学期开始日期（XQKSRQ）+ 总周数（ZZC/ZJXZC） */
  function findTerm(obj, depth) {
    if (depth == null) depth = 0;
    if (depth > 6 || obj == null) return null;
    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i++) { const r = findTerm(obj[i], depth + 1); if (r) return r; }
      return null;
    }
    if (typeof obj === 'object') {
      if (obj.XQKSRQ != null || obj.xqksrq != null) {
        const start = cleanText(obj.XQKSRQ != null ? obj.XQKSRQ : obj.xqksrq).replace(/\s.*$/, '').slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(start)) {
          const term = { start: start };
          const weeks = Number(obj.ZJXZC != null ? obj.ZJXZC : (obj.ZZC != null ? obj.ZZC : 0));
          if (weeks >= 1 && weeks <= 30) {
            term.weeks = weeks;
            term.end = addDays(start, weeks * 7 - 1);
          }
          return term;
        }
      }
      for (const k in obj) {
        if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
        const r = findTerm(obj[k], depth + 1);
        if (r) return r;
      }
    }
    return null;
  }

  function isCourseLike(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return false;
    if (pickField(o, HALL_FIELDS.name) == null) return false;
    if (pickField(o, HALL_FIELDS.day) != null || pickField(o, HALL_FIELDS.section) != null) return true;
    if (pickField(o, HALL_FIELDS.weeks) != null) return true;
    /* 时间地点写在未知字段（含「星期/周X」文本）也算课程条目 */
    for (const k in o) {
      if (!Object.prototype.hasOwnProperty.call(o, k)) continue;
      const v = o[k];
      if (typeof v === 'string' && /星期|周[一二三四五六日天]|礼拜/.test(v)) return true;
    }
    return false;
  }

  /** 在任意 JSON 结构里递归定位「课表条目数组」（常见包裹键优先） */
  function findCourseArray(obj, depth) {
    if (depth == null) depth = 0;
    if (depth > 7 || obj == null) return null;
    if (Array.isArray(obj)) {
      if (obj.length && isCourseLike(obj[0])) return obj;
      for (let i = 0; i < obj.length; i++) {
        const r = findCourseArray(obj[i], depth + 1);
        if (r) return r;
      }
      return null;
    }
    if (typeof obj === 'object') {
      const wraps = ['kbList', 'kblist', 'list', 'data', 'Data', 'rows', 'items', 'records', 'result', 'content', 'body', 'dataList', 'courseList', 'courses', 'courseInfo', 'scheduleList', 'listData', 'table', 'datas', 'recordsList', 'kbcxList', 'resultList', 'rowsList', 'listResult', 'jxbList', 'xskcb', 'kcb', 'kbxx', 'courseInfoList', 'kcList'];
      for (let i = 0; i < wraps.length; i++) {
        const k = wraps[i];
        const wv = obj[k];
        if (Array.isArray(wv)) {
          if (wv.length && isCourseLike(wv[0])) return wv;
          const r = findCourseArray(wv, depth + 1);
          if (r) return r;
        } else if (wv && typeof wv === 'object') {
          const r = findCourseArray(wv, depth + 1);
          if (r) return r;
        }
      }
      for (const k in obj) {
        if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
        if (wraps.indexOf(k) >= 0) continue;
        const v = obj[k];
        if (Array.isArray(v)) {
          if (v.length && isCourseLike(v[0])) return v;
          const r = findCourseArray(v, depth + 1);
          if (r) return r;
        } else if (v && typeof v === 'object') {
          const r = findCourseArray(v, depth + 1);
          if (r) return r;
        }
      }
    }
    return null;
  }

  /** 通用课表 JSON 解析：把任意结构里的课程条目整理成统一 course/sessions */
  function parseServiceHallData(data, opts) {
    opts = opts || {};
    const warnings = [];
    const sections = Array.isArray(opts.sections) && opts.sections.length ? opts.sections : null;
    let obj = data;
    if (typeof data === 'string') {
      let text = data.replace(/^\uFEFF/, '').trim();
      try { obj = JSON.parse(text); } catch (e) {
        const i = text.indexOf('{'), j = text.lastIndexOf('}');
        if (i >= 0 && j > i) { try { obj = JSON.parse(text.slice(i, j + 1)); } catch (e2) { obj = null; } }
        if (!obj) return { error: 'PARSE', courses: [], sections: sections, term: opts.term || null, warnings: ['没在这段数据里找到课表 JSON。'], meta: { protocol: 'servicehall' } };
      }
    }
    if (!obj || typeof obj !== 'object') {
      return { error: 'PARSE', courses: [], sections: sections, term: opts.term || null, warnings: ['没在这段数据里找到课表 JSON。'], meta: { protocol: 'servicehall' } };
    }
    const list = findCourseArray(obj);
    if (!list || !list.length) {
      return { error: 'NO_COURSES', courses: [], sections: sections, term: opts.term || null, warnings: ['没有在这段数据里识别出课表条目。'], meta: { protocol: 'servicehall' } };
    }
    const courseMap = new Map();
    let skipped = 0;
    const skippedNames = [];
    const addSession = (course, day, start, end, weeks, loc, teacher) => {
      const sid = [day, start, end, weeks.join(',')].join('|');
      const exist = course.sessions.find(s => [s.day, s.start, s.end, s.weeks.join(',')].join('|') === sid);
      if (exist) { if (!exist.location && loc) exist.location = loc; if (!exist.teacher && teacher) exist.teacher = teacher; return; }
      course.sessions.push({ day: day, start: start, end: end, weeks: weeks.slice(), location: loc || '', teacher: teacher || '' });
    };
    list.forEach(item => {
      if (!item || typeof item !== 'object') return;
      const name = htmlText(pickField(item, HALL_FIELDS.name) || '');
      if (!name) return;
      const teacher = htmlText(pickField(item, HALL_FIELDS.teacher) || '');
      const room = htmlText(pickField(item, HALL_FIELDS.room) || '');
      const key = name + '|' + teacher;
      let course = courseMap.get(key);
      if (!course) { course = { name: name, teacher: teacher, location: room, note: '', sessions: [] }; courseMap.set(key, course); }
      if (!course.location && room) course.location = room;

      /* 优先「已排时间地点」多时段文本（保留换行与 <br> 作为时段分隔，避免被 htmlText 折叠成空格吞掉相邻时段） */
      const preserveLines = v => decodeEntities(String(v == null ? '' : v).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''));
      const ypRaw = pickField(item, ['ypsjdd']);
      let schedSegs = ypRaw != null ? parseYPSJDD(preserveLines(ypRaw)) : [];
      if (!schedSegs.length) {
        const schedRaw = pickField(item, HALL_SCHEDULE_FIELDS);
        if (schedRaw != null) {
          const schedText = preserveLines(schedRaw);
          schedSegs = parseYPSJDD(schedText);
          if (!schedSegs.length) schedSegs = parseScheduleText(schedText);
        }
      }
      if (schedSegs.length) {
        schedSegs.forEach(seg => addSession(course, seg.day, seg.start, seg.end, seg.weeks, seg.location || room, teacher));
        return;
      }
      /* 兜底：单段字段（星期/起止节次/周次位图） */
      const day = parseDayValue(pickField(item, HALL_FIELDS.day));
      const secs = sectionSpecOf(item);
      const weeks = weeksOf(item);
      if (!day || !secs.length || !weeks.length) {
        /* 字段名完全未知的兜底：对条目里所有字符串值跑通用解析，尝试救回 */
        let rescued = null;
        for (const k in item) {
          if (!Object.prototype.hasOwnProperty.call(item, k)) continue;
          const v = item[k];
          if (typeof v === 'string' && v.length >= 6 && /星期|周[一二三四五六日天]|礼拜/.test(v)) {
            const segs = parseScheduleText(v);
            if (segs.length) { rescued = segs; break; }
          }
        }
        if (rescued) {
          rescued.forEach(seg => addSession(course, seg.day, seg.start, seg.end, seg.weeks, seg.location || room, teacher));
          return;
        }
        skipped++;
        if (skippedNames.length < 10 && skippedNames.indexOf(name) < 0) skippedNames.push(name);
        return;
      }
      secs.forEach(sec => addSession(course, day, sec.start, sec.end, weeks, room, teacher));
    });
    const courses = [...courseMap.values()].filter(c => c.sessions.length);
    if (skipped) {
      warnings.push('有 ' + skipped + ' 条数据缺少星期/节次/周次，已跳过' + (skippedNames.length ? '（' + skippedNames.join('、') + '）' : '') + '。');
    }
    if (!courses.length) warnings.push('识别到了课表数据，但没有解析出有效课程。');
    const term = opts.term || findTerm(obj);
    return { courses: courses, sections: sections, term: term, warnings: warnings, meta: { protocol: 'servicehall' } };
  }

  /* ------------------------------ 服务大厅：网页表格解析（课表可能是网页直接渲染的表格，不是 JSON 接口） ------------------------------ */

  /** 把 <table> 内部拆成展开 rowspan/colspan 后的 rows[][{text,html,rowspan,colspan,isSpanned}] */
  function gridRowsOf(tableHtml) {
    return parseTableGrid(tableHtml);
  }

  function cellLines(cellText) {
    return String(cellText == null ? '' : cellText).split(/\n+/).map(cleanText).filter(Boolean);
  }

  const DAY_ZH = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '日': 7, '天': 7 };

  /** 从一个课表格子里解析课程（支持一格多课：优先课程编号，无编号时按周次行锚点拆分） */
  function parseCellCourses(cellText, day, rowSec) {
    const lines = cellLines(cellText);
    if (!lines.length) return [];
    const isNum = ln => /^\d{5,}$/.test(ln); /* 课程编号：纯数字 5 位以上（区分 A101 这类教室号） */
    const isWeeks = ln => (/周/.test(ln) && /\d/.test(ln)) || /单双|全学期/.test(ln);
    const isRoom = ln => /楼|室|馆|场|校区|实验|机房|教\s*\d/i.test(ln) || /^[A-Za-z]{1,3}\s*[-–—]?\d{3,}$/.test(ln);
    const isPeriod = ln => /第?\s*[\[(（]?\s*\d{1,2}(?:\s*[-–—~至]\s*\d{1,2})*\s*[\]）)]?\s*节/.test(ln) ||
      /[一二三四五六七八九十]+(?:\s*[-–—~至]\s*[一二三四五六七八九十]+)?\s*节/.test(ln);
    const isTeacher = ln => /(老师|教师|任课|主讲)[:：]/.test(ln) || /[、,，]/.test(ln);

    const isExplicitRoom = ln => /^(上课地点|地点|教室|场地)[:：]/i.test(ln);
    const out = [];
    const resolve = idxs => {
      let name = '', teacher = '', room = '', weeks = [];
      let start = rowSec ? rowSec.start : null, end = rowSec ? rowSec.end : null;
      idxs.forEach(i => {
        const ln = lines[i];
        if (isWeeks(ln)) { const w = parseWeeksText(ln, 30); if (w.length && !weeks.length) weeks = w; return; }
        if (isPeriod(ln)) { const p = parseSectionSpec(ln); if (p[0]) { start = p[0].start; end = p[0].end; } return; }
        if (isNum(ln)) return;
        if (isExplicitRoom(ln)) { if (!room) room = ln.replace(/^(上课地点|地点|教室|场地)[:：]?/i, '').trim(); return; }
        if (isTeacher(ln)) { if (!teacher) teacher = ln.replace(/^(老师|教师|任课教师|主讲)[:：]?/i, '').trim(); return; }
        /* 尚未拿到课程名时优先当课程名，避免《大学物理实验》《电路实验》被 isRoom 误判成教室导致丢课 */
        if (!name) { name = ln.replace(/[\[〔].*?[\]〕]\s*$/, '').trim(); return; }
        if (isRoom(ln)) { if (!room) room = ln.replace(/^(上课地点|地点|教室|场地)[:：]?/i, '').trim(); return; }
        if (!teacher && !/周|节/.test(ln)) { teacher = ln; return; }
        if (!room) room = ln;
      });
      if (!name || start == null || end == null || !weeks.length) return;
      out.push({ name: name, teacher: teacher, room: room, weeks: weeks, start: start, end: end });
    };

    /* 以「周次行」为锚点：每门课 = 周次行 + 向前连续的非特殊行（课程名/老师）+ 向后紧邻的教室/老师行 */
    const wkIdx = [];
    lines.forEach((ln, i) => { if (isWeeks(ln)) wkIdx.push(i); });
    if (!wkIdx.length) { resolve(lines.map((_, i) => i)); return out; }

    wkIdx.forEach((wk, wi) => {
      const idx = [wk];
      const prevWk = wi > 0 ? wkIdx[wi - 1] : -1;
      for (let i = wk - 1; i > prevWk; i--) {
        const ln = lines[i];
        if (isWeeks(ln) || isPeriod(ln) || isExplicitRoom(ln)) break;
        if (isRoom(ln) && prevWk >= 0 && i === prevWk + 1) break;
        if (isNum(ln)) continue;
        idx.unshift(i);
      }
      let seenPlain = false;
      for (let i = wk + 1; i < lines.length; i++) {
        const ln = lines[i];
        if (isNum(ln) || isWeeks(ln) || isPeriod(ln)) break;
        idx.push(i);
        if (isRoom(ln) || isTeacher(ln)) continue;
        if (seenPlain) break;
        seenPlain = true;
      }
      resolve(idx);
    });
    return out;
  }

  /* ------------------------------ 服务大厅：FullCalendar 周课表页面（如「我的课表」） ------------------------------ */
  /*
   * 部分服务大厅（如广州中医药大学教学管理系统的 /new/student/xsgrkb/week.page）课表既不是 JSON 接口，
   * 也不是网页表格，而是 FullCalendar 渲染的课程事件：
   *   <a class="fc-time-grid-event …" lay-tips="<table class=kb-tips>…">…<div class="fc-title">…</div></a>
   * lay-tips 属性里是一张明细表（课程 / 星期 / 节次 / 上课周次 / 教学场地 / 授课教师），可见的 fc-title
   * 只有三行：课名 / 教师[周次][学时] / 教室。这里优先读 lay-tips 明细，缺失时退回 fc-title。
   */

  /** 事件 lay-tips 明细表 → { 键: 值 }（键去掉末尾冒号；值去掉 HTML 标签） */
  function fcTipsFields(evHtml) {
    const m = String(evHtml || '').match(/\blay-tips\s*=\s*(["'])([\s\S]*?)\1/i);
    if (!m) return {};
    const tips = decodeEntities(m[2]);
    const fields = {};
    const re = /<th\b[^>]*>([\s\S]*?)<\/th>\s*<td\b[^>]*>([\s\S]*?)<\/td>/gi;
    let x;
    while ((x = re.exec(tips))) {
      const key = cleanText(stripTags(x[1])).replace(/[:：]\s*$/, '');
      const val = cleanText(stripTags(x[2]));
      if (key && !Object.prototype.hasOwnProperty.call(fields, key)) fields[key] = val;
    }
    return fields;
  }

  /** 事件可见标题 fc-title 的各行（课名 / 教师[周次][学时] / 教室） */
  function fcTitleLines(evHtml) {
    const s = String(evHtml || '');
    const m = s.match(/<div\b[^>]*class\s*=\s*["'](?:[^"']*\s)?fc-title(?:\s[^"']*)?["'][^>]*>/i);
    if (!m) return [];
    let rest = s.slice(m.index + m[0].length);
    const lines = [];
    for (let i = 0; i < 8; i++) {
      const x = rest.match(/^\s*<div\b[^>]*>([\s\S]*?)<\/div>/i);
      if (!x) break;
      const t = htmlText(x[1]);
      if (t) lines.push(t);
      rest = rest.slice(x[0].length);
    }
    if (!lines.length) {
      const t = htmlText(rest.split(/<\/div>/i)[0]);
      if (t) lines.push(t);
    }
    return lines;
  }

  /**
   * 教学场地字段 → [{ room, weeks }]。
   * 兼容单间「教学楼B501」、无标注多间「篮球场1,游泳池」，以及带周次标注的轮换场地：
   * 「篮球场1 [4,6-16周]游泳池 [1-3周]」「基础楼形态二311 [4,6周]基础楼形态二313 [4,6周]」。
   * 「不用场地 / 无」视为没有场地。
   */
  function parseHallRooms(raw) {
    const s = cleanText(raw);
    if (!s || /^(不用场地|无需场地|无需教室|无|暂无|—|--|-)$/.test(s)) return [];
    const parts = [];
    const re = /([^\[\]]+?)\s*\[\s*([^\[\]]*?周[^\[\]]*?)\s*\]/g;
    let m, last = 0;
    while ((m = re.exec(s))) {
      const room = cleanText(m[1].replace(/^[,，、;；\/]+/, ''));
      if (room) parts.push({ room: room, weeks: parseWeeksText(m[2], 30) });
      last = re.lastIndex;
    }
    const tail = cleanText(s.slice(last).replace(/^[,，、;；\/]+/, ''));
    if (tail) parts.push({ room: tail, weeks: null });
    if (!parts.length) return [{ room: s.replace(/[,，]/g, '、'), weeks: null }];
    return parts;
  }

  /** "08:30 - 10:00" → [510, 600]（分钟）；解析失败返回 null */
  function parseClockRange(text) {
    const m = String(text || '').match(/(\d{1,2})\s*[:：]\s*(\d{2})\s*[-–—~至]\s*(\d{1,2})\s*[:：]\s*(\d{2})/);
    if (!m) return null;
    const a = Number(m[1]) * 60 + Number(m[2]);
    const b = Number(m[3]) * 60 + Number(m[4]);
    return (a >= 0 && b > a) ? [a, b] : null;
  }
  const clockOfMin = m => pad2(Math.floor(m / 60)) + ':' + pad2(m % 60);

  /**
   * 从课程事件的时间范围反推逐节作息：单节事件给出该节起止，跨节事件给出首节开始 / 末节结束，
   * 其余按「上一节结束 + 常见课间」「该节开始 + 常见时长」补齐；缺信息太多时返回 null。
   * spans = [{ a: 起始节, b: 结束节, t0: 开始分钟, t1: 结束分钟 }]
   */
  function deriveSectionsFromSpans(spans) {
    if (!spans || !spans.length) return null;
    let maxSec = 0;
    spans.forEach(sp => { if (sp.b > maxSec) maxSec = sp.b; });
    if (maxSec < 1 || maxSec > 20) return null;
    const starts = new Array(maxSec + 1).fill(null);
    const ends = new Array(maxSec + 1).fill(null);
    spans.forEach(sp => {
      if (sp.a < 1 || sp.b < sp.a || sp.t0 == null || sp.t1 == null) return;
      if (sp.a === sp.b) {
        starts[sp.a] = sp.t0; ends[sp.a] = sp.t1;
      } else {
        if (starts[sp.a] == null) starts[sp.a] = sp.t0;
        if (ends[sp.b] == null) ends[sp.b] = sp.t1;
      }
    });
    const median = arr => {
      if (!arr.length) return null;
      const a = arr.slice().sort((x, y) => x - y);
      return a[Math.floor((a.length - 1) / 2)]; /* 取偏低中位数：课间/时长的常见值（大课间不参与） */
    };
    const durs = [], gaps = [];
    for (let i = 1; i <= maxSec; i++) {
      if (starts[i] != null && ends[i] != null && ends[i] > starts[i]) durs.push(ends[i] - starts[i]);
      if (i > 1 && ends[i - 1] != null && starts[i] != null && starts[i] > ends[i - 1]) gaps.push(starts[i] - ends[i - 1]);
    }
    const dur = median(durs) || 45;
    const gap = median(gaps) != null ? median(gaps) : 10;
    const out = [];
    for (let i = 1; i <= maxSec; i++) {
      if (starts[i] == null) {
        if (i > 1 && ends[i - 1] != null) {
          /* 跨越午休/晚饭时段且本节与下一节都没有课程锚点时，绝不按 10 分钟课间硬推（避免把午休吃掉） */
          const pe = ends[i - 1];
          const nextAnchored = (i < maxSec && starts[i + 1] != null) || (ends[i] != null);
          if (!nextAnchored && ((pe >= 11 * 60 + 15 && pe < 13 * 60) || (pe >= 17 * 60 + 15 && pe < 18 * 60 + 30))) return null;
          starts[i] = pe + gap;
        } else if (ends[i] != null) starts[i] = ends[i] - dur;
      }
      if (ends[i] == null && starts[i] != null) {
        const byDur = starts[i] + dur;
        const byNext = (i < maxSec && starts[i + 1] != null) ? starts[i + 1] - gap : null;
        ends[i] = (byNext != null && byDur > byNext) ? byNext : byDur;
      }
      if (starts[i] == null || ends[i] == null || ends[i] <= starts[i]) return null;
      if (i > 1 && starts[i] < ends[i - 1]) return null; /* 时间重叠说明推断不成立 */
      out.push({ no: i, start: clockOfMin(starts[i]), end: clockOfMin(ends[i]) });
    }
    return out;
  }

  /** 提取 FullCalendar 事件元素：同时兼容 <a>（v3）与 <div>（v4+），正确匹配嵌套标签 */
  function extractFcEvents(raw) {
    const out = [];
    const openRe = /<(a|div)\b[^>]*class\s*=\s*["'](?:[^"']*\s)?fc-(?:time-grid-)?event(?:\s[^"']*)?["'][^>]*>/gi;
    let m;
    while ((m = openRe.exec(raw))) {
      const tag = m[1].toLowerCase();
      const start = m.index;
      const tagRe = new RegExp('<(\\/?)' + tag + '\\b[^>]*>', 'gi');
      tagRe.lastIndex = openRe.lastIndex;
      let depth = 1, end = -1, t;
      while ((t = tagRe.exec(raw))) {
        if (t[1] === '/') depth--;
        else if (!/\/>$/.test(t[0])) depth++;
        if (depth === 0) { end = tagRe.lastIndex; break; }
      }
      if (end > start) {
        out.push(raw.slice(start, end));
        openRe.lastIndex = end;
      }
    }
    return out;
  }

  /** 服务大厅 FullCalendar 周课表解析；页面里没有课程事件时返回 null */
  function parseServiceHallCalendar(html) {
    const raw = String(html == null ? '' : html).replace(/<!--[\s\S]*?-->/g, '');
    if (!/class\s*=\s*["'](?:[^"']*\s)?fc-(?:time-grid-)?event(?:\s[^"']*)?["']/i.test(raw)) return null;
    const events = extractFcEvents(raw);
    if (!events.length) return null;

    const warnings = [];
    const courseMap = new Map();
    const spans = []; /* 事件时间范围，用于反推逐节作息 */
    let skipped = 0;
    const addSession = (course, day, start, end, weeks, loc, teacher) => {
      if (!course.location && loc) course.location = loc;
      const sid = [day, start, end, weeks.join(',')].join('|');
      const exist = course.sessions.find(s => [s.day, s.start, s.end, s.weeks.join(',')].join('|') === sid);
      if (exist) {
        if (loc && exist.location.indexOf(loc) < 0) exist.location = exist.location ? (exist.location + '、' + loc) : loc;
        if (!exist.teacher && teacher) exist.teacher = teacher;
        return;
      }
      course.sessions.push({ day: day, start: start, end: end, weeks: weeks.slice(), location: loc || '', teacher: teacher || '' });
    };

    events.forEach(ev => {
      const tips = fcTipsFields(ev);
      const title = fcTitleLines(ev);
      const type = tips['类型'] || '';
      if (/考试/.test(type)) return; /* 考试安排不是课程 */
      /* 课程名：lay-tips「课程」带 [课程代码] 前缀，去掉；退回 fc-title 第一行 */
      let name = String(tips['课程'] || '').replace(/^\s*[\[【][^\]】]*[\]】]\s*/, '').trim();
      if (!name) name = title[0] || '';
      if (!name) return;
      /* 教师：lay-tips「授课教师」→ 逗号统一成顿号；退回 fc-title 第二行（去掉 [周次][学时]） */
      let teacher = tips['授课教师'] || '';
      if (!teacher && title[1]) teacher = title[1].replace(/\[[^\]]*\]/g, ' ');
      teacher = teacher.split(/[,，]/).map(cleanText).filter(Boolean).join('、');
      /* 周次：lay-tips「上课周次」；退回 fc-title 第二行里的 [..周] */
      let weeks = tips['上课周次'] ? parseWeeksText(tips['上课周次'], 30) : [];
      if (!weeks.length && title[1]) {
        const wm = title[1].match(/\[([^\]]*周[^\]]*)\]/);
        if (wm) weeks = parseWeeksText(wm[1], 30);
      }
      /* 星期 / 节次：lay-tips 里的「星期：7」「节次：第01-02节」 */
      const day = parseDayValue(tips['星期'] || '');
      const secs = parseSectionSpec(tips['节次'] || '');
      if (!day || !secs.length || !weeks.length) { skipped++; return; }
      const sec = secs[0];
      const fullM = ev.match(/data-full\s*=\s*["']([^"']*)["']/i);
      const range = fullM ? parseClockRange(fullM[1]) : null;
      if (range) spans.push({ a: sec.start, b: sec.end, t0: range[0], t1: range[1] });
      /* 场地：lay-tips「教学场地」；字段不存在时退回 fc-title 第三行 */
      const roomRaw = tips['教学场地'] != null ? tips['教学场地'] : (title[2] || '');
      const rooms = parseHallRooms(roomRaw);
      const key = name; /* 同一门课不同周次/老师合并成一门，老师与地点记在每节课上 */
      let course = courseMap.get(key);
      if (!course) { course = { name: name, teacher: teacher, location: '', note: '', sessions: [] }; courseMap.set(key, course); }
      if (!course.teacher && teacher) course.teacher = teacher;
      if (!rooms.length) {
        addSession(course, day, sec.start, sec.end, weeks, '', teacher);
        return;
      }
      /* 多个场地带周次标注（轮换教室/实验室分组）：同周次的多间合并，不同周次拆成多节 */
      const groups = [];
      rooms.forEach(r => {
        const w = r.weeks && r.weeks.length ? r.weeks : weeks;
        const gk = w.join(',');
        let g = groups.find(x => x.key === gk);
        if (!g) { g = { key: gk, weeks: w, rooms: [] }; groups.push(g); }
        if (g.rooms.indexOf(r.room) < 0) g.rooms.push(r.room);
      });
      groups.forEach(g => addSession(course, day, sec.start, sec.end, g.weeks, g.rooms.join('、'), teacher));
    });

    const courses = [...courseMap.values()].filter(c => c.sessions.length);
    if (!courses.length) return null;
    if (skipped) warnings.push('有 ' + skipped + ' 个课程事件缺少星期/节次/周次，已跳过。');
    /* 逐节作息：从事件的时间范围反推（页面本身没有节次时间表），推不出来就交给现有作息 */
    const sections = deriveSectionsFromSpans(spans);
    return { courses: courses, sections: sections || null, term: null, warnings: warnings, meta: { protocol: 'servicehall', via: 'calendar' } };
  }

  /** 通用课表网页表格解析（服务大厅课表可能不走 JSON 接口） */
  function parseServiceHallHtml(html, opts) {
    opts = opts || {};
    const warnings = [];
    const mk = () => ({ courses: [], sections: null, term: opts.term || null, warnings: warnings, meta: { protocol: 'servicehall' } });
    const raw = String(html == null ? '' : html).replace(/<!--[\s\S]*?-->/g, '');
    if (!raw) { const e = mk(); e.error = 'PARSE'; warnings.push('页面是空的，没抓到课表内容。'); return e; }

    /* 0. FullCalendar 周课表（服务大厅「我的课表」）：先于网页表格尝试 */
    const cal = parseServiceHallCalendar(raw);
    if (cal) { cal.term = opts.term || null; return cal; }

    /* 1. 挑最像课表的表格：星期表头 + 节次关键词（支持单元格内嵌套子表格） */
    const tables = extractBalancedTables(raw);
    let best = null, bestScore = -1;
    tables.forEach(t => {
      const txt = stripTags(t);
      const days = (txt.match(/星期[一二三四五六日天]|周[一二三四五六日天]/g) || []).length;
      const hasJc = /节次|第\s*\d+|上午|下午|晚上/.test(txt);
      let score = days * 12 + (hasJc ? 2 : 0) + Math.min(Math.floor(txt.length / 300), 4);
      /* 表头也可能只写「一 / 二 / … / 日」（无「星期/周」前缀），拆行检测加分 */
      const gr = gridRowsOf(t);
      for (let r = 0; r < Math.min(gr.length, 3); r++) {
        const cnt = gr[r].filter(c => /^[一二三四五六日天]$/.test(c.text.trim())).length;
        if (cnt >= 5) { score += 60; break; }
      }
      if (score > bestScore) { bestScore = score; best = t; }
    });
    if (!best || bestScore < 6) {
      const e = mk(); e.error = 'NO_TABLE'; warnings.push('没有在页面里找到课表表格。'); return e;
    }

    const rows = gridRowsOf(best);
    if (rows.length < 2) { const e = mk(); e.error = 'NO_TABLE'; warnings.push('课表表格结构不对（行数太少）。'); return e; }

    /* 2. 找星期表头 → 列 → 天 */
    let dayCols = null;
    for (let i = 0; i < Math.min(rows.length, 6); i++) {
      const found = [];
      rows[i].forEach((cell, idx) => {
        const m = cell.text.match(/(?:星期|周|礼拜)([一二三四五六日天])/);
        if (m) { found.push({ day: DAY_ZH[m[1]], idx: idx }); return; }
        /* 表头也可能只写「一 / 二 / … / 日」（无前缀） */
        const t = cell.text.trim();
        if (/^[一二三四五六日天]$/.test(t)) found.push({ day: DAY_ZH[t], idx: idx });
      });
      if (found.length >= 5) { dayCols = found; break; }
    }
    if (!dayCols) {
      const w = rows[0] ? rows[0].length : 8;
      dayCols = [1, 2, 3, 4, 5, 6, 7].map((d, i) => ({ day: d, idx: i + 1 })).filter(c => c.idx < w);
    }

    /* 3. 数据行 → 节次 + 课程 */
    const courseMap = new Map();
    const secTimes = {};
    const addSession = (name, teacher, room, day, start, end, weeks) => {
      const key = name + '|' + (teacher || '');
      let course = courseMap.get(key);
      if (!course) { course = { name: name, teacher: teacher || '', location: room || '', note: '', sessions: [] }; courseMap.set(key, course); }
      if (!course.location && room) course.location = room;
      const sid = [day, start, end, weeks.join(',')].join('|');
      const exist = course.sessions.find(s => [s.day, s.start, s.end, s.weeks.join(',')].join('|') === sid);
      if (exist) { if (!exist.location && room) exist.location = room; if (!exist.teacher && teacher) exist.teacher = teacher; return; }
      course.sessions.push({ day: day, start: start, end: end, weeks: weeks.slice(), location: room || '', teacher: teacher || '' });
    };

    const firstDayIdx = Math.min.apply(null, dayCols.map(c => c.idx));
    const labelLimit = Math.max(1, isFinite(firstDayIdx) ? firstDayIdx : 1);
    const parsedRows = rows.map(cells => {
      let labelText = '', rowSec = null;
      for (let i = labelLimit - 1; i >= 0; i--) {
        const txt = cells[i] ? cells[i].text : '';
        if (!txt) continue;
        if (/星期|节次|课程|时间/.test(txt) && !/\d/.test(txt)) continue;
        let rs = parseSectionSpec(txt)[0] || null;
        if (!rs) {
          const nm = txt.match(/第?\s*(\d+)\s*(?:[-–—~]\s*(\d+))?\s*节/);
          if (nm) rs = { start: Number(nm[1]), end: nm[2] ? Number(nm[2]) : Number(nm[1]) };
        }
        if (rs) { labelText = txt; rowSec = rs; break; }
      }
      return { cells: cells, labelText: labelText, rowSec: rowSec };
    });

    parsedRows.forEach((pr, rIdx) => {
      const rowSec = pr.rowSec;
      if (!rowSec) return;
      const tm = pr.labelText.match(/(\d{1,2}):(\d{2})\s*[-–—~]\s*(\d{1,2}):(\d{2})/);
      if (tm && rowSec.start === rowSec.end) secTimes[rowSec.start] = { start: pad2(tm[1]) + ':' + tm[2], end: pad2(tm[3]) + ':' + tm[4] };

      dayCols.forEach(col => {
        const cell = pr.cells[col.idx];
        if (!cell || cell.isSpanned || !cell.text) return;
        let cellSec = rowSec;
        if (cell.rowspan > 1) {
          let endSec = rowSec.end;
          for (let k = 1; k < cell.rowspan && rIdx + k < parsedRows.length; k++) {
            const nr = parsedRows[rIdx + k];
            if (nr && nr.rowSec && nr.rowSec.end > endSec) endSec = nr.rowSec.end;
          }
          cellSec = { start: rowSec.start, end: endSec };
        }
        parseCellCourses(cell.text, col.day, cellSec).forEach(c => addSession(c.name, c.teacher, c.room, col.day, c.start, c.end, c.weeks));
      });
    });

    const out = mk();
    out.courses = [...courseMap.values()].filter(c => c.sessions.length);
    const keys = Object.keys(secTimes).map(Number).sort((a, b) => a - b);
    if (keys.length >= 2 && keys[0] === 1 && keys.every((k, i) => k === i + 1)) {
      out.sections = keys.map(k => ({ no: k, start: secTimes[k].start, end: secTimes[k].end }));
    }
    if (!out.courses.length) {
      out.error = 'NO_COURSES';
      warnings.push('识别到了课表表格，但没有解析出有效课程。');
    } else if (!out.sections) {
      warnings.push('没取到逐节作息时间，请在下方选择或自定义上课节次时间。');
    }
    return out;
  }

  /** 从抓取桥捕获到的 JSON 响应或网页表格里找出课表（先 JSON 接口，再网页表格） */
  /**
   * 坐标定位法解析（getBoundingClientRect 抓到的视觉课表块）：
   * 专治 Vue / React / div 绝对定位画出的非 <table> 现代前端教务课表。
   */
  function parseVisualGrid(visualGrid, totalWeeks) {
    if (!Array.isArray(visualGrid) || !visualGrid.length) return { courses: [], sections: null, term: null, warnings: [] };
    const maxW = Math.max(1, Number(totalWeeks) || 18);
    const map = new Map();
    visualGrid.forEach(item => {
      if (!item || !item.text) return;
      /* 先校验原始 day/start 再夹取范围：缺失或非法时直接丢弃，避免被夹成「周一第 1 节」的脏课程 */
      const rawDay = Number(item.day);
      const rawStart = Number(item.start);
      if (!rawDay || rawDay < 1 || rawDay > 7) return;
      if (!rawStart || rawStart < 1) return;
      const day = Math.min(7, Math.round(rawDay));
      const start = Math.round(rawStart);
      const end = Math.max(start, Math.round(Number(item.end) || start));
      const lines = String(item.text).replace(/\r\n?/g, '\n').split('\n').map(s => s.trim()).filter(Boolean);
      if (!lines.length) return;
      const name = lines[0].replace(/^\[[^\]]+\]/, '').trim();
      if (!name || name.length < 2) return;
      const rest = lines.slice(1).join(' ');
      const wks = extractWeeks(rest, maxW);
      const weeks = wks && wks.length ? wks : Array.from({ length: maxW }, (_, i) => i + 1);
      let room = '', teacher = '';
      for (let i = 1; i < lines.length; i++) {
        const ln = lines[i];
        if (/周|节|\d+\s*[-~]\s*\d+/.test(ln)) continue;
        if (!room && /(楼|教|室|馆|场|中心|[A-Za-z]\d{2,4}|\d{3,4})/.test(ln)) { room = ln; continue; }
        if (!teacher && /^[\u4e00-\u9fa5]{2,4}$/.test(ln)) { teacher = ln; }
      }
      if (!map.has(name)) map.set(name, { name, teacher, location: room, note: '', sessions: [] });
      const c = map.get(name);
      if (!c.location && room) c.location = room;
      if (!c.teacher && teacher) c.teacher = teacher;
      const dup = c.sessions.some(s => s.day === day && s.start === start && s.end === end && s.weeks.join(',') === weeks.join(','));
      if (!dup) c.sessions.push({ day, start, end, weeks, location: room, teacher });
    });
    return { courses: [...map.values()].filter(c => c.sessions.length), sections: null, term: null, warnings: [] };
  }

  /** JSON + DOM 交叉补全：当 JSON 缺教室或老师时，从同页 HTML 表格按 (星期, 起始节次, 课名) 补齐 */
  function enrichCoursesFromDom(courses, html) {
    if (!Array.isArray(courses) || !courses.length || !html || String(html).length < 50) return courses;
    const needFix = courses.some(c => !c.location || !c.teacher || (c.sessions || []).some(s => !s.location));
    if (!needFix) return courses;
    try {
      const dom = parseServiceHallHtml(html);
      if (!dom || !dom.courses || !dom.courses.length) return courses;
      const byKey = new Map();
      dom.courses.forEach(dc => {
        const nm = String(dc.name || '').replace(/\s+/g, '').toLowerCase();
        (dc.sessions || []).forEach(ds => {
          byKey.set(nm + '|' + ds.day + '|' + ds.start, { location: ds.location || dc.location || '', teacher: ds.teacher || dc.teacher || '' });
        });
      });
      courses.forEach(c => {
        const nm = String(c.name || '').replace(/\s+/g, '').toLowerCase();
        (c.sessions || []).forEach(s => {
          const hit = byKey.get(nm + '|' + s.day + '|' + s.start);
          if (!hit) return;
          if (!s.location && hit.location) s.location = hit.location;
          if (!s.teacher && hit.teacher) s.teacher = hit.teacher;
          if (!c.location && hit.location) c.location = hit.location;
          if (!c.teacher && hit.teacher) c.teacher = hit.teacher;
        });
      });
    } catch (e) { /* 补全失败不影响主结果 */ }
    return courses;
  }

  /** 小爱课程表（AISchedule）标准输出兼容层：{ name, teacher, position, day, weeks, sections } → 本应用格式 */
  function parseAiScheduleResult(list, totalWeeks) {
    const arr = Array.isArray(list) ? list : (list && Array.isArray(list.courseInfos) ? list.courseInfos : []);
    if (!arr.length) return { courses: [], warnings: ['AISchedule 数据为空'] };
    const maxW = Math.max(1, Number(totalWeeks) || 20);
    const map = new Map();
    arr.forEach(it => {
      if (!it || !it.name) return;
      const name = String(it.name).trim();
      const rawDay = Number(it.day);
      if (!rawDay || rawDay < 1 || rawDay > 7) return;
      const day = Math.round(rawDay);
      const secs = (Array.isArray(it.sections) ? it.sections : [])
        .map(x => Number(typeof x === 'object' ? (x.section != null ? x.section : x.node) : x))
        .filter(n => n >= 1 && n <= 30)
        .sort((a, b) => a - b);
      if (!secs.length) return;
      const weeks = (Array.isArray(it.weeks) ? it.weeks : [])
        .map(Number).filter(w => w >= 1 && w <= Math.max(30, maxW))
        .sort((a, b) => a - b);
      if (!weeks.length) return;
      const room = String(it.position || it.location || '').trim();
      const teacher = String(it.teacher || '').trim();
      if (!map.has(name)) map.set(name, { name, teacher, location: room, note: '', sessions: [] });
      const c = map.get(name);
      if (!c.location && room) c.location = room;
      if (!c.teacher && teacher) c.teacher = teacher;
      /* 非连续节次拆成多个连续区间（第 1、3、5 节 → 1-1、3-3、5-5），避免误并成连续的 1-5 节 */
      let rs = secs[0], re = secs[0];
      for (let i = 1; i < secs.length; i++) {
        if (secs[i] === re + 1) { re = secs[i]; continue; }
        c.sessions.push({ day, start: rs, end: re, weeks: [...new Set(weeks)], location: room, teacher });
        rs = re = secs[i];
      }
      c.sessions.push({ day, start: rs, end: re, weeks: [...new Set(weeks)], location: room, teacher });
    });
    return { courses: [...map.values()].filter(c => c.sessions.length), sections: null, term: null, warnings: [] };
  }

  /** 一键本地脱敏样本：抹除学号(8-15位数字)、手机号、身份证、Cookie/Token，只保留课表结构用于反馈适配 */
  function sanitizeEduDebugSample(payload) {
    const scrub = s => String(s || '')
      .replace(/(cookie|authorization|token|jsessionid|ticket|password|passwd|pwd)\s*[:=]\s*["']?[^"'\s;,&}]+/gi, '$1=[REDACTED]')
      .replace(/\b\d{17}[\dXx]\b/g, '[ID_CARD]')
      .replace(/\b1[3-9]\d{9}\b/g, '[PHONE]')
      .replace(/\b\d{8,15}\b/g, '[STU_ID]');
    const cap = Array.isArray(payload && payload.captured) ? payload.captured : [];
    const html = scrub(String((payload && payload.html) || '').slice(0, 60000));
    const capSafe = cap.slice(-15).map(c => ({
      url: scrub(c && c.url ? c.url : ''),
      body: scrub(typeof (c && c.body) === 'string' ? c.body.slice(0, 12000) : '')
    }));
    return JSON.stringify({ sanitized: true, capturedCount: cap.length, captured: capSafe, htmlPreview: html }, null, 2);
  }

  /** 兼容小爱课程表 AISchedule 标准解析结果（数组或 { courseInfos: [...] }），正确拆分非连续节次 */
  function parseAiSchedulePayload(data, maxWeeks) {
    const limit = Math.max(1, Math.min(60, Number(maxWeeks) || 30));
    let obj = data;
    if (typeof data === 'string') {
      try { obj = JSON.parse(data.replace(/^\uFEFF/, '').trim()); } catch (e) { return null; }
    }
    const list = Array.isArray(obj) ? obj
      : (obj && Array.isArray(obj.courseInfos) ? obj.courseInfos
      : (obj && Array.isArray(obj.courses) ? obj.courses : null));
    if (!Array.isArray(list) || !list.length) return null;
    /* 快速判别是否属于 AISchedule 标准结构 */
    const looksLikeAi = list.some(it => it && typeof it === 'object' &&
      (it.name || it.courseName) && (Array.isArray(it.sections) || Array.isArray(it.weeks)) && it.day != null);
    if (!looksLikeAi) return null;
    const byKey = new Map();
    list.forEach(it => {
      if (!it || typeof it !== 'object') return;
      const name = cleanText(it.name || it.courseName || '');
      const day = parseDayValue(it.day);
      if (!name || !day) return;
      const rawWeeks = Array.isArray(it.weeks) ? it.weeks : [];
      const weeks = [...new Set(rawWeeks.map(w => Number(w)).filter(w => isFinite(w) && w >= 1 && w <= limit))].sort((a, b) => a - b);
      if (!weeks.length) return;
      const rawSecs = Array.isArray(it.sections) ? it.sections : [];
      const secNums = [...new Set(rawSecs.map(s => Number(typeof s === 'object' && s ? (s.section != null ? s.section : s.no) : s)).filter(n => isFinite(n) && n >= 1 && n <= 30))].sort((a, b) => a - b);
      if (!secNums.length) return;
      /* 仅合并相邻节次，非连续节次拆成多个 session */
      const ranges = [];
      let st = secNums[0], ed = secNums[0];
      for (let i = 1; i < secNums.length; i++) {
        if (secNums[i] === ed + 1) ed = secNums[i];
        else { ranges.push({ start: st, end: ed }); st = ed = secNums[i]; }
      }
      ranges.push({ start: st, end: ed });
      const teacher = cleanText(it.teacher || '');
      const loc = cleanText(it.position || it.location || '');
      const key = name + '|' + teacher;
      if (!byKey.has(key)) byKey.set(key, { name, teacher, location: loc, note: '', sessions: [] });
      const course = byKey.get(key);
      if (!course.location && loc) course.location = loc;
      ranges.forEach(r => course.sessions.push({ day, start: r.start, end: r.end, weeks: weeks.slice(), location: loc, teacher }));
    });
    const courses = [...byKey.values()].filter(c => c.sessions.length);
    return courses.length ? { courses, sections: null, term: null, warnings: [], meta: { protocol: 'aischedule', source: 'aischedule' } } : null;
  }

  /** 检测抓包里是否顺带包含考试安排（不混入日常课表，仅提示） */
  function parseExamCount(captured) {
    if (!Array.isArray(captured) || !captured.length) return 0;
    let count = 0;
    captured.forEach(c => {
      const body = c && c.body != null ? c.body : c;
      if (typeof body !== 'string' || !/kssj|examTime|ksrq|考试时间|考场/i.test(body)) return;
      try {
        const obj = JSON.parse(body.replace(/^\uFEFF/, ''));
        const scan = (node, depth) => {
          if (depth > 5 || !node) return;
          if (Array.isArray(node)) {
            node.forEach(it => {
              if (it && typeof it === 'object' && (it.kssj || it.KSSJ || it.examTime || it.ksrq || it.KSRQ)) count++;
            });
            return;
          }
          if (typeof node === 'object') {
            Object.keys(node).forEach(k => scan(node[k], depth + 1));
          }
        };
        scan(obj, 0);
      } catch (e) { /* 忽略非 JSON */ }
    });
    return count;
  }

  function mergeServiceHallCourses(target, incoming) {
    if (!Array.isArray(incoming) || !incoming.length) return target;
    const normKey = s => String(s || '')
      .replace(/（/g, '(').replace(/）/g, ')')
      .replace(/[\[【][^\]】]*[\]】]/g, '')
      .replace(/\s+/g, '')
      .toLowerCase();
    const normTeacher = s => normKey(s).replace(/[,，、;；/|]+/g, ',').replace(/^,+|,+$/g, '');
    const isSubset = (a, b) => a.length <= b.length && a.every(w => b.indexOf(w) >= 0);
    incoming.forEach(ic => {
      if (!ic || !ic.name || !Array.isArray(ic.sessions) || !ic.sessions.length) return;
      const icNameKey = normKey(ic.name);
      const icTeacherKey = normTeacher(ic.teacher);
      const key = icNameKey + '|' + icTeacherKey;
      let existing = target.find(c => (normKey(c.name) + '|' + normTeacher(c.teacher)) === key);
      if (!existing && !icTeacherKey) {
        existing = target.find(c => normKey(c.name) === icNameKey);
      }
      if (!existing) {
        existing = target.find(c => normKey(c.name) === icNameKey && !normTeacher(c.teacher));
      }
      if (!existing) {
        target.push({
          name: ic.name,
          teacher: ic.teacher || '',
          location: ic.location || '',
          note: ic.note || '',
          sessions: ic.sessions.map(s => ({ day: s.day, start: s.start, end: s.end, weeks: (s.weeks || []).slice(), location: s.location || '', teacher: s.teacher || '' }))
        });
        return;
      }
      if (!existing.teacher && ic.teacher) existing.teacher = ic.teacher;
      if (!existing.location && ic.location) existing.location = ic.location;
      ic.sessions.forEach(s => {
        const wks = [...new Set((s.weeks || []).map(Number).filter(w => w >= 1 && w <= 30))].sort((a, b) => a - b);
        if (!wks.length) return;
        const hit = existing.sessions.find(es => {
          if (es.day !== s.day || es.start !== s.start || es.end !== s.end) return false;
          const ewks = (es.weeks || []).slice().sort((a, b) => a - b);
          return isSubset(wks, ewks) || isSubset(ewks, wks);
        });
        if (hit) {
          if (wks.length > (hit.weeks || []).length && isSubset(hit.weeks || [], wks)) hit.weeks = wks;
          if (!hit.location && s.location) hit.location = s.location;
          if (!hit.teacher && s.teacher) hit.teacher = s.teacher;
          return;
        }
        existing.sessions.push({ day: s.day, start: s.start, end: s.end, weeks: wks, location: s.location || '', teacher: s.teacher || '' });
      });
    });
    return target;
  }

  async function fetchServiceHallTimetable(opts) {
    const captured = opts && opts.captured;
    const html = opts && opts.html;
    const visualGrid = opts && opts.visualGrid;
    let term = null;
    if (Array.isArray(captured) && captured.length) {
      const mergedCourses = [];
      const mergedWarnings = [];
      const sourceUrls = [];
      let sections = null;
      for (let i = 0; i < captured.length; i++) {
        const c = captured[i];
        if (!c) continue;
        const body = c.body != null ? c.body : c;
        /* 学期信息（XQKSRQ）可能在任何一次响应里，先扫一遍 */
        if (!term) {
          try {
            const tj = typeof body === 'string' ? JSON.parse(body.replace(/^\uFEFF/, '')) : body;
            term = findTerm(tj);
          } catch (e) { /* 忽略 */ }
        }
        let parsed = parseServiceHallData(body);
        if (!parsed || !parsed.courses || !parsed.courses.length) {
          parsed = parseAiSchedulePayload(body) || parsed;
        }
        if (parsed && parsed.courses && parsed.courses.length) {
          mergeServiceHallCourses(mergedCourses, parsed.courses);
          if (c.url && sourceUrls.indexOf(c.url) < 0) sourceUrls.push(c.url);
          if (!sections && parsed.sections && parsed.sections.length) sections = parsed.sections;
          if (parsed.term && !term) term = parsed.term;
          (parsed.warnings || []).forEach(w => { if (mergedWarnings.indexOf(w) < 0) mergedWarnings.push(w); });
        }
      }
      const examCount = parseExamCount(captured);
      if (examCount > 0) {
        mergedWarnings.push('同时检测到 ' + examCount + ' 条考试安排记录（已避免混入日常课表）。');
      }
      if (mergedCourses.length) {
        enrichCoursesFromDom(mergedCourses, html);
        /* 若 HTML/FullCalendar 页面里还有 JSON 漏掉的课程，补齐进来避免缺课 */
        if (html && String(html).length > 50) {
          try {
            const htmlParsed = parseServiceHallHtml(html);
            if (htmlParsed && htmlParsed.courses && htmlParsed.courses.length) {
              mergeServiceHallCourses(mergedCourses, htmlParsed.courses);
              if (!sections && htmlParsed.sections && htmlParsed.sections.length) sections = htmlParsed.sections;
            }
          } catch (e) { /* 忽略 HTML 补齐异常 */ }
        }
        return {
          courses: mergedCourses,
          sections: sections,
          term: term,
          warnings: mergedWarnings,
          meta: { protocol: 'servicehall', sourceUrl: sourceUrls[sourceUrls.length - 1] || '', sourceUrls: sourceUrls }
        };
      }
    }
    /* JSON 没抓到课表：退到网页表格 HTML */
    if (html && String(html).length > 50) {
      const parsed = parseServiceHallHtml(html);
      if (parsed && parsed.courses && parsed.courses.length) {
        if (term && !parsed.term) parsed.term = term;
        parsed.meta = Object.assign({ protocol: 'servicehall', source: 'html' }, parsed.meta || {});
        return parsed;
      }
    }
    /* HTML 表格也没命中：退到 getBoundingClientRect 坐标视觉网格（Vue/React/div 课表） */
    if (Array.isArray(visualGrid) && visualGrid.length) {
      const vg = parseVisualGrid(visualGrid, 18);
      if (vg && vg.courses && vg.courses.length) {
        if (term && !vg.term) vg.term = term;
        vg.meta = { protocol: 'servicehall', source: 'visual-grid' };
        return vg;
      }
    }
    /* 完全没有任何数据 */
    if ((!Array.isArray(captured) || !captured.length) && (!html || !String(html).length)) {
      throw eduErr('CAPTURE', '没有捕获到课表接口数据：请先登录服务大厅并打开「我的课表」。');
    }
    throw eduErr('PARSE', '登录成功，但没有识别出课表：请在服务大厅里打开「我的课表」、等课表加载出来，再点「完成」。');
  }

  async function fetchTimetable(protocol, base, request) {
    if (protocol === 'qz') return fetchQiangzhiTimetable({ base: base, request: request });
    if (protocol === 'zf_new') return fetchZhengfangTimetable({ base: base, request: request });
    throw eduErr('ARG', '暂不支持这种教务系统');
  }

  /* ---- 开源社区教务脚本兼容层（ShiGuangSchedule/shiguang_warehouse, MIT） ---- */
  const SHIGUANG_MIRRORS = [
    'https://fastly.jsdelivr.net/gh/ShiGuangSchedule/shiguang_warehouse@main/resources/',
    'https://cdn.jsdelivr.net/gh/ShiGuangSchedule/shiguang_warehouse@main/resources/',
    'https://raw.githubusercontent.com/ShiGuangSchedule/shiguang_warehouse/main/resources/'
  ];

  async function fetchShiguangAdapterScript(adapterPath, fetchFn) {
    const p = String(adapterPath || '').trim();
    if (!/^[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+\.js$/.test(p)) return null;
    const f = fetchFn || (typeof fetch === 'function' ? fetch : null);
    if (!f) return null;
    for (let i = 0; i < SHIGUANG_MIRRORS.length; i++) {
      try {
        const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ac ? setTimeout(() => ac.abort(), 5000) : null;
        const res = await f(SHIGUANG_MIRRORS[i] + p, ac ? { signal: ac.signal, cache: 'no-store' } : undefined);
        if (timer) clearTimeout(timer);
        if (!res || !res.ok) continue;
        const text = await res.text();
        if (text && text.length > 40 && text.length < 260000) return text;
      } catch (e) { /* 尝试下一镜像 */ }
    }
    return null;
  }

  function parseShiguangResult(payload, totalWeeks) {
    const maxW = Math.max(1, Number(totalWeeks) || 20);
    const p = (payload && typeof payload === 'object') ? payload : {};
    const safeJson = v => {
      if (v == null || v === '') return null;
      if (typeof v !== 'string') return v;
      try { return JSON.parse(v); } catch (e) { return null; }
    };
    const combo = safeJson(p.combo);
    const rawCourses = safeJson(p.courses) || (combo && combo.courses) || [];
    const rawSlots = safeJson(p.timeSlots) || (combo && combo.timeSlots) || [];
    const rawConfig = safeJson(p.config) || (combo && combo.config) || null;

    const byName = new Map();
    (Array.isArray(rawCourses) ? rawCourses : []).forEach(it => {
      if (!it || typeof it !== 'object') return;
      const name = cleanText(it.name || it.courseName || '');
      if (!name) return;
      const dayNum = Number(it.day);
      const startNum = Number(it.startSection != null ? it.startSection : it.start);
      if (!(dayNum >= 1 && dayNum <= 7) || !(startNum >= 1 && startNum <= 30)) return;
      const day = Math.round(dayNum);
      const start = Math.round(startNum);
      const end = Math.min(30, Math.max(start, Math.round(Number(it.endSection != null ? it.endSection : it.end) || start)));
      const weeks = Array.isArray(it.weeks)
        ? [...new Set(it.weeks.map(Number).filter(w => w >= 1 && w <= 30))].sort((a, b) => a - b)
        : Array.from({ length: maxW }, (_, i) => i + 1);
      if (!weeks.length) return;
      const teacher = cleanText(it.teacher || '');
      const location = cleanText(it.position || it.location || '');
      let c = byName.get(name);
      if (!c) {
        c = { name, teacher, location, sessions: [] };
        byName.set(name, c);
      } else {
        if (!c.teacher && teacher) c.teacher = teacher;
        if (!c.location && location) c.location = location;
      }
      const wkKey = weeks.join(',');
      const dup = c.sessions.find(s => s.day === day && s.start === start && s.end === end && s.weeks.join(',') === wkKey);
      if (!dup) c.sessions.push({ day, start, end, weeks, location, teacher });
      else {
        if (!dup.location && location) dup.location = location;
        if (!dup.teacher && teacher) dup.teacher = teacher;
      }
    });

    const sections = (Array.isArray(rawSlots) ? rawSlots : [])
      .map((s, idx) => ({
        no: Number(s && s.number) || (idx + 1),
        start: String((s && (s.startTime || s.start)) || '').trim(),
        end: String((s && (s.endTime || s.end)) || '').trim()
      }))
      .filter(s => /^\d{1,2}:\d{2}$/.test(s.start) && /^\d{1,2}:\d{2}$/.test(s.end))
      .map(s => ({
        no: s.no,
        start: s.start.length === 4 ? '0' + s.start : s.start,
        end: s.end.length === 4 ? '0' + s.end : s.end
      }))
      .sort((a, b) => a.no - b.no);

    let term = null;
    if (rawConfig && typeof rawConfig === 'object') {
      const sd = String(rawConfig.semesterStartDate || rawConfig.startDate || '').trim();
      const tw = Number(rawConfig.semesterTotalWeeks || rawConfig.totalWeeks) || 0;
      if (/^\d{4}-\d{2}-\d{2}$/.test(sd) || tw > 0) {
        term = {
          start: /^\d{4}-\d{2}-\d{2}$/.test(sd) ? sd : '',
          totalWeeks: tw > 0 ? Math.min(30, Math.max(1, tw)) : 0
        };
      }
    }

    return {
      courses: Array.from(byName.values()),
      sections: sections.length ? sections : null,
      term,
      warnings: [],
      meta: { protocol: 'shiguang', source: 'adapter' }
    };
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
    parseDayValue,
    parseServiceHallData,
    parseServiceHallHtml,
    parseServiceHallCalendar,
    mergeServiceHallCourses,
    parseAiSchedulePayload,
    parseExamCount,
    parseWeeksBitmap,
    parseYPSJDD,
    parseScheduleText,
    extractWeeks,
    findTerm,
    fetchServiceHallTimetable,
    fetchTimetable,
    parseVisualGrid,
    enrichCoursesFromDom,
    parseAiScheduleResult,
    fetchShiguangAdapterScript,
    parseShiguangResult,
    sanitizeEduDebugSample,
    stripTags,
    htmlText
  };
  global.SakuraEdu = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
