/* ============================================================================
 * webdav.js — 轻量 WebDAV 多端同步客户端（兼容坚果云 / Alist / 群晖 / Nextcloud）
 * 仅在用户主动点击「测试连接 / 上传 / 恢复」时发起请求；密码单独保存在本机键，
 * 不写入 JSON 备份文件。
 * ==========================================================================*/
(function (global) {
  'use strict';

  const PASS_KEY = 'sakura.webdav.pass.v1'; /* 旧版明文键：仅用于一次性迁移清除 */
  let passCache = '';
  const pendingNative = new Map();
  let nativeSeq = 0;

  function onNativeResult(id, ok, status, body, error) {
    const p = pendingNative.get(String(id));
    if (!p) return;
    pendingNative.delete(String(id));
    clearTimeout(p.timer);
    if (!ok && !status) {
      p.reject(new Error(error || '网络请求失败'));
      return;
    }
    const st = Number(status) || 0;
    p.resolve({
      ok: st >= 200 && st < 300,
      status: st,
      text: async () => String(body || '')
    });
  }

  function nativeFetch(url, opts) {
    const br = global.AndroidSakura;
    if (!br || typeof br.webdavRequest !== 'function') return null;
    return new Promise((resolve, reject) => {
      const id = 'wd_' + (++nativeSeq) + '_' + Date.now();
      const timer = setTimeout(() => {
        pendingNative.delete(id);
        reject(new Error('请求超时'));
      }, 25000);
      pendingNative.set(id, { resolve, reject, timer });
      try {
        br.webdavRequest(
          id,
          String((opts && opts.method) || 'GET'),
          String(url),
          JSON.stringify((opts && opts.headers) || {}),
          opts && opts.body != null ? String(opts.body) : ''
        );
      } catch (e) {
        pendingNative.delete(id);
        clearTimeout(timer);
        reject(e);
      }
    });
  }

  function normalizeBaseUrl(raw) {
    let s = String(raw || '').trim().replace(/[\r\n\t]/g, '');
    if (!s) return '';
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(s)) s = 'https://' + s;
    try {
      const u = new URL(s);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
      if (!u.hostname) return '';
      return u.href.replace(/\/+$/, '') + '/';
    } catch (e) {
      return '';
    }
  }

  function joinFileUrl(baseUrl, filename) {
    const base = normalizeBaseUrl(baseUrl);
    if (!base) return '';
    let file = String(filename || 'sakura-backup.json').trim().replace(/\\/g, '/').replace(/^\/+/, '');
    /* 防路径穿越：禁止 .. 目录段与控制字符，保留安全的单层或子目录文件名 */
    if (!file || /(^|\/)\.\.(\/|$)/.test(file) || /[\r\n\0]/.test(file)) file = 'sakura-backup.json';
    return base + encodeURIComponent(file).replace(/%2F/g, '/');
  }

  function authHeader(username, password) {
    const raw = String(username || '') + ':' + String(password || '');
    const bytes = new TextEncoder().encode(raw);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'Basic ' + btoa(bin);
  }

  function getPassword() {
    return passCache;
  }

  /* 从安全后端（Android Keystore / Electron safeStorage / Web sessionStorage）加载密码，
     并把旧版明文 localStorage 密码迁移后清除，避免凭据长期留在 localStorage。 */
  async function loadPassword() {
    const sec = global.SakuraSecret;
    try {
      passCache = sec && sec.getWebdav ? (await sec.getWebdav()) : '';
    } catch (e) {
      passCache = '';
    }
    try {
      const legacy = localStorage.getItem(PASS_KEY);
      if (legacy) {
        let migrated = !!passCache;
        if (!passCache) {
          passCache = legacy;
          if (sec && sec.setWebdav) {
            const r = await sec.setWebdav(legacy);
            migrated = r !== false;
          }
        }
        if (migrated) localStorage.removeItem(PASS_KEY);
      }
    } catch (e) { /* 忽略存储异常 */ }
    return passCache;
  }

  async function setPassword(val) {
    const v = String(val == null ? '' : val);
    passCache = v;
    try { localStorage.removeItem(PASS_KEY); } catch (e) { /* 忽略 */ }
    const sec = global.SakuraSecret;
    if (sec && sec.setWebdav) {
      try { await sec.setWebdav(v); } catch (e) { /* 忽略存储异常 */ }
    }
    return passCache;
  }

  function mkFetch(fetchFn) {
    if (typeof fetchFn === 'function') return fetchFn;
    if (global.AndroidSakura && typeof global.AndroidSakura.webdavRequest === 'function') {
      return (url, opts) => nativeFetch(url, opts);
    }
    const fn = global.fetch;
    if (typeof fn !== 'function') throw new Error('当前环境不支持网络请求');
    return (url, opts) => {
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctl ? setTimeout(() => { try { ctl.abort(); } catch (e) {} }, 25000) : null;
      const p = fn(url, Object.assign({}, opts, ctl ? { signal: ctl.signal } : null));
      return Promise.resolve(p).finally(() => { if (timer) clearTimeout(timer); });
    };
  }

  async function testConnection(cfg, fetchFn) {
    cfg = cfg || {};
    const url = normalizeBaseUrl(cfg.url);
    if (!url) return { ok: false, error: '请先填写 WebDAV 地址' };
    if (!cfg.username || !cfg.password) return { ok: false, error: '请填写账号和应用密码' };
    const f = mkFetch(fetchFn);
    try {
      const res = await f(url, {
        method: 'PROPFIND',
        headers: {
          Authorization: authHeader(cfg.username, cfg.password),
          Depth: '0'
        }
      });
      if (res && (res.status === 207 || res.status === 200 || res.status === 204)) {
        return { ok: true, status: res.status };
      }
      if (res && res.status === 401) return { ok: false, status: 401, error: '账号或应用密码不正确（401）' };
      if (res && res.status === 404) return { ok: false, status: 404, error: '目录不存在，请先在网盘里建好文件夹（404）' };
      return { ok: false, status: res ? res.status : 0, error: '连接失败（HTTP ' + (res ? res.status : 0) + '）' };
    } catch (e) {
      return { ok: false, error: '网络或跨域受限（网页版受 CORS 限制，建议在安卓 App 里使用）' };
    }
  }

  async function uploadBackup(cfg, content, fetchFn) {
    cfg = cfg || {};
    const target = joinFileUrl(cfg.url, cfg.filename);
    if (!target) return { ok: false, error: '请先填写 WebDAV 地址' };
    if (!cfg.username || !cfg.password) return { ok: false, error: '请填写账号和应用密码' };
    const f = mkFetch(fetchFn);
    try {
      const res = await f(target, {
        method: 'PUT',
        headers: {
          Authorization: authHeader(cfg.username, cfg.password),
          'Content-Type': 'application/json; charset=utf-8'
        },
        body: String(content || '')
      });
      if (res && (res.status === 200 || res.status === 201 || res.status === 204)) {
        return { ok: true, status: res.status, url: target };
      }
      if (res && res.status === 401) return { ok: false, status: 401, error: '账号或应用密码不正确（401）' };
      if (res && res.status === 409) return { ok: false, status: 409, error: '上级目录不存在，请先在网盘创建目录（409）' };
      return { ok: false, status: res ? res.status : 0, error: '上传失败（HTTP ' + (res ? res.status : 0) + '）' };
    } catch (e) {
      return { ok: false, error: '上传失败：网络或跨域受限（建议在安卓 App 里使用）' };
    }
  }

  async function downloadBackup(cfg, fetchFn) {
    cfg = cfg || {};
    const target = joinFileUrl(cfg.url, cfg.filename);
    if (!target) return { ok: false, error: '请先填写 WebDAV 地址' };
    if (!cfg.username || !cfg.password) return { ok: false, error: '请填写账号和应用密码' };
    const f = mkFetch(fetchFn);
    try {
      const res = await f(target, {
        method: 'GET',
        headers: {
          Authorization: authHeader(cfg.username, cfg.password),
          'Cache-Control': 'no-cache'
        }
      });
      if (res && res.ok) {
        const text = await res.text();
        return { ok: true, status: res.status, text };
      }
      if (res && res.status === 401) return { ok: false, status: 401, error: '账号或应用密码不正确（401）' };
      if (res && res.status === 404) return { ok: false, status: 404, error: '云端还没找到备份文件（404）' };
      return { ok: false, status: res ? res.status : 0, error: '拉取失败（HTTP ' + (res ? res.status : 0) + '）' };
    } catch (e) {
      return { ok: false, error: '拉取失败：网络或跨域受限（建议在安卓 App 里使用）' };
    }
  }

  const API = {
    normalizeBaseUrl,
    joinFileUrl,
    authHeader,
    getPassword,
    loadPassword,
    setPassword,
    testConnection,
    uploadBackup,
    downloadBackup,
    onNativeResult
  };

  global.SakuraWebDAV = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
