// Shared harness: serves the demo sites over https:// for fictional hosts, fakes translation, captures composited shots.
process.env.OPENPAGE_TEST = '1';
const http = require('http'); const fs = require('fs'); const path = require('path');
const ES = {
 'Diario del Valle':'Valley Daily','Miércoles, 9 de diciembre de 2026':'Wednesday, December 9, 2026','Portada':'Front page','Región':'Region','Cultura':'Culture','Economía':'Economy','Deportes':'Sports',
 'El viejo tren del valle vuelve a funcionar después de treinta años':'The old valley train runs again after thirty years',
 'La línea que une los pueblos de la sierra reabrió este fin de semana con una celebración en cada estación. Cientos de vecinos subieron al primer viaje, muchos de ellos por primera vez desde su infancia.':'The line that links the mountain villages reopened this weekend with a celebration at every station. Hundreds of residents rode the first trip, many of them for the first time since childhood.',
 'El festival de cine al aire libre amplía su programa':'The open-air film festival expands its program',
 'Este año habrá proyecciones en tres plazas y una sesión especial para familias.':'This year there will be screenings in three squares and a special session for families.',
 'Las cooperativas de aceite celebran una cosecha récord':'Olive oil cooperatives celebrate a record harvest',
 'Los productores esperan exportar un veinte por ciento más que el año pasado.':'Producers expect to export twenty percent more than last year.'};
http.createServer((q, r) => { let b = ''; q.on('data', d => b += d); q.on('end', () => {
  const qs = new URLSearchParams(b).getAll('q'); r.setHeader('content-type', 'application/json');
  r.end(JSON.stringify(qs.map(x => [ES[x.trim()] || x, 'es'])));
}); }).listen(18777);
process.env.OPENPAGE_TRANSLATE_URL = 'http://127.0.0.1:18777/t?tl=';
const HOSTS = { 'driftwood.travel': 'driftwood', 'fieldnotekitchen.com': 'fieldnote', 'tallyboard.app': 'tallyboard', 'docs.pinegrove.dev': 'pinegrove', 'diariodelvalle.es': 'diario', 'mail.quillpost.com': 'quillpost', 'trackwell.app': 'trackwell', 'daybook.app': 'daybook', 'inkwell.so': 'inkwell' };
const { app, session, net, Menu } = require('electron');
Menu.prototype.popup = function () {};
app.setPath('userData', '/tmp/op-ph-' + process.pid);
const hook = (ses) => { try { ses.protocol.handle('https', (req) => {
  const u = new URL(req.url); const dir = HOSTS[u.hostname];
  if (!dir) return new Response('', { status: 404 });
  const f = path.join(__dirname, 'sites', dir, u.pathname === '/' ? 'index.html' : u.pathname);
  if (!fs.existsSync(f)) return new Response('', { status: 404 });
  return new Response(fs.readFileSync(f), { headers: { 'content-type': f.endsWith('.svg') ? 'image/svg+xml' : 'text/html; charset=utf-8' } });
}); } catch {} };
app.on('session-created', hook);
app.whenReady().then(() => hook(session.defaultSession));
const wait = (ms) => new Promise(r => setTimeout(r, ms));
async function grab(st, out) {
  const w = st.win; const meta = [];
  const ui = await w.webContents.capturePage(); fs.writeFileSync(out + '-ui.png', ui.toPNG());
  let i = 0;
  for (const v of w.contentView.children) { i++; if (!v.webContents) continue; if (v.getVisible && !v.getVisible()) continue;
    const b = v.getBounds(); if (!b.width || !b.height) continue;
    try { const im = await v.webContents.capturePage(); fs.writeFileSync(`${out}-v${i}.png`, im.toPNG()); meta.push({ f: `${out}-v${i}.png`, b }); } catch {} }
  fs.writeFileSync(out + '.json', JSON.stringify({ size: w.getContentSize(), meta }));
}
module.exports = { app, wait, grab, U: (h) => 'https://' + h + '/' };
