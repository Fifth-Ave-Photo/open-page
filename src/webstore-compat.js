// Chrome Web Store compatibility. The store only offers "Add to Chrome" when the browser's brand
// hints (navigator.userAgentData) include "Google Chrome". Open Page runs the same Chromium engine,
// so on the Web Store only we add that brand. Every other site sees the normal Chromium hints.
const { webFrame } = require('electron');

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
