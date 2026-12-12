// Drives a running Open Page (started with --remote-debugging-port=9222) through split view, reader mode and screenshots.
// Usage: node feature-test.mjs <step>   (steps run one by one from the workflow so it can take screen captures between them)
const step = process.argv[2];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function target(match) {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9222/json')).json();
      const t = list.find(x => match(x.url));
      if (t) return t;
    } catch {}
    await sleep(500);
  }
  throw new Error('target not found');
}
async function evaluate(t, expr) {
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const out = await new Promise((res) => {
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) res(d.result); };
    ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } }));
  });
  ws.close();
  return out && out.result ? out.result.value : out;
}
const ui = () => target(u => u.startsWith('openpage://ui/index.html'));
const send = async (a, arg) => evaluate(await ui(), `openPage.send(${JSON.stringify(a)}, ${JSON.stringify(arg ?? null)}), true`);
const q = async (expr) => evaluate(await ui(), expr);

if (step === 'split') {
  await send('splitView');
  await sleep(1500);
  await send('navigate', 'https://example.com/');
  await sleep(4000);
  console.log('ring visible:', await q("!document.querySelector('#splitRing').hidden"), 'divider:', await q("document.querySelector('#splitDivider').getBoundingClientRect().toJSON()"));
  console.log('split tabs:', await q("[...document.querySelectorAll('.tab.split')].map(t=>t.className)"));
}
if (step === 'splitfocus') {   // click into the left half: it should become the active tab
  const r = await q("(() => { const d = document.querySelector('#splitDivider').getBoundingClientRect(); return { x: d.left, y: d.top + d.height/2 }; })()");
  console.log('divider at', JSON.stringify(r));
}
if (step === 'ratio') { await send('splitRatio', 0.35); await sleep(800); }
if (step === 'exitsplit') { await send('exitSplit'); await sleep(1000); console.log('ring hidden:', await q("document.querySelector('#splitRing').hidden")); }
if (step === 'reader') {
  await send('activate', await q("state.tabs[0].id"));
  await sleep(1500);
  console.log('reader button visible:', await q("!document.querySelector('#reader').hidden"));
  await send('reader');
  await sleep(2500);
  console.log('reader on:', await q("document.querySelector('#reader').classList.contains('on')"));
}
if (step === 'readeroff') { await send('reader'); await sleep(1500); console.log('reader on:', await q("document.querySelector('#reader').classList.contains('on')")); }
if (step === 'shot') { await send('navigate', 'https://en.wikipedia.org/wiki/Camera'); await sleep(8000); await send('screenshot', process.argv[3] || 'full'); await sleep(6000); }
if (step === 'region') { await send('screenshot', 'region'); }
