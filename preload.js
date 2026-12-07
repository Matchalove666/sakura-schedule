/* 预加载脚本：只暴露「保存文件」与「密钥保险箱」两个桥给网页用，其余一律走网页自带能力 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronSave', {
  saveFile: (filename, content) => ipcRenderer.invoke('save-file', { filename, content })
});

/* AI Key 走系统钥匙串（safeStorage：Windows DPAPI / macOS Keychain / Linux 密钥环） */
contextBridge.exposeInMainWorld('sakuraKeychain', {
  get: () => ipcRenderer.invoke('sakura-keychain-get'),
  set: (value) => ipcRenderer.invoke('sakura-keychain-set', { value }),
  delete: () => ipcRenderer.invoke('sakura-keychain-delete')
});
