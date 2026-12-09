const box = document.getElementById('box');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = {
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>',
  url: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c3 3 3 13 0 16M12 4c-3 3-3 13 0 16"/></svg>'
};
const favicon = (u) => { try { return `https://icons.duckduckgo.com/ip3/${new URL(u).hostname}.ico`; } catch { return ''; } };


function applyTint(t) {   // browser color from Settings → Appearance
  const b = document.body; b.style.removeProperty('--bg'); b.style.removeProperty('--hl');
  if (!t) return;
  const cs = getComputedStyle(b);
  for (const v of ['--bg', '--hl']) b.style.setProperty(v, `color-mix(in srgb, ${t.c} ${t.p}%, ${cs.getPropertyValue(v).trim()})`);
}
window.suggest.on(({ items, selected, theme, accent, tint }) => {
  document.body.className = theme;
  if (accent) document.body.style.setProperty('--accent', accent);
  applyTint(tint);
  box.innerHTML = items.map((it, i) => {
    const icon = it.type === 'search' ? ICON.search : it.type === 'url' && !it.complete ? ICON.url : `<img src="${esc(favicon(it.url))}">`;
    const text = it.type === 'search' ? `<span translate="no">${esc(it.text)}</span> <span class="u">— ${esc(it.engine)} search</span>`
      : it.type === 'url' ? (it.complete ? `<span translate="no">${esc(it.complete)}</span>${it.title && it.title !== it.complete ? `<span class="u" translate="no">${esc(it.title)}</span>` : ''}` : `<span translate="no">${esc(it.url)}</span>`)
      : `<span translate="no">${esc(it.title || it.url)}</span><span class="u" translate="no">${esc(it.display)}</span>`;
    return `<div class="it ${i === selected ? 'sel' : ''}" data-i="${i}"><span class="ic">${icon}</span><span class="tx">${text}</span>${it.bookmark ? '<span class="tag">★</span>' : ''}</div>`;
  }).join('');
});
box.addEventListener('mousedown', (e) => {
  const el = e.target.closest('[data-i]');
  if (el) { e.preventDefault(); window.suggest.pick(+el.dataset.i); }
});
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.style.visibility = 'hidden'; }, true);
