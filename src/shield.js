// Page Shield + Safe Browsing, powered by the Ghostery filter engine (MPL-2.0, used unmodified).
//  • Ads & trackers: EasyList, EasyPrivacy, Peter Lowe's list and uBlock Origin lists. A copy is
//    bundled with the app (works offline from first launch) and refreshed from the web every day.
//  • Dangerous sites: phishing + malware URL lists (malware-filter project), downloaded at runtime
//    and refreshed daily. Matching pages show a warning instead of loading.
const { app, net } = require('electron');
const fs = require('fs');
const path = require('path');
const { FiltersEngine, Request, adsAndTrackingLists, fullLists } = require('@ghostery/adblocker');
const fallback = require('./blocklist');
const { parse } = require('tldts-experimental');   // ships with the Ghostery engine

const BUNDLED = path.join(__dirname, '..', 'assets', 'filters', 'ads-tracking.bin');
const BUNDLED_STRICT = path.join(__dirname, '..', 'assets', 'filters', 'full.bin');
const BUNDLED_META = path.join(__dirname, '..', 'assets', 'filters', 'meta.json');
const dir = () => path.join(app.getPath('userData'), 'filters');
const SECURITY_LISTS = [
  ['https://malware-filter.gitlab.io/malware-filter/phishing-filter.txt',
    'https://curbengh.github.io/phishing-filter/phishing-filter.txt',
    'https://malware-filter.pages.dev/phishing-filter.txt'],
  ['https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-online.txt',
    'https://curbengh.github.io/urlhaus-filter/urlhaus-filter-online.txt',
    'https://malware-filter.pages.dev/urlhaus-filter-online.txt']
];
const DAY = 24 * 60 * 60 * 1000;

let ads = null, strict = null, security = null;   // ads = Standard, strict = Standard + cookie banners & annoyances
const status = { adsSource: 'built-in list', adsUpdated: null, securityUpdated: null, error: null };

const TYPE = {
  mainFrame: 'main_frame', subFrame: 'sub_frame', stylesheet: 'stylesheet', script: 'script', image: 'image',
  font: 'font', object: 'object', xhr: 'xmlhttprequest', ping: 'ping', cspReport: 'csp_report',
  media: 'media', webSocket: 'websocket', other: 'other'
};

function loadEngine(file) {
  try { return FiltersEngine.deserialize(new Uint8Array(fs.readFileSync(file))); } catch { return null; }
}
const mtime = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };

function init() {
  // Prefer a newer downloaded copy over the bundled one.
  const cached = path.join(dir(), 'ads-tracking.bin');
  let bundledTime = 0;
  try { bundledTime = Date.parse(JSON.parse(fs.readFileSync(BUNDLED_META, 'utf8')).updated) || 0; } catch {}
  // Engines saved before 2.0.9 have no element-hiding rules: only use a downloaded copy that has them.
  const withCosmetics = (e) => e && e.config && e.config.loadCosmeticFilters ? e : null;
  if (mtime(cached) > bundledTime) { ads = withCosmetics(loadEngine(cached)); if (ads) Object.assign(status, { adsSource: 'filter lists', adsUpdated: new Date(mtime(cached)).toISOString() }); }
  if (!ads) { ads = loadEngine(BUNDLED); if (ads) Object.assign(status, { adsSource: 'filter lists', adsUpdated: bundledTime ? new Date(bundledTime).toISOString() : null }); }
  const cachedStrict = path.join(dir(), 'full.bin');
  if (mtime(cachedStrict) > bundledTime) strict = withCosmetics(loadEngine(cachedStrict));
  if (!strict) strict = loadEngine(BUNDLED_STRICT);
  const sec = path.join(dir(), 'security.bin');
  security = loadEngine(sec);
  if (security) status.securityUpdated = new Date(mtime(sec)).toISOString();

  // Refresh in the background shortly after launch, then daily.
  const due = (f) => Date.now() - mtime(f) > DAY;
  setTimeout(() => { if (due(cached) || due(cachedStrict) || due(sec)) refresh().catch(() => {}); }, 8000).unref?.();
  setInterval(() => refresh().catch(() => {}), DAY).unref?.();
}

const fetcher = (url) => net.fetch(url, { cache: 'no-store' });

async function fetchFirst(urls) {
  for (const u of urls) {
    try { const r = await fetcher(u); if (r.ok) { const t = await r.text(); if (t.length > 1000) return t; } } catch {}
  }
  return null;
}

async function refresh() {
  fs.mkdirSync(dir(), { recursive: true });
  try {
    const engine = await FiltersEngine.fromLists(fetcher, adsAndTrackingLists, { enableCompression: true, loadCosmeticFilters: true });
    fs.writeFileSync(path.join(dir(), 'ads-tracking.bin'), Buffer.from(engine.serialize()));
    ads = engine;
    const full = await FiltersEngine.fromLists(fetcher, fullLists, { enableCompression: true, loadCosmeticFilters: true });
    fs.writeFileSync(path.join(dir(), 'full.bin'), Buffer.from(full.serialize()));
    strict = full;
    Object.assign(status, { adsSource: 'filter lists', adsUpdated: new Date().toISOString(), error: null });
  } catch (e) { status.error = 'Could not update ad lists'; }
  try {
    const texts = (await Promise.all(SECURITY_LISTS.map(fetchFirst))).filter(Boolean);
    if (texts.length) {
      const engine = FiltersEngine.parse(texts.join('\n'), { loadCosmeticFilters: false, enableCompression: true });
      fs.writeFileSync(path.join(dir(), 'security.bin'), Buffer.from(engine.serialize()));
      security = engine;
      status.securityUpdated = new Date().toISOString();
    }
  } catch (e) { status.error = 'Could not update security lists'; }
  return status;
}

const engineFor = (level) => (level === 'strict' && strict) || ads;

// Ads & trackers for sub-resources. Returns { block, redirect }.
function match(url, sourceUrl, resourceType, level) {
  const eng = engineFor(level);
  if (!eng) return { block: fallback.isBlocked(url) };
  try {
    const r = eng.match(Request.fromRawDetails({ url, sourceUrl: sourceUrl || undefined, type: TYPE[resourceType] || 'other' }));
    if (r.redirect && r.redirect.dataUrl) return { block: true, redirect: r.redirect.dataUrl };
    return { block: !!r.match };
  } catch { return { block: false }; }
}

// Element hiding (empty ad boxes, sponsored posts) and ad-stripping scripts (e.g. YouTube) for one page/frame.
function cosmetics(url, level) {
  const eng = engineFor(level);
  if (!eng) return null;
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return null;
    const p = parse(url);
    const hostname = p.hostname || u.hostname, domain = p.domain || hostname;
    const r = eng.getCosmeticsFilters({ url, hostname, domain, getBaseRules: true, getInjectionRules: true, getExtendedRules: false, getRulesFromDOM: false, getRulesFromHostname: true });
    if (!r || !r.active) return null;
    return { styles: r.styles || '', scripts: r.scripts || [] };
  } catch { return null; }
}

// Generic element hiding, chosen from the class names / ids / links actually present in the page.
function cosmeticsForDom(url, level, { classes, ids, hrefs }) {
  const eng = engineFor(level);
  if (!eng) return '';
  try {
    const p = parse(url);
    const hostname = p.hostname || '', domain = p.domain || hostname;
    const r = eng.getCosmeticsFilters({ url, hostname, domain, classes, ids, hrefs, getBaseRules: false, getInjectionRules: false, getExtendedRules: false, getRulesFromDOM: true, getRulesFromHostname: false });
    return r && r.active ? r.styles || '' : '';
  } catch { return ''; }
}

// Phishing / malware pages (and uBlock's "badware" list for whole pages).
function isDangerous(url) {
  try {
    const req = Request.fromRawDetails({ url, type: 'main_frame' });
    if (security && security.match(req).match) return true;
    if (ads && ads.match(req).match) return true;
  } catch {}
  return false;
}

module.exports = { init, refresh, match, cosmetics, cosmeticsForDom, isDangerous, status: () => ({ ...status, securityReady: !!security }) };
