/* 樱花课程表 · 桌面壳（Electron）
   把同一个网页版装进桌面窗口，本地存储、提醒、导出都走系统能力 */
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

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

  // 外部链接一律丢给系统浏览器，别在应用内乱跳
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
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

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
