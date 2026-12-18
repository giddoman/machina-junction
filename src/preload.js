'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('mj', {
  call: (channel, ...args) => ipcRenderer.invoke('mj:' + channel, ...args),
  onProgress: (cb) => ipcRenderer.on('progress', (_e, p) => cb(p)),
  pathFor: (file) => webUtils.getPathForFile(file),
});
