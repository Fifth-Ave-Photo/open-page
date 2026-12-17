// Drives Open Page through a short tour for the 9:16 promo video. Logs "<seconds> <scene>" lines to marks.txt.
import fs from 'fs';
const t0 = Date.now();
const mark = (s) => fs.appendFileSync('marks.txt', `${((Date.now() - t0) / 1000).toFixed(2)} ${s}\n`);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function target(match) {
  for (let i = 0; i < 40; i++) {
    try { const l = await (await fetch('http://127.0.0.1:9222/json')).json(); const t = l.find(x => match(x.url)); if (t) return t; } catch {}
    await sleep(500);
  }
  throw new Error('no target');
}
async function ev(t, expr) {
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const out = await new Promise((res) => { ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id === 1) res(d.result); }; ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expr, awaitPromise: true, returnByValue: true } })); });
  ws.close(); return out?.result?.value;
}
const ui = () => target(u => u.startsWith('openpage://ui/index.html'));
const q = async (e) => ev(await ui(), e);
const send = (a, arg) => q(`openPage.send(${JSON.stringify(a)}, ${JSON.stringify(arg ?? null)}), true`);
const set = (k, v) => q(`openPage.setSetting(${JSON.stringify(k)}, ${JSON.stringify(v)}).then(() => true)`);
const { execSync } = await import('child_process');
const x = (c) => execSync('xdotool ' + c);
const scroll = async (n, y = 1200) => { x(`mousemove 540 ${y}`); for (let i = 0; i < n; i++) { x('click 5'); await sleep(90); } };

mark('start');                                   // start page with the Aurora skin
await sleep(3500);
mark('skins');
for (const s of ['ocean', 'sunset', 'grape', 'peach', 'aurora']) { await set('skin', s); await sleep(1100); }
mark('browse');
await send('navigate', 'https://en.wikipedia.org/wiki/Photography?banner=none');
await sleep(4500);
await scroll(8); await sleep(1200);
mark('reader');
await send('reader'); await sleep(2500);
await scroll(10, 1300); await sleep(1500);
await send('reader'); await sleep(1200);
mark('split');
await send('splitView'); await sleep(1200);
await send('navigate', 'https://en.wikipedia.org/wiki/Camera?banner=none'); await sleep(4500);
await send('splitRatio', 0.4); await sleep(1500);
await send('splitRatio', 0.5); await sleep(1200);
await send('exitSplit'); await sleep(1000);
mark('shot');
await send('screenshot', 'region'); await sleep(1200);
x('mousemove 140 700 mousedown 1'); await sleep(200);
for (let i = 1; i <= 30; i++) { x(`mousemove ${140 + i * 25} ${700 + i * 15}`); await sleep(50); }
await sleep(400);
x('mouseup 1'); await sleep(3200);
x('key Escape'); await sleep(800);
mark('private');
await send('newPrivateWindow'); await sleep(1500);
try { const ids = execSync('xdotool search --onlyvisible --name "Open Page"').toString().trim().split(/\s+/); for (const id of ids) x(`windowmove ${id} 0 0 windowsize ${id} 1080 1920`); } catch {}
await sleep(2500);
mark('end');
