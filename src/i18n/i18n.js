// Open Page translations. One small engine used everywhere:
//  - the main process require()s it to translate native menus and dialogs;
//  - every openpage:// page loads it as /i18n.js (served with the current language's dictionary)
//    and it translates the page's text, tooltips and placeholders as they appear.
// Dictionaries map the English text to the translation. "{name}" marks a part that changes
// (a number, a site name); missing entries simply stay in English.
(function (root) {
  const LANGS = {
    en: { name: 'English' }, es: { name: 'Español' }, fr: { name: 'Français' }, de: { name: 'Deutsch' },
    pt: { name: 'Português' }, it: { name: 'Italiano' }, ja: { name: '日本語' }, zh: { name: '中文（简体）' },
    ko: { name: '한국어' }, ru: { name: 'Русский' }, ar: { name: 'العربية', rtl: true }
  };

  const reEsc = (s) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  const norm = (s) => s.replace(/\s+/g, ' ').trim();

  function make(dict) {
    const exact = new Map(), pats = [];
    for (const [k, v] of Object.entries(dict || {})) {
      if (typeof v !== 'string' || !v) continue;
      const key = norm(k);
      if (/\{\w+\}/.test(key)) {
        const names = [];
        const src = key.split(/(\{\w+\})/).map(p => {
          const m = p.match(/^\{(\w+)\}$/);
          if (m) { names.push(m[1]); return '([\\s\\S]+?)'; }
          return reEsc(p);
        }).join('');
        pats.push({ re: new RegExp('^' + src + '$'), names, v, weight: key.replace(/\{\w+\}/g, '').length });
      } else exact.set(key, v);
    }
    pats.sort((a, b) => b.weight - a.weight);
    const t = (s, depth = 0) => {
      if (typeof s !== 'string' || !s || (!exact.size && !pats.length)) return s;
      const core = norm(s);
      if (!core) return s;
      let r = exact.get(core);
      if (r == null && depth < 3) {
        for (const p of pats) {
          const m = core.match(p.re);
          if (!m) continue;
          r = p.v.replace(/\{(\w+)\}/g, (all, n) => { const i = p.names.indexOf(n); return i < 0 ? all : t(m[i + 1], depth + 1); });
          break;
        }
      }
      if (r == null) return s;
      return s.match(/^\s*/)[0] + r + s.match(/\s*$/)[0];
    };
    t.has = (s) => t(s) !== s;
    t.size = exact.size + pats.length;
    return t;
  }

  // Translate a document live. Elements (or their ancestors) marked translate="no" are left alone —
  // that's where page titles, bookmark names and other things you typed are shown.
  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  const INLINE = /^(B|I|EM|STRONG|CODE|A|BR|SMALL|U|SPAN)$/;
  function translateDocument(doc, t, opts = {}) {
    if (!t || !t.size) return;
    const miss = opts.collect ? (root.__i18nMiss = root.__i18nMiss || new Set()) : null;
    const done = new WeakMap();   // node -> text we last wrote (stops loops)
    const skip = (el) => el && el.closest && el.closest('[translate="no"], script, style, textarea, [contenteditable="true"]');
    const skipAttr = (el) => el && el.closest && el.closest('[translate="no"], script, style');   // a text box's placeholder is still translated
    const tx = (s) => { const r = t(s); if (miss && r === s && /[A-Za-z]{2}/.test(s)) miss.add(norm(s)); return r; };
    const doText = (n) => {
      const v = n.nodeValue;
      if (!v || !v.trim() || done.get(n) === v || skip(n.parentElement)) return;
      const r = tx(v);
      done.set(n, r);
      if (r !== v) n.nodeValue = r;
    };
    const doAttrs = (el) => {
      for (const a of ATTRS) {
        const v = el.getAttribute && el.getAttribute(a);
        if (!v) continue;
        const r = tx(v);
        if (r !== v) el.setAttribute(a, r);
      }
      if (el.tagName === 'INPUT' && /^(button|submit)$/i.test(el.type) && el.value) { const r = tx(el.value); if (r !== el.value) el.value = r; }
    };
    // A sentence with <b>, <a>, <kbd>… inside is translated as one piece, markup included.
    const doRich = (el) => {
      if (!el.children.length || ![...el.children].every(c => INLINE.test(c.tagName) && !c.children.length)) return false;
      // only real sentences with markup inside — not a box that just holds a few labelled parts
      if (![...el.childNodes].some(n => n.nodeType === 3 && /[A-Za-z]{2}/.test(n.nodeValue))) return false;
      const h = norm(el.innerHTML);
      if (!/[A-Za-z]{2}/.test(el.textContent)) return false;
      const r = t(h);
      if (r === h) { if (miss) { miss.add(h); return true; } return false; }
      el.innerHTML = r;
      return true;
    };
    const walk = (node) => {
      if (node.nodeType === 3) return doText(node);
      if (node.nodeType !== 1) return;
      if (skip(node)) { if (!skipAttr(node)) doAttrs(node); return; }
      doAttrs(node);
      if (doRich(node)) return;
      for (const c of [...node.childNodes]) walk(c);
    };
    walk(doc.documentElement);
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') doText(m.target);
        else if (m.type === 'attributes') { if (!skipAttr(m.target)) doAttrs(m.target); }
        else for (const n of m.addedNodes) { const p = n.parentElement; if (n.nodeType === 1 && p && !skip(p) && doRich(p)) continue; walk(n); }
      }
    }).observe(doc.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  // Called by the served /i18n.js: translate this page into the chosen language.
  function boot(dict, o = {}) {
    const t = make(o.collect && !Object.keys(dict || {}).length ? { '\u0000': '-' } : dict);
    const de = document.documentElement;
    de.lang = o.lang || 'en';
    if (o.rtl) { if (o.whole) de.dir = 'rtl'; else de.classList.add('i18n-rtl'); }
    root.opT = t;
    if (t.size) translateDocument(document, t, { collect: o.collect });
  }

  const api = { LANGS, make, translateDocument, norm, boot };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OPI18N = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
