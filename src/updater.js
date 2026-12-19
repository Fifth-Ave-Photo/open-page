// Automatic updates from the feed you host (openpagebrowser.com/updates/).
//  • Windows (NSIS installer) and Linux (AppImage): electron-updater downloads and installs.
//  • macOS: Open Page's own updater. It downloads the zip for this Mac (Intel or Apple silicon), checks its
//    SHA-512 against latest-mac.yml and its Developer ID signature against the running app, then swaps the
//    app in place when you click Relaunch. (Apple's Squirrel updater isn't used: it crashed unsigned builds.)
//    If the app can't replace itself (read-only folder, or still running from the Downloads quarantine),
//    the button opens the download page instead.
const { app, shell, net } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile, spawn } = require('child_process');
const pkg = require('../package.json');

const FEED = (process.env.OPENPAGE_UPDATE_FEED || pkg.updateFeed || '').trim().replace(/\/?$/, '/');
const HAS_FEED = FEED.length > 1;
const DOWNLOAD_PAGE = (pkg.downloadPage || FEED).trim();
const IS_MAC = process.platform === 'darwin';
let autoUpdater = null;
if (!IS_MAC) { try { ({ autoUpdater } = require('electron-updater')); } catch {} }

const state = { status: 'idle', version: null, percent: 0, message: '', canInstall: true, lastCheck: null };
let notify = () => {};
let macReady = null;           // { appPath } of the downloaded, verified new app
let macPending = null;         // { version, file } found by a check, waiting for you to click Update
const autoOn = () => { try { return !!require('./store').get().settings.autoUpdate; } catch { return false; } };
let checking = null;

function set(patch) {
  Object.assign(state, patch);
  console.log('[updater]', state.status, state.version || '', state.message || '');
  notify(get());
}
const get = () => ({ ...state, feed: HAS_FEED, current: app.getVersion(), downloadPage: DOWNLOAD_PAGE });

function init(onChange) {
  notify = onChange || notify;
  if (!HAS_FEED) return set({ status: 'not-configured', message: 'Automatic updates are not set up for this build.' });
  if (!app.isPackaged) return set({ status: 'dev', message: 'Updates are disabled while running from source.' });
  // Snap Store installs are updated by snapd, not by the app.
  if (process.env.SNAP) return set({ status: 'not-configured', message: 'Open Page updates automatically from the Snap Store.' });
  // So are Microsoft Store installs: Windows doesn't let a Store app replace itself.
  if (process.windowsStore) return set({ status: 'not-configured', message: 'Open Page updates automatically from the Microsoft Store.' });
  if (!IS_MAC) {
    if (!autoUpdater) return set({ status: 'error', message: 'Updater module missing.' });
    autoUpdater.setFeedURL({ provider: 'generic', url: FEED });
    autoUpdater.autoDownload = autoOn();
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.logger = null;
    autoUpdater.on('checking-for-update', () => set({ status: 'checking', message: 'Checking for updates…' }));
    autoUpdater.on('update-not-available', () => set({ status: 'current', version: null, message: 'Open Page is up to date.', lastCheck: Date.now() }));
    autoUpdater.on('update-available', (i) => autoUpdater.autoDownload
      ? set({ status: 'downloading', percent: 0, version: i.version, message: `Downloading version ${i.version}…` })
      : set({ status: 'available', version: i.version, canInstall: true, lastCheck: Date.now(), message: `Version ${i.version} is available.` }));
    autoUpdater.on('download-progress', (p) => set({ status: 'downloading', percent: Math.round(p.percent || 0), message: `Downloading update… ${Math.round(p.percent || 0)}%` }));
    autoUpdater.on('update-downloaded', (i) => set({ status: 'ready', version: i.version, message: `Version ${i.version} is ready. Relaunch to finish updating.`, lastCheck: Date.now() }));
    autoUpdater.on('error', (e) => {
      // Portable / zip copies can't install themselves: point people at the download page instead.
      const msg = String((e && e.message) || e);
      if (state.version && /nsis|install|squirrel|not supported|ENOENT/i.test(msg)) return set({ status: 'available', canInstall: false, message: `Version ${state.version} is available.` });
      set({ status: 'error', message: 'Could not check for updates (' + msg.split('\n')[0] + ')' });
    });
  }
  setTimeout(check, 8000);                                   // shortly after start-up
  setInterval(check, 4 * 60 * 60 * 1000).unref?.();          // then every 4 hours
}

function check() {
  if (!HAS_FEED || !app.isPackaged || process.env.SNAP || process.windowsStore) return Promise.resolve(get());
  if (state.status === 'ready' || state.status === 'downloading') return Promise.resolve(get());
  if (autoUpdater) autoUpdater.autoDownload = autoOn();
  if (IS_MAC) return (checking = checking || macCheck().finally(() => { checking = null; }));
  if (!autoUpdater) return Promise.resolve(get());
  return autoUpdater.checkForUpdates().then(get, get);
}

/* ---------------- macOS ---------------- */
const newer = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};
function parseYml(text) {          // tiny reader for electron-builder's latest-mac.yml
  const files = []; let cur = null; const top = {};
  for (const line of text.split(/\r?\n/)) {
    let m;
    if ((m = /^\s*-\s*url:\s*(.+)$/.exec(line))) { cur = { url: m[1].trim().replace(/^['"]|['"]$/g, '') }; files.push(cur); }
    else if (cur && (m = /^\s+(sha512|size):\s*(.+)$/.exec(line))) cur[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
    else if ((m = /^(\w+):\s*(.*)$/.exec(line))) { top[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, ''); cur = null; }
  }
  return { version: top.version, files };
}
const run = (cmd, args) => new Promise((res) => execFile(cmd, args, { timeout: 120000 }, (err, stdout, stderr) => res({ ok: !err, out: String(stdout) + String(stderr) })));
const appBundle = () => path.resolve(process.execPath, '..', '..', '..');
function canSelfUpdate() {
  const p = appBundle();
  if (!p.endsWith('.app') || p.includes('/AppTranslocation/')) return false;
  try { fs.accessSync(path.dirname(p), fs.constants.W_OK); fs.accessSync(p, fs.constants.W_OK); return true; } catch { return false; }
}
async function teamOf(appPath) {
  const r = await run('/usr/bin/codesign', ['-dv', '--verbose=2', appPath]);
  const m = /TeamIdentifier=(\w+)/.exec(r.out);
  return m && m[1] !== 'not' ? m[1] : null;
}

async function macCheck() {
  set({ status: 'checking', message: 'Checking for updates…' });
  try {
    const r = await net.fetch(FEED + 'latest-mac.yml?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const feed = parseYml(await r.text());
    if (!feed.version) throw new Error('No version in update feed');
    if (!newer(feed.version, app.getVersion())) return set({ status: 'current', version: null, message: 'Open Page is up to date.', lastCheck: Date.now() }), get();
    // Open Page 2.0+ runs on macOS 13 (Ventura) or later. On older Macs, say so instead of installing a version that can't open.
    const darwinMajor = parseInt(require('os').release(), 10) || 0;     // Darwin 22 = macOS 13
    if (darwinMajor && darwinMajor < 22 && parseInt(feed.version, 10) >= 2) {
      return set({ status: 'available', version: feed.version, canInstall: false, lastCheck: Date.now(),
        message: `Version ${feed.version} needs macOS 13 (Ventura) or later. Update macOS to get it — this version keeps working.` }), get();
    }
    const arm = process.arch === 'arm64';
    const file = feed.files.find(f => arm ? /arm64|apple-silicon/i.test(f.url) : !/arm64|apple-silicon/i.test(f.url)) || feed.files[0];
    if (!file || !canSelfUpdate()) {
      return set({ status: 'available', version: feed.version, canInstall: false, lastCheck: Date.now(),
        message: `Version ${feed.version} is available.` + (file ? ' Move Open Page to your Applications folder to update automatically.' : '') }), get();
    }
    macPending = { version: feed.version, file };
    if (autoOn()) await macDownload(feed.version, file);
    else set({ status: 'available', version: feed.version, canInstall: true, lastCheck: Date.now(), message: `Version ${feed.version} is available.` });
  } catch (e) {
    set({ status: 'error', message: 'Could not check for updates (' + String((e && e.message) || e).split('\n')[0] + ')' });
  }
  return get();
}

async function macDownload(version, file) {
  set({ status: 'downloading', version, percent: 0, canInstall: true, message: `Downloading version ${version}…` });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'openpage-update-'));
  const zip = path.join(dir, 'update.zip');
  const res = await net.fetch(FEED + encodeURIComponent(file.url), { cache: 'no-store' });
  if (!res.ok || !res.body) throw new Error('Download failed (HTTP ' + res.status + ')');
  const total = Number(file.size) || Number(res.headers.get('content-length')) || 0;
  const hash = crypto.createHash('sha512');
  const out = fs.createWriteStream(zip);
  const reader = res.body.getReader();
  let got = 0, lastPct = -1;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const buf = Buffer.from(value);
    hash.update(buf); got += buf.length;
    if (!out.write(buf)) await new Promise(r => out.once('drain', r));
    const pct = total ? Math.floor(got * 100 / total) : 0;
    if (pct !== lastPct) { lastPct = pct; set({ status: 'downloading', percent: pct, message: `Downloading update… ${pct}%` }); }
  }
  await new Promise(r => out.end(r));
  if (file.sha512 && hash.digest('base64') !== file.sha512) throw new Error('Downloaded file is corrupted. Try again.');
  set({ status: 'downloading', percent: 100, message: 'Verifying update…' });
  const ex = path.join(dir, 'x');
  fs.mkdirSync(ex);
  if (!(await run('/usr/bin/ditto', ['-x', '-k', zip, ex])).ok) throw new Error('Could not unpack the update');
  const newApp = path.join(ex, fs.readdirSync(ex).find(n => n.endsWith('.app')) || '');
  if (!newApp.endsWith('.app')) throw new Error('Update has no app inside');
  if (!(await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', newApp])).ok) throw new Error('Update signature is not valid');
  const [mine, theirs] = await Promise.all([teamOf(appBundle()), teamOf(newApp)]);
  if (!theirs || (mine && mine !== theirs)) throw new Error('Update is not signed by the Open Page developer');
  try { fs.unlinkSync(zip); } catch {}
  macReady = { appPath: newApp };
  set({ status: 'ready', version, percent: 100, lastCheck: Date.now(), message: `Version ${version} is ready. Relaunch to finish updating.` });
}

function macInstall() {
  const target = appBundle();
  const script = path.join(os.tmpdir(), 'openpage-swap.sh');
  fs.writeFileSync(script, `#!/bin/bash
APP="$1"; NEW="$2"; PID="$3"
for i in $(seq 1 200); do kill -0 "$PID" 2>/dev/null || break; sleep 0.2; done
rm -rf "$APP.updating-old"
if mv "$APP" "$APP.updating-old" && /usr/bin/ditto "$NEW" "$APP"; then
  rm -rf "$APP.updating-old"
else
  rm -rf "$APP"; mv "$APP.updating-old" "$APP"
fi
/usr/bin/xattr -dr com.apple.quarantine "$APP" 2>/dev/null
rm -rf "$(dirname "$(dirname "$NEW")")"
/usr/bin/open "$APP"
`, { mode: 0o755 });
  spawn('/bin/bash', [script, target, macReady.appPath, String(process.pid)], { detached: true, stdio: 'ignore' }).unref();
  app.quit();
}

function install() {
  if (state.status === 'ready') {
    try { const store = require('./store'); store.setting('restoreOnce', true); store.flush(); } catch {}
    if (IS_MAC) return macReady ? macInstall() : undefined;
    return autoUpdater && autoUpdater.quitAndInstall();
  }
  if (state.status === 'available') {
    if (!state.canInstall) return shell.openExternal(DOWNLOAD_PAGE);
    if (IS_MAC && macPending) {                         // you clicked Update: download, verify, then offer Relaunch
      const { version, file } = macPending;
      return macDownload(version, file).catch((e) => set({ status: 'error', message: 'Could not download the update (' + String((e && e.message) || e).split('\n')[0] + ')' }));
    }
    if (!IS_MAC && autoUpdater) { set({ status: 'downloading', percent: 0, message: `Downloading version ${state.version}…` }); return autoUpdater.downloadUpdate().catch(() => {}); }
    return shell.openExternal(DOWNLOAD_PAGE);
  }
  return check();
}

module.exports = { init, check, install, get };
