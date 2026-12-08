// Automatic updates via electron-updater, from a feed you host (any web server, e.g. your Hostinger site).
// Set "updateFeed" in package.json to the folder URL that holds the latest*.yml files electron-builder makes.
const { app, shell } = require('electron');
const pkg = require('../package.json');

const FEED = (process.env.OPENPAGE_UPDATE_FEED || pkg.updateFeed || '').trim();
const DOWNLOAD_PAGE = (pkg.downloadPage || FEED).trim();
// macOS: Squirrel (the native updater electron-updater uses) crashes unsigned/ad-hoc-signed apps at start-up,
// so Mac builds only check the feed and offer a download, unless package.json sets "macAutoUpdate": true
// (turn that on once Mac builds are signed with a Developer ID).
const MAC_LITE = process.platform === 'darwin' && pkg.macAutoUpdate !== true;
let autoUpdater = null;
if (!MAC_LITE) { try { ({ autoUpdater } = require('electron-updater')); } catch {} }

const state = { status: 'idle', version: null, percent: 0, message: '' };
let notify = () => {};

function set(patch) {
  Object.assign(state, patch);
  console.log('[updater]', state.status, state.version || '', state.message || '');
  notify({ ...state, feed: !!FEED });
}

function init(onChange) {
  notify = onChange || notify;
  if (!FEED) return set({ status: 'not-configured', message: 'Automatic updates are not set up for this build.' });
  if (!app.isPackaged) return set({ status: 'dev', message: 'Updates are disabled while running from source.' });
  if (MAC_LITE) { check(); setInterval(check, 6 * 60 * 60 * 1000).unref?.(); return; }
  if (!autoUpdater) return set({ status: 'error', message: 'Updater module missing.' });

  autoUpdater.setFeedURL({ provider: 'generic', url: FEED });
  // macOS only installs updates into signed apps; unsigned Mac builds get a download link instead.
  autoUpdater.autoDownload = process.platform !== 'darwin';
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = null;

  autoUpdater.on('checking-for-update', () => set({ status: 'checking', message: 'Checking for updates…' }));
  autoUpdater.on('update-not-available', () => set({ status: 'current', message: 'Open Page is up to date.' }));
  autoUpdater.on('update-available', (i) => set({ status: process.platform === 'darwin' ? 'available' : 'downloading', version: i.version,
    message: process.platform === 'darwin' ? `Version ${i.version} is available.` : `Downloading version ${i.version}…` }));
  autoUpdater.on('download-progress', (p) => set({ status: 'downloading', percent: Math.round(p.percent || 0), message: `Downloading update… ${Math.round(p.percent || 0)}%` }));
  autoUpdater.on('update-downloaded', (i) => set({ status: 'ready', version: i.version, message: `Version ${i.version} is ready. Restart to update.` }));
  autoUpdater.on('error', (e) => set({ status: 'error', message: 'Could not check for updates' + (e && e.message ? ` (${e.message.split('\n')[0]})` : '') }));

  check();
  setInterval(check, 6 * 60 * 60 * 1000).unref?.();
}

const newer = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
  return false;
};

async function checkLite() {
  set({ status: 'checking', message: 'Checking for updates…' });
  try {
    const { net } = require('electron');
    const r = await net.fetch(FEED.replace(/\/?$/, '/') + 'latest-mac.yml?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const m = /^version:\s*['"]?([\d.]+)/m.exec(await r.text());
    if (!m) throw new Error('No version in feed');
    if (newer(m[1], app.getVersion())) set({ status: 'available', version: m[1], message: `Version ${m[1]} is available.` });
    else set({ status: 'current', message: 'Open Page is up to date.' });
  } catch (e) {
    set({ status: 'error', message: 'Could not check for updates (' + String(e && e.message || e).split('\n')[0] + ')' });
  }
}

function check() {
  if (FEED && MAC_LITE && app.isPackaged) return checkLite();
  if (!FEED || !autoUpdater || !app.isPackaged) return;
  autoUpdater.checkForUpdates().catch(() => {});
}

function install() {
  if (state.status === 'ready') {
    try { require('./store').setting('restoreOnce', true); require('./store').flush(); } catch {}
    return autoUpdater && autoUpdater.quitAndInstall();
  }
  if (state.status === 'available') return shell.openExternal(DOWNLOAD_PAGE);
}

module.exports = { init, check, install, get: () => ({ ...state, feed: !!FEED }) };
