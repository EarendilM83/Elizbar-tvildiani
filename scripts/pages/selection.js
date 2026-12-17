(() => {
  const selection = document.querySelector('#selection');
  const groups = [...selection.querySelectorAll('.pick-group')];
  const sessions = [...selection.querySelectorAll('input[name="session"]')];
  const byId = new Map(sessions.map((item) => [item.value, item]));

  function restore() {
    const ids = new URLSearchParams(location.search).getAll('ids').flatMap((value) => value.split(','));
    const chosen = new Set(ids.map((id) => byId.get(id)).filter(Boolean));
    const first = chosen.values().next().value?.closest('.pick-group') || groups[0];
    for (const item of sessions) item.checked = chosen.has(item);
    for (const group of groups) group.open = group === first || !!group.querySelector('[name=session]:checked');
    if (first && first !== groups[0]) groups[0].before(first);
    update();
  }

  function update() {
    for (const group of groups) {
      const all = group.querySelector('[data-all]');
      if (!all) continue;
      const items = [...group.querySelectorAll('[name=session]')];
      all.checked = items.every((item) => item.checked);
      all.indeterminate = !all.checked && items.some((item) => item.checked);
    }
    const chosen = [...selection.querySelectorAll('[name=session]:checked')];
    const cents = chosen.reduce((total, item) => total + Number(item.dataset.cents), 0);
    selection.querySelector('[data-count]').textContent = chosen.length;
    selection.querySelector('[data-total]').textContent = '$' + (cents / 100).toFixed(cents % 100 ? 2 : 0);

    // Keep selections when switching languages, retaining the exported locale and project paths.
    const ids = chosen.map((item) => item.value).join(',');
    function withIds(href) {
      const url = new URL(href);
      if (ids) url.searchParams.set('ids', ids);
      else url.searchParams.delete('ids');
      return url.href;
    }
    const next = withIds(location.href);
    if (next !== location.href) history.replaceState(history.state, '', next);
    for (const link of document.querySelectorAll('.language a')) link.href = withIds(link.href);
  }

  selection.addEventListener('change', ({ target }) => {
    if (target.matches('[data-all]')) {
      for (const item of target.closest('.pick-group').querySelectorAll('[name=session]')) {
        item.checked = target.checked;
      }
    }
    update();
  });
  restore();
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) update();
  });
})();
