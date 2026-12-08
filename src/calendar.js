import { mod } from './geometry.js';

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `month` is 1-based. */
export function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

/** Monday-first weekday index (0 = Mon). */
export function weekdayIndex(year, month, day) {
  return mod(new Date(year, month - 1, day).getDay() + 6, 7);
}

export function clampDay(year, month, day) {
  return Math.min(Math.max(1, day), daysInMonth(year, month));
}

export function toISO({ year, month, day }) {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function fromISO(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new RangeError(`Invalid ISO date: ${value}`);
  return { year: +match[1], month: +match[2], day: +match[3] };
}

/** Accepts a Date, an ISO string or {year, month, day}; local time, no TZ drift. */
export function toParts(value) {
  if (value == null) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new RangeError('Invalid Date');
    return { year: value.getFullYear(), month: value.getMonth() + 1, day: value.getDate() };
  }
  if (typeof value === 'string') return toParts(fromISO(value));
  if (typeof value === 'object') {
    const year = Number(value.year);
    const month = Number(value.month);
    const day = Number(value.day);
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
      throw new TypeError('Expected { year, month, day } integers');
    }
    return { year, month: mod(month - 1, 12) + 1, day };
  }
  throw new TypeError(`Cannot read a date from ${typeof value}`);
}

export function toDate({ year, month, day }) {
  return new Date(year, month - 1, day);
}

function localized(pattern, date, locale, fallback) {
  if (!locale || typeof Intl === 'undefined') return fallback;
  try {
    const parts = new Intl.DateTimeFormat(locale, pattern).formatToParts(date);
    const text = parts.filter((p) => p.type !== 'literal').map((p) => p.value).join('');
    return text || fallback;
  } catch {
    return fallback;
  }
}

export function monthLabels(locale) {
  return MONTHS.map((fallback, i) =>
    localized({ month: 'short' }, new Date(2021, i, 15), locale, fallback));
}

export function weekdayLabels(locale) {
  return WEEKDAYS.map((fallback, i) =>
    localized({ weekday: 'short' }, new Date(2021, 7, i + 16), locale, fallback));
}

export function longLabel(parts, locale) {
  if (!locale || typeof Intl === 'undefined') {
    return `${WEEKDAYS[weekdayIndex(parts.year, parts.month, parts.day)]}, ${MONTHS[parts.month - 1]} ${parts.day}, ${parts.year}`;
  }
  try {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
    }).format(toDate(parts));
  } catch {
    return toISO(parts);
  }
}
