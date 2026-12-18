// Artwork stays usable while the optional animation library and plates load.
(() => {
  const root = document.documentElement;
  const base = root.dataset.siteRoot || '/';
  // GSAP's distributed browser build is a classic script. Share its first
  // request across adjacent cards, and let a failed request retry on re-entry.
  let animationLibrary;
  function loadGSAP() {
    if (window.gsap) return Promise.resolve(window.gsap);
    return animationLibrary ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = base + 'gsap.js';
      script.onload = () => resolve(window.gsap);
      script.onerror = () => {
        animationLibrary = null;
        script.remove();
        reject(new Error('GSAP unavailable'));
      };
      document.head.append(script);
    });
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(hover: none) and (pointer: coarse)');
  const sources = document.querySelectorAll('source[data-night]');
  const night = () => root.dataset.theme === 'night';
  function selectEdition() {
    for (const source of sources) source.media = night() ? 'all' : 'not all';
  }
  selectEdition();

  const cards = new Map();
  const visible = new IntersectionObserver(entries => {
    for (const entry of entries) cards.get(entry.target).inView(entry.isIntersecting);
  });
  // Touch users see the animation on a reading pause. A single tap still opens the link.
  const reading = new IntersectionObserver(entries => {
    for (const entry of entries) cards.get(entry.target).preview(entry.isIntersecting);
  }, { rootMargin: '-36% 0px -36%' });

  for (const art of document.querySelectorAll('[data-cover-motion]')) {
    const card = art.closest('article');
    const key = art.dataset.coverMotion;
    const original = art.querySelector('img');
    const wave = key === '3' || key === 'communication-and-conflict';
    let hovered = false, focused = false, preview = false, inView = true;
    let timer, scene, timeline, pending;

    function destroy() {
      pending = null;
      timeline?.dispose?.();
      timeline?.kill();
      scene?.remove();
      timeline = scene = null;
    }

    const active = () => (hovered || focused || (preview && touch.matches)) &&
      !reduced.matches && inView && !document.hidden;

    async function mount() {
      const token = pending = {};
      const dark = night();
      try {
        const plate = wave ? original : new Image();
        if (!wave) {
          plate.src = base + 'media/hover/' + (dark ? 'night-' : 'day-') + key + '.webp';
        }
        const [gsap] = await Promise.all([
          loadGSAP(),
          wave ? import('./card-waves.js') : import('./card-color.js'),
          plate.decode(),
        ]);
        if (pending !== token || !active()) return;
        scene = document.createElement('div');
        scene.setAttribute('aria-hidden', 'true');
        scene.className = 'cover-scene';
        art.querySelector('picture').after(scene);
        timeline = wave
          ? window.createWaveMotion(scene, key, dark, gsap)
          : window.createColorMotion(scene, key, dark, gsap, plate);
        timeline.eventCallback('onReverseComplete', destroy);
        timeline.play();
      } catch (error) {
        // The still owns the layout and the link, even if a request is interrupted.
        if (pending === token) {
          destroy();
          console.warn('Could not load cover animation', key, error);
        }
      } finally {
        if (pending === token) pending = null;
      }
    }

    function sync() {
      if (!inView || document.hidden || reduced.matches) return destroy();
      if (active()) {
        if (timeline) timeline.timeScale(1).play();
        else if (!pending) mount();
      } else if (timeline) {
        if (timeline.time() === 0) destroy();
        else timeline.timeScale(2.25).reverse();
      }
    }

    card.addEventListener('pointerenter', event => {
      if (event.pointerType === 'touch') return;
      hovered = true;
      sync();
    });
    const leave = () => { hovered = false; sync(); };
    card.addEventListener('pointerleave', leave);
    card.addEventListener('pointercancel', leave);
    card.addEventListener('focusin', event => {
      focused = event.target.matches(':focus-visible');
      sync();
    });
    card.addEventListener('focusout', () => { focused = false; sync(); });
    cards.set(art, {
      inView(value) { inView = value; sync(); },
      preview(value) {
        clearTimeout(timer);
        if (!value) { preview = false; sync(); }
        else if (touch.matches) timer = setTimeout(() => { preview = true; sync(); }, 280);
      },
      sync, destroy,
    });
    visible.observe(art);
  }

  // A stationary first screen is a still. Start previewing cards when a touch
  // visitor actually browses the list, including an in-page jump to a section.
  if (touch.matches) {
    const watchReading = () => { for (const art of cards.keys()) reading.observe(art); };
    if (window.scrollY) watchReading();
    else window.addEventListener('scroll', watchReading, { once: true, passive: true });
  }

  function refresh() {
    for (const card of cards.values()) card.sync();
  }
  new MutationObserver(() => {
    selectEdition();
    for (const card of cards.values()) card.destroy();
    requestAnimationFrame(refresh);
  }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  reduced.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);
})();
