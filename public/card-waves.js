// The printed line art and the animation share the same centred cover crop.
(() => {
  const tau = Math.PI * 2;
  const mix = (a, b, t) => a + (b - a) * t;
  function ease(t) {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
  }
  function spline(points, t) {
    const i = Math.floor(t),
      u = t - i,
      end = points.length - 1;
    const a = points[Math.max(i - 1, 0)],
      b = points[i];
    const c = points[Math.min(i + 1, end)],
      d = points[Math.min(i + 2, end)];
    return b + u * 0.5 * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
  }

  // Measured centre lines at regular intervals in each edition. The night
  // illustration has a different crop and a slightly wider fan of waves.
  // prettier-ignore
  const earLines = [
    [
      [128,112,95,82,75,74,77,86,102,124,141,151,153,147,133,117,108,105,112,125,136,142,145,143,139],
      [144,130,115,103,96,94,97,105,119,138,155,165,168,163,151,135,123,118,122,132,142,146,148,143,139],
      [163,152,138,125,118,115,118,125,139,156,172,182,184,181,171,155,140,132,132,138,148,150,153,145,139],
      [183,173,160,148,139,136,138,145,158,174,188,197,200,196,186,170,155,144,141,144,150,155,154,147,139],
    ], [
      [171,147,124,107,99,97,103,118,144,174,198,212,214,207,189,166,149,145,152,170,187,197,201,197,193],
      [191,170,149,135,127,126,131,144,167,195,218,231,235,229,214,191,172,165,168,181,196,204,206,202,193],
      [219,200,181,166,158,157,162,174,195,222,243,255,258,253,239,217,196,184,183,191,202,210,211,205,193],
      [249,232,214,199,189,187,191,202,221,245,264,276,280,275,262,239,216,201,196,199,207,214,215,208,193],
    ],
  ];

  function listening(night) {
    const end = night ? 406 : 284,
      step = night ? 17 : 12;
    return earLines[+night].map((line) =>
      Array.from(
        { length: end + 1 },
        (_, x) => spline(line, x <= 23 * step ? x / step : 23 + (x - 23 * step) / (end - 23 * step)) + 0.5
      )
    );
  }

  // Extract only the ink from the decoded card. Fill each thin stroke from
  // the closest pair of similarly coloured neighbours on opposite sides.
  // This preserves the crater, paper and stone textures outside the strokes.
  function restore(image, w, h, night, lines) {
    const plate = document.createElement('canvas');
    plate.width = w;
    plate.height = h;
    const pen = plate.getContext('2d', { willReadFrequently: true });
    pen.drawImage(image, 0, 0, w, h);
    const source = pen.getImageData(0, 0, w, h).data;
    const patch = pen.createImageData(w, h),
      data = patch.data;
    const mask = new Uint8Array(w * h);
    const [cx, cy, radius] = night ? [471, 167, 134] : [545, 202, 152.5];
    const inside = (i) => ((i % w) - cx) ** 2 + (Math.floor(i / w) - cy) ** 2 < radius ** 2;
    function mark(x, y, r) {
      for (let k = -r; k <= r; k++) {
        const row = (y + k) * w;
        mask.fill(1, row + Math.max(0, x - r), row + Math.min(w, x + r + 1));
      }
    }
    if (lines) {
      for (const line of lines)
        line.forEach((cy, x) => {
          const radius = night ? 4 : 3;
          for (let y = Math.round(cy) - radius; y <= Math.round(cy) + radius; y++) {
            const red = source[(y * w + x) * 4];
            if (night ? red > (x < 185 ? 62 : 172) : red < 124) mark(x, y, night && x < 352 ? 2 : 1);
          }
        });
    } else {
      const [l, r, top, bottom, center] = night ? [235, 753, 145, 424, 299] : [273, 858, 173, 491, 348];
      for (let y = top; y <= bottom; y++)
        for (let x = l; x <= r; x++) {
          const outside = night ? x < 306 || x > 600 : x < 355 || x > 688;
          if (outside && Math.abs(y - center) > 21) continue;
          const p = (y * w + x) * 4,
            red = source[p],
            blue = source[p + 2];
          const disk = inside(p / 4);
          if (!night) {
            if (red < (disk ? 173 : 210)) mark(x, y, 2);
          } else if (!disk) {
            if (red > 56) mark(x, y, 2);
          } else if (red > 110) {
            // A compressed thumbnail can lose the fine gold line's chroma.
            const across = Math.max(source[p - 12], source[p + 12]);
            const down = Math.max(source[p - 12 * w], source[p + 12 * w]);
            if (red - blue > 30 || red - Math.min(across, down) > 23) mark(x, y, 1);
          }
        }
    }
    const dirs = [w, 1, w + 1, w - 1];
    // On the densely crossed knot, constrain the neighbourhood to the same
    // side of the sun or moon rim. A small paper grain hides interpolation.
    if (!lines) {
      const rays = [1, -1, w, -w, w + 1, w - 1, -w + 1, -w - 1];
      for (let i = 0; i < mask.length; i++) {
        if (!mask[i]) continue;
        const side = inside(i);
        let sum = 0,
          red = 0,
          green = 0,
          blue = 0;
        for (const d of rays) {
          let j = i + d,
            step = 1;
          while (step < 70 && mask[j]) {
            j += d;
            step++;
          }
          if (step === 70 || inside(j) !== side) continue;
          const weight = 1 / (step * step);
          sum += weight;
          red += source[4 * j] * weight;
          green += source[4 * j + 1] * weight;
          blue += source[4 * j + 2] * weight;
        }
        if (!sum) continue;
        let grain = (Math.imul(i ^ (i >>> 9), 0x5bd1e995) >> 24) * 0.055;
        if (night && side) {
          // Borrow high-frequency crater detail from above the knot.
          const px = Math.round(cx + ((i % w) - cx) * 0.86);
          const py = Math.round(145 - (Math.floor(i / w) - 145) * 0.65);
          const j = 4 * (px + py * w);
          const avg = (source[j - 12] + source[j + 12] + source[j - 12 * w] + source[j + 12 * w]) * 0.25;
          grain += Math.min(22, Math.max(-22, source[j] - avg)) * 0.78;
        }
        data[4 * i] = red / sum + grain;
        data[4 * i + 1] = green / sum + grain;
        data[4 * i + 2] = blue / sum + grain;
        data[4 * i + 3] = 255;
      }
      pen.putImageData(patch, 0, 0);
      return plate;
    }
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      const x = i % w;
      let best = Infinity,
        a,
        b,
        t;
      for (const d of dirs) {
        if (d !== w && (x < 18 || x > w - 19)) continue;
        let p = 1,
          q = 1;
        while (p < 26 && mask[i - p * d]) p++;
        while (q < 26 && mask[i + q * d]) q++;
        if (p === 26 || q === 26) continue;
        const u = (i - p * d) * 4,
          v = (i + q * d) * 4;
        const cost = p + q + Math.abs(source[u] - source[v]) * 0.07;
        if (cost < best) {
          best = cost;
          a = u;
          b = v;
          t = p / (p + q);
        }
      }
      if (best === Infinity) continue;
      for (let c = 0; c < 3; c++) data[4 * i + c] = mix(source[a + c], source[b + c], t);
      data[4 * i + 3] = 255;
    }
    pen.putImageData(patch, 0, 0);
    return plate;
  }

  function light(ctx, x, y, r, night, power) {
    const halo = ctx.createRadialGradient(x, y, 0, x, y, r);
    halo.addColorStop(0, 'rgba(255,248,192,' + power + ')');
    halo.addColorStop(0.3, 'rgba(255,190,94,' + power * 0.7 + ')');
    halo.addColorStop(1, 'rgba(255,140,54,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.fillStyle = night ? '#fffce2' : '#fff2b8';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.13, 0, tau);
    ctx.fill();
  }

  function ear(ctx, night, lines, progress, clock) {
    const end = lines[0].length - 1,
      tip = lines[0][end],
      scale = end / 284;
    const energy = ease(progress * 3.6),
      beat = clock % 1;
    const travel = beat * 1.65 - 0.3;
    const ink = night ? '#ffeed4' : '#12251e';
    for (let i = 0; i < lines.length; i++) {
      const points = lines[i];
      const path = new Path2D();
      for (let x = 0; x <= end; x++) {
        const t = x / end;
        const crest = Math.exp(-48 * (t - travel) ** 2);
        const motion = Math.sin(tau * (t * 1.86 - clock) + i * 0.32);
        const envelope = 1 - ease((t - 0.74) / 0.26);
        const y = points[x] + scale * energy * envelope * (motion * (6 + 11 * crest) + (i - 1.5) * crest * 4);
        if (x === 0) path.moveTo(x, y);
        else path.lineTo(x, y);
      }
      const wave = ctx.createLinearGradient(0, 0, end, 0);
      wave.addColorStop(0, ink);
      for (const [j, color] of [
        [-0.18, ink],
        [0, night ? '#ffd887' : '#bb5015'],
        [0.18, ink],
      ]) {
        if (travel + j > 0 && travel + j < 1) wave.addColorStop(travel + j, color);
      }
      wave.addColorStop(1, ink);
      ctx.strokeStyle = wave;
      ctx.lineWidth = scale * (1.4 + 0.55 * energy);
      ctx.stroke(path);
    }
    // An arriving pulse blooms inside the ear, then decays into fine rings.
    const arrival = (beat + 0.37) % 1;
    const strength = energy * Math.sin(Math.PI * Math.min(1, arrival / 0.61)) ** 2;
    if (strength > 0.001) {
      ctx.save();
      ctx.globalAlpha = strength;
      light(ctx, end, tip, 28 * scale, night, 0.93);
      ctx.restore();
    }
    for (let i = 0; i < 3; i++) {
      const age = arrival - i * 0.083;
      if (age <= 0 || age > 0.62) continue;
      const r = scale * (4 + 52 * (1 - (1 - age / 0.62) ** 2));
      ctx.strokeStyle = 'rgba(255,214,135,' + energy * Math.sin((Math.PI * age) / 0.62) ** 1.8 * 0.85 + ')';
      ctx.lineWidth = scale * 1.45;
      ctx.beginPath();
      ctx.arc(end, tip, r, -1.31, 1.57);
      ctx.stroke();
    }
  }

  // A single, continuous thread. Its knots release from both mouths towards
  // the middle, so the last turn opens into the same uninterrupted wave.
  function thread(night) {
    // prettier-ignore
    const anchors=[
      [271,337],[295,340],[334,360],[384,329],[419,323],[489,347],
      [584,395],[650,368],[637,317],[565,329],[471,382],[398,380],
      [390,337],[470,271],[522,236],[575,257],[598,324],[567,405],
      [508,451],[461,446],[445,394],[479,329],[570,272],[648,241],
      [676,287],[637,343],[532,363],[435,358],[456,297],[540,267],
      [551,189],[501,185],[439,254],[426,339],[482,416],[432,437],
      [402,410],[441,337],[538,285],[613,264],[646,315],[596,384],
      [527,377],[493,317],[520,236],[573,210],[616,247],[604,331],
      [538,370],[478,325],[424,256],[371,275],[368,328],[412,364],
      [504,347],[584,368],[563,435],[507,484],[465,463],[489,393],
      [560,326],[638,311],[674,352],[640,421],[596,430],[545,360],
      [476,303],[456,336],[521,382],[609,393],[684,376],[735,334],
      [793,360],[839,339],[858,334.5]
    ];
    const xs = anchors.map((p) => p[0]),
      ys = anchors.map((p) => p[1]);
    const pts = [];
    for (let i = 0; i <= (xs.length - 1) * 9; i++) {
      const x = spline(xs, i / 9),
        y = spline(ys, i / 9);
      pts.push(night ? [234 + (x - 271) * 0.884, 289.5 + (y - 337) * 0.87] : [x, y]);
    }
    return pts;
  }

  function speak(ctx, night, points, progress, clock) {
    const [l, ly] = points[0],
      [r, ry] = points.at(-1);
    const k = (r - l) / 587;
    const n = points.length - 1;
    const voice = ease(progress * 2.6);
    const wave = (t) => {
      const envelope = Math.sin(Math.PI * t);
      return (
        mix(ly, ry, t) +
        k * envelope * (Math.sin(tau * (t * 3.16 - clock)) * 25 + Math.sin(tau * (t * 1.8 + clock * 0.4)) * 6)
      );
    };
    const thread = new Path2D();
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        [x, y] = points[i];
      const front = 2 * Math.min(t, 1 - t);
      const f = ease((progress - 0.035 - front * 0.29) / 0.55);
      const u = mix(x, mix(l, r, t), f);
      const h = mix(y, wave(t), f);
      if (i === 0) thread.moveTo(u, h);
      else thread.lineTo(u, h);
    }
    ctx.strokeStyle = night ? '#ffe5ae' : '#241813';
    ctx.lineWidth = k * (2.1 + voice * 0.8);
    ctx.stroke(thread);
    if (progress > 0.71) {
      const t = (clock + 0.26) % 1;
      ctx.save();
      ctx.globalAlpha = ease((progress - 0.71) / 0.2) * ease(Math.min(t, 1 - t) * 12);
      light(ctx, mix(l, r, t), wave(t), 26 * k, night, 0.86);
      ctx.restore();
    }
  }

  window.createWaveMotion = function (host, key, night, gsap) {
    const image = host.parentElement.querySelector('img');
    const listen = key === '3';
    const [w, h] = listen ? (night ? [679, 372] : [478, 267]) : night ? [959, 533] : [1100, 619];
    const lines = listen ? listening(night) : null,
      points = listen ? null : thread(night);
    const plate = restore(image, w, h, night, lines);
    const canvas = document.createElement('canvas');
    const d = listen ? 2 : 1;
    canvas.width = w * d;
    canvas.height = h * d;
    canvas.style.cssText =
      'position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover;pointer-events:none';
    canvas.setAttribute('aria-hidden', 'true');
    host.append(canvas);
    const ctx = canvas.getContext('2d');
    ctx.scale(d, d);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    let value = 0,
      drift = 0,
      idle = false;
    function draw() {
      ctx.clearRect(0, 0, w, h);
      if (value <= 0) return;
      const clock = value * (listen ? 1.87 : 1.26) + drift;
      ctx.globalAlpha = ease(value / 0.12);
      ctx.drawImage(plate, 0, 0);
      if (listen) ear(ctx, night, lines, value, clock);
      else speak(ctx, night, points, value, clock);
    }
    const tick = (_time, ms) => {
      drift += Math.min(60, ms) * 0.00042;
      draw();
    };
    function stop() {
      if (idle) gsap.ticker.remove(tick);
      idle = false;
    }
    const state = {
      get amount() {
        return value;
      },
      set amount(p) {
        if (p < 1) stop();
        value = p;
        if (!p) drift = 0;
        draw();
      },
    };
    const timeline = gsap.timeline({
      paused: true,
      onComplete() {
        if (!idle) {
          idle = true;
          gsap.ticker.add(tick);
        }
      },
    });
    timeline.to(state, { amount: 1, duration: listen ? 1.65 : 1.85, ease: 'none' });
    timeline.dispose = stop;
    return timeline;
  };
})();
