/* ============================================================================
 * secret.js — 敏感信息的安全存储（AI API Key 等）
 * 三端路由：
 *   - Android：系统密钥库（Android Keystore AES/GCM）加密，密文存 SharedPreferences
 *   - Electron：系统钥匙串（safeStorage：Windows DPAPI / macOS Keychain / Linux）
 *   - Web：sessionStorage（会话级，浏览器重启即清；浏览器本身不提供系统钥匙串）
 * 暴露 global.SakuraSecret；密钥只在内存里缓存解密结果，不写进 localStorage / 备份。
 * ==========================================================================*/
(function (global) {
  'use strict';

  const WEB_KEY = 'sakura.ai.key';
  const WEBDAV_KEY = 'sakura.webdav.pass';
  let cached = '';       // 内存缓存的解密结果
  let loaded = false;

  function backend() {
    if (global.AndroidSakura && typeof global.AndroidSakura.secretGet === 'function') return 'android';
    if (global.sakuraKeychain) return 'electron';
    return 'web';
  }

  function readWeb() {
    try { return global.sessionStorage ? (global.sessionStorage.getItem(WEB_KEY) || '') : ''; }
    catch (e) { return ''; }
  }
  function writeWeb(v) {
    try {
      if (v) global.sessionStorage.setItem(WEB_KEY, v);
      else global.sessionStorage.removeItem(WEB_KEY);
      return true;
    } catch (e) { return false; }
  }

  async function load() {
    const b = backend();
    try {
      if (b === 'android') cached = global.AndroidSakura.secretGet() || '';
      else if (b === 'electron') cached = (await global.sakuraKeychain.get()) || '';
      else cached = readWeb();
    } catch (e) {
      cached = '';
    }
    loaded = true;
    return cached;
  }

  /* 同步读取内存缓存；必须先 await load()（启动时由 UI 调用） */
  function getKey() { return cached || ''; }
  function hasLoaded() { return loaded; }

  async function setKey(v) {
    const val = String(v == null ? '' : v).trim();
    const b = backend();
    try {
      if (b === 'android') {
        const res = global.AndroidSakura.secretSet(val);
        if (res === false) return false;
      } else if (b === 'electron') {
        await global.sakuraKeychain.set(val);
      } else {
        if (!writeWeb(val)) return false;
      }
      cached = val;
      return true;
    } catch (e) {
      return false;
    }
  }

  async function deleteKey() {
    try {
      const b = backend();
      if (b === 'android') global.AndroidSakura.secretDelete();
      else if (b === 'electron') await global.sakuraKeychain.delete();
      else writeWeb('');
      cached = '';
      return true;
    } catch (e) {
      return false;
    }
  }

  /* WebDAV 应用密码独立槽：与 AI Key 同样走系统钥匙串 / Keystore，网页端只存 sessionStorage，
     不写进 localStorage 或 JSON 备份。 */
  async function getWebdav() {
    const b = backend();
    try {
      if (b === 'android') return (global.AndroidSakura.webdavSecretGet && global.AndroidSakura.webdavSecretGet()) || '';
      if (b === 'electron') return (global.sakuraWebdavKeychain && (await global.sakuraWebdavKeychain.get())) || '';
      return global.sessionStorage ? (global.sessionStorage.getItem(WEBDAV_KEY) || '') : '';
    } catch (e) {
      return '';
    }
  }

  async function setWebdav(v) {
    const val = String(v == null ? '' : v);
    const b = backend();
    try {
      if (b === 'android') {
        if (global.AndroidSakura.webdavSecretSet) {
          const res = global.AndroidSakura.webdavSecretSet(val);
          if (res === false) return false;
        }
      } else if (b === 'electron') {
        if (global.sakuraWebdavKeychain) await global.sakuraWebdavKeychain.set(val);
      } else if (global.sessionStorage) {
        if (val) global.sessionStorage.setItem(WEBDAV_KEY, val);
        else global.sessionStorage.removeItem(WEBDAV_KEY);
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  global.SakuraSecret = {
    backend,
    load,
    getKey,
    setKey,
    deleteKey,
    getWebdav,
    setWebdav,
    hasLoaded,
    hasSecure() { return backend() !== 'web'; }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.SakuraSecret;
})(typeof window !== 'undefined' ? window : globalThis);
