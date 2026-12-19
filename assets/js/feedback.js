/* ============================================================================
 * feedback.js — 用户反馈：诊断信息收集 + 错误日志环形缓冲 + 问卷链接
 * 职责：把「版本 / 平台 / UA / 屏幕 / 存储 / 近期报错」打包成一段文本，方便用户
 *        反馈问题时一键复制；同时把问卷 URL 带上短参数，供问卷预填（无需登录）。
 * 说明：FEEDBACK_URL 是腾讯问卷分享链接，在 wj.qq.com 建好「问题反馈」问卷后，
 *        把分享链接填到下面这个常量即可；没填时按钮只复制诊断信息、不跳转。
 * ==========================================================================*/
(function (global) {
  'use strict';

  /* 腾讯问卷分享链接（无需登录即可填写）。 */
  const FEEDBACK_URL = 'https://wj.qq.com/s2/29129922/m2wh/';

  const ERROR_LIMIT = 20;
  const errors = [];

  function recordError(type, message, stack) {
    errors.push({
      t: Date.now(),
      type: String(type || 'error'),
      msg: String(message || '').slice(0, 300),
      stack: String(stack || '').slice(0, 800)
    });
    if (errors.length > ERROR_LIMIT) errors.shift();
  }

  /* 尽早挂上全局错误监听：页面报错与未捕获的 Promise 都进缓冲，反馈时一并带上 */
  if (typeof global.addEventListener === 'function') {
    global.addEventListener('error', e => {
      const err = e && e.error;
      const stack = err && err.stack ? err.stack : (e ? e.filename + ':' + e.lineno + ':' + e.colno : '');
      recordError('error', (e && e.message) || (err && err.message), stack);
    });
    global.addEventListener('unhandledrejection', e => {
      const r = e && e.reason;
      recordError('unhandledrejection', (r && r.message) || String(r), (r && r.stack) || '');
    });
  }

  function platform() {
    if (global.SakuraNative && global.SakuraNative.available) return 'Android';
    if (global.electronSave) return 'Electron';
    return 'Web';
  }

  function version() {
    if (global.SakuraUI && global.SakuraUI.version) return global.SakuraUI.version;
    return 'unknown';
  }

  function lang() {
    try {
      if (global.SakuraI18n && global.SakuraI18n.currentLang) return global.SakuraI18n.currentLang();
    } catch (e) { /* 忽略 */ }
    return (global.navigator && global.navigator.language) || '';
  }

  function storageInfo() {
    const info = { localBytes: 0, idb: 'unknown' };
    try {
      const raw = global.localStorage && global.localStorage.getItem('sakura.db.v1');
      if (raw) info.localBytes = raw.length;
    } catch (e) { /* 隐私模式可能抛异常 */ }
    try { info.idb = ('indexedDB' in global) ? 'yes' : 'no'; } catch (e) { info.idb = 'no'; }
    return info;
  }

  function diagnostics() {
    const nav = global.navigator || {};
    const scr = global.screen || {};
    const st = storageInfo();
    let theme = '';
    try {
      if (global.SakuraStore && global.SakuraStore.settings) theme = global.SakuraStore.settings.theme || '';
    } catch (e) { /* 忽略 */ }
    return {
      version: version(),
      platform: platform(),
      lang: lang(),
      ua: nav.userAgent || '',
      screen: (scr.width || 0) + 'x' + (scr.height || 0) + '@' + (global.devicePixelRatio || 1),
      viewport: (global.innerWidth || 0) + 'x' + (global.innerHeight || 0),
      storage: 'local ' + st.localBytes + 'B, idb ' + st.idb,
      theme: theme,
      time: new Date().toISOString(),
      errors: errors.slice()
    };
  }

  function diagnosticText() {
    const d = diagnostics();
    const lines = [
      '樱花课程表 · 问题反馈',
      '版本：v' + d.version,
      '平台：' + d.platform,
      '语言：' + d.lang,
      '屏幕：' + d.screen + '（视口 ' + d.viewport + '）',
      '存储：' + d.storage,
      '主题：' + (d.theme || '默认'),
      '时间：' + d.time,
      'UA：' + d.ua,
      ''
    ];
    if (d.errors.length) {
      lines.push('最近报错（' + d.errors.length + ' 条）：');
      d.errors.forEach((e, i) => {
        const when = new Date(e.t).toLocaleTimeString();
        lines.push((i + 1) + '. [' + when + '] ' + e.type + ': ' + e.msg);
        if (e.stack) lines.push('   ' + e.stack.split('\n')[0]);
      });
    } else {
      lines.push('最近报错：无');
    }
    return lines.join('\n');
  }

  /* 问卷 URL：附带 version / platform / ua 三个短参数（建问卷时开启对应题的 URL 预填即可） */
  function feedbackUrl() {
    const d = diagnostics();
    const params = [
      ['version', d.version],
      ['platform', d.platform],
      ['ua', d.ua.slice(0, 200)]
    ];
    const qs = params.map(p => encodeURIComponent(p[0]) + '=' + encodeURIComponent(p[1])).join('&');
    if (!FEEDBACK_URL) return '';
    return FEEDBACK_URL + (FEEDBACK_URL.indexOf('?') >= 0 ? '&' : '?') + qs;
  }

  async function copyDiagnostics() {
    const text = diagnosticText();
    if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
      try { await global.navigator.clipboard.writeText(text); return true; } catch (e) { /* 走兜底 */ }
    }
    /* 兜底：textarea + execCommand（部分 Android WebView 没有 clipboard API） */
    try {
      const ta = global.document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;opacity:0';
      global.document.body.appendChild(ta);
      ta.select();
      const ok = global.document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }

  const api = {
    recordError,
    errors: () => errors.slice(),
    diagnostics,
    diagnosticText,
    feedbackUrl,
    copyDiagnostics,
    url: FEEDBACK_URL
  };

  global.SakuraFeedback = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
