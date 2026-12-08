// Ad & tracker domains blocked by Page Shield.
// A request is blocked if its hostname equals one of these or is a subdomain of one.
const DOMAINS = [
  // Google ads / analytics
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'google-analytics.com',
  'googletagservices.com', 'adservice.google.com', 'pagead2.googlesyndication.com',
  // Ad exchanges & networks
  'amazon-adsystem.com', 'adnxs.com', 'criteo.com', 'criteo.net', 'taboola.com', 'outbrain.com',
  'pubmatic.com', 'rubiconproject.com', 'openx.net', 'casalemedia.com', 'advertising.com',
  'adsrvr.org', 'bidswitch.net', 'smartadserver.com', 'yieldmo.com', 'sharethrough.com',
  'teads.tv', '33across.com', 'indexww.com', 'contextual.media.net', 'zedo.com', 'adform.net',
  'serving-sys.com', 'mathtag.com', 'adroll.com', 'mgid.com', 'revcontent.com', 'popads.net',
  'propellerads.com', 'exoclick.com', 'adcolony.com', 'moatads.com', 'doubleverify.com',
  'adsafeprotected.com', 'sonobi.com', 'lijit.com', 'gumgum.com', 'triplelift.com',
  'spotxchange.com', 'springserve.com', 'contextweb.com', 'districtm.io', 'emxdgt.com',
  // Trackers & data brokers
  'scorecardresearch.com', 'quantserve.com', 'quantcount.com', 'hotjar.com', 'demdex.net',
  'krxd.net', 'bluekai.com', 'everesttech.net', 'rlcdn.com', 'clarity.ms', 'bat.bing.com',
  'ads.linkedin.com', 'analytics.tiktok.com', 'ads-twitter.com', 'ads-api.twitter.com',
  'connect.facebook.net', 'pixel.facebook.com', 'an.facebook.com', 'agkn.com', 'adsymptotic.com',
  'tapad.com', 'crwdcntrl.net', 'exelator.com', 'eyeota.net', 'id5-sync.com', 'liadm.com',
  'chartbeat.com', 'chartbeat.net', 'newrelic-ads.com', 'fullstory.com', 'mouseflow.com',
  'luckyorange.com', 'inspectlet.com', 'crazyegg.com'
];

const SET = new Set(DOMAINS);

function isBlocked(url) {
  let host;
  try { host = new URL(url).hostname; } catch { return false; }
  // Walk up the hostname: a.b.example.com -> b.example.com -> example.com
  while (host.includes('.')) {
    if (SET.has(host)) return true;
    host = host.slice(host.indexOf('.') + 1);
  }
  return false;
}

module.exports = { isBlocked, count: DOMAINS.length };
