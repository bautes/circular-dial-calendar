import { test } from 'node:test';
import assert from 'node:assert/strict';

import { segmentGradient } from '../src/render.js';

const GROOVE = 1.1;
const MIX = 'color-mix(in oklab, var(--cc-ring-color)';

/** The tint each sector is mixed at, outermost sector first. */
function tints(gradient) {
  return [...gradient.matchAll(/var\(--cc-ring-color\) (\d+)%/g)].map((m) => Number(m[1]));
}

/** Every stop angle, in order, with the `from` clause dropped. */
function stopAngles(gradient) {
  const body = gradient.slice(gradient.indexOf(', ') + 2, -1);
  return [...body.matchAll(/([\d.]+)deg/g)].map((m) => Number(m[1]));
}

test('the gradient carries no colour of its own, only the two tokens', () => {
  const out = segmentGradient(31, 270);
  for (const literal of [/#\b[0-9a-fA-F]{3,8}\b/g, /hsla?\(/g, /rgba?\(/g, /\bwhite\b/g]) {
    assert.equal(out.match(literal), null, `${literal} should not appear`);
  }
  assert.equal(out.match(/var\(--cc-ring-color\)/g).length, 31); // one per sector
  assert.equal(out.match(/var\(--cc-surface\)/g).length, 31); // faded toward the face
});

test('sectors fade from the ring colour to the dial face, 100% down to 35%', () => {
  const ramp = tints(segmentGradient(31, 270));
  assert.equal(ramp.length, 31);
  assert.equal(ramp[0], 100); // the first sector is the ring's own colour, unmixed
  assert.equal(ramp.at(-1), 35); // and the last is the far end of the ramp
  ramp.reduce((previous, tint) => {
    assert.ok(tint <= previous, `sector went backwards: ${previous} then ${tint}`);
    return tint;
  }, 101);
  assert.deepEqual(tints(segmentGradient(1, 270)), [100]); // one sector, no ramp
});

test('every sector leaves a groove and the ring closes at 360', () => {
  const step = 360 / 12;
  const out = segmentGradient(12, 270);
  assert.ok(out.startsWith('conic-gradient(from 270.00deg,'), 'the gradient starts at the slot');
  assert.ok(out.includes(`${MIX} 100%, var(--cc-surface)) ${GROOVE.toFixed(2)}deg ${(step - GROOVE).toFixed(2)}deg`));
  const angles = stopAngles(out);
  assert.equal(angles[0], 0);
  assert.equal(angles.at(-1), 360);
  assert.equal(angles.length, 4 * 12 + 2); // two angles per sector, plus the closing groove
  angles.reduce((previous, deg) => {
    assert.ok(deg >= previous, `stop ${deg} goes backwards from ${previous}`);
    return deg;
  }, 0);
});
