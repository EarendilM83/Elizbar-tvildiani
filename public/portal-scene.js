// Each illustration paints from its slide's progress animation. Keep its
// original still until every layer is ready or whenever motion is reduced.
function createHeroScene(host, reduced, { name, width, height, build, sunOffset }) {
  if (!host || !window.portalMotion) return null;
  const base = (document.documentElement.dataset.siteRoot || '/') + 'media/v2/' + name + '/';
  const ready = name === 'mind' ? 'sculpture-ready' : 'portal-ready';
  const prefix = name === 'mind' ? 'mind-' : 'portal-';
  const film = document.createElement('div');
  film.className = prefix + 'film';
  film.setAttribute('aria-hidden', 'true');
  const scenery = document.createElement('div');
  scenery.className = prefix + 'layers';
  film.append(scenery);
  let pending;
  let activeClock, draw, request, lastTime = -1, sun;

  function place(node, role, x, y, w, h) {
    node.className = prefix + role;
    Object.assign(node.style, {
      left: 100 * x / width + '%', top: 100 * y / height + '%',
      width: 100 * w / width + '%', height: 100 * h / height + '%',
    });
    if (role === 'sun') sun = { node, w, h };
    scenery.append(node);
  }

  function surface(role, x, y, w, h, density = 1) {
    const canvas = document.createElement('canvas');
    canvas.width = w * density;
    canvas.height = h * density;
    place(canvas, role, x, y, w, h);
    const ctx = canvas.getContext('2d');
    ctx.scale(density, density);
    ctx.translate(-x, -y);
    return ctx;
  }

  async function image(file) {
    const img = new Image();
    img.alt = '';
    img.fetchPriority = 'low';
    img.decoding = 'async';
    img.draggable = false;
    img.src = base + file + '.webp';
    await img.decode();
    return img;
  }

  async function load() {
    // Give the visible still a chance to decode before requesting the large animation atlas.
    await host.querySelector('picture img').decode().catch(() => {});
    const track = fetch(base + 'track.json', { priority: 'low' }).then(response => response.json());
    draw = await build({ place, surface, image, track });
    host.append(film);
  }

  function scrollSun() {
    if (!activeClock || !sun || reduced.matches) return;
    const [x, y] = sunOffset(window.scrollY / Math.max(1, host.clientHeight * .8));
    sun.node.style.transform = 'translate(' + 100 * x / sun.w + '%, ' + 100 * y / sun.h + '%)';
  }

  function paint() {
    if (!draw || !activeClock || reduced.matches) return;
    const t = (activeClock.currentTime || 0) / 1000;
    if (lastTime !== t) {
      // Keep the large sky canvases at 30 Hz. Follow the live slide clock
      // on every display frame for the much smaller traveler.
      draw(t, Math.floor(t * 30) !== Math.floor(lastTime * 30));
      lastTime = t;
    }
    if (activeClock.playState === 'running' && !document.hidden) {
      request = requestAnimationFrame(paint);
    }
  }

  function sync(clock, resume) {
    cancelAnimationFrame(request);
    activeClock = clock;
    if (clock && !pending && !reduced.matches) {
      // Wait for the first motion frame before autoplay. Explicit play or
      // navigation still works while loading, and errors leave the still usable.
      clock.pause();
      pending = load().catch(() => host.classList.remove(ready)).finally(resume);
    }
    if (!draw) return;
    if (reduced.matches) {
      host.classList.remove(ready);
    } else if (clock) {
      scrollSun();
      paint();
      host.classList.add(ready);
    }
  }

  window.addEventListener('scroll', scrollSun, { passive: true });
  new ResizeObserver(scrollSun).observe(host);
  return { sync };
}

function createPortalScene(host, reduced, slideSeconds) {
  const engine = window.portalMotion;
  if (!engine) return null;
  const sky = { x: 517, y: 103, w: 225, h: 509 };
  const cloud = { x: 137, y: 182, w: 1004, h: 428 };
  async function build({ place, surface, image, track }) {
    const [back, disc, mask, panorama, foreground, atlas, route] = await Promise.all([
      ...['back', 'sun', 'sky', 'clouds', 'front', 'traveler'].map(image), track,
    ]);
    const buffer = document.createElement('canvas');
    buffer.width = panorama.naturalWidth;
    buffer.height = panorama.naturalHeight;
    const strip = engine.tile(buffer, panorama, cloud);
    // Extend the paper to meet the top of the crop even on a narrow viewport.
    place(back, 'back', 0, -52, 1280, 1076);
    place(disc, 'sun', 632, 15, 372, 372);
    const birds = surface('birds', 0, 0, 1280, 480);
    place(mask, 'sky', sky.x, sky.y, sky.w, sky.h);
    const clouds = surface('clouds', sky.x, sky.y, sky.w, sky.h, 2);
    clouds.translate(sky.x, sky.y);
    place(foreground, 'foreground', 0, 0, 1280, 1024);
    const walker = surface('traveler', 504, 412, 396, 612, 2);
    const all = () => true;
    // Fit the full walk before a two-second landing. Keep the sky on real time.
    const end = slideSeconds - 2;
    const walkRate = (route.frames.length - 1) / route.fps / end;
    let landed = false;
    return (t, refreshSky) => {
      if (refreshSky) {
        engine.birds(birds, Path2D, t, all);
        engine.drift(clouds, strip, mask, cloud, sky, t);
      }
      if (landed && t >= end) return;
      landed = t >= end;
      walker.clearRect(504, 412, 396, 612);
      engine.walk(walker, atlas, route, t * walkRate);
    };
  }
  return createHeroScene(host, reduced, {
    name: 'athena', width: 1280, height: 1024, build, sunOffset: engine.sunOffset,
  });
}

function createMindScene(host, reduced) {
  const engine = window.mindMotion;
  if (!engine) return null;
  async function build({ place, surface, image, track }) {
    const [orbit, disc, marble, star, west, east, panorama, atlas, route] = await Promise.all([
      ...['orbit', 'sun', 'sculpture', 'spark', 'west', 'east', '../athena/clouds', 'traveler'].map(image), track,
    ]);
    place(orbit, 'orbit', 82, 186, 1289, 777);
    place(disc, 'sun', 446, 15, 758, 758);
    const birds = surface('birds', 0, 0, 400, 240, 2);
    place(marble, 'marble', 262, 61, 913, 1056);
    const clouds = surface('clouds', 0, 200, 1402, 440);
    const skies = engine.sky(clouds, Path2D, panorama, west, east);
    place(star, 'star', 1271, 377, 76, 76);
    const walker = surface('traveler', 735, 410, 475, 510, 2);
    return (t, refreshSky) => {
      if (refreshSky) {
        birds.clearRect(0, 0, 400, 240);
        engine.birds(birds, Path2D, t);
        clouds.clearRect(0, 200, 1402, 440);
        skies(t);
      }
      star.style.transform = 'rotate(' + t * 7 + 'deg)';
      walker.clearRect(735, 410, 475, 510);
      engine.climb(walker, atlas, route, t);
    };
  }
  return createHeroScene(host, reduced, {
    name: 'mind', width: 1402, height: 1122, build, sunOffset: engine.sunOffset,
  });
}
