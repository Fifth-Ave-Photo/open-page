// macOS signing hook for electron-builder: sign by the certificate's unique SHA-1 ID, not its name.
// A Mac can hold two Developer ID certificates with the same name; codesign then stops with "ambiguous".
// electron-builder finds the ID itself (opts.identity) but swaps it for the name in its default signer.
exports.sign = async function (opts) {
  if (!/^[0-9A-F]{40}$/i.test(opts.identity || '')) throw new Error('signByHash: no certificate ID was found, so nothing was signed.');
  console.log('  • signing with certificate', opts.identity);
  return require('app-builder-lib/out/codeSign/macCodeSign').sign(opts);
};
