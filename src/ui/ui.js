const $ = (s) => document.querySelector(s);
const api = window.openPage;
const isPrivate = new URLSearchParams(location.search).get('private') === '1';
if (isPrivate) document.body.classList.add('private');
if (api.platform === 'darwin') {
  document.body.classList.add('mac');
  document.querySelectorAll('kbd').forEach(k => { k.textContent = k.textContent.replace(/Ctrl\+/g, '⌘').replace(/Shift\+/g, '⇧'); });
}

let settings = {};
function applySettings(s) {
  settings = s;
  const b = document.body;
  b.classList.remove('theme-dark', 'theme-light', 'theme-glass', 'glass-clear', 'glass-frosted', 'glass-tinted',
    'accent-amber', 'accent-blue', 'accent-purple', 'accent-green', 'accent-pink', 'no-vibrancy', 'no-bm',
    'tint-off', 'tint-soft', 'tint-normal', 'tint-strong');
  b.classList.add('theme-' + s.effectiveTheme, 'tint-' + (s.sidebarTint || 'normal'));
  if (s.palette) PALETTE = s.palette;
  const ac = s.accentHex || colorHex(s.accent);
  b.style.setProperty('--accent', ac);
  b.style.setProperty('--on-accent', isLight(ac) ? '#16181d' : '#fff');
  applyBrowserColor(s.browserColor, s.browserTint, s.effectiveTheme);
  applySkin(s.skins && s.skins[s.skin], s.effectiveTheme);
  if (s.effectiveTheme === 'glass') b.classList.add('glass-' + s.glassStyle);
  if (s.effectiveTheme === 'glass' && !s.vibrancy) b.classList.add('no-vibrancy');
  if (!s.showBookmarks) b.classList.add('no-bm');
  const layout = ['left', 'right'].includes(s.tabLayout) ? s.tabLayout : 'top';
  const wasVertical = b.classList.contains('vtabs');
  b.classList.remove('vtabs', 'vtabs-left', 'vtabs-right', 'sb-collapsed');
  if (layout !== 'top') {
    b.classList.add('vtabs', 'vtabs-' + layout);
    if (s.verticalTabsCollapsed) b.classList.add('sb-collapsed');
    document.documentElement.style.setProperty('--side-w', (s.verticalTabsCollapsed ? 52 : (Number(s.verticalTabsWidth) || 240)) + 'px');
    $('#sbCollapse').title = s.verticalTabsCollapsed ? 'Expand tabs (Ctrl+Shift+E)' : 'Collapse tabs (Ctrl+Shift+E)';
  }
  if (wasVertical !== (layout !== 'top')) renderTabs();
  renderWidgets();
  if (panelKind === 'settings') renderSettings();
}
api.on('settings', applySettings);
// An extension's "open popup" keyboard shortcut (e.g. Bitwarden ⇧⌘Y): press its toolbar button.
api.on('extAction', (id) => {
  const list = document.querySelector('browser-action-list');
  const b = list && list.shadowRoot && list.shadowRoot.querySelector(`[id="${CSS.escape(id)}"]`);
  if (b) b.click();
});

let state = { tabs: [], activeId: null, bookmarks: [] };
let downloads = [];
let panelKind = null;
let editingAddress = false;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const faviconFor = (url) => { try { return `https://icons.duckduckgo.com/ip3/${new URL(url).hostname}.ico`; } catch { return ''; } };
const active = () => state.tabs.find(t => t.id === state.activeId);

/* ---------------- render ---------------- */
const SPEAKER_ON = '<svg viewBox="0 0 24 24"><path d="M5 9v6h4l5 4V5L9 9H5z"/><path d="M17 9a4 4 0 0 1 0 6"/></svg>';
const SPEAKER_OFF = '<svg viewBox="0 0 24 24"><path d="M5 9v6h4l5 4V5L9 9H5z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
function tabHTML(t, vertical, row) {
  const showTitle = !t.pinned || row;
  return `
    <div class="tab ${t.id === state.activeId ? 'active' : ''} ${t.pinned && !row ? 'pinned' : ''} ${row ? 'in-folder' : ''} ${t.sleeping ? 'sleeping' : ''} ${t.split ? 'split split-' + t.split : ''}" data-id="${t.id}" title="${esc(t.title)}${t.sleeping ? ' (sleeping)' : ''}${t.split ? ' — in split view' : ''}" draggable="${vertical ? 'false' : 'true'}">
      ${t.loading ? '<span class="spin"></span>' : t.favicon ? `<img src="${esc(t.favicon)}" draggable="false">` : '<span class="ph"></span>'}
      ${showTitle ? `<span class="title" ${t.title ? 'translate="no"' : ''}>${esc(t.title || 'New Tab')}</span>` : ''}
      ${t.audible || t.muted ? `<button class="audio" data-mute="${t.id}" draggable="false" title="${t.muted ? 'Unmute tab' : 'Mute tab'}" aria-label="${t.muted ? 'Unmute tab' : 'Mute tab'}">${t.muted ? SPEAKER_OFF : SPEAKER_ON}</button>` : ''}
      ${t.pinned && !row ? '' : `<button class="x" data-close="${t.id}" draggable="false" title="Close tab" aria-label="Close tab">✕</button>`}
    </div>`;
}
let vDrag = null, renderHeld = false, justDragged = 0;
const FOLDER_SVG = '<svg class="ficon" viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
const CHEV_SVG = '<svg class="fchev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>';
// Side tab list: pinned section (tiles + pinned folders), then folders and tabs. Settings, History etc. open as pages, not tabs here.
function vtabsHTML() {
  const shown = state.tabs.filter(t => !t.page);
  const folders = (state.folders || []);
  const ids = new Set(folders.map(f => f.id));
  const loose = shown.filter(t => !t.folderId || !ids.has(t.folderId));
  const folderHTML = (f) => {
    const kids = shown.filter(t => t.folderId === f.id);
    const vis = f.collapsed ? kids.filter(t => t.id === state.activeId) : kids;
    return `<div class="vfolder ${f.collapsed ? '' : 'open'}" data-folder="${esc(f.id)}">
      <div class="fhead" data-fhead="${esc(f.id)}" title="${esc(f.name)} — click to ${f.collapsed ? 'open' : 'close'}, drag to move, right-click for options">
        ${CHEV_SVG}${FOLDER_SVG}<span class="fname" translate="no">${esc(f.name)}</span><span class="fcount">${kids.length || ''}</span>
        <button class="fmore" data-fmenu="${esc(f.id)}" title="Folder options" aria-label="Folder options">⋯</button></div>
      <div class="fkids">${vis.map(t => tabHTML(t, true, true)).join('')}${!f.collapsed && !kids.length ? '<div class="fempty" data-fempty="' + esc(f.id) + '">Drag tabs here</div>' : ''}</div>
    </div>`;
  };
  const pTiles = loose.filter(t => t.pinned), pFolders = folders.filter(f => f.pinned);
  const uFolders = folders.filter(f => !f.pinned), uTabs = loose.filter(t => !t.pinned);
  const hasPinned = pTiles.length || pFolders.length;
  return `<div class="vsec vpinned ${hasPinned ? '' : 'empty'}" data-sec="pinned">
      ${pTiles.length ? `<div class="pinned-row">${pTiles.map(t => tabHTML(t, true)).join('')}</div>` : ''}
      ${pFolders.map(folderHTML).join('')}
      ${hasPinned ? '' : '<div class="vhint">Drop here to pin</div>'}
    </div>
    <div class="vsec vtoday" data-sec="unpinned">${uFolders.map(folderHTML).join('')}${uTabs.map(t => tabHTML(t, true)).join('')}</div>`;
}
function renderTabs() {
  if ((vDrag && vDrag.active) || document.querySelector('#vtabs .fname[contenteditable="true"]')) { renderHeld = true; return; }   // don't rebuild the list under a tab you're dragging
  if (document.body.classList.contains('vtabs')) {
    $('#vtabs').innerHTML = vtabsHTML();
    $('#tabs').innerHTML = '';
    const a = $('#vtabs .tab.active');
    if (a) a.scrollIntoView({ block: 'nearest' });
  } else {
    $('#tabs').innerHTML = state.tabs.map(t => tabHTML(t, false)).join('');
    $('#vtabs').innerHTML = '';
  }
}

function renderToolbar() {
  const t = active();
  $('#back').disabled = !state.canGoBack;
  $('#forward').disabled = !state.canGoForward;
  $('#ico-reload').hidden = !!t?.loading;
  $('#ico-stop').hidden = !t?.loading;
  if (!editingAddress) $('#address').value = t?.url || '';
  if (state.searchName) $('#address').placeholder = `Search ${state.searchName} or type a URL`;
  const lock = $('#lock');
  lock.className = !t?.url || t.isError || t.page ? '' : t.url.startsWith('https:') ? 'secure' : 'insecure';
  lock.title = !t?.url || t.page ? '' : t.url.startsWith('https:') ? 'Secure connection' : 'Not secure';
  const rd = state.reader, rb = $('#reader');
  rb.hidden = !(rd && rd.available);
  rb.classList.toggle('on', !!(rd && rd.on));
  rb.title = rd && rd.on ? 'Close reader mode' : 'Reader mode — show just the article';
  const tr = state.translate, trb = $('#translate');
  trb.hidden = !(tr && tr.show);
  trb.classList.toggle('on', !!(tr && tr.on));
  trb.classList.toggle('busy', !!(tr && tr.busy));
  trb.title = tr && tr.busy ? 'Translating…' : tr && tr.on ? 'Translated — click to show the original or pick another language' : 'Translate this page';
  $('#star').classList.toggle('on', !!state.bookmarked);
  $('#star').disabled = !t?.url;
  $('#shield').classList.toggle('on', !!state.adblock);
  $('#shield').title = !state.adblockGlobal ? 'Ad blocker is off. Click for options.'
    : state.adblock ? `Ad blocker: ${t?.blocked || 0} ads & trackers blocked on this page. Click for options.`
    : 'Ads are allowed on this site. Click for options.';
  $('#blocked').textContent = state.adblock && t?.blocked ? (t.blocked > 99 ? '99+' : t.blocked) : '';
}

function renderBookmarks() {
  const bar = $('#bookmarksBar');
  bar.innerHTML = state.bookmarks.length
    ? state.bookmarks.map(b => `<button class="bm" translate="no" data-url="${esc(b.url)}" title="${esc(b.url)}">
        <img src="${esc(faviconFor(b.url))}">${esc(b.title)}</button>`).join('')
    : `<span class="bm-empty">Press ${api.platform === 'darwin' ? '⌘D' : 'Ctrl+D'} or the ☆ to bookmark a page · right-click here to add one</span>`;
}

api.on('tabs', (s) => {
  const spacesBefore = JSON.stringify([state.spaces, state.profiles, state.spaceId, state.blocks]);
  state = s;
  renderTabs(); renderToolbar(); renderBookmarks(); renderSpaces();
  if (panelKind === 'settings' && spacesBefore !== JSON.stringify([s.spaces, s.profiles, s.spaceId, s.blocks])) renderSettings();
  if (panelKind === 'bookmarks' && !document.querySelector('#panelBody .bm-form')) renderPanel();
});
api.on('downloads', (d) => {
  downloads = d;
  $('#dlDot').hidden = !d.some(x => x.state === 'progressing');
  if (panelKind === 'downloads') renderPanel();
});
api.on('focus', (what) => {
  if (what === 'address') { closeOverlays(); $('#address').focus(); $('#address').select(); }
  if (what === 'find') {
    $('#findBar').hidden = false; document.body.classList.add('finding'); api.send('findOpen', true);
    $('#findInput').focus(); $('#findInput').select();
  }
  if (what === 'settings') openPanel('settings');
  if (what.startsWith && what.startsWith('renameFolder:')) renameFolderInline(what.slice(13));
  if (what === 'blur-address') { sugCount = 0; sugSel = -1; address.blur(); }
  if (what.startsWith && what.startsWith('panel:')) openPanel(what.slice(6));
  if (what.startsWith && (what.startsWith('bmedit:') || what === 'bmadd')) {
    const url = what.startsWith('bmedit:') ? what.slice(7) : null;
    const go = (n) => {
      if (panelKind === 'bookmarks' && $('#panelBody .bm-tools')) return url ? bookmarkForm(url, state.bookmarks.find(b => b.url === url)) : bookmarkForm(null);
      if (n) setTimeout(() => go(n - 1), 120);
    };
    go(15);
  }
  if (what.startsWith && what.startsWith('scroll:')) {
    const go = (n) => { const el = document.getElementById(what.slice(7)); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); else if (n) setTimeout(() => go(n - 1), 150); };
    go(10);
  }
});

// A site icon that fails to load falls back to the plain placeholder instead of an empty gap.
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img && img.tagName === 'IMG' && img.closest('.tab')) { const ph = document.createElement('span'); ph.className = 'ph'; img.replaceWith(ph); }
}, true);

function renameFolderInline(id, tries = 10) {
  const head = document.querySelector(`#vtabs .fhead[data-fhead="${CSS.escape(id)}"]`);
  if (!head) { if (tries) setTimeout(() => renameFolderInline(id, tries - 1), 80); return; }
  const n = head.querySelector('.fname'), old = n.textContent;
  renderHeld = false; vDrag = null;
  n.contentEditable = 'true'; n.spellcheck = false; n.focus();
  const r = document.createRange(); r.selectNodeContents(n); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
  const done = (save) => {
    n.removeEventListener('keydown', key); n.removeEventListener('blur', blur);
    n.contentEditable = 'false';
    const v = n.textContent.trim();
    if (save && v && v !== old) api.send('renameFolder', { id, name: v }); else n.textContent = old;
  };
  const key = (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); done(true); } if (e.key === 'Escape') { e.preventDefault(); done(false); } };
  const blur = () => done(true);
  n.addEventListener('keydown', key); n.addEventListener('blur', blur);
}

/* ---------------- spaces (Arc-style) ---------------- */
// Palette comes from the browser with the settings; any #rrggbb (from the color wheel) works too.
let PALETTE = { amber: '#f5b942', orange: '#ff8a3d', red: '#ff5d5d', rose: '#ff6b8b', pink: '#ff6fae', purple: '#a07bff', violet: '#c77dff', indigo: '#6c72ff',
  blue: '#4c8dff', sky: '#38bdf8', cyan: '#22d3ee', teal: '#2ec4c4', green: '#3ecf8e', lime: '#a3e635', yellow: '#facc15', gray: '#9aa1ae' };
function colorHex(c) { return /^#[0-9a-f]{6}$/i.test(c || '') ? c : PALETTE[c] || PALETTE.amber; }
function isLight(hex) { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6; }
// Browser color: blend a color into the frame (toolbar, tabs, side bar, panels). Text stays readable because
// the theme's own light/dark base is kept; only how much color shows changes. Private windows keep their purple.
const FRAME_VARS = ['--bg', '--bar', '--tab', '--tab-hover', '--field', '--line', '--panel', '--card'];
const FRAME_BASE = {
  dark: { '--bg': '#16181d', '--bar': '#1f2229', '--tab': '#2a2e37', '--tab-hover': '#323743', '--field': '#121418', '--line': '#2f333d', '--panel': '#16181d', '--card': '#1f2229' },
  light: { '--bg': '#e6e8ed', '--bar': '#f6f7f9', '--tab': '#dfe2e8', '--tab-hover': '#e9ebf0', '--field': '#ffffff', '--line': '#d3d7de', '--panel': '#eef0f3', '--card': '#ffffff' }
};
const TINT_PCT = { soft: 8, medium: 16, strong: 28, bold: 42 };
function applyBrowserColor(color, tint, theme) {
  const b = document.body;
  for (const v of FRAME_VARS) b.style.removeProperty(v);
  b.classList.remove('browser-colored');
  if (!color || color === 'none' || b.classList.contains('private')) return;
  const c = colorHex(color), pct = TINT_PCT[tint] || TINT_PCT.medium;
  b.classList.add('browser-colored');
  if (theme === 'glass') {
    const frosted = b.classList.contains('glass-frosted');
    b.style.setProperty('--bar', `color-mix(in srgb, ${c} ${pct + 8}%, ${frosted ? 'rgba(255,255,255,.42)' : 'rgba(10,12,20,.35)'})`);
    b.style.setProperty('--panel', `color-mix(in srgb, ${c} ${pct + 4}%, ${frosted ? 'rgba(255,255,255,.55)' : 'rgba(10,12,20,.45)'})`);
    return;
  }
  const base = FRAME_BASE[theme === 'light' ? 'light' : 'dark'];
  for (const v of FRAME_VARS) b.style.setProperty(v, `color-mix(in srgb, ${c} ${v === '--field' ? Math.round(pct * 0.6) : pct}%, ${base[v]})`);
}

/* ---------------- Side bar widgets (left/right tabs): clock, weather, calendar, notes ---------------- */
const WIDGET_LIST = [['clock', 'Clock'], ['weather', 'Weather'], ['calendar', 'Calendar'], ['notes', 'Notes']];
let wxData = null, wxTimer = 0, clockTimer = 0, wxKey = '';
const uiLocale = () => (navigator.language || document.documentElement.lang || 'en');
function wxIcon(code, day) {
  // WMO weather codes → a small line icon
  const sun = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';
  const moon = '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>';
  const cloud = '<path d="M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.4 1.6A3.3 3.3 0 0 0 7 18z"/>';
  const rain = cloud + '<path d="M9 21l1-2M13 21l1-2"/>';
  const snow = cloud + '<path d="M9 21h.01M13 21h.01M11 20h.01"/>';
  const storm = cloud + '<path d="M12 18l-2 3h3l-2 3"/>';
  const fog = '<path d="M4 10h16M6 14h12M8 18h8"/>';
  const p = code === 0 ? (day ? sun : moon) : code <= 3 ? cloud : code <= 48 ? fog : code <= 67 || (code >= 80 && code <= 82) ? rain : code <= 77 || code === 85 || code === 86 ? snow : storm;
  return `<svg viewBox="0 0 24 24" class="wx-ic">${p}</svg>`;
}
function wxLabel(code) {
  if (code === 0) return 'Clear'; if (code <= 2) return 'Partly cloudy'; if (code === 3) return 'Cloudy';
  if (code <= 48) return 'Fog'; if (code <= 57) return 'Drizzle'; if (code <= 67) return 'Rain'; if (code <= 77) return 'Snow';
  if (code <= 82) return 'Showers'; if (code <= 86) return 'Snow showers'; return 'Thunderstorm';
}
const WEATHER_STYLES = [['card', 'Card'], ['big', 'Big'], ['compact', 'Compact'], ['forecast', '5-day']];
const CALENDAR_STYLES = [['month', 'Month'], ['day', 'Today'], ['week', 'Week']];
const NOTES_STYLES = [['plain', 'Plain'], ['sticky', 'Sticky note'], ['lined', 'Lined paper'], ['checklist', 'Checklist']];
const pickStyle = (list, v) => (list.some(([k]) => k === v) ? v : list[0][0]);
function weatherHTML() {
  const w = wxData, style = pickStyle(WEATHER_STYLES, settings.weatherStyle), cls = 'wg wg-wx wx-' + style;
  if (!settings.weatherPlace) return `<button class="${cls} empty" data-wg-open="settings">${wxIcon(2, true)}<span>${esc(tr$('Set your city for weather'))}</span></button>`;
  if (!w || w.error) return `<div class="${cls} empty">${wxIcon(3, true)}<span>${esc(w && w.error === 'offline' ? tr$('Weather unavailable') : tr$('Loading weather…'))}</span></div>`;
  const deg = `°${w.unit.toUpperCase()}`, label = esc(tr$(wxLabel(w.code)));
  if (style === 'big') return `<div class="${cls}" title="${esc(w.place)}"><div class="top">${wxIcon(w.code, w.day)}<b>${w.temp}°</b></div>
    <span class="cond">${label}</span><span>H ${w.hi}° · L ${w.lo}°</span><span class="pl">${esc(w.place)}</span></div>`;
  if (style === 'compact') return `<div class="${cls}" title="${esc(w.place)} · ${label} · H ${w.hi}° L ${w.lo}°">${wxIcon(w.code, w.day)}<b>${w.temp}${deg}</b><span>${label}</span></div>`;
  if (style === 'forecast') {
    const loc = navigator.language || undefined;
    const days = (w.days && w.days.length ? w.days : [{ date: '', code: w.code, hi: w.hi, lo: w.lo }]).map((d, i) => {
      const name = i === 0 ? tr$('Today') : d.date ? new Date(d.date + 'T12:00').toLocaleDateString(loc, { weekday: 'short' }) : '';
      return `<li><span>${esc(name)}</span>${wxIcon(d.code, true)}<b>${d.hi}°</b><i>${d.lo}°</i></li>`;
    }).join('');
    return `<div class="${cls}" title="${esc(w.place)}"><div class="now">${wxIcon(w.code, w.day)}<b>${w.temp}${deg}</b><span>${label}<br><span class="pl">${esc(w.place)}</span></span></div><ul>${days}</ul></div>`;
  }
  return `<div class="${cls}" title="${esc(w.place)}">${wxIcon(w.code, w.day)}<div><b>${w.temp}${deg}</b>
    <span>${label}</span><span>H ${w.hi}° · L ${w.lo}°</span><span class="pl">${esc(w.place)}</span></div></div>`;
}
function calendarHTML(now, loc) {
  const style = pickStyle(CALENDAR_STYLES, settings.calendarStyle);
  let firstDay = 7;   // 1 = Monday … 7 = Sunday, from the system's region
  try { const l = new Intl.Locale(loc); const wi = l.getWeekInfo ? l.getWeekInfo() : l.weekInfo; if (wi && wi.firstDay) firstDay = wi.firstDay; } catch {}
  const mondayFirst = firstDay === 1;
  if (style === 'day') {
    return `<div class="wg wg-cal cal-day"><em>${esc(now.toLocaleDateString(loc, { month: 'long' }))}</em><b>${now.getDate()}</b>
      <span>${esc(now.toLocaleDateString(loc, { weekday: 'long' }))}</span></div>`;
  }
  if (style === 'week') {
    const start = new Date(now); start.setDate(now.getDate() - ((now.getDay() + (mondayFirst ? 6 : 0)) % 7));
    const cells = [...Array(7)].map((_, i) => { const d = new Date(start); d.setDate(start.getDate() + i);
      const today = d.toDateString() === now.toDateString();
      return `<li class="${today ? 'today' : ''}"><span>${esc(d.toLocaleDateString(loc, { weekday: 'narrow' }))}</span><b>${d.getDate()}</b></li>`; }).join('');
    return `<div class="wg wg-cal cal-week"><b class="hd">${esc(now.toLocaleDateString(loc, { weekday: 'long', month: 'long', day: 'numeric' }))}</b><ul>${cells}</ul></div>`;
  }
  const y = now.getFullYear(), m = now.getMonth(), first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate();
  const lead = (first.getDay() + (mondayFirst ? 6 : 0)) % 7;
  const names = [...Array(7)].map((_, i) => new Date(2024, 0, (mondayFirst ? 1 : 7) + i).toLocaleDateString(loc, { weekday: 'narrow' }));
  let cells = names.map(n => `<i class="h">${esc(n)}</i>`).join('') + '<i></i>'.repeat(lead);
  for (let d = 1; d <= days; d++) cells += `<i class="${d === now.getDate() ? 'today' : ''}">${d}</i>`;
  return `<div class="wg wg-cal"><b>${esc(now.toLocaleDateString(loc, { month: 'long', year: 'numeric' }))}</b><div class="cal">${cells}</div></div>`;
}
// Checklist items are lines of the same note; a done item starts with "[x] ".
const noteItems = () => String(settings.widgetNote || '').split('\n').filter(l => l.trim()).map(l => ({ done: /^\[x\] /i.test(l), text: l.replace(/^\[[x ]\] /i, '') }));
function saveItems(items) {
  settings.widgetNote = items.map(i => (i.done ? '[x] ' : '') + i.text).join('\n').slice(0, 2000);
  api.saveNote(settings.widgetNote);
  const box = widgetBox(), el = box && box.querySelector('.wg-note'); if (el) el.outerHTML = notesHTML();
}
function notesHTML() {
  const style = pickStyle(NOTES_STYLES, settings.notesStyle);
  if (style === 'checklist') {
    const items = noteItems();
    const lis = items.map((it, i) => `<li class="${it.done ? 'done' : ''}"><button class="ck" data-ck="${i}" aria-pressed="${it.done}" aria-label="${esc(it.text)}"></button>
      <span>${esc(it.text)}</span><button class="rm" data-rm="${i}" aria-label="${esc(tr$('Remove'))}">×</button></li>`).join('');
    return `<div class="wg wg-note note-checklist"><ul>${lis}</ul><input id="wgAdd" type="text" maxlength="200" placeholder="${esc(tr$('Add a to-do'))}"></div>`;
  }
  return `<div class="wg wg-note note-${style}"><textarea id="wgNote" spellcheck="true" placeholder="${esc(tr$('Notes'))}" maxlength="2000">${esc(String(settings.widgetNote || '').replace(/^\[x\] /gim, '✓ '))}</textarea></div>`;
}
const CLOCK_STYLES = [['digital', 'Digital'], ['analog', 'Analog'], ['minimal', 'Minimal'], ['flip', 'Flip'], ['lcd', 'LCD']];
function clockParts(now, loc) {
  const parts = new Intl.DateTimeFormat(loc, { hour: 'numeric', minute: '2-digit' }).formatToParts(now);
  const get = (t) => (parts.find(p => p.type === t) || {}).value || '';
  return { h: get('hour'), m: get('minute'), ampm: get('dayPeriod') };
}
function clockHTML(now, loc) {
  const style = CLOCK_STYLES.some(([k]) => k === settings.clockStyle) ? settings.clockStyle : 'digital';
  const time = now.toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit' });
  const date = now.toLocaleDateString(loc, { weekday: 'long', month: 'long', day: 'numeric' });
  const shortDate = now.toLocaleDateString(loc, { weekday: 'short', month: 'short', day: 'numeric' });
  if (style === 'analog') {
    const s = now.getSeconds(), m = now.getMinutes() + s / 60, h = (now.getHours() % 12) + m / 60;
    const ticks = [...Array(12)].map((_, i) => `<line x1="50" y1="${i % 3 ? 8 : 6}" x2="50" y2="${i % 3 ? 12 : 15}" transform="rotate(${i * 30} 50 50)" class="${i % 3 ? 't' : 'T'}"/>`).join('');
    return `<div class="wg wg-clock ck-analog" title="${esc(time)}"><svg viewBox="0 0 100 100" class="dial">
      <circle cx="50" cy="50" r="46" class="face"/>${ticks}
      <line x1="50" y1="50" x2="50" y2="27" class="hh" transform="rotate(${h * 30} 50 50)"/>
      <line x1="50" y1="50" x2="50" y2="15" class="mh" transform="rotate(${m * 6} 50 50)"/>
      <line x1="50" y1="58" x2="50" y2="12" class="sh" transform="rotate(${s * 6} 50 50)"/>
      <circle cx="50" cy="50" r="2.6" class="pin"/></svg><span>${esc(shortDate)}</span></div>`;
  }
  if (style === 'minimal') {
    const p = clockParts(now, loc);
    return `<div class="wg wg-clock ck-minimal"><b>${esc(p.h)}<i>${esc(p.m)}</i></b><span>${esc(shortDate)}${p.ampm ? ' · ' + esc(p.ampm) : ''}</span></div>`;
  }
  if (style === 'flip') {
    const p = clockParts(now, loc);
    const card = (v) => `<em>${[...String(v).padStart(2, '0')].map(d => `<u>${esc(d)}</u>`).join('')}</em>`;
    return `<div class="wg wg-clock ck-flip"><div class="cards">${card(p.h)}<s>:</s>${card(p.m)}${p.ampm ? `<small>${esc(p.ampm)}</small>` : ''}</div><span>${esc(date)}</span></div>`;
  }
  if (style === 'lcd') {
    const p = clockParts(now, loc);
    const sec = String(now.getSeconds()).padStart(2, '0');
    return `<div class="wg wg-clock ck-lcd"><div class="lcd"><b>${esc(p.h.padStart(2, ' '))}<s>:</s>${esc(p.m)}</b><small>${sec}</small>${p.ampm ? `<small class="ap">${esc(p.ampm)}</small>` : ''}</div>
      <span>${esc(now.toLocaleDateString(loc, { weekday: 'short' }).toUpperCase())} ${esc(now.toLocaleDateString(loc, { month: '2-digit', day: '2-digit' }))}</span></div>`;
  }
  return `<div class="wg wg-clock"><b>${esc(time)}</b><span>${esc(date)}</span></div>`;
}
function widgetHTML(id) {
  const now = new Date(), loc = uiLocale();
  if (id === 'clock') return clockHTML(now, loc);
  if (id === 'weather') return weatherHTML();
  if (id === 'calendar') return calendarHTML(now, loc);
  if (id === 'notes') return notesHTML();
  return '';
}
function widgetBox() { return document.querySelector('#sbWidgets:not([hidden]), #wbar:not([hidden])'); }
function renderWidgets() {
  const sb = $('#sbWidgets'), bar = $('#wbar'), b = document.body; if (!sb || !bar) return;
  const list = (settings.widgets || []).filter(id => WIDGET_LIST.some(([w]) => w === id));
  const vertical = b.classList.contains('vtabs');
  // where they go: their own bar (other side, or the right when tabs are on top), or above / below the tabs
  const place = !list.length ? 'none' : !vertical || settings.widgetsPlace === 'side' ? 'side' : settings.widgetsPlace === 'above' ? 'above' : 'below';
  const inSidebar = (place === 'above' || place === 'below') && !b.classList.contains('sb-collapsed');
  b.classList.remove('wbar-left', 'wbar-right');
  if (place === 'side') b.classList.add('wbar-' + (vertical && b.classList.contains('vtabs-right') ? 'left' : 'right'));
  sb.classList.toggle('above', place === 'above');
  if (place === 'above') { if (sb.previousElementSibling !== $('#sbSpace')) $('#sbSpace').after(sb); }
  else if (sb.previousElementSibling !== $('#vtabs')) $('#vtabs').after(sb);
  const box = place === 'side' ? bar : inSidebar ? sb : null;
  const was = widgetBox();
  sb.hidden = box !== sb; bar.hidden = box !== bar;
  clearInterval(clockTimer); clockTimer = 0;
  if (!box) { clearInterval(wxTimer); wxTimer = 0; wxKey = ''; return; }
  // keep the note box (and its cursor) if you're typing in it
  const typing = was === box && document.activeElement && ['wgNote', 'wgAdd'].includes(document.activeElement.id);
  if (!typing) box.innerHTML = list.map(widgetHTML).join('');
  if (list.includes('clock') || list.includes('calendar')) {
    const secs = ['analog', 'lcd'].includes(settings.clockStyle);   // these show seconds
    let lastMin = -1;
    clockTimer = setInterval(() => {
      const now = new Date(), min = now.getMinutes();
      const ck = box.querySelector('.wg-clock');
      if (ck && (secs || min !== lastMin)) ck.outerHTML = widgetHTML('clock');
      if (min !== lastMin) { const cal = box.querySelector('.wg-cal'); if (cal && lastMin !== -1) cal.outerHTML = widgetHTML('calendar'); lastMin = min; }
    }, 1000);
  }
  const key = list.includes('weather') && settings.weatherPlace ? JSON.stringify([settings.weatherPlace, settings.tempUnit]) : '';
  if (key !== wxKey) { wxKey = key; wxData = null; clearInterval(wxTimer); wxTimer = 0; if (key) { loadWeather(); wxTimer = setInterval(loadWeather, 20 * 60 * 1000); } }
}
async function loadWeather() {
  try { wxData = await api.getWeather(); } catch { wxData = { error: 'offline' }; }
  const box = widgetBox(), el = box && box.querySelector('.wg-wx'); if (el) el.outerHTML = widgetHTML('weather');
}
{
  let noteTimer = 0;
  for (const el of [$('#sbWidgets'), $('#wbar')]) {
    el.addEventListener('input', (e) => {
      if (e.target.id !== 'wgNote') return;
      settings.widgetNote = e.target.value.replace(/^✓ /gm, '[x] ');   // ticked checklist items show as ✓
      clearTimeout(noteTimer); noteTimer = setTimeout(() => api.saveNote(settings.widgetNote), 400);
    });
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-wg-open]')) return api.send('openPage', 'settings');
      const ck = e.target.closest('[data-ck]'), rm = e.target.closest('[data-rm]');
      if (ck || rm) { const items = noteItems(); if (ck) { const it = items[+ck.dataset.ck]; if (it) it.done = !it.done; } else items.splice(+rm.dataset.rm, 1); saveItems(items); }
    });
    el.addEventListener('keydown', (e) => {
      if (e.target.id !== 'wgAdd' || e.key !== 'Enter') return;
      const text = e.target.value.replace(/\s+/g, ' ').trim(); if (!text) return;
      saveItems([...noteItems(), { done: false, text }]);
      const inp = widgetBox() && widgetBox().querySelector('#wgAdd'); if (inp) inp.focus();
    });
  }
}

// Skin: a gradient painted behind the whole frame (tab strip, toolbar, side bar). Bars become see-through
// washes over it; menus and settings stay solid (tinted) so text keeps its contrast. Private windows keep their purple.
const SKIN_VARS = ['--bg', '--bar', '--tab', '--tab-hover', '--field', '--line', '--panel', '--card'];
function applySkin(sk, theme) {
  const b = document.body, root = document.documentElement;
  b.classList.remove('skinned', 'skin-aero', 'aero-dark'); root.classList.remove('skinned'); root.style.removeProperty('--skin-grad');
  if (!sk || b.classList.contains('private')) return;
  for (const v of SKIN_VARS) b.style.removeProperty(v);
  const [c1, c2, c3] = sk.colors, light = theme === 'light';
  root.style.setProperty('--skin-grad', `linear-gradient(115deg, ${c1} 0%, ${c2} 55%, ${c3} 100%)`);
  root.classList.add('skinned'); b.classList.add('skinned');
  const set = (k, v) => b.style.setProperty(k, v);
  set('--bg', 'transparent');
  set('--bar', light ? 'rgba(255,255,255,.38)' : 'rgba(0,0,0,.20)');
  set('--tab', light ? 'rgba(255,255,255,.30)' : 'rgba(255,255,255,.07)');
  set('--tab-hover', light ? 'rgba(255,255,255,.50)' : 'rgba(255,255,255,.12)');
  set('--field', light ? 'rgba(255,255,255,.72)' : 'rgba(0,0,0,.28)');
  set('--line', light ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.10)');
  set('--panel', `color-mix(in srgb, ${c2} ${light ? 45 : 32}%, ${light ? '#f4f5f8' : '#14161b'})`);
  set('--card', `color-mix(in srgb, ${c2} ${light ? 30 : 22}%, ${light ? '#ffffff' : '#1f2229'})`);
  if (sk.style === 'aero') {        // Slick: glossy glass, tinted by the skin's last color
    b.classList.add('skin-aero'); b.classList.toggle('aero-dark', !light);
    set('--aero', c3);
    set('--bar', light ? 'rgba(255,255,255,.50)' : 'rgba(255,255,255,.06)');
    set('--tab', light ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.05)');
    set('--tab-hover', light ? 'rgba(255,255,255,.65)' : 'rgba(255,255,255,.12)');
    set('--field', light ? 'rgba(255,255,255,.85)' : 'rgba(0,0,0,.35)');
    set('--line', `color-mix(in srgb, ${c3} ${light ? 60 : 40}%, ${light ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.14)'})`);
    set('--panel', light ? `color-mix(in srgb, ${c3} 12%, #fbfcfe)` : `color-mix(in srgb, ${c3} 30%, #11161e)`);
    set('--card', light ? '#ffffff' : `color-mix(in srgb, ${c3} 22%, #1a2029)`);
  }
}
function skinSwatches(s) {
  const skins = s.skins || {}, cur = skins[s.skin] ? s.skin : 'none';
  return `<div class="skins">` + Object.entries(skins).map(([id, k]) =>
    `<button class="skin-opt ${cur === id ? 'on' : ''}" data-set="skin" data-val="${id}" title="${esc(k.name)}">
      <span class="skin-pv${k.style === 'aero' ? ' aero' + (k.mode === 'dark' ? ' dark' : '') : ''}" style="background:linear-gradient(115deg, ${k.colors.join(', ')})"><i style="background:${k.accent}"></i></span>${esc(k.name)}</button>`).join('') +
    `</div>`;
}

// A row of palette swatches plus a color wheel. data-pick says what it sets ("accent" or "space:<id>").
function colorPicker(pick, current, cls) {
  const custom = /^#[0-9a-f]{6}$/i.test(current || '');
  return Object.entries(PALETTE).map(([k, c]) =>
      `<button class="${cls} ${current === k ? 'on' : ''}" data-pick="${esc(pick)}" data-color="${k}" style="--c:${c}" title="${k[0].toUpperCase() + k.slice(1)}" aria-label="${k[0].toUpperCase() + k.slice(1)}"></button>`).join('') +
    `<label class="${cls} wheel ${custom ? 'on' : ''}" title="Pick any color" style="--c:${custom ? current : 'transparent'}"><input type="color" data-pick="${esc(pick)}" value="${custom ? current : colorHex(current)}" aria-label="Pick any color"></label>`;
}
const curSpace = () => (state.spaces || []).find(x => x.id === state.spaceId);
function renderSpaces() {
  const list = state.spaces || [], sp = curSpace();
  const on = !!sp && !state.isPrivate && state.blocks !== false;
  document.documentElement.style.setProperty('--space', on ? colorHex(sp.color) : 'transparent');
  document.body.classList.toggle('has-spaces', on);
  const btn = $('#spaceBtn');
  btn.hidden = !on;
  if (on) {
    btn.querySelector('span').textContent = sp.name; btn.querySelector('span').translate = false;
    btn.title = `${sp.name} · ${sp.profileName} profile — click to switch blocks (${navigator.platform.includes('Mac') ? '⌥⌘' : 'Ctrl+Alt+'}1–9)`;
  }
  $('#sbSpace').hidden = !on;
  if (on) $('#sbSpace').innerHTML = `<i></i><b translate="no">${esc(sp.name)}</b>${(state.profiles || []).length > 1 && sp.profileName !== sp.name ? `<span translate="no">${esc(sp.profileName)}</span>` : ''}<button class="sb-more" data-spmenu title="Block options — rename, color, profile, delete" aria-label="Block options">⋯</button>`;
  $('#sbSpaces').hidden = !on;
  if (on) $('#sbSpaces').innerHTML = list.map((x, i) => `<button class="sp-dot ${x.id === state.spaceId ? 'on' : ''}" data-space="${esc(x.id)}"
      style="--c:${colorHex(x.color)}" title="${esc(x.name)} (${esc(x.profileName)})${i < 9 ? ' — ' + (navigator.platform.includes('Mac') ? '⌥⌘' : 'Ctrl+Alt+') + (i + 1) : ''}">${esc((x.name || '?').trim().charAt(0).toUpperCase())}</button>`).join('')
    + '<button class="sp-dot sp-add" data-newspace title="Create a block">+</button>';
}
$('#spaceBtn').onclick = () => { closeOverlays(); api.send('spacePicker'); };
$('#spaceBtn').oncontextmenu = (e) => { e.preventDefault(); if (state.spaceId) api.send('spaceMenu', state.spaceId); };
$('#sbSpaces').addEventListener('click', (e) => {
  const b = e.target.closest('[data-space]'); if (b) { closeOverlays(); return api.send('switchSpace', b.dataset.space); }
  if (e.target.closest('[data-newspace]')) { closeOverlays(); api.send('newSpace'); }
});
$('#sbSpaces').addEventListener('contextmenu', (e) => { const b = e.target.closest('[data-space]'); if (b) { e.preventDefault(); api.send('spaceMenu', b.dataset.space); } });
$('#sbSpace').addEventListener('click', (e) => { if (e.target.closest('[data-spmenu]') && state.spaceId) api.send('spaceMenu', state.spaceId); });
$('#sbFolder').onclick = () => { closeOverlays(); api.send('newFolder', {}); };
$('#tabSearch').onclick = $('#sbSearch').onclick = () => { closeOverlays(); api.send('tabSearch'); };
$('#sbSpace').addEventListener('contextmenu', (e) => { e.preventDefault(); if (state.spaceId) api.send('spaceMenu', state.spaceId); });
// Two-finger swipe sideways on the tab list switches spaces, like Arc.
(() => {
  let acc = 0, lock = 0;
  $('#vtabs').addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.5 || (state.spaces || []).length < 2 || state.blocks === false) return;
    e.preventDefault();
    if (Date.now() < lock) return;
    acc += e.deltaX;
    if (Math.abs(acc) > 120) { api.send(acc > 0 ? 'nextSpace' : 'prevSpace'); acc = 0; lock = Date.now() + 600; }
  }, { passive: false });
})();

/* ---------------- tab strip & vertical tab bar ---------------- */
function bindTabList(el, vertical) {
  // Close / mute buttons act on a full click (works with mouse, trackpad, keyboard and accessibility tools).
  el.addEventListener('click', (e) => {
    const close = e.target.closest('[data-close]');
    const mute = e.target.closest('[data-mute]');
    if (close) { e.preventDefault(); e.stopPropagation(); api.send('closeTab', +close.dataset.close); return; }
    if (mute) { e.preventDefault(); e.stopPropagation(); api.send('toggleMute', +mute.dataset.mute); return; }
    const tab = e.target.closest('.tab');
    if (tab && +tab.dataset.id !== state.activeId) { closeOverlays(); api.send('activate', +tab.dataset.id); }
  });
  // Select a tab as soon as it's pressed (like Chrome); middle-click closes it.
  el.addEventListener('mousedown', (e) => {
    if (e.target.closest('[data-close], [data-mute]')) return;
    const tab = e.target.closest('.tab');
    if (!tab) return;
    if (e.button === 1) { e.preventDefault(); api.send('closeTab', +tab.dataset.id); return; }
    // Side tabs switch when you let go (so pressing to drag doesn't move focus to the page and cancel the drag).
    if (e.button === 0 && !vertical) { closeOverlays(); api.send('activate', +tab.dataset.id); }
  });
  el.addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); });
  el.addEventListener('contextmenu', (e) => {
    const tab = e.target.closest('.tab');
    if (tab) { e.preventDefault(); api.send('tabMenu', +tab.dataset.id); }
  });
  // drag tabs to reorder
  const dropIndex = (e) => {
    const els = [...el.querySelectorAll('.tab')];
    for (let i = 0; i < els.length; i++) {
      const r = els[i].getBoundingClientRect();
      const inRow = e.clientY >= r.top && e.clientY <= r.bottom;
      const before = vertical && !els[i].classList.contains('pinned')
        ? e.clientY < r.top + r.height / 2
        : (inRow ? e.clientX < r.left + r.width / 2 : e.clientY < r.top);
      if (before) return i;
    }
    return els.length;
  };
  if (vertical) {
    // Side tabs: press and drag tabs or folders with the mouse — reorder, drop into or out of a folder,
    // drop in the pinned area to pin, or onto a block button to move a tab to that block.
    el.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || e.target.closest('[data-close], [data-mute], [data-fmenu], .fname[contenteditable="true"]')) return;
      const tab = e.target.closest('.tab'), head = e.target.closest('.fhead');
      if (tab || head) e.preventDefault();   // no native image/text drag stealing the gesture
      if (tab) vDrag = { kind: 'tab', id: +tab.dataset.id, y0: e.clientY, x0: e.clientX, active: false, target: null };
      else if (head) vDrag = { kind: 'folder', id: head.dataset.fhead, y0: e.clientY, x0: e.clientX, active: false, target: null };
    });
    const clearMarks = () => {
      document.querySelectorAll('.drop-before, .drop-after, .drop-into, .drop-end').forEach(x => x.classList.remove('drop-before', 'drop-after', 'drop-into', 'drop-end'));
    };
    const dragEl = () => (vDrag.kind === 'tab' ? el.querySelector(`.tab[data-id="${vDrag.id}"]`) : el.querySelector(`.vfolder[data-folder="${CSS.escape(vDrag.id)}"]`));
    function findTarget(x, y) {
      const hit = document.elementFromPoint(x, y);
      if (!hit) return null;
      const dot = hit.closest('#sbSpaces [data-space]');
      if (dot && vDrag.kind === 'tab') return { type: 'space', spaceId: dot.dataset.space, mark: dot, cls: 'drop-into' };
      if (hit.closest('#sbSpace') && vDrag.kind === 'tab') return { type: 'tab', folderId: null, pinned: true, beforeId: null, mark: el.querySelector('.vpinned'), cls: 'drop-end' };
      if (!hit.closest('#vtabs')) return null;
      const sec = hit.closest('.vsec'), pinned = !!(sec && sec.dataset.sec === 'pinned');
      if (vDrag.kind === 'folder') {
        const fo = hit.closest('.vfolder');
        if (fo && fo.dataset.folder !== vDrag.id) {
          const r = fo.querySelector('.fhead').getBoundingClientRect();
          const before = y < r.top + r.height / 2;
          const list = [...fo.parentElement.querySelectorAll(':scope > .vfolder')].filter(n => n.dataset.folder !== vDrag.id);
          const nxt = before ? fo : list[list.indexOf(fo) + 1];
          return { type: 'folder', beforeFolderId: nxt ? nxt.dataset.folder : null, pinned: fo.closest('.vsec').dataset.sec === 'pinned', mark: fo, cls: before ? 'drop-before' : 'drop-after' };
        }
        return { type: 'folder', beforeFolderId: null, pinned: sec ? pinned : false, mark: sec || el.querySelector('.vtoday'), cls: 'drop-end' };
      }
      const head = hit.closest('.fhead'), empty = hit.closest('[data-fempty]');
      if (head) return { type: 'tab', folderId: head.dataset.fhead, beforeId: null, mark: head, cls: 'drop-into' };
      if (empty) return { type: 'tab', folderId: empty.dataset.fempty, beforeId: null, mark: empty, cls: 'drop-into' };
      const t = hit.closest('.tab');
      if (t && +t.dataset.id !== vDrag.id) {
        const r = t.getBoundingClientRect(), tile = t.classList.contains('pinned');
        const before = tile ? x < r.left + r.width / 2 : y < r.top + r.height / 2;
        const fo = t.closest('.vfolder');
        const group = [...t.parentElement.querySelectorAll(':scope > .tab')].filter(n => +n.dataset.id !== vDrag.id);
        const nxt = before ? t : group[group.indexOf(t) + 1];
        return { type: 'tab', folderId: fo ? fo.dataset.folder : null, pinned: fo ? undefined : tile || pinned, beforeId: nxt ? +nxt.dataset.id : null,
          mark: t, cls: before ? 'drop-before' : 'drop-after', tile };
      }
      if (sec) return { type: 'tab', folderId: null, pinned, beforeId: null, mark: sec, cls: 'drop-end' };
      return { type: 'tab', folderId: null, pinned: false, beforeId: null, mark: el.querySelector('.vtoday'), cls: 'drop-end' };
    }
    document.addEventListener('mousemove', (e) => {
      if (!vDrag) return;
      if (e.buttons === 0) return endDrag(e);   // button was released outside the window
      if (!vDrag.active) {
        if (Math.abs(e.clientY - vDrag.y0) < 5 && Math.abs(e.clientX - vDrag.x0) < 5) return;
        vDrag.active = true; document.body.classList.add('tab-dragging'); closeOverlays();
      }
      const node = dragEl(); if (!node) return;
      node.classList.add('dragging');
      node.style.transform = `translate(${e.clientX - vDrag.x0}px, ${e.clientY - vDrag.y0}px)`;
      clearMarks();
      // near the top of the list (or over the block name), show the "drop here to pin" area
      const top = el.getBoundingClientRect().top;
      document.body.classList.toggle('near-top', vDrag.kind === 'tab' && !el.querySelector('.vpinned:not(.empty)') && e.clientY < top + 6);
      vDrag.target = findTarget(e.clientX, e.clientY);
      if (vDrag.target && vDrag.target.mark) vDrag.target.mark.classList.add(vDrag.target.tile && vDrag.target.cls !== 'drop-into' ? vDrag.target.cls + '-x' : vDrag.target.cls);
      const box = el.getBoundingClientRect();
      if (e.clientY < box.top + 24) el.scrollTop -= 8; else if (e.clientY > box.bottom - 24) el.scrollTop += 8;
    });
    function endDrag(ev) {
      if (!vDrag) return;
      const d = vDrag; vDrag = null;
      if (d.active) justDragged = Date.now();
      document.body.classList.remove('tab-dragging', 'near-top'); clearMarks();
      document.querySelectorAll('.drop-before-x, .drop-after-x').forEach(x => x.classList.remove('drop-before-x', 'drop-after-x'));
      el.querySelectorAll('.dragging').forEach(t => { t.classList.remove('dragging'); t.style.transform = ''; });
      const g = d.active && d.target;
      if (g && g.type === 'space') api.send('tabToSpace', { id: d.id, spaceId: g.spaceId });
      else if (g && g.type === 'tab' && d.kind === 'tab') api.send('placeTab', { id: d.id, folderId: g.folderId, pinned: g.pinned, beforeId: g.beforeId });
      else if (g && g.type === 'folder' && d.kind === 'folder') api.send('moveFolder', { id: d.id, beforeFolderId: g.beforeFolderId, pinned: g.pinned });
      else if (!d.active && d.kind === 'folder') api.send('toggleFolder', d.id);   // a plain click opens/closes the folder
      else if (!d.active && d.kind === 'tab' && ev && ev.type === 'mouseup') { closeOverlays(); api.send('activate', d.id); }   // a plain click switches to the tab
      if (renderHeld) { renderHeld = false; renderTabs(); }
    }
    document.addEventListener('mouseup', endDrag);
    el.addEventListener('dragstart', (e) => e.preventDefault());
    el.addEventListener('click', (e) => {
      if (document.body.classList.contains('tab-dragging') || Date.now() - justDragged < 400) { e.stopPropagation(); return; }
      const m = e.target.closest('[data-fmenu]'); if (m) { e.stopPropagation(); api.send('folderMenu', m.dataset.fmenu); }
    }, true);
    el.addEventListener('contextmenu', (e) => { const h = e.target.closest('.fhead'); if (h) { e.preventDefault(); e.stopPropagation(); api.send('folderMenu', h.dataset.fhead); } }, true);
    el.addEventListener('dblclick', (e) => { const n = e.target.closest('.fname'); if (n) { e.preventDefault(); renameFolderInline(n.closest('.fhead').dataset.fhead); } });
    return;
  }
  el.addEventListener('dragstart', (e) => {
    const tab = e.target.closest('.tab');
    if (!tab) return;
    dragId = +tab.dataset.id; e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(dragId));
    tab.classList.add('dragging');
  });
  el.addEventListener('dragover', (e) => {
    if (dragId == null) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    if (vertical) {
      const els = [...el.querySelectorAll('.tab')], i = dropIndex(e);
      els.forEach((t, j) => t.classList.toggle('drop-before', j === i));
    }
  });
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    if (dragId == null) return;
    let to = dropIndex(e);
    const from = state.tabs.findIndex(t => t.id === dragId);
    if (from > -1 && to > from) to--;
    api.send('moveTab', { id: dragId, to });
    dragId = null;
  });
  el.addEventListener('dragend', () => {
    dragId = null;
    document.querySelectorAll('.tab.dragging, .tab.drop-before').forEach(t => t.classList.remove('dragging', 'drop-before'));
  });
}
let dragId = null;
bindTabList($('#tabs'), false);
bindTabList($('#vtabs'), true);
// Drag the edge of the vertical tab bar to resize it (double-click the edge to reset).
(() => {
  const h = $('#sbResize'); let w = null, raf = 0;
  const widthAt = (x) => Math.max(160, Math.min(480, Math.round(document.body.classList.contains('vtabs-right') ? window.innerWidth - x : x)));
  h.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault(); try { h.setPointerCapture(e.pointerId); } catch {} w = null;
    document.body.classList.add('sb-resizing'); closeOverlays();
  });
  document.addEventListener('pointermove', (e) => {
    if (!document.body.classList.contains('sb-resizing')) return;
    w = widthAt(e.clientX);
    document.documentElement.style.setProperty('--side-w', w + 'px');
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; api.send('sidebarWidth', w); });
  });
  const done = (e) => {
    if (!document.body.classList.contains('sb-resizing')) return;
    document.body.classList.remove('sb-resizing');
    try { h.releasePointerCapture(e.pointerId); } catch {}
    if (w != null) api.setSetting('verticalTabsWidth', w);
  };
  document.addEventListener('pointerup', done); document.addEventListener('pointercancel', done); window.addEventListener('blur', done);
  h.addEventListener('dblclick', () => { document.documentElement.style.setProperty('--side-w', '240px'); api.setSetting('verticalTabsWidth', 240); });
})();
$('#sbNew').onclick = () => { closeOverlays(); api.send('newTab'); };
$('#sbCollapse').onclick = () => api.send('toggleSidebar');
$('#newtab').onclick = () => { closeOverlays(); api.send('newTab'); };

/* ---------------- toolbar ---------------- */
$('#back').onclick = () => api.send('back');
$('#forward').onclick = () => api.send('forward');
$('#reload').onclick = () => api.send(active()?.loading ? 'stop' : 'reload');
$('#home').onclick = () => { closeOverlays(); api.send('home'); };
$('#star').onclick = () => api.send('toggleBookmark');
$('#translate').onclick = () => { closeOverlays(); api.send('translateMenu'); };
$('#reader').onclick = () => { closeOverlays(); api.send('reader'); };

// Split view: an accent ring around the active half, and a draggable divider between the two halves.
let splitBox = null;
api.on('split', (d) => {
  splitBox = d;
  const ring = $('#splitRing'), div = $('#splitDivider');
  ring.hidden = div.hidden = !d;
  if (!d) return;
  const ax = d.active === 0 ? d.x : d.x + d.lw + d.gap, aw = d.active === 0 ? d.lw : d.width - d.lw - d.gap;
  Object.assign(ring.style, { left: ax + 'px', top: d.top + 'px', width: aw + 'px', height: d.height + 'px' });
  Object.assign(div.style, { left: d.x + d.lw + 'px', top: d.top + 'px', width: d.gap + 'px', height: d.height + 'px' });
});
$('#splitDivider').addEventListener('mousedown', (e) => {
  if (!splitBox || e.button !== 0) return;
  e.preventDefault();
  let raf = 0;
  const move = (ev) => {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; api.send('splitRatio', (ev.clientX - splitBox.x - splitBox.gap / 2) / Math.max(1, splitBox.width - splitBox.gap)); });
  };
  const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); document.body.classList.remove('split-dragging'); };
  document.body.classList.add('split-dragging');
  window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
});
$('#splitDivider').addEventListener('dblclick', () => api.send('splitRatio', 0.5));
$('#shield').onclick = () => api.send('shieldMenu');
$('#dlBtn').onclick = () => togglePanel('downloads');
$('#menuBtn').onclick = () => {
  // Native menu: drawn by the OS above the page, so nothing gets hidden.
  const r = $('#menuBtn').getBoundingClientRect();
  if (api.showMenu) api.showMenu({ x: r.right - 230, y: r.bottom + 4 }); else toggleMenu();
};

const address = $('#address');
address.addEventListener('focus', () => { editingAddress = true; setTimeout(() => address.select(), 0); api.send('warmup'); });
let sugCount = 0, sugSel = -1, sugTimer = null;
function hideSuggestions() { sugCount = 0; sugSel = -1; api.send('suggestHide'); }
address.addEventListener('blur', () => {
  editingAddress = false; renderToolbar();
  setTimeout(hideSuggestions, 150);   // let a click on a suggestion land first
});
address.addEventListener('input', (e) => {
  clearTimeout(sugTimer);
  const inserting = !!e.inputType && e.inputType.startsWith('insert');   // no auto-complete while deleting
  sugTimer = setTimeout(async () => {
    const typed = address.value, r = $('#addressForm').getBoundingClientRect();
    const items = await api.suggest(typed, { x: r.left, width: r.width });
    sugCount = items.length; sugSel = -1;
    // Inline completion: "net" → "net|flix.com" with the added part selected, so typing on replaces it.
    const c = items[0] && items[0].complete;
    if (inserting && c && address.value === typed && document.activeElement === address &&
        address.selectionStart === typed.length && c.toLowerCase().startsWith(typed.toLowerCase()) && c.length > typed.length) {
      address.value = typed + c.slice(typed.length);
      address.setSelectionRange(typed.length, c.length);
    }
  }, 60);
});
address.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (sugCount) hideSuggestions(); else address.blur(); return; }
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && sugCount) {
    e.preventDefault();
    sugSel = e.key === 'ArrowDown' ? Math.min(sugCount - 1, sugSel + 1) : Math.max(-1, sugSel - 1);
    api.send('suggestSelect', sugSel);
  }
});
$('#addressForm').addEventListener('submit', (e) => {
  e.preventDefault();
  closeOverlays();
  if (sugCount && sugSel > -1) api.send('suggestPick', sugSel);
  else { api.send('navigate', address.value); hideSuggestions(); }
  sugCount = 0; sugSel = -1;
  address.blur();
});

$('#bookmarksBar').addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const b = e.target.closest('.bm');
  api.send('bookmarkMenu', b ? b.dataset.url : null);
});
$('#bookmarksBar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-url]');
  if (b) { closeOverlays(); api.send('navigate', b.dataset.url); }
});
$('#bookmarksBar').addEventListener('auxclick', (e) => {
  const b = e.target.closest('[data-url]');
  if (b && e.button === 1) api.send('newTab', b.dataset.url);
});

/* ---------------- find in page ---------------- */
const findInput = $('#findInput');
findInput.addEventListener('input', () => api.send('findText', findInput.value));
findInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') api.send('findNext', findInput.value);
  if (e.key === 'Escape') closeFind();
});
$('#findClose').onclick = closeFind;
function closeFind() {
  $('#findBar').hidden = true; findInput.value = ''; api.send('findText', '');
  document.body.classList.remove('finding'); api.send('findOpen', false);
}

/* ---------------- menu & panels ----------------
   The web page is a native view drawn above this UI, so while a menu or panel
   is open we ask the main process to hide it ('panel', true). */
function toggleMenu() {
  const m = $('#menu');
  if (m.hidden) { m.hidden = false; api.send('panel', true); }
  else closeOverlays();
}
$('#menu').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  $('#menu').hidden = true;
  if (b.dataset.panel) { api.send('panel', false); return api.send('openPage', b.dataset.panel); }
  if (b.dataset.panelDock) return openPanel(b.dataset.panelDock);
  api.send('panel', false);
  api.send(b.dataset.act);
});

function togglePanel(kind) { if (pageTabKind) return api.send('openPage', kind); panelKind === kind ? closeOverlays() : openPanel(kind); }

async function openPanel(kind) {
  if (panelKind !== kind) $('#panelSearch').value = '';
  panelKind = kind;
  $('#menu').hidden = true;
  $('#panel').hidden = false;
  $('#panelTitle').textContent = { history: 'History', bookmarks: 'Bookmarks', downloads: 'Downloads', settings: 'Settings', extensions: 'Extensions', about: 'About Open Page', report: 'Report a Problem', ai: 'AI Assistant' }[kind];
  $('#panelClear').hidden = kind !== 'history';
  $('#panelSearch').hidden = ['downloads', 'extensions', 'about', 'report', 'ai'].includes(kind);
  document.body.classList.toggle('pk-ai', kind === 'ai');
  $('#panelSearch').placeholder = kind === 'settings' ? 'Search settings' : 'Search';
  document.body.classList.toggle('pk-settings', kind === 'settings');
  api.send('panel', true);
  if (kind === 'extensions') { extList = await api.getExtensions(); return renderExtensions(); }
  if (kind === 'about') { settingsMeta = await api.getSettings(); renderAbout(); aboutAutoCheck(); return; }
  if (kind === 'report') { reportInfo = await api.reportInfo(); reportSent = false; return renderReport(); }
  if (kind === 'settings') { settingsMeta = await api.getSettings(); applySettings(settingsMeta.settings); aboutAutoCheck(); return; }
  if (kind === 'ai') { renderAI(); const q = $('#aiQ'); if (q) setTimeout(() => q.focus(), 50); return; }
  panelData = await api.getData();
  renderPanel();
}
let panelData = { history: [], bookmarks: [] };

function closeOverlays() {
  const wasOpen = !$('#menu').hidden || !$('#panel').hidden;
  $('#menu').hidden = true; $('#panel').hidden = true; panelKind = null; $('#panelSearch').value = '';
  if (wasOpen) api.send('panel', false);
}
$('#panelClose').onclick = () => { if (pageTabKind) api.send('closeTab'); else closeOverlays(); };
$('#panelSearch').addEventListener('input', () => panelKind === 'settings' ? filterSettings() : renderPanel());
$('#panelSearch').addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#panelSearch').value) { e.stopPropagation(); $('#panelSearch').value = ''; $('#panelSearch').dispatchEvent(new Event('input')); } });
$('#panelClear').onclick = () => {
  const b = $('#panelClear');
  if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Click again to clear all'; b.classList.add('danger'); setTimeout(() => { b.dataset.sure = ''; b.textContent = 'Clear history'; b.classList.remove('danger'); }, 3000); return; }
  b.dataset.sure = ''; b.textContent = 'Clear history'; b.classList.remove('danger');
  api.send('clearHistory');
  panelData.history = [];
  renderPanel();
};

/* ---------------- AI assistant panel ---------------- */
// Talks to the person's own AI provider through the main process (which holds the key).
const AI_PROVIDERS = [['openai', 'OpenAI'], ['anthropic', 'Anthropic (Claude)'], ['gemini', 'Google Gemini'], ['custom', 'Other (OpenAI-compatible)']];
const AI_KEY_LINKS = { openai: 'https://platform.openai.com/api-keys', anthropic: 'https://console.anthropic.com/settings/keys', gemini: 'https://aistudio.google.com/apikey' };
const AI_ACTIONS = [['summarize', 'Summarize page'], ['keypoints', 'Key points'], ['simplify', 'Explain simply'], ['explain', 'Explain selection'], ['translate', 'Translate']];
let aiChatLog = [], aiBusy = false, aiUsePage = true;
const aiReady = () => settings.aiProvider && settings.aiProvider !== 'none' && settings.aiModel && (settings.aiHasKey || settings.aiProvider === 'custom');
// Small, safe markdown: escape first, then bold, inline code, code blocks, bullets and paragraphs.
function aiMarkdown(t) {
  const blocks = String(t || '').split(/```/);
  return blocks.map((b, i) => {
    if (i % 2) return `<pre><code>${esc(b.replace(/^[a-z0-9+-]*\n/i, ''))}</code></pre>`;
    let h = esc(b).replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/^#{1,6} (.+)$/gm, '<b>$1</b>');
    h = h.split(/\n{2,}/).map(p => {
      const lines = p.split('\n');
      if (lines.every(l => /^\s*([-*•]|\d+[.)])\s+/.test(l) || !l.trim())) return '<ul>' + lines.filter(l => l.trim()).map(l => `<li>${l.replace(/^\s*([-*•]|\d+[.)])\s+/, '')}</li>`).join('') + '</ul>';
      return `<p>${lines.join('<br>')}</p>`;
    }).join('');
    return h;
  }).join('');
}
function aiSetupHTML() {
  const p = settings.aiProvider && settings.aiProvider !== 'none' ? settings.aiProvider : 'openai';
  return `<div class="ai-setup">
    <div class="ai-hero"><svg viewBox="0 0 24 24" class="ai-spark"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/></svg>
      <b>${esc(tr$('Connect your AI'))}</b><span>${esc(tr$('Use your own API key. Open Page sends page text to your provider only when you ask about a page.'))}</span></div>
    <label class="ai-f">${esc(tr$('Provider'))}<select class="sel" id="aiProv">${AI_PROVIDERS.map(([v, l]) => `<option value="${v}" ${p === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
    ${p === 'custom' ? `<label class="ai-f">${esc(tr$('Server address'))}<input class="txt" id="aiUrl" placeholder="http://localhost:11434/v1" value="${esc(settings.aiBaseUrl || '')}"></label>` : ''}
    <label class="ai-f">${esc(tr$('API key'))}${p === 'custom' ? ` <i>(${esc(tr$('optional'))})</i>` : ''}
      <input class="txt" id="aiKey" type="password" autocomplete="off" spellcheck="false" placeholder="${settings.aiHasKey ? '•••••••• ' + esc(tr$('saved')) : esc(tr$('Paste your key'))}"></label>
    ${AI_KEY_LINKS[p] ? `<a href="#" class="ai-link" data-open-url="${AI_KEY_LINKS[p]}">${esc(tr$('Get an API key'))} ↗</a>` : ''}
    <label class="ai-f">${esc(tr$('Model'))}<div class="ai-model"><input class="txt" id="aiModel" list="aiModels" placeholder="${esc(tr$('Choose or type a model'))}" value="${esc(settings.aiModel || '')}">
      <button class="ghost" id="aiLoad">${esc(tr$('Load models'))}</button></div><datalist id="aiModels"></datalist></label>
    <div class="ai-row"><button class="btn" id="aiSave">${esc(tr$('Save'))}</button>${settings.aiHasKey ? `<button class="ghost danger" id="aiForget">${esc(tr$('Remove key'))}</button>` : ''}</div>
    <p class="ai-fine">${esc(tr$('Your key is encrypted with your computer’s keychain and is never shown to websites.'))}</p></div>`;
}
function renderAI(force) {
  if (panelKind !== 'ai') return;
  const body = $('#panelBody');
  if (!aiReady() || force === 'setup') { body.innerHTML = aiSetupHTML(); return; }
  const prov = (AI_PROVIDERS.find(([v]) => v === settings.aiProvider) || [, ''])[1];
  const log = aiChatLog.map(m => m.role === 'user'
    ? `<div class="ai-msg me">${esc(m.label || m.content)}</div>`
    : `<div class="ai-msg bot ${m.error ? 'err' : ''}">${m.error ? esc(m.content) : aiMarkdown(m.content)}${m.error ? '' : `<button class="ai-copy" data-aicopy="${aiChatLog.indexOf(m)}" title="${esc(tr$('Copy'))}">⧉</button>`}</div>`).join('');
  body.innerHTML = `<div class="ai">
    <div class="ai-acts">${AI_ACTIONS.map(([a, l]) => `<button class="chip" data-aiact="${a}" ${aiBusy ? 'disabled' : ''}>${esc(tr$(l))}</button>`).join('')}</div>
    <div class="ai-log" id="aiLog">${log || `<div class="ai-empty">${esc(tr$('Ask anything about this page, or pick an action above. Select text on the page first to explain or translate just that part.'))}</div>`}
      ${aiBusy ? `<div class="ai-msg bot busy"><i></i><i></i><i></i><button class="ghost sm" id="aiStop">${esc(tr$('Stop'))}</button></div>` : ''}</div>
    <form class="ai-ask" id="aiForm"><textarea id="aiQ" rows="2" placeholder="${esc(tr$('Ask about this page…'))}" ${aiBusy ? 'disabled' : ''}></textarea><button class="btn" ${aiBusy ? 'disabled' : ''}>${esc(tr$('Send'))}</button></form>
    <div class="ai-foot"><label><input type="checkbox" id="aiUsePage" ${aiUsePage ? 'checked' : ''}> ${esc(tr$('Include this page'))}</label>
      <span>${esc(prov)} · ${esc(settings.aiModel)}</span><button class="ghost sm" id="aiNew">${esc(tr$('New chat'))}</button><button class="ghost sm" id="aiCfg">${esc(tr$('Setup'))}</button></div></div>`;
  const lg = $('#aiLog'); if (lg) lg.scrollTop = lg.scrollHeight;
}
const AI_ERRORS = { setup: 'Set up the assistant first.', nokey: 'Add your API key first.', nomodel: 'Choose a model first.', stopped: 'Stopped.', empty: 'Type a question first.' };
async function aiSend(req, label) {
  if (aiBusy) return;
  const history = aiChatLog.filter(m => !m.error).map(m => ({ role: m.role, content: m.content }));
  aiChatLog.push({ role: 'user', content: req.question || label, label });
  aiBusy = true; renderAI();
  let r;
  try { r = await api.aiAsk({ ...req, history, usePage: aiUsePage }); } catch (e) { r = { ok: false, error: e.message }; }
  aiBusy = false;
  if (r && r.ok) aiChatLog.push({ role: 'assistant', content: r.text || tr$('(No answer)') });
  else {
    const st = r && r.status, raw = (r && r.error) || 'error';
    const msg = AI_ERRORS[raw] ? tr$(AI_ERRORS[raw]) : st === 401 || st === 403 ? tr$('Your API key was refused. Check it in Setup.') : st === 404 ? tr$('Model not found. Pick another in Setup.') : st === 429 ? tr$('Rate limit or quota reached at your provider. Try again later.') : tr$('Couldn’t reach your AI provider.') + ' ' + String(raw).slice(0, 180);
    aiChatLog.push({ role: 'assistant', content: msg, error: true });
  }
  renderAI();
  const q = $('#aiQ'); if (q) q.focus();
}
api.on('aiRun', (req) => { if (!req) return; const run = () => panelKind === 'ai' && aiReady() ? aiSend({ action: req.action, text: req.text }, (AI_ACTIONS.find(([a]) => a === req.action) || [, req.action])[1] + (req.text ? ': “' + req.text.slice(0, 80) + (req.text.length > 80 ? '…' : '') + '”' : '')) : renderAI(); setTimeout(run, 50); });
$('#panelBody').addEventListener('click', async (e) => {
  const t = e.target;
  if (panelKind === 'settings') {
    const da = t.closest('[data-devact]'); if (da) return api.send(da.dataset.devact);
    if (t.id === 'devRestart') return api.send('relaunch');
    if (t.id === 'aiOpenBtn') return api.send('aiPanel');
    if (t.id === 'aiOffBtn') { await api.aiSetKey(''); await api.setSetting('aiProvider', 'none'); await api.setSetting('aiModel', ''); aiChatLog = []; return toast(tr$('AI assistant turned off')); }
    return;
  }
  if (panelKind !== 'ai') return;
  const act = t.closest('[data-aiact]'); if (act) { const l = (AI_ACTIONS.find(([a]) => a === act.dataset.aiact) || [, ''])[1]; return aiSend({ action: act.dataset.aiact }, tr$(l)); }
  const cp = t.closest('[data-aicopy]'); if (cp) { const m = aiChatLog[+cp.dataset.aicopy]; if (m) { navigator.clipboard.writeText(m.content).catch(() => {}); toast(tr$('Copied')); } return; }
  const link = t.closest('[data-open-url]'); if (link) { e.preventDefault(); return api.send('newTab', link.dataset.openUrl); }
  if (t.id === 'aiStop') return api.send('aiStop');
  if (t.id === 'aiNew') { aiChatLog = []; return renderAI(); }
  if (t.id === 'aiCfg') return renderAI('setup');
  if (t.id === 'aiForget') { await api.aiSetKey(''); settings.aiHasKey = false; toast(tr$('API key removed')); return renderAI('setup'); }
  if (t.id === 'aiLoad') {
    e.preventDefault();
    await aiSaveForm(false);
    t.disabled = true; t.textContent = tr$('Loading…');
    const r = await api.aiModels();
    t.disabled = false; t.textContent = tr$('Load models');
    if (!r || !r.ok) return toast(r && (r.status === 401 || r.status === 403) ? tr$('Your API key was refused') : tr$('Couldn’t load models'));
    $('#aiModels').innerHTML = r.models.map(m => `<option value="${esc(m)}">`).join('');
    const inp = $('#aiModel'); if (inp && !inp.value && r.models[0]) inp.value = r.models[0];
    toast(r.models.length + ' ' + tr$('models found')); if (inp) { inp.focus(); inp.select(); }
    return;
  }
  if (t.id === 'aiSave') { e.preventDefault(); if (await aiSaveForm(true)) renderAI(); }
});
async function aiSaveForm(needAll) {
  const prov = $('#aiProv') && $('#aiProv').value, key = $('#aiKey') && $('#aiKey').value.trim(), model = $('#aiModel') && $('#aiModel').value.trim(), url = $('#aiUrl') && $('#aiUrl').value.trim();
  if (prov) { await api.setSetting('aiProvider', prov); settings.aiProvider = prov; }
  if (url !== undefined && url !== null && $('#aiUrl')) { if (!(await api.setSetting('aiBaseUrl', url)) && url) { toast(tr$('Enter a server address starting with http:// or https://')); return false; } settings.aiBaseUrl = url; }
  if (key) { const r = await api.aiSetKey(key); if (!r || !r.ok) { toast(r && r.error === 'nokeychain' ? tr$('Your system keychain isn’t available, so the key can’t be stored safely.') : tr$('That key doesn’t look right')); return false; } settings.aiHasKey = true; $('#aiKey').value = ''; }
  if (model !== undefined && $('#aiModel')) { await api.setSetting('aiModel', model); settings.aiModel = model; }
  if (needAll) {
    if (prov !== 'custom' && !settings.aiHasKey) { toast(tr$('Add your API key')); return false; }
    if (prov === 'custom' && !settings.aiBaseUrl) { toast(tr$('Add your server address')); return false; }
    if (!settings.aiModel) { toast(tr$('Choose a model (Load models lists them)')); return false; }
    toast(tr$('AI assistant is ready'));
  }
  return true;
}
$('#panelBody').addEventListener('change', (e) => {
  if (panelKind !== 'ai') return;
  if (e.target.id === 'aiProv') { aiSaveForm(false).then(() => renderAI('setup')); }
  if (e.target.id === 'aiUsePage') aiUsePage = e.target.checked;
});
$('#panelBody').addEventListener('submit', (e) => {
  if (panelKind !== 'ai' || e.target.id !== 'aiForm') return;
  e.preventDefault();
  const q = $('#aiQ').value.trim(); if (q) aiSend({ question: q }, q);
});
$('#panelBody').addEventListener('keydown', (e) => {
  if (panelKind === 'ai' && e.target.id === 'aiQ' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#aiForm').requestSubmit(); }
});
$('#aiBtn').onclick = () => togglePanel('ai');

const fmtSize = (b) => !b ? '' : b < 1e6 ? (b / 1e3).toFixed(0) + ' KB' : b < 1e9 ? (b / 1e6).toFixed(1) + ' MB' : (b / 1e9).toFixed(2) + ' GB';

function renderPanel() {
  const q = $('#panelSearch').value.toLowerCase();
  const match = (x) => !q || (x.title || '').toLowerCase().includes(q) || x.url.toLowerCase().includes(q);
  const body = $('#panelBody');

  if (panelKind === 'history') {
    const items = panelData.history.filter(match);
    if (!items.length) { body.innerHTML = '<div class="empty">No history yet</div>'; return; }
    let html = '', lastDay = '';
    for (const h of items) {
      const d = new Date(h.time);
      const day = d.toDateString() === new Date().toDateString() ? 'Today' : d.toLocaleDateString(document.documentElement.lang || undefined, { weekday: 'long', month: 'short', day: 'numeric' });
      if (day !== lastDay) { html += `<div class="day">${day}<button class="act sm" data-delday="${esc(d.toDateString())}">Delete this day</button></div>`; lastDay = day; }
      html += `<div class="row hist"><span class="time">${d.toLocaleTimeString(document.documentElement.lang || [], { hour: 'numeric', minute: '2-digit' })}</span>
        <img src="${esc(faviconFor(h.url))}" width="16" height="16">
        <div class="main" data-open="${esc(h.url)}" translate="no"><div class="t">${esc(h.title)}</div><div class="u">${esc(h.url)}</div></div>
        <button class="act x" title="Remove from history" data-delhist="${esc(h.url)}" data-time="${h.time}">✕</button></div>`;
    }
    body.innerHTML = html;
  }

  if (panelKind === 'bookmarks') {
    const all = state.bookmarks || [], items = all.filter(match);
    const cur = (state.tabs || []).find(t => t.id === state.activeId);
    const canAddCur = cur && /^https?:/.test(cur.url || '') && !all.some(b => b.url === cur.url);
    let html = `<div class="bm-tools"><button class="btn" data-bmadd>+ Add bookmark</button>
      ${canAddCur ? `<button class="ghost" data-bmcur>Bookmark current page</button>` : ''}
      <span class="hint">${all.length} bookmark${all.length === 1 ? '' : 's'} · shown on the bookmarks bar in this order</span></div>`;
    html += items.length ? items.map((b) => {
      const i = all.indexOf(b);
      return `<div class="row bm-row" data-url="${esc(b.url)}">
        <img src="${esc(faviconFor(b.url))}" width="16" height="16">
        <div class="main" data-open="${esc(b.url)}" translate="no"><div class="t">${esc(b.title)}</div><div class="u">${esc(b.url)}</div></div>
        <button class="act x" title="Move up" data-bmmove="-1" ${i === 0 || q ? 'disabled' : ''}>↑</button>
        <button class="act x" title="Move down" data-bmmove="1" ${i === all.length - 1 || q ? 'disabled' : ''}>↓</button>
        <button class="act" data-bmedit>Edit</button>
        <button class="act danger" data-unbookmark="${esc(b.url)}">Delete</button></div>`;
    }).join('') : `<div class="empty">${q ? 'No matching bookmarks' : 'No bookmarks yet. Add one above, or press ' + (api.platform === 'darwin' ? '⌘D' : 'Ctrl+D') + ' on any page.'}</div>`;
    body.innerHTML = html;
  }

  if (panelKind === 'downloads') {
    body.innerHTML = downloads.length ? downloads.map(d => {
      const pct = d.total ? Math.round(d.received / d.total * 100) : 0;
      const status = d.state === 'progressing' ? `${fmtSize(d.received)} of ${fmtSize(d.total) || '?'}`
        : d.state === 'completed' ? fmtSize(d.received) : d.state === 'cancelled' ? 'Cancelled' : 'Failed';
      return `<div class="row"><div class="main" ${d.state === 'completed' ? `data-file="${d.id}"` : ''}>
          <div class="t" translate="no">${esc(d.name)}</div><div class="u">${status}</div>
          ${d.state === 'progressing' ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ''}</div>
          ${d.state === 'completed' ? `<button class="act" data-show="${d.id}">Show in folder</button>` : ''}</div>`;
    }).join('') : '<div class="empty">No downloads this session</div>';
  }
}

$('#panelBody').addEventListener('click', (e) => {
  const open = e.target.closest('[data-open]');
  const un = e.target.closest('[data-unbookmark]');
  const file = e.target.closest('[data-file]');
  const show = e.target.closest('[data-show]');
  if (un) return api.send('removeBookmark', un.dataset.unbookmark);
  const dh = e.target.closest('[data-delhist]');
  if (dh) {
    api.send('removeHistory', [{ url: dh.dataset.delhist, time: Number(dh.dataset.time) }]);
    panelData.history = panelData.history.filter(h => !(h.url === dh.dataset.delhist && h.time === Number(dh.dataset.time)));
    return renderPanel();
  }
  const dd = e.target.closest('[data-delday]');
  if (dd) {
    const gone = panelData.history.filter(h => new Date(h.time).toDateString() === dd.dataset.delday);
    api.send('removeHistory', gone.map(h => ({ url: h.url, time: h.time })));
    panelData.history = panelData.history.filter(h => !gone.includes(h));
    return renderPanel();
  }
  if (e.target.closest('[data-bmadd]')) return bookmarkForm(null);
  if (e.target.closest('[data-bmcur]')) { const cur = state.tabs.find(t => t.id === state.activeId); return bookmarkForm(null, cur && { url: cur.url, title: cur.title }); }
  const ed = e.target.closest('[data-bmedit]');
  if (ed) { const url = ed.closest('[data-url]').dataset.url; return bookmarkForm(url, state.bookmarks.find(b => b.url === url)); }
  const mv = e.target.closest('[data-bmmove]');
  if (mv) return api.send('moveBookmark', { url: mv.closest('[data-url]').dataset.url, delta: Number(mv.dataset.bmmove) });
  if (e.target.closest('[data-bmcancel]')) return renderPanel();
  if (e.target.closest('[data-bmsave]')) return saveBookmarkForm();
  if (show) return api.send('showDownload', +show.dataset.show);
  if (file) return api.send('openDownload', +file.dataset.file);
  if (open) { const url = open.dataset.open; closeOverlays(); api.send('navigate', url); }
});

/* ---------------- keyboard shortcuts while the UI has focus ---------------- */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && (!$('#menu').hidden || !$('#panel').hidden)) return closeOverlays();
  const mod = e.ctrlKey || e.metaKey;
  if (mod || e.altKey || e.key === 'F5' || e.key === 'F12') {
    // let the text fields keep normal editing shortcuts
    if (mod && ['a', 'c', 'v', 'x', 'z', 'y'].includes(e.key.toLowerCase())) return;
    api.key({ type: 'keyDown', key: e.key, control: e.ctrlKey, meta: e.metaKey, shift: e.shiftKey, alt: e.altKey });
  }
});

// broken favicons: hide instead of showing a broken-image icon (CSP forbids inline onerror)
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);

/* ---------------- Settings ---------------- */
let settingsMeta = null;
const THEMES = [
  ['dark', 'Dark'], ['light', 'Light'], ['glass', 'Liquid Glass'], ['system', 'Match System']
];
const toggle = (key, on) => `<label class="switch"><input type="checkbox" data-bool="${key}" ${on ? 'checked' : ''}><i></i></label>`;
const seg = (key, opts, val) => `<div class="seg">${opts.map(([v, l]) =>
  `<button data-set="${key}" data-val="${v}" class="${String(val) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
const set = (title, desc, control, cls = '') =>
  `<div class="set ${cls}"><div class="lbl"><b>${title}</b>${desc ? `<span>${desc}</span>` : ''}</div>${control}</div>`;

function renderSettings() {
  if (!settingsMeta) return;
  const s = settings, info = settingsMeta.info, engines = settingsMeta.engines;
  const body = $('#panelBody');
  const scroll = body.scrollTop;
  const glassNote = s.platform === 'linux'
    ? 'Linux has no native window blur, so Liquid Glass uses a painted backdrop.'
    : s.platform === 'win32' ? 'Uses Windows 11 Acrylic blur. Older Windows versions show a painted backdrop.'
    : 'Uses native macOS window blur, so your desktop shows through.';

  body.innerHTML = `<div class="settings">
    <h3 id="secUpdates">Updates</h3>
    <div class="card ab-card set-upd">
      ${updateStatusHTML(settingsMeta.update || {})}
      <div class="ab-sub" style="margin:10px 0 0 42px">Version ${esc(info.version || '')} · <a href="#" data-open-about>About Open Page</a></div>
      <div class="set" style="padding:12px 0 0 42px;border:0"><div class="lbl"><b>Download updates automatically</b><span>Off: Open Page tells you when an update is available and waits for you to click Update. On: it downloads in the background, and you still choose when to relaunch.</span></div>${toggle('autoUpdate', s.autoUpdate)}</div>
    </div>

    <h3 id="secLanguage">Language</h3>
    <div class="card">
      ${set('Browser language', 'Menus, settings and Open Page’s own pages. Websites are also asked for this language.',
        `<select class="sel" data-select="language" translate="no">${[['auto', `${window.opT ? window.opT('Automatic') : 'Automatic'} (${(settingsMeta.languages || {})[settingsMeta.systemLanguage] || 'English'})`], ...Object.entries(settingsMeta.languages || { en: 'English' })].map(([v, l]) =>
          `<option value="${v}" ${(s.language || 'auto') === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`)}
      ${set('Offer to translate pages', 'Show the translate button in the address bar on pages written in another language.', toggle('offerTranslate', s.offerTranslate !== false))}
      ${(s.autoTranslate || []).length ? `<div class="set col"><div class="lbl"><b>Always translated</b><span>Pages in these languages are translated automatically.</span></div>
        <div class="allow-list">${(s.autoTranslate || []).map(c => `<div class="allow-row"><span translate="no">${esc(langLabel(c))}</span><button class="ghost small" data-unautotr="${esc(c)}">Remove</button></div>`).join('')}</div></div>` : ''}
    </div>

    <h3>Appearance</h3>
    <div class="card">
      <div class="set col"><div class="lbl"><b>Theme</b></div>
        <div class="themes">${THEMES.map(([v, l]) => `<button class="theme-opt ${s.theme === v && !(s.skins || {})[s.skin] ? 'on' : ''}" data-set="theme" data-val="${v}">
          <div class="pv pv-${v}"></div>${l}</button>`).join('')}</div>
      </div>
      <div class="set col"><div class="lbl"><b>Skins</b><span>Color the whole browser with a gradient. Pick a theme above to go back to plain colors.</span></div>
        ${skinSwatches(s)}
      </div>
      ${s.theme === 'glass' && !(s.skins || {})[s.skin] ? set('Glass style', glassNote,
        seg('glassStyle', [['clear', 'Clear'], ['frosted', 'Frosted'], ['tinted', 'Tinted']], s.glassStyle)) : ''}
      ${set('Tab layout', 'Show tabs across the top, or as a vertical list on the left or right.',
        seg('tabLayout', [['top', 'Top'], ['left', 'Left'], ['right', 'Right']], s.tabLayout || 'top'))}
      ${s.tabLayout === 'left' || s.tabLayout === 'right' ? set('Vertical tab width', 'Or drag the edge of the tab list with your mouse. Double-click the edge to reset.',
        seg('verticalTabsWidth', [[200, 'Narrow'], [240, 'Medium'], [300, 'Wide']], Number(s.verticalTabsWidth) || 240)) +
        set('Icons only', 'Collapse the tab list to just site icons. Shortcut: ⌘⇧E / Ctrl+Shift+E.', toggle('verticalTabsCollapsed', s.verticalTabsCollapsed)) : ''}
      ${set('Widgets', 'Clock, weather, calendar and notes in a side bar. Weather uses Open-Meteo: only your city’s location is sent, and only while Weather is on.',
        `<div class="wg-picks">${WIDGET_LIST.map(([id, l]) => `<label class="wg-pick"><input type="checkbox" data-widget="${id}" ${(s.widgets || []).includes(id) ? 'checked' : ''}> ${l}</label>`).join('')}</div>`)}
      ${(s.widgets || []).includes('clock') ? set('Clock style', '', seg('clockStyle', CLOCK_STYLES, s.clockStyle || 'digital')) : ''}
      ${(s.widgets || []).includes('weather') ? set('Weather style', '', seg('weatherStyle', WEATHER_STYLES, s.weatherStyle || 'card')) : ''}
      ${(s.widgets || []).includes('calendar') ? set('Calendar style', '', seg('calendarStyle', CALENDAR_STYLES, s.calendarStyle || 'month')) : ''}
      ${(s.widgets || []).includes('notes') ? set('Notes style', '', seg('notesStyle', NOTES_STYLES, s.notesStyle || 'plain')) : ''}
      ${(s.widgets || []).length ? set('Where widgets go', s.tabLayout === 'left' || s.tabLayout === 'right'
          ? 'Above or below your tabs, or in their own bar on the other side, so both sides are open.' : 'With tabs on top, widgets get their own bar on the right. Put tabs on the left or right for more choices.',
        s.tabLayout === 'left' || s.tabLayout === 'right' ? seg('widgetsPlace', [['above', 'Above tabs'], ['below', 'Below tabs'], ['side', 'Other side']], s.widgetsPlace || 'below') : '') : ''}
      ${(s.widgets || []).includes('weather') ? set('Weather city', s.weatherPlace ? esc(s.weatherPlace.name) : 'Type a city, then press Enter.',
          `<input class="txt" id="wxCity" placeholder="City" value="${esc(s.weatherPlace ? s.weatherPlace.name.split(',')[0] : '')}">`) +
        set('Temperature', '', seg('tempUnit', [['auto', 'Automatic'], ['c', '°C'], ['f', '°F']], s.tempUnit || 'auto')) : ''}
      ${(s.skins || {})[s.skin] ? '' : set('Browser color', 'Color the whole browser — toolbar, tabs, side bar and menus. Pick a color or use the wheel for any color.',
        `<div class="swatches"><button class="sw none ${!s.browserColor || s.browserColor === 'none' ? 'on' : ''}" data-pick="browser" data-color="none" title="No color" aria-label="No color"></button>${colorPicker('browser', s.browserColor === 'none' ? '' : s.browserColor, 'sw')}</div>`)}
      ${!(s.skins || {})[s.skin] && s.browserColor && s.browserColor !== 'none' ? set('Browser color strength', '',
        seg('browserTint', [['soft', 'Soft'], ['medium', 'Medium'], ['strong', 'Strong'], ['bold', 'Bold']], s.browserTint || 'medium')) : ''}
      ${set('Accent color', 'Used for highlights, toggles and the active address bar.',
        `<div class="swatches">${colorPicker('accent', s.accent, 'sw')}</div>`)}
      ${s.tabLayout === 'left' || s.tabLayout === 'right' ? set('Side bar tint', 'How much of the block color shows in the side tab list. Change a block’s color under Blocks &amp; profiles, or from its ⋯ menu.',
        seg('sidebarTint', [['off', 'None'], ['soft', 'Soft'], ['normal', 'Medium'], ['strong', 'Strong']], s.sidebarTint || 'normal')) : ''}
      ${set('Show bookmarks bar', '', toggle('showBookmarks', s.showBookmarks))}
    </div>

    ${state.spaces && state.spaces.length ? spacesSettingsHTML() : ''}

    <h3>Search &amp; start</h3>
    <div class="card">
      ${set('Default browser', settingsMeta.defaultBrowser ? 'Open Page is your default browser.' : 'Open links from other apps in Open Page.',
        settingsMeta.defaultBrowser ? '<span class="note">✓ Default</span>' : '<button class="btn" id="defaultBtn">Make default</button>')}
      ${set('Search engine', 'Used by the address bar and the start page.',
        `<select class="sel" data-select="search">${Object.entries(engines).map(([k, n]) =>
          `<option value="${k}" ${s.search === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`)}
      ${set('New tabs open', 'What you see when you press + or ⌘T / Ctrl+T.',
        seg('newTabPage', [['start', 'Start page'], ['blank', 'Blank page'], ['home', 'Home page']], s.newTabPage || 'start'))}
      ${set('Home page', 'Opens when Open Page starts and when you press the Home button. Leave empty to use the start page.',
        `<input class="txt" data-text="homepage" placeholder="Open Page start page" value="${esc(s.homepage || '')}">`)}
      ${set('Hide Google’s homepage sidebar', 'Removes the narrow strip down the left of google.com (logo, edit and settings buttons). Search results aren’t affected.',
        toggle('hideGoogleSidebar', s.hideGoogleSidebar !== false))}
      ${set('On startup', '', seg('startup', [['newtab', 'Open a new tab'], ['restore', 'Continue where I left off']], s.startup))}
    </div>

    <h3 id="secImport">Import</h3>
    <div class="card">
      <div class="set col"><div class="lbl"><b>Bring your bookmarks and history over</b><span>Copies them from another browser on this computer. Nothing changes in that browser, and anything you already have here isn’t added twice.</span></div>
        <div class="chk"><label><input type="checkbox" id="impBm" checked> Bookmarks</label><label><input type="checkbox" id="impHist" checked> History</label></div>
      </div>
      ${(settingsMeta.importSources || []).filter(x => !x.needsFile).map(x => set(`<span translate="no">${esc(x.browser)}</span>`, x.profile ? `<span translate="no">${esc(x.profile)}</span>` : '',
        `<button class="ghost" data-import="${esc(x.id)}">Import</button>`)).join('') || set('No other browsers found', 'You can still import an exported bookmarks file below.', '')}
      ${(settingsMeta.importSources || []).some(x => x.browser === 'Safari') ? set('<span translate="no">Safari</span>', 'In Safari, choose File → Export → Bookmarks, then pick that file here.', '<button class="ghost" data-import-file>Choose file…</button>') : ''}
      ${set('Bookmarks file', 'An exported bookmarks .html file from any browser.', '<button class="ghost" data-import-file>Choose file…</button>')}
    </div>

    <h3>Performance</h3>
    <div class="card">
      ${set('Memory Saver', 'Tabs you haven’t used for a while go to sleep to free up memory and battery. They reload when you click them.',
        `<select class="sel" data-select="memorySaver">${[[0, 'Off'], [15, 'After 15 minutes'], [30, 'After 30 minutes'], [60, 'After 1 hour'], [120, 'After 2 hours']].map(([v, l]) =>
          `<option value="${v}" ${Number(s.memorySaver) === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      ${set('Preload pages', 'Connects to sites you’re about to visit while you type, so they open faster.', toggle('preload', s.preload))}
      ${set('Page cache', `Saved copies of images and scripts make return visits faster. Using ${fmtSize(settingsMeta.cacheBytes) || '0 KB'} of up to 512 MB.`,
        '<button class="ghost" data-goto="secClear">Manage…</button>')}
    </div>

    <h3>Security</h3>
    <div class="card">
      ${set('Safe Browsing', `Warns you before opening known phishing and malware sites. ${settingsMeta.shield.securityReady ? 'Lists updated ' + esc(ago(settingsMeta.shield.securityUpdated)) + '.' : 'Lists download automatically when you’re online.'}`, toggle('safeBrowsing', s.safeBrowsing))}
      ${set('Download protection', 'Asks before keeping files that can run programs (.exe, .dmg, .pkg, scripts…).', toggle('downloadProtection', s.downloadProtection))}
      ${set('Secure DNS', 'Encrypts the lookups that turn site names into addresses, so your network can’t see or change them.',
        `<select class="sel" data-select="secureDns">${[['automatic', 'Automatic (recommended)'], ['cloudflare', 'Cloudflare'], ['google', 'Google'], ['quad9', 'Quad9 (blocks malware)'], ['off', 'Off']].map(([v, l]) =>
          `<option value="${v}" ${s.secureDns === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
    </div>

    <h3 id="secAdblock">Ad blocker</h3>
    <div class="card">
      ${set('Block ads', 'Blocks ads, trackers and video ads (including on YouTube), and hides the empty boxes ads leave behind.', toggle('adblock', s.adblock))}
      ${s.adblock ? set('Blocking level', '<b>Standard</b> blocks ads and trackers. <b>Strict</b> also removes cookie banners, newsletter pop-ups and other annoyances — a few sites may need to be allowed.',
        seg('adblockLevel', [['standard', 'Standard'], ['strict', 'Strict']], s.adblockLevel || 'standard')) : ''}
      <div class="set col"><div class="lbl"><b>Sites where ads are allowed</b><span>Support a site you like, or fix one that doesn’t work with the ad blocker. You can also click the shield in the toolbar on any site.</span></div>
        <div class="allow-list">${(s.adblockAllow || []).length ? (s.adblockAllow || []).map(h => `<div class="allow-row"><span>${esc(h)}</span><button class="ghost small" data-unallow="${esc(h)}">Remove</button></div>`).join('') : '<div class="note">No sites yet.</div>'}
          <form id="allowForm" class="allow-add"><input class="txt" id="allowInput" placeholder="example.com" spellcheck="false" autocomplete="off" aria-label="Site to allow ads on"><button class="ghost">Allow ads</button></form></div></div>
      ${set('Filter lists', `EasyList, EasyPrivacy, Peter Lowe’s list and uBlock Origin filters${s.adblockLevel === 'strict' ? ', plus cookie-banner and annoyance lists' : ''}. Updated automatically every day${settingsMeta.shield.adsUpdated ? ' — last ' + esc(ago(settingsMeta.shield.adsUpdated)) : ''}.`,
        '<button class="ghost" id="filtersBtn">Update now</button>')}
    </div>

    <h3>Privacy &amp; security</h3>
    <div class="card">
      ${set('Block third-party cookies', 'Stops other sites tracking you across the web. A few sites with embedded logins may need this off.', toggle('blockThirdPartyCookies', s.blockThirdPartyCookies))}
      ${set('Send "Do Not Track" and Global Privacy Control', 'Asks websites not to sell or share your data.', toggle('gpc', s.gpc))}
      ${set('HTTPS-Only mode', 'Always try the secure version of a site first. Falls back automatically if a site has no HTTPS.', toggle('httpsOnly', s.httpsOnly))}
      ${set('Check spelling', 'Underline misspelled words in text boxes. Right-click for suggestions.', toggle('spellcheck', s.spellcheck))}
    </div>

    <h3>Site permissions</h3>
    <div class="card">
      ${settingsMeta.permissions.length ? settingsMeta.permissions.map(pm => set(
          esc(pm.origin.replace(/^https?:\/\//, '')),
          `${pm.value === 'allow' ? 'Allowed' : 'Blocked'}: ${esc(pm.label || pm.key)}`,
          `<button class="ghost" data-unperm="${esc(pm.origin)}" data-key="${esc(pm.key)}">Reset</button>`)).join('')
        : set('No saved permissions yet', 'When a site asks for your camera, microphone, location, notifications or screen, your answer shows up here.', '')}
    </div>

    <h3>Downloads &amp; pages</h3>
    <div class="card">
      ${set('Download location', `<span class="path">${esc(s.downloadDir || info.defaultDownloadDir)}</span>`,
        `<button class="ghost" id="dirBtn">Change…</button>`)}
      ${set('Ask where to save each file', '', toggle('askDownload', s.askDownload))}
      ${set('Default page zoom', '',
        `<select class="sel" data-select="defaultZoom">${[75, 90, 100, 110, 125, 150, 175, 200].map(z =>
          `<option value="${z}" ${Number(s.defaultZoom) === z ? 'selected' : ''}>${z}%</option>`).join('')}</select>`)}
    </div>

    <h3 id="secAI">AI assistant</h3>
    <div class="card">
      ${set('AI assistant', s.aiProvider && s.aiProvider !== 'none'
          ? esc((AI_PROVIDERS.find(([v]) => v === s.aiProvider) || [, ''])[1]) + (s.aiModel ? ' · ' + esc(s.aiModel) : '') + (s.aiHasKey ? ' · ' + tr$('key saved') : '')
          : 'Summarize, explain and ask about pages with your own OpenAI, Anthropic, Gemini or local (Ollama, LM Studio) API. Shortcut: ⌘⇧L / Ctrl+Shift+L.',
        '<button class="btn" id="aiOpenBtn">' + (s.aiProvider && s.aiProvider !== 'none' ? 'Open' : 'Set up') + '</button>')}
      ${s.aiProvider && s.aiProvider !== 'none' ? set('Turn off', 'Stops the assistant. Your saved key is removed too.', '<button class="ghost danger" id="aiOffBtn">Turn off</button>') : ''}
    </div>

    <h3 id="secDev">Developer</h3>
    <div class="card">
      ${set('Developer tools', 'Elements, Console, Sources, Network and more. F12 or ⌥⌘I / Ctrl+Shift+I; right-click › Inspect on any page.',
        '<div class="dev-btns"><button class="ghost" data-devact="devtools">Open</button><button class="ghost" data-devact="devConsole">Console</button><button class="ghost" data-devact="devNetwork">Network</button></div>')}
      ${set('Developer API', (s.devApiLive ? `<b class="ok">On:</b> http://127.0.0.1:${s.devApiPort}. ` : '') +
          'Lets programs on this computer (Puppeteer, Playwright, AI agents) control Open Page through the Chrome DevTools Protocol. Anything running on your computer could then read and control your tabs, so only turn this on while you need it. Takes effect after a restart.',
        toggle('devApi', s.devApi))}
      ${s.devApi !== s.devApiLive ? set('Restart needed', '', '<button class="btn" id="devRestart">Restart Open Page</button>') : ''}
    </div>

    <h3 id="secClear">Clear data &amp; reset</h3>
    <div class="card">
      ${set('Cached images and files', `Open Page is using ${fmtBytes(settingsMeta.cacheBytes || 0)} of up to 512 MB to load pages faster.`,
        '<button class="ghost" id="clearCacheBtn">Clear cache</button>')}
      <div class="set col"><div class="lbl"><b>Clear browsing data</b><span>Choose what to delete. Private windows never save any of this.</span></div>
        <div style="display:flex;align-items:center;gap:16px;justify-content:space-between;flex-wrap:wrap">
          <div class="chk">
            <label><input type="checkbox" data-clear="history" checked> Browsing history</label>
            <label><input type="checkbox" data-clear="cookies" checked> Cookies &amp; site data <small>(signs you out of most sites)</small></label>
            <label><input type="checkbox" data-clear="cache" checked> Cached images &amp; files</label>
            <label><input type="checkbox" data-clear="downloads"> Download list</label>
            <label><input type="checkbox" data-clear="permissions"> Site permissions</label>
          </div>
          <button class="btn" id="clearBtn">Clear data</button>
        </div>
      </div>
      <div class="set col" id="resetRow"><div class="lbl"><b>Reset Open Page</b><span>Puts every setting back to how it was when you installed Open Page, removes saved site permissions, and deletes cookies, site data and the cache. Your bookmarks, history and extensions are kept unless you choose otherwise. Open Page restarts afterwards.</span></div>
        <div id="resetAsk" style="display:flex;align-items:center;gap:12px;justify-content:flex-end">
          <button class="ghost danger" id="resetBtn">Reset settings…</button>
        </div>
      </div>
    </div>

    <h3>About</h3>
    <div class="card">
      ${set('Open Page ' + esc(info.version), `Chromium ${esc(info.chromium)} · Electron ${esc(info.electron)}`, '')}
      ${set('Protected video (Widevine DRM)', esc(info.widevine), '')}
      ${updateRow()}
    </div>
  </div>`;
  buildSettingsNav(body);
  filterSettings(true);
  body.scrollTop = scroll;
  markSettingsNav();
}

/* ---- Settings: Spaces & profiles ---- */
function spacesSettingsHTML() {
  const profs = state.profiles || [];
  const spaceRows = state.spaces.map((sp) => `
    <div class="set sp-row" data-sp="${esc(sp.id)}">
      <div class="sp-colors">${colorPicker('space:' + sp.id, sp.color, 'sp-col')}</div>
      <input class="sp-name" value="${esc(sp.name)}" maxlength="40" aria-label="Block name" spellcheck="false">
      <select class="sp-prof" aria-label="Profile for ${esc(sp.name)}">${profs.map(p => `<option value="${esc(p.id)}" ${p.id === sp.profile ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      <span class="sp-count">${sp.count} tab${sp.count === 1 ? '' : 's'}</span>
      ${state.spaces.length > 1 ? `<button class="ghost small sp-del" title="Delete block (its tabs move to your first block)">Delete</button>` : ''}
    </div>`).join('');
  const profRows = profs.map((p) => `
    <div class="set pf-row" data-pf="${esc(p.id)}">
      <input class="pf-name" value="${esc(p.name)}" maxlength="40" aria-label="Profile name" spellcheck="false">
      <span class="sp-count">${state.spaces.filter(s => s.profile === p.id).length} block${state.spaces.filter(s => s.profile === p.id).length === 1 ? '' : 's'}${p.id === 'default' ? ' · main profile' : ''}</span>
      ${p.id === 'default' ? '' : `<button class="ghost small danger pf-del" title="Delete this profile and its cookies and site data">Delete</button>`}
    </div>`).join('');
  return `
    <h3 id="secSpaces">Blocks &amp; profiles</h3>
    <div class="card">
      ${set('Use Blocks', 'Blocks group your tabs into separate sets, like Work and Personal. Turn this off to keep every tab in one list and hide the block button and menu. Your blocks are kept, so turning it back on puts every tab where it was.', toggle('blocks', state.blocks !== false))}
    </div>
    ${state.blocks === false ? '' : `<div class="card" style="margin-top:12px">
      <div class="set col"><div class="lbl"><b>Blocks</b><span>Each block is its own set of tabs with its own color. Switch with the block buttons, ${navigator.platform.includes('Mac') ? '⌥⌘1–9 or ⌥⌘←/→' : 'Ctrl+Alt+1–9 or Ctrl+Alt+←/→'}, or swipe sideways on the vertical tab list. Pinned tabs stay pinned in their block, even after you quit.</span></div></div>
      ${spaceRows}
      <div class="set"><div class="lbl"></div><button class="ghost" id="spAdd">+ Create block</button></div>
    </div>`}
    <div class="card" style="margin-top:12px">
      <div class="set col"><div class="lbl"><b>Profiles</b><span>A profile keeps its own logins, cookies and site data, so you can be signed in to different accounts in different blocks (for example Work and Personal). History and bookmarks are shared. Extensions run in the main profile.</span></div></div>
      ${profRows}
      <div class="set"><div class="lbl"></div><button class="ghost" id="pfAdd">+ New profile</button></div>
    </div>`;
}
$('#panelBody').addEventListener('click', (e) => {
  const row = e.target.closest('.sp-row'), prow = e.target.closest('.pf-row');
  const col = e.target.closest('button[data-pick]');
  if (col) return pickColor(col.dataset.pick, col.dataset.color);
  if (e.target.closest('.sp-del') && row) {
    const b = e.target.closest('.sp-del');
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Click to confirm'; b.classList.add('danger'); setTimeout(() => { if (b.isConnected) { b.dataset.sure = ''; b.textContent = 'Delete'; b.classList.remove('danger'); } }, 3000); return; }
    return api.send('deleteSpace', row.dataset.sp);
  }
  if (e.target.closest('.pf-del') && prow) {
    const b = e.target.closest('.pf-del');
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Deletes its logins — click again'; setTimeout(() => { if (b.isConnected) { b.dataset.sure = ''; b.textContent = 'Delete'; } }, 4000); return; }
    return api.send('deleteProfile', prow.dataset.pf);
  }
  if (e.target.closest('#spAdd')) return api.send('newSpace');
  if (e.target.closest('#pfAdd')) return api.send('newProfile', '');
});
$('#panelBody').addEventListener('change', (e) => {
  const row = e.target.closest('.sp-row'), prow = e.target.closest('.pf-row');
  if (row && e.target.classList.contains('sp-name')) api.send('updateSpace', { id: row.dataset.sp, name: e.target.value });
  if (row && e.target.classList.contains('sp-prof')) api.send('updateSpace', { id: row.dataset.sp, profile: e.target.value });
  if (prow && e.target.classList.contains('pf-name')) api.send('renameProfile', { id: prow.dataset.pf, name: e.target.value });
});
$('#panelBody').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.sp-name, .pf-name')) e.target.blur(); });

/* ---- Settings: left menu + search ---- */
const SET_ICONS = {
  import: '<path d="M12 4v10m0 0l-4-4m4 4l4-4"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  language: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.5 2.5 2.5 13.5 0 16M12 4c-2.5 2.5-2.5 13.5 0 16"/>',
  updates: '<path d="M12 4v10m0 0l-4-4m4 4l4-4M5 19h14"/>',
  spaces: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  appearance: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
  performance: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  security: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/>',
  privacy: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  permissions: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  downloads: '<path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14"/>',
  clear: '<path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13"/>',
  about: '<circle cx="12" cy="12" r="8"/><path d="M12 11v5M12 8v.01"/>',
  ai: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
  dev: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>'
};
const setIcon = (t) => {
  const k = /^ai\b|assistant/i.test(t) ? 'ai' : /^developer/i.test(t) ? 'dev' : /^language$/i.test(t) ? 'language' : /^import$/i.test(t) ? 'import' : /ad blocker/i.test(t) ? 'security' : /update/i.test(t) ? 'updates' : /blocks/i.test(t) ? 'spaces' : /appear/i.test(t) ? 'appearance' : /search/i.test(t) ? 'search' : /perform/i.test(t) ? 'performance'
    : /permission/i.test(t) ? 'permissions' : /privacy/i.test(t) ? 'privacy' : /security/i.test(t) ? 'security' : /download/i.test(t) ? 'downloads'
    : /clear|reset/i.test(t) ? 'clear' : 'about';
  return `<svg viewBox="0 0 24 24">${SET_ICONS[k]}</svg>`;
};
const tr$ = (s) => (window.opT ? window.opT(s) : s);
// A language's name in the browser's own language ("French", "Französisch"…).
function langLabel(code) {
  try { const n = new Intl.DisplayNames([document.documentElement.lang || 'en'], { type: 'language' }).of(code); return n.charAt(0).toLocaleUpperCase() + n.slice(1); } catch { return code; }
}
function buildSettingsNav(body) {
  const root = body.querySelector('.settings'); if (!root) return;
  // group each heading with the cards under it
  const secs = [];
  let cur = null;
  [...root.children].forEach((el) => {
    if (el.tagName === 'H3') {
      cur = document.createElement('section'); cur.className = 'set-sec';
      cur.dataset.sec = 'sec-' + secs.length;
      root.insertBefore(cur, el); secs.push({ el: cur, title: el.textContent.trim() });
    }
    if (cur) cur.appendChild(el);
  });
  const wrap = document.createElement('div'); wrap.className = 'settings-wrap';
  const nav = document.createElement('nav'); nav.className = 'set-nav'; nav.setAttribute('aria-label', 'Settings sections');
  nav.innerHTML = secs.map((s) => `<button data-goto="${s.el.dataset.sec}">${setIcon(s.title)}<span>${esc(s.title)}</span></button>`).join('');
  body.insertBefore(wrap, root); wrap.append(nav, root);
}
function filterSettings(keepScroll) {
  const body = $('#panelBody'), q = ($('#panelSearch').value || '').trim().toLowerCase();
  const root = body.querySelector('.settings'); if (!root) return;
  root.classList.toggle('searching', !!q);
  let any = false;
  root.querySelectorAll('.set-sec').forEach((sec) => {
    const title = (sec.querySelector('h3') || {}).textContent || '';
    const titleHit = !!q && title.toLowerCase().includes(q);
    let hits = 0;
    sec.querySelectorAll('.set, .chk, .perm-row, .row').forEach((row) => {
      const show = !q || titleHit || row.textContent.toLowerCase().includes(q);
      row.classList.toggle('set-hidden', !show); if (show) hits++;
    });
    // cards with no rows of their own (e.g. Updates) match on their text
    sec.querySelectorAll('.card').forEach((card) => {
      const rows = card.querySelectorAll('.set, .chk, .perm-row, .row');
      const vis = !q || titleHit || (rows.length ? [...rows].some(r => !r.classList.contains('set-hidden')) : card.textContent.toLowerCase().includes(q));
      card.classList.toggle('set-hidden', !vis); if (vis && !rows.length) hits++;
    });
    const show = !q || titleHit || hits > 0;
    sec.classList.toggle('set-hidden', !show); if (show) any = true;
    const btn = body.querySelector(`.set-nav [data-goto="${sec.dataset.sec}"]`);
    if (btn) btn.classList.toggle('dim', !show);
  });
  let none = root.querySelector('.set-none');
  if (!any) { if (!none) { none = document.createElement('div'); none.className = 'empty set-none'; root.appendChild(none); } none.textContent = `No settings match “${q}”`; }
  else if (none) none.remove();
  if (!keepScroll) { body.scrollTop = 0; markSettingsNav(); }
}
function markSettingsNav() {
  const body = $('#panelBody'); if (panelKind !== 'settings') return;
  const secs = [...body.querySelectorAll('.set-sec:not(.set-hidden)')]; if (!secs.length) return;
  const top = body.getBoundingClientRect().top + 40;
  let cur = secs[0];
  for (const s of secs) if (s.getBoundingClientRect().top <= top) cur = s;
  if (body.scrollTop + body.clientHeight >= body.scrollHeight - 4) cur = secs[secs.length - 1];
  body.querySelectorAll('.set-nav button').forEach(b => b.classList.toggle('on', b.dataset.goto === cur.dataset.sec));
}
$('#panelBody').addEventListener('scroll', markSettingsNav, { passive: true });
$('#panelBody').addEventListener('click', (e) => {
  const b = e.target.closest('.set-nav [data-goto]'); if (!b) return;
  const sec = $('#panelBody').querySelector(`.set-sec[data-sec="${b.dataset.goto}"]`);
  if (sec) { sec.scrollIntoView({ block: 'start', behavior: 'smooth' }); setTimeout(markSettingsNav, 400); }
});

function ago(iso) {
  if (!iso) return 'never';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 2) return 'just now';
  if (m < 60) return m + ' minutes ago';
  const h = Math.round(m / 60);
  if (h < 48) return h + ' hour' + (h === 1 ? '' : 's') + ' ago';
  return Math.round(h / 24) + ' days ago';
}
function updateRow() {
  const u = settingsMeta.update || {};
  return set('Updates', esc(u.message || 'Automatic updates are not set up for this build.'), '<button class="ghost" data-open-about>Open update page</button>');
}
api.on('update', (u) => {
  if (!settingsMeta) return;
  settingsMeta.update = u;
  if (panelKind === 'settings') renderSettings();
  if (panelKind === 'about') renderAbout();
});

api.on('toast', (msg) => toast(msg, true));
function toast(msg, top) {
  const t = Object.assign(document.createElement('div'), { className: top ? 'toast top' : 'toast', textContent: msg });
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 1800);
}

const panelBody = $('#panelBody');
panelBody.addEventListener('click', async (e) => {
  if (panelKind !== 'settings') return;
  const b = e.target.closest('[data-set]');
  if (b) {
    const val = ['defaultZoom', 'verticalTabsWidth'].includes(b.dataset.set) ? Number(b.dataset.val) : b.dataset.val;
    await api.setSetting(b.dataset.set, val);
    return;
  }
  const un = e.target.closest('[data-unperm]');
  if (un) { settingsMeta.permissions = await api.removePermission(un.dataset.unperm, un.dataset.key); renderSettings(); return; }
  if (e.target.closest('#defaultBtn')) {
    const ok = await api.makeDefaultBrowser();
    settingsMeta = await api.getSettings(); renderSettings();
    toast(ok ? 'Open Page is now your default browser' : (api.platform === 'win32' ? 'Choose Open Page in Windows Settings' : 'Confirm the change in the system dialog'));
    return;
  }
  const imp = e.target.closest('[data-import]'), impFile = e.target.closest('[data-import-file]');
  if (imp || impFile) {
    const kinds = imp ? [$('#impBm').checked && 'bookmarks', $('#impHist').checked && 'history'].filter(Boolean) : ['bookmarks'];
    if (!kinds.length) return toast(tr$('Choose bookmarks, history or both'));
    const b = imp || impFile, label = b.textContent; b.disabled = true; b.textContent = tr$('Importing…');
    const r = imp ? await api.importFrom(imp.dataset.import, kinds) : await api.importFile();
    b.disabled = false; b.textContent = label;
    if (!r) return;
    if (r.error) return toast(tr$(r.error === 'denied' ? 'Open Page isn’t allowed to read that browser’s files' : 'Couldn’t import from that browser'));
    return toast(r.bookmarks + r.history ? tr$(`Imported ${r.bookmarks} bookmarks and ${r.history} history items`) : tr$('Nothing new to import'));
  }
  if (e.target.closest('#clearCacheBtn')) { await api.clearData({ cache: true }); settingsMeta = await api.getSettings(); renderSettings(); toast('Cache cleared'); return; }
  if (e.target.closest('#filtersBtn')) {
    const b = e.target.closest('#filtersBtn'); b.disabled = true; b.textContent = 'Updating…';
    const st = await api.refreshFilters(); settingsMeta = await api.getSettings(); renderSettings();
    toast(st && st.error ? st.error : 'Filter lists updated'); return;
  }
  if (e.target.closest('#updCheck')) { settingsMeta.update = await api.checkUpdates(); renderSettings(); return; }
  if (e.target.closest('#updInstall')) { api.installUpdate(); return; }
  if (e.target.closest('#dirBtn')) {
    const dir = await api.chooseDownloadDir();
    if (dir) { settingsMeta = await api.getSettings(); applySettings(settingsMeta.settings); }
    return;
  }
  if (e.target.closest('#clearBtn')) {
    const what = {};
    panelBody.querySelectorAll('[data-clear]').forEach(c => { what[c.dataset.clear] = c.checked; });
    if (!Object.values(what).some(Boolean)) return;
    const b = e.target.closest('#clearBtn'); b.disabled = true; b.textContent = 'Clearing…';
    const r = await api.clearData(what);
    if (r && typeof r.cacheBytes === 'number') settingsMeta.cacheBytes = r.cacheBytes;
    if (what.permissions) settingsMeta = await api.getSettings();
    renderSettings();
    toast('Browsing data cleared');
    return;
  }
  if (e.target.closest('[data-goto]')) { document.getElementById(e.target.closest('[data-goto]').dataset.goto)?.scrollIntoView({ behavior: 'smooth' }); return; }
  if (e.target.closest('#resetBtn')) {
    $('#resetAsk').innerHTML = `<label class="chk" style="margin-right:auto"><input type="checkbox" id="resetFull"> Also delete history and bookmarks</label>
      <button class="ghost" id="resetCancel">Cancel</button><button class="btn danger" id="resetGo">Reset and restart</button>`;
    return;
  }
  if (e.target.closest('#resetCancel')) { renderSettings(); return; }
  if (e.target.closest('#resetGo')) {
    const full = $('#resetFull') && $('#resetFull').checked;
    e.target.closest('#resetGo').disabled = true; e.target.closest('#resetGo').textContent = 'Resetting…';
    await api.resetBrowser(full);
    return;
  }
});
// Ad blocker allow list
panelBody.addEventListener('click', (e) => {
  const b = e.target.closest('[data-unallow]');
  if (b) api.send('allowAds', { host: b.dataset.unallow, allowed: false });
  const a = e.target.closest('[data-unautotr]');
  if (a) api.setSetting('autoTranslate', (settings.autoTranslate || []).filter(x => x !== a.dataset.unautotr));
});
panelBody.addEventListener('submit', (e) => {
  if (e.target.id !== 'allowForm') return;
  e.preventDefault();
  let h = ($('#allowInput').value || '').trim().toLowerCase();
  try { h = new URL(/^[a-z]+:\/\//.test(h) ? h : 'https://' + h).hostname; } catch { h = ''; }
  if (h && h.includes('.')) api.send('allowAds', { host: h, allowed: true });
});
function pickColor(pick, color) {
  if (pick === 'accent') return api.setSetting('accent', color);
  if (pick === 'browser') return api.setSetting('browserColor', color);
  if (pick.startsWith('space:')) return api.send('updateSpace', { id: pick.slice(6), color });
}
// The color wheel: preview live while dragging, save shortly after you stop.
let wheelTimer = null;
panelBody.addEventListener('input', (e) => {
  const el = e.target;
  if (el.type !== 'color' || !el.dataset.pick) return;
  const c = el.value;
  el.parentElement.style.setProperty('--c', c);
  if (el.dataset.pick === 'browser') applyBrowserColor(c, settings.browserTint, settings.effectiveTheme);
  else if (el.dataset.pick === 'accent') { document.body.style.setProperty('--accent', c); document.body.style.setProperty('--on-accent', isLight(c) ? '#16181d' : '#fff'); }
  else document.documentElement.style.setProperty('--space', c);
  clearTimeout(wheelTimer); wheelTimer = setTimeout(() => pickColor(el.dataset.pick, c), 250);
});
panelBody.addEventListener('change', async (e) => {
  if (panelKind !== 'settings') return;
  if (e.target.type === 'color') return;
  const el = e.target;
  if (el.dataset.widget) {
    const cur = new Set(settings.widgets || []); el.checked ? cur.add(el.dataset.widget) : cur.delete(el.dataset.widget);
    return api.setSetting('widgets', WIDGET_LIST.map(([w]) => w).filter(w => cur.has(w)));
  }
  if (el.id === 'wxCity') {
    const r = await api.setWeatherCity(el.value);
    return toast(r && r.ok ? (r.name ? tr$('Weather:') + ' ' + r.name : tr$('Weather city cleared')) : (r && r.error === 'notfound' ? tr$('City not found') : tr$('Couldn’t reach the weather service')));
  }
  if (el.dataset.bool) await api.setSetting(el.dataset.bool, el.checked);
  else if (el.dataset.select) await api.setSetting(el.dataset.select, ['defaultZoom', 'memorySaver'].includes(el.dataset.select) ? Number(el.value) : el.value);
  else if (el.dataset.text) { await api.setSetting(el.dataset.text, el.value); if (el.dataset.text === 'homepage') toast('Home page saved'); }
});
panelBody.addEventListener('keydown', (e) => {
  if (e.target.dataset && (e.target.dataset.text || e.target.id === 'wxCity') && e.key === 'Enter') e.target.blur();
});

// initial look
api.getSettings().then((m) => { settingsMeta = m; applySettings(m.settings); });

/* ---------------- Extensions ---------------- */
let extList = [];
function renderExtensions() {
  const body = $('#panelBody');
  const rows = extList.map(e => set(
    `${esc(e.name)} <span class="note">${esc(e.version)}</span>`,
    esc(e.description).slice(0, 160),
    `${e.options ? `<button class="ghost" data-extopt="${esc(e.options)}">Options</button>` : ''}
     <button class="ghost" data-extrm="${esc(e.id)}">Remove</button>`)).join('');
  body.innerHTML = `<div class="settings">
    <div class="card">
      ${set('Chrome Web Store', 'Add extensions straight from Google’s store. Click “Add to Chrome” on any extension page.',
        '<button class="btn" id="storeBtn">Open Web Store</button>')}
    </div>
    <h3>Installed (${extList.length})</h3>
    <div class="card">${rows || set('No extensions yet', 'Popular picks: uBlock Origin Lite, Dark Reader, Bitwarden, Grammarly, Google Translate.', '')}</div>
    <p class="note" style="margin:14px 6px">Extension buttons appear in the toolbar next to the ad blocker shield. Most extensions work; a few that depend on Chrome-only features may not. Private windows run without extensions.</p>
  </div>`;
}
api.on('extensions', (list) => { extList = list; if (panelKind === 'extensions') renderExtensions(); });
$('#panelBody').addEventListener('click', async (e) => {
  if (panelKind !== 'extensions') return;
  if (e.target.closest('#storeBtn')) { closeOverlays(); api.send('webStore'); return; }
  const rm = e.target.closest('[data-extrm]');
  if (rm) { extList = await api.removeExtension(rm.dataset.extrm); renderExtensions(); return; }
  const opt = e.target.closest('[data-extopt]');
  if (opt) { closeOverlays(); api.send('openExtensionPage', opt.dataset.extopt); }
});

/* ---------------- update notice ---------------- */
// A green "Update" pill in the toolbar (web pages are drawn over the rest of this UI, so it lives in the toolbar).
function showUpdate(u) {
  const ready = u && u.status === 'ready', avail = u && u.status === 'available';
  $('#updDot').hidden = !(ready || avail);
  const pill = $('#updPill');
  pill.hidden = !(ready || avail);
  if (ready) { pill.textContent = 'Relaunch to update'; pill.title = `Open Page ${u.version} is downloaded — relaunch to finish (your tabs reopen)`; }
  if (avail) { pill.textContent = 'Update available'; pill.title = `Open Page ${u.version} is available — click to see it and update`; }
  const mi = $('#menuUpdate');
  mi.hidden = !(ready || avail);
  if (ready) mi.textContent = `Restart to update to ${u.version}`;
  if (avail) mi.textContent = `Download Open Page ${u.version}`;
}
$('#menuUpdate').addEventListener('click', () => { closeOverlays(); api.send('openPage', 'about'); });
$('#updPill').addEventListener('click', () => api.send('openPage', 'about'));
api.on('update', showUpdate);
api.getUpdate().then(showUpdate);

/* ---------------- docked side panel ---------------- */
api.on('panelWidth', (w) => document.documentElement.style.setProperty('--panel-w', (w || 0) + 'px'));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && panelKind && !pageTabKind) closeOverlays(); });

/* ---------------- full-page tabs (Settings, History, Bookmarks, Downloads, Extensions) ---------------- */
let pageTabKind = null;
api.on('pageTab', (kind) => {
  if (kind) {
    const fresh = pageTabKind !== kind || $('#panel').hidden;
    pageTabKind = kind;
    document.body.classList.add('panel-full');
    if (fresh) openPanel(kind);
  } else if (pageTabKind) {
    pageTabKind = null;
    document.body.classList.remove('panel-full');
    closeOverlays();
  }
});

function fmtBytes(n) {
  if (!n) return '0 MB';
  const u = ['B', 'KB', 'MB', 'GB']; let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return (n >= 10 || i === 0 ? Math.round(n) : n.toFixed(1)) + ' ' + u[i];
}

/* ---------------- About Open Page: the update page (like chrome://settings/help) ---------------- */
let aboutChecked = 0;
function aboutAutoCheck() {
  const u = (settingsMeta && settingsMeta.update) || {};
  if (!u.feed || ['checking', 'downloading', 'ready'].includes(u.status)) return;
  if (Date.now() - aboutChecked < 60000) return;
  aboutChecked = Date.now();
  api.checkUpdates();
}
function updateStatusHTML(u) {
  let icon = '', line = esc(u.message || ''), sub = '', btn = '';
  switch (u.status) {
    case 'checking': icon = '<span class="ab-spin"></span>'; line = 'Checking for updates…'; break;
    case 'current': icon = '<span class="ab-ok">✓</span>'; line = 'Open Page is up to date';
      sub = u.lastCheck ? 'Last checked ' + ago(new Date(u.lastCheck).toISOString()) : ''; btn = '<button class="ghost" id="abCheck">Check again</button>'; break;
    case 'downloading': icon = '<span class="ab-spin"></span>'; line = `Updating to version ${esc(u.version || '')}…`;
      sub = `<div class="ab-bar"><i style="width:${Math.max(2, u.percent || 0)}%"></i></div><span>${u.percent >= 100 ? 'Verifying…' : (u.percent || 0) + '%'}</span>`; break;
    case 'ready': icon = '<span class="ab-ok">✓</span>'; line = 'Nearly up to date! Relaunch Open Page to finish updating.';
      sub = `Version ${esc(u.version || '')} is downloaded. Your tabs reopen after the relaunch.`; btn = '<button class="btn" id="abRelaunch">Relaunch</button>'; break;
    case 'available': icon = '<span class="ab-up">↑</span>'; line = `Update available: Open Page ${esc(u.version || '')}`;
      sub = u.canInstall ? `You're on ${esc(u.current || '')}. Click Update to download it, then relaunch when you're ready.`
        : (esc((u.message || '').replace(/^Version [\d.]+ is available\.\s*/, '')) || 'Download the new version from openpagebrowser.com.');
      btn = `<button class="btn" id="abDownload">${u.canInstall ? 'Update' : 'Download update'}</button>`; break;
    case 'error': icon = '<span class="ab-err">!</span>'; line = 'Could not check for updates';
      sub = esc((u.message || '').replace(/^Could not check for updates\s*/, '')); btn = '<button class="btn" id="abCheck">Try again</button>'; break;
    case 'dev': case 'not-configured': icon = '<span class="ab-err">i</span>'; break;
    default: icon = '<span class="ab-spin"></span>'; line = 'Checking for updates…';
  }
  return `<div class="ab-status">${icon}<div class="ab-text"><b>${line}</b>${sub ? `<div class="ab-sub">${sub}</div>` : ''}</div>${btn}</div>`;
}
function renderAbout() {
  if (panelKind !== 'about' || !settingsMeta) return;
  const u = settingsMeta.update || {}, info = settingsMeta.info || {};
  const arch = info.arch === 'arm64' ? (info.platform === 'darwin' ? 'Apple silicon' : 'arm64') : '64-bit';
  panelBody.innerHTML = `<div class="about">
    <div class="ab-head"><img src="openpage://pages/logo.png" alt=""><div><h1>Open Page</h1>
      <p>Version ${esc(info.version || '')} (${arch}) · Chromium ${esc(info.chromium || '')}</p></div></div>
    <div class="ab-card">${updateStatusHTML(u)}</div>
    <p class="ab-foot">Open Page checks for updates and lets you know when one is ready to install.
      <a href="#" data-ext="https://openpagebrowser.com/">openpagebrowser.com</a></p>
    <p class="ab-foot">© ${new Date().getFullYear()} Fifth Avenue Photographic LLC ·
      <a href="#" data-ext="https://openpagebrowser.com/privacy-policy/">Privacy Policy</a> ·
      <a href="#" data-ext="https://openpagebrowser.com/terms/">Terms of Use</a></p>
  </div>`;
}
panelBody.addEventListener('click', async (e) => {
  if (e.target.closest('[data-open-about]')) { api.send('openPage', 'about'); return; }
  if (panelKind !== 'about' && panelKind !== 'settings') return;
  if (e.target.closest('#abCheck')) { aboutChecked = Date.now(); settingsMeta.update = { ...settingsMeta.update, status: 'checking' }; panelKind === 'about' ? renderAbout() : renderSettings(); api.checkUpdates(); }
  if (e.target.closest('#abRelaunch') || e.target.closest('#abDownload')) {
    if (e.target.closest('#abDownload') && settingsMeta.update && settingsMeta.update.canInstall) { settingsMeta.update = { ...settingsMeta.update, status: 'downloading', percent: 0 }; panelKind === 'about' ? renderAbout() : renderSettings(); }
    api.installUpdate();
  }
  const ext = e.target.closest('[data-ext]'); if (ext) { e.preventDefault(); api.send('newTab', ext.dataset.ext); }
});

/* ---------------- Report a Problem ---------------- */
let reportInfo = null, reportSent = false;
function renderReport() {
  if (panelKind !== 'report' || !reportInfo) return;
  const r = reportInfo;
  if (reportSent) {
    panelBody.innerHTML = `<div class="about rp"><div class="ab-card rp-done"><h2>Thanks — report sent</h2>
      <p>It goes straight to the Open Page team. If you left your email, we may write back with questions or a fix.</p>
      <button class="btn" id="rpAgain">Report something else</button></div></div>`;
    return;
  }
  panelBody.innerHTML = `<div class="about rp">
    <p class="rp-intro">Something broken, slow or odd? Tell us what happened and we'll look into it.</p>
    <div class="ab-card">
      <label class="rp-l" for="rpMsg">What went wrong?</label>
      <textarea id="rpMsg" class="txt rp-msg" maxlength="5000" placeholder="e.g. Videos on example.com won't play — I see a black screen after clicking Play."></textarea>
      <label class="rp-l" for="rpEmail">Your email <span>(optional, only if you'd like a reply)</span></label>
      <input id="rpEmail" class="txt" type="email" maxlength="200" placeholder="you@example.com">
      ${r.url ? `<label class="rp-c"><input type="checkbox" id="rpUrl"> Include the page I was on <span>${esc(r.url.length > 80 ? r.url.slice(0, 80) + '…' : r.url)}</span></label>` : ''}
      ${r.shot ? `<label class="rp-c"><input type="checkbox" id="rpShot"> Include a screenshot of that page</label><img class="rp-shot" src="${r.shot}" alt="Screenshot that would be sent">` : ''}
      <p class="rp-auto">Also sent: Open Page ${esc(r.version)} · ${esc(r.os)} (${esc(r.arch)}) · Ad blocker: ${esc(r.adblock)}</p>
      <p class="rp-err" id="rpErr" hidden></p>
      <button class="btn primary" id="rpSend">Send report</button>
    </div>
    <p class="ab-foot">Reports are handled under our <a href="#" data-ext="https://openpagebrowser.com/privacy-policy/">Privacy Policy</a>. Pages and screenshots are only sent if you tick their boxes.</p>
  </div>`;
  const shot = $('#rpShot'), img = panelBody.querySelector('.rp-shot');
  if (shot && img) { img.hidden = true; shot.onchange = () => { img.hidden = !shot.checked; }; }
  setTimeout(() => $('#rpMsg')?.focus(), 50);
}
panelBody.addEventListener('click', async (e) => {
  if (panelKind !== 'report') return;
  const ext = e.target.closest('[data-ext]'); if (ext) { e.preventDefault(); api.send('newTab', ext.dataset.ext); return; }
  if (e.target.closest('#rpAgain')) { reportSent = false; reportInfo = await api.reportInfo(); return renderReport(); }
  const btn = e.target.closest('#rpSend'); if (!btn || btn.disabled) return;
  const err = $('#rpErr'), message = $('#rpMsg').value.trim(), email = $('#rpEmail').value.trim();
  if (message.length < 3) { err.textContent = 'Please describe the problem.'; err.hidden = false; return; }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err.textContent = 'That email address doesn\'t look right (or leave it empty).'; err.hidden = false; return; }
  btn.disabled = true; btn.textContent = 'Sending…'; err.hidden = true;
  const res = await api.sendReport({ message, email, includeUrl: !!$('#rpUrl')?.checked, includeShot: !!$('#rpShot')?.checked });
  if (res && res.ok) { reportSent = true; return renderReport(); }
  btn.disabled = false; btn.textContent = 'Send report'; err.textContent = (res && res.error) || 'Sending failed. Please try again.'; err.hidden = false;
});

/* ---------------- bookmark add / edit form ---------------- */
function bookmarkForm(oldUrl, b) {
  const body = $('#panelBody');
  body.querySelector('.bm-form')?.remove();
  const f = document.createElement('div');
  f.className = 'bm-form';
  f.dataset.old = oldUrl || '';
  f.innerHTML = `<b>${oldUrl ? 'Edit bookmark' : 'Add bookmark'}</b>
    <label>Name<input class="bm-title" placeholder="My favourite site" value="${esc((b && b.title) || '')}"></label>
    <label>Address<input class="bm-url" placeholder="example.com" value="${esc((b && b.url) || '')}"></label>
    <div class="bm-err" hidden>Enter a web address, like example.com</div>
    <div class="bm-btns"><button class="ghost" data-bmcancel>Cancel</button><button class="btn" data-bmsave>Save</button></div>`;
  const at = oldUrl ? body.querySelector(`.bm-row[data-url="${CSS.escape(oldUrl)}"]`) : body.querySelector('.bm-tools');
  (at || body.firstChild) ? (at || body.firstChild).after(f) : body.appendChild(f);
  (b && b.url ? f.querySelector('.bm-title') : f.querySelector('.bm-url')).focus();
  f.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveBookmarkForm(); if (e.key === 'Escape') { e.stopPropagation(); renderPanel(); } });
}
function saveBookmarkForm() {
  const f = $('#panelBody .bm-form'); if (!f) return;
  const url = f.querySelector('.bm-url').value.trim(), title = f.querySelector('.bm-title').value.trim();
  if (!url || /\s/.test(url) || !/[.:]/.test(url)) { f.querySelector('.bm-err').hidden = false; f.querySelector('.bm-url').focus(); return; }
  if (f.dataset.old) api.send('updateBookmark', { oldUrl: f.dataset.old, url, title });
  else api.send('addBookmark', { url, title });
  f.remove();
  toast(f.dataset.old ? 'Bookmark saved' : 'Bookmark added');
}
