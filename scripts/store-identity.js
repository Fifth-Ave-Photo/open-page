// Puts Open Page's Microsoft Store identity into package.json before building the Store package.
// The values come from Partner Center → Open Page → Product identity, and must match it exactly:
//   MS_STORE_IDENTITY_NAME   Package/Identity/Name                     e.g. 12345Company.OpenPage
//   MS_STORE_PUBLISHER       Package/Identity/Publisher                e.g. CN=XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX
//   MS_STORE_PUBLISHER_NAME  Package/Properties/PublisherDisplayName   e.g. Fifth Avenue Photographic LLC
// With none of them set, the placeholders in package.json stay: fine for testing, refused by the Store.
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'package.json');
const env = (k) => (process.env[k] || '').trim();
const id = { identityName: env('MS_STORE_IDENTITY_NAME'), publisher: env('MS_STORE_PUBLISHER'), publisherDisplayName: env('MS_STORE_PUBLISHER_NAME') };
const given = Object.values(id).filter(Boolean).length;
if (!given) {
  console.log('No Store identity set: building a TEST package with placeholder identity.');
} else if (given < 3) {
  console.error('Set all three: MS_STORE_IDENTITY_NAME, MS_STORE_PUBLISHER and MS_STORE_PUBLISHER_NAME.');
  process.exit(1);
} else if (!/^CN=/.test(id.publisher)) {
  console.error('MS_STORE_PUBLISHER must start with "CN=".');
  process.exit(1);
} else {
  const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
  Object.assign(pkg.build.appx, id);
  fs.writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n');
  console.log(`Store identity: ${id.identityName} / ${id.publisherDisplayName}`);
}
