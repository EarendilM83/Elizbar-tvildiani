// Run before the stylesheets so initial image selection and first paint agree.
(() => {
  const key = 'elizbar.theme';
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  const preference = () => {
    try {
      const value = localStorage.getItem(key);
      if (value === 'day' || value === 'night') return value;
    } catch {
      // The switch still works in this document if storage is blocked.
    }
  };
  let choice = preference();
  let button;

  function apply() {
    const mode = choice || (system.matches ? 'night' : 'day');
    if (root.dataset.theme !== mode) root.dataset.theme = mode;
    if (button) {
      button.setAttribute('aria-pressed', String(mode === 'night'));
      button.title = mode === 'night' ? button.dataset.day : button.dataset.night;
    }
  }

  apply();
  document.addEventListener('DOMContentLoaded', () => {
    button = document.querySelector('.theme-toggle');
    if (!button) return;
    apply();
    button.addEventListener('click', () => {
      choice = root.dataset.theme === 'night' ? 'day' : 'night';
      apply();
      try {
        localStorage.setItem(key, choice);
      } catch { /* Continue with the in-memory choice. */ }
    });
  });
  system.addEventListener('change', () => { if (!choice) apply(); });
  const refresh = () => {
    choice = preference();
    apply();
  };
  window.addEventListener('storage', (event) => {
    if (!event.key || event.key === key) refresh();
  });
  window.addEventListener('pageshow', (event) => { if (event.persisted) refresh(); });
})();
