(() => {
  // Texts edited in the back office arrive with the page. Other scripts share this lookup.
  const edited = JSON.parse(document.getElementById('site-text')?.textContent || '{}');
  const georgian = document.documentElement.lang === 'ka';
  const t = (window.siteText = (en, ka, values) => {
    const text = edited[en + '|' + ka] ?? (georgian ? ka : en);
    return values ? text.replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all) : text;
  });
  const nav = document.querySelector('#main-nav');
  const toggle = document.querySelector('.mobile-toggle');
  const closeMenus = (target) => {
    document.querySelectorAll('.site-pop[open]').forEach((pop) => {
      if (!pop.contains(target)) pop.open = false;
    });
    if (!toggle.contains(target) && !nav.contains(target)) {
      toggle.setAttribute('aria-expanded', 'false');
      nav.classList.remove('open');
    }
  };
  document.addEventListener('click', (e) => closeMenus(e.target.closest('a') ? null : e.target));
  document.addEventListener('focusin', (e) => closeMenus(e.target));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const wasOpen = nav.classList.contains('open');
    closeMenus(null);
    if (wasOpen) toggle.focus();
  });
  window.matchMedia('(max-width: 980px)').addEventListener('change', () => closeMenus(null));
  toggle.addEventListener('click', () =>
    toggle.setAttribute('aria-expanded', String(nav.classList.toggle('open')))
  );

  // Keep the explanation open while the pointer crosses the gap below the flame.
  let openMark;
  let leaveTimer;
  function showReason(mark) {
    clearTimeout(leaveTimer);
    if (openMark === mark) return;
    openMark?.setAttribute('aria-expanded', 'false');
    openMark = mark;
    mark?.setAttribute('aria-expanded', 'true');
  }
  for (const mark of document.querySelectorAll('.event-highlight')) {
    const tip = document.getElementById(mark.getAttribute('aria-describedby'));
    for (const target of [mark, tip]) {
      target.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'touch') showReason(mark);
      });
      target.addEventListener('pointerleave', (e) => {
        if (e.pointerType !== 'touch' && openMark === mark) leaveTimer = setTimeout(showReason, 130);
      });
    }
    mark.addEventListener('focus', () => {
      if (mark.matches(':focus-visible')) showReason(mark);
    });
    mark.addEventListener('blur', () => {
      if (openMark === mark) showReason();
    });
    mark.addEventListener('click', (e) => {
      if (e.pointerType === 'mouse') showReason(mark);
      else showReason(openMark === mark ? undefined : mark);
    });
  }
  document.addEventListener('pointerdown', (e) => {
    if (openMark && !e.target.closest('.event-highlight, .event-reason')) showReason();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') showReason();
  });
  document.querySelectorAll('[data-signout]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const response = await fetch('/api/auth/signout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
        if (response.ok) return location.replace('/');
        throw Error();
      } catch {
        btn.disabled = false;
        btn.textContent = t('Try again', 'სცადე ხელახლა');
      }
    })
  );
  document.querySelector('[data-news]')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget,
      button = form.querySelector('button'),
      msg = form.querySelector('[role=status]');
    button.disabled = true;
    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.email.value }),
      });
      if (!res.ok) throw Error();
      msg.textContent = t('You’re subscribed to webinar updates.', 'სიახლეები წარმატებით გამოიწერე.');
      form.reset();
    } catch {
      msg.textContent = t(
        'Couldn’t subscribe. Please try again later.',
        'გამოწერა ვერ მოხერხდა. სცადე მოგვიანებით.'
      );
    } finally {
      button.disabled = false;
    }
  });

  let youtube;
  function youtubeApi() {
    if (!youtube)
      youtube = new Promise((resolve) => {
        window.onYouTubeIframeAPIReady = () => resolve(window.YT);
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        document.head.append(script);
      });
    return youtube;
  }
  for (const video of document.querySelectorAll('[data-embed]')) {
    const film = video.querySelector('.film');
    const cover = film.firstElementChild;
    const dialog = video.closest('dialog');
    let player;
    function play(start) {
      const vimeo = video.dataset.embed.includes('vimeo.com');
      const outside = video.querySelector('.chapters a');
      outside.href = outside.href.split(/[?#]/)[0] + (vimeo ? '#t=' + start + 's' : '?t=' + start);
      if (player) {
        player.seekTo(start, true);
        player.playVideo();
        return;
      }
      const frame = document.createElement('iframe');
      frame.src =
        video.dataset.embed +
        (vimeo
          ? '?autoplay=1#t=' + start + 's'
          : '?autoplay=1&rel=0&enablejsapi=1&origin=' + encodeURIComponent(location.origin) + '&start=' + start);
      frame.title = cover.getAttribute('aria-label');
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      film.replaceChildren(frame);
      if (!vimeo)
        youtubeApi().then((YT) => {
          if (!frame.isConnected) return;
          new YT.Player(frame, {
            events: {
              onReady: (event) => {
                if (frame.isConnected) player = event.target;
              },
            },
          });
        });
    }
    video.addEventListener('click', (e) => {
      const button = e.target.closest('[data-start]');
      if (button) play(Number(button.dataset.start));
    });
    if (dialog) {
      document.querySelector('[data-meet]').addEventListener('click', () => {
        dialog.showModal();
        play(0);
      });
      dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
      dialog.addEventListener('close', () => {
        player?.destroy();
        player = null;
        film.replaceChildren(cover);
      });
      dialog.addEventListener('click', (e) => {
        if (e.target === dialog) dialog.close();
      });
    }
  }
})();
