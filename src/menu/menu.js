
function applyTint(t) {   // browser color from Settings → Appearance
  const b = document.body; b.style.removeProperty('--bg'); b.style.removeProperty('--hl');
  if (!t) return;
  const cs = getComputedStyle(b);
  for (const v of ['--bg', '--hl']) b.style.setProperty(v, `color-mix(in srgb, ${t.c} ${t.p}%, ${cs.getPropertyValue(v).trim()})`);
}
const I = {
  tab: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 9v6M9 12h6"/>',
  win: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/>',
  priv: '<path d="M3 11c2-4 16-4 18 0"/><circle cx="8" cy="15" r="3"/><circle cx="16" cy="15" r="3"/><path d="M11 15h2"/>',
  reopen: '<path d="M4 12a8 8 0 1 0 2.3-5.6L4 8"/><path d="M4 3v5h5"/>',
  hist: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  book: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  dl: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  ext: '<path d="M10 4a2 2 0 1 1 4 0v2h4v4h-2a2 2 0 1 0 0 4h2v4h-4v-2a2 2 0 1 0-4 0v2H6v-4h2a2 2 0 1 0 0-4H6V6h4z"/>',
  store: '<path d="M4 8h16l-1 12H5z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  find: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
  print: '<path d="M7 9V3h10v6"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7"/>',
  zoom: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5M8.5 11h5"/>',
  ai: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  console: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M12 15h5"/>',
  inspect: '<path d="M4 4h7M4 4v7M20 20h-6M4 15v5h5"/><path d="M11 11l9 3-4 2-2 4z"/>',
  source: '<path d="M6 3h9l4 4v14H6z"/><path d="M10 12l-2 2 2 2M14 12l2 2-2 2"/>',
  dev: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13 6l-2 12"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  bug: '<rect x="8" y="7" width="8" height="12" rx="4"/><path d="M12 11v8M9 5l1.5 2M15 5l-1.5 2M4 13h4M16 13h4M5 8l3 2M19 8l-3 2M5 18l3-2M19 18l-3-2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  split: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
  reader: '<path d="M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5V19c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5z"/><path d="M12 6v13.5"/>',
  shot: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3"/>'
};
const svg = (k) => `<svg viewBox="0 0 24 24">${I[k] || ''}</svg>`;
const nav = document.getElementById('nav');
let closing = false;

function render(d) {
  const mod = d.mac ? '⌘' : 'Ctrl+', sh = d.mac ? '⇧' : 'Shift+';
  const row = (act, ic, label, key, arg) => `<button class="it" data-a="${act}" ${arg ? `data-g="${arg}"` : ''}>${svg(ic)}<span>${label}</span>${key ? `<span class="k">${key}</span>` : ''}</button>`;
  let h = '';
  if (d.update && (d.update.status === 'ready' || d.update.status === 'available'))
    h += `<button class="it upd" data-a="${d.update.status === 'ready' ? 'installUpdate' : 'openPage'}" data-g="about">${svg('up')}<span>${d.update.status === 'ready' ? 'Relaunch to update to ' : 'Update to '}${d.update.version}</span></button><div class="sep"></div>`;
  h += row('newTab', 'tab', 'New tab', mod + 'T') + row('newWindow', 'win', 'New window', mod + 'N') +
       row('newPrivateWindow', 'priv', 'New private window', mod + sh + 'N') + row('reopenClosed', 'reopen', 'Reopen closed tab', mod + sh + 'T') +
       '<div class="sep"></div>' +
       row('openPage', 'hist', 'History', mod + 'Y', 'history') + row('openPage', 'book', 'Bookmarks', '', 'bookmarks') +
       row('openPage', 'dl', 'Downloads', '', 'downloads') + row('openPage', 'ext', 'Extensions', '', 'extensions') +
       row('webStore', 'store', 'Chrome Web Store') + row('clearData', 'trash', 'Clear browsing data…', mod + sh + (d.mac ? '⌫' : 'Del')) +
       '<div class="sep"></div>' +
       row('splitView', 'split', d.split ? 'Exit split view' : 'Split view') +
       row('reader', 'reader', 'Reader mode', d.mac ? '⌥⌘R' : 'F9') +
       row('screenshotMenu', 'shot', 'Take screenshot…', mod + sh + 'S') +
       row('find', 'find', 'Find in page', mod + 'F') + row('print', 'print', 'Print…', mod + 'P') + row('savePage', 'save', 'Save page as…', mod + 'S') +
       `<div class="zoom">${svg('zoom')}<span>Zoom</span><div class="zb"><button data-z="zoomOut" aria-label="Zoom out">−</button><span id="zl">${d.zoom}%</span><button data-z="zoomIn" aria-label="Zoom in">+</button></div></div>` +
       '<div class="sep"></div>' +
       row('aiPanel', 'ai', 'AI assistant', mod + sh + 'L') +
       row('devtools', 'dev', 'Developer tools', d.mac ? '⌥⌘I' : 'F12') +
       row('devConsole', 'console', 'JavaScript console', d.mac ? '⌥⌘J' : 'Ctrl+Alt+J') +
       row('devInspect', 'inspect', 'Inspect element', d.mac ? '⌥⌘C' : 'Ctrl+Shift+C') +
       row('viewSource', 'source', 'View page source', d.mac ? '⌥⌘U' : 'Ctrl+U') +
       '<div class="sep"></div>' + row('openPage', 'gear', 'Settings', mod + ',', 'settings') + row('reportProblem', 'bug', 'Report a problem…') + row('openPage', 'info', 'About Open Page', '', 'about');
  nav.innerHTML = h;
}

window.drawer.onOpen((d) => {
  closing = false;
  document.body.className = d.theme || '';
  if (d.accent) document.body.style.setProperty('--accent', d.accent);
  applyTint(d.tint);
  document.getElementById('ver').textContent = 'Version ' + d.version;
  render(d);
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('open')));
  setTimeout(() => nav.querySelector('.it')?.focus({ preventScroll: true }), 120);
});
function close() {
  if (closing) return; closing = true;
  document.body.classList.remove('open');
  setTimeout(() => window.drawer.closed(), 240);
}
window.drawer.onClose(close);
document.getElementById('shade').addEventListener('mousedown', () => window.drawer.dismiss());
document.getElementById('x').addEventListener('click', () => window.drawer.dismiss());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') return window.drawer.dismiss();
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const items = [...nav.querySelectorAll('.it')]; const i = items.indexOf(document.activeElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus(); e.preventDefault();
  }
});
nav.addEventListener('click', (e) => {
  const z = e.target.closest('[data-z]');
  if (z) { window.drawer.act(z.dataset.z); return; }       // zoom keeps the drawer open
  const b = e.target.closest('[data-a]'); if (!b) return;
  window.drawer.act(b.dataset.a, b.dataset.g);
});
window.drawer.onZoom((z) => { const el = document.getElementById('zl'); if (el) el.textContent = z + '%'; });
