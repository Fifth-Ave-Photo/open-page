const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('drawer', {
  onOpen: (cb) => ipcRenderer.on('drawer-open', (_, d) => cb(d)),
  onZoom: (cb) => ipcRenderer.on('drawer-zoom', (_, z) => cb(z)),
  onClose: (cb) => ipcRenderer.on('drawer-close', () => cb()),
  act: (action, arg) => ipcRenderer.send('drawer-act', action, arg),
  closed: () => ipcRenderer.send('drawer-closed'),
  dismiss: () => ipcRenderer.send('drawer-dismiss')
});
