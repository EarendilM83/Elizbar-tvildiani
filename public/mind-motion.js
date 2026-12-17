/* Welcome illustration. All coordinates refer to the 1402 × 1122 original. */
(function (root) {
  'use strict';
  const engine = root.portalMotion;
  const { sin, cos, PI } = Math;
  const aperture = 'M320 383 Q326 376 357 361 C421 327 455 290 523 284 C564 281 625 292 666 305 L781 339 Q742 339 694 347 L620 363 Q520 377 438 383 Q347 392 320 383 Z';
  const flight = [
    // Origin, wingspan, speed and bank of the three birds above the left cloud.
    [333, 94, 54, 20, 18],
    [235, 163, 61, 19, 11],
    [298, 198, 40, 15, 6],
  ].map(([x, y, span, speed, roll], i) => ({
    ...engine.flock[i], x, y, span, speed, roll, lift: .4 - i * .065,
  }));

  function birds(ctx, Path, t) {
    for (const b of flight) {
      const a = t * .6 + b.index;
      ctx.save();
      ctx.translate(b.x - t * b.speed + 6 * sin(.9 * t),
        b.y - 4 * t + 13 * (sin(a) - sin(b.index)));
      ctx.rotate(.09 * cos(a));
      const scale = b.span / 94 * (1 - t * .016);
      ctx.scale(scale, scale);
      ctx.translate(-54, -42);
      const shape = new Path(engine.silhouette(b, t));
      ctx.fillStyle = ctx.strokeStyle = '#151719';
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.fill(shape);
      ctx.stroke(shape);
      ctx.restore();
    }
  }

  // Separate the slow, distant cloud bank from the two clouds outside the bust.
  function sky(ctx, Path, panorama, west, east) {
    const opening = new Path(aperture);
    const blue = ctx.createLinearGradient(0, 279, 0, 391);
    blue.addColorStop(0, '#052897');
    blue.addColorStop(.55, '#2763eb');
    blue.addColorStop(1, '#497ae6');
    const shade = ctx.createLinearGradient(349, 277, 351, 392);
    shade.addColorStop(0, 'rgba(0,4,33,.77)');
    shade.addColorStop(.26, 'rgba(4,21,72,0)');
    shade.addColorStop(1, 'rgba(255,255,255,.05)');
    return t => {
      ctx.drawImage(west, 15 + 3.5 * t, 227 - 12 * sin(t * .42), 310, 157);
      ctx.drawImage(east, 1014 + 3.8 * t, 493 + 9 * sin(t * .56), 341, 134);
      ctx.save();
      ctx.clip(opening);
      ctx.fillStyle = blue;
      ctx.fillRect(318, 277, 467, 115);
      const x = 343 - t * 11;
      ctx.drawImage(panorama, x, 309, 487, 208);
      ctx.drawImage(panorama, x + 487, 309, 487, 208);
      ctx.fillStyle = shade;
      ctx.fillRect(318, 277, 467, 115);
      ctx.restore();
    };
  }

  function climb(ctx, atlas, track, t) {
    // At 6.97 s the first foot lands on the threshold. Two more steps
    // recede into the light, with both feet and their shadows fading together.
    const intoLight = Math.min(1, Math.max(0, (t - 7.1) / 1.5));
    if (intoLight === 1) return;
    ctx.save();
    ctx.globalAlpha = 1 - intoLight ** 2 * (3 - 2 * intoLight);
    engine.walk(ctx, atlas, track, t);
    ctx.restore();
  }

  function sunOffset(fraction) {
    const p = Math.max(0, Math.min(1, fraction));
    return [68 * sin(p * PI / 1.8), 146 * p];
  }

  root.mindMotion = { birds, sky, climb, sunOffset };
})(globalThis);
