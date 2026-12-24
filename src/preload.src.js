// Source for the browser UI preload. Bundled into src/preload.js by `npm run build:preload`
// (the UI runs sandboxed, so the extensions toolbar code has to be bundled in).
const { contextBridge, ipcRenderer } = require('electron');
const { injectBrowserAction } = require('electron-chrome-extensions/browser-action');

// Extension buttons (<browser-action-list>) — normal windows only; private windows run without extensions.
if (new URLSearchParams(location.search).get('private') !== '1') injectBrowserAction();

contextBridge.exposeInMainWorld('openPage', {
  platform: process.platform,
  send: (action, arg) => ipcRenderer.send('ui', action, arg),
  showMenu: (pos) => ipcRenderer.send('showMenu', pos),
  key: (input) => ipcRenderer.send('key', input),
  getData: () => ipcRenderer.invoke('getData'),
  getSettings: () => ipcRenderer.invoke('getSettings'),
  setSetting: (key, value) => ipcRenderer.invoke('setSetting', key, value),
  chooseDownloadDir: () => ipcRenderer.invoke('chooseDownloadDir'),
  clearData: (what) => ipcRenderer.invoke('clearData', what),
  resetBrowser: (full) => ipcRenderer.invoke('resetBrowser', full),
  suggest: (q, rect) => ipcRenderer.invoke('suggest', q, rect),
  removePermission: (origin, key) => ipcRenderer.invoke('removePermission', origin, key),
  makeDefaultBrowser: () => ipcRenderer.invoke('makeDefaultBrowser'),
  checkUpdates: () => ipcRenderer.invoke('checkUpdates'),
  installUpdate: () => ipcRenderer.invoke('installUpdate'),
  getUpdate: () => ipcRenderer.invoke('getUpdate'),
  getExtensions: () => ipcRenderer.invoke('getExtensions'),
  refreshFilters: () => ipcRenderer.invoke('refreshFilters'),
  removeExtension: (id) => ipcRenderer.invoke('removeExtension', id),
  reportInfo: () => ipcRenderer.invoke('reportInfo'),
  importFrom: (id, kinds) => ipcRenderer.invoke('importFrom', id, kinds),
  importFile: () => ipcRenderer.invoke('importFile'),
  sendReport: (r) => ipcRenderer.invoke('sendReport', r),
  getWeather: () => ipcRenderer.invoke('getWeather'),
  setWeatherCity: (name) => ipcRenderer.invoke('setWeatherCity', name),
  saveNote: (text) => ipcRenderer.send('saveNote', text),
  aiAsk: (req) => ipcRenderer.invoke('aiAsk', req),
  aiModels: () => ipcRenderer.invoke('aiModels'),
  aiSetKey: (key) => ipcRenderer.invoke('aiSetKey', key),
  on: (channel, cb) => {
    if (!['tabs', 'downloads', 'focus', 'settings', 'update', 'extensions', 'panelWidth', 'pageTab', 'extAction', 'split', 'toast', 'aiRun'].includes(channel)) return;
    ipcRenderer.on(channel, (_, payload) => cb(payload));
  }
});
