// Main-process side of translations: picks the language, loads its dictionary, translates native
// menus, dialogs and notifications, and serves /i18n.js to Open Page's own pages.
const fs = require('fs');
const path = require('path');
const { app, Menu, dialog, Notification } = require('electron');
const core = require('./i18n.js');

let getSetting = () => 'auto';
let cache = { lang: null, dict: {}, t: core.make({}) };
const COLLECT = process.env.OPENPAGE_I18N_COLLECT === '1';
const missed = new Set();

function systemLang() {
  const list = [...(app.getPreferredSystemLanguages ? app.getPreferredSystemLanguages() : []), app.getLocale ? app.getLocale() : ''];
  for (const l of list) { const c = String(l || '').toLowerCase().split(/[-_]/)[0]; if (core.LANGS[c]) return c; }
  return 'en';
}
function lang() {
  const v = getSetting('language') || 'auto';
  return v !== 'auto' && core.LANGS[v] ? v : systemLang();
}
function dict() {
  const l = lang();
  if (cache.lang !== l) {
    let d = {};
    if (l !== 'en') { try { d = JSON.parse(fs.readFileSync(path.join(__dirname, 'locales', l + '.json'), 'utf8')); } catch {} }
    cache = { lang: l, dict: d, t: core.make(d) };
  }
  return cache;
}
const t = (s) => { const r = dict().t(s); if (COLLECT && r === s && typeof s === 'string' && /[A-Za-z]{2}/.test(s)) missed.add(core.norm(s)); return r; };

// Labels Electron fills in itself for menu roles.
const ROLE_LABELS = {
  undo: 'Undo', redo: 'Redo', cut: 'Cut', copy: 'Copy', paste: 'Paste', pasteAndMatchStyle: 'Paste and Match Style',
  delete: 'Delete', selectAll: 'Select All', reload: 'Reload', forceReload: 'Force Reload', toggleDevTools: 'Toggle Developer Tools',
  resetZoom: 'Actual Size', zoomIn: 'Zoom In', zoomOut: 'Zoom Out', togglefullscreen: 'Toggle Full Screen', minimize: 'Minimize',
  close: 'Close Window', quit: 'Quit Open Page', zoom: 'Zoom', front: 'Bring All to Front', hide: 'Hide Open Page',
  hideOthers: 'Hide Others', unhide: 'Show All', about: 'About Open Page', services: 'Services', editMenu: 'Edit',
  windowMenu: 'Window', viewMenu: 'View', fileMenu: 'File', help: 'Help', window: 'Window', appMenu: 'Open Page',
  startSpeaking: 'Start Speaking', stopSpeaking: 'Stop Speaking', toggleTabBar: 'Show Tab Bar', selectNextTab: 'Show Next Tab',
  selectPreviousTab: 'Show Previous Tab', mergeAllWindows: 'Merge All Windows', moveTabToNewWindow: 'Move Tab to New Window',
  showSubstitutions: 'Show Substitutions', toggleSmartQuotes: 'Smart Quotes', toggleSmartDashes: 'Smart Dashes', toggleTextReplacement: 'Text Replacement'
};
const ROLE_SUBMENUS = {
  editMenu: ['undo', 'redo', null, 'cut', 'copy', 'paste', 'pasteAndMatchStyle', 'delete', 'selectAll'],
  windowMenu: process.platform === 'darwin' ? ['minimize', 'zoom', null, 'front'] : ['minimize', 'zoom', 'close']
};
function trTemplate(items, top) {
  if (!Array.isArray(items)) return items;
  return items.map((it) => {
    if (!it || typeof it !== 'object' || it instanceof Menu) return it;
    const o = { ...it };
    if (o.label) o.label = t(o.label);
    else if (o.role && ROLE_LABELS[o.role] && cache.lang !== 'en' && !(o.role === 'appMenu' && process.platform === 'darwin')) {
      o.label = t(ROLE_LABELS[o.role]);
      if (ROLE_SUBMENUS[o.role] && !o.submenu) o.submenu = ROLE_SUBMENUS[o.role].map(r => (r ? { role: r } : { type: 'separator' }));
    }
    if (o.sublabel) o.sublabel = t(o.sublabel);
    if (o.toolTip) o.toolTip = t(o.toolTip);
    if (Array.isArray(o.submenu)) o.submenu = trTemplate(o.submenu);
    return o;
  });
}
function trOpts(o) {
  if (!o || typeof o !== 'object') return o;
  const r = { ...o };
  for (const k of ['title', 'message', 'detail', 'checkboxLabel', 'buttonLabel', 'nameFieldLabel', 'body', 'subtitle']) if (typeof r[k] === 'string') r[k] = t(r[k]);
  if (Array.isArray(r.buttons)) r.buttons = r.buttons.map(t);
  if (Array.isArray(r.filters)) r.filters = r.filters.map(f => ({ ...f, name: t(f.name) }));
  return r;
}

let installed = false;
function install(settingGetter) {
  getSetting = settingGetter;
  if (installed) return; installed = true;
  const build = Menu.buildFromTemplate.bind(Menu);
  Menu.buildFromTemplate = (tpl) => { dict(); return build(trTemplate(tpl, true)); };
  for (const fn of ['showMessageBox', 'showMessageBoxSync', 'showSaveDialog', 'showSaveDialogSync', 'showOpenDialog', 'showOpenDialogSync']) {
    const orig = dialog[fn].bind(dialog);
    dialog[fn] = (a, b) => (b === undefined ? orig(trOpts(a)) : orig(a, trOpts(b)));
  }
  const showErr = dialog.showErrorBox.bind(dialog);
  dialog.showErrorBox = (a, b) => showErr(t(a), t(b));
  // new Notification({...}) is translated by wrapping the class.
}
const notification = (o) => new Notification(trOpts(o));

// The script every openpage:// page loads in its <head>.
const ENGINE = fs.readFileSync(path.join(__dirname, 'i18n.js'), 'utf8');
function script(host) {
  const c = dict();
  const info = core.LANGS[c.lang] || {};
  return ENGINE + `\nOPI18N.boot(${JSON.stringify(c.dict)}, ${JSON.stringify({ lang: c.lang, rtl: !!info.rtl, whole: host !== 'ui', collect: COLLECT })});\n`;
}
// Translate a sentence with blanks, then fill them: f('{site} wants to {what}', { site, what }).
const f = (key, vars = {}) => t(key).replace(/\{(\w+)\}/g, (a, k) => (k in vars ? String(vars[k]) : a));
const reset = () => { cache.lang = null; dict(); };
const acceptLanguages = () => { const l = lang(); return l === 'en' ? 'en-US,en' : `${l},en-US;q=0.8,en;q=0.6`; };

module.exports = { t, f, lang, install, script, reset, LANGS: core.LANGS, missed, notification, acceptLanguages, systemLang };
