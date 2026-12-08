// Downloads the ad & tracker filter lists and saves a ready-to-use engine into assets/filters/,
// so Page Shield works fully from the very first launch, even offline.
// Run with: npm run build:filters
const fs = require('fs');
const path = require('path');
const { FiltersEngine, adsAndTrackingLists } = require('@ghostery/adblocker');

(async () => {
  const out = path.join(__dirname, '..', 'assets', 'filters');
  fs.mkdirSync(out, { recursive: true });
  const engine = await FiltersEngine.fromLists(fetch, adsAndTrackingLists, { enableCompression: true, loadCosmeticFilters: false });
  const bin = Buffer.from(engine.serialize());
  fs.writeFileSync(path.join(out, 'ads-tracking.bin'), bin);
  fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify({ updated: new Date().toISOString(), lists: adsAndTrackingLists }, null, 2));
  console.log(`Saved filter engine: ${(bin.length / 1e6).toFixed(1)} MB from ${adsAndTrackingLists.length} lists`);
})().catch((e) => { console.error(e); process.exit(1); });
