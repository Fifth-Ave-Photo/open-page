// When building the Windows app on Linux/macOS without Wine, set the .exe icon and
// version info with resedit (pure JS). On Windows, electron-builder handles this itself.
const path = require('path');
const fs = require('fs');

async function hardenWithFuses(ctx) {
  // Electron fuses: lock down the shipped binary.
  // macOS fuses are only flipped when building on a Mac, where the app is re-signed afterwards
  // (changing the binary on Linux would break the signature Apple Silicon requires).
  const plat = ctx.electronPlatformName;
  if (plat === 'darwin' && process.platform !== 'darwin') return console.log('  • fuses: skipped for macOS (build on a Mac to apply)');
  const { flipFuses, FuseVersion, FuseV1Options } = require('@electron/fuses');
  const name = ctx.packager.appInfo.productFilename;
  const target = plat === 'darwin' ? path.join(ctx.appOutDir, `${name}.app`)
    : plat === 'win32' ? path.join(ctx.appOutDir, `${name}.exe`)
    : path.join(ctx.appOutDir, ctx.packager.executableName);
  await flipFuses(target, {
    version: FuseVersion.V1,
    resetAdHocDarwinSignature: plat === 'darwin',
    [FuseV1Options.RunAsNode]: false,                          // can't be abused as a Node.js runtime
    [FuseV1Options.EnableCookieEncryption]: true,              // cookies encrypted at rest
    [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
    [FuseV1Options.EnableNodeCliInspectArguments]: false,      // no --inspect debugging of the shipped app
    [FuseV1Options.OnlyLoadAppFromAsar]: true,                 // only runs its own packaged code
    [FuseV1Options.GrantFileProtocolExtraPrivileges]: false
  });
  console.log('  • fuses: hardened', path.basename(target));
}

exports.default = async function (ctx) {
  try { await hardenWithFuses(ctx); } catch (e) { console.error('  • fuses failed:', e.message); throw e; }
  // macOS: castLabs VMP signature must be applied BEFORE Apple code signing.
  if (ctx.electronPlatformName === 'darwin' && process.env.CASTLABS_VMP === '1') {
    console.log('  • castLabs VMP signing (macOS)');
    require('child_process').execSync(`python3 -m castlabs_evs.vmp sign-pkg "${ctx.appOutDir}"`, { stdio: 'inherit' });
  }
  if (ctx.electronPlatformName !== 'win32' || process.platform === 'win32') return;
  const ResEdit = await import('resedit');
  const PELibrary = await import('pe-library');
  const { productFilename } = ctx.packager.appInfo;
  const exePath = path.join(ctx.appOutDir, `${productFilename}.exe`);
  const icoPath = path.join(ctx.packager.info.projectDir, 'build', 'icon.ico');
  if (!fs.existsSync(icoPath)) return;

  const exe = PELibrary.NtExecutable.from(fs.readFileSync(exePath));
  const res = PELibrary.NtExecutableResource.from(exe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
    res.entries, groups.length ? groups[0].id : 1, groups.length ? groups[0].lang : 1033,
    ico.icons.map(i => i.data));

  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  const version = ctx.packager.appInfo.version.split('.').map(Number);
  vi.setFileVersion(...version, 0, 1033);
  vi.setProductVersion(...version, 0, 1033);
  vi.setStringValues({ lang: 1033, codepage: 1200 }, {
    FileDescription: ctx.packager.appInfo.productName,
    ProductName: ctx.packager.appInfo.productName,
    CompanyName: ctx.packager.appInfo.companyName || '',
    OriginalFilename: `${productFilename}.exe`,
    LegalCopyright: `Copyright © ${new Date().getFullYear()}`
  });
  vi.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log('  • afterPack: set Windows exe icon + version info');
};
