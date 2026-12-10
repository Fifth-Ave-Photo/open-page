const { app, BrowserWindow } = require('electron'); const fs = require('fs');
const S = JSON.parse(fs.readFileSync(__dirname + '/slides.json', 'utf8'));
app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 1270, height: 760, show: false, useContentSize: true, webPreferences: { offscreen: false } });
  for (const s of S) {
    await w.loadFile(__dirname + '/frame.html');
    await w.webContents.executeJavaScript(`(()=>{const r=document.documentElement.style; r.setProperty('--a1',${JSON.stringify(s.a1)}); r.setProperty('--a2',${JSON.stringify(s.a2)});  r.setProperty('--dot',${JSON.stringify(s.dot || '#22c55e')});
      document.getElementById('h').innerHTML=${JSON.stringify(s.h)}; document.getElementById('p').innerHTML=${JSON.stringify(s.p)};
      document.getElementById('extra').innerHTML=${JSON.stringify(s.extra || '')};
      const t=document.querySelector('.top'); r.setProperty('--wt', (t.getBoundingClientRect().bottom + 34) + 'px'); const i=document.getElementById('shot'); i.src='file://'+${JSON.stringify(s.img)}; return new Promise(r=>i.onload=r);})()`);
    await new Promise(r => setTimeout(r, 400));
    const img = await w.webContents.capturePage();
    fs.writeFileSync(__dirname + '/out/' + s.name + '.png', img.toPNG());
  }
  app.exit(0);
});
