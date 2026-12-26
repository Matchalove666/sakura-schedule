/* 樱花课程表 · 本地情境感知引擎（预埋能力，默认全部关闭，当前不暴露 UI 开关）
   设计原则：
   1. 100% 本地解析：正则与规则全部在设备端运行，不联网、不落盘、不上传任何原始文本；
   2. 默认全部关闭：FLAGS 所有项固定为 false，未显式开启前不会读取剪贴板、通知、位置或使用情况；
   3. 只给建议不擅自改：解析结果仅作为结构化建议返回，后续接上 UI 后仍需用户确认才写入课表。 */
(function (global) {
  'use strict';

  const FLAGS = Object.freeze({
    clipboardSniff: false,      // 前台剪贴板识别（分享码 / 教务网址 / 调课文本）
    notificationWatch: false,   // 本地通知关键词识别（调课 / 停课 / 补课 / 换教室 / 考试）
    campusContext: false,       // 校园位置 / Wi-Fi 场景感知（预留）
    focusReminder: false        // 上课期间应用使用专注提醒（预留）
  });

  const SHARE_PREFIX_RE = /(?:^|\s)(?:SAKURA1-|sakura1-|SAKURA:|sakura:)[A-Za-z0-9+/=_-]{8,}/;
  const EDU_URL_RE = /^https?:\/\/[^\s]+(?:\.edu\.cn|jwglxt|jwxt|ehall|urp|timetable|xk\.|jw\.|jsxsd|eams|kingo|chaoxing|authserver)[^\s]*$/i;

  const NOTICE_RULES = [
    { kind: 'cancel', re: /(停课|取消上课|暂停上课|本节取消|本次取消)/g },
    { kind: 'room', re: /(换教室|教室变更|改到.{0,6}(?:教室|楼|室)|地点改为|改至.{0,8}(?:教室|楼|室))/g },
    { kind: 'move', re: /(调课|补课|改期|换时间|延期|提前到|推迟到)/g },
    { kind: 'exam', re: /(考试|期中|期末|补考|重修考试|随堂测验|测验)/g }
  ];

  const DATE_HINT_RE = /(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\s*月\s*\d{1,2}\s*[日号]|今天|明天|后天|下周[一二三四五六日天]|本周[一二三四五六日天])/;
  const TIME_HINT_RE = /(\d{1,2}:\d{2})(?:\s*[-–~至到]\s*(\d{1,2}:\d{2}))?/;
  const ROOM_HINT_RE = /(?:改到|改至|地点改为|换到|教室改为)\s*[:：]?\s*([A-Za-z0-9\u4e00-\u9fa5-]{2,14})|(?:教室|地点)\s*[:：]?\s*([A-Za-z\u4e00-\u9fa5]*\d[A-Za-z0-9\u4e00-\u9fa5-]*)/;
  const NOT_ROOM_RE = /^(?:今|明|后|昨|本|下|上)?(?:天|日|周[一二三四五六日天]|星期[一二三四五六日天]|上午|下午|晚上|中午|\d+月|\d+日)/;

  /**
   * 纯本地解析一条校园通知/文本，判断是否包含调课/停课/换教室/考试信息。
   * 未命中关键词时直接返回 null，不保留任何原文。
   */
  function parseNotice(text) {
    const raw = String(text || '').trim();
    if (!raw || raw.length > 2000) return null;

    const kinds = [];
    const keywords = [];
    for (const rule of NOTICE_RULES) {
      rule.re.lastIndex = 0;
      const hits = raw.match(rule.re);
      if (hits && hits.length) {
        kinds.push(rule.kind);
        for (const h of hits) {
          if (keywords.indexOf(h) < 0) keywords.push(h);
        }
      }
    }
    if (!kinds.length) return null;

    const dateMatch = raw.match(DATE_HINT_RE);
    const timeMatch = raw.match(TIME_HINT_RE);
    const roomMatch = raw.match(ROOM_HINT_RE);
    const roomRaw = roomMatch ? (roomMatch[1] || roomMatch[2] || '').trim() : '';
    const roomHint = (roomRaw && !NOT_ROOM_RE.test(roomRaw)) ? roomRaw : '';

    return {
      type: 'notice',
      kind: kinds[0],
      kinds,
      keywords,
      dateHint: dateMatch ? dateMatch[1].replace(/\s+/g, '') : '',
      timeHint: timeMatch ? (timeMatch[2] ? timeMatch[1] + '–' + timeMatch[2] : timeMatch[1]) : '',
      roomHint
    };
  }

  /**
   * 纯本地检查剪贴板文本：分享码 > 教务网址 > 调课/考试通知。
   * 未匹配时返回 null。
   */
  function inspectClipboard(text) {
    const raw = String(text || '').trim();
    if (!raw) return null;
    if (SHARE_PREFIX_RE.test(raw)) {
      return { type: 'share-code', value: raw };
    }
    if (EDU_URL_RE.test(raw)) {
      return { type: 'edu-url', value: raw };
    }
    return parseNotice(raw);
  }

  /**
   * 前台剪贴板读取入口（受 FLAGS.clipboardSniff 保护，当前恒返回 null）。
   */
  async function checkClipboardNow(reader) {
    if (!FLAGS.clipboardSniff) return null;
    try {
      const text = typeof reader === 'function'
        ? await reader()
        : (global.navigator && global.navigator.clipboard && global.navigator.clipboard.readText
            ? await global.navigator.clipboard.readText()
            : '');
      return inspectClipboard(text);
    } catch (e) {
      return null;
    }
  }

  /**
   * 原生通知监听回调入口（受 FLAGS.notificationWatch 保护，当前恒返回 null）。
   */
  function handleNotificationPayload(payload) {
    if (!FLAGS.notificationWatch || !payload) return null;
    const merged = [payload.title || '', payload.text || ''].filter(Boolean).join(' ');
    const parsed = parseNotice(merged);
    if (!parsed) return null;
    return {
      ...parsed,
      pkg: String(payload.pkg || ''),
      at: Number(payload.at) || Date.now()
    };
  }

  /**
   * 校园场景与专注模式预留入口（默认关闭）。
   */
  function evaluateCampusContext() {
    if (!FLAGS.campusContext) return null;
    return null;
  }

  function evaluateFocusState() {
    if (!FLAGS.focusReminder) return null;
    return null;
  }

  const api = {
    FLAGS,
    parseNotice,
    inspectClipboard,
    checkClipboardNow,
    handleNotificationPayload,
    evaluateCampusContext,
    evaluateFocusState
  };

  global.SakuraContext = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
