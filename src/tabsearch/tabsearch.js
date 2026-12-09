// Search every open tab — all windows and all blocks — and jump to it.
(() => {
  const q = document.getElementById('q'), list = document.getElementById('list');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const t = (s) => (window.opT ? window.opT(s) : s);
  let tabs = [], shown = [], sel = 0;
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u || ''; } };
  const mark = (s, words) => {
    let h = esc(s);
    for (const w of words) if (w) h = h.replace(new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '&amp;') + ')', 'ig'), '<mark>$1</mark>');
    return h;
  };
  function render() {
    const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    shown = tabs.filter(x => words.every(w => (x.title + ' ' + x.url + ' ' + (x.group || '')).toLowerCase().includes(w)));
    if (!words.length) shown.sort((a, b) => (b.lastActive || 0) - (a.lastActive || 0));
    sel = Math.min(sel, Math.max(0, shown.length - 1));
    if (!shown.length) { list.innerHTML = `<div class="empty">${esc(t(tabs.length ? 'No open tabs match' : 'No open tabs'))}</div>`; return; }
    let html = '', last = null;
    shown.forEach((x, i) => {
      const g = words.length ? null : x.group;
      if (g && g !== last) { html += `<div class="grp" translate="no" style="--c:${esc(x.color || '')}"><i></i>${esc(g)}</div>`; last = g; }
      html += `<div class="it ${i === sel ? 'sel' : ''}" role="option" data-i="${i}">
        ${x.favicon ? `<img src="${esc(x.favicon)}" alt="">` : '<span class="ph"></span>'}
        <span class="tx" translate="no"><span class="t">${mark(x.title || x.url, words)}</span><span class="u">${mark(host(x.url), words)}</span></span>
        ${x.current ? `<span class="cur">${esc(t('Current tab'))}</span>` : ''}
        <button class="x" data-x="${i}" title="${esc(t('Close tab'))}" aria-label="${esc(t('Close tab'))}">✕</button></div>`;
    });
    list.innerHTML = html;
    const s = list.querySelector('.it.sel'); if (s) s.scrollIntoView({ block: 'nearest' });
  }
  const pick = (i) => { const x = shown[i]; if (x) window.tabsearch.pick(x.winId, x.tabId); };
  const closeAt = (i) => {
    const x = shown[i]; if (!x) return;
    window.tabsearch.close(x.winId, x.tabId);
    tabs = tabs.filter(y => !(y.winId === x.winId && y.tabId === x.tabId)); render();
  };
  window.tabsearch.onOpen((d) => {
    document.body.className = d.theme || '';
    if (d.accent) document.documentElement.style.setProperty('--accent', d.accent);
    tabs = d.tabs || []; sel = 0; q.value = ''; render(); q.focus();
  });
  q.addEventListener('input', () => { sel = 0; render(); });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, shown.length - 1); render(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); render(); e.preventDefault(); }
    else if (e.key === 'Enter') { pick(sel); e.preventDefault(); }
    else if (e.key === 'Escape') { window.tabsearch.dismiss(); e.preventDefault(); }
    else if (e.key === 'Delete' && e.shiftKey) { closeAt(sel); e.preventDefault(); }
  });
  list.addEventListener('mousemove', (e) => { const it = e.target.closest('.it'); if (it && +it.dataset.i !== sel) { sel = +it.dataset.i; list.querySelectorAll('.it').forEach(x => x.classList.toggle('sel', +x.dataset.i === sel)); } });
  list.addEventListener('click', (e) => {
    const x = e.target.closest('[data-x]'); if (x) { e.stopPropagation(); return closeAt(+x.dataset.x); }
    const it = e.target.closest('.it'); if (it) pick(+it.dataset.i);
  });
  window.addEventListener('blur', () => window.tabsearch.dismiss());
  document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.replaceWith(Object.assign(document.createElement('span'), { className: 'ph' })); }, true);
})();
