// Runs after electron-builder signs the app.
//  • Windows: castLabs VMP-signs the (already Authenticode-signed) app, when CASTLABS_VMP=1.
//  • macOS: notarizes with Apple, when APPLE_ID, APPLE_APP_SPECIFIC_PASSWORD and APPLE_TEAM_ID are set.
const path = require('path');
const { execSync } = require('child_process');

exports.default = async function (ctx) {
  const plat = ctx.electronPlatformName;
  if (plat === 'win32' && process.env.CASTLABS_VMP === '1') {
    console.log('  • castLabs VMP signing (Windows)');
    execSync(`python3 -m castlabs_evs.vmp sign-pkg "${ctx.appOutDir}"`, { stdio: 'inherit' });
  }
  if (plat === 'darwin') {
    const { APPLE_ID, APPLE_APP_SPECIFIC_PASSWORD, APPLE_TEAM_ID } = process.env;
    if (!APPLE_ID || !APPLE_APP_SPECIFIC_PASSWORD || !APPLE_TEAM_ID) return console.log('  • skipping notarization (Apple credentials not set)');
    const { notarize } = require('@electron/notarize');
    const appPath = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.app`);
    console.log('  • notarizing', appPath);
    await notarize({ appPath, appleId: APPLE_ID, appleIdPassword: APPLE_APP_SPECIFIC_PASSWORD, teamId: APPLE_TEAM_ID });
  }
};
