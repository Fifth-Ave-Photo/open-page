(() => {
  const u = new URLSearchParams(location.search).get('u') || '';
  let host = u;
  try { host = new URL(u).host; } catch {}
  document.getElementById('host').textContent = host;
  document.getElementById('back').addEventListener('click', (e) => {
    e.preventDefault();
    if (history.length > 1) history.back(); else location.href = 'openpage://pages/newtab.html';
  });
  document.getElementById('toggle').addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('details').classList.toggle('open');
  });
  // Allows this one site for the rest of the session, then continues to it.
  document.getElementById('proceed').href = 'openpage://pages/bypass?u=' + encodeURIComponent(u) + '&k=' + encodeURIComponent(new URLSearchParams(location.search).get('k') || '');
})();
