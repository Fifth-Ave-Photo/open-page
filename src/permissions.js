// Site permission prompts (camera, microphone, location, notifications, screen sharing, external apps…).
// Decisions are remembered per site in normal windows and only for the session in private windows.
const { dialog, BrowserWindow } = require('electron');
const store = require('./store');
const i18n = require('./i18n/main');

// Granted silently, like other browsers do. 'mediaKeySystem' is needed for DRM (Widevine) video.
const AUTO_ALLOW = new Set([
  'fullscreen', 'clipboard-sanitized-write', 'pointerLock', 'keyboardLock', 'mediaKeySystem',
  'persistent-storage', 'speaker-selection', 'storage-access', 'top-level-storage-access'
]);

const LABEL = {
  camera: 'use your camera',
  microphone: 'use your microphone',
  geolocation: 'know your location',
  notifications: 'show notifications',
  'clipboard-read': 'see text and images you copy',
  'display-capture': 'see and record your screen',
  midi: 'use your MIDI devices',
  midiSysex: 'get full control of your MIDI devices',
  'idle-detection': 'know when you are actively using this device',
  'window-management': 'manage windows on all your displays'
};

const host = (origin) => { try { return new URL(origin).host || origin; } catch { return origin; } };

// One request can need several keys (camera + microphone).
function keysFor(permission, details = {}) {
  if (permission === 'media') {
    const types = details.mediaTypes && details.mediaTypes.length ? details.mediaTypes : ['video', 'audio'];
    return types.map(t => (t === 'video' ? 'camera' : 'microphone'));
  }
  if (permission === 'openExternal') {
    let proto = 'external';
    try { proto = new URL(details.externalURL).protocol.replace(':', ''); } catch {}
    return ['open:' + proto];
  }
  return [permission];
}
const describe = (key) => key.startsWith('open:') ? `open "${key.slice(5)}:" links in another app` : LABEL[key];
const knownKey = (key) => key.startsWith('open:') || !!LABEL[key];

function setup(ses, { isPrivate }) {
  const temp = new Map(); // origin|key -> 'allow' | 'block'  (private windows / "don't remember")
  const get = (origin, key) => temp.get(origin + '|' + key) || (!isPrivate && store.getPermission(origin, key));
  const queue = new Map(); // avoid stacking identical prompts

  ses.setPermissionRequestHandler(async (wc, permission, callback, details = {}) => {
    if (AUTO_ALLOW.has(permission)) return callback(true);
    const raw = String(details.requestingUrl || (wc && wc.getURL()) || '');
    if (raw.startsWith('chrome-extension:')) return callback(true);   // declared in the extension's manifest
    let origin;
    try { origin = new URL(raw).origin; } catch { return callback(false); }
    if (!/^https?:/.test(origin)) return callback(false);

    const keys = keysFor(permission, details);
    if (!keys.every(knownKey)) return callback(false);     // USB, serial, HID, Bluetooth… are blocked
    const saved = keys.map(k => get(origin, k));
    if (saved.some(s => s === 'block')) return callback(false);
    if (saved.every(s => s === 'allow')) return callback(true);

    const qk = origin + '|' + keys.join(',');
    if (queue.has(qk)) return queue.get(qk).then(callback);

    const ask = (async () => {
      const win = BrowserWindow.fromWebContents(wc) || BrowserWindow.getAllWindows().find(w => w.contentView.children.some(v => v.webContents === wc)) || BrowserWindow.getFocusedWindow();
      const what = keys.map(k => i18n.t(describe(k))).join(i18n.t(' and '));
      const r = await dialog.showMessageBox(win, {
        type: 'question',
        buttons: ['Allow', 'Block'], defaultId: 1, cancelId: 1,
        message: i18n.f('{site} wants to {what}', { site: host(origin), what }),
        detail: isPrivate ? 'Private window: this choice is forgotten when the window closes.' : 'You can change this later in Settings → Site permissions.',
        checkboxLabel: isPrivate ? undefined : 'Remember this decision for this site',
        checkboxChecked: true
      });
      const allow = r.response === 0;
      for (const k of keys) {
        if (!isPrivate && r.checkboxChecked) store.setPermission(origin, k, allow ? 'allow' : 'block');
        else temp.set(origin + '|' + k, allow ? 'allow' : 'block');
      }
      return allow;
    })();
    queue.set(qk, ask);
    try { callback(await ask); } finally { queue.delete(qk); }
  });

  ses.setPermissionCheckHandler((wc, permission, requestingOrigin, details = {}) => {
    if (AUTO_ALLOW.has(permission)) return true;
    if (String(requestingOrigin || (wc && wc.getURL()) || '').startsWith('chrome-extension:')) return true;
    let origin = requestingOrigin;
    try { origin = new URL(requestingOrigin || (wc && wc.getURL()) || '').origin; } catch {}
    const key = permission === 'media' ? (details.mediaType === 'video' ? 'camera' : 'microphone') : permission;
    return get(origin, key) === 'allow';
  });
}

module.exports = { setup, describe };
