// Tiny JSON store for bookmarks, history and settings (saved in the app's user-data folder).
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const FILE = () => path.join(app.getPath('userData'), 'openpage-data.json');
const DEFAULTS = {
  bookmarks: [
    { title: 'DuckDuckGo', url: 'https://duckduckgo.com/' },
    { title: 'Wikipedia', url: 'https://www.wikipedia.org/' }
  ],
  history: [],
  session: [],
  sessionTabs: [],            // [{ url, title, spaceId, pinned }] — pinned tabs always come back; the rest with "Continue where you left off"
  profiles: [{ id: 'default', name: 'Personal' }],
  spaces: [{ id: 'space-1', name: 'Personal', color: 'amber', profile: 'default' }],
  folders: [],                // [{ id, name, spaceId, pinned, collapsed }] — Arc-style tab folders in the side tab list
  permissions: {},            // { "https://site": { camera: "allow", geolocation: "block", ... } }
  settings: {
    // appearance
    theme: 'dark',            // dark | light | glass | system
    skin: 'none',             // none | a skin id from SKINS in main.js (gradient look; overrides theme while on)
    readerFontSize: 20,       // reader mode text size (px) and font (serif | sans)
    readerFont: 'serif',
    glassStyle: 'clear',      // clear | frosted | tinted   (Liquid Glass only)
    accent: 'amber',          // a palette name (amber, blue, …) or any #rrggbb
    adblockLevel: 'standard', // standard (ads + trackers) | strict (also cookie banners & annoyances)
    adblockAllow: [],         // sites where ads are allowed (hostnames)
    browserColor: 'none',     // color blended into the whole browser frame: none | palette name | #rrggbb
    browserTint: 'medium',    // soft | medium | strong | bold
    sidebarTint: 'normal',    // how much of the block color tints the side tab list: off | soft | normal | strong
    showBookmarks: true,
    tabLayout: 'top',              // top | left | right
    verticalTabsWidth: 240,        // 200 | 240 | 300
    verticalTabsCollapsed: false,
    widgets: [],                   // side bar widgets (left/right tabs): clock | weather | calendar | notes
    widgetsPlace: 'below',         // below | above (in the tab side bar) | side (own bar on the other side)
    clockStyle: 'digital',         // digital | analog | minimal | flip | lcd
    weatherStyle: 'card',          // card | big | compact | forecast
    calendarStyle: 'month',        // month | day | week
    notesStyle: 'plain',           // plain | sticky | lined | checklist
    weatherPlace: null,            // { name, lat, lon } picked in Settings
    tempUnit: 'auto',              // auto | c | f
    widgetNote: '',
    // AI assistant (your own API key; the key itself is kept encrypted outside settings)
    aiProvider: 'none',            // none | openai | anthropic | gemini | custom (OpenAI-compatible: Ollama, LM Studio, OpenRouter…)
    aiModel: '',
    aiBaseUrl: '',                 // custom only, e.g. http://localhost:11434/v1
    // developer
    devApi: false,                 // remote debugging (Chrome DevTools Protocol) on 127.0.0.1, after a restart
    // search & start
    search: 'duckduckgo',
    homepage: '',             // empty = Open Page start page
    newTabPage: 'start',
    hideGoogleSidebar: true,  // hide the narrow sidebar on google.com's homepage      // start | blank | home   (what + / Cmd+T open)
    startup: 'newtab',        // newtab | restore
    // privacy
    adblock: true,
    blocks: true,
    language: 'auto',
    blockThirdPartyCookies: false,
    gpc: true,
    // downloads & pages
    downloadDir: '',          // empty = system Downloads folder
    askDownload: false,
    defaultZoom: 100,
    // added in 1.3
    httpsOnly: true,
    spellcheck: true,
    restoreClosedTabs: true,
    // added in 1.5
    safeBrowsing: true,
    downloadProtection: true,
    preload: true,
    autoUpdate: false,         // false = tell me about updates and let me choose; true = download in the background
    memorySaver: 30,           // minutes before an unused background tab sleeps (0 = never)
    secureDns: 'automatic'     // off | automatic | cloudflare | google | quad9
  }
};

let data = null;
let timer = null;

function load() {
  if (data) return data;
  try {
    data = { ...structuredClone(DEFAULTS), ...JSON.parse(fs.readFileSync(FILE(), 'utf8')) };
    data.settings = { ...DEFAULTS.settings, ...(data.settings || {}) };
    data.permissions = data.permissions || {};
    if (!Array.isArray(data.profiles) || !data.profiles.length) data.profiles = structuredClone(DEFAULTS.profiles);
    if (!data.profiles.some(p => p.id === 'default')) data.profiles.unshift({ id: 'default', name: 'Personal' });
    if (!Array.isArray(data.spaces) || !data.spaces.length) data.spaces = structuredClone(DEFAULTS.spaces);
    data.spaces.forEach(sp => { if (!data.profiles.some(p => p.id === sp.profile)) sp.profile = 'default'; });
    data.spaces.forEach(sp => { const m = /^Space (\d+)$/.exec(sp.name || ''); if (m) sp.name = 'Block ' + m[1]; });   // spaces are now called blocks
    if (!Array.isArray(data.sessionTabs)) data.sessionTabs = [];
    if (!Array.isArray(data.folders)) data.folders = [];
    data.folders = data.folders.filter(f => f && f.id && data.spaces.some(sp => sp.id === f.spaceId));
  } catch {
    data = structuredClone(DEFAULTS);
  }
  return data;
}

function save() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try { fs.writeFileSync(FILE(), JSON.stringify(data, null, 2)); } catch (e) { console.error(e); }
  }, 300);
}

const HISTORY_MAX = 5000;
module.exports = {
  get: () => load(),
  setting(key, value) {
    load();
    if (value === undefined) return data.settings[key];
    data.settings[key] = value; save();
  },
  isBookmarked: (url) => load().bookmarks.some(b => b.url === url),
  toggleBookmark(url, title) {
    load();
    const i = data.bookmarks.findIndex(b => b.url === url);
    if (i >= 0) data.bookmarks.splice(i, 1);
    else data.bookmarks.push({ url, title: title || url });
    save();
  },
  removeBookmark(url) {
    load(); data.bookmarks = data.bookmarks.filter(b => b.url !== url); save();
  },
  addBookmark(url, title) {
    load();
    const b = data.bookmarks.find(x => x.url === url);
    if (b) b.title = title || b.title; else data.bookmarks.push({ url, title: title || url });
    save();
  },
  updateBookmark(oldUrl, url, title) {
    load();
    const b = data.bookmarks.find(x => x.url === oldUrl);
    if (!b) return;
    if (url !== oldUrl) data.bookmarks = data.bookmarks.filter(x => x === b || x.url !== url);
    b.url = url; b.title = title || url; save();
  },
  moveBookmark(url, delta) {
    load();
    const i = data.bookmarks.findIndex(x => x.url === url), j = i + delta;
    if (i < 0 || j < 0 || j >= data.bookmarks.length) return;
    const [b] = data.bookmarks.splice(i, 1); data.bookmarks.splice(j, 0, b); save();
  },
  removeHistory(entries) {        // [{url, time}]
    load();
    const kill = new Set(entries.map(e => e.url + '|' + e.time));
    data.history = data.history.filter(h => !kill.has(h.url + '|' + h.time)); save();
  },
  addHistory(url, title) {
    load();
    const last = data.history[0];
    if (last && last.url === url) { last.time = Date.now(); if (title) last.title = title; }
    else data.history.unshift({ url, title: title || url, time: Date.now() });
    if (data.history.length > HISTORY_MAX) data.history.length = HISTORY_MAX;
    save();
  },
  // Imported from another browser: skip what's already here. Bookmarks-bar items go first, in their order.
  importBookmarks(list) {
    load();
    const have = new Set(data.bookmarks.map(b => b.url));
    let n = 0;
    for (const b of [...list.filter(x => x.bar), ...list.filter(x => !x.bar)]) {
      if (!b.url || have.has(b.url)) continue;
      have.add(b.url); data.bookmarks.push({ url: b.url, title: b.title || b.url }); n++;
    }
    if (n) save();
    return n;
  },
  importHistory(list) {
    load();
    const have = new Set(data.history.map(h => h.url + '|' + h.time));
    const seen = new Set(data.history.map(h => h.url));
    let n = 0;
    for (const h of list) {
      if (!h.url || !h.time || have.has(h.url + '|' + h.time) || seen.has(h.url)) continue;
      data.history.push({ url: h.url, title: h.title || h.url, time: h.time }); seen.add(h.url); n++;
    }
    data.history.sort((a, b) => b.time - a.time);
    if (data.history.length > HISTORY_MAX) data.history.length = HISTORY_MAX;
    if (n) save();
    return n;
  },
  updateHistoryTitle(url, title) {
    load();
    const e = data.history.find(h => h.url === url);
    if (e) { e.title = title; save(); }
  },
  clearHistory() { load(); data.history = []; save(); },
  clearPermissions() { load(); data.permissions = {}; save(); },
  // Reset: settings back to defaults; full also empties history, session and bookmarks (back to the starter set).
  reset(full) {
    load();
    data.settings = structuredClone(DEFAULTS.settings);
    data.permissions = {};
    if (full) { data.history = []; data.session = []; data.sessionTabs = []; data.bookmarks = structuredClone(DEFAULTS.bookmarks); }
    save(); this.flush();
  },
  getPermission(origin, key) { load(); return (data.permissions[origin] || {})[key]; },
  setPermission(origin, key, value) {
    load();
    data.permissions[origin] = { ...(data.permissions[origin] || {}), [key]: value };
    save();
  },
  removePermission(origin, key) {
    load();
    if (!data.permissions[origin]) return;
    if (key) delete data.permissions[origin][key]; else delete data.permissions[origin];
    if (data.permissions[origin] && !Object.keys(data.permissions[origin]).length) delete data.permissions[origin];
    save();
  },
  setSessionTabs(list) {
    load();
    if (JSON.stringify(data.sessionTabs) === JSON.stringify(list)) return;
    data.sessionTabs = list; save();
  },
  setSpaces(list) { load(); data.spaces = list; save(); },
  setFolders(list) { load(); data.folders = list; save(); },
  setProfiles(list) { load(); data.profiles = list; save(); },
  setSession(urls) {
    load();
    if (JSON.stringify(data.session) === JSON.stringify(urls)) return;
    data.session = urls; save();
  },
  flush() { if (data) { clearTimeout(timer); try { fs.writeFileSync(FILE(), JSON.stringify(data, null, 2)); } catch {} } }
};
