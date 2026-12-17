(() => {
  const stage = document.querySelector('.stage');
  const picker = stage.querySelector('.stage-picker');

  const track = stage.querySelector('.stage-slides');
  const slides = [...track.children];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const welcomeDuration = 10_000;
  const webinarDuration = 12_000 + 2_000; // Climb, then rest beneath Athena's hand.
  const mind = window.createMindScene?.(stage.querySelector('.sculpture'), reduced);
  // After the featured webinar ends there is no picker. Play the welcome once.
  if (!picker) {
    if (!mind) return;
    const intro = stage.animate([], { duration: welcomeDuration, fill: 'both' });
    const syncIntro = () => {
      if (reduced.matches || document.hidden || document.querySelector('dialog[open]')) intro.pause();
      else if (intro.currentTime < welcomeDuration) intro.play();
      mind.sync(intro);
    };
    reduced.addEventListener('change', syncIntro);
    document.addEventListener('visibilitychange', syncIntro);
    document.addEventListener('focusin', syncIntro);
    document.querySelector('.meet').addEventListener('close', syncIntro);
    syncIntro();
    return;
  }
  const dots = [...picker.querySelectorAll('[aria-controls]')];
  const portal = window.createPortalScene?.(stage.querySelector('.portal'), reduced);
  let paused = reduced.matches;
  let visible = true;
  let current = 0;
  let position = 0;
  let motion = null;
  let drag = null;
  let progress;
  picker.hidden = false;

  function syncArtwork() {
    mind?.sync(current === 0 ? progress : null);
    portal?.sync(current === 1 ? progress : null);
  }

  // One animation is both the visible countdown and the clock for the next slide.
  function syncClock() {
    const hold = paused || !visible || document.hidden || motion || drag ||
      track.querySelector(':focus-visible') || document.querySelector('dialog[open]');
    if (hold) progress.pause();
    else progress.play();
    syncArtwork();
  }

  function resetClock() {
    progress?.cancel();
    const fill = dots[current].querySelector('.stage-dot span');
    progress = fill.animate(
      [{ transform: 'scaleX(.08)' }, { transform: 'scaleX(1)' }],
      { duration: current === 0 ? welcomeDuration : webinarDuration, fill: 'both' }
    );
    progress.pause();
    progress.onfinish = () => go(current + 1, true);
  }

  // The active progress dot doubles as the pause/resume control.
  function setPaused(value) {
    paused = value;
    const action = paused ? picker.dataset.play : picker.dataset.pause;
    dots[current].title = action;
    dots[current].setAttribute('aria-description', action);
    track.setAttribute('aria-live', paused ? 'polite' : 'off');
    syncClock();
  }

  // Measure travel in slide widths. Wrap the offscreen panel to the approaching
  // side so either drag direction works with two real slides and no cloned links.
  function paint(value) {
    position = value;
    slides.forEach((slide, i) => {
      const distance = i - value;
      const x = distance - slides.length * Math.round(distance / slides.length);
      slide.style.transform = `translate3d(${x * 100}%, 0, 0)`;
    });
  }

  function go(index, automatic = false) {
    cancelAnimationFrame(motion);
    const start = position;
    // A second input can arrive mid-transition. Retarget from the visible
    // position, using the nearest copy of the requested slide.
    const target = start === current ? index : nearest(index);
    const next = (index + slides.length) % slides.length;
    if (next !== current) {
      if (track.contains(document.activeElement)) dots[next].focus({ preventScroll: true });
      slides[current].inert = true;
      slides[current].setAttribute('aria-hidden', 'true');
      dots[current].setAttribute('aria-pressed', 'false');
      dots[current].removeAttribute('title');
      dots[current].removeAttribute('aria-description');
      current = next;
      slides[current].inert = false;
      slides[current].removeAttribute('aria-hidden');
      dots[current].setAttribute('aria-pressed', 'true');
      resetClock();
      setPaused(paused);
    }
    const duration = automatic ? 560 : 120 + 230 * Math.abs(target - start);
    let previous;
    let elapsed = 0;
    function step(now) {
      // A busy frame (e.g. decoding the illustration) shouldn't skip half the slide.
      if (previous !== undefined) elapsed += Math.max(0, Math.min(now - previous, 34));
      previous = now;
      const t = Math.min(1, elapsed / duration);
      if (t === 1 || reduced.matches || start === target) {
        paint(current);
        motion = null;
        syncClock();
        return;
      }
      const eased = automatic ? t * t * (3 - 2 * t) : 1 - (1 - t) ** 3;
      paint(start + (target - start) * eased);
      motion = requestAnimationFrame(step);
    }
    progress.pause();
    syncArtwork();
    step(performance.now());
  }

  function nearest(index) {
    return index + slides.length * Math.round((position - index) / slides.length);
  }
  dots.forEach((dot, i) => dot.addEventListener('click', () => {
    if (drag) return;
    if (i === current) setPaused(!paused);
    else go(i);
  }));
  stage.addEventListener('keydown', (e) => {
    if (drag || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      go(current + (e.key === 'ArrowRight' ? 1 : -1));
      if (dots.includes(document.activeElement)) dots[current].focus({ preventScroll: true });
    }
  });

  // A trackpad flick can produce many wheel events, including momentum.
  // Commit just once per gesture. Vertical scroll exits at either end.
  let wheel;
  stage.addEventListener('wheel', (e) => {
    if (drag || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    const horizontal = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY);
    const delta = horizontal ? e.deltaX || e.deltaY : e.deltaY;
    if (!delta) return;

    const direction = Math.sign(delta);
    if (!wheel || e.timeStamp - wheel.last > 180 || horizontal !== wheel.horizontal || direction !== wheel.direction) {
      const next = current + direction;
      // Don't intercept normal scrolling back up from the rest of the page.
      const pass = !horizontal && (next < 0 || next >= slides.length || stage.getBoundingClientRect().top < -1);
      wheel = { horizontal, direction, pass, distance: 0, committed: false };
    }
    wheel.last = e.timeStamp;
    if (wheel.pass) return;
    if (wheel.committed && !horizontal && !motion) return;
    e.preventDefault();
    if (wheel.committed) return;

    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? track.clientWidth : 1;
    wheel.distance += Math.abs(delta) * unit;
    if (wheel.distance >= 10) {
      wheel.committed = true;
      go(current + direction);
    }
  }, { passive: false });

  const dragThreshold = 16;
  track.addEventListener('dragstart', (e) => e.preventDefault());
  // A flick starting and ending on a link can still dispatch a click on
  // the outgoing slide after pointerup has selected the next one.
  track.addEventListener('click', (e) => {
    if (e.target.closest('[inert]')) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
  track.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    const control = e.target.closest('a, button');
    drag = {
      id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp,
      control, moving: false, committed: false,
    };
    // A fast flick can leave the banner before the first move event.
    // Keep native click targets for the webinar links and video button.
    if (!control) track.setPointerCapture(e.pointerId);
    syncClock();
  });
  track.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId || drag.committed) return;
    const dx = e.clientX - drag.x;
    if (!drag.moving) {
      if (Math.abs(dx) < 5 || Math.abs(dx) <= Math.abs(e.clientY - drag.y)) return;
      if (drag.control) track.setPointerCapture(e.pointerId);
      cancelAnimationFrame(motion);
      motion = null;
      drag.moving = true;
      drag.start = position;
    }
    if (Math.abs(dx) < dragThreshold) {
      paint(drag.start - dx / track.clientWidth);
      return;
    }
    // Finish the slide as soon as the pull is deliberate. Keep capture until
    // release so moving back in the same gesture can't undo it or click a link.
    drag.committed = true;
    go(current - Math.sign(dx));
  });
  function release(e) {
    if (!drag || (e.type !== 'blur' && drag.id !== e.pointerId)) return;
    const { moving, committed, control, x, y, time } = drag;
    drag = null;
    if (committed) return syncClock();
    if (e.type === 'pointerup') {
      // A quick press and release may arrive with no pointermove in between.
      const dx = x - e.clientX;
      const dy = y - e.clientY;
      const threshold = e.timeStamp - time < 140 ? 10 : dragThreshold;
      if (Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy)) return go(current + Math.sign(dx));
      if (!control && !moving && Math.hypot(dx, dy) < 5) return go(current + 1);
    }
    if (moving) go(current);
    else syncClock();
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('blur', release);
  track.addEventListener('lostpointercapture', (e) => {
    // Touch starts with implicit capture on the child. Its loss during transfer
    // to the track is part of the drag, not the end of the gesture.
    if (e.target === track) release(e);
  });

  resetClock();
  setPaused(paused);
  if (new URLSearchParams(location.search).get('slide') === 'webinar') go(1);
  reduced.addEventListener('change', () => setPaused(reduced.matches));
  document.addEventListener('visibilitychange', syncClock);
  document.addEventListener('focusin', syncClock);
  track.addEventListener('focusout', () => queueMicrotask(syncClock));
  document.querySelector('.meet').addEventListener('close', syncClock);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncClock();
  }).observe(stage);
})();
