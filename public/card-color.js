// Placement is relative to the uncropped print. Both layers use object-fit: cover,
// so a small phone and a wide module tile share exactly the same points of origin.
(() => {
  // [x, y, radius in fractions of the width, start, duration, edge softness]
  const gestures = {
    // A warm disc, then a smile on one face answered by the other.
    '1': [
      [.50, .49, .25, 0, .67, .36],
      [.32, .57, .18, .14, .56, .5],
      [.68, .60, .18, .30, .57, .5],
      [.30, .36, .54, .23, .98, .48],
      [.70, .39, .54, .38, .98, .48],
    ],
    // Colour catches on the coat, then travels out along each fork of the path.
    '2': [
      [.50, .55, .27, 0, .63, .58],
      [.35, .73, .54, .18, 1.05, .46],
      [.65, .74, .54, .30, 1.07, .46],
      [.50, .52, .78, .23, 1.15, .30],
    ],
    // Independent centres for the peony, hydrangeas, lily, dogwood and leaf tips.
    'self-awareness': [
      [.388, .274, .18, 0, .72, .39],
      [.548, .183, .154, .14, .68, .38],
      [.68, .323, .196, .29, .79, .36],
      [.236, .45, .133, .36, .69, .44],
      [.27, .136, .197, .5, .78, .42],
      [.32, .53, .147, .54, .68, .51],
      [.15, .47, .237, .64, .91, .42],
      [.465, .32, .79, .77, .89, .23],
    ],
  };

  window.createColorMotion = (host, key, night, gsap, plate) => {
    const canvas = document.createElement('canvas');
    const w = canvas.width = plate.naturalWidth;
    const h = canvas.height = plate.naturalHeight;
    const ctx = canvas.getContext('2d');
    host.append(canvas);

    const blooms = gestures[key].map(([x,y,r,start,duration,feather]) =>
      ({ x: w*x, y: h*y, radius: w*r, start, duration, feather, value: 0 }));

    function draw() {
      ctx.clearRect(0, 0, w, h);
      // Overlapping soft masks reveal the new ink without moving the camera or
      // stretching the features of a face. Reversing GSAP unwinds the same masks.
      for (const {x,y,radius,feather,value} of blooms) {
        if (!value) continue;
        // A soft start lets the new expression emerge gradually at the lips.
        ctx.globalAlpha = Math.min(1, value * 2.4);
        const r = radius*value;
        const ink = ctx.createRadialGradient(x, y, r*(1-feather), x, y, r);
        ink.addColorStop(0, '#fff');
        ink.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = ink;
        ctx.fillRect(x-r, y-r, r*2, r*2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-in';
      ctx.drawImage(plate, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      if (key === 'self-awareness') pollen(ctx, w, h, timeline.time(), night);
    }
    const timeline = gsap.timeline({ paused: true, onUpdate: draw });
    for (const bloom of blooms) {
      timeline.to(bloom, { value: 1, duration: bloom.duration, ease: 'sine.inOut' }, bloom.start);
    }
    return timeline;
  };

  // A few motes rise from the open flowers, then settle out of view.
  function pollen(ctx, width, height, time, night) {
    ctx.save();
    ctx.fillStyle = night ? '#ffe4a6' : '#fff9db';
    for (let i=0; i<16; i++) {
      const age = (time - .24 - (i%4)*.12 - Math.floor(i/4)*.072) / .81;
      if (age <= 0 || age >= 1) continue;
      const [x,y] = gestures['self-awareness'][i%4];
      ctx.globalAlpha = .86 * Math.sin(Math.PI*age);
      ctx.beginPath();
      ctx.arc(width*(x+Math.sin(i*4.6+age)*age*.155),
        height*(y-age*(.12+.062*(i%3))), width*(.0014+.001*(i%3)), 0, Math.PI*2);
      ctx.fill();
    }
    ctx.restore();
  }
})();
