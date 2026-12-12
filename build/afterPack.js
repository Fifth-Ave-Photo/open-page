// When building the Windows app on Linux/macOS without Wine, set the .exe icon and
// version info with resedit (pure JS). On Windows, electron-builder handles this itself.
const path = require('path');
const fs = require('fs');

async function hardenWithFuses(ctx) {
  // Electron fuses: lock down the shipped binary.
  // macOS fuses are only flipped when building on a Mac, where the app is re-signed afterwards
  // (changing the binary on Linux would break the signature Apple Silicon requires).
  const plat = ctx.electronPlatformName;
  // castLabs only VMP-signs (Netflix etc.) a Windows exe that is byte-for-byte their original release.
  if (plat === 'win32') return console.log('  • fuses: skipped for Windows (castLabs signing needs the original exe)');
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

// electron-builder writes an "asar integrity" resource into the Windows exe; put castLabs' untouched exe back
// (Electron only checks that resource when its integrity fuse is on, which it is not here).
async function restoreOriginalWinExe(ctx) {
  const os = require('os'), { execFileSync } = require('child_process');
  const ver = require(path.join(ctx.packager.info.projectDir, 'node_modules', 'electron', 'package.json')).version;
  let zip = path.join(process.env.ELECTRON_CACHE || path.join(os.homedir(), process.platform === 'win32' ? 'AppData/Local/electron/Cache' : process.platform === 'darwin' ? 'Library/Caches/electron' : '.cache/electron'), `electron-v${ver}-win32-${ctx.arch === 1 ? 'x64' : ctx.arch === 3 ? 'arm64' : 'ia32'}.zip`);
  // electron-builder 26 keeps downloads in a hashed sub-folder of the cache; look there too.
  if (!fs.existsSync(zip)) {
    const dir = path.dirname(zip), name = path.basename(zip);
    const hit = fs.existsSync(dir) && fs.readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory()).map((d) => path.join(dir, d.name, name)).find((f) => fs.existsSync(f));
    if (hit) zip = hit;
  }
  if (!fs.existsSync(zip)) throw new Error('castLabs Electron zip not found: ' + zip);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'opexe-'));
  execFileSync(require('7zip-bin').path7za, ['e', '-y', `-o${tmp}`, zip, 'electron.exe'], { stdio: 'ignore' });
  fs.copyFileSync(path.join(tmp, 'electron.exe'), path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.exe`));
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('  • Windows exe: castLabs original restored (ready for VMP signing)');
  // castLabs VMP signature for that exact exe (made once with EVS; valid ~3.5 years). Re-sign when Electron changes.
  const sig = path.join(ctx.packager.info.projectDir, 'build', 'winsig', 'Open Page.exe.sig');
  if (fs.existsSync(sig)) { fs.copyFileSync(sig, path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.exe.sig`)); console.log('  • Windows exe: castLabs VMP signature added'); }
}

exports.default = async function (ctx) {
  try { await hardenWithFuses(ctx); } catch (e) { console.error('  • fuses failed:', e.message); throw e; }
  // macOS: castLabs VMP signature must be applied BEFORE Apple code signing.
  if (ctx.electronPlatformName === 'darwin' && process.env.CASTLABS_VMP === '1') {
    console.log('  • castLabs VMP signing (macOS)');
    require('child_process').execSync(`python3 -m castlabs_evs.vmp sign-pkg "${ctx.appOutDir}"`, { stdio: 'inherit' });
  }
  // Windows icon/version info is NOT written into the exe: castLabs refuses to sign a modified exe.
  if (ctx.electronPlatformName === 'win32') return restoreOriginalWinExe(ctx);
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
