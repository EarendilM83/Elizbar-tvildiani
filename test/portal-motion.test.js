import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../public/portal-motion.js';

const track = JSON.parse(readFileSync(new URL('../public/media/v2/athena/track.json', import.meta.url)));
const standalone = JSON.parse(readFileSync(new URL('../design/portal/ascent/track.json', import.meta.url)));
const { frames, fps } = track;

test('the ascent has a continuous 60 Hz track and reaches the landing before the slide changes', () => {
  assert.equal(fps, 60);
  assert.equal((frames.length - 1) / fps, 12);
  assert.deepEqual(frames[0].slice(0, 3), [617.99, 1005, 148]);
  assert.deepEqual(frames.at(-1).slice(0, 3), [594, 515, 69.16]);
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1], b = frames[i];
    const step = k => Math.hypot(a[k] - b[k], a[k + 1] - b[k + 1]);
    // Artboard units per frame. Check each foot separately through turns.
    assert.ok(step(0) < 2.7, 'Body jumped at frame ' + i);
    if (i === frames.length - 1) assert.ok(step(0) < .05, 'Ease to a stop at the landing');
    assert.ok(step(3) < 8 && step(6) < 8, 'Feet jumped at frame ' + i);
  }
});

test('both editions visit the same 30 footfalls and ease the last two steps', () => {
  assert.equal(standalone.fps, 30);
  assert.equal(standalone.frames.length, 447);
  function contacts({ frames, columns, width, height }) {
    assert.ok(columns * width <= 4096 && Math.ceil(frames.length / columns) * height <= 4096);
    const landings = [], intervals = [];
    let previous = 0;
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1], b = frames[i];
      assert.ok(!b[5] || !b[8], 'One boot must support the traveler at frame ' + i);
      for (const foot of [3, 6]) {
        if (b[foot + 2]) continue;
        if (!a[foot + 2]) {
          assert.ok(a[foot] === b[foot] && a[foot + 1] === b[foot + 1], 'Foot slipped at frame ' + i);
        } else {
          assert.equal(foot, landings.length % 2 ? 3 : 6, 'Alternate feet');
          landings.push(b.slice(foot, foot + 2));
          intervals.push(i - previous);
          previous = i;
        }
      }
    }
    assert.equal(landings.length, 30);
    assert.ok(intervals.slice(-2).every(n => n > intervals.at(-3)));
    assert.ok(previous < frames.length - 1, 'Settle onto both feet before the hold');
    return landings;
  }
  assert.deepEqual(contacts(track), contacts(standalone));
});

test('the traveler moves between poses on faster displays and holds the final pose', () => {
  function position(t) {
    let body;
    const context = {
      drawImage(image, sx, sy, sw, sh, x, y, width, height) {
        body = [x + width / 2, y + height * track.anchor / sh];
      },
    };
    globalThis.portalMotion.walk(context, {}, track, t, true, false);
    return body;
  }
  const between = position(87.5 / fps);
  for (const axis of [0, 1]) {
    const expected = (frames[87][axis] + frames[88][axis]) / 2;
    assert.ok(Math.abs(between[axis] - expected) < 1e-6);
  }
  assert.notDeepEqual(position(11.9), position(12));
  assert.deepEqual(position(14), position(12));
});
