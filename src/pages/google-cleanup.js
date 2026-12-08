// Hides the narrow sidebar on Google's homepage (logo, AI/edit button, settings gear down the left edge).
// Google's markup is obfuscated and changes often, so instead of class names this finds the shape:
// a narrow strip (30–120 px wide) against the left edge that spans most of the window height.
// Runs in an isolated world (Google's own scripts can't see or interfere with it), only on the homepage.
(() => {
  if (window.__openPageGoogleCleanup) return;
  window.__openPageGoogleCleanup = true;
  let queued = false;
  const hide = () => {
    queued = false;
    const vh = window.innerHeight;
    for (const el of document.body ? document.body.querySelectorAll('*') : []) {
      if (el.dataset.openpageHidden) continue;
      const r = el.getBoundingClientRect();
      if (r.left <= 2 && r.width >= 30 && r.width <= 120 && r.height >= vh * 0.6 && r.top <= vh * 0.2) {
        el.style.setProperty('display', 'none', 'important');
        el.dataset.openpageHidden = '1';
      }
    }
  };
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(hide); } };
  hide();
  const mo = new MutationObserver(schedule);
  mo.observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('resize', schedule);
  setTimeout(() => mo.disconnect(), 10000);   // Google finishes building the page within a few seconds
})();
