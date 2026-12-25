/* 预加载脚本：只暴露「保存文件」「密钥保险箱」「AI 请求透传」三个桥给网页用，其余一律走网页自带能力 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronSave', {
  saveFile: (filename, content) => ipcRenderer.invoke('save-file', { filename, content })
});

/* AI 请求走主进程发 POST，绕开渲染进程 CORS（桌面端 fetch 无障碍） */
contextBridge.exposeInMainWorld('electronAi', {
  request: (payload) => ipcRenderer.invoke('ai-request', payload)
});

/* AI Key 与 WebDAV 应用密码走系统钥匙串（safeStorage：Windows DPAPI / macOS Keychain / Linux 密钥环） */
contextBridge.exposeInMainWorld('sakuraKeychain', {
  get: () => ipcRenderer.invoke('sakura-keychain-get'),
  set: (value) => ipcRenderer.invoke('sakura-keychain-set', { value }),
  delete: () => ipcRenderer.invoke('sakura-keychain-delete')
});
contextBridge.exposeInMainWorld('sakuraWebdavKeychain', {
  get: () => ipcRenderer.invoke('sakura-webdav-keychain-get'),
  set: (value) => ipcRenderer.invoke('sakura-webdav-keychain-set', { value })
});

/* 本机离线图片文字识别（不联网、不需要 API Key） */
contextBridge.exposeInMainWorld('electronOcr', {
  available: () => ipcRenderer.invoke('ocr-available'),
  recognize: (dataUrl) => ipcRenderer.invoke('ocr-image', { dataUrl })
});
