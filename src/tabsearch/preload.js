const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('tabsearch', {
  onOpen: (cb) => ipcRenderer.on('ts-open', (_, d) => cb(d)),
  pick: (winId, tabId) => ipcRenderer.send('ts-pick', winId, tabId),
  close: (winId, tabId) => ipcRenderer.send('ts-close-tab', winId, tabId),
  dismiss: () => ipcRenderer.send('ts-dismiss')
});
