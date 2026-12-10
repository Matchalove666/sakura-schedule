/* ============================================================================
 * sync-crypto.js — 账号同步的密钥派生与加解密（纯函数，无网络、无存储）
 *
 * 密码 → PBKDF2-SHA256(10 万次) → 64 字节
 *   前 32 字节 authKey：只把 sha256(authKey) 发给服务端做比对
 *   后 32 字节 encKey ：AES-GCM 加密课表，永不上传
 *
 * 恢复码 → sha256 → 32 字节 recoveryKey，用来加密（包裹）encKey。
 * 所以忘记密码时，用恢复码解出 encKey，就能把课表救回来。
 * ==========================================================================*/
(function (global) {
  'use strict';

  const ITERATIONS = 100000;
  const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';   // Crockford：去掉 I L O U
  const textEnc = new TextEncoder();
  const textDec = new TextDecoder();

  function subtle() {
    const c = global.crypto || (typeof crypto !== 'undefined' ? crypto : null);
    if (!c || !c.subtle) throw new Error('当前环境不支持 WebCrypto');
    return c.subtle;
  }

  /* ------------------------------ 编码 ------------------------------ */

  function bytesToB64(bytes) {
    let s = '';
    const arr = new Uint8Array(bytes);
    for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
    return btoa(s);
  }

  function b64ToBytes(b64) {
    const bin = atob(String(b64 || ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function bytesToHex(bytes) {
    const arr = new Uint8Array(bytes);
    let s = '';
    for (let i = 0; i < arr.length; i++) s += arr[i].toString(16).padStart(2, '0');
    return s;
  }

  function randomBytes(n) {
    const c = global.crypto || (typeof crypto !== 'undefined' ? crypto : null);
    if (!c || !c.getRandomValues) throw new Error('当前环境不支持安全随机数');
    return c.getRandomValues(new Uint8Array(n));
  }

  function randomSalt() {
    return bytesToB64(randomBytes(16)).replace(/=+$/, '');
  }

  /* ---------------------------- 恢复码 ---------------------------- */

  /** 20 个 Crockford 字符 = 100 bit，分 5 组便于抄写 */
  function randomRecovery() {
    const raw = randomBytes(20);
    let s = '';
    for (let i = 0; i < raw.length; i++) s += B32[raw[i] & 31];
    return s.replace(/(.{4})(?=.)/g, '$1-');
  }

  /** 输入容错：忽略空白与横线，统一大写，按 Crockford 规则纠正易混字符 */
  function normalizeRecovery(code) {
    return String(code || '')
      .toUpperCase()
      .replace(/[\s-]/g, '')
      .replace(/O/g, '0')
      .replace(/[IL]/g, '1')
      .replace(/U/g, 'V');
  }

  async function recoveryKey(code) {
    const norm = normalizeRecovery(code);
    if (norm.length < 16) throw new Error('恢复码长度不对');
    return new Uint8Array(await subtle().digest('SHA-256', textEnc.encode('sakura-recovery|' + norm)));
  }

  async function recoveryVerifier(code) {
    const key = await recoveryKey(code);
    return bytesToHex(await subtle().digest('SHA-256', key));
  }

  /* ---------------------------- 密码派生 ---------------------------- */

  async function deriveKeys(password, salt, iterations) {
    const rounds = Math.max(10000, Number(iterations) || ITERATIONS);
    const base = await subtle().importKey('raw', textEnc.encode(String(password)), 'PBKDF2', false, ['deriveBits']);
    const bits = await subtle().deriveBits(
      { name: 'PBKDF2', salt: textEnc.encode(String(salt)), iterations: rounds, hash: 'SHA-256' },
      base,
      512
    );
    const bytes = new Uint8Array(bits);
    return { authKey: bytes.slice(0, 32), encKey: bytes.slice(32, 64) };
  }

  async function verifierOf(authKey) {
    return bytesToHex(await subtle().digest('SHA-256', new Uint8Array(authKey)));
  }

  /* ---------------------------- 加解密 ---------------------------- */

  async function aesKey(raw) {
    return subtle().importKey('raw', new Uint8Array(raw), 'AES-GCM', false, ['encrypt', 'decrypt']);
  }

  /** 输出 base64(iv[12] || ciphertext) */
  async function encrypt(rawKey, plaintext, aad) {
    const iv = randomBytes(12);
    const key = await aesKey(rawKey);
    const params = { name: 'AES-GCM', iv: iv };
    if (aad) params.additionalData = textEnc.encode(String(aad));
    const cipher = await subtle().encrypt(params, key, textEnc.encode(String(plaintext)));
    const out = new Uint8Array(iv.length + cipher.byteLength);
    out.set(iv, 0);
    out.set(new Uint8Array(cipher), iv.length);
    return bytesToB64(out);
  }

  async function decrypt(rawKey, payload, aad) {
    const all = b64ToBytes(payload);
    if (all.length < 13) throw new Error('密文太短');
    const iv = all.slice(0, 12);
    const data = all.slice(12);
    const key = await aesKey(rawKey);
    const params = { name: 'AES-GCM', iv: iv };
    if (aad) params.additionalData = textEnc.encode(String(aad));
    const plain = await subtle().decrypt(params, key, data);
    return textDec.decode(plain);
  }

  /* ------------------------- 恢复码包裹 encKey ------------------------- */

  function wrapKey(recoveryRaw, encKey, name) {
    return encrypt(recoveryRaw, bytesToB64(encKey), 'wrap|' + String(name || ''));
  }

  async function unwrapKey(recoveryRaw, payload, name) {
    const b64 = await decrypt(recoveryRaw, payload, 'wrap|' + String(name || ''));
    const bytes = b64ToBytes(b64);
    if (bytes.length !== 32) throw new Error('密钥长度不对');
    return bytes;
  }

  const API = {
    ITERATIONS,
    bytesToB64, b64ToBytes, bytesToHex, randomBytes, randomSalt,
    randomRecovery, normalizeRecovery, recoveryKey, recoveryVerifier,
    deriveKeys, verifierOf,
    encrypt, decrypt, wrapKey, unwrapKey
  };

  global.SakuraSyncCrypto = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
