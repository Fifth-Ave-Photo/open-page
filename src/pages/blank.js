// A truly blank new tab that still matches the browser theme.
const theme = new URLSearchParams(location.search).get('theme');
if (theme === 'light' || theme === 'glass') document.body.className = theme;
