/* ============================================================================
 * sync.js — 账号与云同步（网络 + 本地状态）
 *
 * 服务端只存 sha256(authKey) 与 AES-GCM 密文；encKey 只在本机。
 * 所以：服务端泄露 → 解不开课表；忘记密码 → 用恢复码解出 encKey 找回。
 *
 * 依赖：SakuraStore（备份导出/导入）、SakuraSyncCrypto（密钥与加解密）
 * ==========================================================================*/
(function (global) {
  'use strict';

  const S = global.SakuraStore;
  const C = global.SakuraSyncCrypto;
  const KEY = 'sakura.sync.v1';
  const DEFAULT_ENDPOINT = 'https://sakura-sync.example.workers.dev';

  function load() {
    try {
      const raw = global.localStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) || {}) : {};
    } catch (e) {
      return {};
    }
  }

  let st = load();

  function persist(next) {
    st = next || st;
    try {
      if (st.name || st.endpoint) global.localStorage.setItem(KEY, JSON.stringify(st));
      else global.localStorage.removeItem(KEY);
    } catch (e) { /* 隐私模式下写不进去，忽略 */ }
  }

  function endpoint() {
    return String(st.endpoint || '').trim().replace(/\/+$/, '');
  }

  function setEndpoint(url) {
    const clean = String(url || '').trim().replace(/\/+$/, '');
    if (clean && !/^https:\/\//i.test(clean) && !/^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)/i.test(clean)) {
      throw new Error('服务器地址要以 https:// 开头');
    }
    st.endpoint = clean;
    st.endpointEdited = true;
    persist();
  }

  function signedIn() {
    return !!(st.name && st.token && Number(st.expiresAt || 0) > Math.floor(Date.now() / 1000) + 30);
  }

  function status() {
    return {
      endpoint: endpoint(),
      hasEndpoint: !!endpoint(),
      name: st.name || '',
      signedIn: signedIn(),
      expiresAt: Number(st.expiresAt || 0),
      rev: Number(st.rev || 0),
      lastSync: Number(st.lastSync || 0),
      lastUpload: Number(st.lastUpload || 0),
      lastDownload: Number(st.lastDownload || 0)
    };
  }

  function needEndpoint() {
    if (!endpoint()) throw new Error('还没填服务器地址');
    return endpoint();
  }

  async function api(path, opts) {
    const o = opts || {};
    const headers = { 'content-type': 'application/json' };
    if (o.token) headers.authorization = 'Bearer ' + o.token;
    let res;
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => { try { ctl.abort(); } catch (e) {} }, 25000) : null;
    try {
      res = await fetch(needEndpoint() + path, {
        method: o.method || 'GET',
        headers: headers,
        body: o.body == null ? undefined : JSON.stringify(o.body),
        signal: ctl ? ctl.signal : undefined
      });
    } catch (e) {
      const err = new Error(e && e.name === 'AbortError' ? '连接超时，请检查网络和地址' : '连不上服务器，检查网络和地址');
      err.code = 'network';
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
    let data = {};
    try { data = await res.json(); } catch (e) { data = {}; }
    if (!res.ok) {
      const err = new Error(data.message || ('请求失败（' + res.status + '）'));
      err.code = data.error || ('http_' + res.status);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function remember(data, keys, salt) {
    const switched = st.name && st.name !== data.name;
    st.name = data.name;
    st.token = data.token;
    st.expiresAt = Number(data.expiresAt || 0);
    if (salt) st.salt = salt;
    if (keys && keys.encKey) st.encKey = C.bytesToB64(keys.encKey);
    if (data && data.rev != null) st.rev = Number(data.rev) || 0;
    else if (switched) st.rev = 0;
    if (switched) { st.lastSync = 0; st.lastUpload = 0; st.lastDownload = 0; }
    persist();
  }

  /* ------------------------------ 注册 / 登录 ------------------------------ */

  async function register(input) {
    const name = String(input.name || '').trim().toLowerCase();
    const password = String(input.password || '');
    if (input.endpoint) setEndpoint(input.endpoint);
    needEndpoint();
    if (name.length < 3) throw new Error('用户名至少 3 位');
    if (password.length < 8) throw new Error('密码至少 8 位');

    const salt = C.randomSalt();
    const keys = await C.deriveKeys(password, salt);
    const verifier = await C.verifierOf(keys.authKey);
    const code = C.randomRecovery();
    const rk = await C.recoveryKey(code);
    const recovery = await C.recoveryVerifier(code);
    const keyWrap = await C.wrapKey(rk, keys.encKey, name);

    const data = await api('/auth/register', {
      method: 'POST',
      body: { name: name, verifier: verifier, salt: salt, recovery: recovery, keyWrap: keyWrap }
    });
    remember(data, keys, salt);
    return { name: data.name, recoveryCode: code };
  }

  async function login(input) {
    const name = String(input.name || '').trim().toLowerCase();
    const password = String(input.password || '');
    if (input.endpoint) setEndpoint(input.endpoint);
    needEndpoint();

    /* 盐拿不到就说明用户名不对，这里不区分，避免被枚举 */
    const saltRes = await api('/auth/salt?name=' + encodeURIComponent(name));
    const keys = await C.deriveKeys(password, saltRes.salt);
    const verifier = await C.verifierOf(keys.authKey);
    const data = await api('/auth/login', {
      method: 'POST',
      body: { name: name, verifier: verifier }
    });
    remember(data, keys, saltRes.salt);
    return { name: data.name };
  }

  async function logout() {
    try {
      if (st.token) await api('/auth/logout', { method: 'POST', token: st.token });
    } catch (e) { /* 本地照样清 */ }
    const keep = { endpoint: st.endpoint, endpointEdited: true };
    persist(keep);
  }

  /* ------------------------------ 上传 / 下载 ------------------------------ */

  function encKeyOrThrow() {
    if (!st.encKey) throw new Error('这台设备没有密钥，请重新登录');
    return C.b64ToBytes(st.encKey);
  }

  /* 云端载荷：背景图（settings.bgImage，最大 700KB）是「只在本机」的显示设置，
     放进密文会让 blob 超过服务端 256KB 上限（→ 413 备份太大），上传前剔除；
     下载 / 找回后本机原有的背景图保留。 */
  function cloudPayload(json) {
    try {
      const o = JSON.parse(json);
      if (o && o.db && o.db.settings) delete o.db.settings.bgImage;
      return JSON.stringify(o);
    } catch (e) {
      return json;
    }
  }

  async function upload(opts) {
    if (!signedIn()) throw new Error('登录已过期，请重新登录');
    const o = opts || {};
    const encKey = encKeyOrThrow();
    const plain = cloudPayload(S.exportJSON());
    const blob = await C.encrypt(encKey, plain, st.name);
    const baseRev = o.force ? await latestRev() : Number(st.rev || 0);

    const data = await api('/v1/backup', {
      method: 'PUT',
      token: st.token,
      body: { baseRev: baseRev, blob: blob }
    });
    st.rev = Number(data.rev || 0);
    st.lastSync = Date.now();
    st.lastUpload = st.lastSync;
    persist();
    return { rev: st.rev, bytes: blob.length };
  }

  async function download() {
    if (!signedIn()) throw new Error('登录已过期，请重新登录');
    const encKey = encKeyOrThrow();
    const data = await api('/v1/backup', { token: st.token });
    if (!data.blob) {
      st.rev = 0;
      persist();
      return { empty: true };
    }
    const plain = await C.decrypt(encKey, data.blob, st.name);
    /* 云端备份不含背景图（见 cloudPayload）；恢复后别把本机已设的图冲掉 */
    const keepBg = (S.settings && S.settings.bgImage) || '';
    S.importJSON(plain);
    if (keepBg) S.updateSettings({ bgImage: keepBg });
    st.rev = Number(data.rev || 0);
    st.lastSync = Date.now();
    st.lastDownload = st.lastSync;
    persist();
    return { empty: false, rev: st.rev };
  }

  /* 上传冲突（另一台设备改过云端）时：拉云端明文 → 并集合并进本地 → 用云端最新 rev 上传，
     既不覆盖别人的改动，也不丢本机的新增，双方都保住。 */
  async function mergeUpload() {
    if (!signedIn()) throw new Error('登录已过期，请重新登录');
    const encKey = encKeyOrThrow();
    const data = await api('/v1/backup', { token: st.token });
    let stats = { schedules: 0, courses: 0, overrides: 0 };
    if (data.blob) {
      const plain = await C.decrypt(encKey, data.blob, st.name);
      stats = S.mergeRemote(JSON.parse(plain));
    }
    const blob = await C.encrypt(encKey, cloudPayload(S.exportJSON()), st.name);
    const res = await api('/v1/backup', {
      method: 'PUT',
      token: st.token,
      body: { baseRev: Number(data.rev || 0), blob: blob }
    });
    st.rev = Number(res.rev || 0);
    st.lastSync = Date.now();
    st.lastUpload = st.lastSync;
    persist();
    return Object.assign({ rev: st.rev }, stats);
  }

  async function latestRev() {
    const data = await api('/v1/backup', { token: st.token });
    return Number(data.rev || 0);
  }

  /* -------------------------------- 恢复 -------------------------------- */

  /** 用恢复码把数据救回来，并换成新密码 */
  async function recover(input) {
    const name = String(input.name || '').trim().toLowerCase();
    const code = String(input.code || '');
    const password = String(input.password || '');
    if (input.endpoint) setEndpoint(input.endpoint);
    needEndpoint();
    if (password.length < 8) throw new Error('新密码至少 8 位');

    const recovery = await C.recoveryVerifier(code);
    const rk = await C.recoveryKey(code);
    const data = await api('/auth/recover', { method: 'POST', body: { name: name, recovery: recovery } });
    const oldKey = await C.unwrapKey(rk, data.keyWrap, name);
    const plain = data.blob ? await C.decrypt(oldKey, data.blob, name) : '';

    const salt = C.randomSalt();
    const keys = await C.deriveKeys(password, salt);
    const verifier = await C.verifierOf(keys.authKey);
    const keyWrap = await C.wrapKey(rk, keys.encKey, name);
    const blob = plain ? await C.encrypt(keys.encKey, plain, name) : '';

    const done = await api('/auth/recover/commit', {
      method: 'POST',
      body: { name: name, recovery: recovery, verifier: verifier, salt: salt, keyWrap: keyWrap, blob: blob }
    });
    if (done && done.rev == null && data && data.rev != null) done.rev = Number(data.rev) || 0;
    remember(done, keys, salt);
    return { name: done.name, hasBackup: !!plain, plain: plain };
  }

  async function remove(password) {
    if (!signedIn()) throw new Error('登录已过期，请重新登录');
    const salt = st.salt || '';
    if (!salt) throw new Error('缺少本地盐，请重新登录后再试');
    const keys = await C.deriveKeys(String(password || ''), salt);
    const verifier = await C.verifierOf(keys.authKey);
    await api('/v1/account', { method: 'DELETE', token: st.token, body: { verifier: verifier } });
    persist({ endpoint: st.endpoint, endpointEdited: true });
    return { ok: true };
  }

  function cachedKey() {
    return st.encKey || '';
  }

  /** 给 UI 用：把服务端错误码翻成人话 */
  function describe(err) {
    const code = err && err.code ? err.code : '';
    const map = {
      name_taken: '这个用户名已被占用',
      bad_credentials: '用户名或密码不对',
      unauthorized: '登录已过期，请重新登录',
      rate_limited: '尝试太频繁，等一会儿再试',
      conflict: '另一台设备改过云端备份',
      too_large: '备份太大（上限 256 KB）',
      network: '连不上服务器，检查网络和地址',
      invalid_request: '填写的内容不合要求',
      server_error: '服务端出错，稍后再试'
    };
    if (map[code]) return map[code];
    return (err && err.message) || '操作失败';
  }

  const API = {
    DEFAULT_ENDPOINT,
    status, setEndpoint, signedIn,
    register, login, logout,
    upload, download, mergeUpload, recover, remove,
    describe, cachedKey, cloudPayload
  };

  global.SakuraSync = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
