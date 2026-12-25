/* 樱花课程表 · 桌面壳（Electron）
   把同一个网页版装进桌面窗口，本地存储、提醒、导出都走系统能力 */
const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const nodeOcr = require('./assets/js/node-ocr');

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1180,
    height: 800,
    minWidth: 720,
    minHeight: 540,
    title: '樱花课程表',
    backgroundColor: '#FBE9F2',
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });

  win.loadFile(path.join(__dirname, 'index.html'));

  // 外部链接只允许 http/https 丢给系统浏览器，拦截其它协议与意外页面跳转
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(String(url || ''))) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (/^file:\/\//i.test(String(url || ''))) return;
    event.preventDefault();
    if (/^https?:\/\//i.test(String(url || ''))) shell.openExternal(url);
  });
}

/* 导出 / 备份：弹系统“另存为”对话框，把文本写成文件 */
ipcMain.handle('save-file', async (event, payload) => {
  const { filename, content } = payload || {};
  try {
    const ext = String(filename || '').split('.').pop() || 'txt';
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: '保存文件',
      defaultPath: filename || '导出.txt',
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }]
    });
    if (canceled || !filePath) return { ok: false };
    fs.writeFileSync(filePath, content, 'utf8');
    return { ok: true, path: filePath };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
});

/* AI 请求透传：主进程发 POST，绕开渲染进程的 CORS 限制（ai.js 通过 window.electronAi 调用） */
ipcMain.handle('ai-request', async (event, payload) => {
  const { url, headers, body, timeoutMs } = payload || {};
  if (!url) return { ok: false, error: '缺少请求地址' };
  const ms = Math.max(1000, Number(timeoutMs) || 120000);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: headers || {},
      body: body || '',
      signal: ctl.signal
    });
    const text = await res.text();
    return { ok: true, status: res.status, body: text };
  } catch (e) {
    return { ok: false, error: (e && e.message) || String(e) };
  } finally {
    clearTimeout(timer);
  }
});

/* 敏感信息保险箱（AI Key / WebDAV 应用密码）：用系统钥匙串（safeStorage）加密后落盘，不写进网页 localStorage */
const keyFile = slot => path.join(app.getPath('userData'), slot === 'webdav' ? 'sakura-webdav-key.bin' : 'sakura-key.bin');

function readKey(slot) {
  try {
    if (!safeStorage.isEncryptionAvailable()) return '';
    const p = keyFile(slot);
    if (!fs.existsSync(p)) return '';
    return safeStorage.decryptString(fs.readFileSync(p));
  } catch (e) {
    return '';
  }
}

function writeKey(slot, payload) {
  try {
    if (!safeStorage.isEncryptionAvailable()) return false;
    const value = String((payload && payload.value) || '');
    const p = keyFile(slot);
    if (!value) {
      if (fs.existsSync(p)) fs.unlinkSync(p);
      return true;
    }
    fs.writeFileSync(p, safeStorage.encryptString(value));
    return true;
  } catch (e) {
    return false;
  }
}

function deleteKey(slot) {
  try {
    const p = keyFile(slot);
    if (fs.existsSync(p)) fs.unlinkSync(p);
    return true;
  } catch (e) {
    return false;
  }
}

ipcMain.handle('sakura-keychain-get', () => readKey('ai'));
ipcMain.handle('sakura-keychain-set', (event, payload) => writeKey('ai', payload));
ipcMain.handle('sakura-keychain-delete', () => deleteKey('ai'));
ipcMain.handle('sakura-webdav-keychain-get', () => readKey('webdav'));
ipcMain.handle('sakura-webdav-keychain-set', (event, payload) => writeKey('webdav', payload));

/* 本机离线图片 OCR（Windows WinRT / macOS Vision / Linux Tesseract，零联网） */
ipcMain.handle('ocr-available', async () => {
  try { return !!(await nodeOcr.ocrAvailable()); } catch (e) { return false; }
});

ipcMain.handle('ocr-image', async (event, payload) => {
  return await nodeOcr.ocrImage(payload && payload.dataUrl);
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
