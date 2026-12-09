// Applies the browser's theme and search engine (passed in the URL by the main process).
(() => {
  const p = new URLSearchParams(location.search);
  const ENGINES = {
    duckduckgo: ['DuckDuckGo', 'https://duckduckgo.com/', 'q', 'Search privately with DuckDuckGo'],
    google: ['Google', 'https://www.google.com/search', 'q'],
    bing: ['Bing', 'https://www.bing.com/search', 'q'],
    brave: ['Brave Search', 'https://search.brave.com/search', 'q'],
    startpage: ['Startpage', 'https://www.startpage.com/do/search', 'query', 'Search privately with Startpage'],
    ecosia: ['Ecosia', 'https://www.ecosia.org/search', 'q']
  };
  const e = ENGINES[p.get('engine')] || ENGINES.duckduckgo;
  const form = document.getElementById('f'), q = document.getElementById('q');
  form.action = e[1];
  q.name = e[2];
  q.placeholder = e[3] || `Search with ${e[0]}`;

  const b = document.body, theme = p.get('theme');
  if (theme === 'light') b.classList.add('light');
  if (theme === 'glass') {
    b.classList.add('glass', p.get('glass') || 'clear');
    if (!/Mac|Win/.test(navigator.platform)) b.classList.add('no-vibrancy');
  }
  const ac = p.get('accent') || 'amber';
  if (/^#[0-9a-f]{6}$/i.test(ac)) b.style.setProperty('--accent', ac); else b.classList.add('accent-' + ac);
})();
