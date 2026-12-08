const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('suggest', {
  on: (cb) => ipcRenderer.on('suggest-items', (_, payload) => cb(payload)),
  pick: (i) => ipcRenderer.send('suggest-pick', i)
});
