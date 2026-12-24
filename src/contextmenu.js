// Right-click menu for web pages: links, images, media, text, spelling, editing, page actions.
const { Menu, clipboard } = require('electron');

const truncate = (s, n = 24) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

function attach(wc, ctx) {
  // ctx: { win(), openTab(url, opts), openWindow(url, opts), searchUrl(text), isPrivate, savePage(), print() }
  wc.on('context-menu', (e, p) => {
    const t = [];
    const sep = () => { if (t.length && t[t.length - 1].type !== 'separator') t.push({ type: 'separator' }); };
    const nav = wc.navigationHistory;

    // spelling
    if (p.misspelledWord) {
      for (const s of (p.dictionarySuggestions || []).slice(0, 5)) t.push({ label: s, click: () => wc.replaceMisspelling(s) });
      if (!(p.dictionarySuggestions || []).length) t.push({ label: 'No spelling suggestions', enabled: false });
      t.push({ label: 'Add to Dictionary', click: () => wc.session.addWordToSpellCheckerDictionary(p.misspelledWord) });
      sep();
    }

    // links
    if (p.linkURL && /^(https?|ftp|mailto|file):/i.test(p.linkURL)) {
      const http = /^https?:/i.test(p.linkURL);
      if (http) {
        t.push({ label: 'Open Link in New Tab', click: () => ctx.openTab(p.linkURL, { background: true }) });
        t.push({ label: 'Open Link in New Window', click: () => ctx.openWindow(p.linkURL, { isPrivate: ctx.isPrivate }) });
        if (!ctx.isPrivate) t.push({ label: 'Open Link in Private Window', click: () => ctx.openWindow(p.linkURL, { isPrivate: true }) });
        sep();
        t.push({ label: 'Save Link As…', click: () => wc.downloadURL(p.linkURL) });
      }
      t.push({ label: p.linkURL.startsWith('mailto:') ? 'Copy Email Address' : 'Copy Link Address',
        click: () => clipboard.writeText(p.linkURL.replace(/^mailto:/i, '')) });
      sep();
    }

    // images & media
    if (p.mediaType === 'image' && p.srcURL) {
      t.push({ label: 'Open Image in New Tab', click: () => ctx.openTab(p.srcURL, { background: true }) });
      t.push({ label: 'Save Image As…', click: () => wc.downloadURL(p.srcURL) });
      t.push({ label: 'Copy Image', click: () => wc.copyImageAt(p.x, p.y) });
      t.push({ label: 'Copy Image Address', click: () => clipboard.writeText(p.srcURL) });
      sep();
    } else if ((p.mediaType === 'video' || p.mediaType === 'audio') && p.srcURL && !p.srcURL.startsWith('blob:')) {
      const kind = p.mediaType === 'video' ? 'Video' : 'Audio';
      t.push({ label: `Open ${kind} in New Tab`, click: () => ctx.openTab(p.srcURL, { background: true }) });
      t.push({ label: `Save ${kind} As…`, click: () => wc.downloadURL(p.srcURL) });
      t.push({ label: `Copy ${kind} Address`, click: () => clipboard.writeText(p.srcURL) });
      sep();
    }

    // editing / selection
    if (p.isEditable) {
      const f = p.editFlags;
      t.push({ label: 'Undo', role: 'undo', enabled: f.canUndo }, { label: 'Redo', role: 'redo', enabled: f.canRedo });
      sep();
      t.push({ label: 'Cut', role: 'cut', enabled: f.canCut }, { label: 'Copy', role: 'copy', enabled: f.canCopy },
        { label: 'Paste', role: 'paste', enabled: f.canPaste },
        { label: 'Paste and Match Style', role: 'pasteAndMatchStyle', enabled: f.canPaste },
        { label: 'Select All', role: 'selectAll', enabled: f.canSelectAll });
      sep();
    } else if (p.selectionText && p.selectionText.trim()) {
      const text = p.selectionText.trim();
      t.push({ label: 'Copy', role: 'copy' });
      t.push({ label: `Search for “${truncate(text)}”`, click: () => ctx.openTab(ctx.searchUrl(text), { background: false }) });
      if (ctx.askAI) t.push({ label: 'Ask AI about this', click: () => ctx.askAI(text) });
      sep();
    }

    // page
    if (!p.linkURL && !p.isEditable && p.mediaType === 'none' && !p.selectionText) {
      t.push({ label: 'Back', enabled: nav.canGoBack(), click: () => nav.goBack() });
      t.push({ label: 'Forward', enabled: nav.canGoForward(), click: () => nav.goForward() });
      t.push({ label: 'Reload', click: () => wc.reload() });
      sep();
      t.push({ label: 'Save Page As…', click: () => ctx.savePage() });
      t.push({ label: 'Print…', click: () => ctx.print() });
      if (/^https?:/.test(p.pageURL)) t.push({ label: 'View Page Source', click: () => ctx.openTab('view-source:' + p.pageURL, { background: false }) });
      const tr = ctx.translate && ctx.translate();
      if (tr) t.push(tr.on ? { label: 'Show Original', click: tr.original } : { label: tr.label, click: tr.run });
      sep();
    }

    const ext = (ctx.extensionItems && ctx.extensionItems(p)) || [];
    if (ext.length) { sep(); t.push(...ext); sep(); }
    t.push({ label: 'Inspect', click: () => { wc.inspectElement(p.x, p.y); if (wc.isDevToolsOpened()) wc.devToolsWebContents && wc.devToolsWebContents.focus(); } });
    Menu.buildFromTemplate(t).popup({ window: ctx.win() });
  });
}

// Basic edit menu for the browser's own text fields (address bar, find bar, settings inputs).
function attachEditOnly(wc, win) {
  wc.on('context-menu', (e, p) => {
    if (!p.isEditable) return;
    const f = p.editFlags;
    Menu.buildFromTemplate([
      { label: 'Undo', role: 'undo', enabled: f.canUndo }, { label: 'Redo', role: 'redo', enabled: f.canRedo }, { type: 'separator' },
      { label: 'Cut', role: 'cut', enabled: f.canCut }, { label: 'Copy', role: 'copy', enabled: f.canCopy },
      { label: 'Paste', role: 'paste', enabled: f.canPaste }, { label: 'Select All', role: 'selectAll' }
    ]).popup({ window: win });
  });
}

module.exports = { attach, attachEditOnly };
