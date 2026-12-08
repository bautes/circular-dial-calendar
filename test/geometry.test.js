import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  TURN, alignedIndex, crossedIndices, crossedPositions, detentAngle, fitDial, mod, nearestDetent,
  position, signedDelta, stepAngle, yearWindow,
} from '../src/geometry.js';

test('stepAngle divides the dial evenly', () => {
  assert.equal(stepAngle(12), 30);
  assert.equal(stepAngle(4), 90);
  assert.equal(31 * stepAngle(31), 360);
  assert.throws(() => stepAngle(0), RangeError);
  assert.throws(() => stepAngle(2.5), RangeError);
});

test('mod keeps negative rotations in range', () => {
  assert.equal(mod(-1, 12), 11);
  assert.equal(mod(-13, 12), 11);
  assert.equal(mod(25, 12), 1);
});

test('a sector sits in the slot at its detent angle', () => {
  const step = stepAngle(31);
  for (const index of [0, 1, 7, 30]) {
    assert.equal(alignedIndex(detentAngle(index, step), step, 31), index);
  }
});

test('the slot index survives whole revolutions and negative turns', () => {
  const step = stepAngle(12);
  const base = detentAngle(5, step);
  assert.equal(alignedIndex(base - 3 * TURN, step, 12), 5);
  assert.equal(alignedIndex(base + 7 * TURN, step, 12), 5);
});

test('detentAngle picks the revolution nearest the current rotation', () => {
  const step = stepAngle(12); // 30 degrees
  const current = detentAngle(10, step, 0); // index 10 in the slot, nearest revolution
  assert.equal(current, 60);
  const target = detentAngle(1, step, current);
  assert.equal(target, -step);
  assert.equal(Math.abs(target - current), 3 * step); // 10 → 11 → 0 → 1, the short way
  assert.equal(alignedIndex(target, step, 12), 1);
});

test('crossedIndices lists every sector that reaches the slot', () => {
  const step = stepAngle(12);
  const from = detentAngle(0, step);
  const to = detentAngle(3, step);
  assert.deepEqual(crossedIndices(position(from, step), position(to, step), 12), [1, 2, 3]);
});

test('crossedIndices walks backwards too', () => {
  const step = stepAngle(12);
  const from = position(detentAngle(3, step), step);
  const to = position(detentAngle(0, step), step);
  assert.deepEqual(crossedIndices(from, to, 12), [2, 1, 0]);
});

test('crossedIndices wraps past the end of the ring', () => {
  // a 4-sector dial travelling from index 2 to index 1 the long way round
  assert.deepEqual(crossedIndices(2, 5, 4), [3, 0, 1]);
});

test('crossedPositions keeps the revolution the index folded away', () => {
  assert.deepEqual(crossedPositions(2, 5, 4), [3, 4, 5]);
  assert.deepEqual(crossedPositions(5, 2, 4), [4, 3, 2]);
  assert.deepEqual(crossedPositions(-1.6, -3), [-3]);
  assert.deepEqual(crossedIndices(-1.6, -3, 4), [mod(-3, 4)]);
});

test('the year window puts the seam opposite the needle', () => {
  const sectors = 8;
  // sector 2 sits in the slot, so the window runs four years each way from it
  assert.deepEqual(yearWindow(2030, sectors, 2),
    ['2028', '2029', '2030', '2031', '2032', '2033', '2026', '2027']);

  // turning one detent forward re-labels the sector on the far side, and only that one
  const before = yearWindow(2030, sectors, 2);
  const after = yearWindow(2031, sectors, 3);
  const changed = before.filter((value, i) => value !== after[i]);
  assert.deepEqual(changed, ['2026']);
  assert.equal(after[3], '2031');
});

test('the year window keeps every sector in the slot on its own year', () => {
  for (const sectors of [4, 12, 16]) {
    for (let year = 2020; year < 2050; year += 1) {
      const slot = mod(year, sectors);
      assert.equal(yearWindow(year, sectors, slot)[slot], String(year));
    }
  }
});

test('a movement smaller than half a sector crosses nothing', () => {
  const step = stepAngle(12);
  const from = position(detentAngle(4, step), step);
  assert.deepEqual(crossedIndices(from, from + 0.4, 12), []);
  assert.deepEqual(crossedIndices(from, from - 0.4, 12), []);
});

test('crossedIndices honours the limit on absurd jumps', () => {
  assert.equal(crossedIndices(0, 10_000, 31, 10).length, 10);
});

test('signedDelta folds pointer travel across the seam', () => {
  assert.equal(signedDelta(350, 10), 20);
  assert.equal(signedDelta(10, 350), -20);
  assert.equal(signedDelta(0, 180), -180); // a half turn is ambiguous either way
  assert.equal(signedDelta(90, 90), 0);
});

test('nearestDetent lands on a multiple of the step', () => {
  const step = stepAngle(7);
  assert.equal(nearestDetent(-100, step), Math.round(-100 / step) * step);
});

const AUTHORED = { size: 600, ringWidth: 44 };
const BOX = 180; // the readout column, as the dial measures it

test('fitDial keeps the authored size when the host has room for both', () => {
  for (const room of [900, 780]) {
    assert.deepEqual(fitDial({ ...AUTHORED, room, box: BOX }), { size: 600, ringWidth: 44, stacked: false });
  }
  // a host that is detached or hidden reports no width: there is nothing to fit to
  for (const room of [0, -1, NaN, undefined]) {
    assert.equal(fitDial({ ...AUTHORED, room, box: BOX }).size, 600);
  }
});

test('fitDial shrinks the dial into the room left beside the box', () => {
  assert.deepEqual(fitDial({ ...AUTHORED, room: 700, box: BOX }), { size: 520, ringWidth: 38, stacked: false });
  // exactly at the floor is still side by side
  assert.deepEqual(fitDial({ ...AUTHORED, room: 520, box: BOX }), { size: 340, ringWidth: 25, stacked: false });
});

test('fitDial stacks the box once side by side stops being legible', () => {
  assert.deepEqual(fitDial({ ...AUTHORED, room: 460, box: BOX }), { size: 460, ringWidth: 34, stacked: true });
  assert.equal(fitDial({ ...AUTHORED, room: 300, box: BOX }).stacked, true);
  // an authored dial that already fits the host still stacks, if the box squeezes it
  assert.deepEqual(fitDial({ size: 400, ringWidth: 30, room: 450, box: BOX }), { size: 400, ringWidth: 30, stacked: true });
  // below the floor the page scrolls rather than the labels: 340 is where a four-digit
  // year still fits the innermost band
  assert.equal(fitDial({ ...AUTHORED, room: 250, box: BOX }).size, 340);
});

test('fitDial reserves no room for a box that is not beside the dial', () => {
  assert.deepEqual(fitDial({ ...AUTHORED, room: 500 }), { size: 500, ringWidth: 37, stacked: false });
  assert.equal(fitDial({ ...AUTHORED, room: 200 }).stacked, false);
  assert.equal(fitDial({ ...AUTHORED, room: 200 }).size, 340);
});

test('fitDial hands the box column back to the dial when there is no box', () => {
  assert.deepEqual(fitDial({ ...AUTHORED, room: 700, box: 0 }), { size: 600, ringWidth: 44, stacked: false });
  assert.deepEqual(fitDial({ ...AUTHORED, room: 460, box: 0 }), { size: 460, ringWidth: 34, stacked: false });
  // the same room with a box beside the dial is where stacking begins
  assert.equal(fitDial({ ...AUTHORED, room: 460, box: BOX }).stacked, true);
});

test('a scaled band leaves every ring inside the wheel', () => {
  for (let room = 240; room <= 1200; room += 20) {
    const { size, ringWidth } = fitDial({ ...AUTHORED, room, box: BOX });
    // four bands, and the innermost ring's own half-width, inside the radius
    assert.ok(4 * ringWidth + ringWidth / 2 < size / 2, `room ${room}: ${ringWidth}px bands on a ${size}px dial`);
  }
});
