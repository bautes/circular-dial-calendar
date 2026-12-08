import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  clampDay, daysInMonth, fromISO, longLabel, toISO, toParts, weekdayIndex,
} from '../src/calendar.js';

test('daysInMonth handles leap years', () => {
  assert.equal(daysInMonth(2024, 2), 29);
  assert.equal(daysInMonth(2023, 2), 28);
  assert.equal(daysInMonth(1900, 2), 28);
  assert.equal(daysInMonth(2000, 2), 29);
  assert.equal(daysInMonth(2026, 12), 31);
  assert.equal(daysInMonth(2026, 4), 30);
});

test('weekdayIndex is Monday-first', () => {
  assert.equal(weekdayIndex(2024, 1, 1), 0); // a Monday
  assert.equal(weekdayIndex(2024, 1, 7), 6); // the Sunday that follows
  assert.equal(weekdayIndex(2024, 1, 8), 0);
});

test('clampDay keeps a date inside its month', () => {
  assert.equal(clampDay(2026, 2, 31), 28);
  assert.equal(clampDay(2024, 2, 31), 29);
  assert.equal(clampDay(2026, 4, 31), 30);
  assert.equal(clampDay(2026, 12, 0), 1);
});

test('ISO round-trips', () => {
  assert.equal(toISO({ year: 2026, month: 12, day: 7 }), '2026-12-07');
  assert.deepEqual(fromISO('2026-12-07'), { year: 2026, month: 12, day: 7 });
  assert.throws(() => fromISO('07/12/2026'), RangeError);
});

test('toParts reads Dates, strings and objects', () => {
  assert.deepEqual(toParts('2026-12-07'), { year: 2026, month: 12, day: 7 });
  assert.deepEqual(toParts(new Date(2026, 11, 7)), { year: 2026, month: 12, day: 7 });
  assert.deepEqual(toParts({ year: 2026, month: 12, day: 7 }), { year: 2026, month: 12, day: 7 });
});

test('toParts defaults to today, local time', () => {
  const now = new Date();
  assert.deepEqual(toParts(null), {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  });
});

test('toParts wraps months instead of overflowing', () => {
  assert.deepEqual(toParts({ year: 2026, month: 13, day: 1 }), { year: 2026, month: 1, day: 1 });
  assert.deepEqual(toParts({ year: 2026, month: 0, day: 1 }), { year: 2026, month: 12, day: 1 });
});

test('toParts rejects unusable input', () => {
  assert.throws(() => toParts(new Date('nope')), RangeError);
  assert.throws(() => toParts(2026), TypeError);
  assert.throws(() => toParts({ year: 2026 }), TypeError);
});

test('longLabel is readable without a locale', () => {
  assert.equal(longLabel({ year: 2024, month: 1, day: 1 }), 'Mon, Jan 1, 2024');
});
