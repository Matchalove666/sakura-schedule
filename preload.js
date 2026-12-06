/* 预加载脚本：只暴露一个「保存文件」桥给网页用，其余一律走网页自带能力 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronSave', {
  saveFile: (filename, content) => ipcRenderer.invoke('save-file', { filename, content })
});
