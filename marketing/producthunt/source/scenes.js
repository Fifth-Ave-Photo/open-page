const { app, wait, grab, U } = require('./demo.js');
require('/home/claude/lumen/src/main.js');
const SCENE = process.env.SCENE;
app.whenReady().then(() => setTimeout(async () => { try {
  const op = global.__openPage; const [st] = op.windows.values();
  const ui = (c) => st.win.webContents.executeJavaScript(c);
  const set = async (k, v) => { await ui(`window.openPage.setSetting(${JSON.stringify(k)}, ${JSON.stringify(v)})`); await wait(400); };
  const act = () => st.tabs.find(t => t.id === st.activeId);
  st.win.setContentSize(1440, 900);
  await set('showBookmarks', false);
  if (SCENE === 'light') await set('theme', 'light');
  if (SCENE === 'glass') await set('theme', 'glass');
  const open = async (hosts) => { op.run(st, 'navigate', U(hosts[0])); await wait(1000); for (const h of hosts.slice(1)) { op.run(st, 'newTab', U(h)); await wait(900); } };
  const personal = ['driftwood.travel', 'fieldnotekitchen.com', 'diariodelvalle.es'];
  const work = ['tallyboard.app', 'mail.quillpost.com', 'trackwell.app', 'docs.pinegrove.dev', 'inkwell.so', 'daybook.app'];
  if (SCENE === 'hero' || SCENE === 'light' || SCENE === 'glass') {
    await open([...personal, 'docs.pinegrove.dev', 'tallyboard.app']);
    op.run(st, 'activate', st.tabs[SCENE === 'light' ? 1 : 0].id); await wait(2500);
  }
  if (SCENE === 'vertical' || SCENE === 'search') {
    if (SCENE === 'vertical') await set('tabLayout', 'left');
    const p = st.spaceId;
    await open(personal);
    op.run(st, 'newSpace'); await wait(800);
    const w = st.spaceId; op.run(st, 'updateSpace', { id: w, name: 'Work', color: 'blue' }); await wait(300);
    op.run(st, 'newTab', U(work[0])); await wait(900);
    for (const h of work.slice(1)) { op.run(st, 'newTab', U(h)); await wait(900); }
    const wt = st.tabs.filter(t => t.spaceId === w && /quillpost|tallyboard/.test(t.url));
    for (const t of wt) op.setPinned(st, t, true);
    const tw = st.tabs.find(t => /trackwell/.test(t.url)), pg = st.tabs.find(t => /pinegrove/.test(t.url));
    op.run(st, 'newFolder', { name: 'Client work', tabId: tw.id }); await wait(500);
    await ui(`(()=>{const n=document.querySelector('.fname[contenteditable=true]'); if(n) n.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));})()`); await wait(300);
    op.run(st, 'placeTab', { id: pg.id, folderId: tw.folderId });
    // a nameless tab left over from newSpace?
    for (const t of st.tabs.filter(t => !/^https/.test(t.url || ''))) op.run(st, 'closeTab', t.id);
    await wait(500); require('fs').writeSync(1, 'TABS ' + JSON.stringify(st.tabs.map(t => [t.url, t.title, t.spaceId])) + '\n');
    op.run(st, 'activate', st.tabs.find(t => /tallyboard/.test(t.url)).id); await wait(2500);
    if (SCENE === 'vertical') { await grab(st, '/tmp/sc-vwork'); op.run(st, 'switchSpace', p); await wait(2000); await grab(st, '/tmp/sc-vpersonal'); }
    if (SCENE === 'search') {
      await grab(st, '/tmp/sc-s-before');
      op.run(st, 'tabSearch'); await wait(1500);
      const tj = (c) => st.tabSearch.webContents.executeJavaScript(c);
      const typ = async (v) => { await tj(`(()=>{const q=document.getElementById('q'); q.value=${JSON.stringify(v)}; q.dispatchEvent(new Event('input'))})()`); await wait(500); };
      for (const v of ['', 'c', 'co', 'coa', 'coas', 'coast']) { await typ(v); await grab(st, '/tmp/sc-s-' + (v || 'empty')); }
      await tj(`document.getElementById('q').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))`); await wait(2000);
      await grab(st, '/tmp/sc-s-after');
      await typ('');
    }
  }
  if (SCENE === 'translate' || SCENE === 'original') {
    await open(['driftwood.travel', 'diariodelvalle.es']); await wait(1500);
    if (SCENE === 'translate') { op.run(st, 'translatePage'); await wait(2500); }
  }
  if (SCENE === 'language' || SCENE === 'import') {
    await open(['driftwood.travel']);
    op.run(st, 'openPage', 'settings'); await wait(2500);
    const tb = act(); require('fs').writeSync(1, 'active ' + (tb && tb.url) + '\n'); const sv = st.win.webContents;
    const idx = await sv.executeJavaScript(`[...document.querySelectorAll('.set-nav button')].findIndex(b => /${SCENE === 'language' ? 'Language' : 'Import'}/.test(b.innerText))`);
    await sv.executeJavaScript(`document.querySelectorAll('.set-nav button')[${idx}].click()`); await wait(1200);
  }
  await grab(st, '/tmp/sc-' + SCENE); } catch (e) { require('fs').writeSync(1, 'ERR ' + e.stack + '\n'); } app.exit(0);
}, 4000));
