(() => {
  const section = document.getElementById('reviews');
  const track = section?.querySelector('.review-track');
  const dialog = document.getElementById('review-dialog');
  if (!track || !dialog) return;

  const strip = track.querySelector('.review-strip');
  const cards = strip.children;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const speed = 18; // CSS pixels per second
  let stride = 0;
  let offset = 0;
  let wrapped = 0;
  let frame, lastTime, resumeTimer;
  let visible = false;
  let keyPaused = false;
  let pointingAtButton = false;
  let press = null;
  let dragged = false;

  // Animate a single strip. Only reposition individual cards as they pass
  // the edge, keeping one accessible copy of each review in date order.
  function position(value) {
    const loop = cards.length * stride;
    offset = ((value % loop) + loop) % loop;
    const first = Math.floor(offset / stride);
    while (wrapped < first) cards[wrapped++].style.transform = `translateX(${loop}px)`;
    while (wrapped > first) cards[--wrapped].style.transform = '';
    strip.style.transform = `translate3d(${-offset}px, 0, 0)`;
  }
  function measure() {
    const fraction = stride ? offset / stride : 0;
    const gap = parseFloat(getComputedStyle(strip).columnGap);
    while (wrapped) cards[--wrapped].style.transform = '';
    stride = cards[0].getBoundingClientRect().width + gap;
    position(fraction * stride);
  }

  function glide(now) {
    if (lastTime !== undefined) {
      position(offset + (speed * Math.min(64, now - lastTime)) / 1000);
    }
    lastTime = now;
    frame = requestAnimationFrame(glide);
  }
  function sync() {
    cancelAnimationFrame(frame);
    lastTime = undefined;
    if (
      visible &&
      !document.hidden &&
      !reduced.matches &&
      !press &&
      !dialog.open &&
      !keyPaused &&
      !pointingAtButton &&
      !resumeTimer
    ) {
      frame = requestAnimationFrame(glide);
    }
  }
  function resumeSoon() {
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => {
      resumeTimer = null;
      sync();
    }, 750);
    sync();
  }

  function reveal(card) {
    const viewport = track.getBoundingClientRect();
    const rect = card.getBoundingClientRect();
    if (rect.left < viewport.left) position(offset + rect.left - viewport.left);
    else if (rect.right > viewport.right) position(offset + rect.right - viewport.right);
  }

  function preparePhoto(photo) {
    if (!photo) return;
    function fallback() {
      const initial = document.createElement('span');
      initial.className = 'review-initial';
      initial.setAttribute('aria-hidden', 'true');
      initial.textContent = photo.closest('figcaption').querySelector('.review-name').textContent[0];
      photo.replaceWith(initial);
    }
    if (photo.complete && !photo.naturalWidth) fallback();
    else photo.addEventListener('error', fallback, { once: true });
  }

  const text = dialog.querySelector('blockquote');
  function readReview(button) {
    const card = button.closest('.review-card');
    const byline = card.querySelector('figcaption').cloneNode(true);
    byline.querySelector('.review-name').id = 'review-dialog-name';
    dialog.querySelector('figcaption').replaceWith(byline);
    preparePhoto(byline.querySelector('img'));
    text.lang = card.querySelector('blockquote').lang;
    text.textContent = `“${button.dataset.full}”`;
    button.focus({ preventScroll: true });
    dialog.showModal();
    text.scrollTop = 0;
    sync();
  }
  dialog.querySelector('[data-review-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', resumeSoon);

  function prepareButton(button) {
    button.hidden = false;
    button.addEventListener('click', (e) => {
      if (dragged && e.detail) return;
      readReview(button);
    });
    // Steady the moving click target when the pointer reaches the link.
    button.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') {
        pointingAtButton = true;
        sync();
      }
    });
    button.addEventListener('pointerleave', () => {
      pointingAtButton = false;
      sync();
    });
  }

  function prepareCards() {
    strip.querySelectorAll('img').forEach(preparePhoto);
    strip.querySelectorAll('[data-review-more]').forEach(prepareButton);
    wrapped = offset = 0;
    measure();
  }

  // Ask our server for changes, never Preply. Keep the current review in
  // place during a drag, keyboard navigation, or an open dialog.
  let checking = false;
  function busy() {
    const keyboardFocus = track.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    return document.hidden || dialog.open || press || pointingAtButton || keyboardFocus;
  }
  async function refresh() {
    if (checking || busy()) return;
    checking = true;
    try {
      const params = new URLSearchParams({ version: section.dataset.version, locale: document.documentElement.lang });
      const response = await fetch('/api/reviews?' + params, { signal: AbortSignal.timeout(10000) });
      if (!response.ok || response.status === 204) return;
      const { version, html, rating } = await response.json();
      if (busy() || version === section.dataset.version) return;
      const template = document.createElement('template');
      template.innerHTML = html;
      const updated = template.content.querySelector('#reviews');
      const nextStrip = updated?.querySelector('.review-strip');
      const badge = updated?.querySelector('.review-rating');
      if (!badge || !nextStrip?.childElementCount || !Number.isFinite(rating)) return;

      section.querySelector('.review-rating').replaceWith(badge);
      strip.replaceChildren(...nextStrip.children);
      const stat = document.querySelector('[data-preply-rating]');
      if (stat) stat.textContent = rating.toFixed(1);
      section.dataset.version = version;
      prepareCards();
      sync();
    } catch {
      // An offline tab keeps its last complete set until the next check.
    } finally {
      checking = false;
    }
  }
  if (section.dataset.version) {
    setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
  }

  track.classList.add('moving');
  prepareCards();
  new ResizeObserver(measure).observe(track);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(track);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);

  // Pointer capture keeps the press active even outside the viewport. Capture
  // on the actual button when present so a stationary press still clicks it.
  track.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    press = { id: e.pointerId, x: e.clientX, offset };
    keyPaused = false;
    dragged = false;
    sync();
    (e.target.closest('button') || track).setPointerCapture(e.pointerId);
  });
  track.addEventListener('pointermove', (e) => {
    if (press?.id !== e.pointerId) return;
    const distance = press.x - e.clientX;
    if (!dragged && Math.abs(distance) < 4) return;
    dragged = true;
    track.classList.add('dragging');
    position(press.offset + distance);
  });
  function release(e) {
    if (press?.id !== e.pointerId) return;
    press = null;
    track.classList.remove('dragging');
    resumeSoon();
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    track.addEventListener(event, release);
  }
  track.addEventListener(
    'wheel',
    (e) => {
      const dx = e.deltaX || (e.shiftKey && e.deltaY);
      if (!dx || press || e.ctrlKey || (!e.shiftKey && Math.abs(dx) < Math.abs(e.deltaY))) return;
      e.preventDefault();
      position(offset + dx * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? track.clientWidth : 1));
      resumeSoon();
    },
    { passive: false }
  );

  track.addEventListener('focusin', (e) => {
    if (!e.target.matches(':focus-visible') || press) return;
    keyPaused = true;
    const card = e.target.closest('.review-card');
    if (card) reveal(card);
    sync();
  });
  track.addEventListener('focusout', (e) => {
    if (track.contains(e.relatedTarget)) return;
    keyPaused = false;
    sync();
  });
  track.addEventListener('keydown', (e) => {
    if (e.target !== track) return;
    if (e.key === ' ') {
      e.preventDefault();
      keyPaused = !keyPaused;
      sync();
      return;
    }
    const index = Math.round(offset / stride);
    const target = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: cards.length - 1 }[e.key];
    if (typeof target !== 'number') return;
    e.preventDefault();
    keyPaused = true;
    sync();
    position(target * stride);
  });
})();
