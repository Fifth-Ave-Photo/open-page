// Translate web pages in place, like Chrome: the page's text is sent to Google Translate and the
// translations are swapped into the page. Text added later (infinite scroll, chat apps) is translated
// too while the page stays translated. "Show original" puts every piece of text back.
// Runs in its own isolated world, so the page's scripts can't see or interfere with it.
const { net } = require('electron');

const WORLD = 1012;
const ENDPOINT = process.env.OPENPAGE_TRANSLATE_URL || 'https://translate.googleapis.com/translate_a/t?client=gtx&sl=auto&tl=';
const MAX_ITEMS = 80, MAX_CHARS = 4000, PARALLEL = 3;

// Collects text nodes not yet seen. First call walks the whole page and starts watching for new text;
// later calls return only text that appeared since. Returns [[id, text], …].
const COLLECT = `(() => {
  const S = window.__opTr || (window.__opTr = { nodes: [], orig: [], seen: new WeakSet(), queue: [], obs: null, on: false });
  const SKIP = 'script,style,noscript,code,pre,kbd,samp,textarea,svg,math,[translate="no"],.notranslate,[contenteditable=""],[contenteditable="true"]';
  const out = [];
  const add = (n) => {
    if (S.seen.has(n)) return;
    const v = n.nodeValue;
    if (!v || !/\\p{L}/u.test(v)) return;
    const p = n.parentElement;
    if (!p || p.closest(SKIP)) return;
    S.seen.add(n); S.nodes.push(n); S.orig.push(v);
    out.push([S.nodes.length - 1, v.trim()]);
  };
  const walk = (root) => { if (root.nodeType === 3) return add(root); const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) add(n); };
  const body = document.body || document.documentElement;
  if (!S.on) {
    S.on = true;
    walk(body);
    if (document.title && !S.title) { S.title = document.title; out.push([-1, document.title]); }
    S.obs = new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) S.queue.push(n); });
    S.obs.observe(body, { childList: true, subtree: true });
  } else {
    for (const n of S.queue.splice(0)) if (n.isConnected) walk(n);
  }
  return out.slice(0, 4000);
})()`;

const APPLY = (list, lang) => `((list, lang) => {
  const S = window.__opTr; if (!S) return;
  for (const [id, t] of list) {
    if (id === -1) { document.title = t; continue; }
    const n = S.nodes[id], o = S.orig[id];
    if (n && n.isConnected) n.nodeValue = o.match(/^\\s*/)[0] + t + o.match(/\\s*$/)[0];
  }
  if (!S.lang0) S.lang0 = document.documentElement.getAttribute('lang') || '';
  document.documentElement.setAttribute('lang', lang);
})(${JSON.stringify(list)}, ${JSON.stringify(lang)})`;

const RESTORE = `(() => {
  const S = window.__opTr; if (!S) return;
  if (S.obs) S.obs.disconnect();
  S.nodes.forEach((n, i) => { if (n.isConnected) n.nodeValue = S.orig[i]; });
  if (S.title) document.title = S.title;
  if (S.lang0 !== undefined) { if (S.lang0) document.documentElement.setAttribute('lang', S.lang0); else document.documentElement.removeAttribute('lang'); }
  delete window.__opTr;
})()`;

// Small cache so text that repeats across pages (menus, footers) isn't sent again.
const cache = new Map();
const remember = (k, v) => { cache.set(k, v); if (cache.size > 20000) cache.delete(cache.keys().next().value); };

async function googleTranslate(texts, tl) {
  const r = await net.fetch(ENDPOINT + encodeURIComponent(tl), {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: texts.map(q => 'q=' + encodeURIComponent(q)).join('&')
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  let j = await r.json();
  if (!Array.isArray(j)) j = [[String(j)]];
  if (texts.length === 1 && typeof j[0] === 'string') j = [j];
  return j.map(x => (Array.isArray(x) ? { text: String(x[0] ?? ''), from: x[1] || '' } : { text: String(x), from: '' }));
}

// Translate [[id, text], …] → [[id, translation], …], plus the language Google detected.
async function translateItems(items, tl) {
  const out = [], need = [], langs = {};
  for (const [id, text] of items) {
    const c = cache.get(tl + '\u0000' + text);
    if (c) { out.push([id, c.text]); if (c.from) langs[c.from] = (langs[c.from] || 0) + text.length; } else need.push([id, text]);
  }
  const batches = []; let cur = [], chars = 0;
  for (const it of need) {
    if (cur.length && (cur.length >= MAX_ITEMS || chars + it[1].length > MAX_CHARS)) { batches.push(cur); cur = []; chars = 0; }
    cur.push(it); chars += it[1].length;
  }
  if (cur.length) batches.push(cur);
  let failed = null;
  for (let i = 0; i < batches.length; i += PARALLEL) {
    await Promise.all(batches.slice(i, i + PARALLEL).map(async (b) => {
      try {
        const res = await googleTranslate(b.map(x => x[1]), tl);
        b.forEach(([id, text], k) => {
          const r = res[k]; if (!r || !r.text) return;
          remember(tl + '\u0000' + text, r);
          out.push([id, r.text]);
          if (r.from) langs[r.from] = (langs[r.from] || 0) + text.length;
        });
      } catch (e) { failed = e; }
    }));
  }
  if (failed && !out.length) throw failed;
  const from = Object.entries(langs).sort((a, b) => b[1] - a[1])[0];
  return { out, from: from ? from[0] : '' };
}

const run = (wc, code) => wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code }]);

// Translate the page now, then keep translating new text every couple of seconds until shown original
// or the tab navigates. onState is told { lang, from, busy, error }.
async function translatePage(wc, tl, onState) {
  stop(wc);
  const job = { tl, alive: true, timer: null };
  jobs.set(wc.id, job);
  onState({ lang: tl, busy: true });
  try {
    const items = await run(wc, COLLECT);
    const { out, from } = await translateItems(items || [], tl);
    if (!job.alive) return;
    await run(wc, APPLY(out, tl));
    job.from = from;
    onState({ lang: tl, from, busy: false });
  } catch (e) {
    jobs.delete(wc.id);
    onState({ lang: null, busy: false, error: String(e && e.message || e) });
    return;
  }
  const tick = async () => {
    if (!job.alive || wc.isDestroyed()) return;
    try {
      const items = await run(wc, COLLECT);
      if (items && items.length) { const { out } = await translateItems(items, tl); if (job.alive) await run(wc, APPLY(out, tl)); }
    } catch {}
    if (job.alive) job.timer = setTimeout(tick, 1500);
  };
  job.timer = setTimeout(tick, 1500);
}

const jobs = new Map();
function stop(wc) {
  const j = jobs.get(wc.id);
  if (j) { j.alive = false; clearTimeout(j.timer); jobs.delete(wc.id); }
}
async function showOriginal(wc) {
  stop(wc);
  try { await run(wc, RESTORE); } catch {}
}

// The page's own language, from <html lang> or Content-Language.
async function pageLanguage(wc) {
  try {
    const l = await wc.executeJavaScript(`(document.documentElement.getAttribute('lang') || (document.querySelector('meta[http-equiv="content-language" i]') || {}).content || '').trim()`);
    return String(l || '').toLowerCase().split(/[-_,\s]/)[0];
  } catch { return ''; }
}

module.exports = { translatePage, showOriginal, stop, pageLanguage, translateItems };
