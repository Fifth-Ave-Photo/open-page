(() => {
  const q = new URLSearchParams(location.search);
  const u = q.get('u') || '';
  const $ = (id) => document.getElementById(id);
  $('u').textContent = u;
  $('e').textContent = q.get('e') || 'Unknown';
  if (q.get('kind') === 'crash') {
    document.title = 'This page crashed';
    $('emoji').textContent = '😵';
    $('title').textContent = 'This page crashed';
    $('hint').textContent = 'Something on the page stopped working. Reloading usually fixes it.';
    $('retry').textContent = 'Reload page';
  }
  if (/^https?:/i.test(u)) $('retry').href = u; else $('retry').remove();
})();
