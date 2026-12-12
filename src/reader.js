// Reader mode: shows the page's article as clean text in an overlay drawn over the page.
// The article is found with Mozilla's Readability (the same code Firefox Reader View uses), run in an
// isolated world so the page's own scripts can't see or change it. The overlay lives in a closed shadow root.
'use strict';
const fs = require('fs');
const path = require('path');

const WORLD = 1011;   // isolated world for reader mode (1009 = Google cleanup, 1010 = translator)
const RB = path.dirname(require.resolve('@mozilla/readability/package.json'));
const READABILITY = fs.readFileSync(path.join(RB, 'Readability.js'), 'utf8');
const READERABLE = fs.readFileSync(path.join(RB, 'Readability-readerable.js'), 'utf8');

// Runs in the page (isolated world). `o` = { colors, size, font, mac }.
function overlay(o) {
  if (window.__opReader) { window.__opReader.close(); return { closed: true }; }
  /* global Readability */
  let art = null;
  try { art = new Readability(document.cloneNode(true), { charThreshold: 300 }).parse(); } catch (e) { art = null; }
  if (!art || !art.content || (art.textContent || '').trim().length < 300) return { error: 'noarticle' };

  // Clean the article: no scripts, frames, forms, inline handlers or javascript: links.
  const tpl = document.createElement('template');
  tpl.innerHTML = art.content;
  tpl.content.querySelectorAll('script,style,iframe,frame,object,embed,form,input,button,select,textarea,link,meta,noscript,svg foreignObject').forEach((n) => n.remove());
  tpl.content.querySelectorAll('*').forEach((el) => {
    for (const a of [...el.attributes]) {
      const n = a.name.toLowerCase();
      if (n.startsWith('on') || n === 'style' || n === 'class' || n === 'id' || n === 'srcdoc' ||
          (/^(href|src|xlink:href|action|formaction|poster)$/.test(n) && /^\s*(javascript|data:text|vbscript):/i.test(a.value))) el.removeAttribute(a.name);
    }
    if (el.tagName === 'A') { el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); }
    if (el.tagName === 'IMG') { el.setAttribute('loading', 'lazy'); el.removeAttribute('width'); el.removeAttribute('height'); }
  });

  const words = (art.textContent || '').trim().split(/\s+/).length;
  const mins = Math.max(1, Math.round(words / 230));
  const c = o.colors;
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:transparent;overflow:visible;z-index:2147483647;display:block;';
  const root = host.attachShadow({ mode: 'closed' });
  const esc = (s) => String(s || '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  root.innerHTML = `<style>
    :host { all: initial; }
    .wrap { position: fixed; inset: 0; overflow-y: auto; background: ${c.bg}; color: ${c.text}; -webkit-font-smoothing: antialiased; }
    .bar { position: sticky; top: 0; display: flex; gap: 6px; justify-content: flex-end; align-items: center; padding: 10px 16px; z-index: 2;
      background: linear-gradient(${c.barBg}, transparent); font: 13px system-ui, -apple-system, "Segoe UI", sans-serif; }
    .bar button { all: unset; cursor: pointer; padding: 6px 11px; border-radius: 9px; background: ${c.btn}; color: ${c.text}; font-weight: 600; }
    .bar button:hover { background: ${c.btnHover}; }
    .bar .sep { flex: 1; }
    .bar .meta { color: ${c.muted}; padding-left: 6px; }
    article { box-sizing: border-box; max-width: 720px; margin: 0 auto; padding: 8px 28px 120px; background: ${c.card}; border-radius: 16px; }
    article.sans { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    article.serif { font-family: Charter, "Iowan Old Style", Georgia, Cambria, "Times New Roman", serif; }
    .site { color: ${c.accent}; font: 600 13px system-ui, -apple-system, sans-serif; letter-spacing: .02em; text-transform: uppercase; margin: 28px 0 8px; }
    h1.title { font-size: 1.9em; line-height: 1.2; margin: 0 0 10px; }
    .by { color: ${c.muted}; font: 14px system-ui, -apple-system, sans-serif; margin-bottom: 28px; }
    .body { line-height: 1.65; }
    .body img, .body video, .body figure { max-width: 100%; height: auto; border-radius: 8px; }
    .body figure { margin: 1.4em 0; } .body figcaption { color: ${c.muted}; font-size: .8em; margin-top: 6px; }
    .body a { color: ${c.accent}; }
    .body pre, .body code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: .85em; background: ${c.btn}; border-radius: 6px; }
    .body pre { padding: 12px 14px; overflow-x: auto; } .body code { padding: 1px 4px; } .body pre code { padding: 0; background: none; }
    .body blockquote { margin: 1.2em 0; padding-left: 16px; border-left: 3px solid ${c.accent}; color: ${c.muted}; }
    .body table { border-collapse: collapse; } .body td, .body th { border: 1px solid ${c.line}; padding: 6px 8px; }
    .body h2, .body h3, .body h4 { line-height: 1.3; margin-top: 1.6em; }
    .body hr { border: 0; border-top: 1px solid ${c.line}; }
  </style>
  <div class="wrap"><div class="bar">
    <span class="meta">${mins} min read</span><span class="sep"></span>
    <button data-a="smaller" title="Smaller text">A−</button><button data-a="bigger" title="Bigger text">A+</button>
    <button data-a="font" title="Switch font">${o.font === 'sans' ? 'Serif' : 'Sans'}</button>
    <button data-a="close" title="Close reader mode (Esc)">✕ Close</button></div>
    <article class="${o.font === 'sans' ? 'sans' : 'serif'}">
      ${art.siteName ? `<div class="site">${esc(art.siteName)}</div>` : '<div style="height:28px"></div>'}
      <h1 class="title">${esc(art.title)}</h1>
      ${art.byline ? `<div class="by">${esc(art.byline)}</div>` : '<div style="height:18px"></div>'}
      <div class="body"></div>
    </article></div>`;
  root.querySelector('.body').appendChild(document.importNode(tpl.content, true));
  const articleEl = root.querySelector('article');
  let size = o.size, font = o.font;
  const apply = () => { articleEl.style.fontSize = size + 'px'; };
  apply();
  const prevOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = 'hidden';
  const tell = (closed) => console.debug('__openpage_reader__' + JSON.stringify({ closed, size, font }));
  const onKey = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); close(); } };
  function close() {
    host.remove(); document.documentElement.style.overflow = prevOverflow;
    window.removeEventListener('keydown', onKey, true);
    window.__opReader = null; tell(true);
  }
  root.querySelector('.bar').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'close') return close();
    if (a === 'bigger') size = Math.min(32, size + 2);
    if (a === 'smaller') size = Math.max(14, size - 2);
    if (a === 'font') { font = font === 'sans' ? 'serif' : 'sans'; articleEl.className = font; b.textContent = font === 'sans' ? 'Serif' : 'Sans'; }
    apply(); tell(false);
  });
  window.addEventListener('keydown', onKey, true);
  document.documentElement.appendChild(host);
  // Go into the browser's top layer so the article sits above the page's own pop-ups and dialogs.
  try { host.popover = 'manual'; host.showPopover(); } catch {}
  root.querySelector('.wrap').focus?.();
  window.__opReader = { close };
  return { opened: true };
}

// Colors that match the browser's look (theme, skin and accent).
function colorsFor({ theme, accent, skin }) {
  const light = theme === 'light';
  const base = light
    ? { text: '#1d1d1f', muted: '#6e6e73', card: 'transparent', btn: 'rgba(0,0,0,.06)', btnHover: 'rgba(0,0,0,.11)', line: 'rgba(0,0,0,.12)', bg: '#faf8f4', barBg: 'rgba(250,248,244,.96)' }
    : { text: '#e8e8ec', muted: '#9a9aa3', card: 'transparent', btn: 'rgba(255,255,255,.08)', btnHover: 'rgba(255,255,255,.14)', line: 'rgba(255,255,255,.14)', bg: '#16171b', barBg: 'rgba(22,23,27,.96)' };
  if (skin) {
    base.bg = `linear-gradient(115deg, ${skin.colors.join(', ')}) fixed`;
    base.card = light ? 'rgba(255,255,255,.72)' : 'rgba(0,0,0,.32)';
    base.barBg = 'rgba(0,0,0,0)';
  }
  return { ...base, accent: accent || '#3ecf8e' };
}

const readerable = (wc) => wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: READERABLE + '\n;isProbablyReaderable(document, { minContentLength: 300 });' }])
  .then(Boolean).catch(() => false);

const toggle = (wc, opts) => wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: READABILITY + `\n;(${overlay.toString()})(${JSON.stringify(opts)});` }])
  .catch((e) => ({ error: String(e && e.message || e) }));

// The overlay reports font changes / closing through a console message the page can't see.
function parseMessage(msg) {
  const m = /^__openpage_reader__(\{.*\})$/.exec(String(msg || ''));
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}

module.exports = { readerable, toggle, colorsFor, parseMessage };
