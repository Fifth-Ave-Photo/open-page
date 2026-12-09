// Downloads the ad & tracker filter lists and saves ready-to-use engines into assets/filters/,
// so the ad blocker works fully from the very first launch, even offline.
//  • ads-tracking.bin — Standard: ads + trackers, incl. element hiding and ad-stripping scripts (YouTube etc.)
//  • full.bin        — Strict: Standard + cookie banners and other annoyances
// Run with: npm run build:filters
const fs = require('fs');
const path = require('path');
const { FiltersEngine, adsAndTrackingLists, fullLists } = require('@ghostery/adblocker');

(async () => {
  const out = path.join(__dirname, '..', 'assets', 'filters');
  fs.mkdirSync(out, { recursive: true });
  for (const [file, lists] of [['ads-tracking.bin', adsAndTrackingLists], ['full.bin', fullLists]]) {
    const engine = await FiltersEngine.fromLists(fetch, lists, { enableCompression: true, loadCosmeticFilters: true });
    const bin = Buffer.from(engine.serialize());
    fs.writeFileSync(path.join(out, file), bin);
    console.log(`Saved ${file}: ${(bin.length / 1e6).toFixed(1)} MB from ${lists.length} lists`);
  }
  fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify({ updated: new Date().toISOString(), cosmetic: true, standard: adsAndTrackingLists, strict: fullLists }, null, 2));
})().catch((e) => { console.error(e); process.exit(1); });
