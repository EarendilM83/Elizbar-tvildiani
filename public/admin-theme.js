// Runs before the first paint so the page doesn't flash in the wrong colours.
(() => {
  let theme = null;
  try { theme = localStorage.getItem('admin-theme'); } catch { /* Private mode. */ }
  document.documentElement.dataset.theme =
    theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
})();
