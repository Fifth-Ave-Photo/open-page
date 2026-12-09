// Bring bookmarks and history over from other browsers: Chrome, Edge, Brave, Vivaldi, Opera, Arc, Chromium
// and Firefox (every profile), plus any browser's exported bookmarks .html file (Safari: File → Export Bookmarks).
// Files are copied to a temporary folder first, so it works even while the other browser is open.
const fs = require('fs');
const os = require('os');
const path = require('path');

const HOME = os.homedir();
const P = process.platform;
const LOCAL = process.env.LOCALAPPDATA || path.join(HOME, 'AppData', 'Local');
const ROAMING = process.env.APPDATA || path.join(HOME, 'AppData', 'Roaming');
const MACSUP = path.join(HOME, 'Library', 'Application Support');

// Where each Chromium-based browser keeps its "User Data" folder (the folder with Default, Profile 1…).
const CHROMIUM = [
  ['chrome', 'Google Chrome', { darwin: [MACSUP, 'Google/Chrome'], win32: [LOCAL, 'Google/Chrome/User Data'], linux: [HOME, '.config/google-chrome'] }],
  ['edge', 'Microsoft Edge', { darwin: [MACSUP, 'Microsoft Edge'], win32: [LOCAL, 'Microsoft/Edge/User Data'], linux: [HOME, '.config/microsoft-edge'] }],
  ['brave', 'Brave', { darwin: [MACSUP, 'BraveSoftware/Brave-Browser'], win32: [LOCAL, 'BraveSoftware/Brave-Browser/User Data'], linux: [HOME, '.config/BraveSoftware/Brave-Browser'] }],
  ['vivaldi', 'Vivaldi', { darwin: [MACSUP, 'Vivaldi'], win32: [LOCAL, 'Vivaldi/User Data'], linux: [HOME, '.config/vivaldi'] }],
  ['arc', 'Arc', { darwin: [MACSUP, 'Arc/User Data'], win32: [LOCAL, 'Packages/TheBrowserCompany.Arc_ttt1ap7aakyb4/LocalCache/Local/Arc/User Data'] }],
  ['opera', 'Opera', { darwin: [MACSUP, 'com.operasoftware.Opera'], win32: [ROAMING, 'Opera Software/Opera Stable'], linux: [HOME, '.config/opera'] }],
  ['chromium', 'Chromium', { darwin: [MACSUP, 'Chromium'], win32: [LOCAL, 'Chromium/User Data'], linux: [HOME, '.config/chromium'] }]
];
const FIREFOX = { darwin: [[MACSUP, 'Firefox/Profiles']], win32: [[ROAMING, 'Mozilla/Firefox/Profiles']],
  linux: [[HOME, '.mozilla/firefox'], [HOME, 'snap/firefox/common/.mozilla/firefox'], [HOME, '.var/app/org.mozilla.firefox/.mozilla/firefox']] };

const exists = (p) => { try { fs.accessSync(p, fs.constants.R_OK); return true; } catch { return false; } };
const isWeb = (u) => /^https?:\/\//i.test(u || '');

/** Browsers and profiles found on this computer: [{ id, browser, profile, kinds: ['bookmarks','history'] }]. */
function sources() {
  const out = [];
  for (const [key, name, where] of CHROMIUM) {
    const w = where[P]; if (!w) continue;
    const root = path.join(...w);
    if (!exists(root)) continue;
    let names = {};
    try { names = JSON.parse(fs.readFileSync(path.join(root, 'Local State'), 'utf8')).profile.info_cache || {}; } catch {}
    const dirs = new Set(['.', 'Default', ...Object.keys(names)]);
    try { for (const d of fs.readdirSync(root)) if (/^Profile \d+$/.test(d)) dirs.add(d); } catch {}
    for (const d of dirs) {
      const dir = path.join(root, d);
      const kinds = ['Bookmarks', 'History'].filter(f => exists(path.join(dir, f))).map(f => f.toLowerCase());
      if (!kinds.length) continue;
      const label = names[d] && names[d].name ? names[d].name : d === '.' || d === 'Default' ? '' : d;
      out.push({ id: `${key}|${dir}`, browser: name, profile: label, kinds });
    }
  }
  for (const w of FIREFOX[P] || []) {
    const root = path.join(...w);
    let dirs = [];
    try { dirs = fs.readdirSync(root).map(d => path.join(root, d)).filter(d => exists(path.join(d, 'places.sqlite'))); } catch {}
    for (const dir of dirs) {
      const label = path.basename(dir).replace(/^[a-z0-9]+\./i, '');
      out.push({ id: `firefox|${dir}`, browser: 'Firefox', profile: /^default(-release)?$/i.test(label) ? '' : label, kinds: ['bookmarks', 'history'] });
    }
  }
  // Safari keeps its files behind macOS privacy protection, so it is imported from an exported file instead.
  if (P === 'darwin' && exists(path.join(HOME, 'Library', 'Safari'))) out.push({ id: 'safari|', browser: 'Safari', profile: '', kinds: [], needsFile: true });
  return out;
}

// Open a copy of an SQLite file (with its journal) read-only.
function openCopy(file) {
  const { DatabaseSync } = require('node:sqlite');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'op-import-'));
  const dst = path.join(tmp, path.basename(file));
  fs.copyFileSync(file, dst);
  for (const ext of ['-wal', '-shm', '-journal']) if (exists(file + ext)) try { fs.copyFileSync(file + ext, dst + ext); } catch {}
  const db = new DatabaseSync(dst, { readOnly: false });
  return { db, done: () => { try { db.close(); } catch {} try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} } };
}

const CHROME_EPOCH = 11644473600000000;   // microseconds between 1601 and 1970
function readChromium(dir, kinds) {
  const res = { bookmarks: [], history: [] };
  if (kinds.includes('bookmarks') && exists(path.join(dir, 'Bookmarks'))) {
    try {
      const roots = JSON.parse(fs.readFileSync(path.join(dir, 'Bookmarks'), 'utf8')).roots || {};
      const walk = (n, bar) => {
        if (!n) return;
        if (n.type === 'url' && isWeb(n.url)) res.bookmarks.push({ url: n.url, title: n.name || n.url, bar });
        for (const c of n.children || []) walk(c, bar);
      };
      walk(roots.bookmark_bar, true); walk(roots.other, false); walk(roots.synced, false);
    } catch {}
  }
  if (kinds.includes('history') && exists(path.join(dir, 'History'))) {
    const c = openCopy(path.join(dir, 'History'));
    try {
      for (const r of c.db.prepare('SELECT url, title, CAST(last_visit_time AS TEXT) AS t FROM urls WHERE hidden = 0 ORDER BY last_visit_time DESC LIMIT 5000').all()) {
        if (isWeb(r.url)) res.history.push({ url: r.url, title: r.title || r.url, time: Math.round((Number(r.t) - CHROME_EPOCH) / 1000) });
      }
    } finally { c.done(); }
  }
  return res;
}

function readFirefox(dir, kinds) {
  const res = { bookmarks: [], history: [] };
  const c = openCopy(path.join(dir, 'places.sqlite'));
  try {
    if (kinds.includes('bookmarks')) {
      const toolbar = (c.db.prepare("SELECT id FROM moz_bookmarks WHERE guid = 'toolbar_____'").get() || {}).id;
      const inToolbar = new Set();
      if (toolbar) {
        const kids = c.db.prepare('SELECT id, type FROM moz_bookmarks WHERE parent = ?');
        const stack = [toolbar];
        while (stack.length) { const p = stack.pop(); for (const k of kids.all(p)) { if (k.type === 2) stack.push(k.id); else inToolbar.add(k.id); } }
      }
      for (const r of c.db.prepare('SELECT b.id, b.title, p.url FROM moz_bookmarks b JOIN moz_places p ON p.id = b.fk WHERE b.type = 1 ORDER BY b.parent, b.position').all()) {
        if (isWeb(r.url)) res.bookmarks.push({ url: r.url, title: r.title || r.url, bar: inToolbar.has(r.id) });
      }
    }
    if (kinds.includes('history')) {
      for (const r of c.db.prepare('SELECT url, title, CAST(last_visit_date AS TEXT) AS t FROM moz_places WHERE last_visit_date IS NOT NULL AND hidden = 0 ORDER BY last_visit_date DESC LIMIT 5000').all()) {
        if (isWeb(r.url)) res.history.push({ url: r.url, title: r.title || r.url, time: Math.round(Number(r.t) / 1000) });
      }
    }
  } finally { c.done(); }
  return res;
}

const decode = (s) => s.replace(/&(amp|lt|gt|quot|#39|#x27);/g, (m, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'" }[e]));
/** Bookmarks from an exported bookmarks .html file (the format every browser exports). */
function readHtmlFile(file) {
  const html = fs.readFileSync(file, 'utf8');
  const bookmarks = [];
  let depth = 0, barDepth = -1;
  const re = /<(\/?)DL\b|<H3\b([^>]*)>|<A\b([^>]*)>([\s\S]*?)<\/A>/gi;
  let m;
  while ((m = re.exec(html))) {
    if (m[0].toUpperCase().startsWith('<DL')) { depth++; continue; }
    if (m[1] === '/') { if (barDepth === depth) barDepth = -1; depth--; continue; }
    if (m[2] !== undefined) { if (/PERSONAL_TOOLBAR_FOLDER|toolbar/i.test(m[2])) barDepth = depth + 1; continue; }
    const href = (m[3].match(/HREF\s*=\s*"([^"]*)"/i) || [])[1];
    if (isWeb(href)) bookmarks.push({ url: decode(href), title: decode(m[4].replace(/<[^>]+>/g, '').trim()) || href, bar: barDepth >= 0 && depth >= barDepth });
  }
  return { bookmarks, history: [] };
}

/** Read one source found by sources(); kinds is a subset of ['bookmarks', 'history']. */
function read(id, kinds) {
  const [key, dir] = id.split(/\|(.*)/s);
  if (key === 'firefox') return readFirefox(dir, kinds);
  if (CHROMIUM.some(c => c[0] === key)) return readChromium(dir, kinds);
  throw new Error('Unknown browser');
}

module.exports = { sources, read, readHtmlFile };
