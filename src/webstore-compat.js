// Chrome Web Store compatibility. The store only offers "Add to Chrome" when the browser's brand
// hints (navigator.userAgentData) include "Google Chrome". Open Page runs the same Chromium engine,
// so on the Web Store only we add that brand. Every other site sees the normal Chromium hints.
const { webFrame, ipcRenderer } = require('electron');

// Ad blocker: hide ad boxes and run ad-stripping scripts (YouTube etc.) as the page starts.
// The browser decides (on/off, per-site allow, Standard/Strict); this only applies the answer.
if (/^https?:$/.test(location.protocol)) {
  try {
    const c = ipcRenderer.sendSync('op-cosmetics', location.href);
    if (c) {
      if (c.styles) {   // as early as possible, and again once the document exists (an insert before that can be lost)
        try { webFrame.insertCSS(c.styles, { cssOrigin: 'user' }); } catch {}
        document.addEventListener('readystatechange', () => { try { webFrame.insertCSS(c.styles, { cssOrigin: 'user' }); } catch {} }, { once: true });
      }
      for (const js of c.scripts || []) webFrame.executeJavaScript(js).catch(() => {});
    }
    if (c) {
      // Hide generic ad boxes: report new class names / ids / links as the page builds, get matching hiding rules back.
      const seen = { classes: new Set(), ids: new Set(), hrefs: new Set() };
      let pending = null;
      const scan = (root) => {
        const fresh = { classes: [], ids: [], hrefs: [] };
        const add = (k, v) => { if (v && !seen[k].has(v)) { seen[k].add(v); fresh[k].push(v); } };
        const els = root.querySelectorAll ? root.querySelectorAll('[class],[id],a[href]') : [];
        const one = (el) => {
          if (el.classList) for (const cl of el.classList) add('classes', cl);
          if (el.id) add('ids', el.id);
          if (el.tagName === 'A' && el.href) add('hrefs', el.href);
        };
        if (root.nodeType === 1) one(root);
        for (let i = 0; i < els.length && i < 5000; i++) one(els[i]);
        if (fresh.classes.length || fresh.ids.length || fresh.hrefs.length)
          ipcRenderer.invoke('op-cosmetics-dom', location.href, fresh).then((css) => { if (css) webFrame.insertCSS(css, { cssOrigin: 'user' }); }).catch(() => {});
      };
      const queue = [];
      const flush = () => { pending = null; const roots = queue.splice(0); for (const r of roots) if (r.isConnected !== false) scan(r); };
      const later = (r) => { queue.push(r); if (!pending) pending = setTimeout(flush, 120); };
      document.addEventListener('DOMContentLoaded', () => {
        scan(document.documentElement);
        new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) later(n); })
          .observe(document.documentElement, { childList: true, subtree: true });
      }, { once: true });
    }
  } catch {}
}

if (location.hostname === 'chromewebstore.google.com') {
  webFrame.executeJavaScript(`(() => {
    const uad = navigator.userAgentData;
    if (!uad || uad.__openPage) return;
    const v = (uad.brands.find(b => b.brand === 'Chromium') || { version: '142' }).version;
    const brands = [{ brand: 'Google Chrome', version: v }, { brand: 'Chromium', version: v }, { brand: 'Not_A Brand', version: '24' }];
    const orig = uad.getHighEntropyValues.bind(uad);
    const fake = {
      __openPage: true, brands, mobile: uad.mobile, platform: uad.platform,
      async getHighEntropyValues(hints) {
        const r = await orig(hints);
        r.brands = brands;
        if (r.fullVersionList) {
          const full = (r.fullVersionList.find(b => b.brand === 'Chromium') || {}).version || v;
          r.fullVersionList = [{ brand: 'Google Chrome', version: full }, { brand: 'Chromium', version: full }, { brand: 'Not_A Brand', version: '24.0.0.0' }];
        }
        return r;
      },
      toJSON() { return { brands, mobile: uad.mobile, platform: uad.platform }; }
    };
    Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => fake, configurable: true });
  })()`);
}

// Google sign-in: Open Page presents itself as Firefox there (see main.js), so hide Chrome-only signals that would contradict that.
if (/^accounts\.(google|youtube)\.com$/i.test(location.hostname)) {
  const SIGNIN_UA = navigator.platform.startsWith('Mac') ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0'
    : navigator.platform.startsWith('Win') ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0'
    : 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0';
  webFrame.executeJavaScript(`(() => {
    try {
      Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => undefined, configurable: true });
      Object.defineProperty(Navigator.prototype, 'vendor', { get: () => '', configurable: true });
      const ua = ${JSON.stringify(SIGNIN_UA)};
      Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ua, configurable: true });
      const av = ${JSON.stringify(SIGNIN_UA.slice(8, SIGNIN_UA.indexOf(';')) + ')')};
      Object.defineProperty(Navigator.prototype, 'appVersion', { get: () => av, configurable: true });
    } catch (e) {}
  })()`);
}
