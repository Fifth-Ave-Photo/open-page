// Screenshots: the visible part of a page, a region you drag out, or the whole scrolling page.
'use strict';

const WORLD = 1012;   // isolated world for the region picker
const MAX_FULL_HEIGHT = 16000;   // CSS px; taller pages are cut off here (memory)

// Runs in the page: dims it and lets you drag a rectangle. Resolves to {x,y,width,height} in CSS px, or null.
function pickRegion(hint) {
  return new Promise((resolve) => {
    const host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;cursor:crosshair;display:block;';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>
      .dim { position: fixed; inset: 0; background: rgba(0,0,0,.35); }
      .sel { position: fixed; border: 2px solid #fff; box-shadow: 0 0 0 9999px rgba(0,0,0,.35); display: none; border-radius: 2px; }
      .tip { position: fixed; top: 14px; left: 50%; transform: translateX(-50%); background: rgba(20,20,24,.9); color: #fff;
        font: 600 13px system-ui, -apple-system, "Segoe UI", sans-serif; padding: 8px 14px; border-radius: 18px; pointer-events: none; }
      .size { position: fixed; background: rgba(20,20,24,.85); color: #fff; font: 12px ui-monospace, Menlo, monospace; padding: 2px 6px; border-radius: 5px; pointer-events: none; display: none; }
    </style><div class="dim"></div><div class="sel"></div><div class="size"></div><div class="tip">${hint}</div>`;
    const dim = root.querySelector('.dim'), sel = root.querySelector('.sel'), size = root.querySelector('.size');
    let start = null, rect = null;
    const done = (r) => {
      window.removeEventListener('keydown', onKey, true);
      host.remove();
      // wait until the overlay is gone from the screen before the picture is taken
      requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => resolve(r), 30)));
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); done(null); } };
    host.addEventListener('mousedown', (e) => { if (e.button !== 0) return; e.preventDefault(); start = { x: e.clientX, y: e.clientY }; });
    host.addEventListener('mousemove', (e) => {
      if (!start) return;
      const x = Math.min(start.x, e.clientX), y = Math.min(start.y, e.clientY);
      rect = { x, y, width: Math.abs(e.clientX - start.x), height: Math.abs(e.clientY - start.y) };
      dim.style.display = 'none';
      Object.assign(sel.style, { display: 'block', left: x + 'px', top: y + 'px', width: rect.width + 'px', height: rect.height + 'px' });
      Object.assign(size.style, { display: 'block', left: x + 'px', top: Math.max(0, y - 22) + 'px' });
      size.textContent = `${Math.round(rect.width)} × ${Math.round(rect.height)}`;
    });
    host.addEventListener('mouseup', () => {
      if (!start) return;
      start = null;
      done(rect && rect.width >= 4 && rect.height >= 4 ? rect : null);
    });
    window.addEventListener('keydown', onKey, true);
    document.documentElement.appendChild(host);
  });
}

async function visible(wc) {
  return wc.capturePage();
}

async function region(wc, hint) {
  const r = await wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: `(${pickRegion.toString()})(${JSON.stringify(hint)})` }], true).catch(() => null);
  if (!r) return null;
  const z = wc.getZoomFactor();   // page CSS px → view px
  return wc.capturePage({ x: Math.round(r.x * z), y: Math.round(r.y * z), width: Math.round(r.width * z), height: Math.round(r.height * z) });
}

// The whole page, through the DevTools protocol (works while DevTools is closed).
async function fullPage(wc, nativeImage) {
  const dbg = wc.debugger;
  let attached = false;
  try {
    if (!dbg.isAttached()) { dbg.attach('1.3'); attached = true; }
    const m = await dbg.sendCommand('Page.getLayoutMetrics');
    const size = m.cssContentSize || m.contentSize;
    const width = Math.ceil(size.width), height = Math.min(Math.ceil(size.height), MAX_FULL_HEIGHT);
    const shot = await dbg.sendCommand('Page.captureScreenshot', {
      format: 'png', captureBeyondViewport: true, fromSurface: true, clip: { x: 0, y: 0, width, height, scale: 1 }
    });
    return { image: nativeImage.createFromBuffer(Buffer.from(shot.data, 'base64')), cut: Math.ceil(size.height) > MAX_FULL_HEIGHT };
  } finally {
    if (attached) try { dbg.detach(); } catch {}
  }
}

module.exports = { visible, region, fullPage };
