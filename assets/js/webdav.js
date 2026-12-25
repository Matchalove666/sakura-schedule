/* ============================================================================
 * webdav.js — 轻量 WebDAV 多端同步客户端（兼容坚果云 / Alist / 群晖 / Nextcloud）
 * 仅在用户主动点击「测试连接 / 上传 / 恢复」时发起请求；密码单独保存在本机键，
 * 不写入 JSON 备份文件。
 * ==========================================================================*/
(function (global) {
  'use strict';

  const PASS_KEY = 'sakura.webdav.pass.v1';

  function normalizeBaseUrl(raw) {
    let s = String(raw || '').trim().replace(/[\r\n\t]/g, '');
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
    return s.replace(/\/+$/, '') + '/';
  }

  function joinFileUrl(baseUrl, filename) {
    const base = normalizeBaseUrl(baseUrl);
    if (!base) return '';
    const file = String(filename || 'sakura-backup.json').trim().replace(/^\/+/, '') || 'sakura-backup.json';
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
    try { return localStorage.getItem(PASS_KEY) || ''; } catch (e) { return ''; }
  }

  function setPassword(val) {
    try {
      const v = String(val || '');
      if (v) localStorage.setItem(PASS_KEY, v);
      else localStorage.removeItem(PASS_KEY);
    } catch (e) { /* 忽略存储异常 */ }
  }

  function mkFetch(fetchFn) {
    const fn = fetchFn || global.fetch;
    if (typeof fn !== 'function') throw new Error('当前环境不支持网络请求');
    return fn;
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
    setPassword,
    testConnection,
    uploadBackup,
    downloadBackup
  };

  global.SakuraWebDAV = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
